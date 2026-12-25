"use client";

import { fingerprint, keyHashOf, type KeyFile } from "@/lib/pq/keyfile";

/* Encrypted key files kept in this browser (IndexedDB). `provenAt` is set once the owner restored the downloaded file. */

export type StoredKey = { hash: string; file: KeyFile; provenAt: number | null };

const DB = "ks1";
const STORE = "keys";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("This browser does not keep data in this mode."));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "hash" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(new Error("This browser refused to keep the key."));
  });
}

async function run<T>(mode: IDBTransactionMode, step: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const r = step(t.objectStore(STORE));
      t.oncomplete = () => resolve(r.result);
      t.onabort = t.onerror = () => reject(new Error("This browser refused to keep the key."));
    });
  } finally {
    db.close();
  }
}

export const listKeys = async () => (await run<StoredKey[]>("readonly", (s) => s.getAll())).sort((a, b) => (a.file.createdAt < b.file.createdAt ? 1 : -1));
export const putKey = (k: StoredKey) => run("readwrite", (s) => s.put(k));
export const removeKey = (hash: string) => run("readwrite", (s) => s.delete(hash));

export function downloadKeyFile(file: KeyFile) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: "application/json" }));
  a.download = `kasstra-key-${fingerprint(keyHashOf(file)).toLowerCase()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5_000);
}
