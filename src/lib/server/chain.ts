import "server-only";
import { encodeFunctionData } from "viem";
import { FACTORY, factoryLive } from "@/config/contracts";
import { attempts, rpc, type Attempts } from "@/lib/feeds/rpc";
import { FACTORY_ABI } from "@/lib/treasury";

/* Whether KasstraFactory created an address. The answer "yes" never changes; "no" is remembered for a few seconds only. */
const yes = new Set<string>();
const no = new Map<string, number>();
const flying = new Map<string, Promise<boolean>>();

export async function isTreasury(address: string, budget: Attempts = attempts()): Promise<boolean> {
  const a = address.toLowerCase();
  if (!factoryLive) return false;
  if (yes.has(a)) return true;
  if ((no.get(a) ?? 0) > Date.now()) return false;
  let p = flying.get(a);
  if (!p) {
    p = rpc<string>("eth_call", [{ to: FACTORY, data: encodeFunctionData({ abi: FACTORY_ABI, functionName: "isTreasury", args: [a] }) }, "latest"], undefined, budget)
      .then((r) => {
        const ok = /^0x0{63}1$/.test(r);
        if (ok) {
          if (yes.size > 20_000) yes.clear();
          yes.add(a);
        } else {
          if (no.size > 5_000) no.clear();
          no.set(a, Date.now() + 5_000);
        }
        return ok;
      })
      .finally(() => flying.delete(a));
    flying.set(a, p);
  }
  return p;
}
