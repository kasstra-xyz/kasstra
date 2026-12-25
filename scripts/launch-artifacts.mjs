#!/usr/bin/env node
// Copies ABIs and creation code of the launch contracts from the forge build into src/lib/contracts/launch.json.
//   node scripts/launch-artifacts.mjs [--check]     (--check writes nothing and exits 1 if the committed file differs)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const at = (p) => new URL(p, import.meta.url);
const built = (n) => JSON.parse(readFileSync(at(`../contracts/out/${n}.sol/${n}.json`), "utf8"));
const [launch, toll, token] = ["KasstraLaunch", "KasstraToll", "KasstraToken"].map(built);
const sha256 = createHash("sha256").update(Buffer.from(launch.bytecode.object.slice(2), "hex")).digest("hex");
const text = `${JSON.stringify({ launchAbi: launch.abi, tollAbi: toll.abi, tokenAbi: token.abi, launchCode: launch.bytecode.object, tollCode: toll.bytecode.object, sha256 })}\n`;
const file = at("../src/lib/contracts/launch.json");
if (process.argv.includes("--check")) {
  const same = readFileSync(file, "utf8") === text;
  console.log(same ? "PASS launch.json matches the forge build" : "FAIL launch.json differs from the forge build");
  process.exit(same ? 0 : 1);
}
writeFileSync(file, text);
console.log(`KasstraLaunch: creation code ${launch.bytecode.object.length / 2 - 1} bytes, sha256 ${sha256}`);
