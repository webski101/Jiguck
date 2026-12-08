import { CONFIG } from "@/config/jiguck";
import { lossVsBaseline } from "@/lib/engine/loss";
import type { CheckStatus } from "@/lib/engine/types";
import type { CurvePoint } from "@/lib/snapshot";
import { quoteToUsdc, type JupQuote } from "@/lib/sources/jupiter";

export type QuoteFn = (mint: string, amountRaw: bigint) => Promise<JupQuote>;

export interface MarketMeasureInput {
  mint: string;
  decimals: number;
  /** USD price used only to turn a USD size into a token amount. */
  sizingPrice: number;
  sizesUsd: readonly number[];
  /** null when the debt is not attributable: the curve is still measured. */
  stressUsd: number | null;
  samples: number;
  pauseMs: number;
  quote?: QuoteFn;
  sleep?: (ms: number) => Promise<void>;
}

export interface MarketMeasurement {
  status: CheckStatus;
  curve: CurvePoint[];
  /** One entry per valid sample: loss at the stress amount, or null if it could not be sold. */
  stressSamples: (number | null)[];
  routeLabels: string[];
  validSamples: number;
  error?: string;
}

export function tokenAmount(sizeUsd: number, price: number, decimals: number): bigint {
  return BigInt(Math.max(1, Math.round((sizeUsd / price) * 10 ** decimals)));
}

export async function measureMarket(input: MarketMeasureInput): Promise<MarketMeasurement> {
  const quote = input.quote ?? quoteToUsdc;
  const sleep = input.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = CONFIG.baselineSizeUsd;

  const sizes = [...new Set([...input.sizesUsd, ...(input.stressUsd ? [input.stressUsd] : [])])]
    .filter((s) => s > base)
    .sort((a, b) => a - b);

  type PointAcc = { losses: number[]; noRoute: number };
  const acc = new Map<number, PointAcc>(sizes.map((s) => [s, { losses: [], noRoute: 0 }]));
  const stressSamples: (number | null)[] = [];
  const labels = new Set<string>();
  let valid = 0;
  let lastError: string | undefined;

  const q = async (usd: number) => {
    const r = await quote(input.mint, tokenAmount(usd, input.sizingPrice, input.decimals));
    await sleep(input.pauseMs);
    return r;
  };

  for (let s = 0; s < input.samples; s++) {
    const b = await q(base);
    if (!b.ok && b.reason === "error") {
      lastError = b.detail;
      continue; // cannot measure this sample
    }
    if (b.ok) b.routeLabels.forEach((l) => labels.add(l));

    let stressLoss: number | null | undefined;
    let errored = false;
    for (const size of sizes) {
      const a = acc.get(size)!;
      if (!b.ok) {
        // No route even at the baseline size: nothing sells.
        a.noRoute++;
        if (size === input.stressUsd) stressLoss = null;
        continue;
      }
      const r = await q(size);
      if (r.ok) {
        const loss = lossVsBaseline(
          { outUsd: r.outUsdc, sizeUsd: size },
          { outUsd: b.outUsdc, sizeUsd: base },
        );
        if (loss !== null) a.losses.push(loss);
        if (size === input.stressUsd) stressLoss = loss;
        r.routeLabels.forEach((l) => labels.add(l));
      } else if (r.reason === "no_route") {
        a.noRoute++;
        if (size === input.stressUsd) stressLoss = null;
      } else {
        lastError = r.detail;
        if (size === input.stressUsd) errored = true;
      }
    }
    if (input.stressUsd !== null) {
      if (errored || stressLoss === undefined) continue; // stress point not determinable
      stressSamples.push(stressLoss);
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
      isStress: size === input.stressUsd,
    };
  });

  return {
    status: valid > 0 ? "ok" : "failed",
    curve,
    stressSamples,
    routeLabels: [...labels],
    validSamples: valid,
    error: valid > 0 ? undefined : lastError ?? "no valid samples",
  };
}
