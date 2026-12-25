import type { NextConfig } from "next";

/*
 * Content-Security-Policy. connect-src lists every host the browser talks to: this site (the /api relay), the Robinhood Chain
 * RPCs used as read fallbacks, and the configured one (also a localhost RPC for local end-to-end builds). Next.js inline
 * bootstrap scripts need 'unsafe-inline' without a nonce setup (a nonce would make every page dynamic). Browser wallets inject
 * from their extension, which a page CSP does not block, and hand over their icons as data: images. Nothing is framed.
 */
const origin = (u?: string) => {
  try {
    return u ? new URL(u).origin : "";
  } catch {
    return "";
  }
};

const connect = [
  "'self'",
  "https://rpc.mainnet.chain.robinhood.com",
  "https://robinhood-rpc.publicnode.com",
  origin(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL),
]
  .filter((v, i, all) => v && all.indexOf(v) === i)
  .join(" ");

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${connect}`,
  "frame-src 'none'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Next writes agent instruction files at the repo root unless this is off.
  // The public repository carries no Markdown but its README.
  agentRules: false,
  // Put metadata in <head> for every client, so titles, canonicals and share
  // cards are in the first HTML any crawler or link previewer reads.
  htmlLimitedBots: /.*/,
  // Self-contained server for the Docker image.
  output: "standalone",
  // Lets a second build (local end-to-end tests) live next to the production one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The forge tests are not part of the site bundle, and esbuild only runs while the site is built (src/lib/server/withdraw-tool.ts).
  serverExternalPackages: ["esbuild"],
  outputFileTracingExcludes: { "*": ["contracts/**", "node_modules/esbuild/**", "node_modules/@esbuild/**"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
