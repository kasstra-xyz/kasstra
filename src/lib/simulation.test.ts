import { test } from "node:test";
import assert from "node:assert/strict";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { encodeAbiParameters, encodeErrorResult, encodeEventTopics, hexToBytes, pad, toFunctionSelector, toHex, type Hex } from "viem";
import { FACTORY, VERIFIER } from "@/config/contracts";
import { FACTORY_ABI, TREASURY_ABI, digestOf } from "./treasury";
import { makeActors, prepare, readRun, reasonOf, type Intent } from "./simrun";
import { MAX_SIGNED, MAX_STEPS, nextTreasury, parseSimulation, readSimulation, simTerms, simulationParams, type SimAnswer, type SimRequest } from "./simulation";

const NOW = 1_800_000_000;
const RUN: Intent[] = [{ kind: "create" }, { kind: "arm" }, { kind: "deposit", amount: 10n }, { kind: "allow" }, { kind: "pay", amount: 3n }, { kind: "freeze" }, { kind: "withdraw", amount: 7n, spoil: true }, { kind: "withdraw", amount: 7n, spoil: false }];
type Params = [{ blockStateCalls: { stateOverrides: Record<string, object>; calls: { from: Hex; to: Hex; data: Hex; gas: Hex; value?: Hex }[] }[] }, string];

test("every signature in a run is real and uses the counter the contract will have", async () => {
  const a = await makeActors();
  const r = await prepare(a, RUN, 5, NOW);
  const t = nextTreasury(5);
  const end = BigInt(NOW + 900);
  const sig = (i: number) => hexToBytes((r.steps[i] as { signature: Hex }).signature);
  const good = (i: number, digest: Hex) => ml_dsa65.verify(sig(i), hexToBytes(digest), a.publicKey);
  const until = (r.steps[3] as { validUntil: number }).validUntil;
  const out = digestOf(t, { kind: "withdraw", to: a.owner, amount: 7n }, 3n, end); // arm, allow and freeze moved the counter to 3
  assert.ok(good(1, digestOf(t, { kind: "arm" }, 0n, end)));
  assert.ok(good(3, digestOf(t, { kind: "allow", terms: simTerms(a.agent, a.recipient, until) }, 1n, end)));
  assert.equal(good(6, out), false);
  assert.ok(good(7, out));
});

test("a request can only reach the factory and its next treasury, with bounded gas, and overrides one balance", async () => {
  const r = await prepare(await makeActors(), RUN, 1, NOW);
  assert.ok(parseSimulation(JSON.parse(JSON.stringify(r))));
  const [{ blockStateCalls }, at] = simulationParams(r) as Params;
  assert.equal(at, "latest");
  assert.equal(blockStateCalls.length, 1);
  assert.deepEqual(blockStateCalls[0].stateOverrides, { [r.owner]: { balance: toHex(50_000_000_000_000_000n) } });
  const { calls } = blockStateCalls[0];
  assert.deepEqual([...new Set(calls.map((c) => c.to))], [FACTORY, nextTreasury(1)]);
  assert.ok(calls.every((c) => c.to !== VERIFIER && Number(c.gas) <= 12_000_000));
  assert.ok(calls.reduce((n, c) => n + Number(c.gas), 0) <= 60_000_000);
  assert.equal(calls[4].from, r.agent);
  assert.equal(calls[4].data.slice(0, 10), toFunctionSelector("spend(uint256,uint256,bytes32)"));
});

test("anything missing, extra, too many or out of range is refused", async () => {
  const good = await prepare(await makeActors(), RUN, 1, NOW);
  const no = (change: (r: SimRequest & Record<string, unknown>) => void) => {
    const r = JSON.parse(JSON.stringify(good));
    change(r);
    assert.equal(parseSimulation(r), null);
  };
  no((r) => (r.to = FACTORY));
  no((r) => (r.nonce = 0));
  no((r) => (r.nonce = 1.5));
  no((r) => (r.owner = "0x12"));
  no((r) => (r.publicKey = `${r.publicKey}00`));
  no((r) => (r.steps = []));
  no((r) => r.steps.shift());
  no((r) => r.steps.push({ kind: "create" }));
  no((r) => Object.assign(r.steps[5], { data: "0x" }));
  no((r) => Object.assign(r.steps[4], { amount: "-1" }));
  no((r) => Object.assign(r.steps[4], { amount: "9".repeat(20) }));
  no((r) => Object.assign(r.steps[4], { kind: "toString" }));
  no((r) => Object.assign(r.steps[1], { signature: "0x00" }));
  no((r) => r.steps.push(...Array.from({ length: MAX_STEPS }, () => ({ kind: "freeze" }) as const)));
  no((r) => r.steps.push(...Array.from({ length: MAX_SIGNED }, () => r.steps[1])));
  for (const v of [null, 1, [], "x", {}]) assert.equal(parseSimulation(v), null);
});

const amountLog = (name: string, address: Hex) => ({ address, topics: encodeEventTopics({ abi: TREASURY_ABI, eventName: name, args: { entry: 1n, from: FACTORY, to: FACTORY } }) as Hex[], data: encodeAbiParameters([{ type: "uint64" }, { type: "uint256" }], [0n, 10n]) });

test("an answer counts only when it is complete, for our address, and carries the contract's event", async () => {
  const intents: Intent[] = [{ kind: "create" }, { kind: "deposit", amount: 10n }, { kind: "pay", amount: 3n }];
  const r = await prepare(await makeActors(), intents, 1, NOW);
  const t = nextTreasury(1);
  const refused = encodeErrorResult({ abi: TREASURY_ABI, errorName: "SpendRefused", args: [7] });
  const born = { address: FACTORY.toLowerCase() as Hex, topics: encodeEventTopics({ abi: FACTORY_ABI, eventName: "TreasuryCreated", args: { owner: r.owner, treasury: t, keyHash: pad("0x1") } }) as Hex[], data: "0x" as Hex };
  const answer: SimAnswer = { after: 9, calls: [{ ok: true, data: pad(t), gas: 1, logs: [born] }, { ok: true, data: "0x", gas: 1, logs: [amountLog("Deposited", t)] }, { ok: false, data: refused, gas: 1, logs: [] }] };
  const s = readRun(r, intents, answer)!;
  assert.deepEqual([s.balance, s.spent, s.rows.map((x) => x.ok), s.rows[2].why], [10n, 0n, [true, true, false], "The amount is above the limit for one payment."]);
  const changed = (f: (a: SimAnswer) => void) => {
    const a = structuredClone(answer);
    f(a);
    return () => readRun(r, intents, a);
  };
  assert.equal(changed((a) => (a.calls[0].data = pad("0x1234")))(), null);
  assert.throws(changed((a) => (a.calls[1].logs = [])));
  assert.throws(changed((a) => (a.calls[1].logs[0].address = r.owner)));
  assert.throws(changed((a) => a.calls.pop()));
  assert.throws(changed((a) => (a.calls[0].ok = false)));
  assert.equal(reasonOf("0x"), "The contract gave no reason.");
});

test("the node's answer is reduced to plain fields, and an unclear one is never a success", () => {
  const call = { status: "0x0", gasUsed: "0x10", returnData: "0x", logs: [], error: { code: 3, message: "https://key@host", data: "0x1234" } };
  const block = (...calls: unknown[]) => [{ number: "0xa", calls }];
  assert.deepEqual(readSimulation(block(call), 1), { after: 9, calls: [{ ok: false, data: "0x1234", gas: 16, logs: [] }] });
  const bad: [unknown, number][] = [[null, 1], [[], 1], [block(call), 2], [block({ ...call, status: "0x2" }), 1], [block({ ...call, status: undefined }), 1], [block({ ...call, status: "0x1", returnData: "ok" }), 1], [block({ ...call, status: "0x1", logs: [{ address: "0x1", topics: [], data: "0x" }] }), 1], [block(null), 1]];
  for (const [v, n] of bad) assert.throws(() => readSimulation(v, n));
});
