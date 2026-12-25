import { BRAND } from "@/config/brand";

export const dynamic = "force-static";

/**
 * KasstraToken.contractURI() and tokenURI() point here, so the path can never move. Trading sites read the file once, early, and each
 * looks for the links under other names: flat (`x`, `twitter`, `website`) or inside `extensions`. All of them are given.
 */
export function GET() {
  const links = { website: BRAND.url, twitter: BRAND.x, telegram: "", discord: "", github: BRAND.github };
  return Response.json(
    {
      name: BRAND.name,
      symbol: BRAND.ticker,
      decimals: 18,
      description: "The KASSTRA token on Robinhood Chain. KASSTRA treasuries work without it. Its Uniswap v4 pool takes 3% of every buy and sell.",
      image: `${BRAND.url}/brand/token.webp`,
      external_url: BRAND.url,
      external_link: BRAND.url,
      x: BRAND.x,
      ...links,
      extensions: links,
    },
    { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" } },
  );
}
