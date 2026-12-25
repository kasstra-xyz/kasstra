/*
 * KASSTRA withdrawal tool. Takes ETH out of a treasury without the KASSTRA website: it needs this file, Node.js 22 or newer, your
 * key file with its password, your owner wallet, and any RPC of Robinhood Chain.
 *
 *   node kasstra-withdraw.mjs --treasury 0x… --key-file kasstra-key.json --to 0x… --amount 0.01
 *
 * Without --send it makes the post-quantum signature and prints the transaction. Send that from the owner wallet with any tool that
 * accepts transaction data. With --send it also asks for the private key of the owner wallet and sends the transaction itself.
 *
 * The password and the private key are asked for on the terminal, without echo. They are never accepted as options, never printed
 * and never written to disk. The tool talks only to the RPC.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { decodeErrorResult, decodeFunctionResult, encodeFunctionData, isAddress as goodChecksum, type Abi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN, explorerTx, isAddress } from "@/config/brand";
import { FACTORY, factoryLive } from "@/config/contracts";
import { eth, parseEth, utc } from "@/lib/format";
import { fingerprint, keyHashOf, parseKeyFile, signWithFile } from "@/lib/pq/keyfile";
import { FACTORY_ABI, TREASURY_ABI, callOf, digestOf, type KeyAction } from "@/lib/treasury";
import { buildTxFees, gasShortfall } from "@/lib/txfees";

const HELP = `KASSTRA withdrawal tool, ${CHAIN.name} (${CHAIN.id})

  --treasury 0x…     your treasury
  --key-file path    your KASSTRA key file (it stays encrypted on disk)
  --to 0x…           who receives the ETH
  --amount 0.01      ETH to withdraw, or: all
  --rpc https://…    another RPC of ${CHAIN.name} (default ${CHAIN.rpc})
  --minutes 60       how long the signature stays valid, 5 to 1440
  --out path         also write the transaction data to a file
  --send             ask for the owner wallet's private key and send the transaction

Without --send the tool prints the transaction and sends nothing.
The password and the private key are asked for on the terminal. Never put them in the command.`;

/** A sentence for the person at the terminal. */
class Stop extends Error {}
const say = (line = "") => process.stdout.write(`${line}\n`);
function need(ok: unknown, text: string): asserts ok {
  if (!ok) throw new Stop(text);
}

function options(argv: string[]) {
  const takes = new Set(["--treasury", "--key-file", "--to", "--amount", "--rpc", "--minutes", "--out"]);
  const o: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--send" || argv[i] === "--help") o[argv[i]] = "yes";
    else if (takes.has(argv[i]) && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) o[argv[i]] = argv[++i];
    // Not repeated back: it could be a secret typed in the wrong place.
    else throw new Stop(`Option ${i + 1} is not known or has no value. Passwords and private keys are never options: the tool asks for them. See --help.`);
  }
  return o;
}

/** Lines of a pipe (a password manager, a test), read once. */
let piped: string[] | null = null;
async function secret(prompt: string): Promise<string> {
  process.stderr.write(prompt);
  if (!process.stdin.isTTY) {
    piped ??= readFileSync(0, "utf8").split(/\r?\n/);
    process.stderr.write("\n");
    const line = piped.shift();
    need(line, "Nothing was entered.");
    return line;
  }
  return new Promise((resolve, reject) => {
    // readline echoes to its output, so its output goes nowhere.
    const rl = createInterface({ input: process.stdin, output: new Writable({ write: (_c, _e, done) => done() }), terminal: true, historySize: 0 });
    rl.on("SIGINT", () => (rl.close(), process.stderr.write("\n"), reject(new Stop("Stopped. Nothing was sent."))));
    rl.question("", (line) => {
      rl.close();
      process.stderr.write("\n");
      if (line) resolve(line);
      else reject(new Stop("Nothing was entered."));
    });
  });
}

class Refused extends Error {
  constructor(message: string, readonly data?: unknown) {
    super(message);
  }
}
let endpoint: string = CHAIN.rpc;
async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  let body: { result?: T; error?: { message?: string; data?: unknown } } | null = null;
  try {
    const r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(60_000) });
    body = await r.json();
  } catch {
    // told below
  }
  need(body, "The RPC could not be reached. Try again, or name another one with --rpc.");
  if (body.error) throw new Refused(body.error.message ?? "", body.error.data);
  return body.result as T;
}
const read = async <T,>(to: string, functionName: string, args: unknown[] = [], abi: Abi = TREASURY_ABI) =>
  decodeFunctionResult({ abi, functionName, data: await rpc<Hex>("eth_call", [{ to, data: encodeFunctionData({ abi, functionName, args }) }, "latest"]) }) as T;

function address(text: string | undefined, name: string): `0x${string}` {
  need(isAddress(text) && !/^0x0{40}$/.test(text), `${name} is not a valid address.`);
  need(text === text.toLowerCase() || goodChecksum(text), `${name} has a typing mistake: its checksum is wrong.`);
  return text;
}

function refusal(e: Refused): string {
  try {
    return decodeErrorResult({ abi: TREASURY_ABI, data: e.data as Hex }).errorName;
  } catch {
    return e.message.slice(0, 200) || "no reason given";
  }
}

async function main() {
  const o = options(process.argv.slice(2));
  if (o["--help"] || Object.keys(o).length === 0) return say(HELP);
  const treasury = address(o["--treasury"], "--treasury");
  const to = address(o["--to"], "--to");
  need(to.toLowerCase() !== treasury.toLowerCase(), "--to is the treasury itself.");
  need(o["--key-file"], "--key-file is missing.");
  const minutes = Number(o["--minutes"] ?? 60);
  need(Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440, "--minutes must be a whole number from 5 to 1440.");
  if (o["--rpc"]) {
    need(/^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(o["--rpc"]), "--rpc must be an https address.");
    endpoint = o["--rpc"];
  }
  let text: string;
  try {
    need(statSync(o["--key-file"]).size < 40_000, "This is not a KASSTRA key file.");
    text = readFileSync(o["--key-file"], "utf8");
  } catch (e) {
    throw e instanceof Stop ? e : new Stop("The key file could not be read. Check its path.");
  }
  const file = parseKeyFile(text);

  need(Number(await rpc<string>("eth_chainId")) === CHAIN.id, `This RPC is not on ${CHAIN.name}.`);
  need((await rpc<string>("eth_getCode", [treasury, "latest"])).length > 2, "There is no contract at --treasury.");
  if (factoryLive) need(await read<boolean>(FACTORY, "isTreasury", [treasury], FACTORY_ABI), "The KASSTRA factory did not create this address.");
  else say("Note: this copy of the tool does not know the KASSTRA factory, so it cannot check that --treasury is a KASSTRA treasury.");
  const [owner, keyHash, nonce, balance, head] = await Promise.all([
    read<`0x${string}`>(treasury, "OWNER"),
    read<Hex>(treasury, "KEY_HASH"),
    read<bigint>(treasury, "opNonce"),
    rpc<string>("eth_getBalance", [treasury, "latest"]).then(BigInt),
    rpc<{ timestamp: string; baseFeePerGas?: string }>("eth_getBlockByNumber", ["latest", false]),
  ]);
  need(keyHash === keyHashOf(file), `This key file is not the key of this treasury. It holds ${fingerprint(keyHashOf(file))}, the treasury wants ${fingerprint(keyHash)}.`);
  const amount = o["--amount"] === "all" ? balance : parseEth(o["--amount"] ?? "");
  need(amount, balance === 0n ? "The treasury holds no ETH." : "--amount must be a number of ETH above zero, or: all");
  need(amount <= balance, `The treasury holds ${eth(balance)} ETH.`);

  const deadline = BigInt(head.timestamp) + BigInt(minutes * 60);
  const action: KeyAction = { kind: "withdraw", to, amount };
  const digest = digestOf(treasury, action, nonce, deadline);
  need(digest === (await read<Hex>(treasury, "withdrawDigest", [to, amount, nonce, deadline])), "The contract computes another message than this tool. Nothing was signed.");

  say(`\nWithdraw    ${eth(amount)} ETH of ${eth(balance)} ETH`);
  say(`From        treasury ${treasury}`);
  say(`To          ${to}`);
  say(`Owner       ${owner}`);
  say(`Valid until ${utc(deadline)}, or until the owner's next action with both keys or next freeze\n`);

  const signature = await signWithFile(file, await secret("Password of the key file: "), digest);
  const data = callOf(action, deadline, signature);
  const tx = { from: owner, to: treasury, value: "0x0", data };
  let estimate: string;
  try {
    estimate = await rpc<string>("eth_estimateGas", [tx, "latest"]);
  } catch (e) {
    if (e instanceof Refused) throw new Stop(`The contract refused a trial run: ${refusal(e)}. Nothing was sent.`);
    throw e;
  }
  const fees = buildTxFees(estimate, head.baseFeePerGas ?? (await rpc<string>("eth_gasPrice")));
  const short = gasShortfall(BigInt(await rpc<string>("eth_getBalance", [owner, "latest"])), fees, CHAIN.name);
  say("The post-quantum signature is made, and a trial run against the contract passed.");
  if (o["--out"]) {
    writeFileSync(o["--out"], data);
    say("The transaction data is in the file you named with --out.");
  }

  if (!o["--send"]) {
    if (short) say(`Before you send it: ${short.replace(", so the wallet was not opened", "")}`);
    say(`\nSend this transaction from the owner wallet, ${owner}:\n`);
    say(`network     ${CHAIN.name}, chain id ${CHAIN.id}`);
    say(`to          ${treasury}`);
    say(`value       0`);
    say(`gas limit   ${BigInt(fees.gas)}`);
    say(`data        ${data}\n`);
    say("The data holds no secret, and only the owner wallet can use it. Nothing was sent.");
    return;
  }

  need(!short, short ?? "");
  const typed = (await secret("Private key of the owner wallet (0x and 64 characters): ")).trim();
  need(/^(0x)?[0-9a-fA-F]{64}$/.test(typed), "This is not a private key. Nothing was sent.");
  let account: ReturnType<typeof privateKeyToAccount>;
  try {
    account = privateKeyToAccount((typed.startsWith("0x") ? typed : `0x${typed}`) as Hex);
  } catch {
    throw new Stop("This is not a private key. Nothing was sent.");
  }
  need(account.address.toLowerCase() === owner.toLowerCase(), "This private key belongs to another wallet than the owner. Nothing was sent.");
  const raw = await account.signTransaction({
    chainId: CHAIN.id,
    type: "eip1559",
    nonce: Number(await rpc<string>("eth_getTransactionCount", [owner, "pending"])),
    to: treasury,
    data,
    gas: BigInt(fees.gas),
    maxFeePerGas: BigInt(fees.maxFeePerGas),
    maxPriorityFeePerGas: BigInt(fees.maxPriorityFeePerGas),
  });
  const hash = await rpc<string>("eth_sendRawTransaction", [raw]);
  say(`Sent. ${explorerTx(hash)}`);
  for (let i = 0; i < 60; i++) {
    const r = await rpc<{ status: string } | null>("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) {
      need(r.status === "0x1", "The transaction was included but failed. Nothing was withdrawn.");
      return say(`Paid out ${eth(amount)} ETH to ${to}.`);
    }
    await new Promise((next) => setTimeout(next, 2_000));
  }
  throw new Stop("No receipt yet. Look at the transaction on the explorer before you try again.");
}

main().catch((e: unknown) => {
  process.stderr.write(`${e instanceof Refused ? `The RPC refused: ${refusal(e)}` : e instanceof Error ? e.message : "Something went wrong."}\n`);
  process.exitCode = 1;
});
