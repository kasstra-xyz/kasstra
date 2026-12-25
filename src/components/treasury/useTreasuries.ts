"use client";

import { useCallback, useEffect, useState } from "react";
import { factoryLive } from "@/config/contracts";
import { storageKey } from "@/config/storage";
import { explain, readTreasury, treasuriesOf, type TreasuryState } from "@/lib/client";
import { useLocalStore } from "@/components/wallet/useLocalStore";

/** The treasuries of the connected wallet, and the one on screen, read again every 15 seconds. */
export function useTreasuries(owner: string | null) {
  const [list, setList] = useState<{ owner: string; all: `0x${string}`[] } | null>(null);
  const [state, setState] = useState<TreasuryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, pick] = useLocalStore<string | null>(storageKey("treasury"), null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const all = list && list.owner === owner ? list.all : null;
  const current = all?.find((a) => a === saved) ?? all?.[all.length - 1] ?? null;

  useEffect(() => {
    if (!owner || !factoryLive) return;
    let on = true;
    treasuriesOf(owner).then(
      (x) => on && (setList({ owner, all: x }), setError(null)),
      (e) => on && setError(explain(e)),
    );
    return () => {
      on = false;
    };
  }, [owner, tick]);

  useEffect(() => {
    if (!current) return;
    let on = true;
    const load = () => {
      if (document.hidden) return;
      readTreasury(current).then(
        (x) => on && (setState(x), setError(null)),
        (e) => on && setError(explain(e)),
      );
    };
    load();
    const timer = setInterval(load, 15_000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [current, tick]);

  return { all, current, state: state && state.address === current ? state : null, error, refresh, pick };
}
