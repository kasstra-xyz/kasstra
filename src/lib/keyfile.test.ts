import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { hexToBytes, type Hex } from "viem";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { createKeyFile, keyHashOf, parseKeyFile, proveKeyFile, signWithFile } from "./pq/keyfile";

const PASSWORD = "correct horse battery";
const DIGEST = `0x${"ab".repeat(32)}` as Hex;

test("a saved file restores and signs; the file holds no secret in clear", async () => {
  const seed = new Uint8Array(32).fill(7);
  const file = await createKeyFile(PASSWORD, seed);
  assert.ok(seed.every((b) => b === 0));
  const text = JSON.stringify(file);
  assert.ok(!text.includes("07".repeat(32)));
  const back = parseKeyFile(text);
  assert.equal(keyHashOf(back), keyHashOf(file));
  await proveKeyFile(back, PASSWORD);
  const sig = await signWithFile(back, PASSWORD, DIGEST);
  assert.equal(hexToBytes(sig).length, 3309);
  assert.ok(ml_dsa65.verify(hexToBytes(sig), hexToBytes(DIGEST), hexToBytes(file.publicKey)));
});

test("wrong password, changed cipher text and swapped public key are refused", async () => {
  const file = await createKeyFile(PASSWORD);
  const other = await createKeyFile(PASSWORD);
  await assert.rejects(proveKeyFile(file, `${PASSWORD}!`), /Wrong password/);
  const flipped = `0x${file.cipher.text.slice(2, 4) === "00" ? "01" : "00"}${file.cipher.text.slice(4)}` as Hex;
  await assert.rejects(proveKeyFile({ ...file, cipher: { ...file.cipher, text: flipped } }, PASSWORD), /Wrong password/);
  await assert.rejects(proveKeyFile({ ...file, publicKey: other.publicKey }, PASSWORD), /Wrong password/);
});

test("short passwords and damaged files are refused", async () => {
  await assert.rejects(createKeyFile("short"), /at least 12/);
  const file = await createKeyFile(PASSWORD);
  assert.throws(() => parseKeyFile("hello"), /not a KASSTRA key file/);
  assert.throws(() => parseKeyFile("null"), /not a KASSTRA key file/);
  assert.throws(() => parseKeyFile(JSON.stringify({ ...file, publicKey: "0x00" })), /damaged/);
  assert.throws(() => parseKeyFile(JSON.stringify({ ...file, kdf: { ...file.kdf, rounds: 1000 } })), /damaged/);
});

// NIST ACVP ML-DSA-sigVer-FIPS204, external interface, ML-DSA-65 (fetched by contracts/setup.sh with the verifier library).
const ACVP = "contracts/lib/mldsa-solidity/test/mldsa/acvp.json";
test("the browser library agrees with the NIST ACVP vectors", { skip: !existsSync(ACVP) }, () => {
  const v = JSON.parse(readFileSync(ACVP, "utf8")).mldsa65.external as Record<"pk" | "msg" | "ctx" | "sig", Hex[]> & { passed: boolean[] };
  assert.equal(v.pk.length, 15);
  v.pk.forEach((pk, i) => {
    let ok = false;
    try {
      ok = ml_dsa65.verify(hexToBytes(v.sig[i]), hexToBytes(v.msg[i]), hexToBytes(pk), { context: hexToBytes(v.ctx[i]) });
    } catch {
      // malformed input counts as refused
    }
    assert.equal(ok, v.passed[i], `vector ${i}`);
  });
});
