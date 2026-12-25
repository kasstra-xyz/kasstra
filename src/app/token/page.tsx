import type { Metadata } from "next";
import { BRAND, CHAIN, TOKEN, chartUrl, explorerAddress, explorerToken, explorerTx } from "@/config/brand";
import { BURN, FIRST_BUY_ETH, LAUNCHED, OPENING_ETH, RECEIVER, TOLL_PERCENT, isLaunched } from "@/config/launch";
import { PAGES } from "@/config/nav";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { CaStrip } from "@/components/site/CaStrip";

export const metadata: Metadata = { title: PAGES.token, description: `${BRAND.symbol}, the KASSTRA token on ${CHAIN.name}. Status and token features.`, alternates: { canonical: "/token" } };

const FEATURES = [
  ["More agent slots", "Holders could keep more allowances open at once."],
  ["Lower service fees", "If a paid service is ever added, holders could pay less for it. Using a treasury costs no service fee today."],
  ["Fuller monitoring", "Longer history views and more detailed reports."],
];

const LAUNCH_ROWS: [string, string, string?][] = [
  ["Fee on every buy and sell", `${TOLL_PERCENT}%, in ETH`],
  ["Fee contract, has no owner", LAUNCHED.toll, explorerAddress(LAUNCHED.toll)],
  ["The fee can go only to", RECEIVER, explorerAddress(RECEIVER)],
  ["Liquidity position, burned at", BURN, explorerAddress(BURN)],
  ["Supply", "1,000,000,000, fixed"],
  ["Opening value of the supply", `${OPENING_ETH} ETH`],
  ["Bought by the launch wallet", `${LAUNCHED.firstBuyPercent} of the supply for ${FIRST_BUY_ETH} ETH`],
  ["Launch transaction", LAUNCHED.tx, explorerTx(LAUNCHED.tx)],
];

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow={BRAND.symbol} title={PAGES.token} text={TOKEN.isLive ? `${BRAND.symbol} is the KASSTRA token on ${CHAIN.name}. The address below is the only one.` : `${BRAND.symbol} is not launched yet. Any token that uses this name today is not ours.`} link={{ href: "/roadmap", label: PAGES.roadmap }} />
      <CaStrip />
      {TOKEN.isLive ? <p className="says" style={{ marginTop: 16 }}><a href={explorerToken(BRAND.ca)} target="_blank" rel="noreferrer">See it on the explorer</a>, <a href={chartUrl(BRAND.ca)} target="_blank" rel="noreferrer">see the chart</a></p> : null}
      {isLaunched() ? (
        <section className="block">
          <p className="eyebrow">Uniswap v4 pool</p>
          <h2>What was fixed at the launch.</h2>
          <div className="doc-rows">{LAUNCH_ROWS.map(([k, v, href]) => <div key={k}><span>{k}</span><span className="r mono-cut">{href ? <a href={href} target="_blank" rel="noreferrer">{v}</a> : v}</span></div>)}</div>
        </section>
      ) : null}
      <section className="block">
        <p className="eyebrow">Token features / Concept</p>
        <h2>Ideas. None of them is built.</h2>
        <div className="doc-rows">{FEATURES.map(([t, p]) => <div key={t}><span>{t}</span><span className="wide" style={{ color: "var(--ink-2)" }}>{p}</span><span className="r">Concept</span></div>)}</div>
      </section>
      <section className="block">
        <p className="eyebrow">What the token never touches</p>
        <h2>Your treasury does not need it.</h2>
        <p>Freeze, revoke and withdraw work for everyone, with or without the token. The contracts do not know that the token exists. We say nothing about its price, and you should not expect one.</p>
      </section>
    </AppShell>
  );
}
