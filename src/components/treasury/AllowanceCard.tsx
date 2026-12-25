import { explorerAddress } from "@/config/brand";
import { eth, left, span, utc } from "@/lib/format";
import type { AllowanceView } from "@/lib/treasury";

const Who = ({ a }: { a: string }) => <a href={explorerAddress(a)} target="_blank" rel="noreferrer">{a}</a>;

/** One allowance: its fixed terms and what is left of them. */
export function AllowanceCard({ v, now, children }: { v: AllowanceView; now: number; children?: React.ReactNode }) {
  const { terms, usage } = v;
  const over = Number(terms.validUntil) - now;
  const state = usage.revoked ? "Revoked" : over < 0 ? "Expired" : usage.spentTotal >= terms.maxTotal ? "Used up" : "Open";
  const pct = Number((usage.spentTotal * 1000n) / terms.maxTotal) / 10;
  return (
    <div className="allow" data-testid={`allowance-${v.id}`}>
      <div className="t"><h3>Allowance {v.id}</h3><span className={`chip ${state === "Open" ? "on" : ""}`}>{state}</span></div>
      <dl>
        <div className="who"><dt>Agent</dt><dd><Who a={terms.agent} /></dd></div>
        <div className="who"><dt>Pays only</dt><dd><Who a={terms.recipient} /></dd></div>
        <div><dt>Per payment</dt><dd>{eth(terms.maxPerTx)} ETH</dd></div>
        <div><dt>Per {span(terms.period)}</dt><dd>{eth(terms.maxPerPeriod)} ETH{state === "Open" ? `, ${eth(v.leftInPeriod)} left now` : ""}</dd></div>
        <div><dt>In total</dt><dd>{eth(usage.spentTotal)} of {eth(terms.maxTotal)} ETH spent</dd></div>
        <div><dt>Ends</dt><dd>{utc(terms.validUntil)}{state === "Open" ? ` (${left(over)})` : ""}</dd></div>
      </dl>
      <div className="meter" role="img" aria-label={`${pct}% of the total spent`}><i style={{ width: `${pct}%` }} /></div>
      {children}
    </div>
  );
}
