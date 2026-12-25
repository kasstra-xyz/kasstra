"use client";

import Link from "next/link";
import { useState } from "react";
import { encodeFunctionData, isAddress as isChecksummed, parseUnits } from "viem";
import { CHAIN, explorerAddress, isAddress, shortAddress } from "@/config/brand";
import { FACTORY, LIMITS, factoryLive } from "@/config/contracts";
import type { TreasuryState } from "@/lib/client";
import { eth, parseEth, span, utc } from "@/lib/format";
import { fingerprint } from "@/lib/pq/keyfile";
import type { StoredKey } from "@/lib/pq/keystore";
import { FACTORY_ABI, TREASURY_ABI, type KeyAction } from "@/lib/treasury";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useWallet } from "@/components/wallet/WalletProvider";
import { AllowanceCard } from "@/components/treasury/AllowanceCard";
import { KeyManager, useKeys } from "@/components/treasury/KeyManager";
import { Disclosures, Field, LossBox, Says, settle, useAction } from "@/components/treasury/parts";
import { TwoKeys } from "@/components/treasury/TwoKeys";
import { useTreasuries } from "@/components/treasury/useTreasuries";

const CAP = parseEth(LIMITS.depositCapEth)!;
const STEPS = ["Two keys", "Your contract", "Add ETH", "Agent terms", "Stop or withdraw"];

/** An address typed by a person: right shape, and a right checksum when it has mixed case. */
function address(text: string, name: string): `0x${string}` {
  const t = text.trim();
  if (!isAddress(t) || /^0x0{40}$/.test(t)) throw new Error(`${name} is not a valid address.`);
  if (t !== t.toLowerCase() && !isChecksummed(t)) throw new Error(`${name} has a typing mistake: its checksum is wrong.`);
  return t;
}
function amount(text: string, name: string): bigint {
  const v = parseEth(text);
  if (v === null) throw new Error(`${name} must be a number of ETH above zero, for example 0.01.`);
  return v;
}

export function TreasuryApp() {
  const { address: owner, onChain, switchNetwork, switching } = useWallet();
  const { open } = useWalletModal();
  const { keys, reload } = useKeys();
  const { all, current, state: t, error, refresh, pick } = useTreasuries(owner);
  const [another, setAnother] = useState(false);
  const proven = keys?.filter((k) => k.provenAt) ?? [];
  const at = !owner ? 0 : current && !another ? (!t || !t.armed ? 1 : t.balance === 0n && t.open.length === 0 ? 2 : t.open.length === 0 ? 3 : 4) : proven.length === 0 ? 0 : 1;

  return (
    <>
      <ol className="flow" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span>0{i + 1}</span>{s}</li>)}
      </ol>

      {!factoryLive ? (
        <section className="panel" data-testid="not-deployed">
          <h2>The contracts are not deployed yet</h2>
          <p>Creating a treasury is not possible until they are on {CHAIN.name}. You can already make a post-quantum key and test its backup.</p>
        </section>
      ) : null}

      {!owner ? (
        <section className="panel">
          <h2>Key one: your wallet</h2>
          <p className="eyebrow">01 / Two keys</p>
          <Disclosures />
          <p>The wallet you connect becomes the first of the two owner keys. Your agents need wallets of their own.{factoryLive ? <> No wallet at hand? <a href="#simulation">Try the simulation below</a>.</> : null}</p>
          <div className="acts-row"><button type="button" className="btn btn-primary" onClick={open} data-testid="app-connect">Connect wallet</button></div>
        </section>
      ) : !onChain ? (
        <section className="panel">
          <h2>Your wallet is on another network</h2>
          <p>KASSTRA works only on {CHAIN.name}.</p>
          <div className="acts-row"><button type="button" className="btn btn-primary" disabled={switching} onClick={() => void switchNetwork()}>Switch to {CHAIN.name}</button></div>
        </section>
      ) : null}

      {error ? <p className="says bad" role="alert" style={{ marginBottom: 16 }}>{error}</p> : null}

      {owner && factoryLive && all === null && !error ? <section className="panel"><p>Reading your treasuries from the chain.</p></section> : null}

      {all && all.length > 0 ? (
        <div className="acts-row" style={{ marginBottom: 16 }}>
          <Field label="Treasury">
            <select value={another ? "new" : (current ?? "")} onChange={(e) => (e.target.value === "new" ? setAnother(true) : (setAnother(false), pick(e.target.value)))} data-testid="pick">
              {all.map((a, i) => <option key={a} value={a}>{i + 1}: {shortAddress(a, 8, 6)}</option>)}
              <option value="new">Create another</option>
            </select>
          </Field>
        </div>
      ) : null}

      {current && !another ? (
        t && owner ? <Manage t={t} keys={keys} refresh={refresh} /> : !error ? <section className="panel"><p>Reading the treasury from the chain.</p></section> : null
      ) : !factoryLive || (owner && all) ? (
        <>
          <section className="panel">
            <h2>Key two: the post-quantum key</h2>
            <p className="eyebrow">01 / The second owner key and its backup</p>
            <KeyManager keys={keys} reload={reload} />
          </section>
          {factoryLive ? <Create owner={owner!} keys={proven} done={() => { setAnother(false); pick(null); refresh(); }} /> : null}
        </>
      ) : null}
    </>
  );
}

function Create({ owner, keys, done }: { owner: string; keys: StoredKey[]; done: () => void }) {
  const { sendTransaction, onChain } = useWallet();
  const [read, setRead] = useState(false);
  const [hash, setHash] = useState("");
  const { busy, said, run } = useAction();
  const key = keys.find((k) => k.hash === hash) ?? keys[0];
  return (
    <section className="panel">
      <h2>Create the treasury</h2>
      <p className="eyebrow">02 / One contract, two owner keys, fixed for ever</p>
      <LossBox />
      {keys.length > 1 ? (
        <div className="form"><Field label="Post-quantum key"><select value={key?.hash} onChange={(e) => setHash(e.target.value)}>{keys.map((k) => <option key={k.hash} value={k.hash}>{fingerprint(k.hash)}</option>)}</select></Field></div>
      ) : null}
      <p>Wallet {shortAddress(owner)} {key ? `and key ${fingerprint(key.hash)} ` : ""}will be the owner keys. They can never be replaced.</p>
      <label className="check"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} data-testid="read-risks" /> I read how money can be lost for good, and I have my key file and its password stored.</label>
      <div className="acts-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !key || !read || !onChain}
          data-testid="create"
          onClick={() => void run(async (say) => {
            const data = encodeFunctionData({ abi: FACTORY_ABI, functionName: "createTreasury", args: [key!.file.publicKey] });
            if (await settle(sendTransaction({ to: FACTORY, data }), say, "Your treasury exists.")) done();
          })}
        >
          Create treasury
        </button>
        {!key ? <span className="says">Test a key backup first.</span> : null}
      </div>
      <Says said={said} />
    </section>
  );
}

function Manage({ t, keys, refresh }: { t: TreasuryState; keys: StoredKey[] | null; refresh: () => void }) {
  return (
    <>
      <section className="panel" data-testid="treasury">
        <div className="allow" style={{ padding: 0, border: 0, background: "none" }}>
          <div className="t"><h2>Treasury</h2><span className={`chip ${t.frozen || !t.armed ? "" : "on"}`} data-testid="treasury-state">{!t.armed ? "Closed for deposits" : t.frozen ? "Agents frozen" : "Open"}</span></div>
        </div>
        <p className="mono-cut"><a href={explorerAddress(t.address)} target="_blank" rel="noreferrer" data-testid="treasury-address">{t.address}</a></p>
        <dl className="stats">
          <div><dt>Balance</dt><dd data-testid="balance">{eth(t.balance)} ETH<small>cap {LIMITS.depositCapEth} ETH</small></dd></div>
          <div><dt>Agents could still spend</dt><dd>{eth(t.exposure)} ETH<small>sum of what is left in open allowances</small></dd></div>
          <div><dt>Open allowances</dt><dd>{t.open.length}<small>of {LIMITS.maxOpen}</small></dd></div>
          <div><dt>Post-quantum key</dt><dd style={{ fontSize: 12 }}>{fingerprint(t.keyHash)}<small>ML-DSA-65</small></dd></div>
        </dl>
        <p className="dim">Read at {utc(t.now)}. <Link href={`/activity?t=${t.address}`}>See every action of this treasury</Link></p>
      </section>

      {!t.armed ? (
        <section className="panel">
          <h2>Open the treasury for deposits</h2>
          <p className="eyebrow">02 / Prove your second key on chain</p>
          <p>Your post-quantum key signs once and the contract checks it. Until this works, the contract refuses deposits. So you cannot deposit into a treasury whose second key does not work.</p>
          <TwoKeys t={t} keys={keys} label="Prove the key" testid="arm" done="The key works on chain. Deposits are open." onDone={refresh} build={() => ({ kind: "arm" })} words={() => "You sign: open this treasury for deposits. No money moves."} />
        </section>
      ) : (
        <>
          <div className="grid2">
            <Deposit t={t} refresh={refresh} />
            <Stop t={t} keys={keys} refresh={refresh} />
          </div>
          <Allowances t={t} keys={keys} refresh={refresh} />
          <Withdraw t={t} keys={keys} refresh={refresh} />
          <Recover t={t} keys={keys} refresh={refresh} />
        </>
      )}
      <section className="panel"><h2>How money can be lost for good</h2><LossBox /></section>
    </>
  );
}

function Deposit({ t, refresh }: { t: TreasuryState; refresh: () => void }) {
  const { sendTransaction } = useWallet();
  const [text, setText] = useState("");
  const { busy, said, run } = useAction();
  const room = CAP > t.balance ? CAP - t.balance : 0n;
  return (
    <section className="panel">
      <h2>Deposit</h2>
      <p className="eyebrow">03 / ETH only</p>
      <p>Room for {eth(room)} ETH more. If you lose either owner key, everything in here is stuck for good.</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async (say) => {
            const value = amount(text, "The amount");
            if (value > room) throw new Error(`Only ${eth(room)} ETH more fits under the cap.`);
            const data = encodeFunctionData({ abi: TREASURY_ABI, functionName: "deposit" });
            if (!(await settle(sendTransaction({ to: t.address, data, value }), say, `${eth(value)} ETH deposited.`))) return;
            setText("");
            refresh();
          });
        }}
      >
        <Field label="Amount in ETH"><input inputMode="decimal" placeholder="0.01" value={text} onChange={(e) => setText(e.target.value)} data-testid="deposit-amount" /></Field>
        <div className="acts-row"><button className="btn btn-primary" disabled={busy || room === 0n} data-testid="deposit">Deposit</button></div>
        <Says said={said} />
      </form>
    </section>
  );
}

function Stop({ t, keys, refresh }: { t: TreasuryState; keys: StoredKey[] | null; refresh: () => void }) {
  const { sendTransaction } = useWallet();
  const { busy, said, run } = useAction();
  return (
    <section className="panel">
      <h2>{t.frozen ? "Agents are frozen" : "Stop every agent"}</h2>
      <p className="eyebrow">05 / Your wallet alone</p>
      {t.frozen ? (
        <>
          <p>No agent can spend. You can still withdraw. Lifting the freeze needs both keys.</p>
          <TwoKeys t={t} keys={keys} label="Lift the freeze" testid="unfreeze" done="Agents can spend again." onDone={refresh} build={() => ({ kind: "unfreeze" })} words={() => `You sign: let agents spend again. ${t.open.length} allowance${t.open.length === 1 ? "" : "s"} would work again until the end date.`} />
        </>
      ) : (
        <>
          <p>One transaction from your wallet. It also cancels every key signature you made before.</p>
          <div className="acts-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              data-testid="freeze"
              onClick={() => void run(async (say) => {
                if (await settle(sendTransaction({ to: t.address, data: encodeFunctionData({ abi: TREASURY_ABI, functionName: "freeze" }) }), say, "Frozen. No agent can spend.")) refresh();
              })}
            >
              Freeze all agents
            </button>
          </div>
        </>
      )}
      <Says said={said} />
    </section>
  );
}

const PERIODS = [3_600, 86_400, 604_800, 2_592_000];

function Allowances({ t, keys, refresh }: { t: TreasuryState; keys: StoredKey[] | null; refresh: () => void }) {
  const { sendTransaction } = useWallet();
  const { busy, said, run } = useAction();
  const [f, setF] = useState({ agent: "", recipient: "", tx: "", per: "", total: "", period: "86400", days: "30" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const build = (): KeyAction => {
    const agent = address(f.agent, "The agent wallet");
    const recipient = address(f.recipient, "The recipient");
    if (agent.toLowerCase() === t.owner.toLowerCase()) throw new Error("The agent needs a wallet of its own, not yours.");
    if ([agent, recipient].some((a) => a.toLowerCase() === t.address.toLowerCase())) throw new Error("The treasury cannot be its own agent or recipient.");
    const maxPerTx = amount(f.tx, "The limit per payment");
    const maxPerPeriod = amount(f.per, "The limit per period");
    const maxTotal = amount(f.total, "The total");
    if (maxPerTx > maxPerPeriod) throw new Error("The limit per payment cannot be larger than the limit per period.");
    if (maxPerPeriod > maxTotal) throw new Error("The limit per period cannot be larger than the total.");
    const days = Number(f.days);
    if (!Number.isInteger(days) || days < 1 || days > 89) throw new Error("The end must be 1 to 89 days from now.");
    return { kind: "allow", terms: { agent, recipient, maxPerTx, maxPerPeriod, maxTotal, period: Number(f.period), validUntil: BigInt(t.now + days * 86_400) } };
  };

  return (
    <section className="panel">
      <h2>Allowances</h2>
      <p className="eyebrow">04 / What each agent may spend</p>
      {t.open.length === 0 ? <p>No agent can spend yet.</p> : (
        <div>
          {t.open.map((v) => (
            <AllowanceCard key={v.id} v={v} now={t.now}>
              <div className="acts-row" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-line"
                  disabled={busy}
                  data-testid={`revoke-${v.id}`}
                  onClick={() => void run(async (say) => {
                    if (await settle(sendTransaction({ to: t.address, data: encodeFunctionData({ abi: TREASURY_ABI, functionName: "revoke", args: [BigInt(v.id)] }) }), say, `Allowance ${v.id} is revoked for good.`)) refresh();
                  })}
                >
                  Revoke
                </button>
              </div>
            </AllowanceCard>
          ))}
        </div>
      )}
      <Says said={said} />
      <h3 style={{ paddingTop: 16 }}>Add an allowance</h3>
      <div className="form two">
        <Field label="Agent wallet" hint="A wallet only this agent uses. It needs a little ETH for gas."><input spellCheck={false} placeholder="0x" value={f.agent} onChange={set("agent")} data-testid="al-agent" /></Field>
        <Field label="Who gets paid" hint="The only address this allowance can pay."><input spellCheck={false} placeholder="0x" value={f.recipient} onChange={set("recipient")} data-testid="al-recipient" /></Field>
        <Field label="Most per payment, ETH"><input inputMode="decimal" placeholder="0.001" value={f.tx} onChange={set("tx")} data-testid="al-tx" /></Field>
        <Field label="Most per period, ETH"><input inputMode="decimal" placeholder="0.005" value={f.per} onChange={set("per")} data-testid="al-per" /></Field>
        <Field label="Period" hint="Periods follow each other from the start. Across the change of two periods an agent can spend up to twice the period limit in a short time."><select value={f.period} onChange={set("period")} data-testid="al-period">{PERIODS.map((p) => <option key={p} value={p}>{span(p)}</option>)}</select></Field>
        <Field label="Most in total, ETH" hint="The real most you can lose to this agent."><input inputMode="decimal" placeholder="0.02" value={f.total} onChange={set("total")} data-testid="al-total" /></Field>
        <Field label="Ends after, days" hint="1 to 89."><input inputMode="numeric" value={f.days} onChange={set("days")} data-testid="al-days" /></Field>
        <TwoKeys
          t={t}
          keys={keys}
          label="Review the allowance"
          testid="allow"
          done="The agent can spend inside these limits."
          onDone={() => { setF({ ...f, agent: "", recipient: "", tx: "", per: "", total: "" }); refresh(); }}
          disabled={t.open.length >= LIMITS.maxOpen}
          build={build}
          words={(a) => a.kind === "allow" ? `You sign: agent ${a.terms.agent} may pay only ${a.terms.recipient}. At most ${eth(a.terms.maxPerTx)} ETH per payment, ${eth(a.terms.maxPerPeriod)} ETH per ${span(a.terms.period)}, ${eth(a.terms.maxTotal)} ETH in total, until ${utc(a.terms.validUntil)}. These terms cannot be edited later.` : ""}
        />
      </div>
      {t.open.length >= LIMITS.maxOpen ? <p className="dim">Eight allowances are open. Revoke one to add another.</p> : null}
    </section>
  );
}

function Withdraw({ t, keys, refresh }: { t: TreasuryState; keys: StoredKey[] | null; refresh: () => void }) {
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  return (
    <section className="panel">
      <h2>Withdraw</h2>
      <p className="eyebrow">05 / Both keys</p>
      <p>Needs both keys. It is paid at once: there is no waiting period and no way to call it back. It works while agents are frozen. Your wallet needs about 0.0006 ETH for gas. <Link href="/key#withdraw-tool">Withdraw without this website</Link></p>
      <div className="form two">
        <Field label="Send to"><input spellCheck={false} placeholder="0x" value={to} onChange={(e) => setTo(e.target.value)} data-testid="wd-to" /></Field>
        <Field label="Amount in ETH"><input inputMode="decimal" placeholder="0.01" value={text} onChange={(e) => setText(e.target.value)} data-testid="wd-amount" /></Field>
        <div className="acts-row all">
          <button type="button" className="btn btn-line" onClick={() => setTo(t.owner)}>To my wallet</button>
          <button type="button" className="btn btn-line" disabled={t.balance === 0n} onClick={() => setText(eth(t.balance))}>Everything</button>
        </div>
        <TwoKeys
          t={t}
          keys={keys}
          label="Review the withdrawal"
          testid="withdraw"
          done="Paid out."
          onDone={() => { setText(""); refresh(); }}
          build={() => {
            const a = address(to, "The receiving address");
            if (a.toLowerCase() === t.address.toLowerCase()) throw new Error("This is the treasury itself.");
            const v = amount(text, "The amount");
            if (v > t.balance) throw new Error(`The treasury holds ${eth(t.balance)} ETH.`);
            return { kind: "withdraw", to: a, amount: v };
          }}
          words={(a) => a.kind === "withdraw" ? `You sign: pay ${eth(a.amount)} ETH from this treasury to ${a.to}.` : ""}
        />
      </div>
    </section>
  );
}

/** Sends out an ERC-20 token that someone sent here. */
function Recover({ t, keys, refresh }: { t: TreasuryState; keys: StoredKey[] | null; refresh: () => void }) {
  const [f, setF] = useState({ token: "", to: "", amount: "", decimals: "18" });
  // The amount as it was when the review opened. The fields stay editable, the review must not follow them.
  const [typed, setTyped] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <section className="panel">
      <details>
        <summary style={{ cursor: "pointer", fontSize: 15 }}>A token landed here by mistake</summary>
        <div className="form two" style={{ marginTop: 20 }}>
          <p className="all dim">The treasury works only with ETH. This sends an ERC-20 token out again, with both keys. Look up the token address, balance and decimals on the <a href={explorerAddress(t.address)} target="_blank" rel="noreferrer">explorer</a>.</p>
          <Field label="Token contract"><input spellCheck={false} placeholder="0x" value={f.token} onChange={set("token")} data-testid="rc-token" /></Field>
          <Field label="Send to"><input spellCheck={false} placeholder="0x" value={f.to} onChange={set("to")} data-testid="rc-to" /></Field>
          <Field label="Amount"><input inputMode="decimal" value={f.amount} onChange={set("amount")} data-testid="rc-amount" /></Field>
          <Field label="Decimals of the token"><input inputMode="numeric" value={f.decimals} onChange={set("decimals")} /></Field>
          <TwoKeys
            t={t}
            keys={keys}
            label="Review"
            testid="recover"
            done="Token sent out."
            onDone={refresh}
            build={() => {
              const token = address(f.token, "The token contract");
              const to = address(f.to, "The receiving address");
              if (!/^\d{1,2}$/.test(f.decimals) || !/^\d{1,40}(\.\d{1,30})?$/.test(f.amount.trim())) throw new Error("Enter the amount and the decimals as numbers.");
              const v = parseUnits(f.amount.trim(), Number(f.decimals));
              if (v <= 0n) throw new Error("Enter an amount above zero.");
              setTyped(f.amount.trim());
              return { kind: "recover", token, to, amount: v };
            }}
            words={(a) => a.kind === "recover" ? `You sign: send ${typed} of token ${a.token} (${a.amount} smallest units) to ${a.to}.` : ""}
          />
        </div>
      </details>
    </section>
  );
}
