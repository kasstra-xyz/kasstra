import { bytesToHex, encodeFunctionData, parseAbi, toHex, type Hex } from "viem";

/*
 * The signature test on /evidence: a throwaway ML-DSA-65 key signs random bytes in the browser, and the verifier on the chain is
 * asked twice by eth_call, once with the signature as made and once with a single bit changed. No wallet, no transaction. The
 * relay serves exactly this call shape to the verifier and nothing else, so the shape is defined once, here.
 */

const ABI = parseAbi(["function verify(uint256 algorithm, bytes publicKey, bytes message, bytes signature) view returns (bool)"]);
/** ML-DSA-65 in the registry of the verifier library. */
export const ALGORITHM = 0x0102n;
const SIZE = { key: 1952, message: 32, signature: 3309 };

export const verifyData = (publicKey: Hex, message: Hex, signature: Hex): Hex => encodeFunctionData({ abi: ABI, functionName: "verify", args: [ALGORITHM, publicKey, message, signature] });

const filled = (byte: number) => verifyData(...([SIZE.key, SIZE.message, SIZE.signature].map((n) => bytesToHex(new Uint8Array(n).fill(byte))) as [Hex, Hex, Hex]));
// The two templates differ exactly where the key, the message and the signature go; everywhere else the data must equal both.
const [ZEROS, ONES] = [filled(0x00), filled(0xff)];

/** True only for verify() with ML-DSA-65 and a key, a message and a signature of the right sizes. */
export function isVerifyData(data: string): boolean {
  if (data.length !== ZEROS.length || !/^0x[0-9a-fA-F]+$/.test(data)) return false;
  const d = data.toLowerCase();
  for (let i = 0; i < d.length; i++) if (ZEROS[i] === ONES[i] && d[i] !== ZEROS[i]) return false;
  return true;
}

/** Copy of `bytes` with the lowest bit of byte `at` changed. */
export function flipBit(bytes: Uint8Array, at: number): Uint8Array {
  const out = bytes.slice();
  out[at] ^= 1;
  return out;
}

/** The verifier's answer, or null when it is not a plain true or false. */
export const answerOf = (word: unknown): boolean | null => (word === toHex(1n, { size: 32 }) ? true : word === toHex(0n, { size: 32 }) ? false : null);

export type SignatureTest = { publicKey: Hex; signature: Hex; at: number; good: Hex; changed: Hex };

/** Makes the throwaway key and signature, and the two calls to compare. The secret key is wiped before this returns. */
export async function makeSignatureTest(): Promise<SignatureTest> {
  const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa.js");
  const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
  const { publicKey, secretKey } = ml_dsa65.keygen(random(32));
  const message = random(SIZE.message);
  const signature = ml_dsa65.sign(message, secretKey);
  secretKey.fill(0);
  const at = random(1)[0];
  const [k, m, s] = [publicKey, message, signature].map((b) => bytesToHex(b));
  return { publicKey: k, signature: s, at, good: verifyData(k, m, s), changed: verifyData(k, m, bytesToHex(flipBit(signature, at))) };
}
