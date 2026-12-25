import "server-only";
import { decodeFunctionResult, encodeFunctionData, keccak256, type Hex } from "viem";
import { DEPLOYED, EVIDENCE_TXS, FACTORY, VERIFIER, VERIFIER_KEY_FACTORY, factoryLive } from "@/config/contracts";
import { rpcBatch } from "@/lib/feeds/rpc";
import { cacheGet, cacheSet } from "@/lib/server/cache";
import { FACTORY_ABI } from "@/lib/treasury";

/** Code hashes of the pinned library, computed from its own build (contracts/test/Fork.t.sol does the full comparison). */
export const EXPECTED = {
  verifier: "0x211c2f523ff5142e371ab0cd6c96fa0785f1a40a342afe9d0fee755289eea8de" as Hex,
  keyFactory: "0x03f637078632ef064eae64e2a302de6ae1f301d14110951bedb9e6e456b808c6" as Hex,
};

export type Proof = {
  readAt: string;
  block: number | null;
  verifier: { address: string; codeHash: string | null; matches: boolean | null };
  keyFactory: { address: string; codeHash: string | null; matches: boolean | null };
  factory: { address: string; deployed: boolean; deployTx: string; treasuries: number | null; verifierMatches: boolean | null };
  transactions: { hash: string; what: string; ok: boolean | null; block: number | null; gasUsed: number | null }[];
};

/** Reads everything /evidence shows. A value that was not answered is null, never a guess. */
export async function readProof(): Promise<Proof> {
  const hit = await cacheGet("proof");
  if (hit) return JSON.parse(hit);
  const get = (functionName: string) => ({ method: "eth_call", params: [{ to: FACTORY, data: encodeFunctionData({ abi: FACTORY_ABI, functionName }) }, "latest"] });
  const calls = [
    { method: "eth_blockNumber", params: [] },
    { method: "eth_getCode", params: [VERIFIER, "latest"] },
    { method: "eth_getCode", params: [VERIFIER_KEY_FACTORY, "latest"] },
    ...EVIDENCE_TXS.map((t) => ({ method: "eth_getTransactionReceipt", params: [t.hash] })),
    ...(factoryLive ? [get("treasuryCount"), get("VERIFIER")] : []),
  ];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const code = (v: unknown, want: Hex) => {
    const h = typeof v === "string" && v.length > 2 ? keccak256(v as Hex) : null;
    return { codeHash: h, matches: h === null ? null : h === want };
  };
  const decode = (fn: string, v: unknown) => {
    try {
      return typeof v === "string" ? decodeFunctionResult({ abi: FACTORY_ABI, functionName: fn, data: v as Hex }) : null;
    } catch {
      return null;
    }
  };
  const at = 3 + EVIDENCE_TXS.length;
  const count = factoryLive ? decode("treasuryCount", r[at]) : null;
  const ver = factoryLive ? decode("VERIFIER", r[at + 1]) : null;
  const proof: Proof = {
    readAt: new Date().toISOString(),
    block: typeof r[0] === "string" ? Number(r[0]) : null,
    verifier: { address: VERIFIER, ...code(r[1], EXPECTED.verifier) },
    keyFactory: { address: VERIFIER_KEY_FACTORY, ...code(r[2], EXPECTED.keyFactory) },
    factory: { address: FACTORY, deployed: factoryLive, deployTx: DEPLOYED.tx, treasuries: count === null ? null : Number(count), verifierMatches: ver === null ? null : String(ver).toLowerCase() === VERIFIER.toLowerCase() },
    transactions: EVIDENCE_TXS.map((t, i) => {
      const rc = r[3 + i] as { status: string; blockNumber: string; gasUsed: string } | null;
      return { ...t, ok: rc ? rc.status === "0x1" : null, block: rc ? Number(rc.blockNumber) : null, gasUsed: rc ? Number(rc.gasUsed) : null };
    }),
  };
  if (proof.block !== null) await cacheSet("proof", JSON.stringify(proof), 20);
  return proof;
}
