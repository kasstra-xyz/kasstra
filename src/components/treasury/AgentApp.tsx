"use client";

import { useCallback, useEffect, useState } from "react";
import { encodeFunctionData, stringToHex } from "viem";
import { CHAIN, isAddress } from "@/config/brand";
import { factoryLive } from "@/config/contracts";
import { AGENT_READS, allowancesFor, checkSpend, explain, isTreasury, readTreasury, type TreasuryState } from "@/lib/client";
import { eth, parseEth } from "@/lib/format";
import { REFUSALS, TREASURY_ABI, type AllowanceView } from "@/lib/treasury";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useWallet } from "@/components/wallet/WalletProvider";
import { AllowanceCard } from "@/components/treasury/AllowanceCard";
import { Field, Says, settle, useAction } from "@/components/treasury/parts";
import { useTreasuryParam } from "@/components/treasury/useTreasuryParam";

type Loaded = { t: TreasuryState; mine: AllowanceView[]; total: number; who: string };

/** Spending as an agent: the connected wallet pays from allowances that name it. */
export function AgentApp() {
  const { address, onChain, switchNetwork } = useWallet();
  const { open } = useWalletModal();
  const given = useTreasuryParam();
  const [typed, setTyped] = useState<string | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const { busy, said, run } = useAction();
  const text = typed ?? given;

  const load = useCallback(async (at: string, who: string) => {
    if (!isAddress(at)) throw new Error("Enter the address of a treasury.");
    if (!(await isTreasury(at))) throw new Error("This address is not a KASSTRA treasury.");
    const [t, { mine, total }] = await Promise.all([readTreasury(at), allowancesFor(at, who)]);
    setData({ t, mine, total, who });
  }, []);

  if (!factoryLive) return <section className="panel" data-testid="not-deployed"><h2>The contracts are not deployed yet</h2><p>Agents can spend once the owner of a treasury has set an allowance on {CHAIN.name}. That is not possible yet.</p></section>;
  if (!address) return <section className="panel"><h2>Connect the agent&apos;s wallet</h2><p>Use the wallet that the owner named in the allowance. It pays the gas itself.</p><div className="acts-row"><button type="button" className="btn btn-primary" onClick={open}>Connect wallet</button></div></section>;
  if (!onChain) return <section className="panel"><h2>Your wallet is on another network</h2><div className="acts-row"><button type="button" className="btn btn-primary" onClick={() => void switchNetwork()}>Switch to {CHAIN.name}</button></div></section>;

  const shown = data && data.who === address ? data : null;
  return (
    <>
      <section className="panel">
        <h2>Find your allowance</h2>
        <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => load(text.trim(), address)); }}>
          <Field label="Address of the treasury"><input spellCheck={false} placeholder="0x" value={text} onChange={(e) => setTyped(e.target.value)} data-testid="ag-treasury" /></Field>
          <div className="acts-row"><button className="btn btn-primary" disabled={busy} data-testid="ag-load">Read allowances</button></div>
          <Says said={said} />
        </form>
      </section>
      {shown ? (
        <section className="panel">
          <h2>Allowances for this wallet</h2>
          {shown.t.frozen ? <p className="says bad" data-testid="ag-frozen">The owner froze this treasury. No agent can spend.</p> : null}
          {shown.total > AGENT_READS ? <p className="dim">This treasury has had {shown.total} allowances. Only the newest {AGENT_READS} were read, so an older one may be missing here.</p> : null}
          {shown.mine.length === 0 ? <p>This wallet is not the agent of any allowance here.</p> : (
            <div>{shown.mine.map((v) => <AllowanceCard key={v.id} v={v} now={shown.t.now}><Spend t={shown.t} v={v} who={address} done={() => void load(shown.t.address, address).catch(() => {})} /></AllowanceCard>)}</div>
          )}
        </section>
      ) : null}
    </>
  );
}

function Spend({ t, v, who, done }: { t: TreasuryState; v: AllowanceView; who: string; done: () => void }) {
  const { sendTransaction } = useWallet();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [answer, setAnswer] = useState<{ for: string; text: string; ok: boolean } | null>(null);
  const { busy, said, run } = useAction();
  const wei = parseEth(text);

  // The contract itself answers whether this payment would pass, before anything is signed.
  useEffect(() => {
    if (wei === null) return;
    let on = true;
    const timer = setTimeout(() => {
      checkSpend(t.address, v.id, who, wei).then(
        (r) => on && setAnswer({ for: text, text: REFUSALS[r] ?? "Refused.", ok: r === 0 }),
        (e) => on && setAnswer({ for: text, text: explain(e), ok: false }),
      );
    }, 350);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [wei, text, t.address, v.id, who]);

  if (v.usage.revoked || Number(v.terms.validUntil) < t.now) return null;
  const a = wei !== null && answer?.for === text ? answer : null;
  return (
    <form
      className="form"
      style={{ marginTop: 20 }}
      onSubmit={(e) => {
        e.preventDefault();
        void run(async (say) => {
          if (wei === null) throw new Error("Enter an amount of ETH above zero.");
          if (new TextEncoder().encode(note).length > 32) throw new Error("The note can hold at most 32 bytes.");
          const data = encodeFunctionData({ abi: TREASURY_ABI, functionName: "spend", args: [BigInt(v.id), wei, stringToHex(note, { size: 32 })] });
          if (!(await settle(sendTransaction({ to: t.address, data }), say, `${eth(wei)} ETH paid.`))) return;
          setText("");
          setNote("");
          done();
        });
      }}
    >
      <Field label="Amount in ETH"><input inputMode="decimal" placeholder="0.001" value={text} onChange={(e) => setText(e.target.value)} data-testid={`spend-amount-${v.id}`} /></Field>
      <Field label="Note, optional" hint="Up to 32 bytes. Public on the chain."><input maxLength={32} value={note} onChange={(e) => setNote(e.target.value)} data-testid={`spend-note-${v.id}`} /></Field>
      <div aria-live="polite">{a ? <p className={`says ${a.ok ? "good" : "bad"}`} data-testid={`spend-check-${v.id}`}>{a.text}</p> : null}</div>
      <div className="acts-row"><button className="btn btn-primary" disabled={busy || !a?.ok} data-testid={`spend-${v.id}`}>Pay</button></div>
      <Says said={said} />
    </form>
  );
}
