import type { Metadata } from "next";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { PAGES } from "@/config/nav";
import { factoryLive } from "@/config/contracts";
import { Simulation } from "@/components/treasury/Simulation";
import { TreasuryApp } from "@/components/treasury/TreasuryApp";

export const metadata: Metadata = { title: PAGES.treasury, description: "Create an ETH treasury with two owner keys, set agent allowances, freeze, revoke and withdraw.", alternates: { canonical: "/treasury" } };

export default function TreasuryPage() {
  return (
    <AppShell>
      <PageHead eyebrow="For the owner" title={PAGES.treasury} text="Agents spend. You command. The contract holds the limits." link={{ href: "/key#withdraw-tool", label: PAGES.tool }} />
      <TreasuryApp />
      {factoryLive ? <Simulation /> : null}
    </AppShell>
  );
}
