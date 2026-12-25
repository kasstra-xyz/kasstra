"use client";

import { useState } from "react";
import { BRAND, TOKEN } from "@/config/brand";
import { CheckIcon, CopyIcon } from "@/components/site/Icons";

export function CaStrip() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ca" data-testid="ca">
      <span className="k">CA</span>
      <span className="v">{TOKEN.isLive ? BRAND.ca : `${BRAND.symbol} has no contract address yet`}</span>
      <button
        type="button"
        disabled={!TOKEN.isLive}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(BRAND.ca);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {
            // Clipboard refused; the address stays readable.
          }
        }}
      >
        {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />} {TOKEN.isLive ? (copied ? "Copied" : "Copy") : "TBA"}
      </button>
    </div>
  );
}
