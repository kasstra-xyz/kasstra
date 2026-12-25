import type { Metadata } from "next";
import { BRAND, CHAIN, TOKEN, chartUrl, explorerToken } from "@/config/brand";
import { PAGES } from "@/config/nav";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { CaStrip } from "@/components/site/CaStrip";

export const metadata: Metadata = { title: PAGES.token, description: `${BRAND.symbol}, the KASSTRA token on ${CHAIN.name}. Status and token features.`, alternates: { canonical: "/token" } };

const FEATURES = [
  ["More agent slots", "Holders could keep more allowances open at once."],
  ["Lower service fees", "If a paid service is ever added, holders could pay less for it. Nothing costs a fee today."],
  ["Fuller monitoring", "Longer history views and more detailed reports."],
];

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow={BRAND.symbol} title={PAGES.token} text={TOKEN.isLive ? `${BRAND.symbol} is the KASSTRA token on ${CHAIN.name}. The address below is the only one.` : `${BRAND.symbol} is not launched yet. Any token that uses this name today is not ours.`} link={{ href: "/roadmap", label: PAGES.roadmap }} />
      <CaStrip />
      {TOKEN.isLive ? <p className="says" style={{ marginTop: 16 }}><a href={explorerToken(BRAND.ca)} target="_blank" rel="noreferrer">See it on the explorer</a>, <a href={chartUrl(BRAND.ca)} target="_blank" rel="noreferrer">see the chart</a></p> : null}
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
