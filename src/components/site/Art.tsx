import type { ART } from "@/config/assets";

type Slot = (typeof ART)[keyof typeof ART];

/** An image slot from src/config/assets.ts. */
export const Art = ({ slot, eager = false }: { slot: Slot; eager?: boolean }) => (
  <img src={slot.src} alt={slot.alt} width={slot.width} height={slot.height} loading={eager ? "eager" : "lazy"} decoding="async" />
);
