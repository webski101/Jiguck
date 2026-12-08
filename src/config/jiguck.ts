/**
 * Every threshold the labels depend on lives here, so the UI can print them
 * and a reader can see exactly how a label was decided. These are a starting
 * proposal, not a claim about what is "safe".
 */
export const CONFIG = {
  /** Stress amount = this share of the debt the token backs. */
  stressFraction: 0.25,

  /** GREEN: an instant exit takes the stress amount at this loss or less. */
  greenMaxLoss: 0.05,
  /** YELLOW: an instant exit takes it at up to this loss (or a queued exit covers it). */
  yellowMaxLoss: 0.15,

  /** Sale sizes (USD) quoted for the loss curve. The stress amount is quoted too. */
  curveSizesUsd: [1_000, 10_000, 100_000, 1_000_000, 5_000_000],
  /** Loss is measured against a quote of this size for the same token. */
  baselineSizeUsd: 1_000,

  /** A check older than this is stale and cannot support GREEN, YELLOW or RED. */
  maxCheckAgeMs: 6 * 60 * 60 * 1000,
  /** Quotes move a lot between samples, so a check needs at least this many. */
  minSamples: 2,
  /** Pause between Jupiter quote requests in the collector (free limits are tight). */
  quotePauseMs: 2_500,

  /** Reference prices that disagree by more than this are a conflict. */
  priceConflictTolerance: 0.05,
  /** A conflict makes the label UNKNOWN, because trade sizes cannot be trusted. */
  priceConflictMakesUnknown: true,

  /** Min USD of a token on Kamino to be listed. */
  minCollateralUsd: 10_000_000,

  /**
   * A token backs "its" market debt on its own only when it is at least this
   * share of the market's collateral value. Otherwise coverage is not attributable.
   */
  singleCollateralMinShare: 0.98,
  /** A market only counts as an exposure of a token when the token has at least this much USD supplied there. */
  minMarketExposureUsd: 100_000,

  /** Tokens shown in the separate "Liquid reserves" group, not the main list. */
  liquidReserveSymbols: ["SOL", "USDC", "USDG", "PYUSD"],
} as const;

export type Config = typeof CONFIG;
