import { CHAIN } from "@/config/brand";
import { factoryLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { rpcBatch } from "@/lib/feeds/rpc";
import { cacheGet, cacheSet } from "@/lib/server/cache";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/* GET /api/health: the server answers, plus the chain id and newest block it can read. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "health", 60, 600))) return tooMany();
  let p: { chainId: number | null; latestBlock: number | null } = { chainId: null, latestBlock: null };
  const hit = await cacheGet("health");
  if (hit) p = JSON.parse(hit);
  else {
    try {
      const [id, block] = await rpcBatch<string>([{ method: "eth_chainId", params: [] }, { method: "eth_blockNumber", params: [] }]);
      p = { chainId: id ? Number(id) : null, latestBlock: block ? Number(block) : null };
      await cacheSet("health", JSON.stringify(p), 15);
    } catch {
      // the chain did not answer: reported as null
    }
  }
  return ok({ ok: true, chainReachable: p.chainId === CHAIN.id, ...p, factoryDeployed: factoryLive, commit: process.env.SOURCE_COMMIT || process.env.NEXT_PUBLIC_COMMIT || null }, 5);
}
