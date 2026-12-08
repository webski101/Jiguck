export type ExitKind = "market" | "issuer_instant" | "issuer_queued";

export type Label = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

/**
 * - ok:            measured, with samples
 * - not_checked:   we have not looked
 * - failed:        we looked and the source errored
 * - stale:         the last good check is too old
 * - unquantified:  the exit exists but its limits or delay are not published
 *                  or not machine-readable (never counts as covering)
 * - not_applicable: checked, and this token has no such exit
 */
export type CheckStatus =
  | "ok"
  | "not_checked"
  | "failed"
  | "stale"
  | "unquantified"
  | "not_applicable";

export interface ExitCheck {
  kind: ExitKind;
  status: CheckStatus;
  /** ISO time of the last successful measurement, if any. */
  checkedAt: string | null;
  /** Number of independent samples behind the numbers below. */
  sampleCount: number;
  /**
   * Loss at the stress amount, one entry per sample. `null` means that sample
   * found no route or the exit could not take the full amount.
   */
  stressLossSamples: (number | null)[];
  /** Where a person can read about this exit. */
  sourceUrl?: string;
  note?: string;
}

export type AttributionMethod =
  | "positions" // computed from individual positions
  | "single_collateral_market" // the token is almost all of the market's collateral
  | "upper_bound" // debt not attributable; this is the most the token could possibly back
  | "not_attributable";

export interface Stress {
  /**
   * Debt this token backs, in USD, or null when it cannot be attributed. With
   * method "upper_bound" it is the MOST the token could back, never an estimate
   * of what it does back.
   */
  attributedDebtUsd: number | null;
  method: AttributionMethod;
}

export type ReferencePriceStatus = "ok" | "missing" | "conflict";

export interface TokenInput {
  now: Date;
  stress: Stress;
  referencePrice: { status: ReferencePriceStatus; note?: string };
  market: ExitCheck;
  issuerInstant: ExitCheck;
  issuerQueued: ExitCheck;
}

export type ReasonCode =
  | "not_attributable"
  | "reference_price_missing"
  | "reference_price_conflict"
  | "exit_unresolved"
  | "exit_inconsistent"
  | "too_few_samples"
  | "instant_green"
  | "instant_yellow"
  | "queued_covers"
  | "no_exit_covers"
  | "bound_covers"
  | "bound_not_covered";

export interface Reason {
  code: ReasonCode;
  kind?: ExitKind;
  detail: string;
}

export interface ExitSummary {
  kind: ExitKind;
  /** Effective status after staleness and sample-count rules. */
  status: CheckStatus | "too_few_samples" | "inconsistent";
  minLoss: number | null;
  maxLoss: number | null;
  /** true: every sample took the amount; false: none did; null: unknown or mixed. */
  fillsStress: boolean | null;
}

export interface Assessment {
  label: Label;
  stressUsd: number | null;
  /** True when the stress amount is a worst-case bound, not the attributed debt. */
  bounded: boolean;
  reasons: Reason[];
  exits: Record<ExitKind, ExitSummary>;
  /**
   * The better of the instant exits that fill the stress amount. Capacities
   * are never added together, because routes can overlap.
   */
  bestInstant: { kind: ExitKind; maxLoss: number } | null;
}
