import { isAddress } from "@/config/brand";

/*
 * Contracts on Robinhood Chain (4663). `factory` is empty until the owner deploys KasstraFactory: pages then say "not deployed
 * yet" and every action stays disabled. After the deployment fill factory, block and tx here (one place).
 */
export const DEPLOYED = {
  factory: "0x599353e06905724fee07217aa96157cd8d039007" as string,
  block: 146192029,
  tx: "0x0e254454da143b3a27be44198aa4469f01f9f534cfc2c4034aeb8bc2fe979aaa" as string,
};

/** The ML-DSA verifier (skalenetwork/mldsa-solidity v1.0.0, MIT) on the chain. Fixed in the factory at deploy. */
export const VERIFIER = "0x0D83D8703126c759A9FBFD0bCC1F1e5CCcF4da52" as const;
/** Contract that verifier reads optional precomputed key data from. Same library, same source. */
export const VERIFIER_KEY_FACTORY = "0x0326944c44e407f7923E14851c0bf0d6098c0F35" as const;
export const VERIFIER_SOURCE = "https://github.com/skalenetwork/mldsa-solidity";

/** Contract constants, repeated for pages that render without a chain read. src/lib/treasury.test.ts compares them with the source. */
export const LIMITS = { depositCapEth: "0.1", maxOpen: 8, minPeriodSec: 3_600, maxPeriodSec: 2_592_000, maxValiditySec: 7_776_000 } as const;

/** Team transactions shown on /evidence once they exist. Gas is read from each receipt, never typed. */
export const EVIDENCE_TXS: { hash: string; what: string }[] = [];

/** Local end-to-end runs (RPC on 127.0.0.1) may point the site at their own deployment. Ignored with any other RPC. */
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL ?? "");
const local = LOCAL ? (process.env.NEXT_PUBLIC_KASSTRA_LOCAL_FACTORY ?? "") : "";

export const FACTORY = (isAddress(local) ? local : DEPLOYED.factory) as `0x${string}` | "";
export const factoryLive = isAddress(FACTORY);
