/**
 * Loss helpers. A "loss" is a fraction (0.05 = 5%), never negative in output:
 * a quote that beats the small-size quote by noise counts as 0.
 */

export interface Quote {
  /** USD value received (stablecoin out), already scaled by decimals. */
  outUsd: number;
  /** USD value sold, at the reference price used to size the trade. */
  sizeUsd: number;
}

/** Loss of a quote against a small baseline quote of the same token. */
export function lossVsBaseline(q: Quote, baseline: Quote): number | null {
  if (!isPositive(q.sizeUsd) || !isPositive(baseline.sizeUsd) || !isPositive(baseline.outUsd)) {
    return null;
  }
  if (!Number.isFinite(q.outUsd) || q.outUsd < 0) return null;
  const rate = q.outUsd / q.sizeUsd;
  const baseRate = baseline.outUsd / baseline.sizeUsd;
  return clamp01(1 - rate / baseRate);
}

/** Loss of a quote against a stated reference value (e.g. an issuer's NAV). */
export function lossVsReference(outUsd: number, referenceValueUsd: number): number | null {
  if (!isPositive(referenceValueUsd) || !Number.isFinite(outUsd) || outUsd < 0) return null;
  return clamp01(1 - outUsd / referenceValueUsd);
}

/** Gap between a quoted price and a reference price, as a signed fraction. */
export function priceGap(quotedPrice: number, referencePrice: number): number | null {
  if (!isPositive(quotedPrice) || !isPositive(referencePrice)) return null;
  return quotedPrice / referencePrice - 1;
}

/** Two reference prices conflict when they differ by more than the tolerance. */
export function pricesConflict(a: number, b: number, tolerance: number): boolean {
  if (!isPositive(a) || !isPositive(b)) return false;
  return Math.abs(a / b - 1) > tolerance;
}

export function range(values: number[]): { min: number; max: number } | null {
  if (values.length === 0) return null;
  return { min: Math.min(...values), max: Math.max(...values) };
}

function isPositive(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
