import { NextResponse } from "next/server";
import { RpcError, attempts, rpc, rpcBatch } from "@/lib/feeds/rpc";
import { readBody, badBody, tooLarge } from "@/lib/guard";
import { clientIp } from "@/lib/netkey";
import { spend } from "@/lib/ratelimit";
import { BUDGET, MAX_BODY, runRelay, type Call } from "@/lib/relay";
import { isTreasury } from "@/lib/server/chain";
import { publicError } from "@/lib/server/public-error";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/* Read relay for this site's pages. Some networks intercept the chain's public RPC host, so pages ask here first. */
export async function POST(request: Request) {
  const parsed = await readBody<Call | Call[]>(request, MAX_BODY);
  if (!parsed.ok) return parsed.tooLarge ? tooLarge() : badBody();
  const store = getStore();
  const ip = clientIp(request);
  const budget = attempts();
  const out = await runRelay(
    parsed.value,
    {
      charge: async (units) => {
        if (!(await spend(store, "rpc", ip, units, BUDGET.units, BUDGET.windowSec, { aggregate: true }))) return "Too many chain reads from your network. Wait a minute.";
        if (!(await spend(store, "rpc-site", "all", units, BUDGET.siteUnits, BUDGET.windowSec))) return "The relay is busy. Try again shortly.";
        return null;
      },
      isTreasury: (address) => isTreasury(address, budget),
      one: async (method, params) => {
        try {
          return { result: await rpc<unknown>(method, params, undefined, budget) };
        } catch (error) {
          if (error instanceof RpcError && error.revert) return { error: { code: 3, message: "execution reverted", ...(error.data ? { data: error.data } : {}) } };
          publicError("relay", error);
          if (error instanceof RpcError) return { error: { code: -32000, message: "RPC refused the request" } };
          return { down: true };
        }
      },
      many: (calls) => rpcBatch<unknown>(calls, budget),
    },
  );
  return NextResponse.json(out.body, { status: out.status, headers: { "cache-control": "no-store" } });
}
