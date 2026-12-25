"use client";

import { useState } from "react";
import { encodeFunctionData, formatEther, type Abi } from "viem";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useWallet } from "@/components/wallet/WalletProvider";
import { CHAIN, explorerTx } from "@/config/brand";
import { LAUNCHED, RECEIVER, isLaunched } from "@/config/launch";
import { explain, rpcCall, waitForReceipt } from "@/lib/client";
import launch from "@/lib/contracts/launch.json";

export function SweepPanel() {
  const { address, onChain, switchNetwork, sendTransaction } = useWallet();
  const { open } = useWalletModal();
  const [waiting, setWaiting] = useState<bigint | null>(null);
  const [note, setNote] = useState("");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);

  async function read() {
    const wei = BigInt(await rpcCall<string>("eth_getBalance", [LAUNCHED.toll, "latest"]));
    setWaiting(wei);
    return wei;
  }
  async function guard(work: () => Promise<unknown>) {
    setBusy(true);
    setNote("");
    try {
      await work();
    } catch (e) {
      setNote(explain(e));
    } finally {
      setBusy(false);
    }
  }
  async function sweep() {
    if ((await read()) === 0n) return setNote("Nothing is waiting.");
    const hash = await sendTransaction({ to: LAUNCHED.toll, data: encodeFunctionData({ abi: launch.tollAbi as Abi, functionName: "sweep" }) });
    setTx(hash);
    setNote((await waitForReceipt(hash)).ok ? "Collected. The ETH is at the fee address." : "The transaction was reverted. Nothing moved.");
    await read();
  }

  if (!isLaunched()) return <section className="panel"><p>The token has not launched, so there is nothing to collect.</p></section>;
  return (
    <section className="panel">
      <div className="doc-rows">
        <div><span>Goes to</span><span className="r mono-cut">{RECEIVER}</span></div>
        <div><span>Waiting now</span><span className="r" data-testid="waiting">{waiting === null ? "Not read yet" : `${formatEther(waiting)} ETH`}</span></div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => guard(read)} data-testid="read">Read the amount</button>
        {!address ? <button type="button" className="btn btn-primary" onClick={open}>Connect wallet</button> : !onChain ? <button type="button" className="btn btn-primary" onClick={switchNetwork}>Switch to {CHAIN.name}</button> : <button type="button" className="btn btn-primary" disabled={busy} onClick={() => guard(sweep)} data-testid="sweep">{busy ? "Working" : "Collect"}</button>}
      </div>
      {note ? <p data-testid="note">{note}</p> : null}
      {tx ? <p><a className="mono-cut" href={explorerTx(tx)} target="_blank" rel="noreferrer">{tx}</a></p> : null}
    </section>
  );
}
