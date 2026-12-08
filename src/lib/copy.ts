import { CONFIG } from "@/config/jiguck";
import type { Label } from "@/lib/engine/types";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Shown on the overview, token and wallet pages. */
export const COVERAGE_BANNER = "Kamino only for now. More lenders coming.";

/** Shown next to every label. */
export const COVERAGE_LABEL_NOTE =
  "Other lenders may accept the same token, so total selling pressure could be higher than shown.";

export const WALLET_COVERAGE_NOTE =
  "Deposits with other lenders are not shown yet. Finding no Kamino position does not mean this wallet has no lending exposure.";

export const BOUND_NOTE =
  "This market backs its debt with several collateral types, so the debt behind this token cannot be attributed. The label uses the most it could possibly back, and says so.";

export const QUOTE_NOTE =
  "A quote is an estimate at one moment. It can change within minutes.";

export const LABEL_TITLE: Record<Label, string> = {
  GREEN: "Instant exit available",
  YELLOW: "Costly or slow exit",
  RED: "No exit covers it",
  UNKNOWN: "Not enough data",
};

/** Plain-language definitions, built from the config so they can never drift from it. */
export const LABEL_DEFINITION: Record<Label, string> = {
  GREEN: `An instant exit (market or issuer) takes the stress amount at ${pct(CONFIG.greenMaxLoss)} loss or less.`,
  YELLOW: `An instant exit takes it only at up to ${pct(CONFIG.yellowMaxLoss)} loss, or only a queued redemption covers it.`,
  RED: "Every exit type was checked and none covers the stress amount within these limits.",
  UNKNOWN:
    "At least one source was not checked, failed, or is out of date, and could change the answer. Missing data is never shown as green or red.",
};

export const STRESS_EXPLANATION = `The stress amount is ${pct(CONFIG.stressFraction)} of the debt the token backs. It is a starting assumption, not a forecast.`;

export const EXIT_EXPLANATION = {
  market: "Sell now on Solana through Jupiter, to USDC.",
  issuer_instant:
    "Sell now to the company that issued the token, where it offers a quote that can be executed.",
  issuer_queued:
    "Ask the issuer to redeem and wait. Limits and delays are shown with a source link.",
  note: "Market and issuer capacity are never added together, because routes can overlap. Jiguck uses the better one and shows both.",
} as const;

/** Wording that must never appear in the product. */
export const BANNED_WORDS = ["unsellable", "insolvent", "unsafe"] as const;
