"use client";

import { useState } from "react";
import { askVerifier } from "@/lib/client";
import { makeSignatureTest, type SignatureTest as Test } from "@/lib/sigtest";
import { Says, useAction } from "@/components/treasury/parts";

type Result = { test: Test; block: number; good: boolean; changed: boolean };
const byte = (hex: string, at: number) => hex.slice(2 + at * 2, 4 + at * 2);

/** Asks the verifier on the chain about a fresh test signature, and about the same signature with one bit changed. */
export function SignatureTest() {
  const [r, setR] = useState<Result | null>(null);
  const { busy, said, run } = useAction();
  const go = () => run(async (say) => {
    setR(null);
    say({ tone: "wait", text: "Making a test key and a signature in this browser, then asking the verifier on the chain." });
    const test = await makeSignatureTest();
    setR({ test, ...(await askVerifier(test)) });
    say(null);
  });
  const was = r ? byte(r.test.signature, r.test.at) : "";
  const now = r ? (parseInt(was, 16) ^ 1).toString(16).padStart(2, "0") : "";
  return (
    <div className="panel" data-testid="sigtest">
      <p>Your browser makes a throwaway test key, signs random bytes with it, and asks the verifier twice: once with the signature as it was made, once with a single bit changed. You need no wallet, nothing is sent as a transaction, and the test key is forgotten. It is not the key of any treasury.</p>
      <div className="acts-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void go()} data-testid="sigtest-go">{r ? "Test another signature" : "Test a signature on the chain"}</button></div>
      <Says said={said} />
      {r ? (
        <div className="doc-rows" aria-live="polite">
          <div><span>Test signature, as made</span><span className="r" data-testid="sigtest-good">{r.good ? "Accepted" : "Refused. That is not what we expected"}</span></div>
          <div><span>The same signature, one bit changed</span><span className="r" data-testid="sigtest-changed">{r.changed ? "Accepted. That is not what we expected" : "Refused"}</span></div>
          <div><span>The changed bit</span><span className="r">Byte {r.test.at + 1} of 3,309, from {was} to {now}</span></div>
          <div><span>Test public key, start</span><span className="r mono-cut">{r.test.publicKey.slice(0, 34)}…</span></div>
          <div><span>Answered at block</span><span className="r">{r.block}</span></div>
        </div>
      ) : null}
      <p className="dim">This shows that the verifier on the chain tells a real ML-DSA-65 signature from a changed one. It does not test the KASSTRA contracts.</p>
    </div>
  );
}
