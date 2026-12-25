import { formatEther, parseEther } from "viem";

/** Wei as ETH, exact, trailing zeros dropped. */
export const eth = (wei: bigint) => formatEther(wei);

/** ETH typed by a person, to wei. Null when it is not a plain positive decimal with at most 18 places. */
export function parseEth(text: string): bigint | null {
  const t = text.trim();
  if (!/^\d{1,9}(\.\d{1,18})?$/.test(t)) return null;
  const v = parseEther(t);
  return v > 0n ? v : null;
}

export const utc = (sec: number | bigint) => `${new Date(Number(sec) * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC`;

/** Seconds as "3 days", "12 hours", "1 hour". Whole units only, otherwise the next smaller unit. */
export function span(sec: number): string {
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (sec % 86_400 === 0) return unit(sec / 86_400, "day");
  if (sec % 3_600 === 0) return unit(sec / 3_600, "hour");
  if (sec % 60 === 0) return unit(sec / 60, "minute");
  return unit(sec, "second");
}

/** Time left, rounded down, for display next to an expiry. */
export function left(sec: number): string {
  if (sec <= 0) return "ended";
  if (sec >= 172_800) return `${Math.floor(sec / 86_400)} days left`;
  if (sec >= 7_200) return `${Math.floor(sec / 3_600)} hours left`;
  return `${Math.max(1, Math.floor(sec / 60))} min left`;
}
