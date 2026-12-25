import { BRAND, CHAIN, TOKEN } from "@/config/brand";
import { PAGES } from "@/config/nav";
import { DEPLOYED, VERIFIER, factoryLive } from "@/config/contracts";
import { LOSS, POWERS, STATUS_LINE } from "@/lib/copy";

export const dynamic = "force-static";

/** Plain-text summary for language models and people. */
export function GET() {
  const page = (path: string, name: string, what: string) => `- [${name}](${BRAND.url}${path}): ${what}`;
  const text = `# ${BRAND.name}

> ${BRAND.description}

Status: ${STATUS_LINE} ${factoryLive ? `Factory: ${DEPLOYED.factory}.` : "The contracts are not deployed yet."}
Network: ${CHAIN.name}, chain id ${CHAIN.id}. Asset: ETH only. Deposit cap: 0.1 ETH per treasury. Waiting periods: none.
Signature verifier: ${VERIFIER}. The code is an open library by SKALE Labs. It has no owner and cannot be changed.
Token: ${TOKEN.isLive ? `${BRAND.symbol}, ${BRAND.ca}` : `${BRAND.symbol} is not launched yet.`} The treasury never needs the token.
${[BRAND.hasX && `X: ${BRAND.x}`, BRAND.hasGithub && `Source code: ${BRAND.github}`].filter(Boolean).join("\n")}

## Who can do what
${POWERS.map((p) => `- ${p.who}. Can: ${p.can} Cannot: ${p.cannot}`).join("\n")}

## How money can be lost for good
${LOSS.map((l) => `- ${l.title}. ${l.text}`).join("\n")}

## Pages
${[
  page("/app", PAGES.app, "what your treasury holds and which wallet is connected"),
  page("/treasury", PAGES.treasury, "create and manage a treasury, or run one as a simulation without a wallet"),
  page("/key", PAGES.key, "make, back up and test the post-quantum key"),
  page("/kasstra-withdraw.mjs", PAGES.tool, "withdrawal tool that works without this website (Node.js 22)"),
  page("/agent", PAGES.agent, "pay from an allowance"),
  page("/activity", PAGES.activity, "history of any treasury"),
  page("/security", PAGES.security, "what is enforced, whom you trust, known risks"),
  page("/documentation", PAGES.documentation, "steps, powers, exact limits, key backup, code for agents"),
  page("/evidence", PAGES.evidence, "addresses, code hashes, and a signature test that needs no wallet"),
  page("/roadmap", PAGES.roadmap, "what is built and what is only planned"),
  page("/token", PAGES.token, "token status and concept features"),
  page("/settings", PAGES.settings, "network, version and what the browser stores"),
].join("\n")}
`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
