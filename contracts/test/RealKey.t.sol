// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Base} from "./Base.sol";
import {console} from "forge-std/console.sol";
import {IMLDSAVerifier, ML_DSA_65} from "mldsa-solidity/IMLDSAVerifier.sol";
import {MLDSA} from "mldsa-solidity/MLDSA.sol";
import {MLDSAKeyFactory} from "mldsa-solidity/MLDSAKeyFactory.sol";
import {MLDSAVerifier} from "mldsa-solidity/MLDSAVerifier.sol";
import {KasstraFactory} from "../src/KasstraFactory.sol";
import {KasstraTreasury} from "../src/KasstraTreasury.sol";

/// Real ML-DSA-65 keys and signatures (noble library, Node) checked by the real verifier. Needs --ffi.
contract RealKeyTest is Base {
    string constant SEED = "0x1111111111111111111111111111111111111111111111111111111111111111";
    string constant OTHER = "0x2222222222222222222222222222222222222222222222222222222222222222";

    function ffi(string memory mode, string memory seed, string memory d) internal returns (bytes memory) {
        string[] memory c = new string[](5);
        c[0] = "node";
        c[1] = "test/sign.mjs";
        c[2] = mode;
        c[3] = seed;
        c[4] = d;
        return vm.ffi(c);
    }

    function verifierUnderTest() internal virtual returns (IMLDSAVerifier) {
        return new MLDSAVerifier(address(new MLDSAKeyFactory()));
    }

    function setUp() public virtual override {
        deadline = uint64(block.timestamp + 1 hours);
        factory = new KasstraFactory(verifierUnderTest());
        key = ffi("pk", SEED, "");
        vm.prank(owner);
        uint256 g = gasleft();
        t = KasstraTreasury(payable(factory.createTreasury(key)));
        console.log("createTreasury gas", g - gasleft());
        vm.deal(address(this), 10 ether);
    }

    function test_lifecycle_realSignatures() public {
        bytes memory s = ffi("sig", SEED, vm.toString(t.armDigest(0, deadline)));
        assertEq(s.length, 3309);
        vm.prank(owner);
        uint256 g = gasleft();
        t.arm(deadline, s);
        console.log("arm gas", g - gasleft());
        g = gasleft();
        fund(0.05 ether);
        console.log("deposit gas", g - gasleft());

        KasstraTreasury.Allowance memory a = terms();
        s = ffi("sig", SEED, vm.toString(t.allowanceDigest(a, t.opNonce(), deadline)));
        vm.prank(owner);
        g = gasleft();
        uint256 id = t.setAllowance(a, deadline, s);
        console.log("setAllowance gas", g - gasleft());
        vm.prank(agent);
        g = gasleft();
        t.spend(id, 0.01 ether, "");
        console.log("spend gas", g - gasleft());
        refused(KasstraTreasury.Refusal.OVER_TX_LIMIT);
        pay(id, 0.011 ether);

        vm.prank(owner);
        g = gasleft();
        t.freeze();
        console.log("freeze gas", g - gasleft());
        refused(KasstraTreasury.Refusal.FROZEN);
        pay(id, 1);

        bytes32 d = t.withdrawDigest(shop, 0.01 ether, t.opNonce(), deadline);
        // wallet only
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, "");
        // another person's post-quantum key
        s = ffi("sig", OTHER, vm.toString(d));
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        s = ffi("sig", SEED, vm.toString(d));
        // one flipped bit
        s[1000] ^= 0x01;
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        s[1000] ^= 0x01;
        // key only
        vm.prank(agent);
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        // both
        vm.prank(owner);
        g = gasleft();
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        uint256 used = g - gasleft();
        console.log("withdraw gas", used);
        assertLt(used, 16_000_000);
        assertEq(shop.balance, 0.02 ether);
    }
}

/// NIST ACVP ML-DSA-sigVer-FIPS204 vectors for ML-DSA-65 (the copy shipped with the verifier library), run against the
/// library the verifier is built from. Contexts are part of these vectors, so the context entry point is used.
contract AcvpTest is Base {
    function setUp() public override {}

    function verify(bytes calldata pk, bytes calldata ctx, bytes calldata m, bytes calldata sig)
        external
        view
        returns (bool)
    {
        return MLDSA.verifyWithContext(ML_DSA_65, pk, ctx, m, sig);
    }

    function test_acvp_mldsa65_external() public view {
        string memory j = vm.readFile("lib/mldsa-solidity/test/mldsa/acvp.json");
        bytes[] memory pk = vm.parseJsonBytesArray(j, ".mldsa65.external.pk");
        bytes[] memory ctx = vm.parseJsonBytesArray(j, ".mldsa65.external.ctx");
        bytes[] memory m = vm.parseJsonBytesArray(j, ".mldsa65.external.msg");
        bytes[] memory sig = vm.parseJsonBytesArray(j, ".mldsa65.external.sig");
        bool[] memory passed = vm.parseJsonBoolArray(j, ".mldsa65.external.passed");
        uint256 good;
        for (uint256 i; i < pk.length; ++i) {
            assertEq(this.verify(pk[i], ctx[i], m[i], sig[i]), passed[i]);
            if (passed[i]) good++;
        }
        assertEq(pk.length, 15);
        assertGt(good, 0);
        assertLt(good, 15);
    }
}
