// Test helper for forge (ffi): prints an ML-DSA-65 public key or signature as 0x-hex.
//   node test/sign.mjs pk <seed32>            node test/sign.mjs sig <seed32> <digest32>
// The seeds used by the tests are public test values; nothing real is ever signed with them.
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
const [mode, seedHex, digestHex] = process.argv.slice(2);
const bytes = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
const { publicKey, secretKey } = ml_dsa65.keygen(bytes(seedHex));
const out = mode === "pk" ? publicKey : ml_dsa65.sign(bytes(digestHex), secretKey);
process.stdout.write("0x" + Buffer.from(out).toString("hex"));
