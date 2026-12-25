// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IMLDSAVerifier} from "mldsa-solidity/IMLDSAVerifier.sol";
import {MLDSAVerifier} from "mldsa-solidity/MLDSAVerifier.sol";
import {MLDSAKeyFactory} from "mldsa-solidity/MLDSAKeyFactory.sol";
import {RealKeyTest} from "./RealKey.t.sol";

/// The same lifecycle against the ML-DSA verifier that already exists on Robinhood Chain.
///   forge test --ffi --match-contract Fork --fork-url <Robinhood Chain RPC>
contract ForkTest is RealKeyTest {
    address constant LIVE_VERIFIER = 0x0D83D8703126c759A9FBFD0bCC1F1e5CCcF4da52;
    address constant LIVE_KEY_FACTORY = 0x0326944c44e407f7923E14851c0bf0d6098c0F35;

    function setUp() public override {
        vm.skip(block.chainid != 4663 || LIVE_VERIFIER.code.length == 0, "needs --fork-url of Robinhood Chain");
        super.setUp();
    }

    function verifierUnderTest() internal pure override returns (IMLDSAVerifier) {
        return IMLDSAVerifier(LIVE_VERIFIER);
    }

    function test_liveVerifier_isThePinnedLibrary() public {
        assertEq(block.chainid, 4663);
        assertEq(MLDSAVerifier(LIVE_VERIFIER).FACTORY(), LIVE_KEY_FACTORY);
        assertEq(LIVE_VERIFIER.codehash, address(new MLDSAVerifier(LIVE_KEY_FACTORY)).codehash);
        // the key factory has its own address as an immutable, so build ours at that address before comparing
        bytes memory live = LIVE_KEY_FACTORY.code;
        deployCodeTo("MLDSAKeyFactory.sol:MLDSAKeyFactory", LIVE_KEY_FACTORY);
        assertEq(keccak256(LIVE_KEY_FACTORY.code), keccak256(live));
    }
}
