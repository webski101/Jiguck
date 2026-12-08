import "server-only";
import { KaminoAdapter } from "@/lib/lenders/kamino";
import type { WalletResult } from "@/lib/lenders/types";

export type WalletLookup = { ok: true; result: WalletResult; readAt: string } | { ok: false; error: string };

const TTL_MS = 60_000;
const TIMEOUT_MS = 40_000;
const cache = new Map<string, { at: number; value: WalletLookup }>();

/**
 * Reads one wallet's Kamino positions, live. Wallet reads cannot be collected ahead of time, so this is
 * the one place a visitor triggers a request: to Kamino's public API only, never to Jupiter. Results are
 * kept for a minute so repeat views and refreshes do not repeat the sweep. Failures are never kept.
 */
export async function loadWallet(address: string): Promise<WalletLookup> {
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const result = await Promise.race([
      new KaminoAdapter().getWalletPositions(address),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timed out")), TIMEOUT_MS)),
    ]);
    const value: WalletLookup = { ok: true, result, readAt: new Date().toISOString() };
    if (cache.size > 200) cache.clear();
    cache.set(address, { at: Date.now(), value });
    return value;
  } catch (e) {
    return { ok: false, error: `Kamino could not be read: ${e instanceof Error ? e.message : "unknown error"}.` };
  }
}
