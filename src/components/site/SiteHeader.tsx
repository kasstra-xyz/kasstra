import Link from "next/link";
import { BRAND } from "@/config/brand";
import { HEADER_NAV, OPEN_APP, PAGES } from "@/config/nav";
import { Brand } from "@/components/site/Brand";
import { ArrowUp, ArrowUpRight, GithubIcon, XIcon } from "@/components/site/Icons";
import { MenuSheet } from "@/components/site/MenuSheet";

export function SiteHeader() {
  return (
    <header className="site-head">
      <div className="wrap">
        <div className="bar">
          <Link href="/" className="brand" aria-label="KASSTRA home"><Brand /></Link>
          <nav aria-label="Main">
            {HEADER_NAV.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          </nav>
          <div className="acts">
            {BRAND.hasGithub ? <a className="icon-link" href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source code on GitHub"><GithubIcon size={19} /></a> : null}
            {BRAND.hasX ? <a className="icon-link" href={BRAND.x} target="_blank" rel="noreferrer" aria-label={`${BRAND.xHandle} on X`}><XIcon size={18} /></a> : null}
            <Link href="/app" className="btn btn-primary">{OPEN_APP} <span className="box"><ArrowUpRight size={12} /></span></Link>
            <MenuSheet />
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const links = [["/treasury", PAGES.treasury], ["/security", PAGES.security], ["/documentation", PAGES.documentation]];
  return (
    <footer className="foot">
      <div className="wrap">
        <p>© 2026 KASSTRA<br />Experimental. No independent review yet.</p>
        <nav aria-label="Footer">
          {links.map(([href, label]) => <Link key={href} href={href}>{label} <ArrowUpRight size={10} /></Link>)}
          <a href="#mainnet">What is live <ArrowUp size={10} /></a>
        </nav>
        <div className="who">
          <span className="brand"><Brand /></span>
          <p>{BRAND.slogan}</p>
          <p>Not affiliated with Robinhood Markets, Inc.</p>
        </div>
      </div>
    </footer>
  );
}
