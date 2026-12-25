import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encodeAbiParameters, encodeEventTopics, type Hex } from "viem";
import { LIMITS } from "@/config/contracts";
import { REFUSALS, SMALL_DEPOSIT, TREASURY_ABI, readHistory, startOf, type GetLogs, type HistoryPage } from "./treasury";

const sol = readFileSync("contracts/src/KasstraTreasury.sol", "utf8");

test("limits shown on pages equal the contract constants", () => {
  assert.match(sol, new RegExp(`DEPOSIT_CAP = ${LIMITS.depositCapEth.replace(".", "\\.")} ether;`));
  assert.match(sol, new RegExp(`MAX_OPEN = ${LIMITS.maxOpen};`));
  assert.match(sol, new RegExp(`MIN_PERIOD = ${LIMITS.minPeriodSec / 3600} hours;`));
  assert.match(sol, new RegExp(`MAX_PERIOD = ${LIMITS.maxPeriodSec / 86400} days;`));
  assert.match(sol, new RegExp(`MAX_VALIDITY = ${LIMITS.maxValiditySec / 86400} days;`));
});

test("one sentence per refusal, and nine history events", () => {
  const body = /enum Refusal \{([^}]+)\}/.exec(sol)![1];
  assert.equal(body.split(",").length, REFUSALS.length);
  assert.equal(TREASURY_ABI.filter((x) => x.type === "event").length, 9);
});

const OWNER = `0x${"a".repeat(40)}` as const;
const OTHER = `0x${"b".repeat(40)}` as const;
type E = { block: number; from?: string; wei?: bigint };

/** A treasury's logs: a deposit when `wei` is given, otherwise a freeze. `max` is the RPC's limit on matches per query. */
function chain(list: (number | E)[], { drop = -1, max = Infinity } = {}) {
  const all = list.map((e) => (typeof e === "number" ? { block: e } : e)) as E[];
  const logs = all.map((e, i) => {
    const prev = BigInt(i ? all[i - 1].block : 0);
    const deposit = e.wei !== undefined;
    return {
      topics: encodeEventTopics({ abi: TREASURY_ABI, eventName: deposit ? "Deposited" : "Frozen", args: { entry: BigInt(i), ...(deposit ? { from: e.from } : {}) } } as never) as Hex[],
      data: deposit ? encodeAbiParameters([{ type: "uint64" }, { type: "uint256" }], [prev, e.wei!]) : encodeAbiParameters([{ type: "uint64" }], [prev]),
      blockNumber: `0x${e.block.toString(16)}` as Hex,
      transactionHash: `0x${i.toString(16).padStart(64, "0")}` as Hex,
    };
  });
  let calls = 0;
  const getLogs: GetLogs = async (f) => {
    calls++;
    const [from, to] = [Number(f.fromBlock), Number(f.toBlock)];
    assert.ok(to - from <= 9_999_999);
    const hit = logs.filter((l, i) => i !== drop && Number(l.blockNumber) >= from && Number(l.blockNumber) <= to);
    if (hit.length > max) throw new Error("logs matched by query exceeds limit of 10000");
    return hit;
  };
  return { getLogs, calls: () => calls, start: startOf(all.length, all.at(-1)?.block ?? 0) };
}
const indexes = (p: HistoryPage) => p.rows.map((r) => r.newest.index);

test("history walks back over gaps far wider than one log query", async () => {
  const c = chain([5, 5, 30_000_000, 30_000_001, 90_000_000]);
  const h = await readHistory(c.getLogs, "0x0", c.start, OWNER);
  assert.deepEqual(indexes(h), [4, 3, 2, 1, 0]);
  assert.equal(h.next, null);
  assert.equal(c.calls(), 3);
});

test("pages continue below the last entry shown", async () => {
  const c = chain([1, 2, 3, 4]);
  const one = await readHistory(c.getLogs, "0x0", c.start, OWNER, [], 2);
  assert.deepEqual(indexes(one), [3, 2]);
  const two = await readHistory(c.getLogs, "0x0", one.next, OWNER, one.rows, 2);
  assert.deepEqual(indexes(two), [3, 2, 1, 0]);
  assert.equal(two.next, null);
  assert.deepEqual(await readHistory(c.getLogs, "0x0", startOf(0, 0), OWNER), { rows: [], next: null });
});

test("a missing entry is an error, never a shorter history", async () => {
  for (const drop of [2, 1]) {
    const c = chain([1, 2, 3], { drop });
    await assert.rejects(readHistory(c.getLogs, "0x0", c.start, OWNER));
  }
  await assert.rejects(readHistory(async () => [], "0x0", startOf(3, 3), OWNER));
});

test("a flood of tiny deposits past the RPC's log limit is one row, and the owner's actions stay on the first page", async () => {
  const dust = Array.from({ length: 25_000 }, (_, i): E => ({ block: 1_000 + Math.floor(i / 3), from: i % 2 ? OTHER : `0x${"c".repeat(40)}`, wei: 1n }));
  const c = chain([10, 20, ...dust, 5_000_000], { max: 10_000 });
  const h = await readHistory(c.getLogs, "0x0", c.start, OWNER);
  assert.deepEqual(indexes(h), [25_002, 25_001, 1, 0]);
  assert.deepEqual([h.rows[1].oldest, h.rows[1].count, h.rows[1].total], [2, 25_000, 25_000n]);
  assert.equal(h.next, null);
  assert.ok(c.calls() <= 40, `${c.calls()} queries`);
});

test("the query budget ends a page early, and the next page goes on inside the same row", async () => {
  const c = chain([1, ...Array.from({ length: 900 }, (_, i): E => ({ block: 10 + i, from: OTHER, wei: 5n }))], { max: 100 });
  let h = await readHistory(c.getLogs, "0x0", c.start, OWNER, [], 20, 6);
  assert.ok(h.next && h.rows.length <= 1);
  for (let i = 0; h.next && i < 30; i++) h = await readHistory(c.getLogs, "0x0", h.next, OWNER, h.rows, 20, 6);
  assert.deepEqual(h.rows.map((r) => r.count), [900, 1]);
});

test("the owner's own small deposits and larger deposits by anyone keep their own rows", async () => {
  const c = chain([{ block: 1, from: OTHER, wei: SMALL_DEPOSIT }, { block: 2, from: OTHER, wei: SMALL_DEPOSIT }, { block: 3, from: OWNER, wei: 1n }, { block: 4, from: OWNER, wei: 1n }, { block: 5, from: OTHER, wei: 1n }]);
  assert.deepEqual((await readHistory(c.getLogs, "0x0", c.start, OWNER)).rows.map((r) => r.count), [1, 1, 1, 1, 1]);
});

test("an RPC that never answers ends with its own error after a few tries", async () => {
  let n = 0;
  await assert.rejects(readHistory(async () => (n++, Promise.reject(new Error("down"))), "0x0", startOf(3, 3), OWNER), /down/);
  assert.ok(n <= 8, `${n}`);
});
