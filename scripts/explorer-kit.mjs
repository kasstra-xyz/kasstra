#!/usr/bin/env node
// Writes the Blockscout verification kit: the standard JSON inputs of forge, the constructor arguments and VERIFY.txt.
//   node scripts/explorer-kit.mjs --factory 0x… [--treasury 0x…] [--out <folder>] [--solc <path>]
// Needs Foundry. With --solc it also compiles the factory input and compares the creation code with src/lib/contracts/artifacts.json.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { encodeAbiParameters, decodeFunctionResult, encodeFunctionData } from "viem";
import { rpc } from "./rhrpc.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), all[i + 1]]] : acc), []));
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = args.out ? `${args.out.replace(/\/$/, "")}/` : here("../../referensi/explorer/");
const VERIFIER = "0x0D83D8703126c759A9FBFD0bCC1F1e5CCcF4da52";
const art = JSON.parse(readFileSync(here("../src/lib/contracts/artifacts.json"), "utf8"));
mkdirSync(out, { recursive: true });

const ZERO = `0x${"0".repeat(40)}`;
const standard = (name) => JSON.parse(execFileSync("forge", ["verify-contract", ZERO, `src/${name}.sol:${name}`, "--show-standard-json-input"], { cwd: here("../contracts"), maxBuffer: 64 << 20 }).toString());
const read = async (to, functionName) => {
  const abi = art.KasstraTreasury.abi;
  return decodeFunctionResult({ abi, functionName, data: await rpc("eth_call", [{ to, data: encodeFunctionData({ abi, functionName }) }, "latest"]) });
};

const list = [{ name: "KasstraFactory", address: args.factory, enc: encodeAbiParameters([{ type: "address" }], [VERIFIER]) }];
if (args.treasury) {
  // Verifying one treasury is enough: the explorer matches the others by their code.
  const enc = encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "bytes" }], [await read(args.treasury, "OWNER"), VERIFIER, await read(args.treasury, "publicKey")]);
  list.push({ name: "KasstraTreasury", address: args.treasury, enc });
}
const lines = ["KASSTRA verification kit (Robinhood Chain 4663) for Blockscout", "Compiler: v0.8.37+commit.COMMIT", "Optimizer: enabled, 200 runs, via IR; EVM version cancun; metadata bytecodeHash none, no CBOR"];
for (const { name, address, enc } of list) {
  const input = standard(name);
  writeFileSync(`${out}${name}.json`, JSON.stringify(input));
  writeFileSync(`${out}${name}.args.txt`, enc.slice(2));
  if (args.solc && name === "KasstraFactory") {
    input.settings.outputSelection = { "*": { "*": ["evm.bytecode.object"] } };
    const r = JSON.parse(execFileSync(args.solc, ["--standard-json"], { input: JSON.stringify(input), maxBuffer: 64 << 20 }).toString());
    const same = `0x${r.contracts["src/KasstraFactory.sol"].KasstraFactory.evm.bytecode.object}` === art.KasstraFactory.bytecode;
    console.log(same ? "PASS the kit compiles to the creation code of this repository" : "FAIL the creation code differs");
    if (!same) process.exit(1);
  }
  lines.push("", name, `  Address:              ${address ?? "(run again with --factory 0x… after the deployment)"}`, `  Contract (file:name): src/${name}.sol:${name}`, `  Standard JSON input:  ${name}.json`, "  License:              MIT", `  Constructor args:     ${name}.args.txt (${enc.length / 2 - 1} bytes, ABI-encoded, no 0x)`);
}
const version = JSON.parse(readFileSync(here("../contracts/out/KasstraFactory.sol/KasstraFactory.json"), "utf8")).metadata?.compiler?.version ?? "";
writeFileSync(`${out}VERIFY.txt`, `${lines.join("\n").replace("v0.8.37+commit.COMMIT", `v${version}`)}\n`);
console.log(`kit written to ${out}`);
