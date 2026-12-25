"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { explorerTx } from "@/config/brand";
import { LIMITS } from "@/config/contracts";
import { LOSS, STATUS_LINE } from "@/lib/copy";
import { explain, waitForReceipt } from "@/lib/client";

/** What the last action did, in words. */
export type Said = { tone: "wait" | "good" | "bad"; text: string; tx?: string } | null;

export function Says({ said }: { said: Said }) {
  return (
    <div aria-live="polite">
      {said ? (
        <p className={`says ${said.tone}`} data-testid={`said-${said.tone}`}>
          {said.text} {said.tx ? <a href={explorerTx(said.tx)} target="_blank" rel="noreferrer">See the transaction</a> : null}
        </p>
      ) : null}
    </div>
  );
}

/** Runs one action at a time and keeps the sentence that describes it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [said, say] = useState<Said>(null);
  const run = useCallback(async (work: (say: (s: Said) => void) => Promise<void>) => {
    setBusy(true);
    say(null);
    try {
      await work(say);
    } catch (e) {
      say({ tone: "bad", text: explain(e) });
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, said, say, run };
}

/** Sends a transaction, waits until the chain has it, and says so. */
export async function settle(send: Promise<string>, say: (s: Said) => void, done: string) {
  say({ tone: "wait", text: "Confirm in your wallet." });
  const tx = await send;
  say({ tone: "wait", text: "Sent. Waiting for the chain.", tx });
  const r = await waitForReceipt(tx);
  if (!r.ok) {
    say({ tone: "bad", text: "The transaction was included but failed. Nothing changed except the gas you paid.", tx });
    return null;
  }
  say({ tone: "good", text: done, tx });
  return r;
}

/** What the contract enforces, what only helps, and every way to lose money. Shown before a wallet is connected. */
export function Disclosures() {
  return (
    <div className="risk" data-testid="disclosures">
      <p>{STATUS_LINE} ETH only. Put in only what you can lose completely. A lost owner key cannot be replaced or recovered.</p>
      <p><b>What the contract does:</b> it refuses a withdrawal or a new allowance without both of your signatures, a payment outside its allowance, and every payment while you have frozen agents.</p>
      <p><b>What this website does:</b> it shows and prepares. It has no key of yours, and it cannot stop a payment or an agent.</p>
      <ul>
        {LOSS.map((l) => <li key={l.title}>{l.title}.</li>)}
        <li>Freezing is up to you. We watch nothing and send no alerts.</li>
        <li>The cap of {LIMITS.depositCapEth} ETH applies to deposits. Another contract can force more ETH in.</li>
      </ul>
      <p><Link href="/security">Read what each of these means</Link></p>
    </div>
  );
}

export function LossBox() {
  return (
    <div className="risk" data-testid="loss">
      <p><b>Experimental. No independent review yet.</b> Use only an amount you can lose completely.</p>
      {LOSS.map((l) => <p key={l.title}><b>{l.title}.</b> {l.text}</p>)}
      <p><Link href="/security">Read Keys &amp; risks</Link></p>
    </div>
  );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={`field ${wide ? "all" : ""}`}>{label}{children}{hint ? <small>{hint}</small> : null}</label>;
}
