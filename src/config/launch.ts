import { isAddress } from "@/config/brand";

/*
 * The $KASSTRA launch on Uniswap v4: one ETH/KASSTRA pool, 3% of the ETH side of every trade taken by the hook KasstraToll, liquidity
 * position minted to the burn address. Launched on 25 December 2026.
 */
export const LAUNCHED = {
  launch: "0x536F8534F348b854c2ef619B85d6aD692B5bC769",
  toll: "0x501642caee55C2BbCF6dDd98f7D200f2eEC680cC",
  tx: "0x68bbfed95b041da37c5db4e7a54bdaf0da75f08dafece1d55a32d7386341ff79",
  block: 146434259,
  positionId: 4583519,
  firstBuyTokens: "15,915,182",
  firstBuyPercent: "1.59%",
};
export const isLaunched = () => isAddress(LAUNCHED.toll);

export const POOL_MANAGER = "0x8366a39CC670B4001A1121B8F6A443A643e40951";
/** Receives the 3%. Written into KasstraToll at the launch and fixed from then on. */
export const RECEIVER = "0x170D60d4E695FF3BEB91a448B5aac06A5ADC375D";
export const BURN = "0x000000000000000000000000000000000000dEaD";
export const TOLL_PERCENT = 3;
export const OPENING_ETH = "2.9989";
export const FIRST_BUY_ETH = "0.05";

/** The wallet that launched and made the first buy. */
export const DEV_WALLET = "0x71D9F1Ff971a6E7145137214A95aaa62e8f298cc";
