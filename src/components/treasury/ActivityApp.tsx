"use client";

import { useCallback, useEffect, useState } from "react";
import { hexToString, type Hex } from "viem";
import { explorerTx, isAddress, shortAddress } from "@/config/brand";
import { factoryLive } from "@/config/contracts";
import { blockTime, historyPage, isTreasury, readTreasury, treasuriesOf, type TreasuryState } from "@/lib/client";
import { eth, span, utc } from "@/lib/format";
import { SMALL_DEPOSIT, startOf, type Allowance, type Cursor, type Entry, type Row } from "@/lib/treasury";
import { useWallet } from "@/components/wallet/WalletProvider";
import { Field, Says, useAction } from "@/components/treasury/parts";
import { useTreasuryParam } from "@/components/treasury/useTreasuryParam";

const PAGE = 20;
const who = (a: unknown) => shortAddress(String(a), 8, 6);

/** Note text as typed by the agent. It is untrusted: anything unreadable is shown as hex. */
function noteText(n: unknown): string {
  const h = String(n) as Hex;
  if (/^0x0*$/.test(h)) return "";
  try {
    const s = hexToString(h, { size: 32 });
    return /^[\x20-\x7e]+$/.test(s) ? `, note "${s}"` : `, note ${h}`;
  } catch {
    return `, note ${h}`;
  }
}

function words(e: Entry): string {
  const a = e.args;
  switch (e.kind) {
    case "Armed": return "Post-quantum key proven. Deposits opened.";
    case "Deposited": return `${eth(a.amount as bigint)} ETH deposited by ${who(a.from)}`;
    case "Withdrawn": return `${eth(a.amount as bigint)} ETH withdrawn to ${who(a.to)}, both keys`;
    case "Spent": return `Agent ${who(a.agent)} paid ${eth(a.amount as bigint)} ETH to ${who(a.recipient)}, allowance ${a.id}${noteText(a.note)}`;
    case "AllowanceSet": {
      const t = a.allowance as Allowance;
      return `Allowance ${a.id} set: agent ${who(t.agent)} may pay ${who(t.recipient)}, at most ${eth(t.maxPerTx)} ETH per payment, ${eth(t.maxPerPeriod)} per ${span(Number(t.period))}, ${eth(t.maxTotal)} in total`;
    }
    case "AllowanceRevoked": return `Allowance ${a.id} revoked`;
    case "Frozen": return "All agents frozen";
    case "Unfrozen": return "Freeze lifted, both keys";
    case "TokenRecovered": return `Token ${who(a.token)} sent to ${who(a.to)}, both keys`;
    default: return e.kind;
  }
}

const rowWords = (r: Row) => (r.count === 1 ? words(r.newest) : `${r.count} small deposits by others, ${eth(r.total)} ETH together`);

type Page = { t: TreasuryState; rows: Row[]; next: Cursor | null; times: Record<number, number> };

/** The complete history of one treasury, read backwards from its newest entry. */
export function ActivityApp() {
  const { address } = useWallet();
  const given = useTreasuryParam();
  const [typed, setTyped] = useState<string | null>(null);
  const [own, setOwn] = useState<string>("");
  const [page, setPage] = useState<Page | null>(null);
  const { busy, said, run } = useAction();
  const text = typed ?? (given || own);

  useEffect(() => {
    if (!address || !factoryLive) return;
    let on = true;
    treasuriesOf(address).then((l) => on && setOwn(l[l.length - 1] ?? ""), () => {});
    return () => {
      on = false;
    };
  }, [address]);

  const add = useCallback(async (t: TreasuryState, rows: Row[], at: Cursor | null, times: Record<number, number>) => {
    const more = await historyPage(t.address, at, t.owner, rows, PAGE);
    const blocks = [...new Set(more.rows.map((r) => r.newest.block))].filter((b) => !(b in times));
    const stamps = await Promise.all(blocks.map((b) => blockTime(b).catch(() => 0)));
    const next = { ...times };
    blocks.forEach((b, i) => (next[b] = stamps[i]));
    setPage({ t, ...more, times: next });
  }, []);
  const read = page ? page.rows.reduce((n, r) => n + r.count, 0) : 0;

  if (!factoryLive) return <section className="panel" data-testid="not-deployed"><h2>Nothing to show yet</h2><p>The contracts are not deployed, so no treasury has a history.</p></section>;
  return (
    <>
      <section className="panel">
        <h2>Choose a treasury</h2>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const at = text.trim();
              if (!isAddress(at)) throw new Error("Enter the address of a treasury.");
              if (!(await isTreasury(at))) throw new Error("This address is not a KASSTRA treasury.");
              const t = await readTreasury(at);
              await add(t, [], startOf(t.historyLength, t.lastBlock), {});
            });
          }}
        >
          <Field label="Address of the treasury" hint="Anyone can read any treasury. The chain is public."><input spellCheck={false} placeholder="0x" value={text} onChange={(e) => setTyped(e.target.value)} data-testid="ac-treasury" /></Field>
          <div className="acts-row"><button className="btn btn-primary" disabled={busy} data-testid="ac-load">Read the history</button></div>
          <Says said={said} />
        </form>
      </section>
      {page ? (
        <section className="panel">
          <h2>{page.t.historyLength === 0 ? "No action yet" : `${read} of ${page.t.historyLength} actions`}</h2>
          <p className="dim">The contract numbers its actions. The page stops with an error if a number is missing. Deposits below {eth(SMALL_DEPOSIT)} ETH that are not from the owner share one row when they follow each other.</p>
          <ul className="log" data-testid="log">
            {page.rows.map((r) => (
              <li key={r.newest.index}>
                <span className="when">{page.times[r.newest.block] ? utc(page.times[r.newest.block]) : `Block ${r.newest.block}`}</span>
                <span className="mono-cut">{rowWords(r)}</span>
                <a href={explorerTx(r.newest.tx)} target="_blank" rel="noreferrer">{r.count === 1 ? `No. ${r.newest.index + 1}, transaction` : `No. ${r.oldest + 1} to ${r.newest.index + 1}, newest transaction`}</a>
              </li>
            ))}
          </ul>
          {page.next ? <div className="acts-row"><button type="button" className="btn btn-line" disabled={busy} onClick={() => void run(() => add(page.t, page.rows, page.next, page.times))} data-testid="ac-more">Load older</button></div> : null}
        </section>
      ) : null}
    </>
  );
}
