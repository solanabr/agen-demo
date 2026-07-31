import { PublicKey } from "@solana/web3.js";

// SECURITY: no hardcoded API keys in committable source. The real RPC (with any
// key) comes from VITE_RPC_URL in the gitignored .env.local; the fallback is the
// keyless public devnet endpoint.
export const RPC_URL: string =
  import.meta.env.VITE_RPC_URL ?? "https://api.devnet.solana.com";

export const PROGRAM_ID = new PublicKey(
  "3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi",
);

export const CLUSTER = "devnet";

export const TOKEN_DECIMALS = 6;

export const TEST_MINT_STORAGE_KEY = "agen.testMint";

export const explorerTx = (sig: string): string =>
  `https://explorer.solana.com/tx/${sig}?cluster=${CLUSTER}`;

export const explorerAddr = (addr: string): string =>
  `https://explorer.solana.com/address/${addr}?cluster=${CLUSTER}`;
