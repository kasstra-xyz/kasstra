import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { LIMITS, VERIFIER, VERIFIER_SOURCE } from "@/config/contracts";
import { PAGES } from "@/config/nav";
import { LOSS } from "@/lib/copy";
import { AppShell, PageHead } from "@/components/site/AppShell";

export const metadata: Metadata = { title: PAGES.security, description: "What the KASSTRA contracts enforce, what you still rely on, and how money in a treasury can be lost.", alternates: { canonical: "/security" } };

const ENFORCED = [
  ["One key takes nothing out", "withdraw() needs a transaction sent by your wallet and a valid ML-DSA-65 signature over the same withdrawal. The only other way out for ETH is an allowance you set."],
  ["A signature fits one action", "Each signature names the chain, the treasury, the action, every argument, a counter and an end time. Change one and the contract refuses it."],
  ["Used once, then void", "The counter goes up with each action that needs both keys, and with each freeze, so older signatures stop working. Revoking does not move it: a signed allowance that was not sent yet stays valid until its end time. Freeze to cancel it."],
  ["No deposit before the key works", "The contract refuses deposits until your post-quantum key has signed once on the chain."],
  ["Each payment is measured", "Agent, recipient, amount per payment, per period and in total, and the end date are checked each time."],
  ["We hold no switch", "Nobody owns the system. It has no upgrade, no pause and no fee. We cannot stop or change a treasury, also not to help."],
  [`Deposits stop at ${LIMITS.depositCapEth} ETH`, `A deposit that would lift the balance above ${LIMITS.depositCapEth} ETH is refused. No setting on this website can raise the cap.`],
];
const TRUST: [string, React.ReactNode][] = [
  ["Your computer or phone", "It makes the post-quantum key and signs with it. Malware there can use the key while you sign, and the wallet too if both are on one computer. A hardware wallet helps, because it shows each transaction on its own screen."],
  ["The page in front of you", "A changed copy could show one receiver while you sign for another. Check the address of the site, and read the transaction in your wallet."],
  ["Your wallet app", "It still signs with ECDSA, and it can never be replaced as an owner. The post-quantum key adds a second lock to this contract. The wallet itself stays as it is."],
  ["The checker by SKALE Labs", <>The contract asks an ML-DSA verifier at <span className="mono-cut">{VERIFIER}</span>, built from the <a href={VERIFIER_SOURCE} target="_blank" rel="noreferrer">mldsa-solidity library by SKALE Labs</a>. It has no owner and cannot be changed. If it wrongly accepted a signature, a thief would still need your wallet. If it wrongly refused yours, your ETH would be stuck.</>],
  ["The library that signs", "Your browser signs with @noble/post-quantum. Its authors say that nobody independent has reviewed it, and that JavaScript cannot promise constant-time signing."],
];
const REACH = [
  "No account. Our code has no analytics and no tracking, and the content policy blocks script files from other sites. A small server passes on requests to the chain and limits how many each visitor may send.",
  "That server can see your IP address together with the addresses you look at. Everything on the chain is public anyway: balances, agents, recipients, limits and notes.",
  "The content policy lets the browser load script files only from this site, and connect only to it and the network's RPCs.",
  "We never receive the post-quantum key or its password. Unencrypted, the key is held in memory only, while you make it, test it or sign.",
  "Key files are encrypted with AES-256-GCM. The password goes through 600,000 rounds of PBKDF2 first. The encrypted copy stays in this browser until you remove it.",
  "Libraries are pinned with integrity hashes, and the withdrawal tool is shown with its sha256, so that you can compare your copy.",
];
const CHECKS = [
  "The sentence that starts with \"You sign\" says what you want, with the right amount.",
  "Every character of the receiving address is the one you expect, not only the first and the last.",
  "Your wallet shows a transaction to your own treasury, with a value of 0 ETH.",
  `The wallet is on ${CHAIN.name}, chain ${CHAIN.id}.`,
  `You are on ${BRAND.domain}, not on a name that looks like it.`,
];
const RISKS = [
  ...LOSS,
  { title: "Only we have tested this", text: "Nobody outside the project has checked the contracts or this website." },
  { title: "Freezing is up to you", text: "We watch nothing and send no alerts. An agent that stays inside its limits is never stopped by itself." },
  { title: "Period limits are fixed windows", text: "Periods follow each other from the start of the allowance. An agent can spend the limit at the end of one and again at the start of the next. The total still holds." },
  { title: "The cap can be passed from outside", text: `The ${LIMITS.depositCapEth} ETH cap applies to deposits. Another contract can force ETH in without asking. You can withdraw it like the rest.` },
  { title: "The network stays as it is", text: `A treasury does not make ${CHAIN.name}, its operator or its bridge any stronger.` },
  { title: "Gas", text: "A withdrawal uses about 9.4 million gas. Your wallet needs about 0.0006 ETH before the site starts one, so never deposit everything you have." },
];

export default function Page() {
  return (
    <AppShell>
      <PageHead eyebrow="Before your first deposit" title={PAGES.security} text="KASSTRA is experimental and has had no independent review yet. Here is what the contract refuses, who else has to do their part, and how ETH gets lost." link={{ href: "/evidence", label: PAGES.evidence }} />
      <section className="block" style={{ marginTop: 24 }}>
        <p className="eyebrow">The contract says no</p>
        <h2 className="big">Rules that need no help from us.</h2>
        <div className="props">{ENFORCED.map(([t, p]) => <div key={t} className="prop"><h3>{t}</h3><p>{p}</p></div>)}</div>
        <p style={{ marginTop: 24 }}>Offline, one thing is missing: common wallets cannot make the post-quantum signature. Our <Link href="/key#withdraw-tool">withdrawal tool</Link> can. Save it next to your key file before you deposit.</p>
      </section>
      <section className="block">
        <p className="eyebrow">Not in the contract</p>
        <h2 className="big">Five things that must not fail.</h2>
        <dl className="trust">{TRUST.map(([t, p]) => <div key={t}><dt>{t}</dt><dd>{p}</dd></div>)}</dl>
      </section>
      <section className="block">
        <p className="eyebrow">Privacy</p>
        <h2 className="big">What this website learns and keeps.</h2>
        <ul className="marks">{REACH.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <section className="block">
        <p className="eyebrow">At the signing screen</p>
        <h2 className="big">Stop if one of these is not true.</h2>
        <ol className="checks">{CHECKS.map((t) => <li key={t}>{t}</li>)}</ol>
      </section>
      <section className="block" id="risks">
        <p className="eyebrow">Losing ETH</p>
        <h2 className="big">How money can be lost.</h2>
        <ul className="open-risks">{RISKS.map((l) => <li key={l.title}><b>{l.title}.</b> {l.text}</li>)}</ul>
      </section>
      <section className="block">
        <p className="eyebrow">Bugs</p>
        <h2 className="big">If you find a hole in it.</h2>
        <p>{BRAND.hasGithub ? <>Open the Security tab of our <a href={BRAND.github} target="_blank" rel="noreferrer">source repository</a> and report it in private.{BRAND.hasX ? <> If you find no private form there, ask <a href={BRAND.x} target="_blank" rel="noreferrer">{BRAND.xHandle}</a> on X for another private way, and do not post details in public.</> : null}</> : <>Our source repository, with its private report form, is not public yet.{BRAND.hasX ? <> Until it is, ask <a href={BRAND.x} target="_blank" rel="noreferrer">{BRAND.xHandle}</a> on X for a private way to report it.</> : null} Please do not post details in public.</>} Never try an attack on a treasury that belongs to someone else.</p>
      </section>
    </AppShell>
  );
}
