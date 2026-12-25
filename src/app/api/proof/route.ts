import { BRAND, CHAIN } from "@/config/brand";
import { LIMITS } from "@/config/contracts";
import { LOSS, POWERS, STATUS_LINE } from "@/lib/copy";
import { allowPublic, tooMany } from "@/lib/guard";
import { readProof } from "@/lib/server/proof";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/* GET /api/proof: what the site claims, with the address or number behind it. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 30, 400))) return tooMany();
  return ok({ project: BRAND.name, status: STATUS_LINE, chain: { name: CHAIN.name, id: CHAIN.id }, limits: LIMITS, powers: POWERS, waysToLoseFunds: LOSS, ...(await readProof()) }, 15);
}
