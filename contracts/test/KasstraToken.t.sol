// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std/Test.sol";
import {KasstraToken} from "../src/KasstraToken.sol";

contract KasstraTokenTest is Test {
    KasstraToken t;
    address a = makeAddr("a");
    address b = makeAddr("b");

    function setUp() public {
        t = new KasstraToken();
    }

    function test_facts() public view {
        assertEq(t.name(), "KASSTRA");
        assertEq(t.symbol(), "KASSTRA");
        assertEq(t.decimals(), 18);
        assertEq(t.totalSupply(), 1e27);
        assertEq(t.balanceOf(address(this)), 1e27);
        assertEq(t.contractURI(), "https://kasstra.xyz/token.json");
    }

    function testFuzz_transferMovesTheExactAmount(uint256 v) public {
        v = bound(v, 0, 1e27);
        t.transfer(a, v);
        assertEq(t.balanceOf(a), v);
        assertEq(t.balanceOf(address(this)), 1e27 - v);
    }

    function test_toOneself() public {
        t.transfer(address(this), 5);
        assertEq(t.balanceOf(address(this)), 1e27);
    }

    function test_refusals() public {
        vm.expectRevert(KasstraToken.NoRecipient.selector);
        t.transfer(address(0), 1);
        vm.prank(a);
        vm.expectRevert(abi.encodeWithSelector(KasstraToken.NotEnoughBalance.selector, 0, 1));
        t.transfer(b, 1);
        vm.prank(a);
        vm.expectRevert(abi.encodeWithSelector(KasstraToken.NotEnoughAllowance.selector, 0, 1));
        t.transferFrom(address(this), b, 1);
    }

    function test_allowance() public {
        t.approve(a, 10);
        vm.prank(a);
        t.transferFrom(address(this), b, 4);
        assertEq(t.allowance(address(this), a), 6);
        t.approve(a, type(uint256).max);
        vm.prank(a);
        t.transferFrom(address(this), b, 4);
        assertEq(t.allowance(address(this), a), type(uint256).max);
        assertEq(t.balanceOf(b), 8);
    }
}
