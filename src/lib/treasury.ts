import { decodeEventLog, encodeFunctionData, hashTypedData, type Abi, type Hex } from "viem";
import artifacts from "@/lib/contracts/artifacts.json";
import { CHAIN } from "@/config/brand";

/* The treasury contract as the site sees it: ABIs, signing digests, state and history. Works in the browser and on the server. */

export const FACTORY_ABI = artifacts.KasstraFactory.abi as Abi;
export const TREASURY_ABI = artifacts.KasstraTreasury.abi as Abi;

export type Allowance = {
  agent: `0x${string}`;
  recipient: `0x${string}`;
  maxPerTx: bigint;
  maxPerPeriod: bigint;
  maxTotal: bigint;
  period: number;
  validUntil: bigint;
};
export type Usage = { startedAt: bigint; window: bigint; revoked: boolean; spentInWindow: bigint; spentTotal: bigint };
export type AllowanceView = { id: number; terms: Allowance; usage: Usage; leftInPeriod: bigint };

/** One two-signature action. The post-quantum key signs its EIP-712 hash; the wallet signs the transaction that carries it. */
export type KeyAction =
  | { kind: "arm" }
  | { kind: "unfreeze" }
  | { kind: "withdraw"; to: `0x${string}`; amount: bigint }
  | { kind: "allow"; terms: Allowance }
  | { kind: "recover"; token: `0x${string}`; to: `0x${string}`; amount: bigint };

const TAIL = [
  { name: "nonce", type: "uint256" },
  { name: "deadline", type: "uint64" },
];
const TYPES = {
  arm: { name: "Arm", fields: TAIL },
  unfreeze: { name: "Unfreeze", fields: TAIL },
  withdraw: { name: "Withdraw", fields: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }, ...TAIL] },
  allow: {
    name: "SetAllowance",
    fields: [
      { name: "agent", type: "address" },
      { name: "recipient", type: "address" },
      { name: "maxPerTx", type: "uint128" },
      { name: "maxPerPeriod", type: "uint128" },
      { name: "maxTotal", type: "uint128" },
      { name: "period", type: "uint32" },
      { name: "validUntil", type: "uint64" },
      ...TAIL,
    ],
  },
  recover: { name: "RecoverToken", fields: [{ name: "token", type: "address" }, { name: "to", type: "address" }, { name: "amount", type: "uint256" }, ...TAIL] },
} as const;

const fieldsOf = (a: KeyAction): Record<string, unknown> => {
  if (a.kind === "withdraw") return { to: a.to, amount: a.amount };
  if (a.kind === "allow") return { ...a.terms };
  if (a.kind === "recover") return { token: a.token, to: a.to, amount: a.amount };
  return {};
};

/** The 32 bytes the post-quantum key signs. Bound to the chain, this treasury, the action, its arguments, the nonce and the deadline. */
export function digestOf(treasury: `0x${string}`, action: KeyAction, nonce: bigint, deadline: bigint): Hex {
  const t = TYPES[action.kind];
  return hashTypedData({
    domain: { name: "KasstraTreasury", version: "1", chainId: CHAIN.id, verifyingContract: treasury },
    types: { [t.name]: t.fields as unknown as { name: string; type: string }[] },
    primaryType: t.name,
    message: { ...fieldsOf(action), nonce, deadline },
  });
}

/** Transaction data for a two-signature action. */
export function callOf(action: KeyAction, deadline: bigint, signature: Hex): Hex {
  const call = (functionName: string, args: unknown[]) => encodeFunctionData({ abi: TREASURY_ABI, functionName, args });
  if (action.kind === "withdraw") return call("withdraw", [action.to, action.amount, deadline, signature]);
  if (action.kind === "allow") return call("setAllowance", [action.terms, deadline, signature]);
  if (action.kind === "recover") return call("recoverToken", [action.token, action.to, action.amount, deadline, signature]);
  return call(action.kind, [deadline, signature]);
}

/** Order of KasstraTreasury.Refusal. */
export const REFUSALS = [
  "This payment would pass.",
  "There is no allowance with this number.",
  "This wallet is not the agent of this allowance.",
  "The treasury is frozen. The owner stopped all agents.",
  "The owner revoked this allowance.",
  "This allowance has expired.",
  "Enter an amount above zero.",
  "The amount is above the limit for one payment.",
  "The amount is above what is left in this period.",
  "The amount is above what is left in total.",
  "The treasury does not hold enough ETH.",
] as const;

// ------------------------------------------------------------------------------------------------ history

/**
 * Most blocks one eth_getLogs call may span. The chain's RPC allows this only for a filter with the address alone: a list of
 * event topics cuts it to 100,000 blocks. A treasury emits nothing but its history, so no topics are needed.
 */
export const LOG_SPAN = 9_999_999;

export type Entry = { index: number; block: number; tx: Hex; kind: string; args: Record<string, unknown> };
type RawLog = { topics: Hex[]; data: Hex; blockNumber: Hex; transactionHash: Hex };
export type GetLogs = (filter: { address: string; fromBlock: Hex; toBlock: Hex }) => Promise<RawLog[]>;

const hex = (n: number): Hex => `0x${n.toString(16)}`;

/**
 * Anyone may deposit, also 1 wei at a time, and every deposit adds a history entry. Neighbouring deposits below this amount that
 * did not come from the owner share one row, so they cannot push the actions of owner and agents out of sight. Deposits of this
 * amount or more are always shown one by one: the 0.1 ETH cap leaves room for only 1,000 of them.
 */
export const SMALL_DEPOSIT = 100_000_000_000_000n; // 0.0001 ETH

/** One line of the activity page: one entry, or a run of `count` small deposits from entry `oldest` up to entry `newest`. */
export type Row = { newest: Entry; oldest: number; count: number; total: bigint; small: boolean };
/** Where to go on: the next entry to read, its block, and how many blocks a query spanned last time. */
export type Cursor = { index: number; block: number; span: number };
export type HistoryPage = { rows: Row[]; next: Cursor | null };

export const startOf = (length: number, lastBlock: number): Cursor | null => (length > 0 ? { index: length - 1, block: lastBlock, span: LOG_SPAN } : null);

/**
 * Newest first, from `at`. Returns `rows` with up to `add` more. The contract stores the block of its newest entry and every entry
 * names the block of the one before it, so the walk never guesses a range, and a missing entry is noticed: entries must count
 * down without a gap, otherwise this throws instead of showing a partial history as complete.
 *
 * The RPC refuses a query that matches more than 10,000 logs, and the relay caps the size of an answer. A refused query is asked
 * again for fewer blocks, down to the single block that is known to hold the next entry, so a flood of deposits only makes the
 * walk longer. After `maxCalls` queries the page ends early and `next` says where to go on.
 */
export async function readHistory(getLogs: GetLogs, treasury: string, at: Cursor | null, owner: string, rows: Row[] = [], add = 20, maxCalls = 40): Promise<HistoryPage> {
  const out = rows.map((r) => ({ ...r }));
  const room = out.length + add;
  let next = at;
  for (let calls = 0; next && calls < maxCalls; calls++) {
    let raw: RawLog[];
    try {
      raw = await getLogs({ address: treasury, fromBlock: hex(Math.max(0, next.block - next.span)), toBlock: hex(next.block) });
    } catch (e) {
      if (next.span === 0) throw e;
      next = { ...next, span: Math.floor(next.span / 16) };
      continue;
    }
    const found = new Map<number, Entry & { prev: number }>();
    for (const l of raw) {
      const d = decodeEventLog({ abi: TREASURY_ABI, topics: l.topics as [Hex, ...Hex[]], data: l.data });
      const { entry, prevBlock, ...args } = d.args as unknown as Record<string, unknown> & { entry: bigint; prevBlock: bigint };
      found.set(Number(entry), { index: Number(entry), block: Number(BigInt(l.blockNumber)), tx: l.transactionHash, kind: String(d.eventName), args, prev: Number(prevBlock) });
    }
    if (!found.has(next.index)) throw new Error("The history could not be read completely.");
    const span: number = raw.length < 1_000 ? Math.min(LOG_SPAN, next.span * 2 + 1) : next.span;
    let hit: (Entry & { prev: number }) | undefined;
    while (next && (hit = found.get(next.index))) {
      const { prev, ...e } = hit;
      const amount = e.args.amount as bigint;
      const small = e.kind === "Deposited" && amount < SMALL_DEPOSIT && String(e.args.from).toLowerCase() !== owner.toLowerCase();
      const last = out[out.length - 1];
      if (small && last?.small) {
        last.oldest = e.index;
        last.count++;
        last.total += amount;
      } else {
        if (out.length >= room) return { rows: out, next: { ...next, span } };
        out.push({ newest: e, oldest: e.index, count: 1, total: small ? amount : 0n, small });
      }
      next = e.index > 0 ? { index: e.index - 1, block: prev, span } : null;
    }
  }
  return { rows: out, next };
}
