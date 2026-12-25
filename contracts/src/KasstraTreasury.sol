// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IMLDSAVerifier, ML_DSA_65} from "mldsa-solidity/IMLDSAVerifier.sol";
import {MLDSAPublicKeys} from "mldsa-solidity/MLDSAPublicKeys.sol";

/// @title KasstraTreasury
/// @notice An ETH treasury for one owner. Money leaves in exactly two ways: the owner withdraws with two signatures,
///         or an agent spends inside an allowance the owner approved with two signatures.
/// @dev Who can do what (complete list):
///      - Owner wallet AND post-quantum key: arm, withdraw, setAllowance, unfreeze, recoverToken. The wallet signs the
///        transaction (msg.sender == OWNER); the key signs an EIP-712 digest with ML-DSA-65 (FIPS 204, pure, empty
///        context), checked here through an immutable verifier. The digest binds chain id, this treasury, the action
///        with every argument, the operation nonce and an expiry.
///      - Owner wallet alone: freeze, revoke. Both only ever reduce what can leave.
///      - Agent wallet alone: spend, inside its own allowance.
///      - Anyone: deposit, up to DEPOSIT_CAP.
///      There is no admin, no upgrade, no key rotation and no recovery path. If either owner key is lost, nobody can
///      withdraw what is left.
contract KasstraTreasury {
    struct Allowance {
        address agent;
        address recipient;
        uint128 maxPerTx;
        uint128 maxPerPeriod;
        uint128 maxTotal;
        uint32 period; // seconds
        uint64 validUntil; // last second the agent may spend
    }

    struct Usage {
        uint64 startedAt; // 0 = no such allowance; periods are counted from here
        uint64 window; // index of the period `spentInWindow` belongs to
        bool revoked;
        uint128 spentInWindow;
        uint128 spentTotal;
    }

    /// Why a spend would be refused. NONE means it would pass right now.
    enum Refusal {
        NONE,
        UNKNOWN_ALLOWANCE,
        NOT_AGENT,
        FROZEN,
        REVOKED,
        EXPIRED,
        ZERO_AMOUNT,
        OVER_TX_LIMIT,
        OVER_PERIOD_LIMIT,
        OVER_TOTAL_LIMIT,
        NOT_ENOUGH_ETH
    }

    /// @notice A deposit that would leave the balance above this is refused. ETH forced in by other means is not stopped.
    uint256 public constant DEPOSIT_CAP = 0.1 ether;
    /// @notice Allowances that can be open at once, so everything an owner has granted fits in one read.
    uint256 public constant MAX_OPEN = 8;
    uint32 public constant MIN_PERIOD = 1 hours;
    uint32 public constant MAX_PERIOD = 30 days;
    uint64 public constant MAX_VALIDITY = 90 days;

    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant NAME_HASH = keccak256("KasstraTreasury");
    bytes32 private constant VERSION_HASH = keccak256("1");
    bytes32 public constant ARM_TYPEHASH = keccak256("Arm(uint256 nonce,uint64 deadline)");
    bytes32 public constant WITHDRAW_TYPEHASH =
        keccak256("Withdraw(address to,uint256 amount,uint256 nonce,uint64 deadline)");
    bytes32 public constant ALLOWANCE_TYPEHASH = keccak256(
        "SetAllowance(address agent,address recipient,uint128 maxPerTx,uint128 maxPerPeriod,uint128 maxTotal,uint32 period,uint64 validUntil,uint256 nonce,uint64 deadline)"
    );
    bytes32 public constant UNFREEZE_TYPEHASH = keccak256("Unfreeze(uint256 nonce,uint64 deadline)");
    bytes32 public constant RECOVER_TYPEHASH =
        keccak256("RecoverToken(address token,address to,uint256 amount,uint256 nonce,uint64 deadline)");

    address public immutable OWNER;
    IMLDSAVerifier public immutable VERIFIER;
    /// @notice Data contract that holds the 1,952-byte ML-DSA-65 public key as code.
    address public immutable KEY_POINTER;
    bytes32 public immutable KEY_HASH;

    /// @notice Goes up with every two-signature action and with every freeze, so older signatures stop working.
    uint256 public opNonce;
    /// @notice True once the post-quantum key has signed on chain. Deposits are refused before that.
    bool public armed;
    bool public frozen;
    uint8 private _lock = 1;
    /// @notice Number of history entries, and the block of the newest one. Each entry carries the block of the one
    ///         before it, so the whole history can be walked back without scanning the chain.
    uint64 public historyLength;
    uint64 public lastHistoryBlock;

    Allowance[] private _allowances;
    mapping(uint256 id => Usage) private _usage;
    uint256[] private _open;

    event Armed(uint64 indexed entry, uint64 prevBlock);
    event Deposited(uint64 indexed entry, uint64 prevBlock, address indexed from, uint256 amount);
    event Withdrawn(uint64 indexed entry, uint64 prevBlock, address indexed to, uint256 amount);
    event TokenRecovered(
        uint64 indexed entry, uint64 prevBlock, address indexed token, address indexed to, uint256 amount
    );
    event AllowanceSet(uint64 indexed entry, uint64 prevBlock, uint256 indexed id, Allowance allowance);
    event AllowanceRevoked(uint64 indexed entry, uint64 prevBlock, uint256 indexed id);
    event Spent(
        uint64 indexed entry,
        uint64 prevBlock,
        uint256 indexed id,
        address indexed agent,
        address recipient,
        uint256 amount,
        bytes32 note
    );
    event Frozen(uint64 indexed entry, uint64 prevBlock);
    event Unfrozen(uint64 indexed entry, uint64 prevBlock);

    error BadKeyLength();
    error ZeroOwner();
    error NotOwner();
    error Reentered();
    error SignatureExpired();
    error BadKeySignature();
    error AlreadyArmed();
    error NotArmed();
    error OverDepositCap();
    error ZeroAmount();
    error BadRecipient();
    error BadAllowance();
    error TooManyOpen();
    error AlreadyFrozen();
    error NotFrozen();
    error NotOpen();
    error SpendRefused(Refusal reason);
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != OWNER) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentered();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(address owner, IMLDSAVerifier verifier, bytes memory key) {
        if (owner == address(0)) revert ZeroOwner();
        if (key.length != 1952) revert BadKeyLength();
        OWNER = owner;
        VERIFIER = verifier;
        KEY_POINTER = MLDSAPublicKeys.store(key);
        KEY_HASH = keccak256(key);
    }

    // ---------------------------------------------------------------------------------------------- deposits

    receive() external payable {
        _deposit();
    }

    function deposit() external payable {
        _deposit();
    }

    function _deposit() private nonReentrant {
        if (!armed) revert NotArmed();
        if (msg.value == 0) revert ZeroAmount();
        if (address(this).balance > DEPOSIT_CAP) revert OverDepositCap();
        (uint64 entry, uint64 prev) = _record();
        emit Deposited(entry, prev, msg.sender, msg.value);
    }

    // ------------------------------------------------------------------------- owner: wallet + post-quantum key

    /// @notice Proves on chain that the post-quantum key works, and opens the treasury for deposits.
    function arm(uint64 deadline, bytes calldata keySignature) external onlyOwner nonReentrant {
        if (armed) revert AlreadyArmed();
        _useKey(armDigest(opNonce, deadline), deadline, keySignature);
        armed = true;
        (uint64 entry, uint64 prev) = _record();
        emit Armed(entry, prev);
    }

    /// @notice Sends ETH out. Works while frozen: freezing stops agents, never the owner.
    function withdraw(address payable to, uint256 amount, uint64 deadline, bytes calldata keySignature)
        external
        onlyOwner
        nonReentrant
    {
        if (to == address(0) || to == address(this)) revert BadRecipient();
        if (amount == 0) revert ZeroAmount();
        _useKey(withdrawDigest(to, amount, opNonce, deadline), deadline, keySignature);
        (uint64 entry, uint64 prev) = _record();
        emit Withdrawn(entry, prev, to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice Opens an allowance for one agent and one recipient. Its terms can never be changed, only revoked.
    function setAllowance(Allowance calldata a, uint64 deadline, bytes calldata keySignature)
        external
        onlyOwner
        nonReentrant
        returns (uint256 id)
    {
        if (
            a.agent == address(0) || a.agent == OWNER || a.agent == address(this) || a.recipient == address(0)
                || a.recipient == address(this) || a.maxPerTx == 0 || a.maxPerTx > a.maxPerPeriod
                || a.maxPerPeriod > a.maxTotal || a.period < MIN_PERIOD || a.period > MAX_PERIOD
                || a.validUntil <= block.timestamp || a.validUntil > block.timestamp + MAX_VALIDITY
        ) revert BadAllowance();
        if (_open.length >= MAX_OPEN) revert TooManyOpen();
        _useKey(allowanceDigest(a, opNonce, deadline), deadline, keySignature);
        id = _allowances.length;
        _allowances.push(a);
        _usage[id].startedAt = uint64(block.timestamp);
        _open.push(id);
        (uint64 entry, uint64 prev) = _record();
        emit AllowanceSet(entry, prev, id, a);
    }

    /// @notice Lets agents spend again after a freeze.
    function unfreeze(uint64 deadline, bytes calldata keySignature) external onlyOwner nonReentrant {
        if (!frozen) revert NotFrozen();
        _useKey(unfreezeDigest(opNonce, deadline), deadline, keySignature);
        frozen = false;
        (uint64 entry, uint64 prev) = _record();
        emit Unfrozen(entry, prev);
    }

    /// @notice Sends out an ERC-20 token that ended up here by mistake. The treasury itself only works with ETH.
    function recoverToken(address token, address to, uint256 amount, uint64 deadline, bytes calldata keySignature)
        external
        onlyOwner
        nonReentrant
    {
        if (to == address(0) || to == address(this)) revert BadRecipient();
        if (amount == 0) revert ZeroAmount();
        _useKey(recoverDigest(token, to, amount, opNonce, deadline), deadline, keySignature);
        (uint64 entry, uint64 prev) = _record();
        emit TokenRecovered(entry, prev, token, to, amount);
        if (token.code.length == 0) revert TransferFailed();
        (bool ok, bytes memory ret) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (ret.length != 0 && (ret.length < 32 || !abi.decode(ret, (bool))))) revert TransferFailed();
    }

    // ------------------------------------------------------------------------------------- owner: wallet alone

    /// @notice Stops every agent in this block. Signatures made before the freeze stop working too.
    function freeze() external onlyOwner nonReentrant {
        if (frozen) revert AlreadyFrozen();
        frozen = true;
        opNonce++;
        (uint64 entry, uint64 prev) = _record();
        emit Frozen(entry, prev);
    }

    /// @notice Ends one allowance for good. Also frees the slot of an allowance that has expired.
    function revoke(uint256 id) external onlyOwner nonReentrant {
        Usage storage u = _usage[id];
        if (u.startedAt == 0 || u.revoked) revert NotOpen();
        u.revoked = true;
        uint256 last = _open.length - 1;
        for (uint256 i; i <= last; ++i) {
            if (_open[i] == id) {
                _open[i] = _open[last];
                _open.pop();
                break;
            }
        }
        (uint64 entry, uint64 prev) = _record();
        emit AllowanceRevoked(entry, prev, id);
    }

    // ------------------------------------------------------------------------------------------------- agent

    /// @notice Pays `amount` to the allowance's recipient. Only its agent can call, only inside its limits.
    /// @param note Free 32 bytes written to the history (an invoice number, for example). It is public.
    function spend(uint256 id, uint256 amount, bytes32 note) external nonReentrant {
        Refusal reason = checkSpend(id, msg.sender, amount);
        if (reason != Refusal.NONE) revert SpendRefused(reason);
        Allowance storage a = _allowances[id];
        Usage storage u = _usage[id];
        uint64 window = _windowOf(a, u);
        if (u.window != window) {
            u.window = window;
            u.spentInWindow = 0;
        }
        // checkSpend bounds amount by maxTotal, a uint128
        u.spentInWindow += uint128(amount);
        u.spentTotal += uint128(amount);
        address recipient = a.recipient;
        (uint64 entry, uint64 prev) = _record();
        emit Spent(entry, prev, id, msg.sender, recipient, amount, note);
        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ------------------------------------------------------------------------------------------------- views

    /// @notice The first reason a spend would be refused now, or NONE.
    function checkSpend(uint256 id, address caller, uint256 amount) public view returns (Refusal) {
        Usage storage u = _usage[id];
        if (u.startedAt == 0) return Refusal.UNKNOWN_ALLOWANCE;
        Allowance storage a = _allowances[id];
        if (caller != a.agent) return Refusal.NOT_AGENT;
        if (frozen) return Refusal.FROZEN;
        if (u.revoked) return Refusal.REVOKED;
        if (block.timestamp > a.validUntil) return Refusal.EXPIRED;
        if (amount == 0) return Refusal.ZERO_AMOUNT;
        if (amount > a.maxPerTx) return Refusal.OVER_TX_LIMIT;
        uint256 inWindow = u.window == _windowOf(a, u) ? u.spentInWindow : 0;
        if (inWindow + amount > a.maxPerPeriod) return Refusal.OVER_PERIOD_LIMIT;
        if (uint256(u.spentTotal) + amount > a.maxTotal) return Refusal.OVER_TOTAL_LIMIT;
        if (amount > address(this).balance) return Refusal.NOT_ENOUGH_ETH;
        return Refusal.NONE;
    }

    function allowanceCount() external view returns (uint256) {
        return _allowances.length;
    }

    /// @notice Terms and use of one allowance, plus what is left in the current period (limits only, not the balance).
    function allowanceOf(uint256 id) external view returns (Allowance memory a, Usage memory u, uint256 leftInPeriod) {
        a = _allowances[id];
        u = _usage[id];
        uint256 inWindow = u.window == _windowOf(_allowances[id], _usage[id]) ? u.spentInWindow : 0;
        uint256 leftPeriod = a.maxPerPeriod - inWindow;
        uint256 leftTotal = a.maxTotal - u.spentTotal;
        leftInPeriod = leftPeriod < leftTotal ? leftPeriod : leftTotal;
    }

    /// @notice Ids that have not been revoked. An expired allowance stays listed until it is revoked.
    function openAllowances() external view returns (uint256[] memory) {
        return _open;
    }

    /// @notice The most that could still leave through agents if every open allowance were used to its total.
    function agentExposure() external view returns (uint256 sum) {
        for (uint256 i; i < _open.length; ++i) {
            uint256 id = _open[i];
            if (block.timestamp <= _allowances[id].validUntil) sum += _allowances[id].maxTotal - _usage[id].spentTotal;
        }
        if (sum > address(this).balance) sum = address(this).balance;
    }

    function publicKey() external view returns (bytes memory) {
        return MLDSAPublicKeys.load(KEY_POINTER);
    }

    function domainSeparator() public view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }

    function armDigest(uint256 nonce, uint64 deadline) public view returns (bytes32) {
        return _typed(keccak256(abi.encode(ARM_TYPEHASH, nonce, deadline)));
    }

    function withdrawDigest(address to, uint256 amount, uint256 nonce, uint64 deadline) public view returns (bytes32) {
        return _typed(keccak256(abi.encode(WITHDRAW_TYPEHASH, to, amount, nonce, deadline)));
    }

    function allowanceDigest(Allowance calldata a, uint256 nonce, uint64 deadline) public view returns (bytes32) {
        return _typed(
            keccak256(
                abi.encode(
                    ALLOWANCE_TYPEHASH,
                    a.agent,
                    a.recipient,
                    a.maxPerTx,
                    a.maxPerPeriod,
                    a.maxTotal,
                    a.period,
                    a.validUntil,
                    nonce,
                    deadline
                )
            )
        );
    }

    function unfreezeDigest(uint256 nonce, uint64 deadline) public view returns (bytes32) {
        return _typed(keccak256(abi.encode(UNFREEZE_TYPEHASH, nonce, deadline)));
    }

    function recoverDigest(address token, address to, uint256 amount, uint256 nonce, uint64 deadline)
        public
        view
        returns (bytes32)
    {
        return _typed(keccak256(abi.encode(RECOVER_TYPEHASH, token, to, amount, nonce, deadline)));
    }

    // ---------------------------------------------------------------------------------------------- internals

    function _typed(bytes32 structHash) private view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    /// Checks the post-quantum signature over `digest` and uses up the nonce the digest was built with.
    function _useKey(bytes32 digest, uint64 deadline, bytes calldata keySignature) private {
        if (block.timestamp > deadline) revert SignatureExpired();
        opNonce++;
        if (!VERIFIER.verify(ML_DSA_65, MLDSAPublicKeys.load(KEY_POINTER), abi.encodePacked(digest), keySignature)) {
            revert BadKeySignature();
        }
    }

    function _windowOf(Allowance storage a, Usage storage u) private view returns (uint64) {
        return uint64((block.timestamp - u.startedAt) / a.period);
    }

    /// Next history entry. On this chain block.number is the Ethereum block, so the chain's own block number comes
    /// from the ArbSys precompile; where that does not answer (a local test node), block.number is the right one.
    function _record() private returns (uint64 entry, uint64 prev) {
        prev = lastHistoryBlock;
        entry = historyLength++;
        (bool ok, bytes memory ret) = address(100).staticcall{gas: 50_000}(hex"a3b1b31d");
        lastHistoryBlock = ok && ret.length == 32 ? uint64(abi.decode(ret, (uint256))) : uint64(block.number);
    }
}
