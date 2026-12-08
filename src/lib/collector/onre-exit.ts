import { lossVsReference } from "@/lib/engine/loss";
import type { ExitCheck } from "@/lib/engine/types";
import type { CurvePoint } from "@/lib/snapshot";
import { OnreClient, ONRE_DOCS, type OnreState } from "@/lib/sources/onre";

export interface OnreMeasurement {
  check: ExitCheck;
  curve: CurvePoint[];
  state: OnreState | null;
  navPrice: number | null;
  /** Highest USDG proceeds seen on a scan of sizes; proceeds are not monotonic in size. */
  peak: { onycSold: number; proceedsUsd: number; navValueUsd: number } | null;
  error?: string;
}

/**
 * Measures the instant issuer exit (OnRe quote_swap_sell, simulated only).
 * Loss is measured against the issuer's own NAV value of the ONyc sold.
 */
export async function measureOnre(
  client: OnreClient,
  sizesUsd: readonly number[],
  stressUsd: number | null,
  samples: number,
  sampleGapMs: number,
  now: () => Date = () => new Date(),
): Promise<OnreMeasurement> {
  const sizes = [...new Set([...sizesUsd, ...(stressUsd ? [stressUsd] : [])])].sort((a, b) => a - b);
  const acc = new Map<number, { losses: number[]; noRoute: number }>(sizes.map((s) => [s, { losses: [], noRoute: 0 }]));
  const stressSamples: (number | null)[] = [];
  let state: OnreState | null = null;
  let nav: number | null = null;
  let peak: OnreMeasurement["peak"] = null;
  let lastError: string | undefined;
  let valid = 0;

  try {
    state = await client.readState();
  } catch (e) {
    lastError = e instanceof Error ? e.message : String(e);
  }

  for (let s = 0; s < samples; s++) {
    if (s > 0) await new Promise((r) => setTimeout(r, sampleGapMs));
    const probe = await client.quoteSell(1_000);
    if (!probe.ok) {
      lastError = probe.detail;
      continue;
    }
    nav = probe.navPrice;
    let stressLoss: number | null | undefined;
    for (const usd of sizes) {
      await client.pause();
      const onyc = usd / probe.navPrice;
      const q = await client.quoteSell(onyc);
      const a = acc.get(usd)!;
      if (q.ok) {
        const loss = lossVsReference(q.usdgOut, onyc * q.navPrice);
        if (loss !== null) a.losses.push(loss);
        if (usd === stressUsd) stressLoss = loss;
      } else if (q.reason === "insufficient_balance") {
        a.noRoute++;
        if (usd === stressUsd) stressLoss = null;
      } else if (q.reason === "invalid_amount") {
        // below the minimum sale size; not informative
      } else {
        lastError = q.detail;
      }
    }
    if (stressUsd !== null) {
      if (stressLoss === undefined) continue;
      stressSamples.push(stressLoss);
    }

    // Capacity scan once: proceeds first rise with size, then collapse as the curve's wall is reached.
    if (s === 0 && state) {
      for (const frac of [0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75]) {
        await client.pause();
        const usd = state.vaultUsdg * frac;
        const q = await client.quoteSell(usd / probe.navPrice);
        if (q.ok && (!peak || q.usdgOut > peak.proceedsUsd)) {
          peak = { onycSold: q.onycIn, proceedsUsd: q.usdgOut, navValueUsd: q.onycIn * q.navPrice };
        }
      }
    }
    valid++;
  }

  const curve: CurvePoint[] = sizes.map((size) => {
    const a = acc.get(size)!;
    return {
      sizeUsd: size,
      lossMin: a.losses.length ? Math.min(...a.losses) : null,
      lossMax: a.losses.length ? Math.max(...a.losses) : null,
      samples: a.losses.length + a.noRoute,
      noRoute: a.noRoute,
      isStress: size === stressUsd,
    };
  });

  const check: ExitCheck = {
    kind: "issuer_instant",
    status: valid > 0 ? "ok" : "failed",
    checkedAt: valid > 0 ? now().toISOString() : null,
    sampleCount: valid,
    stressLossSamples: stressSamples,
    sourceUrl: ONRE_DOCS,
    note:
      valid > 0
        ? "Quote from the OnRe program's quote_swap_sell, read by simulation. Quotes are not reservations, and whether any wallet may execute this route is not verified."
        : `OnRe quote failed: ${lastError ?? "unknown error"}`,
  };
  return { check, curve, state, navPrice: nav, peak, error: valid > 0 ? undefined : lastError };
}
