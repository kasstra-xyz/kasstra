import { decodeErrorResult, decodeFunctionResult, encodeFunctionData, type Abi, type Hex } from "viem";
import { CHAIN } from "@/config/brand";
import { FACTORY, VERIFIER } from "@/config/contracts";
import { answerOf } from "@/lib/sigtest";
import { prepare, readRun, type Actors, type Intent, type SimState } from "@/lib/simrun";
import type { SimAnswer } from "@/lib/simulation";
import { FACTORY_ABI, REFUSALS, TREASURY_ABI, readHistory, type Cursor, type Row, type Allowance, type AllowanceView, type Usage } from "@/lib/treasury";
import { buildTxFees, gasShortfall, type TxFees } from "@/lib/txfees";

/*
 * Chain reads from the browser: the site's relay first (some networks intercept the public RPC host), then the public
 * endpoints. A local test chain is never mixed with mainnet answers.
 */
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(CHAIN.rpc);
const ENDPOINTS = (LOCAL ? ["/api/rpc", CHAIN.rpc] : ["/api/rpc", CHAIN.rpc, CHAIN.fallbackRpc]).filter((u, i, all) => all.indexOf(u) === i);

export class ChainError extends Error {
  constructor(message: string, readonly data: Hex | null = null, readonly final = false) {
    super(message);
  }
}

type Body = { id?: number; result?: unknown; error?: { message?: string; data?: unknown; code?: number } | string };
const post = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  return (await res.json().catch(() => null)) as Body | Body[] | null;
};
const hexData = (d: unknown): Hex | null => {
  if (typeof d === "string" && /^0x[0-9a-fA-F]*$/.test(d)) return d as Hex;
  return d && typeof d === "object" && "data" in d ? hexData((d as { data: unknown }).data) : null;
};
const UNREACHABLE = "The chain could not be reached. Try again in a moment.";

/** One JSON-RPC call. A revert is final; anything else moves on to the next endpoint. */
export async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  let last: Error | null = null;
  // The public fallback endpoints do not all answer log queries, and some answer with an empty list.
  const list = method === "eth_getLogs" ? ENDPOINTS.slice(0, 2) : ENDPOINTS;
  for (const url of list) {
    try {
      const b = (await post(url, { jsonrpc: "2.0", id: 1, method, params })) as Body | null;
      if (!b) throw new Error(UNREACHABLE);
      if (typeof b.error === "string") throw new Error(b.error);
      if (b.error) {
        const data = hexData(b.error.data);
        throw new ChainError(b.error.message ?? "The chain refused the request.", data, b.error.code === 3 || Boolean(data && data.length >= 10));
      }
      return b.result as T;
    } catch (e) {
      if (e instanceof ChainError && e.final) throw e;
      last = e instanceof TypeError ? new Error(UNREACHABLE) : (e as Error);
    }
  }
  throw last ?? new Error(UNREACHABLE);
}

async function rpcMany(calls: { method: string; params: unknown[] }[]): Promise<unknown[]> {
  let last: Error | null = null;
  for (const url of ENDPOINTS) {
    try {
      const b = await post(url, calls.map((c, id) => ({ jsonrpc: "2.0", id, ...c })));
      if (!Array.isArray(b)) throw new Error(typeof b?.error === "string" ? b.error : UNREACHABLE);
      const out: unknown[] = new Array(calls.length).fill(undefined);
      for (const e of b) if (typeof e.id === "number" && !e.error) out[e.id] = e.result;
      if (out.some((x) => x === undefined)) throw new Error("The chain answered only part of the question. Try again.");
      return out;
    } catch (e) {
      last = e instanceof TypeError ? new Error(UNREACHABLE) : (e as Error);
    }
  }
  throw last ?? new Error(UNREACHABLE);
}

type Read = [fn: string, ...args: unknown[]];
/** Several contract reads in one request, all from the same endpoint. Throws unless every one answered. */
async function readAll(to: string, abi: Abi, reads: Read[]): Promise<unknown[]> {
  const raw = await rpcMany(reads.map(([functionName, ...args]) => ({ method: "eth_call", params: [{ to, data: encodeFunctionData({ abi, functionName, args }) }, "latest"] })));
  return reads.map(([functionName], i) => decodeFunctionResult({ abi, functionName, data: raw[i] as Hex }));
}

export async function treasuriesOf(owner: string): Promise<`0x${string}`[]> {
  return (await readAll(FACTORY, FACTORY_ABI, [["treasuriesOf", owner]]))[0] as `0x${string}`[];
}
export async function isTreasury(address: string): Promise<boolean> {
  return (await readAll(FACTORY, FACTORY_ABI, [["isTreasury", address]]))[0] as boolean;
}

/** The verifier's answers for a signature as made and with one bit changed, with the block they were read at. */
export async function askVerifier(t: { good: Hex; changed: Hex }): Promise<{ block: number; good: boolean; changed: boolean }> {
  const ask = (data: Hex) => ({ method: "eth_call", params: [{ to: VERIFIER, data }, "latest"] });
  const [block, a, b] = await rpcMany([{ method: "eth_blockNumber", params: [] }, ask(t.good), ask(t.changed)]);
  const [good, changed] = [answerOf(a), answerOf(b)];
  if (good === null || changed === null) throw new Error("The verifier did not give a clear answer. Try again in a moment.");
  return { block: Number(block), good, changed };
}

/**
 * Runs the steps of the simulation on the live contracts (POST /api/simulate). The treasury's address depends on how many the
 * factory has made, so when someone creates a real one in between, the steps are signed again for the new address.
 */
export async function simulate(actors: Actors, intents: Intent[]): Promise<SimState> {
  for (let tries = 0; tries < 3; tries++) {
    const [[count], block] = await Promise.all([
      readAll(FACTORY, FACTORY_ABI, [["treasuryCount"]]) as Promise<[bigint]>,
      rpcCall<{ timestamp: string }>("eth_getBlockByNumber", ["latest", false]),
    ]);
    const request = await prepare(actors, intents, Number(count) + 1, Number(block.timestamp));
    const answer = (await post("/api/simulate", request).catch(() => null)) as (Partial<SimAnswer> & { error?: string }) | null;
    if (!answer || !Array.isArray(answer.calls)) throw new Error(answer?.error ?? "The chain did not answer, so nothing was simulated. Try again in a moment.");
    const state = readRun(request, intents, answer as SimAnswer);
    if (state) return state;
  }
  throw new Error("Real treasuries are being created right now, so the address keeps changing. Try again in a moment.");
}

export type TreasuryState = {
  address: `0x${string}`;
  owner: `0x${string}`;
  keyHash: Hex;
  balance: bigint;
  armed: boolean;
  frozen: boolean;
  nonce: bigint;
  exposure: bigint;
  historyLength: number;
  lastBlock: number;
  /** Chain time of the read, in seconds. Expiry is judged by this, not by the device clock. */
  now: number;
  open: AllowanceView[];
};

async function views(address: string, ids: number[]): Promise<AllowanceView[]> {
  if (ids.length === 0) return [];
  const r = await readAll(address, TREASURY_ABI, ids.map((id) => ["allowanceOf", BigInt(id)] as Read));
  return r.map((x, i) => {
    const [terms, usage, leftInPeriod] = x as [Allowance, Usage, bigint];
    return { id: ids[i], terms, usage, leftInPeriod };
  });
}

export async function readTreasury(address: `0x${string}`): Promise<TreasuryState> {
  const [vals, balance, block] = await Promise.all([
    readAll(address, TREASURY_ABI, [["OWNER"], ["KEY_HASH"], ["armed"], ["frozen"], ["opNonce"], ["agentExposure"], ["historyLength"], ["lastHistoryBlock"], ["openAllowances"]]),
    rpcCall<string>("eth_getBalance", [address, "latest"]),
    rpcCall<{ timestamp: string }>("eth_getBlockByNumber", ["latest", false]),
  ]);
  const [owner, keyHash, armed, frozen, nonce, exposure, historyLength, lastBlock, ids] = vals as [`0x${string}`, Hex, boolean, boolean, bigint, bigint, bigint, bigint, bigint[]];
  const open = await views(address, ids.map(Number).sort((a, b) => a - b));
  return { address, owner, keyHash, armed, frozen, nonce, exposure, historyLength: Number(historyLength), lastBlock: Number(lastBlock), balance: BigInt(balance), now: Number(block.timestamp), open };
}

/** Most allowances read for an agent, newest first. */
export const AGENT_READS = 60;

/** Allowances of one treasury that name this wallet as agent, including ended ones, and how many the treasury has in all. */
export async function allowancesFor(address: `0x${string}`, agent: string): Promise<{ mine: AllowanceView[]; total: number }> {
  const [count] = (await readAll(address, TREASURY_ABI, [["allowanceCount"]])) as [bigint];
  const n = Number(count);
  const out: AllowanceView[] = [];
  const ids = Array.from({ length: Math.min(n, AGENT_READS) }, (_, i) => n - 1 - i);
  for (let i = 0; i < ids.length; i += 20) out.push(...(await views(address, ids.slice(i, i + 20))));
  return { mine: out.filter((v) => v.terms.agent.toLowerCase() === agent.toLowerCase()), total: n };
}

export async function checkSpend(address: string, id: number, caller: string, amount: bigint): Promise<number> {
  return Number((await readAll(address, TREASURY_ABI, [["checkSpend", BigInt(id), caller, amount]]))[0]);
}

export const historyPage = (address: string, at: Cursor | null, owner: string, rows: Row[], add: number) => readHistory((f) => rpcCall("eth_getLogs", [f]), address, at, owner, rows, add);

export async function blockTime(block: number): Promise<number> {
  return Number((await rpcCall<{ timestamp: string }>("eth_getBlockByNumber", [`0x${block.toString(16)}`, false])).timestamp);
}

// ------------------------------------------------------------------------------------------------ transactions

/**
 * Gas and fees for a write, estimated on the site's own read path. A refusal by the contract is thrown here in plain words, so
 * the wallet never opens for a transaction that would fail.
 */
export async function prepareTx(tx: { from: string; to?: string; data: string; value?: string }): Promise<TxFees> {
  const estimate = await rpcCall<string>("eth_estimateGas", [tx, "latest"]);
  const block = await rpcCall<{ baseFeePerGas?: string }>("eth_getBlockByNumber", ["latest", false]);
  const fees = buildTxFees(estimate, block.baseFeePerGas ?? (await rpcCall<string>("eth_gasPrice", [])));
  const balance = await rpcCall<string>("eth_getBalance", [tx.from, "latest"]).catch(() => null);
  if (balance !== null) {
    const short = gasShortfall(BigInt(balance) - BigInt(tx.value ?? "0x0"), fees, CHAIN.name);
    if (short) throw new ChainError(short, null, true);
  }
  return fees;
}

export async function waitForReceipt(hash: string, timeoutMs = 120_000): Promise<{ ok: boolean; block: number; contract: string | null }> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const r = await rpcCall<{ status: string; blockNumber: string; contractAddress: string | null } | null>("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) return { ok: r.status === "0x1", block: Number(r.blockNumber), contract: r.contractAddress };
    await new Promise((res) => setTimeout(res, 1_200));
  }
  throw new Error("No receipt yet. The transaction may still land: check it on the explorer before you try again.");
}

const WORDS: Record<string, string> = {
  NotOwner: "Only the owner's wallet can do this.",
  SignatureExpired: "The key signature is too old. Sign again.",
  BadKeySignature: "The contract refused the post-quantum signature. Something changed on the treasury after you signed, or this is not its key. Reload and sign again.",
  AlreadyArmed: "This treasury already accepts deposits.",
  NotArmed: "This treasury does not accept deposits yet. Its owner must prove the post-quantum key first.",
  OverDepositCap: "This deposit would lift the treasury above its cap.",
  ZeroAmount: "Enter an amount above zero.",
  BadRecipient: "The treasury cannot pay this address.",
  BadAllowance: "The contract refuses these terms. Check that each limit is not larger than the next, and the end date.",
  TooManyOpen: "Eight allowances are open. Revoke one first.",
  AlreadyFrozen: "The treasury is already frozen.",
  NotFrozen: "The treasury is not frozen.",
  NotOpen: "This allowance was already revoked.",
  TransferFailed: "The receiving address refused the payment, or the treasury does not hold enough.",
  BadKeyLength: "This is not an ML-DSA-65 public key.",
};

/** Plain words for a refusal by the contract, or the wallet's own message. */
export function explain(cause: unknown): string {
  const data = cause instanceof ChainError ? cause.data : null;
  if (data && data.length >= 10) {
    try {
      const d = decodeErrorResult({ abi: TREASURY_ABI, data });
      if (d.errorName === "SpendRefused") return REFUSALS[Number((d.args as unknown[])[0])] ?? "The treasury refused this payment.";
      return WORDS[d.errorName] ?? `The contract refused: ${d.errorName}.`;
    } catch {
      // not one of ours
    }
  }
  const m = cause instanceof Error && cause.message ? cause.message : "Something went wrong. Nothing was sent.";
  return m.length > 240 ? `${m.slice(0, 240)}…` : m;
}
