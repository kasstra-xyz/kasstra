import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, CHAIN, explorerAddress } from "@/config/brand";
import { FACTORY, LIMITS as FIXED, factoryLive } from "@/config/contracts";
import { PAGES } from "@/config/nav";
import { POWERS } from "@/lib/copy";
import { AppShell, DocHead } from "@/components/site/AppShell";

export const metadata: Metadata = { title: PAGES.documentation, description: "How a KASSTRA treasury works, its limits, and how an agent pays from code.", alternates: { canonical: "/documentation" } };

/** The chapters. Each row opens a part of this page, or the page that holds it. */
const CHAPTERS = [
  ["#authorization", "From first key to payout", "Eight steps for the owner"],
  ["#architecture", "Who can do what", "Owner, agent, team, anyone"],
  ["#backup", "What to keep safe", "File, password, tool, address"],
  ["#agents", PAGES.code, "Four calls and an example"],
  ["/security", PAGES.security, "Its own page"],
  ["/evidence", PAGES.evidence, "Its own page"],
  ["#readiness", "Done and missing", "What is live today"],
];
const BACKUP = [
  ["The key file", "Your post-quantum key, encrypted with your password. Keep two copies in different places. The browser that made it keeps one too."],
  ["The password", "Without it the file is useless. Store it away from the file. We cannot reset it."],
  ["The withdrawal tool", "Makes the second signature on your own computer when this website is gone. Keep it next to the key file. It needs Node.js 22."],
  ["The treasury address", "The tool asks for it. Write it down."],
  ["If one is lost", "Without the wallet, the key file or the password nobody can withdraw. There is no recovery path."],
];
const OWNER = [
  ["Make a key", "On the key page, choose a password. Your browser makes an ML-DSA-65 key and encrypts it. Save the file, then load it back to prove that it restores."],
  ["Create the treasury", "One transaction from your wallet deploys your own contract. Your wallet and your key are written into it for ever."],
  ["Open it for deposits", "Your key signs once and the contract checks the signature. Before that, deposits are refused."],
  ["Deposit", "Up to 0.1 ETH in the treasury at a time. Anyone may deposit."],
  ["Set an allowance", "Name the agent's wallet, the recipient, the three limits, the period and the end date. Both keys sign. The terms cannot be edited."],
  ["Freeze or revoke", "One transaction from your wallet. Freeze stops all agents and cancels every signature you have not sent. Revoke ends one allowance for good."],
  ["Lift a freeze or withdraw", "Both keys sign. A withdrawal is paid at once. There is no waiting period. Your wallet needs about 0.0006 ETH for gas before the site starts it. Keep about 0.001 ETH there."],
  ["Withdraw without this website", "Save the withdrawal tool from the key page next to your key file. It makes the post-quantum signature on your computer and prints or sends the withdrawal."],
];
const LIMITS = [
  ["Deposit cap", "0.1 ETH per treasury"],
  ["Allowances not revoked", "at most 8 at a time. An expired one counts until you revoke it"],
  ["Period", "1 hour to 30 days. The page offers 1 hour, 1 day, 7 days and 30 days"],
  ["End date", "at most 90 days ahead. The page offers up to 89"],
  ["Key signature", "valid for 15 minutes when made on this site, 60 when made with the withdrawal tool"],
  ["Waiting periods", "none"],
];
const CALLS = [
  ["checkSpend(id, caller, amount)", "Free to read. 0 means the payment would pass now. Any other number is the reason it would not."],
  ["spend(id, amount, note)", "Pays the recipient of the allowance. Only its agent can call. note is 32 public bytes."],
  ["allowanceOf(id)", "Free to read. The terms, what was spent, and what is left in this period."],
  ["frozen()", "Free to read. True while the owner has stopped all agents."],
];
const CODE = `import { createWalletClient, createPublicClient, http, parseAbi, parseEther, stringToHex } from "viem";

const abi = parseAbi([
  "function checkSpend(uint256 id, address caller, uint256 amount) view returns (uint8)",
  "function spend(uint256 id, uint256 amount, bytes32 note)",
]);
const amount = parseEther("0.001");

// account: the agent's own account, from your own secret storage
const read = createPublicClient({ chain, transport: http() });
const wallet = createWalletClient({ account, chain, transport: http() });

const refusal = await read.readContract({
  address: treasury, abi, functionName: "checkSpend", args: [id, account.address, amount],
});
if (refusal !== 0) throw new Error("The treasury would refuse this: reason " + refusal);

await wallet.writeContract({
  address: treasury, abi, functionName: "spend",
  args: [id, amount, stringToHex("invoice 1042", { size: 32 })],
});`;

const READY = [
  ["Contracts written and tested by us", "Done"],
  ["Full run on a local copy of the chain", "Done"],
  ["Factory on the chain", factoryLive ? "Done" : "Not yet"],
  ["Independent review", "Not yet"],
  ["Deposit cap", `${FIXED.depositCapEth} ETH, fixed`],
];

export default function Page() {
  return (
    <AppShell>
      <DocHead chip={BRAND.slogan} title={PAGES.documentation} text="Every step for the owner, the exact numbers, and the code an agent needs. KASSTRA is experimental, so please read before you deposit." />
      <nav className="doc-rows" aria-label="Chapters">{CHAPTERS.map(([href, t, p]) => <Link key={href} href={href}><span>{t}</span><span className="r">{p}</span></Link>)}</nav>
      <p className="doc-note">KASSTRA has no API of its own and no package to install. Your agent talks to the contract, with nobody in between.</p>
      <section className="block" id="authorization">
        <p className="eyebrow">From first key to payout</p>
        <h2>Eight steps for the owner.</h2>
        <div className="doc-rows">{OWNER.map(([t, p]) => <div key={t}><span>{t}</span><span className="wide" style={{ color: "var(--ink-2)" }}>{p}</span></div>)}</div>
      </section>
      <section className="block" id="architecture">
        <p className="eyebrow">Who can do what</p>
        <h2>One factory, one contract per treasury.</h2>
        <p>{factoryLive ? <>The factory is at <a className="mono-cut" href={explorerAddress(FACTORY)} target="_blank" rel="noreferrer">{FACTORY}</a>.</> : "The factory is not deployed yet. Its address will be shown here and under Evidence."} It has no owner and takes no fee. <Link href="/evidence">See the evidence</Link>.</p>
        <div className="doc-rows">
          {POWERS.map((p) => <div key={p.who}><b style={{ fontWeight: 500, maxWidth: 260 }}>{p.who}</b><span className="wide"><b style={{ fontWeight: 500 }}>Can:</b> {p.can}<br /><span style={{ color: "var(--ink-3)" }}>Cannot: {p.cannot}</span></span></div>)}
        </div>
      </section>
      <section className="block">
        <p className="eyebrow">The numbers</p>
        <h2>Written into the contract, for everyone.</h2>
        <div className="doc-rows">{LIMITS.map(([t, p]) => <div key={t}><span>{t}</span><span className="r">{p}</span></div>)}</div>
      </section>
      <section className="block" id="backup">
        <p className="eyebrow">What to keep safe</p>
        <h2>Four things to keep.</h2>
        <div className="doc-rows">{BACKUP.map(([t, p]) => <div key={t}><span>{t}</span><span className="wide" style={{ color: "var(--ink-2)" }}>{p}</span></div>)}</div>
      </section>
      <section className="block" id="agents">
        <p className="eyebrow">{PAGES.code}</p>
        <h2>One call to pay.</h2>
        <p>The agent signs with its own wallet on {CHAIN.name}, chain id {CHAIN.id}. It needs the treasury address, the allowance number and a little ETH for gas. No account and no API key.</p>
        <div className="doc-rows">{CALLS.map(([t, p]) => <div key={t}><span className="mono-cut">{t}</span><span className="wide" style={{ color: "var(--ink-2)" }}>{p}</span></div>)}</div>
        <pre className="code" tabIndex={0} aria-label="Example in TypeScript" style={{ marginTop: 24 }}>{CODE}</pre>
      </section>
      <section className="block" id="readiness">
        <p className="eyebrow">Done and missing</p>
        <h2>{factoryLive ? "On the chain, and still experimental." : "Not deployed yet."}</h2>
        <div className="doc-rows">{READY.map(([t, p]) => <div key={t}><span>{t}</span><span className="r">{p}</span></div>)}</div>
      </section>
    </AppShell>
  );
}
