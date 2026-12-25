"use client";

import { useEffect, useRef, useState } from "react";
import { simulate } from "@/lib/client";
import { eth, parseEth } from "@/lib/format";
import { makeActors, type Actors, type Intent, type SimRow, type SimState } from "@/lib/simrun";
import { MAX_STEPS, SIM_DEPOSIT, SIM_TERMS } from "@/lib/simulation";
import { Field, Says, useAction } from "@/components/treasury/parts";

const STEPS = ["Treasury", "Allowance", "Payments", "Freeze", "Withdraw"];
const START: Intent[] = [{ kind: "create" }, { kind: "arm" }, { kind: "deposit", amount: SIM_DEPOSIT }];
const OVER = SIM_TERMS.maxPerTx + SIM_TERMS.maxPerTx / 2n;
/** Room that freeze, the agent's last try and two withdrawals need at the end of a run. */
const PAY_ROOM = MAX_STEPS - 4;

function label({ intent: s }: SimRow): [who: string, what: string] {
  if (s.kind === "create") return ["Owner's wallet", "Create the treasury"];
  if (s.kind === "arm") return ["Wallet and key", "Prove the post-quantum key"];
  if (s.kind === "deposit") return ["Owner's wallet", `Deposit ${eth(s.amount)} ETH`];
  if (s.kind === "allow") return ["Wallet and key", "Set the allowance"];
  if (s.kind === "pay") return ["Agent", `Pay ${eth(s.amount)} ETH`];
  if (s.kind === "freeze") return ["Owner's wallet", "Freeze all agents"];
  return ["Wallet and key", `Withdraw ${eth(s.amount)} ETH${s.spoil ? ", one bit of the key's signature changed" : ""}`];
}

/** A full run without a wallet: the live contracts execute it in a trial run that the network does not keep. */
export function Simulation() {
  const actors = useRef<Actors | null>(null);
  const [state, setState] = useState<SimState | null>(null);
  const [text, setText] = useState("0.001");
  const { busy, said, say, run } = useAction();

  useEffect(() => () => void actors.current?.secretKey.fill(0), []);

  const step = (...more: Intent[]) => run(async (tell) => {
    tell({ tone: "wait", text: state ? "Signing again and running all steps on the live contracts." : "Making a throwaway key and running the first steps on the live contracts." });
    actors.current ??= await makeActors();
    const next = await simulate(actors.current, [...(state?.rows.map((r) => r.intent) ?? []), ...more]);
    setState(next);
    const last = next.rows[next.rows.length - 1];
    const [, what] = label(last);
    tell(last.ok ? { tone: "good", text: `Simulated. The contract accepted: ${what}.` } : { tone: "bad", text: `Simulated. The contract refused: ${what}. ${last.why}` });
  });
  const reset = () => {
    actors.current?.secretKey.fill(0);
    actors.current = null;
    setState(null);
    setText("0.001");
    say(null);
  };

  const rows = state?.rows ?? [];
  const has = (kind: Intent["kind"]) => rows.some((r) => r.intent.kind === kind && r.ok);
  const [allowed, frozen, out] = [has("allow"), Boolean(state?.frozen), has("withdraw")];
  const spoiled = rows.some((r) => r.intent.kind === "withdraw" && !r.ok);
  const triedFrozen = frozen && rows[rows.length - 1].intent.kind !== "freeze";
  const at = !state ? 0 : !allowed ? 1 : out ? 5 : frozen ? 4 : has("pay") ? 3 : 2;
  const full = rows.length >= PAY_ROOM;
  const pay = (amount: bigint) => step({ kind: "pay", amount });

  return (
    <section className="panel" id="simulation" data-testid="sim" style={{ marginTop: 16, scrollMarginTop: 24 }}>
      <div className="acts-row"><span className="chip on">Simulation</span><span className="chip">No wallet, no real ETH</span></div>
      <h2>Try the whole run without a wallet.</h2>
      <p>Your browser makes a throwaway post-quantum key and signs with it. The KASSTRA factory and the signature verifier on Robinhood Chain then run your steps in a trial run. Nothing is sent, nothing is stored on the chain, and the ETH is play money.</p>
      <ol className="flow" aria-label="Steps of the simulation" style={{ paddingBottom: 8 }}>
        {STEPS.map((s, i) => <li key={s} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span>0{i + 1}</span>{s}</li>)}
      </ol>

      {!state ? (
        <div className="acts-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void step(...START)} data-testid="sim-start">Make a test key and a treasury</button></div>
      ) : !allowed ? (
        <>
          <p>Now give an agent an allowance. It may pay one recipient: {eth(SIM_TERMS.maxPerTx)} ETH per payment, {eth(SIM_TERMS.maxPerPeriod)} ETH per day, {eth(SIM_TERMS.maxTotal)} ETH in total, for {SIM_TERMS.days} days.</p>
          <div className="acts-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void step({ kind: "allow" })} data-testid="sim-allow">Sign the allowance</button></div>
        </>
      ) : out ? (
        <p>The owner has the ETH back. This treasury was never on the chain, and its key is gone when you start again or leave the page.</p>
      ) : frozen ? (
        <>
          <p>The agents are frozen. The owner can still take the ETH out, with both keys.</p>
          <div className="acts-row">
            {!triedFrozen ? <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void pay(SIM_TERMS.maxPerTx)} data-testid="sim-frozen-pay">Let the agent pay {eth(SIM_TERMS.maxPerTx)} ETH</button> : null}
            {!spoiled ? <button type="button" className="btn btn-line" disabled={busy} onClick={() => void step({ kind: "withdraw", amount: state.balance, spoil: true })} data-testid="sim-spoil">Withdraw with a changed signature</button> : null}
            <button type="button" className={`btn ${triedFrozen ? "btn-primary" : "btn-line"}`} disabled={busy} onClick={() => void step({ kind: "withdraw", amount: state.balance, spoil: false })} data-testid="sim-withdraw">Withdraw with both keys</button>
          </div>
        </>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const wei = parseEth(text);
            if (wei === null || wei >= 10n ** 19n) return say({ tone: "bad", text: "Enter an amount of ETH above zero, for example 0.001." });
            void pay(wei);
          }}
        >
          <Field label="The agent pays, in ETH" hint={`Its limit is ${eth(SIM_TERMS.maxPerTx)} ETH per payment and ${eth(SIM_TERMS.maxPerPeriod)} ETH per day.`}><input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-testid="sim-amount" /></Field>
          <div className="acts-row">
            <button className="btn btn-primary" disabled={busy || full} data-testid="sim-pay">Pay as the agent</button>
            <button type="button" className="btn btn-line" disabled={busy || full} onClick={() => void pay(OVER)} data-testid="sim-over">Try {eth(OVER)} ETH, over the limit</button>
            <button type="button" className="btn btn-line" disabled={busy} onClick={() => void step({ kind: "freeze" })} data-testid="sim-freeze">Freeze all agents</button>
          </div>
          {full ? <p className="dim">One simulation has room for {PAY_ROOM - 4} payments. Freeze the agents to go on.</p> : null}
        </form>
      )}
      <Says said={said} />

      {state ? (
        <>
          <dl className="stats three-up" data-testid="sim-stats">
            <div><dt>Treasury holds</dt><dd>{eth(state.balance)} ETH<small>play money</small></dd></div>
            <div><dt>Agent has paid</dt><dd>{eth(state.spent)} ETH<small>of {eth(SIM_TERMS.maxTotal)} in total</small></dd></div>
            <div><dt>Agents</dt><dd>{frozen ? "Frozen" : allowed ? "Can pay" : "None yet"}</dd></div>
          </dl>
          <ol className="log" data-testid="sim-log">
            {rows.map((r, i) => {
              const [who, what] = label(r);
              return <li key={i}><span className="when">{who}</span><span>{what}{r.ok ? null : <><br /><span className="when">{r.why}</span></>}</span><span>{r.ok ? "Accepted" : "Refused"} <span className="when">{r.gas.toLocaleString("en-US")} gas</span></span></li>;
            })}
          </ol>
          <p className="dim">Run on top of block {state.after}. Each click runs all steps again from an empty treasury, because the network keeps nothing. Two things are not tested here: the signature of a wallet, because a trial run only names the sender, and the gas you would pay.</p>
          <div className="acts-row"><button type="button" className="btn btn-line" disabled={busy} onClick={reset} data-testid="sim-reset">Start again</button></div>
        </>
      ) : null}
    </section>
  );
}
