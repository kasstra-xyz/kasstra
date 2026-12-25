// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {ExactInputSingleParams, IPermit2, IPoolManager, IPositionManager, IUniversalRouter, PoolKey} from "./IUniswapV4.sol";
import {KasstraToken} from "./KasstraToken.sol";
import {KasstraToll} from "./KasstraToll.sol";

/// @title Launch of the KASSTRA token, all in the constructor
/// @notice Makes the token and its toll, opens the pool with the whole supply, gives the liquidity position to the burn address, and
/// spends the ETH sent along on a first buy for the deployer. If one step fails, none of it happened. The finished contract only
/// remembers what it made.
contract KasstraLaunch {
    address private constant POOL_MANAGER = 0x8366a39CC670B4001A1121B8F6A443A643e40951;
    address private constant POSITIONS = 0x58daec3116aae6D93017bAAea7749052E8a04fA7;
    address private constant ROUTER = 0x8876789976dEcBfCbBbe364623C63652db8C0904;
    address private constant PERMIT2 = 0x000000000022D473030F116dDEE9F6B43aC78BA3;
    /// @notice Owner of the liquidity position. No key exists for this address.
    address public constant BURN = 0x000000000000000000000000000000000000dEaD;

    int24 private constant SPACING = 60;
    int24 private constant LOW = -887_220;
    /// @dev The opening price, 2.9989 ETH for the whole supply. At this end of the range the position is tokens only.
    int24 private constant HIGH = 196_260;
    uint256 private constant SQRT_LOW = 4_306_310_044;
    uint256 private constant SQRT_HIGH = 1_446_765_894_353_319_399_313_939_355_477_631;

    KasstraToken public immutable token;
    KasstraToll public immutable toll;

    event Launched(address indexed token, address indexed toll, address indexed buyer, uint256 ethSpent, uint256 tokensBought);

    error PriceMismatch();

    /// @param receiver The wallet that the toll pays.
    /// @param salt Found beforehand, so that the toll's address carries the bits Uniswap reads.
    constructor(address receiver, bytes32 salt) payable {
        KasstraToken made = new KasstraToken();
        KasstraToll gate = new KasstraToll{salt: salt}(POOL_MANAGER, address(made), receiver);
        (token, toll) = (made, gate);

        // The pool itself charges nothing. The toll is the only fee.
        PoolKey memory key = PoolKey({currency0: address(0), currency1: address(made), fee: 0, tickSpacing: SPACING, hooks: address(gate)});
        if (IPoolManager(POOL_MANAGER).initialize(key, uint160(SQRT_HIGH)) != HIGH) revert PriceMismatch();

        uint256 supply = made.totalSupply();
        made.approve(PERMIT2, supply);
        IPermit2(PERMIT2).approve(address(made), POSITIONS, uint160(supply), uint48(block.timestamp));
        bytes[] memory steps = new bytes[](2);
        steps[0] = abi.encode(key, LOW, HIGH, (supply << 96) / (SQRT_HIGH - SQRT_LOW), uint128(0), uint128(supply), BURN, bytes(""));
        steps[1] = abi.encode(address(0), address(made));
        IPositionManager(POSITIONS).modifyLiquidities(abi.encode(hex"020d", steps), block.timestamp); // MINT_POSITION, SETTLE_PAIR
        made.approve(PERMIT2, 0);
        // Rounding leaves a few units of the smallest size. They are burned too.
        uint256 dust = made.balanceOf(address(this));
        if (dust != 0) made.transfer(BURN, dust);

        if (msg.value != 0) {
            steps = new bytes[](3);
            steps[0] = abi.encode(ExactInputSingleParams(key, true, uint128(msg.value), 0, 0, ""));
            steps[1] = abi.encode(address(0), msg.value);
            steps[2] = abi.encode(address(made), msg.sender, uint256(0)); // 0 = all of it
            bytes[] memory inputs = new bytes[](1);
            inputs[0] = abi.encode(hex"060c0e", steps); // SWAP_EXACT_IN_SINGLE, SETTLE_ALL, TAKE
            IUniversalRouter(ROUTER).execute{value: msg.value}(hex"10", inputs, block.timestamp);
        }
        emit Launched(address(made), address(gate), msg.sender, msg.value, made.balanceOf(msg.sender));
    }
}
