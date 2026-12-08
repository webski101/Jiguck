import { CONFIG, type Config } from "@/config/jiguck";
import type {
  Assessment,
  ExitCheck,
  ExitKind,
  ExitSummary,
  Reason,
  TokenInput,
} from "./types";

const KINDS: ExitKind[] = ["market", "issuer_instant", "issuer_queued"];

/**
 * Reduce one exit check to what the label needs. A check that is stale, has
 * too few samples, or whose samples disagree about whether the amount can be
 * sold at all is NOT treated as a measurement.
 */
export function summarizeExit(
  check: ExitCheck,
  now: Date,
  config: Config = CONFIG,
): ExitSummary {
  const base = { kind: check.kind, minLoss: null, maxLoss: null, fillsStress: null };

  if (check.status !== "ok") {
    return { ...base, status: check.status };
  }

  const checkedMs = check.checkedAt ? Date.parse(check.checkedAt) : NaN;
  if (!Number.isFinite(checkedMs) || now.getTime() - checkedMs > config.maxCheckAgeMs) {
    return { ...base, status: "stale" };
  }

  const samples = check.stressLossSamples;
  if (samples.length < config.minSamples) {
    return { ...base, status: "too_few_samples" };
  }

  const losses = samples.filter((s): s is number => s !== null && Number.isFinite(s));
  const noRoute = samples.length - losses.length;

  if (noRoute > 0 && losses.length > 0) {
    // Some samples filled the amount and some did not: quotes are flapping.
    return {
      ...base,
      status: "inconsistent",
      minLoss: Math.min(...losses),
      maxLoss: Math.max(...losses),
    };
  }
  if (losses.length === 0) {
    return { ...base, status: "ok", fillsStress: false };
  }
  return {
    kind: check.kind,
    status: "ok",
    minLoss: Math.min(...losses),
    maxLoss: Math.max(...losses),
    fillsStress: true,
  };
}

/** An exit is resolved when we know whether it covers the stress amount. */
function isResolved(s: ExitSummary): boolean {
  return s.status === "not_applicable" || (s.status === "ok" && s.fillsStress !== null);
}

const UNRESOLVED_TEXT: Record<string, string> = {
  not_checked: "not checked yet",
  failed: "the source failed",
  stale: "the last check is too old",
  unquantified: "it exists, but its limits or delay are not published",
  too_few_samples: "too few samples",
  inconsistent: "quotes disagree about whether the amount can be taken",
};

export function assessToken(input: TokenInput, config: Config = CONFIG): Assessment {
  const exits = {
    market: summarizeExit(input.market, input.now, config),
    issuer_instant: summarizeExit(input.issuerInstant, input.now, config),
    issuer_queued: summarizeExit(input.issuerQueued, input.now, config),
  } satisfies Record<ExitKind, ExitSummary>;

  const stressUsd =
    input.stress.attributedDebtUsd !== null && input.stress.method !== "not_attributable"
      ? input.stress.attributedDebtUsd * config.stressFraction
      : null;
  const bounded = stressUsd !== null && input.stress.method === "upper_bound";

  // Of the instant exits that took the full amount, the better one. Never summed.
  const filling = (["market", "issuer_instant"] as const)
    .map((k) => exits[k])
    .filter((s) => s.status === "ok" && s.fillsStress === true && s.maxLoss !== null);
  const best = filling.sort((a, b) => (a.maxLoss as number) - (b.maxLoss as number))[0];
  const bestInstant = best ? { kind: best.kind, maxLoss: best.maxLoss as number } : null;

  const result = (label: Assessment["label"], reasons: Reason[]): Assessment => ({
    label,
    stressUsd,
    bounded,
    reasons,
    exits,
    bestInstant,
  });
  const boundReason: Reason = { code: "bound_covers", detail: BOUND_COVERS_TEXT };

  // 1. Without a stress amount or a trustworthy price there is nothing to judge.
  if (stressUsd === null) {
    return result("UNKNOWN", [
      {
        code: "not_attributable",
        detail:
          "This market backs its debt with several collateral types, so the debt cannot be assigned to this token.",
      },
    ]);
  }
  if (input.referencePrice.status === "missing") {
    return result("UNKNOWN", [
      {
        code: "reference_price_missing",
        detail: input.referencePrice.note ?? "No CoinGecko reference price for this token.",
      },
    ]);
  }
  if (input.referencePrice.status === "conflict" && config.priceConflictMakesUnknown) {
    return result("UNKNOWN", [
      {
        code: "reference_price_conflict",
        detail:
          input.referencePrice.note ?? "Price sources disagree, so trade sizes cannot be trusted.",
      },
    ]);
  }

  // 2. A verified instant exit decides GREEN or YELLOW. Unresolved exits can
  //    only make a label worse, never better, so they do not block this.
  if (bestInstant && bestInstant.maxLoss <= config.greenMaxLoss) {
    return result("GREEN", [
      {
        code: "instant_green",
        kind: bestInstant.kind,
        detail: `An instant exit took the stress amount at ${pct(bestInstant.maxLoss)} loss or less.`,
      },
      ...(bounded ? [boundReason] : []),
    ]);
  }
  if (bestInstant && bestInstant.maxLoss <= config.yellowMaxLoss) {
    return result("YELLOW", [
      {
        code: "instant_yellow",
        kind: bestInstant.kind,
        detail: `The best instant exit took the stress amount at up to ${pct(bestInstant.maxLoss)} loss.`,
      },
      ...(bounded ? [boundReason] : []),
    ]);
  }
  const queued = exits.issuer_queued;
  if (queued.status === "ok" && queued.fillsStress === true) {
    return result("YELLOW", [
      {
        code: "queued_covers",
        kind: "issuer_queued",
        detail: "Only a queued redemption covers the stress amount.",
      },
      ...(bounded ? [boundReason] : []),
    ]);
  }

  // 3. Nothing covers it. RED only if every exit type was actually resolved.
  const unresolved = KINDS.filter((k) => !isResolved(exits[k]));
  if (unresolved.length > 0) {
    return result(
      "UNKNOWN",
      unresolved.map((k) => ({
        code: exits[k].status === "too_few_samples"
          ? ("too_few_samples" as const)
          : exits[k].status === "inconsistent"
            ? ("exit_inconsistent" as const)
            : ("exit_unresolved" as const),
        kind: k,
        detail: `${EXIT_NAME[k]}: ${UNRESOLVED_TEXT[exits[k].status] ?? exits[k].status}.`,
      })),
    );
  }
  if (bounded) {
    // The stress amount is a ceiling. Failing at the ceiling says nothing about the real, smaller debt.
    return result("UNKNOWN", [
      {
        code: "bound_not_covered",
        detail: BOUND_NOT_COVERED_TEXT,
      },
    ]);
  }
  return result("RED", [
    {
      code: "no_exit_covers",
      detail: "Every exit type was checked and none took the stress amount within the thresholds.",
    },
  ]);
}

export const BOUND_COVERS_TEXT =
  "Covered even if this token backed the most debt it could possibly back in a shared market. The debt it actually backs cannot be attributed.";
export const BOUND_NOT_COVERED_TEXT =
  "The maximum possible stress amount was not covered, but the debt this token actually backs cannot be attributed and may be much smaller, so this is not shown as red.";

export const EXIT_NAME: Record<ExitKind, string> = {
  market: "Market (Jupiter)",
  issuer_instant: "Issuer, instant",
  issuer_queued: "Issuer, queued",
};

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}
