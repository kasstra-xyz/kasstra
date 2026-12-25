import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getContractAddress } from "viem";
import { BRAND } from "@/config/brand";
import { DEV_WALLET, LAUNCHED } from "@/config/launch";
import { GET } from "@/app/token.json/route";

test("the token is the one KasstraLaunch created, and the toll has the address bits it needs", () => {
  assert.equal(getContractAddress({ from: DEV_WALLET, nonce: 0n }), LAUNCHED.launch);
  assert.equal(getContractAddress({ from: LAUNCHED.launch as `0x${string}`, nonce: 1n }), BRAND.ca);
  assert.equal(BigInt(LAUNCHED.toll) & 0x3fffn, 0xccn);
});

test("the metadata file gives the site, X and GitHub links flat and under extensions", async () => {
  const j = await GET().json();
  for (const at of [j, j.extensions]) {
    assert.equal(at.website, BRAND.url);
    assert.equal(at.twitter, BRAND.x);
    assert.equal(at.github, BRAND.github);
  }
  assert.equal(j.x, BRAND.x);
  assert.equal(j.image, `${BRAND.url}/brand/token.webp`);
});

test("the links in the token contract are the ones the site uses", () => {
  const source = readFileSync("contracts/src/KasstraToken.sol", "utf8");
  const value = (name: string) => source.match(new RegExp(`constant ${name} = "([^"]+)"`, "i"))?.[1];
  assert.deepEqual(["website", "twitter", "github", "logo", "metadata"].map(value), [BRAND.url, BRAND.x, BRAND.github, `${BRAND.url}/brand/token.webp`, `${BRAND.url}/token.json`]);
});
