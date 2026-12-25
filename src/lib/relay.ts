import { FACTORY, VERIFIER } from "@/config/contracts";
import { isVerifyData } from "@/lib/sigtest";
import { LOG_SPAN } from "@/lib/treasury";

/*
 * Rules of the read relay (/api/rpc), kept apart from the route so they can be tested. The relay serves this site only:
 *   - eth_call and eth_estimateGas to KasstraFactory and to treasuries that factory created (asked on chain, cached);
 *   - eth_call of verify() on the ML-DSA verifier, with exactly the shape of the signature test on /evidence (sigtest.ts);
 *   - eth_getLogs of one such treasury, by address and block range only;
 *   - receipts, balances, fees, chain id and block headers.
 * It never forwards a signed transaction: those leave through the visitor's own wallet. Every request has a price in units;
 * checking a post-quantum signature costs the node about 9 million gas, so those calls are priced higher.
 */

export const MAX_CALLS = 20;
export const MAX_BODY = 60_000;
export const MAX_GAS = 30_000_000;
export const MAX_CALL_DATA = 8_000;
export const BUDGET = { units: 3_000, windowSec: 600, siteUnits: 60_000 };

const COST: Record<string, number> = {
  eth_call: 2,
  eth_estimateGas: 10,
  eth_getLogs: 4,
  eth_getTransactionReceipt: 1,
  eth_blockNumber: 1,
  eth_getBalance: 1,
  eth_chainId: 1,
  eth_gasPrice: 1,
  eth_getBlockByNumber: 1,
};
const SIGNED_CALL_COST = 10;
const TX_KEYS = new Set(["from", "to", "value", "data"]);
const FILTER_KEYS = new Set(["address", "fromBlock", "toBlock"]);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const HASH = /^0x[0-9a-fA-F]{64}$/;
const QUANTITY = /^0x[0-9a-fA-F]{1,16}$/;

export type Call = { id?: unknown; method: string; params?: unknown[] };
export type Checked = { units: number; targets: string[]; calls: { method: string; params: unknown[] }[] } | { error: string };

const plain = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function checkTx(method: string, params: unknown[]): { to: string; params: unknown[]; units: number } | string {
  const tx = params[0];
  if (!plain(tx) || params.length > 2) return "Unsupported call shape.";
  if (Object.keys(tx).some((k) => !TX_KEYS.has(k))) return "Unsupported call field.";
  if (params[1] !== undefined && params[1] !== "latest") return "Only the latest block is served.";
  const { from, to, value, data } = tx;
  if (from !== undefined && !(typeof from === "string" && ADDRESS.test(from))) return "Bad sender.";
  if (value !== undefined && !(typeof value === "string" && /^0x[0-9a-fA-F]{1,32}$/.test(value))) return "Bad value.";
  if (typeof data !== "string" || !/^0x([0-9a-fA-F]{2})*$/.test(data)) return "Call data must be hex.";
  if (typeof to !== "string" || !ADDRESS.test(to)) return "A target address is needed.";
  if (to.toLowerCase() === VERIFIER.toLowerCase()) {
    if (method !== "eth_call" || from !== undefined || value !== undefined || !isVerifyData(data)) return "Only the signature test is served for the verifier.";
    return { to: "", params: [{ to, data, gas: `0x${MAX_GAS.toString(16)}` }, "latest"], units: SIGNED_CALL_COST };
  }
  if (data.length > MAX_CALL_DATA) return "Call data too large.";
  const units = data.length > 6_000 ? SIGNED_CALL_COST : COST[method];
  return { to: to.toLowerCase(), params: [{ ...tx, gas: `0x${MAX_GAS.toString(16)}` }, "latest"], units };
}

function checkLogs(params: unknown[]): { to: string; params: unknown[] } | string {
  const f = params[0];
  if (params.length !== 1 || !plain(f) || Object.keys(f).some((k) => !FILTER_KEYS.has(k))) return "Unsupported log filter.";
  if (typeof f.address !== "string" || !ADDRESS.test(f.address)) return "One treasury address is needed.";
  const from = typeof f.fromBlock === "string" && QUANTITY.test(f.fromBlock) ? Number(f.fromBlock) : NaN;
  const to = typeof f.toBlock === "string" && QUANTITY.test(f.toBlock) ? Number(f.toBlock) : NaN;
  if (!(to >= from) || to - from > LOG_SPAN) return "Bad block range.";
  return { to: f.address.toLowerCase(), params };
}

/** Checks a batch without any I/O. `targets` are the addresses the caller must still confirm to be treasuries. */
export function checkBatch(calls: Call[], factory: string = FACTORY): Checked {
  if (calls.length === 0 || calls.length > MAX_CALLS) return { error: `Between 1 and ${MAX_CALLS} calls per request.` };
  let units = 0;
  const targets = new Set<string>();
  const out: { method: string; params: unknown[] }[] = [];
  for (const c of calls) {
    if (!plain(c) || typeof c.method !== "string" || !Object.hasOwn(COST, c.method)) return { error: "Method not served." };
    const params = c.params ?? [];
    if (!Array.isArray(params)) return { error: "params must be an array." };
    if (c.method === "eth_call" || c.method === "eth_estimateGas") {
      const r = checkTx(c.method, params);
      if (typeof r === "string") return { error: r };
      if (r.to && r.to !== factory.toLowerCase()) targets.add(r.to);
      units += r.units;
      out.push({ method: c.method, params: r.params });
      continue;
    }
    if (c.method === "eth_getLogs") {
      const r = checkLogs(params);
      if (typeof r === "string") return { error: r };
      targets.add(r.to);
    } else if (c.method === "eth_getBlockByNumber") {
      if (params.length !== 2 || params[1] !== false || !(params[0] === "latest" || (typeof params[0] === "string" && QUANTITY.test(params[0])))) return { error: "Only block headers are served." };
    } else if (c.method === "eth_getTransactionReceipt") {
      if (params.length !== 1 || typeof params[0] !== "string" || !HASH.test(params[0])) return { error: "A transaction hash is needed." };
    } else if (c.method === "eth_getBalance") {
      if (params.length !== 2 || typeof params[0] !== "string" || !ADDRESS.test(params[0]) || params[1] !== "latest") return { error: "An address is needed." };
    } else if (params.length !== 0) return { error: "Unexpected params." };
    units += COST[c.method];
    out.push({ method: c.method, params });
  }
  return { units, targets: [...targets], calls: out };
}

export type RpcAnswer = { result: unknown } | { error: { code: number; message: string; data?: string } } | { down: true };
export type RelayDeps = {
  /** Charges the caller's budgets; returns the refusal, or null when allowed. */
  charge: (units: number) => Promise<string | null>;
  /** Asks the factory whether it created this address. Throws when the chain does not answer. */
  isTreasury: (address: string) => Promise<boolean>;
  one: (method: string, params: unknown[]) => Promise<RpcAnswer>;
  many: (calls: { method: string; params: unknown[] }[]) => Promise<(unknown | null)[]>;
};

/** The whole decision: shape and price first, then the budget, then the target, and only then the chain. */
export async function runRelay(body: Call | Call[], deps: RelayDeps, factory: string = FACTORY): Promise<{ status: number; body: unknown }> {
  const list = Array.isArray(body) ? body : [body];
  const checked = checkBatch(list, factory);
  if ("error" in checked) return { status: 400, body: { error: checked.error } };
  const refused = await deps.charge(checked.units + checked.targets.length);
  if (refused) return { status: 429, body: { error: refused } };
  const down = { status: 502, body: { error: "The chain could not be reached." } };
  try {
    for (const t of checked.targets) if (!(await deps.isTreasury(t))) return { status: 400, body: { error: "This address is not a KASSTRA treasury." } };
    if (!Array.isArray(body)) {
      const a = await deps.one(checked.calls[0].method, checked.calls[0].params);
      return "down" in a ? down : { status: 200, body: { jsonrpc: "2.0", id: body.id ?? null, ...a } };
    }
    const results = await deps.many(checked.calls);
    return {
      status: 200,
      body: list.map((c, i) => ({ jsonrpc: "2.0", id: c.id ?? null, ...(results[i] === null ? { error: { code: -32000, message: "RPC refused the request" } } : { result: results[i] }) })),
    };
  } catch {
    return down;
  }
}
