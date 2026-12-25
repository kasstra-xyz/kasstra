import { LIMITS } from "@/config/contracts";

/* Shared wording, so pages, llms.txt and the README say the same thing. */

export const STATUS_LINE = "Experimental. No independent review yet. Small deposit cap.";

/** How money can be lost for good. Shown wherever a page takes money. */
export const LOSS: { title: string; text: string }[] = [
  {
    title: "Lose either owner key and the ETH is stuck for good",
    text: "A withdrawal needs your wallet and your post-quantum key. If you lose the wallet, or the key file, or the password of that file, nobody can withdraw. There is no recovery path, and we cannot help.",
  },
  {
    title: "If your wallet is stolen, withdraw at once",
    text: "The thief cannot withdraw without your key file and its password. But the wallet of a treasury can never be replaced. The thief can freeze your agents, revoke allowances, and keep taking the ETH your wallet needs for gas, so that every withdrawal becomes a race.",
  },
  {
    title: "Without this website you need our withdrawal tool",
    text: "Common wallets cannot make the second signature. This website does it, and so does the withdrawal tool on the key page, which works without us. Save the tool next to your key file before you deposit. It needs Node.js 22 and a terminal. If the website is gone and you have no copy of the tool, you will in practice not get your ETH out.",
  },
  {
    title: "Someone who has both keys can take everything",
    text: "Malware on the device where you use both can sign for you. Keep the backup file and its password in different places.",
  },
  {
    title: "If an agent key is stolen, its limits are all that hold",
    text: "The thief can pay only the recipient you set, up to the total you set, until the end date or until you freeze or revoke. If the agent also controls the recipient, treat the whole allowance as spent.",
  },
  {
    title: "The contracts may have a mistake in them",
    text: "They were tested by the people who wrote them and have not been reviewed by anyone else. They cannot be changed or paused after deployment, so a mistake cannot be repaired.",
  },
];

export const SMALL_FACTS = {
  cap: `${LIMITS.depositCapEth} ETH`,
  capLong: `A deposit that would lift the balance above ${LIMITS.depositCapEth} ETH is refused by the contract.`,
};

/** Who can do what, exactly as the contract enforces it. */
export const POWERS: { who: string; can: string; cannot: string }[] = [
  { who: "Your wallet and your post-quantum key together", can: "Open the treasury for deposits, withdraw, add an allowance, lift a freeze, send out a token that arrived by mistake.", cannot: "Change an allowance after it is set. Raise the deposit cap." },
  { who: "Your wallet alone", can: "Freeze all agents. Revoke an allowance.", cannot: "Withdraw. Add an allowance. Lift a freeze. Be replaced by another wallet." },
  { who: "Your post-quantum key alone", can: "Nothing.", cannot: "Everything above: the contract also wants a transaction sent by your wallet." },
  { who: "An agent wallet", can: "Pay the one recipient of its allowance, inside every limit.", cannot: "Pay anyone else, go over a limit, or spend while frozen, revoked or expired." },
  { who: "KASSTRA (the team)", can: "Nothing in your treasury.", cannot: "Freeze, move, upgrade, pause or recover anything. The contracts have no admin." },
  { who: "Anyone", can: "Deposit up to the cap. Read everything: balances, limits and history are public.", cannot: "Take anything out." },
];
