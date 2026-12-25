import type { Metadata } from "next";
import Link from "next/link";
import { ART } from "@/config/assets";
import { CHAIN, explorerAddress, shortAddress } from "@/config/brand";
import { FACTORY, VERIFIER, VERIFIER_KEY_FACTORY, factoryLive } from "@/config/contracts";
import { PAGES } from "@/config/nav";
import { LOSS, SMALL_FACTS, STATUS_LINE } from "@/lib/copy";
import { Story } from "@/components/home/Story";
import { Art } from "@/components/site/Art";
import { CaStrip } from "@/components/site/CaStrip";
import { ArrowDown, ArrowUpRight } from "@/components/site/Icons";
import { Reveal } from "@/components/site/Reveal";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { TreasuryCount } from "@/components/site/TreasuryCount";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const NAMES = ["The fortress", "Who holds what", "Taking ETH out", "Stopping an agent", "See for yourself", "What is inside", "Before you start"];
const STATE = factoryLive ? "Experimental. No independent review yet." : "Experimental. No independent review yet. Contracts not deployed yet.";

function Chapter({ n, label, title, children }: { n: string; label: string; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <article className="chapter">
      <div className="wrap grid">
        <div className="body">{children}</div>
        <div className="head">
          <p className="eyebrow">{n} / {label}</p>
          <h2>{title}</h2>
        </div>
      </div>
    </article>
  );
}

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="content">
        <Story names={NAMES}>
          <article className="chapter hero on">
            <div className="wrap">
              <div className="copy">
                <p className="eyebrow sq">The fortified treasury for AI agents</p>
                <h1>
                  <span>Give your agent an allowance,</span>
                  <span className="dim">not your<br />wallet.</span>
                </h1>
                <p className="lead">Your ETH sits in a contract of your own on {CHAIN.name}. An agent can spend from it only on terms you signed. To take it out yourself, you need your wallet and a second, post-quantum key.</p>
                <p className="fine">Neither key is ever sent to us.{factoryLive ? <> No wallet at hand? <Link href="/treasury#simulation" className="in-text">Run a simulation</Link>.</> : null}</p>
                <div className="cta">
                  <Link href="/treasury" className="btn btn-primary">Open a treasury <span className="box"><ArrowUpRight size={12} /></span></Link>
                  <a href="#infrastructure" className="btn btn-line">See how it works <ArrowDown size={11} /></a>
                </div>
                <CaStrip />
                <p className="fine">Holds ETH and nothing else, at most {SMALL_FACTS.cap} per treasury.<br />{STATE}</p>
              </div>
            </div>
          </article>

          <Chapter n="02" label="Who holds what" title={<>Agents spend.<br />You command.</>}>
            <p className="lead">Your agent signs with a wallet of its own. You sign its allowance. It never gets a key of yours.</p>
            <p className="fine">An allowance names one recipient, three amounts (each payment, each period, all together) and the day it ends. A payment that breaks one of these five is refused.</p>
            <Link href="/security" className="text-link">{PAGES.security} <ArrowUpRight size={11} /></Link>
          </Chapter>

          <Chapter n="03" label="Taking ETH out" title={<>Two signatures.<br />One fortress.</>}>
            <p className="lead">Your wallet makes one signature. A key created in your browser makes the other, with a method designed to withstand quantum computers.</p>
            <div className="rule">
              <span>ECDSA<small>secp256k1</small></span>
              <span className="and">plus</span>
              <span>ML-DSA-65<small>FIPS 204</small></span>
            </div>
            <p className="fine">You need the pair to take ETH out, to write an allowance and to lift a freeze. Agents do not have a second key: their payments carry a wallet signature only.</p>
          </Chapter>

          <Chapter n="04" label="Stopping an agent" title={<>Stop any agent with one key.</>}>
            <p className="lead">Your wallet is enough to freeze them all or to end one allowance for good. Starting again takes both keys.</p>
            <dl className="facts">
              <div><dt>It holds</dt><dd>ETH</dd></div>
              <div><dt>Deposit cap, per treasury</dt><dd>{SMALL_FACTS.cap}</dd></div>
              <div><dt>Our contracts</dt><dd>{factoryLive ? "Deployed, experimental" : "Not deployed yet"}</dd></div>
            </dl>
            <Link href="/treasury" className="text-link">{PAGES.treasury} <ArrowUpRight size={11} /></Link>
          </Chapter>

          <Chapter n="05" label="See for yourself" title={<>Test our claims without us.</>}>
            <p className="lead">A contract on the chain checks the second signature. The code is an open library by SKALE Labs. It has no owner and cannot be changed. Our own part is the factory.</p>
            <div className="rows">
              <a href={explorerAddress(VERIFIER)} target="_blank" rel="noreferrer"><span className="n">01</span><span className="t">ML-DSA verifier<small>Open library by SKALE Labs</small><small>{shortAddress(VERIFIER, 14, 12)}</small></span><ArrowUpRight size={11} /></a>
              <a href={explorerAddress(VERIFIER_KEY_FACTORY)} target="_blank" rel="noreferrer"><span className="n">02</span><span className="t">Verifier key factory<small>Same library</small><small>{shortAddress(VERIFIER_KEY_FACTORY, 14, 12)}</small></span><ArrowUpRight size={11} /></a>
              {factoryLive ? (
                <a href={explorerAddress(FACTORY)} target="_blank" rel="noreferrer"><span className="n">03</span><span className="t">KASSTRA factory<small>{shortAddress(FACTORY, 14, 12)}</small></span><ArrowUpRight size={11} /></a>
              ) : (
                <div className="static"><span className="n">03</span><span className="t">KASSTRA factory<small>Not deployed yet</small></span></div>
              )}
              <Link href="/evidence#signature-test"><span className="n">04</span><span className="t">{PAGES.sigtest}<small>Ask the verifier yourself, no wallet</small></span><ArrowUpRight size={11} /></Link>
            </div>
            <p className="fine">{CHAIN.name}, chain {CHAIN.id}. We compared the verifier byte for byte with its published source.</p>
            <p className="fine">Matching code says nothing about mistakes in it. Nobody outside the project has reviewed ours yet.</p>
          </Chapter>

          <Chapter n="06" label="What is inside" title={<>Six tools around your ETH.</>}>
            <p className="lead">{factoryLive ? "You sign up for nothing. All six are open. We tested the full run on a copy of the chain." : "You sign up for nothing. The key, its backup test and the evidence work today. The rest waits for our contracts."}</p>
            {factoryLive ? <p className="fine"><TreasuryCount /></p> : null}
            <div className="rows">
              {[
                ["/treasury", PAGES.treasury, "Hold ETH, set limits"],
                ["/agent", PAGES.agent, "Pay inside an allowance"],
                ["/key", PAGES.key, "Make it, test the backup"],
                ["/key#withdraw-tool", PAGES.tool, "Works without this website"],
                ["/activity", PAGES.activity, "Every action, from the chain"],
                ["/evidence", PAGES.evidence, "Code hashes and tests"],
              ].map(([href, t, s]) => (
                <Link key={href} href={href}><span className="dot-sq" /><span className="t">{t}<small>{s}</small></span><ArrowUpRight size={11} /></Link>
              ))}
            </div>
          </Chapter>

          <Chapter n="07" label="Before you start" title={<>Know the risks first.</>}>
            <p className="lead">The page {PAGES.security} lists every way to lose your ETH that we know of. Read it, then decide.</p>
            <Link href="/treasury" className="btn btn-primary" style={{ marginTop: 24 }}>Open a treasury <span className="box"><ArrowUpRight size={12} /></span></Link>
            <p className="fine">{STATE} Lose either key and nobody can withdraw.</p>
          </Chapter>
        </Story>

        <div className="editorial">
          <section className="sec full mid" id="infrastructure">
            <div className="wrap">
              <p className="eyebrow">01 / How it works</p>
              <h2>Your ETH waits<br />behind a gate.</h2>
              <p>The gate is a contract that belongs to you. An agent asks it for a payment, the contract compares that with the terms you signed, and pays or refuses.</p>
              <Reveal className="pano"><Art slot={ART.citadel} /></Reveal>
              <p className="chain-line"><span>The agent asks</span><span>←</span><span>The contract decides</span><span>←</span><span>You write the terms</span></p>
            </div>
          </section>

          <section className="sec">
            <div className="wrap">
              <div className="sec-head">
                <p>Each card opens the page<br />where you use it.</p>
                <div><p className="eyebrow">02 / The parts</p><h2>Four things you<br />will work with.</h2></div>
              </div>
              <Reveal className="cards">
                {[
                  { href: "/treasury", art: ART.vault, e: "A contract of your own", t: PAGES.treasury, p: `Put aside up to ${SMALL_FACTS.cap} for your agents. None of them can withdraw it.` },
                  { href: "/key", art: ART.keys, e: "Your second lock", t: PAGES.key, p: "Made in your browser and kept in a file. Without it, your wallet alone gets nothing out." },
                  { href: "/agent", art: ART.courier, e: "For the agent's wallet", t: PAGES.agent, p: "The agent sees what it may still spend and pays its one recipient. Code can do the same." },
                  { href: "/activity", art: ART.drawbridge, e: "Read from the chain", t: PAGES.activity, p: "See what each agent paid. To stop one, you send a transaction with your wallet." },
                ].map((c) => (
                  <Link key={c.t} href={c.href} className="card">
                    <div className="art"><Art slot={c.art} /></div>
                    <div className="txt"><p className="eyebrow">{c.e}</p><h3><span>↖</span>{c.t}</h3><p>{c.p}</p></div>
                  </Link>
                ))}
              </Reveal>
            </div>
          </section>

          <section className="sec b mid" id="how">
            <div className="wrap">
              <p className="eyebrow">03 / Four steps</p>
              <h2>From empty contract to first payment.</h2>
              <Reveal className="duo">
                <div className="art"><Art slot={ART.courier} /></div>
                <svg viewBox="0 0 108 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="M108 6H2M7 1L2 6l5 5" /></svg>
                <div className="art"><Art slot={ART.vault} /></div>
              </Reveal>
              <ol className="steps4">
                <li><span>01</span><h3>Get your two keys.</h3><p>Connect your wallet, make the post-quantum key and test that its backup restores.</p></li>
                <li><span>02</span><h3>Fill your contract.</h3><p>Create it, open it with the second key, add a little ETH. It takes {SMALL_FACTS.cap} at most.</p></li>
                <li><span>03</span><h3>Write the terms.</h3><p>One agent, one recipient, three amounts, one last day. Nobody can edit them later.</p></li>
                <li><span>04</span><h3>Keep an eye on it.</h3><p>Look at the history when you like. Your wallet stops agents. With both keys you take your ETH back.</p></li>
              </ol>
            </div>
          </section>

          <section className="sec full">
            <div className="wrap split">
              <Reveal className="art"><Art slot={ART.keys} /></Reveal>
              <div className="copy">
                <p className="eyebrow">04 / Taking ETH out</p>
                <h2>A stolen wallet key is not enough.</h2>
                <p>A thief with your wallet key still cannot empty the treasury. In the same transaction, the contract also wants a signature from your post-quantum key.</p>
                <div className="pair"><span>ECDSA</span><i>+</i><span>ML-DSA-65</span></div>
                <p className="small">A new allowance and the end of a freeze ask for the pair too. Agent payments do not: they carry only the signature of the agent&apos;s wallet.</p>
                <Link href="/security" className="text-link">{PAGES.security} <ArrowUpRight size={11} /></Link>
              </div>
            </div>
          </section>

          <section className="sec">
            <div className="wrap">
              <div className="sec-head">
                <p>Three places, three jobs. Only one of them can refuse a payment.</p>
                <div><p className="eyebrow">05 / Who does what</p><h2>The limits live<br />in the contract.</h2></div>
              </div>
              <Reveal className="three">
                <Link href="/treasury"><div className="art"><Art slot={ART.vault} /></div><p className="eyebrow">Has the last word</p><h3>{PAGES.treasury} ↗</h3><p>It checks each limit, the freeze and both signatures, whatever page or program the request came from.</p></Link>
                <Link href="/key"><div className="art"><Art slot={ART.keys} /></div><p className="eyebrow">Keeps the second key</p><h3>Your browser ↗</h3><p>It makes and encrypts the post-quantum key, writes out what you sign, and never sends the key. It cannot block anything.</p></Link>
                <Link href="/activity"><div className="art"><Art slot={ART.tablets} /></div><p className="eyebrow">Shows and prepares</p><h3>This website ↗</h3><p>It reads the chain and prepares transactions. It holds no key, and nothing here freezes an agent for you.</p></Link>
              </Reveal>
              <p className="boundary">We do not watch your treasury and we send no alerts. An agent can skip this website, but not the limits you signed. If this website is gone, you need our <Link href="/key#withdraw-tool" className="in-text">withdrawal tool</Link> to get your ETH out.</p>
            </div>
          </section>

          <section className="sec c full" id="developers">
            <div className="wrap split dev">
              <div className="copy">
                <p className="eyebrow">06 / For builders</p>
                <h2>Your code asks first, then pays.</h2>
                <p>An agent needs a wallet, the treasury address and its allowance number. One free call tells it whether a payment would pass, one more pays.</p>
                <Link href="/documentation#agents" className="text-link">{PAGES.code} <ArrowUpRight size={11} /></Link>
                <p className="small" style={{ marginTop: 32 }}>Tools for agents (MCP), browser notifications and assets other than ETH are planned. They do not exist yet.</p>
              </div>
              <Reveal className="art"><Art slot={ART.plate} /></Reveal>
            </div>
          </section>

          <section className="sec full mid" id="mainnet">
            <div className="wrap">
              <p className="eyebrow">07 / What is live</p>
              <h2>{factoryLive ? <>Our factory is<br />on the chain.</> : <>Our contracts are<br />not deployed yet.</>}</h2>
              <p>{factoryLive ? "It creates treasuries, and each one is a contract of its own. All of it is still experimental." : "They are written, and tested on a copy of the chain. Making a key and testing its backup already works."}</p>
              <dl className="netfacts">
                <div><dt>Deposit cap</dt><dd>{SMALL_FACTS.cap}</dd></div>
                <div><dt>It holds</dt><dd>ETH</dd></div>
                <div><dt>Id in your wallet</dt><dd>{CHAIN.id}</dd></div>
                <div><dt>{factoryLive ? "It runs on" : "It will run on"}</dt><dd>{CHAIN.name}</dd></div>
              </dl>
              <details>
                <summary>How money can be lost for good</summary>
                <p>{STATUS_LINE} {factoryLive ? "" : "Contracts not deployed yet. "}Use only an amount you can lose completely.</p>
                <ul>{LOSS.map((l) => <li key={l.title}><b>{l.title}.</b> {l.text}</li>)}</ul>
                <Link href="/security" className="text-link">{PAGES.security} <ArrowUpRight size={11} /></Link>
              </details>
            </div>
          </section>

          <section className="sec b final full">
            <div className="wrap split">
              <Reveal className="art"><Art slot={ART.stronghold} /></Reveal>
              <div className="copy">
                <p className="eyebrow">First step</p>
                <h2>One small treasury is enough to begin.</h2>
                <Link href="/treasury" className="btn btn-primary">Open a treasury <ArrowUpRight size={12} /></Link>
                <p className="small">{CHAIN.name}, ETH only. {STATE}</p>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
