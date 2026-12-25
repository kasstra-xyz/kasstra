import type { Metadata } from "next";
import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import { VERIFIER_SOURCE } from "@/config/contracts";
import artifacts from "@/lib/contracts/artifacts.json";
import { readProof } from "@/lib/server/proof";
import { SignatureTest } from "@/components/treasury/SignatureTest";
import { AppShell, PageHead } from "@/components/site/AppShell";

export const metadata: Metadata = { title: "Evidence", description: "Addresses, code hashes and transactions behind the claims on this site.", alternates: { canonical: "/evidence" } };
export const dynamic = "force-dynamic";

const state = (m: boolean | null) => (m === null ? "The chain did not answer" : m ? "Matches the published source" : "Does not match");

export default async function Page() {
  const p = await readProof();
  const codes = [
    ["ML-DSA verifier", p.verifier],
    ["Verifier key factory", p.keyFactory],
  ] as const;
  return (
    <AppShell>
      <PageHead eyebrow={`Read from ${CHAIN.name}`} title="Evidence" text="What this site claims, with something you can check yourself. A value we could not read is shown as not answered." link={{ href: "/api/proof", label: "Same data as JSON" }} />
      <dl className="stats">
        <div><dt>Newest block read</dt><dd>{p.block ?? "Not answered"}</dd></div>
        <div><dt>KASSTRA factory</dt><dd>{p.factory.deployed ? "Deployed" : "Not deployed yet"}</dd></div>
        <div><dt>Treasuries created</dt><dd>{p.factory.deployed ? (p.factory.treasuries ?? "Not answered") : "None"}</dd></div>
        <div><dt>Independent review</dt><dd>None yet</dd></div>
      </dl>
      <section className="block">
        <p className="eyebrow">Signature verifier</p>
        <h2>The code that checks your post-quantum key.</h2>
        <p>We compiled the <a href={VERIFIER_SOURCE} target="_blank" rel="noreferrer">published library</a> and compared it with the code on the chain. This page hashes the code on the chain again and compares it with our result.</p>
        <div className="doc-rows">
          {codes.map(([name, c]) => (
            <div key={name}><span>{name}<br /><a className="mono-cut" href={explorerAddress(c.address)} target="_blank" rel="noreferrer">{c.address}</a></span><span className="r" data-testid="code-state">{state(c.matches)}<br />{c.codeHash ? `${c.codeHash.slice(0, 18)}…` : ""}</span></div>
          ))}
        </div>
      </section>
      <section className="block" id="signature-test">
        <p className="eyebrow">Try it without a wallet</p>
        <h2>Change one bit and the signature is refused.</h2>
        <SignatureTest />
      </section>
      <section className="block">
        <p className="eyebrow">Our contracts</p>
        <h2>{p.factory.deployed ? "The factory and its source." : "Written and tested, not deployed yet."}</h2>
        <div className="doc-rows">
          <div><span>Factory address</span><span className="r">{p.factory.deployed ? <a className="mono-cut" href={explorerAddress(p.factory.address)} target="_blank" rel="noreferrer">{p.factory.address}</a> : "None yet"}</span></div>
          <div><span>Factory uses the verifier above</span><span className="r">{!p.factory.deployed ? "After deployment" : p.factory.verifierMatches === null ? "Not answered" : p.factory.verifierMatches ? "Yes" : "No"}</span></div>
          <div><span>KasstraFactory creation code, sha256</span><span className="r mono-cut">{artifacts.KasstraFactory.sha256}</span></div>
          <div><span>KasstraTreasury creation code, sha256</span><span className="r mono-cut">{artifacts.KasstraTreasury.sha256}</span></div>
        </div>
      </section>
      <section className="block">
        <p className="eyebrow">Our own tests</p>
        <h2>What we ran before publishing.</h2>
        <div className="doc-rows">
          <div><span>Contract tests</span><span className="r wide right">36 local tests and 2 on a copy of {CHAIN.name}. They include random sequences of actions and the NIST test vectors for ML-DSA-65.</span></div>
          <div><span>Full run in a browser</span><span className="r wide right">On a local copy of the chain: create, deposit, pay inside the limits, get refused outside them, freeze, unfreeze, revoke, withdraw, and withdraw again with the withdrawal tool alone.</span></div>
        </div>
        <p style={{ marginTop: 24 }}>These are tests by the people who wrote the code. They are not an independent review.</p>
      </section>
      <section className="block">
        <p className="eyebrow">Transactions on {CHAIN.name}</p>
        <h2>{p.transactions.length ? "Runs by the team." : "None yet."}</h2>
        {p.transactions.length ? <div className="doc-rows">{p.transactions.map((t) => <div key={t.hash}><span>{t.what}</span><span className="r"><a href={explorerTx(t.hash)} target="_blank" rel="noreferrer">{t.hash.slice(0, 14)}…</a><br />{t.ok === null ? "Not answered" : `${t.ok ? "Succeeded" : "Failed"}, gas ${t.gasUsed}`}</span></div>)}</div> : <p>When our team uses the contracts, the transactions are listed here and marked as ours.</p>}
      </section>
    </AppShell>
  );
}
