import { PublicKey } from "@solana/web3.js";

/** True for a well-formed Solana address (base58, 32 bytes). Says nothing about whether it holds anything. */
export function isSolanaAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  try {
    return new PublicKey(s).toBytes().length === 32;
  } catch {
    return false;
  }
}
