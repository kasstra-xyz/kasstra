import "server-only";
import { createHash } from "node:crypto";

/*
 * The withdrawal tool as one file that runs without this site and without npm: scripts/withdraw.mts with its libraries. It is made
 * while the site is built (/kasstra-withdraw.mjs and /key are static), so it always knows the deployed factory. Not minified, so
 * that people can read it.
 */
export const TOOL_NAME = "kasstra-withdraw.mjs";

let made: Promise<{ text: string; sha256: string }> | null = null;
export function withdrawTool() {
  return (made ??= (async () => {
    const { build } = await import("esbuild");
    const r = await build({ entryPoints: ["scripts/withdraw.mts"], bundle: true, platform: "node", format: "esm", target: "node22", write: false, legalComments: "inline", charset: "ascii", tsconfig: "tsconfig.json", logLevel: "silent" });
    const text = r.outputFiles[0].text;
    return { text, sha256: createHash("sha256").update(text).digest("hex") };
  })());
}
