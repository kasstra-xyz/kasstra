# KASSTRA

KASSTRA is an ETH treasury for people who let AI agents pay for things. An agent that holds your wallet key can spend everything you own. With KASSTRA the money sits in a contract of your own, the agent spends from its own wallet inside limits the contract enforces, and a withdrawal needs two signatures: your wallet (ECDSA) and a post-quantum key (ML-DSA-65) that your browser makes and keeps.

Two signatures. One fortress. The fortified treasury for AI agents.

## Read this before anything else

This repository holds the site and the contracts of KASSTRA. The site is open at https://kasstra.xyz. On X, KASSTRA is [@kasstra_xyz](https://x.com/kasstra_xyz).

- **The factory is on Robinhood Chain.** `KasstraFactory` was deployed on 25 December 2026 at [`0x599353e06905724fee07217aa96157cd8d039007`](https://robinhoodchain.blockscout.com/address/0x599353e06905724fee07217aa96157cd8d039007). It creates treasuries, and each treasury is a contract of its own. The factory has no owner.
- **Experimental, no independent review yet.** Only the people who wrote the code have tested it. A treasury refuses deposits above a balance of 0.1 ETH. The contracts cannot be changed or paused, so a mistake in them cannot be repaired.
- **Money can be lost for good.** Lose the wallet, or the key file, or the password of that file, and nobody can withdraw. There is no recovery. If the wallet is stolen, the thief cannot withdraw without the key file, but the wallet can never be replaced and the thief can keep taking the ETH it needs for gas, so withdraw at once. Someone who has both keys can take everything. If an agent key is stolen, the thief can spend up to its limits.
- **Withdrawing without the site needs a tool.** Common wallets cannot make the post-quantum signature. The site can, and so can the withdrawal tool in this repository, which needs no KASSTRA server (see below). Keep a copy of it with your key file.
- **Two signatures guard the owner, not the agent.** Withdrawing, adding an allowance and lifting a freeze need both keys. Freeze and revoke need the wallet alone, so they are quick. An agent signs only with its own wallet, and its payments carry no post-quantum signature.
- **Planned, not built:** tools for agents (MCP), browser notifications, USDG and stock tokens, a larger deposit cap after an outside review.
- **What nothing here claims.** The second key adds a lock to this one contract. Your wallet and Robinhood Chain still use ECDSA. $KASSTRA has no promised value and no treasury ever needs it.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages and API routes (Next.js App Router). |
| `src/components/` | Interface components: the point cloud of the home page, the wallet dialog, the treasury screens. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed addresses, limits), `assets.ts` (image slots). |
| `src/lib/` | Chain reads, signing digests, key file, point cloud math, rate limits, and their tests. |
| `contracts/` | `src/KasstraFactory.sol`, `src/KasstraTreasury.sol` and their Foundry tests. |
| `scripts/` | The withdrawal tool, contract artifacts, `verify-deployment`, the explorer verification kit. |
| `public/` | Art and wallet logos. |

## Run the tests

Node.js 22 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/). Run `npm install` first: the tests make real ML-DSA signatures with the same library as the site, through `--ffi`.

```
cd contracts
bash setup.sh
forge test --ffi
forge test --ffi --match-contract Fork --fork-url https://rpc.mainnet.chain.robinhood.com
```

### What was checked for this snapshot

25 December 2026, Node.js 25.8 and Foundry with solc 0.8.37:

- `npm run typecheck` and `npm run lint` exit 0; `npm test` 55 pass, 0 fail (one of them compares with the NIST vectors and is skipped until `contracts/setup.sh` has run); the production build finishes. The npm advisory check lists 0 known vulnerabilities; `overrides` in `package.json` keeps a single version of sharp.
- `forge test --ffi`, on the same contract sources as today: 36 passed (28 unit and hostile, 2 fuzz with 512 runs each, 4 invariants, 1 lifecycle with real ML-DSA signatures, 1 with the 15 NIST ACVP ML-DSA-65 external vectors), and the fork suite skipped. On a fork of Robinhood Chain: 2 passed. One of them compares the verifier on the chain byte for byte with the pinned library.
- A full run in Chrome against a local copy of the chain: 162 checks passed, widths 320 to 1440, with the deployed factory on that copy. The header with its menu names, the phone menu and the app drawer, the overview of a connected wallet. Make and restore a key, create, prove the key, deposit, agent pays inside its limits, payments over a limit refused by the page and by the contract, freeze stops the agent, a withdrawal with only one of the two signatures refused, withdrawal with both, unfreeze, revoke, complete history, everything withdrawn with a key restored in a clean browser. An activity page that stays complete under 1,300 deposits of 1 wei and an RPC that refuses large log queries. The withdrawal tool, saved from the site and run alone in an empty folder: it prints a transaction the owner can send, sends one itself, and refuses a wrong password or another wallet.
- The signature test on `/evidence` against the verifier on Robinhood Chain mainnet, by `eth_call`: the real signature accepted, one changed bit refused.
- The simulation on `/treasury` against the factory and the verifier on Robinhood Chain mainnet, through `eth_simulateV1`: 119 browser checks passed at widths 320, 390, 768 and 1440. Accepted: create, prove the key, deposit, allowance, payment, freeze, withdrawal. Refused by the contract: a payment over the limit, a payment over what is left in the period, a payment while frozen, a withdrawal with one bit of the signature changed.
- `.github/workflows/ci.yml` repeats the local checks on GitHub after each push to `main`.

Not run: any treasury transaction on Robinhood Chain mainnet (the only transaction there is the deployment of the factory), a phone wallet, a hardware wallet.

## Withdraw without the site

`scripts/withdraw.mts` makes the post-quantum signature from your key file on your own computer. The site serves the same tool as one file, `/kasstra-withdraw.mjs`, to keep next to the key file; it needs only Node.js 22.

```
npm run withdraw -- --treasury 0x<treasury> --key-file kasstra-key-<id>.json --to 0x<receiver> --amount all
```

It asks for the password of the key file, makes a trial run against the contract and prints the transaction, which you send from the owner wallet. With `--send` it also asks for the private key of the owner wallet and sends it. Passwords and private keys are read from the terminal without echo, are refused as options, and are never printed or stored. `--rpc` names another RPC.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7560. Everything that does not need the factory works with no configuration. You connect with a wallet in your browser; on a phone, open the site inside the browser of a wallet app.

## Contracts

| Contract | Address |
|---|---|
| `KasstraFactory` | [`0x599353e06905724fee07217aa96157cd8d039007`](https://robinhoodchain.blockscout.com/address/0x599353e06905724fee07217aa96157cd8d039007) |
| `KasstraTreasury` | one per owner, created by the factory |
| ML-DSA verifier | [`0x0D83D8703126c759A9FBFD0bCC1F1e5CCcF4da52`](https://robinhoodchain.blockscout.com/address/0x0D83D8703126c759A9FBFD0bCC1F1e5CCcF4da52) |

The verifier checks the post-quantum signature. The code is an open library by SKALE Labs. It has no owner and cannot be changed.

The factory creates treasuries and keeps a list of them. It has no owner, no fee and no power over a treasury. Each treasury fixes its owner wallet, its ML-DSA-65 public key and the verifier for ever.

| Who | Can |
|---|---|
| Wallet and post-quantum key together | open the treasury for deposits, withdraw, add an allowance, lift a freeze, send out a stray token |
| Wallet alone | freeze all agents, revoke an allowance |
| Post-quantum key alone | nothing |
| Agent | pay the one recipient of its allowance, inside every limit |
| Team | nothing: no admin, no pause, no upgrade |

Limits: 0.1 ETH balance for deposits, 8 allowances that are not revoked, a period of 1 hour to 30 days, an end date at most 90 days ahead. Each allowance has one agent, one recipient, and a limit per payment, per period and in total. Periods are fixed windows, so an agent can spend up to twice the period limit in a short time across the change of two windows; the total still holds. Withdrawals have no waiting period.

Every key signature covers the chain id, the treasury, the action with all its arguments, a counter and an end time (EIP-712). Each freeze also moves the counter, so older signatures stop working. Revoking does not.

Gas measured on a fork: factory 2.53 million, a treasury 2.6 million, an action with both signatures about 9.4 million of execution, a payment by an agent 0.12 million, a freeze 0.05 million.

## Verify a deployment

```
npm run verify-deployment -- --factory 0x<address> --tx 0x<creation transaction> [--treasury 0x<address>]
```

The script compares the code on Robinhood Chain with the build in this repository and prints PASS or FAIL for each check.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Robinhood Chain RPC is the only data source: the official endpoint first, a public one as fallback for reads. The browser reads through this site's relay, which passes only the calls the site makes, to the factory, to treasuries that the factory created, and the signature test to the verifier. The simulation has a route and a limit of its own. Our server can therefore see an IP address together with the addresses that visitor looks at.
- The post-quantum key is made with `@noble/post-quantum` and encrypted with your password in the browser. The encrypted copy stays in the browser and in the file you save. Neither the key, the file nor the password is sent anywhere.
- History is read backwards from the contract itself: every event names the block of the one before. If an entry is missing, the page stops with an error and does not show a partial history as complete. Deposits below 0.0001 ETH that are not from the owner share one row when they follow each other, so a flood of them cannot hide other actions.
- `/evidence` hashes the code of the verifier on the chain and compares it with our build of the library. A value that was not answered is shown as not answered. The same page can test the verifier with a throwaway key: a real signature is accepted, and the same signature with one bit changed is refused. That needs no wallet.
- The simulation on `/treasury` needs no wallet either. The browser makes a throwaway post-quantum key and real signatures. The server (`/api/simulate`) asks the RPC for one `eth_simulateV1` trial run of at most 14 steps on top of the newest block: the factory on the chain creates a treasury, and that treasury asks the verifier on the chain. The only thing overridden is the ETH balance of the pretend owner. Nothing is sent and nothing is stored on the chain. It does not test a wallet signature, because a trial run only names the sender, and nobody pays gas.

## Token

$KASSTRA is the KASSTRA token on Robinhood Chain, launched on 25 December 2026 at [`0x57284C84dcD768968Ecf8d013c10F2631F1BFb9B`](https://robinhoodchain.blockscout.com/address/0x57284C84dcD768968Ecf8d013c10F2631F1BFb9B). That is the only address. It has no promised value. More agent slots, lower service fees and fuller monitoring are a Concept: none of them exists. Freeze, revoke and withdraw work for everyone without it.

- `KasstraToken` is a plain ERC-20 with a fixed supply of 1,000,000,000 and no owner.
- `KasstraToll` ([`0x501642caee55C2BbCF6dDd98f7D200f2eEC680cC`](https://robinhoodchain.blockscout.com/address/0x501642caee55C2BbCF6dDd98f7D200f2eEC680cC)) is the hook of its Uniswap v4 pool. It keeps 3% of the ETH side of every buy and sell. Anyone can call `sweep()`, which pays only `0x170D60d4E695FF3BEB91a448B5aac06A5ADC375D`. It has no owner and no settings.
- `KasstraLaunch` did everything in one [transaction](https://robinhoodchain.blockscout.com/tx/0x68bbfed95b041da37c5db4e7a54bdaf0da75f08dafece1d55a32d7386341ff79): it put the whole supply into the pool, gave the liquidity position to the burn address `0x000000000000000000000000000000000000dEaD`, and bought 15,915,182 KASSTRA (1.59%) for 0.05 ETH for the launch wallet.

Tests: `forge test --match-contract 'KasstraLaunchFork|KasstraTokenTest' --fork-url <Robinhood Chain RPC>` in `contracts/`.

## Deploy your own

1. Import the repository into any Next.js host (preset Next.js, root `./`), or build the `Dockerfile` (port 7560, health check `/api/health`).
2. Set the variables. The two marked required are needed on any host behind Cloudflare and a proxy, such as Coolify: without them all visitors share one rate limit, so one visitor can use it up for everyone. Vercel needs neither. The rest is optional.

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | RPC used by the server | https URL |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | RPC used by the browser, at build time; public, so no secret in it | https URL |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | shared store for rate limits | https URL and token |
| `TRUST_PROXY_HEADERS` | **required behind a proxy**: believe the visitor address the proxy reports | `1` |
| `CLIENT_IP_HEADER` | **required behind Cloudflare**: the header with that address. Only when the server cannot be reached around Cloudflare, because a direct caller could write the header itself | `cf-connecting-ip` |
| `TRUSTED_PROXY_HOPS` | without Cloudflare: your proxies in front of the server, counted from the right of `x-forwarded-for` | a whole number, default 1 |

3. Deploy `KasstraFactory` with Foundry (`forge create` in `contracts/`), with the verifier address above as the only constructor argument. Write address, block and transaction into `DEPLOYED` in `src/config/contracts.ts` and run `npm run verify-deployment`. Build the site again, so that the withdrawal tool it serves knows the factory.
4. Check that `/` answers 200 and `/api/health` returns `"ok":true`.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test --ffi` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, key files, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that button is missing, ask [@kasstra_xyz](https://x.com/kasstra_xyz) on X for another private way, without posting details. The contracts, the key file format, the API routes and transaction building are in scope; wallets, RPC providers, explorers and the verifier library are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Shipped third-party files: the fonts Doto and Google Sans Code under the SIL Open Font License (texts in `src/fonts/`), and wallet logos, which belong to their projects and only identify the wallet. The contracts call and import [mldsa-solidity](https://github.com/skalenetwork/mldsa-solidity) by SKALE Labs (MIT), fetched by `contracts/setup.sh`. KASSTRA is not affiliated with SKALE Labs or Robinhood Markets, Inc. The KASSTRA name, logo and artwork belong to the project and are not licensed for reuse as a brand.
