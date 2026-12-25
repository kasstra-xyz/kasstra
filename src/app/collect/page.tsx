import type { Metadata } from "next";
import { localOnly } from "@/lib/localOnly";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { SweepPanel } from "@/components/launch/SweepPanel";

export const metadata: Metadata = { title: "Collect fees", robots: { index: false, follow: false } };

export default async function CollectPage() {
  await localOnly();
  return (
    <AppShell>
      <PageHead eyebrow="Local owner tool" title="Collect the trading fee" text="Sends the 3% that waits in KasstraToll to its fixed address. Any wallet can do it and pays only the gas. This page exists only on localhost." />
      <SweepPanel />
    </AppShell>
  );
}
