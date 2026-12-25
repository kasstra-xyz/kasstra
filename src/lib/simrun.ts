import { bytesToHex, decodeErrorResult, decodeEventLog, hexToBytes, type Hex } from "viem";
import { FACTORY_ABI, REFUSALS, TREASURY_ABI, digestOf, type KeyAction } from "@/lib/treasury";
import { flipBit } from "@/lib/sigtest";
import { SIM_TERMS, nextTreasury, simTerms, type SimAnswer, type SimCall, type SimRequest, type Step } from "@/lib/simulation";

/*
 * The browser's side of the simulation: a throwaway key, real signatures, and reading the answer. Every click runs the whole list
 * again from an empty treasury, because the network keeps nothing between two runs. The key lives in memory only.
 */

export type Intent =
  | { kind: "create" }
  | { kind: "arm" }
  | { kind: "allow" }
  | { kind: "freeze" }
  | { kind: "deposit"; amount: bigint }
  | { kind: "pay"; amount: bigint }
  /** `spoil` changes one bit of the finished signature. */
  | { kind: "withdraw"; amount: bigint; spoil: boolean };

export type Actors = { owner: Hex; agent: Hex; recipient: Hex; publicKey: Uint8Array; secretKey: Uint8Array };

/** Pretend addresses (random, nobody has their keys) and a real, throwaway ML-DSA-65 key. */
export async function makeActors(): Promise<Actors> {
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
  const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
  const [owner, agent, recipient] = [0, 1, 2].map(() => bytesToHex(random(20)));
  return { owner, agent, recipient, ...ml_dsa65.keygen(random(32)) };
}

/** Signs every step that needs the post-quantum key, with the counter the contract will have when it gets there. */
export async function prepare(a: Actors, intents: Intent[], nonce: number, now: number): Promise<SimRequest> {
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
  const treasury = nextTreasury(nonce);
  const deadline = now + 900;
  const validUntil = now + SIM_TERMS.days * 86_400;
  let counter = 0n;
  const sign = (action: KeyAction, spoil = false): Hex => {
    const made = ml_dsa65.sign(hexToBytes(digestOf(treasury, action, counter, BigInt(deadline))), a.secretKey);
    if (!spoil) counter++; // a refused signature leaves the counter where it was
    return bytesToHex(spoil ? flipBit(made, 100) : made);
  };
  const steps = intents.map((s): Step => {
    if (s.kind === "arm") return { kind: "arm", deadline, signature: sign({ kind: "arm" }) };
    if (s.kind === "allow") return { kind: "allow", deadline, validUntil, signature: sign({ kind: "allow", terms: simTerms(a.agent, a.recipient, validUntil) }) };
    if (s.kind === "withdraw") return { kind: "withdraw", deadline, amount: s.amount.toString(), signature: sign({ kind: "withdraw", to: a.owner, amount: s.amount }, s.spoil) };
    if (s.kind === "freeze") counter++;
    return s.kind === "deposit" || s.kind === "pay" ? { kind: s.kind, amount: s.amount.toString() } : { kind: s.kind };
  });
  return { nonce, owner: a.owner, agent: a.agent, recipient: a.recipient, publicKey: bytesToHex(a.publicKey), steps };
}

const EVENT: Record<Intent["kind"], string> = { create: "TreasuryCreated", arm: "Armed", deposit: "Deposited", allow: "AllowanceSet", pay: "Spent", freeze: "Frozen", withdraw: "Withdrawn" };
const WHY: Record<string, string> = {
  BadKeySignature: "The post-quantum signature does not match.",
  NotArmed: "The key has not been proven yet.",
  TransferFailed: "The treasury does not hold enough.",
};

/** The contract's own reason for a refusal, in words. */
export function reasonOf(data: Hex): string {
  try {
    const d = decodeErrorResult({ abi: TREASURY_ABI, data });
    if (d.errorName === "SpendRefused") return REFUSALS[Number((d.args as unknown[])[0])] ?? "The payment breaks the allowance.";
    return WHY[d.errorName] ?? `Reason in the contract: ${d.errorName}.`;
  } catch {
    return "The contract gave no reason.";
  }
}

export type SimRow = { intent: Intent; ok: boolean; why: string; gas: number };
export type SimState = { rows: SimRow[]; after: number; balance: bigint; spent: bigint; frozen: boolean };

/**
 * What the contracts answered. Null when another treasury was created in the meantime, so that ours got a different address and
 * the signatures do not fit: the caller signs again. A step counts as accepted only if the contract also wrote its event.
 */
export function readRun(req: SimRequest, intents: Intent[], answer: SimAnswer): SimState | null {
  if (answer.calls.length !== intents.length) throw new Error("The chain answered only part of the run. Try again.");
  const treasury = nextTreasury(req.nonce);
  const made = answer.calls[0];
  if (!made.ok) throw new Error("The factory did not create the treasury. Try again in a moment.");
  if (`0x${made.data.slice(-40).toLowerCase()}` !== treasury) return null;
  let [balance, spent, frozen] = [0n, 0n, false];
  const event = (c: SimCall, kind: Intent["kind"]) => {
    for (const l of c.logs) {
      if (kind !== "create" && l.address !== treasury) continue;
      try {
        const e = decodeEventLog({ abi: kind === "create" ? FACTORY_ABI : TREASURY_ABI, topics: l.topics as [Hex, ...Hex[]], data: l.data });
        if (e.eventName === EVENT[kind]) return e.args as unknown as { amount?: bigint };
      } catch {
        // not one of ours
      }
    }
    throw new Error("The chain gave an answer we did not expect, so nothing is shown. Try again.");
  };
  const rows = intents.map((intent, i): SimRow => {
    const c = answer.calls[i];
    if (!c.ok) return { intent, ok: false, why: reasonOf(c.data), gas: c.gas };
    const amount = event(c, intent.kind).amount ?? 0n;
    if (intent.kind === "deposit") balance += amount;
    if (intent.kind === "pay" || intent.kind === "withdraw") balance -= amount;
    if (intent.kind === "pay") spent += amount;
    if (intent.kind === "freeze") frozen = true;
    return { intent, ok: true, why: "", gas: c.gas };
  });
  return { rows, after: answer.after, balance, spent, frozen };
}
