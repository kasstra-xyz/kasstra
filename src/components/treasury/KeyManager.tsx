"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MIN_PASSWORD, createKeyFile, fingerprint, keyHashOf, parseKeyFile, proveKeyFile, type KeyFile } from "@/lib/pq/keyfile";
import { downloadKeyFile, listKeys, putKey, removeKey, type StoredKey } from "@/lib/pq/keystore";
import { Field, Says, useAction } from "@/components/treasury/parts";

/** Keys saved in this browser. `null` while they are being read. */
export function useKeys() {
  const [keys, setKeys] = useState<StoredKey[] | null>(null);
  const reload = useCallback(() => listKeys().then(setKeys, () => setKeys([])), []);
  useEffect(() => {
    let on = true;
    listKeys().then((k) => on && setKeys(k), () => on && setKeys([]));
    return () => {
      on = false;
    };
  }, []);
  return { keys, reload };
}

const readFile = async (f: File | undefined) => {
  if (!f) throw new Error("Choose the key file first.");
  if (f.size > 40_000) throw new Error("This is not a KASSTRA key file.");
  return parseKeyFile(await f.text());
};

/** Make a key, save its file, prove that the file restores, or bring an existing file into this browser. */
export function KeyManager({ keys, reload, manage = false }: { keys: StoredKey[] | null; reload: () => Promise<unknown>; manage?: boolean }) {
  const [mode, setMode] = useState<"make" | "restore">("make");
  if (keys === null) return <p className="says">Reading the keys saved in this browser.</p>;
  const waiting = keys.filter((k) => !k.provenAt);
  return (
    <>
      {keys.map((k) => <SavedKey key={k.hash} k={k} reload={reload} manage={manage} />)}
      {waiting.length === 0 || manage ? (
        <>
          <div className="acts-row" role="group" aria-label="Key options">
            <button type="button" className={`chip ${mode === "make" ? "on" : ""}`} aria-pressed={mode === "make"} onClick={() => setMode("make")} style={{ minHeight: 36 }}>Make a new key</button>
            <button type="button" className={`chip ${mode === "restore" ? "on" : ""}`} aria-pressed={mode === "restore"} onClick={() => setMode("restore")} style={{ minHeight: 36 }} data-testid="mode-restore">Restore from a file</button>
          </div>
          {mode === "make" ? <MakeKey reload={reload} /> : <RestoreKey reload={reload} />}
        </>
      ) : null}
    </>
  );
}

function MakeKey({ reload }: { reload: () => Promise<unknown> }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const { busy, said, run } = useAction();
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async (say) => {
          if (a.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
          if (a !== b) throw new Error("The two passwords are not the same.");
          say({ tone: "wait", text: "Making and encrypting the key in this browser." });
          const file = await createKeyFile(a);
          await putKey({ hash: keyHashOf(file), file, provenAt: null });
          setA("");
          setB("");
          await reload();
        });
      }}
    >
      <p className="dim">Your browser makes the key. It is encrypted with this password before it is saved. We cannot reset the password: without it, the key is gone.</p>
      <Field label="Password for the key file" hint={`At least ${MIN_PASSWORD} characters. A few random words work well.`}>
        <input type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} data-testid="key-pass" />
      </Field>
      <Field label="The same password again">
        <input type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} data-testid="key-pass2" />
      </Field>
      <div className="acts-row"><button className="btn btn-primary" disabled={busy} data-testid="key-make">Make the key</button></div>
      <Says said={said} />
    </form>
  );
}

function RestoreKey({ reload }: { reload: () => Promise<unknown> }) {
  const input = useRef<HTMLInputElement>(null);
  const [pass, setPass] = useState("");
  const { busy, said, run } = useAction();
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async (say) => {
          const file = await readFile(input.current?.files?.[0]);
          say({ tone: "wait", text: "Decrypting the file and signing a test message in this browser." });
          await proveKeyFile(file, pass);
          await putKey({ hash: keyHashOf(file), file, provenAt: Date.now() });
          setPass("");
          await reload();
          say({ tone: "good", text: "Restored. This browser can sign with the key." });
        });
      }}
    >
      <Field label="Key file"><input ref={input} type="file" accept="application/json,.json" data-testid="restore-file" /></Field>
      <Field label="Password of the file"><input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} data-testid="restore-pass" /></Field>
      <div className="acts-row"><button className="btn btn-primary" disabled={busy || !pass} data-testid="restore-go">Restore the key</button></div>
      <Says said={said} />
    </form>
  );
}

function SavedKey({ k, reload, manage }: { k: StoredKey; reload: () => Promise<unknown>; manage: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [pass, setPass] = useState("");
  const [saved, setSaved] = useState(false);
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useAction();
  const save = (f: KeyFile) => {
    downloadKeyFile(f);
    setSaved(true);
  };
  return (
    <div className="allow" data-testid="saved-key">
      <div className="t">
        <h3>Key {fingerprint(k.hash)}</h3>
        <span className={`chip ${k.provenAt ? "on" : ""}`} data-testid="key-state">{k.provenAt ? "Backup tested" : "Backup not tested"}</span>
      </div>
      {k.provenAt ? (
        <p className="dim" style={{ marginTop: 10 }}>ML-DSA-65. Encrypted copy in this browser. The file you saved is the real backup: clearing browser data deletes this copy.</p>
      ) : (
        <form
          className="form"
          style={{ marginTop: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            void run(async (say) => {
              const file = await readFile(input.current?.files?.[0]);
              if (keyHashOf(file) !== k.hash) throw new Error("This file holds a different key.");
              say({ tone: "wait", text: "Decrypting the file and signing a test message in this browser." });
              await proveKeyFile(file, pass);
              await putKey({ ...k, provenAt: Date.now() });
              setPass("");
              await reload();
            });
          }}
        >
          <p>Save the file, then load the saved file back here with its password. A treasury can be created only after this works.</p>
          <div className="acts-row"><button type="button" className={`btn ${saved ? "btn-line" : "btn-primary"}`} onClick={() => save(k.file)} data-testid="key-download">Save the key file</button></div>
          <Field label="The file you just saved"><input ref={input} type="file" accept="application/json,.json" data-testid="prove-file" /></Field>
          <Field label="Its password"><input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} data-testid="prove-pass" /></Field>
          <div className="acts-row"><button className="btn btn-primary" disabled={busy || !pass} data-testid="prove-go">Test the backup</button></div>
          <Says said={said} />
        </form>
      )}
      {manage ? (
        <div className="form" style={{ marginTop: 16 }}>
          {k.provenAt ? <div className="acts-row"><button type="button" className="btn btn-line" onClick={() => save(k.file)}>Save the file again</button></div> : null}
          <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I have the file and its password somewhere else, or no treasury uses this key.</label>
          <div className="acts-row"><button type="button" className="btn btn-line" disabled={!sure} onClick={() => void removeKey(k.hash).then(reload)}>Remove from this browser</button></div>
        </div>
      ) : null}
    </div>
  );
}

export function KeyPage() {
  const { keys, reload } = useKeys();
  return <section className="panel"><h2>Keys in this browser</h2><KeyManager keys={keys} reload={reload} manage /></section>;
}
