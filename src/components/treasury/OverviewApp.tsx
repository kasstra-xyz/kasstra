"use client";

import Link from "next/link";
import { CHAIN, shortAddress } from "@/config/brand";
import { PAGES } from "@/config/nav";
import { LIMITS, factoryLive } from "@/config/contracts";
import { eth } from "@/lib/format";
import { ArrowUpRight } from "@/components/site/Icons";
import { useTreasuries } from "@/components/treasury/useTreasuries";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useWallet } from "@/components/wallet/WalletProvider";

/** What the chain says about the treasury of the connected wallet. A value that was not read is a dash, never a zero. */
export function OverviewApp() {
  const { address, chainId, onChain } = useWallet();
  const { open } = useWalletModal();
  const { all, current, state: t, error } = useTreasuries(address);
  const why = !factoryLive
    ? "Our contracts are not deployed yet."
    : !address ? "Connect the owner wallet to read it." : all?.length === 0 ? "This wallet has no treasury yet." : t ? `Read for ${shortAddress(t.address)}.` : "Reading it from the chain.";
  return (
    <>
      {error ? <p className="says bad" role="alert" style={{ marginBottom: 16 }}>{error}</p> : null}
      <dl className="stats three-up" data-testid="overview">
        <div><dt>ETH inside</dt><dd>{t ? `${eth(t.balance)} ETH` : "—"}<small>{t ? `Deposits stop at ${LIMITS.depositCapEth} ETH.` : why}</small></dd></div>
        <div><dt>Deposits and agents</dt><dd>{t ? (!t.armed ? "Closed for deposits" : t.frozen ? "Agents frozen" : "Open") : "Not read"}<small>{t && t.frozen ? "Withdrawing still works." : why}</small></dd></div>
        <div><dt>Allowances in use</dt><dd>{t ? `${t.open.length} of ${LIMITS.maxOpen}` : "—"}<small>{t ? `Agents could still spend ${eth(t.exposure)} ETH.` : "Your treasury shows the limits of each one."}</small></dd></div>
      </dl>
      <section className="block">
        <p className="eyebrow">Your connection</p>
        <h2>{address ? "Your wallet is connected." : "No wallet connected yet."}</h2>
        <div className="doc-rows">
          <div><span>Address</span><span className="r mono-cut">{address ?? "None"}</span></div>
          <div><span>KASSTRA runs on</span><span className="r">{CHAIN.name}, id {CHAIN.id}</span></div>
          <div><span>Your wallet is on</span><span className="r">{!address ? "Unknown" : onChain ? `${CHAIN.name}, id ${CHAIN.id}` : `Another network${chainId ? `, id ${chainId}` : ""}`}</span></div>
        </div>
        <p style={{ marginTop: 24 }}>You need three things: a wallet of your own, a post-quantum key with its password, and a separate wallet for each agent. <Link href="/documentation">The {PAGES.documentation.toLowerCase()}</Link> goes through them in order.</p>
        {!address ? <button type="button" className="btn btn-line" onClick={open} data-testid="overview-connect">Connect wallet</button> : null}
      </section>
      <section className="block">
        <p className="eyebrow">What happened</p>
        <h2>{current ? "Your history is on the chain." : "Nothing to show yet."}</h2>
        <p>{current ? "The history lists every deposit, payment, freeze and withdrawal of this treasury." : "The history opens any treasury by its address. Every line in it comes from the chain."}</p>
        <Link href={current ? `/activity?t=${current}` : "/activity"} className="text-link">{PAGES.activity} <ArrowUpRight size={11} /></Link>
      </section>
    </>
  );
}
