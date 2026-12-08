/**
 * Marinade (mSOL) instant-unstake pool, read from Solana mainnet.
 *
 * READ-ONLY: one getBalance call. No signing, no key, no transaction.
 * The pool's SOL leg is a PDA of the Marinade program, derived below with the seeds from the program's public source
 * (programs/marinade-finance/src/state/liq_pool.rs: SOL_LEG_SEED = "liq_sol"). Liquid unstake can pay out at most what this account holds.
 * The fee curve (3% max to 0.3% min by the pool's liquidity target) is not parsed here, so no loss is claimed for a sale the pool CAN take.
 */
import { Connection, PublicKey } from "@solana/web3.js";

export const MARINADE_PROGRAM = "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD";
export const MARINADE_STATE = "8szGkuLTAux9XMgZ2vtY39jVSowEcpBfFfD8hXSEqdGC";
export const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const MARINADE_SOURCE = "https://github.com/marinade-finance/liquid-staking-program";

export function solLegAddress(): PublicKey {
  return PublicKey.findProgramAddressSync([new PublicKey(MARINADE_STATE).toBuffer(), Buffer.from("liq_sol")], new PublicKey(MARINADE_PROGRAM))[0];
}

/** SOL (in lamports) currently held by the instant-unstake pool. */
export async function readSolLegLamports(rpcUrl: string): Promise<number> {
  return new Connection(rpcUrl, "confirmed").getBalance(solLegAddress());
}
