import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { bytesToHex, hexToBytes, keccak256, type Hex } from "viem";

/*
 * The owner's post-quantum key: ML-DSA-65 (FIPS 204), pure mode, empty context, made from a 32-byte random seed in the browser.
 * At rest the seed is AES-256-GCM encrypted under a key derived from the owner's password (PBKDF2-HMAC-SHA-256, 600,000 rounds,
 * random salt). The backup file and the copy in this browser are the same encrypted record. The public key is authenticated
 * together with the seed, so a changed file is refused. Nothing here talks to a server.
 */

export const ROUNDS = 600_000;
export const MIN_PASSWORD = 12;
export const PUBLIC_KEY_BYTES = 1952;

export type KeyFile = {
  format: "kasstra-key";
  version: 1;
  algorithm: "ML-DSA-65";
  kdf: { name: "PBKDF2-HMAC-SHA-256"; rounds: number; salt: Hex };
  cipher: { name: "AES-256-GCM"; iv: Hex; text: Hex };
  publicKey: Hex;
  createdAt: string;
};

const webcrypto = () => {
  if (!globalThis.crypto?.subtle) throw new Error("This browser cannot encrypt here. Open the site over https in a current browser.");
  return globalThis.crypto;
};
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

async function wrapKey(password: string, salt: Uint8Array, rounds: number) {
  const c = webcrypto().subtle;
  const base = await c.importKey("raw", buf(new TextEncoder().encode(password.normalize("NFKC"))), "PBKDF2", false, ["deriveKey"]);
  return c.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: buf(salt), iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Makes a new key and returns only its encrypted record. The seed is wiped before this returns. */
export async function createKeyFile(password: string, seed = webcrypto().getRandomValues(new Uint8Array(32))): Promise<KeyFile> {
  if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  const salt = webcrypto().getRandomValues(new Uint8Array(16));
  const iv = webcrypto().getRandomValues(new Uint8Array(12));
  const text = await webcrypto().subtle.encrypt({ name: "AES-GCM", iv, additionalData: buf(publicKey) }, await wrapKey(password, salt, ROUNDS), buf(seed));
  seed.fill(0);
  secretKey.fill(0);
  return {
    format: "kasstra-key",
    version: 1,
    algorithm: "ML-DSA-65",
    kdf: { name: "PBKDF2-HMAC-SHA-256", rounds: ROUNDS, salt: bytesToHex(salt) },
    cipher: { name: "AES-256-GCM", iv: bytesToHex(iv), text: bytesToHex(new Uint8Array(text)) },
    publicKey: bytesToHex(publicKey),
    createdAt: new Date().toISOString(),
  };
}

const isHex = (v: unknown, bytes: number): v is Hex => typeof v === "string" && new RegExp(`^0x[0-9a-fA-F]{${bytes * 2}}$`).test(v);

/** Reads a backup file. It stays encrypted; only its shape is checked. */
export function parseKeyFile(text: string): KeyFile {
  let f: KeyFile;
  try {
    f = JSON.parse(text) as KeyFile;
  } catch {
    throw new Error("This is not a KASSTRA key file.");
  }
  if (f?.format !== "kasstra-key" || f.version !== 1 || f.algorithm !== "ML-DSA-65") throw new Error("This is not a KASSTRA key file.");
  const good =
    isHex(f.kdf?.salt, 16) && isHex(f.cipher?.iv, 12) && isHex(f.cipher?.text, 48) && isHex(f.publicKey, PUBLIC_KEY_BYTES) && Number.isInteger(f.kdf.rounds) && f.kdf.rounds >= ROUNDS && f.kdf.rounds <= 10_000_000;
  if (!good) throw new Error("This key file is damaged.");
  return { format: f.format, version: 1, algorithm: f.algorithm, kdf: { name: "PBKDF2-HMAC-SHA-256", rounds: f.kdf.rounds, salt: f.kdf.salt }, cipher: { name: "AES-256-GCM", iv: f.cipher.iv, text: f.cipher.text }, publicKey: f.publicKey, createdAt: String(f.createdAt ?? "").slice(0, 40) };
}

async function unlock(file: KeyFile, password: string) {
  let seed: Uint8Array;
  try {
    const key = await wrapKey(password, hexToBytes(file.kdf.salt), file.kdf.rounds);
    seed = new Uint8Array(await webcrypto().subtle.decrypt({ name: "AES-GCM", iv: buf(hexToBytes(file.cipher.iv)), additionalData: buf(hexToBytes(file.publicKey)) }, key, buf(hexToBytes(file.cipher.text))));
  } catch {
    throw new Error("Wrong password, or the file was changed.");
  }
  const pair = ml_dsa65.keygen(seed);
  seed.fill(0);
  if (bytesToHex(pair.publicKey) !== file.publicKey.toLowerCase()) throw new Error("This key file does not match its own public key.");
  return pair;
}

/** Signs a 32-byte digest and checks the signature before returning it. The secret key is wiped again. */
export async function signWithFile(file: KeyFile, password: string, digest: Hex): Promise<Hex> {
  const message = hexToBytes(digest);
  if (message.length !== 32) throw new Error("Only a 32-byte digest can be signed.");
  const { publicKey, secretKey } = await unlock(file, password);
  try {
    const signature = ml_dsa65.sign(message, secretKey);
    if (!ml_dsa65.verify(signature, message, publicKey)) throw new Error("The new signature did not verify.");
    return bytesToHex(signature);
  } finally {
    secretKey.fill(0);
  }
}

/** Proves that a file and a password can sign: decrypts it, signs a random message and verifies the result. */
export async function proveKeyFile(file: KeyFile, password: string): Promise<void> {
  await signWithFile(file, password, bytesToHex(webcrypto().getRandomValues(new Uint8Array(32))));
}

export const keyHashOf = (file: KeyFile): Hex => keccak256(file.publicKey);

/** Short form of the key hash for people to compare. */
export const fingerprint = (keyHash: string) => (keyHash.slice(2, 18).toUpperCase().match(/.{4}/g) ?? []).join("-");
