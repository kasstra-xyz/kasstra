#!/usr/bin/env node
// Copies ABIs and creation code from the forge build (contracts/out) into src/lib/contracts/artifacts.json.
//   node scripts/contracts-artifacts.mjs            write
//   node scripts/contracts-artifacts.mjs --check    write nothing; exit 1 if the committed file differs from the build
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = {};
for (const name of ["KasstraFactory", "KasstraTreasury"]) {
  const j = JSON.parse(readFileSync(join(root, "contracts", "out", `${name}.sol`, `${name}.json`), "utf8"));
  const code = j.bytecode.object;
  const sha256 = createHash("sha256").update(Buffer.from(code.slice(2), "hex")).digest("hex");
  // The treasury is created by the factory, so only its ABI and hash are needed.
  out[name] = name === "KasstraFactory" ? { abi: j.abi, bytecode: code, sha256 } : { abi: j.abi, sha256 };
  console.log(`${name}: creation code ${code.length / 2 - 1} bytes, sha256 ${sha256}`);
}
const file = join(root, "src", "lib", "contracts", "artifacts.json");
const text = JSON.stringify(out) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) {
    console.log("FAIL artifacts.json differs from the forge build (run npm run contracts:artifacts)");
    process.exit(1);
  }
  console.log("PASS artifacts.json matches the forge build");
} else {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
