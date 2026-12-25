import type { Metadata } from "next";
import pkg from "../../../package.json";
import { BRAND, CHAIN, TOKEN } from "@/config/brand";
import { PAGES } from "@/config/nav";
import { FACTORY, factoryLive } from "@/config/contracts";
import { AppShell, DocHead } from "@/components/site/AppShell";

export const metadata: Metadata = { title: PAGES.settings, description: "Network, RPC, version and storage of the KASSTRA site. All of it is fixed in the build.", alternates: { canonical: "/settings" } };

const ROWS = [
  ["Runs on", `${CHAIN.name}, id ${CHAIN.id}`],
  ["How this site reads the chain", "/api/rpc, then the public RPC if that fails"],
  ["The public RPC", CHAIN.publicRpc],
  ["Build", `${pkg.version}, experimental`],
  ["KASSTRA factory", factoryLive ? FACTORY : "Not deployed yet"],
  [`${BRAND.symbol} address`, TOKEN.isLive ? BRAND.ca : "None. The token is not launched"],
  ["Stays in this browser", "Encrypted key files, the treasury you chose, and which wallet you used"],
];

export default function Page() {
  return (
    <AppShell>
      <DocHead chip="Read only" title={PAGES.settings} text="What this site connects to, and what it leaves in your browser. You cannot change anything here. Your password and an unencrypted key are not stored anywhere." />
      <div className="doc-rows">{ROWS.map(([t, v]) => <div key={t}><span>{t}</span><span className="r">{v}</span></div>)}</div>
      <p className="doc-note">To remove a key file from this browser, use the button on its card on the key page. Save a copy first.</p>
    </AppShell>
  );
}
