import { encodeFunctionData, getContractAddress, parseEther, toHex, type Hex } from "viem";
import { FACTORY } from "@/config/contracts";
import { FACTORY_ABI, TREASURY_ABI, callOf, type Allowance } from "@/lib/treasury";

/*
 * The simulation on /treasury, as the server sees it (POST /api/simulate). One eth_simulateV1 request runs up to MAX_STEPS calls
 * after each other on top of the newest block and throws the result away: the real KasstraFactory creates a treasury with its real
 * code, and that treasury asks the real ML-DSA verifier. Nothing is overridden but one number: the ETH balance of the pretend
 * owner. The browser sends keys, signatures and amounts only. Addresses to call, call data, order, gas and count are fixed here,
 * so this route cannot be used to run anything else on the node.
 */

export const MAX_STEPS = 14;
/** Steps that check a post-quantum signature, about 9.4 million gas each. */
export const MAX_SIGNED = 4;
export const SIM_BODY = 40_000;
export const SIM_RATE = { perIp: 40, site: 800, windowSec: 600 };
const GAS = { create: 4_000_000, signed: 12_000_000, plain: 500_000 };
const PLAY_MONEY = parseEther("0.05");

/** Terms of the one allowance in the simulation. Agent, recipient and end date are added per run. */
export const SIM_TERMS = { maxPerTx: parseEther("0.001"), maxPerPeriod: parseEther("0.002"), maxTotal: parseEther("0.005"), period: 86_400, days: 30 } as const;
export const SIM_DEPOSIT = parseEther("0.01");

export type Step =
  | { kind: "create" }
  | { kind: "freeze" }
  | { kind: "deposit"; amount: string }
  | { kind: "pay"; amount: string }
  | { kind: "arm"; deadline: number; signature: Hex }
  | { kind: "allow"; deadline: number; signature: Hex; validUntil: number }
  | { kind: "withdraw"; deadline: number; signature: Hex; amount: string };
export type SimRequest = { nonce: number; owner: Hex; agent: Hex; recipient: Hex; publicKey: Hex; steps: Step[] };

const FIELDS: Record<Step["kind"], string[]> = {
  create: [],
  freeze: [],
  deposit: ["amount"],
  pay: ["amount"],
  arm: ["deadline", "signature"],
  allow: ["deadline", "signature", "validUntil"],
  withdraw: ["amount", "deadline", "signature"],
};
const hexOf = (v: unknown, bytes: number): v is Hex => typeof v === "string" && v.length === 2 + bytes * 2 && /^0x[0-9a-f]+$/.test(v);
const whole = (v: unknown, max: number): v is number => Number.isSafeInteger(v) && (v as number) > 0 && (v as number) <= max;
const shape = (v: unknown, keys: string[]): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === [...keys].sort().join();

/** Checks a request completely. Returns it, or null when anything is missing, extra, too large or out of range. */
export function parseSimulation(v: unknown): SimRequest | null {
  if (!shape(v, ["nonce", "owner", "agent", "recipient", "publicKey", "steps"])) return null;
  if (!whole(v.nonce, 1e9) || !hexOf(v.owner, 20) || !hexOf(v.agent, 20) || !hexOf(v.recipient, 20) || !hexOf(v.publicKey, 1952)) return null;
  if (!Array.isArray(v.steps) || v.steps.length < 1 || v.steps.length > MAX_STEPS) return null;
  let signed = 0;
  for (const [i, s] of v.steps.entries()) {
    const kind = (s as { kind?: unknown } | null)?.kind;
    if (typeof kind !== "string" || !Object.hasOwn(FIELDS, kind)) return null;
    const fields = FIELDS[kind as Step["kind"]];
    if (!shape(s, ["kind", ...fields]) || (kind === "create") !== (i === 0)) return null;
    if (fields.includes("amount") && !(typeof s.amount === "string" && /^[1-9]\d{0,18}$/.test(s.amount))) return null;
    if (fields.includes("validUntil") && !whole(s.validUntil, 1e11)) return null;
    if (fields.includes("signature") && (!whole(s.deadline, 1e11) || !hexOf(s.signature, 3309) || ++signed > MAX_SIGNED)) return null;
  }
  return v as SimRequest;
}

/** Address of the treasury the factory creates next. A contract's nonce starts at 1 and goes up with each one it creates. */
export const nextTreasury = (nonce: number): Hex => getContractAddress({ from: FACTORY as Hex, nonce: BigInt(nonce) }).toLowerCase() as Hex;

export const simTerms = (agent: Hex, recipient: Hex, validUntil: number): Allowance => ({ agent, recipient, maxPerTx: SIM_TERMS.maxPerTx, maxPerPeriod: SIM_TERMS.maxPerPeriod, maxTotal: SIM_TERMS.maxTotal, period: SIM_TERMS.period, validUntil: BigInt(validUntil) });

/** The parameters of eth_simulateV1 for a checked request. */
export function simulationParams(r: SimRequest): unknown[] {
  const to = nextTreasury(r.nonce);
  const act = (functionName: string, args: unknown[] = []) => encodeFunctionData({ abi: TREASURY_ABI, functionName, args });
  const calls = r.steps.map((s) => {
    const by = (from: Hex, data: Hex, gas: number, more = {}) => ({ from, to, data, gas: toHex(gas), ...more });
    if (s.kind === "create") return { ...by(r.owner, encodeFunctionData({ abi: FACTORY_ABI, functionName: "createTreasury", args: [r.publicKey] }), GAS.create), to: FACTORY };
    if (s.kind === "deposit") return by(r.owner, act("deposit"), GAS.plain, { value: toHex(BigInt(s.amount)) });
    if (s.kind === "pay") return by(r.agent, act("spend", [0n, BigInt(s.amount), toHex(0, { size: 32 })]), GAS.plain);
    if (s.kind === "freeze") return by(r.owner, act("freeze"), GAS.plain);
    const action = s.kind === "arm" ? ({ kind: "arm" } as const) : s.kind === "allow" ? ({ kind: "allow", terms: simTerms(r.agent, r.recipient, s.validUntil) } as const) : ({ kind: "withdraw", to: r.owner, amount: BigInt(s.amount) } as const);
    return by(r.owner, callOf(action, BigInt(s.deadline), s.signature), GAS.signed);
  });
  return [{ blockStateCalls: [{ stateOverrides: { [r.owner]: { balance: toHex(PLAY_MONEY) } }, calls }] }, "latest"];
}

export type SimCall = { ok: boolean; data: Hex; gas: number; logs: { address: Hex; topics: Hex[]; data: Hex }[] };
/** `after` is the newest real block, on top of which the steps ran. */
export type SimAnswer = { after: number; calls: SimCall[] };

const bytes = (v: unknown): v is Hex => typeof v === "string" && v.length <= 4_096 && /^0x([0-9a-fA-F]{2})*$/.test(v);
const quantity = (v: unknown): v is Hex => typeof v === "string" && /^0x[0-9a-fA-F]{1,13}$/.test(v);

/** The node's answer reduced to what the page needs. Throws unless every step has a clear result; the node's own words never pass. */
export function readSimulation(result: unknown, steps: number): SimAnswer {
  const unclear = new Error("unclear simulation answer");
  const block = (Array.isArray(result) && result.length === 1 ? result[0] : null) as { number?: unknown; calls?: unknown } | null;
  if (!block || !quantity(block.number) || !Array.isArray(block.calls) || block.calls.length !== steps) throw unclear;
  const calls = block.calls.map((c: { status?: unknown; returnData?: unknown; gasUsed?: unknown; logs?: unknown; error?: { data?: unknown } } | null) => {
    if (!c || (c.status !== "0x1" && c.status !== "0x0") || !quantity(c.gasUsed)) throw unclear;
    const ok = c.status === "0x1";
    const data = ok ? c.returnData : (c.error?.data ?? c.returnData ?? "0x");
    const logs = ok ? c.logs : [];
    if (!bytes(data) || !Array.isArray(logs) || logs.length > 4) throw unclear;
    return {
      ok,
      data,
      gas: Number(c.gasUsed),
      logs: logs.map((l: { address?: unknown; topics?: unknown; data?: unknown } | null) => {
        if (!l || !hexOf(String(l.address).toLowerCase(), 20) || !Array.isArray(l.topics) || l.topics.length > 4 || !l.topics.every(bytes) || !bytes(l.data)) throw unclear;
        return { address: String(l.address).toLowerCase() as Hex, topics: l.topics as Hex[], data: l.data };
      }),
    };
  });
  return { after: Number(block.number) - 1, calls };
}
