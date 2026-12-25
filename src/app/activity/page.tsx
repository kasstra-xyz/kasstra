import type { Metadata } from "next";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { PAGES } from "@/config/nav";
import { ActivityApp } from "@/components/treasury/ActivityApp";

export const metadata: Metadata = { title: PAGES.activity, description: "Every action of a KASSTRA treasury, read from the chain.", alternates: { canonical: "/activity" } };

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow="Read from the chain" title={PAGES.activity} text="Deposits, payments, allowances, freezes and withdrawals of one treasury, newest first. We do not watch it for you and send no alerts." link={{ href: "/treasury", label: "Freeze or revoke" }} />
      <ActivityApp />
    </AppShell>
  );
}
