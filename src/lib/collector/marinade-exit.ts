import type { ExitCheck } from "@/lib/engine/types";
import type { CurvePoint } from "@/lib/snapshot";
import { MARINADE_SOURCE } from "@/lib/sources/marinade";

const LAMPORTS = 1e9;

export interface MarinadeMeasurement {
  check: ExitCheck;
  curve: CurvePoint[];
  /** Capacity read on each sample, in USD. */
  capacityUsd: number[];
  error?: string;
}

/**
 * Instant-unstake capacity for mSOL: how much SOL the pool holds, valued in USD.
 * A sale larger than the pool holds cannot be taken in full, which is recorded as "no route" for that size.
 * A sale the pool CAN take has no loss figure (the fee curve is not read), so those points stay "not measured".
 * If the stress amount fits in the pool, the exit is "unquantified" rather than guessed.
 */
export async function measureMarinade(
  readLamports: () => Promise<number>,
  solUsd: number | null,
  sizesUsd: readonly number[],
  stressUsd: number | null,
  samples: number,
  gapMs: number,
  now: () => Date = () => new Date(),
): Promise<MarinadeMeasurement> {
  const sizes = [...new Set([...sizesUsd, ...(stressUsd ? [stressUsd] : [])])].sort((a, b) => a - b);
  const capacityUsd: number[] = [];
  let lastError: string | undefined;
  if (solUsd === null || !(solUsd > 0)) lastError = "No SOL price to value the pool.";
  else {
    for (let s = 0; s < samples; s++) {
      if (s > 0) await new Promise((r) => setTimeout(r, gapMs));
      try {
        capacityUsd.push((await readLamports()) / LAMPORTS * solUsd);
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
    }
  }

  const valid = capacityUsd.length;
  const curve: CurvePoint[] = sizes.map((size) => {
    const over = capacityUsd.filter((c) => size > c).length;
    return { sizeUsd: size, lossMin: null, lossMax: null, samples: valid, noRoute: over, isStress: size === stressUsd };
  });

  // Every sample must say the stress amount does not fit; otherwise nothing is claimed.
  const stressFits = stressUsd !== null && capacityUsd.some((c) => stressUsd <= c);
  const status: ExitCheck["status"] = valid === 0 ? "failed" : stressUsd === null || stressFits ? "unquantified" : "ok";
  const check: ExitCheck = {
    kind: "issuer_instant",
    status,
    checkedAt: valid > 0 ? now().toISOString() : null,
    sampleCount: valid,
    stressLossSamples: status === "ok" ? capacityUsd.map(() => null) : [],
    sourceUrl: MARINADE_SOURCE,
    note:
      valid === 0
        ? `Marinade pool read failed: ${lastError ?? "unknown error"}`
        : status === "ok"
          ? "Read from the SOL held by Marinade's instant-unstake pool on Solana. Liquid unstake cannot pay out more than the pool holds."
          : "The pool could take the stress amount, but its fee curve is not read here, so the loss is not stated.",
  };
  return { check, curve, capacityUsd, error: valid > 0 ? undefined : lastError };
}
