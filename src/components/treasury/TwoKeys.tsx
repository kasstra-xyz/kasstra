"use client";

import { useState } from "react";
import { useWallet } from "@/components/wallet/WalletProvider";
import { readTreasury, type TreasuryState } from "@/lib/client";
import { fingerprint, signWithFile } from "@/lib/pq/keyfile";
import type { StoredKey } from "@/lib/pq/keystore";
import { callOf, digestOf, type KeyAction } from "@/lib/treasury";
import { Field, Says, settle, useAction } from "@/components/treasury/parts";

/** Seconds a post-quantum signature stays valid. Counted on the chain's clock. */
const VALID_FOR = 15 * 60;

/**
 * The last step of every action that needs both owner keys: shows in words what will be signed, signs it with the key file in
 * this browser, checks the result against the chain by estimating the transaction, and only then opens the wallet.
 */
export function TwoKeys({ t, keys, build, words, label, done, onDone, disabled, testid }: {
  t: TreasuryState;
  keys: StoredKey[] | null;
  /** Reads the form. Throws a sentence when something is missing. */
  build: () => KeyAction;
  words: (a: KeyAction) => string;
  label: string;
  done: string;
  onDone: () => void;
  disabled?: boolean;
  testid: string;
}) {
  const { sendTransaction } = useWallet();
  const [pass, setPass] = useState("");
  const [review, setReview] = useState<KeyAction | null>(null);
  const { busy, said, say, run } = useAction();
  const key = keys?.find((k) => k.hash === t.keyHash);

  if (keys !== null && !key) {
    return <p className="says bad">The post-quantum key of this treasury ({fingerprint(t.keyHash)}) is not in this browser. Restore its file on the <a href="/key">key page</a> first.</p>;
  }
  if (!review) {
    return (
      <div className="form all">
        <div className="acts-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={disabled || !key}
            data-testid={testid}
            onClick={() => void run(async () => setReview(build()))}
          >
            {label}
          </button>
        </div>
        <Says said={said} />
      </div>
    );
  }
  return (
    <form
      className="form all allow"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          say({ tone: "wait", text: "Signing with your post-quantum key in this browser." });
          const now = await readTreasury(t.address);
          const deadline = BigInt(now.now + VALID_FOR);
          const signature = await signWithFile(key!.file, pass, digestOf(t.address, review, now.nonce, deadline));
          const ok = await settle(sendTransaction({ to: t.address, data: callOf(review, deadline, signature) }), say, done);
          if (!ok) return;
          setPass("");
          setReview(null);
          onDone();
        });
      }}
    >
      <p data-testid="review">{words(review)}</p>
      <Field label="Password of your key file" hint="First your post-quantum key signs here, then your wallet opens. The signature is valid for 15 minutes.">
        <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} data-testid="sign-pass" />
      </Field>
      <div className="acts-row">
        <button className="btn btn-primary" disabled={busy || !pass} data-testid="sign-go">Sign with both keys</button>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => { setReview(null); say(null); setPass(""); }}>Go back</button>
      </div>
      <Says said={said} />
    </form>
  );
}
