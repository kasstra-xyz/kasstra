import type { Metadata } from "next";
import { factoryLive } from "@/config/contracts";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { TreasuryCount } from "@/components/site/TreasuryCount";

export const metadata: Metadata = { title: "Roadmap", description: "What is built in KASSTRA and what is only planned.", alternates: { canonical: "/roadmap" } };

const NOW = ["Post-quantum key made in the browser, with a tested backup", "ETH treasury with two owner keys", "Agent allowances with five limits", "Freeze and revoke with the wallet alone", "Full history read from the chain"];
const LATER = [
  ["Tools for agents (MCP)", "Let an agent framework read its allowance and pay through a standard tool."],
  ["Browser notifications", "A message when an agent pays or gets close to a limit."],
  ["USDG and stock tokens", "Allowances in assets other than ETH."],
  ["A larger deposit cap", "Only in new contracts, and only after an outside review."],
];

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow="Built and planned" title="Roadmap" text="Planned means it does not exist yet. There are no dates, because we do not know them." link={{ href: "/token", label: "Token" }} />
      <section className="block" style={{ marginTop: 0 }}>
        <p className="eyebrow">Stage 1</p>
        <h2>{factoryLive ? "Built and open." : "Built and tested. Waiting for deployment."}</h2>
        {factoryLive ? <p>We tested the full run on a copy of the chain. <TreasuryCount /></p> : null}
        <div className="doc-rows">{NOW.map((t) => <div key={t}><span>{t}</span><span className="r">{factoryLive || t.startsWith("Post") ? "Open" : "Built, not deployed"}</span></div>)}</div>
      </section>
      <section className="block">
        <p className="eyebrow">Stage 2</p>
        <h2>Planned.</h2>
        <div className="doc-rows">{LATER.map(([t, p]) => <div key={t}><span>{t}</span><span className="wide" style={{ color: "var(--ink-2)" }}>{p}</span><span className="r">Planned</span></div>)}</div>
      </section>
    </AppShell>
  );
}
