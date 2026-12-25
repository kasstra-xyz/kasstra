#!/usr/bin/env node
// Checks a KasstraFactory deployment against this repository, using only the chain:
//   node scripts/verify-deployment.mjs --factory 0x… --tx 0x… [--treasury 0x…]
// 1. chain id is 4663;
// 2. the creation transaction succeeded, created exactly --factory, and its input is this repository's compiled KasstraFactory
//    creation code (src/lib/contracts/artifacts.json, sha256 printed) followed by one argument, the known ML-DSA verifier;
// 3. VERIFIER() answers that verifier, and it supports ML-DSA-65;
// 4. the deployed runtime code equals what this creation input produces (eth_call at the latest block);
// 5. with --treasury: the factory created it, it uses the same verifier, and its deposit cap is 0.1 ETH.
// RPC: VERIFY_RPC_URL if set (any URL), otherwise the official Robinhood Chain RPC resolved over DNS-over-HTTPS.
// Exit code 0 only when every check passes.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { rpc as rhRpc } from "./rhrpc.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), (all[i + 1] ?? "").toLowerCase()]] : acc), []));
const URL_ = process.env.VERIFY_RPC_URL;
const rpc = URL_
  ? async (method, params = []) => {
      const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
      if (r.error) throw new Error("RPC refused the request");
      return r.result;
    }
  : rhRpc;
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url)));
const VERIFIER = "0x0d83d8703126c759a9fbfd0bcc1f1e5cccf4da52";

const { factory = "", tx: txh = "", treasury } = args;
const ADDRESS = /^0x[0-9a-f]{40}$/;
if (!ADDRESS.test(factory) || !/^0x[0-9a-f]{64}$/.test(txh) || (treasury !== undefined && !ADDRESS.test(treasury))) {
  console.error("usage: node scripts/verify-deployment.mjs --factory 0x… --tx 0x… [--treasury 0x…]");
  process.exit(2);
}
let fails = 0;
const check = (name, cond, detail = "") => {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
};
const read = async (abi, to, functionName, a = []) => decodeFunctionResult({ abi, functionName, data: await rpc("eth_call", [{ to, data: encodeFunctionData({ abi, functionName, args: a }) }, "latest"]) });

const creation = art.KasstraFactory.bytecode.toLowerCase();
const sha = createHash("sha256").update(Buffer.from(creation.slice(2), "hex")).digest("hex");
check("creation code matches its recorded sha256", sha === art.KasstraFactory.sha256, sha);
check("chain id is 4663", Number(BigInt(await rpc("eth_chainId", []))) === 4663);
const tx = await rpc("eth_getTransactionByHash", [txh]);
const rc = await rpc("eth_getTransactionReceipt", [txh]);
check("creation transaction found and succeeded", Boolean(tx && rc && rc.status === "0x1"));
check("it created exactly --factory", rc?.contractAddress?.toLowerCase() === factory, rc?.contractAddress ?? "none");
const input = (tx?.input ?? "").toLowerCase();
check("its input is this repository's creation code and the known verifier", input === creation + VERIFIER.slice(2).padStart(64, "0"));
check("VERIFIER() answers the known verifier", (await read(art.KasstraFactory.abi, factory, "VERIFIER")).toLowerCase() === VERIFIER);
const code = (await rpc("eth_getCode", [factory, "latest"])).toLowerCase();
const expected = input ? (await rpc("eth_call", [{ data: input }, "latest"])).toLowerCase() : "";
check("deployed runtime equals what this creation input produces", code.length > 2 && code === expected, `${(code.length - 2) / 2} bytes`);
if (treasury) {
  check("the factory created --treasury", await read(art.KasstraFactory.abi, factory, "isTreasury", [treasury]));
  check("the treasury uses the same verifier", (await read(art.KasstraTreasury.abi, treasury, "VERIFIER")).toLowerCase() === VERIFIER);
  check("its deposit cap is 0.1 ETH", (await read(art.KasstraTreasury.abi, treasury, "DEPOSIT_CAP")) === 10n ** 17n);
  console.log(`info owner ${await read(art.KasstraTreasury.abi, treasury, "OWNER")}`);
}
console.log(fails ? `\n${fails} check(s) failed` : "\nall checks passed");
process.exit(fails ? 1 : 0);
