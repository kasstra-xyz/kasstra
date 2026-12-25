"use client";

import { useSyncExternalStore } from "react";
import { isAddress } from "@/config/brand";

const none = () => () => {};
const read = () => {
  const t = new URLSearchParams(location.search).get("t");
  return isAddress(t) ? t : "";
};

/** The treasury named in the address bar as ?t=0x…, or "". */
export const useTreasuryParam = () => useSyncExternalStore(none, read, () => "");
