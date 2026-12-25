"use client";

import { useEffect, useState } from "react";

/** How many treasuries the factory has created, read from the chain through /api/proof. Says so when there is no answer. */
export function TreasuryCount() {
  const [n, setN] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    fetch("/api/proof")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => on && setN(Number.isSafeInteger(p?.factory?.treasuries) ? p.factory.treasuries : null), () => on && setN(null));
    return () => {
      on = false;
    };
  }, []);
  return <span data-testid="treasury-count">Treasuries on the chain: {n === undefined ? "reading" : n === null ? "not answered" : n === 0 ? "none yet" : n}.</span>;
}
