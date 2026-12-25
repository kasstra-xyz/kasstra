// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

/// @title KASSTRA token
/// @notice Plain ERC-20. The supply is made once and never changes. There is no owner and no rule on transfers: the 3% on trades is
/// taken by KasstraToll in the Uniswap v4 pool. KASSTRA treasuries do not use this token.
contract KasstraToken {
    string public constant name = "KASSTRA";
    string public constant symbol = "KASSTRA";
    uint8 public constant decimals = 18;
    uint256 public constant totalSupply = 1_000_000_000 ether;

    string public constant website = "https://kasstra.xyz";
    string public constant twitter = "https://x.com/kasstra_xyz";
    string public constant github = "https://github.com/kasstra-xyz/kasstra";
    string public constant logo = "https://kasstra.xyz/brand/token.webp";
    string public constant description = "The KASSTRA token on Robinhood Chain. KASSTRA treasuries work without it.";
    string private constant METADATA = "https://kasstra.xyz/token.json";

    mapping(address holder => uint256) public balanceOf;
    mapping(address holder => mapping(address spender => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    error NotEnoughBalance(uint256 held, uint256 wanted);
    error NotEnoughAllowance(uint256 allowed, uint256 wanted);
    error NoRecipient();

    /// @dev Everything goes to the creator, KasstraLaunch, which puts it into the pool within the same transaction.
    constructor() {
        balanceOf[msg.sender] = totalSupply;
        emit Transfer(address(0), msg.sender, totalSupply);
    }

    /// @notice Metadata file with the picture and the links (ERC-7572 name).
    function contractURI() external pure returns (string memory) {
        return METADATA;
    }

    /// @notice The same file under the name that some trading sites ask for.
    function tokenURI() external pure returns (string memory) {
        return METADATA;
    }

    /// @notice The links in the order that launchpads on this chain use. An empty text means there is none.
    function socials() external pure returns (string memory x, string memory telegram, string memory discord, string memory site, string memory other) {
        return (twitter, "", "", website, "");
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 left = allowance[from][msg.sender];
        if (left < value) revert NotEnoughAllowance(left, value);
        if (left != type(uint256).max) allowance[from][msg.sender] = left - value;
        _transfer(from, to, value);
        return true;
    }

    function _transfer(address from, address to, uint256 value) private {
        if (to == address(0)) revert NoRecipient();
        uint256 held = balanceOf[from];
        if (held < value) revert NotEnoughBalance(held, value);
        balanceOf[from] = held - value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
