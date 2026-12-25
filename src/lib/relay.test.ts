import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBatch, runRelay, type Call, type RelayDeps } from "./relay";

const F = `0x${"f".repeat(40)}`;
const T = `0x${"a".repeat(40)}`;
const call = (tx: Record<string, unknown>, method = "eth_call", ...rest: unknown[]): Call => ({ id: 1, method, params: [tx, "latest", ...rest] });
const bad = (c: Call | Call[]) => "error" in checkBatch(Array.isArray(c) ? c : [c], F);

test("only the shapes this site sends are served", () => {
  assert.ok(!bad(call({ to: F, data: "0x" })));
  assert.ok(bad({ method: "eth_sendRawTransaction", params: ["0x"] }));
  assert.ok(bad({ method: "toString" }));
  assert.ok(bad(call({ to: F, data: "0x", TO: T })));
  assert.ok(bad(call({ to: F, data: "0x", gas: "0xffffff" })));
  assert.ok(bad(call({ to: F, data: "0x" }, "eth_call", { [T]: {} })));
  assert.ok(bad(call({ to: F, data: `0x${"00".repeat(5000)}` })));
  assert.ok(bad({ method: "eth_getBlockByNumber", params: ["latest", true] }));
  assert.ok(bad([]));
  assert.ok(bad(Array.from({ length: 21 }, () => ({ method: "eth_chainId" }))));
  assert.ok(bad(null as unknown as Call));
});

test("a call carrying a signature is priced higher, and gas is capped", () => {
  const r = checkBatch([call({ to: T, data: `0x${"00".repeat(3400)}` })], F);
  assert.ok("units" in r && r.units === 10 && r.targets[0] === T);
  assert.equal(("calls" in r && (r.calls[0].params[0] as { gas: string }).gas) || "", "0x1c9c380");
});

test("logs: one treasury, no other filter, bounded range", () => {
  const f = { address: T, fromBlock: "0x1", toBlock: "0x2" };
  const logs = (x: unknown): Call => ({ method: "eth_getLogs", params: [x] });
  assert.ok(!bad(logs(f)));
  assert.ok(bad(logs({ ...f, topics: [] })));
  assert.ok(bad(logs({ ...f, address: [T] })));
  assert.ok(bad(logs({ ...f, toBlock: "latest" })));
  assert.ok(bad(logs({ ...f, toBlock: "0xffffffff" })));
});

test("no deployment and no trial run passes the relay", () => {
  assert.ok(bad({ method: "eth_estimateGas", params: [{ from: T, data: "0x6001" }, "latest"] }));
  assert.ok(bad({ method: "eth_simulateV1", params: [{ blockStateCalls: [] }, "latest"] }));
});

function deps(over: Partial<RelayDeps> = {}) {
  const seen: string[] = [];
  const d: RelayDeps = {
    charge: async () => null,
    isTreasury: async (a) => a === T,
    one: async (m) => (seen.push(m), { result: "0x1" }),
    many: async (c) => c.map((x) => (seen.push(x.method), "0x1")),
    ...over,
  };
  return { d, seen };
}

test("foreign targets and callers over budget never reach the chain", async () => {
  const a = deps();
  assert.equal((await runRelay(call({ to: `0x${"b".repeat(40)}`, data: "0x" }), a.d, F)).status, 400);
  assert.equal(a.seen.length, 0);
  const b = deps({ charge: async () => "no" });
  assert.equal((await runRelay(call({ to: T, data: "0x" }), b.d, F)).status, 429);
  assert.equal(b.seen.length, 0);
  const c = deps();
  assert.equal((await runRelay(call({ to: T, data: "0x" }), c.d, F)).status, 200);
  const e = deps({ isTreasury: async () => Promise.reject(new Error("down")) });
  assert.equal((await runRelay(call({ to: T, data: "0x" }), e.d, F)).status, 502);
});
