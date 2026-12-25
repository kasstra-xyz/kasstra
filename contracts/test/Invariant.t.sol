// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Base} from "./Base.sol";
import {KasstraTreasury} from "../src/KasstraTreasury.sol";

/// Random sequences by an owner, agents and strangers. The accounting is kept outside the treasury.
contract Actor is Base {
    uint256 public deposited;
    uint256 public withdrawn;
    uint256 public spent;
    bool public spentWhileFrozen;
    uint256 public entries;

    function setUp() public override {}

    function init() external {
        Base.setUp();
        arm();
        entries = 1;
    }

    function treasury() external view returns (KasstraTreasury) {
        return t;
    }

    function shopAddress() external view returns (address) {
        return shop;
    }

    function doDeposit(uint96 v) external {
        (bool ok,) = address(t).call{value: v % 0.06 ether}("");
        if (ok) {
            deposited += v % 0.06 ether;
            entries++;
        }
    }

    function doWithdraw(uint96 v, bool withKey) external {
        uint256 amount = v % 0.06 ether;
        deadline = uint64(vm.getBlockTimestamp() + 1);
        bytes memory s = withKey ? sign(t.withdrawDigest(owner, amount, t.opNonce(), deadline)) : bytes("");
        vm.prank(owner);
        (bool ok,) = address(t).call(abi.encodeCall(t.withdraw, (payable(owner), amount, deadline, s)));
        if (ok) {
            require(withKey, "left without the key");
            withdrawn += amount;
            entries++;
        }
    }

    function doAllow(uint96 total, uint32 life) external {
        KasstraTreasury.Allowance memory a = terms();
        a.maxTotal = uint128(0.02 ether + total % 0.05 ether);
        a.validUntil = uint64(vm.getBlockTimestamp() + 1 + life % 80 days);
        deadline = uint64(vm.getBlockTimestamp() + 1);
        if (t.openAllowances().length < 8) {
            allow(a);
            entries++;
        }
    }

    function doSpend(uint8 id, uint96 v) external {
        bool wasFrozen = t.frozen();
        vm.prank(agent);
        uint256 amount = v % 0.012 ether;
        (bool ok,) = address(t).call(abi.encodeCall(t.spend, (id % 10, amount, "")));
        if (ok) {
            spent += amount;
            entries++;
            if (wasFrozen) spentWhileFrozen = true;
        }
    }

    function doFreeze(bool on) external {
        deadline = uint64(vm.getBlockTimestamp() + 1);
        if (on && !t.frozen()) {
            vm.prank(owner);
            t.freeze();
            entries++;
        } else if (!on && t.frozen()) {
            unfreeze();
            entries++;
        }
    }

    function doRevoke(uint8 id) external {
        vm.prank(owner);
        (bool ok,) = address(t).call(abi.encodeCall(t.revoke, (id % 10)));
        if (ok) entries++;
    }

    function wait_(uint32 s) external {
        vm.warp(vm.getBlockTimestamp() + s % 2 days);
    }
}

contract InvariantTest is Base {
    Actor actor;

    function setUp() public override {
        actor = new Actor();
        actor.init();
        vm.deal(address(actor), 100 ether);
        targetContract(address(actor));
        bytes4[] memory s = new bytes4[](7);
        s[0] = Actor.doDeposit.selector;
        s[1] = Actor.doWithdraw.selector;
        s[2] = Actor.doAllow.selector;
        s[3] = Actor.doSpend.selector;
        s[4] = Actor.doFreeze.selector;
        s[5] = Actor.doRevoke.selector;
        s[6] = Actor.wait_.selector;
        targetSelector(FuzzSelector(address(actor), s));
    }

    function invariant_everyWeiIsAccountedFor() public view {
        KasstraTreasury x = actor.treasury();
        assertEq(address(x).balance, actor.deposited() - actor.withdrawn() - actor.spent());
        assertEq(actor.shopAddress().balance, actor.spent());
        assertLe(address(x).balance, x.DEPOSIT_CAP());
    }

    function invariant_noSpendWhileFrozen() public view {
        assertFalse(actor.spentWhileFrozen());
    }

    function invariant_openListAndTotals() public view {
        KasstraTreasury x = actor.treasury();
        uint256 n = x.allowanceCount();
        uint256 open;
        for (uint256 i; i < n; ++i) {
            (KasstraTreasury.Allowance memory a, KasstraTreasury.Usage memory u,) = x.allowanceOf(i);
            assertLe(u.spentTotal, a.maxTotal);
            assertLe(u.spentInWindow, a.maxPerPeriod);
            if (!u.revoked) open++;
        }
        assertEq(open, x.openAllowances().length);
        assertLe(open, 8);
    }

    function invariant_historyHasNoGaps() public view {
        assertEq(actor.treasury().historyLength(), actor.entries());
    }
}
