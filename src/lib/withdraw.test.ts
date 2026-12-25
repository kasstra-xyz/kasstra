import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createKeyFile } from "./pq/keyfile";
import { TOOL_NAME, withdrawTool } from "./server/withdraw-tool";

// The bundled tool as an owner runs it: one file, in a folder without node_modules. The run against a real treasury is in the
// end-to-end suite; here are the parts that must hold before any chain is asked.
let dir = "";
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "kasstra-"));
  writeFileSync(join(dir, TOOL_NAME), (await withdrawTool()).text);
});
after(() => rmSync(dir, { recursive: true }));
const env = { PATH: process.env.PATH ?? "", NODE_ENV: "production" as const };
const tool = (...args: string[]) => {
  const r = spawnSync(process.execPath, [TOOL_NAME, ...args], { cwd: dir, env, input: "", encoding: "utf8" });
  return { code: r.status, text: r.stdout + r.stderr };
};
const T = `0x${"1".repeat(40)}`;
const base = ["--treasury", T, "--to", `0x${"2".repeat(40)}`, "--amount", "1", "--rpc", "http://127.0.0.1:9/"];

test("runs alone and explains itself", () => {
  const r = tool("--help");
  assert.equal(r.code, 0);
  assert.match(r.text, /Never put them in the command/);
});

test("a password or private key on the command line is refused and not repeated", () => {
  const secret = "ab".repeat(32);
  for (const args of [["--password", secret], [`--password=${secret}`], ["--private-key", secret], [secret]]) {
    const r = tool(...base, ...args);
    assert.equal(r.code, 1);
    assert.match(r.text, /never options/);
    assert.ok(!r.text.includes(secret));
  }
});

test("wrong addresses, wrong files and an RPC that is away stop it in plain words", async () => {
  const key = join(dir, "key.json");
  writeFileSync(key, JSON.stringify(await createKeyFile("correct horse battery")));
  writeFileSync(join(dir, "other.json"), "{}");
  assert.match(tool("--treasury", "0x12", "--to", T, "--amount", "1", "--key-file", key).text, /not a valid address/);
  assert.match(tool(...base, "--key-file", join(dir, "none.json")).text, /could not be read/);
  assert.match(tool(...base, "--key-file", join(dir, "other.json")).text, /not a KASSTRA key file/);
  assert.match(tool(...base, "--key-file", key).text, /RPC could not be reached/);
  assert.match(tool(...base.slice(0, -1), "http://example.com", "--key-file", key).text, /https/);
});
