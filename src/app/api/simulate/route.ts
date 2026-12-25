import { NextResponse } from "next/server";
import { factoryLive } from "@/config/contracts";
import { rpc } from "@/lib/feeds/rpc";
import { badBody, clientIp, readBody, tooLarge, tooMany } from "@/lib/guard";
import { spend } from "@/lib/ratelimit";
import { publicError } from "@/lib/server/public-error";
import { getStore } from "@/lib/server/store";
import { SIM_BODY, SIM_RATE, parseSimulation, readSimulation, simulationParams } from "@/lib/simulation";

export const dynamic = "force-dynamic";

/* POST /api/simulate: one bounded trial run of the live contracts (src/lib/simulation.ts). Has its own budget, apart from /api/rpc. */
export async function POST(request: Request) {
  const body = await readBody<unknown>(request, SIM_BODY);
  if (!body.ok) return body.tooLarge ? tooLarge() : badBody();
  const sim = parseSimulation(body.value);
  if (!sim || !factoryLive) return badBody();
  const store = getStore();
  if (!(await spend(store, "sim", clientIp(request), 1, SIM_RATE.perIp, SIM_RATE.windowSec, { aggregate: true }))) return tooMany();
  if (!(await spend(store, "sim-site", "all", 1, SIM_RATE.site, SIM_RATE.windowSec))) return tooMany();
  try {
    const answer = readSimulation(await rpc<unknown>("eth_simulateV1", simulationParams(sim), 200_000, { left: 4, hurry: true }), sim.steps.length);
    return NextResponse.json(answer, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    publicError("simulate", error);
    return NextResponse.json({ error: "The chain did not answer, so nothing was simulated. Try again in a moment." }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
