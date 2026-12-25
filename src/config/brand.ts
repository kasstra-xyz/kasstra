// Single place to change project identity. Everything on the site reads from here.
// To publish the token contract address, replace CA below. Anything that is not 0x + 40 hex reads as "not launched yet".

/** Contract address of $KASSTRA on Robinhood Chain. */
const CA: string = "0x57284C84dcD768968Ecf8d013c10F2631F1BFb9B";
/** True once the domain serves this site. While false, pages carry noindex. */
export const DOMAIN_LIVE = true;
/** X account without the @. Empty hides every X link. */
const X_HANDLE: string = "kasstra_xyz";
/** Public source repository. Empty hides every link to it. */
const GITHUB: string = "https://github.com/kasstra-xyz/kasstra";

export const isAddress = (v: unknown): v is `0x${string}` => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);

export const BRAND = {
  name: "KASSTRA",
  slug: "kasstra",
  ticker: "KASSTRA",
  symbol: "$KASSTRA",
  domain: "kasstra.xyz",
  url: "https://kasstra.xyz",
  tagline: "The fortified treasury for AI agents.",
  slogan: "Two signatures. One fortress.",
  description:
    "An ETH treasury on Robinhood Chain that AI agents can spend from. Agents spend inside limits a contract enforces. Withdrawals need two signatures: your wallet and a post-quantum key made in your browser.",
  x: X_HANDLE ? `https://x.com/${X_HANDLE}` : "",
  xHandle: X_HANDLE ? `@${X_HANDLE}` : "",
  hasX: X_HANDLE.length > 0,
  github: GITHUB,
  hasGithub: /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(GITHUB),
  ca: CA,
} as const;

const PUBLIC_RPC = "https://rpc.mainnet.chain.robinhood.com";

export const CHAIN = {
  id: 4663,
  hex: "0x1237",
  name: "Robinhood Chain",
  nativeSymbol: "ETH",
  decimals: 18,
  publicRpc: PUBLIC_RPC,
  rpc: process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || PUBLIC_RPC,
  /** Second public endpoint, used for reads when the first one fails. */
  fallbackRpc: "https://robinhood-rpc.publicnode.com",
  explorer: "https://robinhoodchain.blockscout.com",
} as const;

/** wallet_addEthereumChain parameters, used when the wallet does not know the chain yet (error 4902). */
export function addChainParams() {
  return {
    chainId: CHAIN.hex,
    chainName: CHAIN.name,
    rpcUrls: [CHAIN.publicRpc],
    blockExplorerUrls: [CHAIN.explorer],
    nativeCurrency: { name: "Ether", symbol: CHAIN.nativeSymbol, decimals: CHAIN.decimals },
  };
}

export const TOKEN = { isLive: isAddress(CA) };

export const explorerAddress = (a: string) => `${CHAIN.explorer}/address/${a}`;
export const explorerToken = (a: string) => `${CHAIN.explorer}/token/${a}`;
export const explorerTx = (h: string) => `${CHAIN.explorer}/tx/${h}`;
export const chartUrl = (a: string) => `https://www.dextools.io/app/en/robinhood/pair-explorer/${a.toLowerCase()}`;
export function shortAddress(address: string, head = 6, tail = 4) {
  return address.length <= head + tail + 2 ? address : `${address.slice(0, head)}…${address.slice(-tail)}`;
}
