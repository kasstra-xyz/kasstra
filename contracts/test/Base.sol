// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std/Test.sol";
import {IMLDSAVerifier, ParamSet} from "mldsa-solidity/IMLDSAVerifier.sol";
import {KasstraFactory} from "../src/KasstraFactory.sol";
import {KasstraTreasury} from "../src/KasstraTreasury.sol";

/// Stand-in verifier for fast unit tests: a "signature" is keccak256(key, message). The real verifier is used in
/// RealKey.t.sol and Fork.t.sol.
contract HashVerifier {
    function supportsParamSet(ParamSet) external pure returns (bool) {
        return true;
    }

    function verify(ParamSet, bytes calldata pk, bytes calldata m, bytes calldata sig) external pure returns (bool) {
        return sig.length == 32 && bytes32(sig) == keccak256(abi.encodePacked(pk, m));
    }
}

abstract contract Base is Test {
    KasstraFactory factory;
    KasstraTreasury t;
    bytes key;
    address owner = makeAddr("owner");
    address agent = makeAddr("agent");
    address shop = makeAddr("shop");
    uint64 deadline;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        deadline = uint64(vm.getBlockTimestamp() + 1 hours);
        factory = new KasstraFactory(IMLDSAVerifier(address(new HashVerifier())));
        key = new bytes(1952);
        key[0] = 0xEF; // the hardest first byte for code storage
        key[1951] = 0x01;
        vm.prank(owner);
        t = KasstraTreasury(payable(factory.createTreasury(key)));
        vm.deal(address(this), 100 ether);
    }

    function sign(bytes32 digest) internal view returns (bytes memory) {
        return abi.encodePacked(keccak256(abi.encodePacked(key, digest)));
    }

    function arm() internal {
        bytes memory s = sign(t.armDigest(t.opNonce(), deadline));
        vm.prank(owner);
        t.arm(deadline, s);
    }

    function fund(uint256 v) internal {
        t.deposit{value: v}();
    }

    function terms() internal view returns (KasstraTreasury.Allowance memory) {
        return KasstraTreasury.Allowance({
            agent: agent,
            recipient: shop,
            maxPerTx: 0.01 ether,
            maxPerPeriod: 0.02 ether,
            maxTotal: 0.05 ether,
            period: 1 days,
            validUntil: uint64(vm.getBlockTimestamp() + 30 days)
        });
    }

    function allow(KasstraTreasury.Allowance memory a) internal returns (uint256 id) {
        bytes memory s = sign(t.allowanceDigest(a, t.opNonce(), deadline));
        vm.prank(owner);
        id = t.setAllowance(a, deadline, s);
    }

    function unfreeze() internal {
        bytes memory s = sign(t.unfreezeDigest(t.opNonce(), deadline));
        vm.prank(owner);
        t.unfreeze(deadline, s);
    }

    function pay(uint256 id, uint256 v) internal {
        vm.prank(agent);
        t.spend(id, v, "");
    }

    function refused(KasstraTreasury.Refusal r) internal {
        vm.expectRevert(abi.encodeWithSelector(KasstraTreasury.SpendRefused.selector, r));
    }
}
