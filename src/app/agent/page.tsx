import type { Metadata } from "next";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { PAGES } from "@/config/nav";
import { AgentApp } from "@/components/treasury/AgentApp";

export const metadata: Metadata = { title: PAGES.agent, description: "Pay from an allowance with the agent's own wallet. The contract checks every limit.", alternates: { canonical: "/agent" } };

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow="For the agent's wallet" title={PAGES.agent} text="Pay the recipient of your allowance. The contract checks the limits and refuses anything outside them. Agents that run as code do not need this page." link={{ href: "/documentation#agents", label: PAGES.code }} />
      <AgentApp />
    </AppShell>
  );
}
