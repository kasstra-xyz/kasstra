// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IPoolManager, PoolKey, SwapParams} from "./IUniswapV4.sol";

/// @title The gate fee of the ETH/KASSTRA pool
/// @notice Uniswap v4 hook. Of every buy and every sell, 3% of the ETH side waits in this contract until somebody calls `sweep`, which
/// can pay only `receiver`. There is no owner and nothing to configure. It cannot refuse a trade or reach the liquidity.
contract KasstraToll {
    uint256 public constant TOLL_BPS = 300;
    uint256 private constant ALL = 10_000;
    /// @dev Uniswap reads what a hook may do from the last 14 bits of its address. These four: beforeSwap, afterSwap, and an amount
    /// returned by each.
    uint160 private constant HOOK_BITS = 0x3FFF;
    uint160 public constant NEEDED_BITS = (1 << 7) | (1 << 6) | (1 << 3) | (1 << 2);

    address public immutable poolManager;
    address public immutable token;
    /// @notice The only address that is ever paid. Set at creation, for good.
    address public immutable receiver;
    /// @notice ETH paid to `receiver` since the launch, in wei.
    uint256 public paidOut;

    event Swept(address indexed caller, uint256 amount);

    error BadSetup();
    error NotPoolManager();
    error NothingWaiting();
    error ReceiverRefused();

    modifier onlyPoolManager() {
        if (msg.sender != poolManager) revert NotPoolManager();
        _;
    }

    constructor(address poolManager_, address token_, address receiver_) {
        if (poolManager_ == address(0) || token_ == address(0) || receiver_ == address(0)) revert BadSetup();
        if (uint160(address(this)) & HOOK_BITS != NEEDED_BITS) revert BadSetup();
        (poolManager, token, receiver) = (poolManager_, token_, receiver_);
    }

    receive() external payable {}

    /// @notice Pays everything that waits here to `receiver`. Open to everybody: the caller only pays the gas.
    function sweep() external returns (uint256 amount) {
        amount = address(this).balance;
        if (amount == 0) revert NothingWaiting();
        paidOut += amount;
        emit Swept(msg.sender, amount);
        (bool ok,) = receiver.call{value: amount}("");
        if (!ok) revert ReceiverRefused();
    }

    /// @dev Handles trades with a fixed ETH amount (buy: exact ETH in, sell: exact ETH out). The upper half of the second result is
    /// ETH that the trade owes to this contract.
    /// The toll follows the amount asked for. A caller that sets its own price limit and is filled only in part pays it on the whole
    /// amount. The Universal Router has no such limit: its trades are filled completely or revert.
    function beforeSwap(address, PoolKey calldata key, SwapParams calldata swap, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int256, uint24)
    {
        uint256 toll;
        if (_isOurs(key) && _ethIsFixed(swap)) {
            toll = swap.amountSpecified < 0 ? _partOf(uint256(-swap.amountSpecified)) : _addedTo(uint256(swap.amountSpecified));
            _pull(toll);
        }
        return (KasstraToll.beforeSwap.selector, int256(toll << 128), 0);
    }

    /// @dev Handles trades with a fixed token amount, where the pool works out the ETH side first. The upper half of `result` is ETH:
    /// above zero the trader gets it, below zero the trader pays it.
    function afterSwap(address, PoolKey calldata key, SwapParams calldata swap, int256 result, bytes calldata)
        external
        onlyPoolManager
        returns (bytes4, int128)
    {
        uint256 toll;
        if (_isOurs(key) && !_ethIsFixed(swap)) {
            int256 eth = result >> 128;
            toll = eth > 0 ? _partOf(uint256(eth)) : _addedTo(uint256(-eth));
            _pull(toll);
        }
        return (KasstraToll.afterSwap.selector, int128(int256(toll)));
    }

    function _isOurs(PoolKey calldata key) private view returns (bool) {
        return key.currency1 == token && key.currency0 == address(0);
    }

    /// @dev ETH is currency 0: a buy sells it (zeroForOne), and a negative amount fixes what goes in.
    function _ethIsFixed(SwapParams calldata swap) private pure returns (bool) {
        return swap.zeroForOne ? swap.amountSpecified < 0 : swap.amountSpecified > 0;
    }

    /// @dev 3% of an amount that still contains the toll.
    function _partOf(uint256 gross) private pure returns (uint256) {
        return gross * TOLL_BPS / ALL;
    }

    /// @dev The toll on top of an amount without it, so that it is 3% of both together.
    function _addedTo(uint256 net) private pure returns (uint256) {
        return net * TOLL_BPS / (ALL - TOLL_BPS);
    }

    function _pull(uint256 toll) private {
        if (toll != 0) IPoolManager(poolManager).take(address(0), address(this), toll);
    }
}
