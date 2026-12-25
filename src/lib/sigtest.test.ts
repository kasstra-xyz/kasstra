import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFunctionData, hexToBytes, parseAbi, type Hex } from "viem";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { VERIFIER } from "@/config/contracts";
import { checkBatch, type Call } from "./relay";
import { answerOf, flipBit, isVerifyData, makeSignatureTest } from "./sigtest";

const ABI = parseAbi(["function verify(uint256,bytes,bytes,bytes) view returns (bool)"]);
const F = `0x${"f".repeat(40)}`;

test("the test signature is real, and the changed one differs in exactly one bit and fails", async () => {
  const t = await makeSignatureTest();
  const [good, changed] = [t.good, t.changed].map((d) => decodeFunctionData({ abi: ABI, data: d }).args.slice(1).map((x) => hexToBytes(x as Hex)));
  assert.equal(ml_dsa65.verify(good[2], good[1], good[0]), true);
  assert.equal(ml_dsa65.verify(changed[2], changed[1], changed[0]), false);
  const bits = good[2].reduce((n, b, i) => n + (b ^ changed[2][i]).toString(2).replaceAll("0", "").length, 0);
  assert.equal(bits, 1);
  assert.notEqual(good[2][t.at], changed[2][t.at]);
  assert.deepEqual(good.slice(0, 2), changed.slice(0, 2));
  assert.deepEqual([...flipBit(new Uint8Array([1, 2]), 1)], [1, 3]);
});

test("the relay serves this one call to the verifier, priced high, and nothing else there", async () => {
  const t = await makeSignatureTest();
  const batch = (tx: Record<string, unknown>, method = "eth_call") => checkBatch([{ method, params: [tx, "latest"] } as Call], F);
  const r = batch({ to: VERIFIER, data: t.good });
  assert.ok("units" in r && r.units === 10 && r.targets.length === 0);
  assert.ok(isVerifyData(t.changed));
  const no = (tx: Record<string, unknown>, method?: string) => assert.ok("error" in batch(tx, method));
  no({ to: VERIFIER, data: "0x" });
  no({ to: VERIFIER, data: `${t.good}00` });
  no({ to: VERIFIER, data: t.good.slice(0, -2) });
  no({ to: VERIFIER, data: `0x${"00".repeat((t.good.length - 2) / 2)}` });
  no({ to: VERIFIER, data: t.good.replace("0102", "0103") });
  no({ to: VERIFIER, data: t.good, value: "0x1" });
  no({ to: VERIFIER, data: t.good, from: F });
  no({ to: VERIFIER, data: t.good }, "eth_estimateGas");
  no({ to: `0x${"a".repeat(40)}`, data: t.good });
});

test("only a plain true or false counts as an answer", () => {
  assert.equal(answerOf(`0x${"0".repeat(63)}1`), true);
  assert.equal(answerOf(`0x${"0".repeat(64)}`), false);
  for (const x of ["0x", null, undefined, `0x${"0".repeat(63)}2`]) assert.equal(answerOf(x), null);
});
