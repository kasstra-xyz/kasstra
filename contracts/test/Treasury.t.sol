// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Base, HashVerifier} from "./Base.sol";
import {IMLDSAVerifier} from "mldsa-solidity/IMLDSAVerifier.sol";
import {KasstraFactory} from "../src/KasstraFactory.sol";
import {KasstraTreasury} from "../src/KasstraTreasury.sol";
import {Vm} from "forge-std/Vm.sol";

contract Token {
    mapping(address => uint256) public balanceOf;
    bool public quiet;

    constructor(bool q) {
        quiet = q;
    }

    function mint(address a, uint256 v) external {
        balanceOf[a] += v;
    }

    function transfer(address to, uint256 v) external returns (bool) {
        balanceOf[msg.sender] -= v;
        balanceOf[to] += v;
        if (quiet) {
            assembly {
                return(0, 0)
            }
        }
        return true;
    }
}

contract Rejects {}

/// A recipient that is also the agent and calls back into the treasury while being paid.
contract Reenter {
    KasstraTreasury t;
    uint8 public mode;
    bytes public lastError;
    bool public sawSuccess;

    constructor(KasstraTreasury t_) {
        t = t_;
    }

    function set(uint8 m) external {
        mode = m;
    }

    function go(uint256 id, uint256 v) external {
        t.spend(id, v, "");
    }

    receive() external payable {
        bool ok;
        if (mode == 1) (ok, lastError) = address(t).call(abi.encodeCall(t.spend, (0, msg.value, "")));
        if (mode == 2) (ok, lastError) = address(t).call{value: msg.value}("");
        if (mode == 3) (ok, lastError) = address(t).call(abi.encodeCall(t.freeze, ()));
        if (ok) sawSuccess = true;
    }
}

contract ForceSend {
    constructor(address payable to) payable {
        selfdestruct(to);
    }
}

contract TreasuryTest is Base {
    // ---------------------------------------------------------------- creation, arming, deposits
    function test_factory_index() public view {
        assertEq(factory.treasuryCount(), 1);
        assertEq(factory.treasuryAt(0), address(t));
        assertEq(factory.treasuriesOf(owner)[0], address(t));
        assertTrue(factory.isTreasury(address(t)));
        assertEq(t.OWNER(), owner);
        assertEq(keccak256(t.publicKey()), keccak256(key));
        assertEq(t.KEY_HASH(), keccak256(key));
    }

    function test_factory_refusesBadInput() public {
        vm.expectRevert(KasstraTreasury.BadKeyLength.selector);
        factory.createTreasury(new bytes(1951));
        vm.expectRevert(KasstraTreasury.BadKeyLength.selector);
        factory.createTreasury("");
        vm.expectRevert(KasstraFactory.UnsuitableVerifier.selector);
        new KasstraFactory(IMLDSAVerifier(address(0xdead)));
    }

    function test_deposit_refusedUntilArmed() public {
        vm.expectRevert(KasstraTreasury.NotArmed.selector);
        t.deposit{value: 1}();
        (bool ok,) = address(t).call{value: 1}("");
        assertFalse(ok);
        arm();
        fund(1);
        (ok,) = address(t).call{value: 2}("");
        assertTrue(ok);
        assertEq(address(t).balance, 3);
    }

    function test_arm_needsBoth_andOnlyOnce() public {
        bytes memory s = sign(t.armDigest(0, deadline));
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.arm(deadline, s);
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.arm(deadline, "");
        arm();
        s = sign(t.armDigest(1, deadline));
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.AlreadyArmed.selector);
        t.arm(deadline, s);
    }

    function test_depositCap_exact() public {
        arm();
        fund(t.DEPOSIT_CAP());
        vm.expectRevert(KasstraTreasury.OverDepositCap.selector);
        t.deposit{value: 1}();
        vm.expectRevert(KasstraTreasury.ZeroAmount.selector);
        t.deposit{value: 0}();
    }

    function test_forcedEth_canStillBeWithdrawn() public {
        arm();
        new ForceSend{value: 1 ether}(payable(address(t)));
        assertEq(address(t).balance, 1 ether);
        bytes memory s = sign(t.withdrawDigest(shop, 1 ether, t.opNonce(), deadline));
        vm.prank(owner);
        t.withdraw(payable(shop), 1 ether, deadline, s);
        assertEq(shop.balance, 1 ether);
    }

    // ---------------------------------------------------------------- withdraw: two signatures
    function _w(address to, uint256 v) internal view returns (bytes memory) {
        return sign(t.withdrawDigest(to, v, t.opNonce(), deadline));
    }

    function test_withdraw_walletAlone_refused() public {
        arm();
        fund(0.05 ether);
        vm.startPrank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(owner), 0.01 ether, deadline, "");
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(owner), 0.01 ether, deadline, new bytes(32));
        vm.stopPrank();
        assertEq(address(t).balance, 0.05 ether);
    }

    function test_withdraw_keyAlone_refused() public {
        arm();
        fund(0.05 ether);
        bytes memory s = _w(shop, 0.01 ether);
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
    }

    function test_withdraw_both_andNoReplay() public {
        arm();
        fund(0.05 ether);
        bytes memory s = _w(shop, 0.01 ether);
        vm.startPrank(owner);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        assertEq(shop.balance, 0.01 ether);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
    }

    function test_withdraw_everyFieldIsBound() public {
        arm();
        fund(0.05 ether);
        bytes memory s = _w(shop, 0.01 ether);
        vm.startPrank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(agent), 0.01 ether, deadline, s);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether + 1, deadline, s);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline + 1, s);
        uint256 id = 31337; // a literal: the optimizer may re-read block.chainid
        vm.chainId(id + 1);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        vm.chainId(id);
        // the same key and owner on another treasury
        KasstraTreasury t2 = KasstraTreasury(payable(factory.createTreasury(key)));
        t2.arm(deadline, sign(t2.armDigest(0, deadline)));
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t2.withdraw(payable(shop), 0.01 ether, deadline, s);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
    }

    function test_signature_forOneAction_failsForAnother() public {
        arm();
        fund(0.05 ether);
        vm.prank(owner);
        t.freeze();
        bytes memory s = sign(t.unfreezeDigest(t.opNonce(), deadline));
        vm.startPrank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 1, deadline, s);
    }

    function test_deadline_exactSecond() public {
        arm();
        fund(0.05 ether);
        bytes memory s = _w(shop, 1);
        vm.warp(uint256(deadline) + 1);
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.SignatureExpired.selector);
        t.withdraw(payable(shop), 1, deadline, s);
        vm.warp(deadline);
        vm.prank(owner);
        t.withdraw(payable(shop), 1, deadline, s);
    }

    function test_withdraw_badRecipient_zero_failedTransfer() public {
        arm();
        fund(0.05 ether);
        address r = address(new Rejects());
        bytes memory s = _w(r, 1);
        uint256 n = t.opNonce();
        vm.startPrank(owner);
        vm.expectRevert(KasstraTreasury.BadRecipient.selector);
        t.withdraw(payable(address(0)), 1, deadline, s);
        vm.expectRevert(KasstraTreasury.BadRecipient.selector);
        t.withdraw(payable(address(t)), 1, deadline, s);
        vm.expectRevert(KasstraTreasury.ZeroAmount.selector);
        t.withdraw(payable(shop), 0, deadline, s);
        vm.expectRevert(KasstraTreasury.TransferFailed.selector);
        t.withdraw(payable(r), 1, deadline, s);
        assertEq(t.opNonce(), n); // nothing was used up
    }

    // ---------------------------------------------------------------- allowances
    function test_allowance_needsBoth() public {
        arm();
        KasstraTreasury.Allowance memory a = terms();
        bytes memory s = sign(t.allowanceDigest(a, t.opNonce(), deadline));
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.setAllowance(a, deadline, s);
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.setAllowance(a, deadline, "");
        a.maxTotal += 1; // changed after signing
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.setAllowance(a, deadline, s);
    }

    function _bad(KasstraTreasury.Allowance memory a) internal {
        bytes memory s = sign(t.allowanceDigest(a, t.opNonce(), deadline));
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadAllowance.selector);
        t.setAllowance(a, deadline, s);
    }

    function test_allowance_badTerms() public {
        KasstraTreasury.Allowance memory a = terms();
        a.agent = address(0);
        _bad(a);
        a.agent = owner; // the wallet alone must never be able to spend
        _bad(a);
        a.agent = address(t);
        _bad(a);
        a = terms();
        a.recipient = address(0);
        _bad(a);
        a.recipient = address(t);
        _bad(a);
        a = terms();
        a.maxPerTx = 0;
        _bad(a);
        a = terms();
        a.maxPerTx = a.maxPerPeriod + 1;
        _bad(a);
        a = terms();
        a.maxPerPeriod = a.maxTotal + 1;
        _bad(a);
        a = terms();
        a.period = 1 hours - 1;
        _bad(a);
        a.period = 30 days + 1;
        _bad(a);
        a = terms();
        a.validUntil = uint64(vm.getBlockTimestamp());
        _bad(a);
        a.validUntil = uint64(vm.getBlockTimestamp() + 90 days + 1);
        _bad(a);
    }

    function test_spend_insideLimits_andEachLimit() public {
        arm();
        fund(0.1 ether);
        uint256 id = allow(terms());
        pay(id, 0.01 ether);
        assertEq(shop.balance, 0.01 ether);
        refused(KasstraTreasury.Refusal.OVER_TX_LIMIT);
        pay(id, 0.01 ether + 1);
        pay(id, 0.01 ether);
        refused(KasstraTreasury.Refusal.OVER_PERIOD_LIMIT);
        pay(id, 1);
        vm.warp(vm.getBlockTimestamp() + 1 days - 1);
        refused(KasstraTreasury.Refusal.OVER_PERIOD_LIMIT);
        pay(id, 1);
        vm.warp(vm.getBlockTimestamp() + 1);
        pay(id, 0.01 ether);
        pay(id, 0.01 ether);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        pay(id, 0.01 ether);
        refused(KasstraTreasury.Refusal.OVER_TOTAL_LIMIT);
        pay(id, 1);
        assertEq(shop.balance, 0.05 ether);
        (,, uint256 left) = t.allowanceOf(id);
        assertEq(left, 0);
    }

    function test_spend_refusals() public {
        arm();
        fund(0.005 ether);
        uint256 id = allow(terms());
        refused(KasstraTreasury.Refusal.UNKNOWN_ALLOWANCE);
        pay(9, 1);
        refused(KasstraTreasury.Refusal.NOT_AGENT);
        vm.prank(owner);
        t.spend(id, 1, "");
        refused(KasstraTreasury.Refusal.ZERO_AMOUNT);
        pay(id, 0);
        refused(KasstraTreasury.Refusal.NOT_ENOUGH_ETH);
        pay(id, 0.006 ether);
    }

    function test_expiry_exactSecond() public {
        arm();
        fund(0.01 ether);
        KasstraTreasury.Allowance memory a = terms();
        uint256 id = allow(a);
        vm.warp(a.validUntil);
        pay(id, 1);
        vm.warp(uint256(a.validUntil) + 1);
        refused(KasstraTreasury.Refusal.EXPIRED);
        pay(id, 1);
        assertEq(t.agentExposure(), 0);
        vm.prank(owner);
        t.revoke(id); // frees the slot
        assertEq(t.openAllowances().length, 0);
    }

    function test_hugeAmount_doesNotWrap() public {
        arm();
        fund(0.1 ether);
        KasstraTreasury.Allowance memory a = terms();
        a.maxPerTx = a.maxPerPeriod = a.maxTotal = type(uint128).max;
        uint256 id = allow(a);
        pay(id, 1);
        refused(KasstraTreasury.Refusal.OVER_TX_LIMIT);
        pay(id, type(uint256).max);
        refused(KasstraTreasury.Refusal.OVER_PERIOD_LIMIT);
        pay(id, type(uint128).max);
    }

    // ---------------------------------------------------------------- freeze and revoke: wallet alone
    function test_freeze_stopsAgents_notOwner() public {
        arm();
        fund(0.05 ether);
        uint256 id = allow(terms());
        vm.prank(agent);
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.freeze();
        vm.prank(owner);
        t.freeze();
        refused(KasstraTreasury.Refusal.FROZEN);
        pay(id, 1);
        bytes memory s = _w(shop, 0.01 ether);
        vm.prank(owner);
        t.withdraw(payable(shop), 0.01 ether, deadline, s);
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.unfreeze(deadline, "");
        s = sign(t.unfreezeDigest(t.opNonce(), deadline));
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.unfreeze(deadline, s);
        unfreeze();
        pay(id, 1);
    }

    function test_freeze_killsOlderSignatures_andCannotBlockTheOwner() public {
        arm();
        fund(0.05 ether);
        bytes memory old = _w(shop, 0.01 ether);
        vm.startPrank(owner);
        t.freeze();
        vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
        t.withdraw(payable(shop), 0.01 ether, deadline, old);
        // someone who holds only the wallet cannot keep moving the nonce
        vm.expectRevert(KasstraTreasury.AlreadyFrozen.selector);
        t.freeze();
        vm.stopPrank();
        unfreeze();
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.NotFrozen.selector);
        t.unfreeze(deadline, "");
    }

    function test_revoke_isFinal() public {
        arm();
        fund(0.05 ether);
        uint256 a = allow(terms());
        uint256 b = allow(terms());
        vm.expectRevert(KasstraTreasury.NotOwner.selector);
        t.revoke(a);
        vm.startPrank(owner);
        t.revoke(a);
        vm.expectRevert(KasstraTreasury.NotOpen.selector);
        t.revoke(a);
        vm.expectRevert(KasstraTreasury.NotOpen.selector);
        t.revoke(77);
        vm.stopPrank();
        refused(KasstraTreasury.Refusal.REVOKED);
        pay(a, 1);
        pay(b, 1);
        assertEq(t.openAllowances().length, 1);
        assertEq(t.openAllowances()[0], b);
    }

    function test_openLimit_andExposure() public {
        arm();
        fund(0.1 ether);
        for (uint256 i; i < 8; ++i) allow(terms());
        assertEq(t.agentExposure(), 0.1 ether); // 8 x 0.05, capped by the balance
        KasstraTreasury.Allowance memory a = terms();
        bytes memory s = sign(t.allowanceDigest(a, t.opNonce(), deadline));
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.TooManyOpen.selector);
        t.setAllowance(a, deadline, s);
        vm.prank(owner);
        t.revoke(3);
        assertEq(allow(a), 8);
    }

    // ---------------------------------------------------------------- hostile recipients and tokens
    function test_reentrancy_allDoorsClosed() public {
        arm();
        fund(0.05 ether);
        Reenter r = new Reenter(t);
        KasstraTreasury.Allowance memory a = terms();
        a.agent = address(r);
        a.recipient = address(r);
        uint256 id = allow(a);
        for (uint8 m = 1; m <= 3; ++m) {
            r.set(m);
            r.go(id, 0.001 ether);
            assertFalse(r.sawSuccess());
        }
        assertEq(address(t).balance, 0.047 ether);
    }

    function test_recipientThatRejects_costsNothing() public {
        arm();
        fund(0.05 ether);
        KasstraTreasury.Allowance memory a = terms();
        a.recipient = address(new Rejects());
        uint256 id = allow(a);
        vm.expectRevert(KasstraTreasury.TransferFailed.selector);
        pay(id, 1);
        (, KasstraTreasury.Usage memory u,) = t.allowanceOf(id);
        assertEq(u.spentTotal, 0);
    }

    function _recover(Token k, uint256 v) internal {
        bytes memory s = sign(t.recoverDigest(address(k), shop, v, t.opNonce(), deadline));
        vm.prank(owner);
        t.recoverToken(address(k), shop, v, deadline, s);
    }

    function test_recoverToken() public {
        for (uint256 i; i < 2; ++i) {
            Token k = new Token(i == 1);
            k.mint(address(t), 5);
            vm.prank(owner);
            vm.expectRevert(KasstraTreasury.BadKeySignature.selector);
            t.recoverToken(address(k), shop, 5, deadline, "");
            _recover(k, 5);
            assertEq(k.balanceOf(shop), 5);
        }
        bytes memory s = sign(t.recoverDigest(address(0xdead), shop, 1, t.opNonce(), deadline));
        vm.prank(owner);
        vm.expectRevert(KasstraTreasury.TransferFailed.selector);
        t.recoverToken(address(0xdead), shop, 1, deadline, s);
    }

    // ---------------------------------------------------------------- history
    function test_history_linksEveryEntry() public {
        vm.recordLogs();
        vm.roll(100);
        arm();
        vm.roll(105);
        fund(0.05 ether);
        uint256 id = allow(terms());
        vm.roll(130);
        pay(id, 1);
        Vm.Log[] memory l = vm.getRecordedLogs();
        assertEq(t.historyLength(), 4);
        assertEq(t.lastHistoryBlock(), 130);
        uint256 seen;
        uint64[4] memory prev = [uint64(0), 100, 105, 105];
        for (uint256 i; i < l.length; ++i) {
            if (l[i].emitter != address(t)) continue;
            assertEq(uint256(l[i].topics[1]), seen);
            assertEq(uint64(uint256(bytes32(l[i].data))), prev[seen]);
            seen++;
        }
        assertEq(seen, 4);
    }

    function test_history_usesArbSysWhereItAnswers() public {
        vm.mockCall(address(100), hex"a3b1b31d", abi.encode(uint256(145_000_000)));
        arm();
        assertEq(t.lastHistoryBlock(), 145_000_000);
    }

    // ---------------------------------------------------------------- fuzz
    function testFuzz_spend_neverPassesALimit(uint96[12] memory amounts, uint32[12] memory waits) public {
        arm();
        fund(0.1 ether);
        KasstraTreasury.Allowance memory a = terms();
        uint256 id = allow(a);
        uint256 start = vm.getBlockTimestamp();
        uint256[64] memory perWindow;
        uint256 total;
        for (uint256 i; i < 12; ++i) {
            vm.warp(vm.getBlockTimestamp() + waits[i] % 3 days);
            uint256 v = uint256(amounts[i]) % 0.012 ether;
            KasstraTreasury.Refusal r = t.checkSpend(id, agent, v);
            vm.prank(agent);
            (bool ok,) = address(t).call(abi.encodeCall(t.spend, (id, v, "")));
            assertEq(ok, r == KasstraTreasury.Refusal.NONE);
            if (ok) {
                assertLe(v, a.maxPerTx);
                perWindow[(vm.getBlockTimestamp() - start) / a.period] += v;
                total += v;
                assertLe(perWindow[(vm.getBlockTimestamp() - start) / a.period], a.maxPerPeriod);
                assertLe(total, a.maxTotal);
                assertLe(vm.getBlockTimestamp(), a.validUntil);
            }
        }
        assertEq(shop.balance, total);
    }

    function testFuzz_strangersCannotMoveAnything(address who, bytes calldata junk, uint96 v) public {
        vm.assume(who != owner && who != agent);
        arm();
        fund(0.05 ether);
        uint256 id = allow(terms());
        vm.startPrank(who);
        vm.expectRevert();
        t.withdraw(payable(who), v, deadline, junk);
        vm.expectRevert();
        t.spend(id, v, "");
        vm.expectRevert();
        t.freeze();
        vm.expectRevert();
        t.revoke(id);
        assertEq(address(t).balance, 0.05 ether);
    }
}
