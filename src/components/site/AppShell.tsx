import Link from "next/link";
import pkg from "../../../package.json";
import { CHAIN } from "@/config/brand";
import { factoryLive } from "@/config/contracts";
import { STATUS_LINE } from "@/lib/copy";
import { Brand } from "@/components/site/Brand";
import { ArrowUpRight } from "@/components/site/Icons";
import { MenuSheet } from "@/components/site/MenuSheet";
import { AppHeaderNav, SideLinks } from "@/components/site/SideLinks";
import { NavWallet } from "@/components/wallet/WalletButton";

/** The sidebar, also shown as a drawer on narrow screens. */
const Side = () => (
  <>
    <p className="top"><span className="dot-sq" /> KASSTRA app <span className="ver">v{pkg.version.replace(/\.0$/, "")}</span></p>
    <div className="list"><SideLinks /></div>
    <div className="note">
      <span className="chip"><span className="dot-sq" /> {CHAIN.name}</span>
      <p>Experimental. No independent review yet.</p>
      <p>{factoryLive ? "Small deposit cap." : "Contracts are not deployed yet."}</p>
      <Link href="/security">Read the risks&nbsp; <ArrowUpRight size={10} /></Link>
    </div>
  </>
);

/** Frame of every inner page: header on top, navigation on the left, content on the right. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <header className="app-head">
        <div className="in">
          <Link href="/" className="brand" aria-label="KASSTRA home"><Brand /></Link>
          <AppHeaderNav />
          <div className="side">
            <span className="net">{CHAIN.name}</span>
            <NavWallet />
            <MenuSheet drawer={<Side />} />
          </div>
        </div>
      </header>
      <div className="space">
        <aside className="side-nav" aria-label="App menu"><Side /></aside>
        <main id="content">
          <div className="pagebody">{children}</div>
          <footer className="app-foot">
            <span>© 2026 KASSTRA</span>
            <span>{STATUS_LINE}</span>
            <Link href="/security">How money can be lost</Link>
          </footer>
        </main>
      </div>
    </div>
  );
}

/** Page title block. */
export function PageHead({ eyebrow, title, text, link }: { eyebrow: string; title: string; text: string; link?: { href: string; label: string } }) {
  return (
    <header className="cmd-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {link ? <Link href={link.href} className="text-link">{link.label} <ArrowUpRight size={11} /></Link> : null}
    </header>
  );
}

/** Title block of the reference pages: the handbook and the network page. */
export function DocHead({ chip, title, text }: { chip: string; title: string; text: string }) {
  return (
    <header className="doc-head">
      <span className="chip">{chip}</span>
      <h1>{title}</h1>
      <p>{text}</p>
    </header>
  );
}
