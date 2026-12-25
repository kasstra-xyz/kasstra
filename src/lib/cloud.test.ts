import { test } from "node:test";
import assert from "node:assert/strict";
import { SHAPES, buildShapes, openingOffset, spring } from "./cloud";

test("seven finite shapes of equal size; first and last are the same ball", () => {
  const s = buildShapes(700);
  assert.equal(s.length, SHAPES);
  for (const a of s) {
    assert.equal(a.length, 2100);
    assert.ok(a.every((v) => Number.isFinite(v) && Math.abs(v) < 2.1));
  }
  assert.deepEqual(s[0], s[6]);
});

test("the disc around the pointer is empty, and points at the edge of the reach stay", () => {
  for (let d = 0; d <= 140; d += 1) assert.ok(d + openingOffset(d, 76, 140) >= 76 - 1e-9);
  assert.equal(openingOffset(140, 76, 140), 0);
  assert.equal(openingOffset(10, 0, 140), 0);
});

test("points settle in the opening and return after the pointer leaves", () => {
  let o = 0;
  let v = 0;
  for (let i = 0; i < 60; i++) [o, v] = spring(o, v, 76, 1);
  assert.ok(Math.abs(o - 76) < 1);
  for (let i = 0; i < 60; i++) [o, v] = spring(o, v, 0, 1);
  assert.ok(Math.abs(o) < 1);
});
