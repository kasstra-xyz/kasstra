import type { Metadata } from "next";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { PAGES } from "@/config/nav";
import { OverviewApp } from "@/components/treasury/OverviewApp";

export const metadata: Metadata = { title: PAGES.app, description: "Your KASSTRA treasury in one look: balance, status, allowances, wallet and network.", alternates: { canonical: "/app" } };

export default function Overview() {
  return (
    <AppShell>
      <PageHead eyebrow="Read from the chain" title={PAGES.app} text="What your treasury holds, whether agents can spend, and which wallet you use." link={{ href: "/treasury", label: PAGES.treasury }} />
      <OverviewApp />
    </AppShell>
  );
}
