import { describe, expect, it } from "vitest";
import { measureMarket, tokenAmount, type QuoteFn } from "@/lib/collector/market";

const noSleep = async () => {};
const base = { mint: "M", decimals: 6, sizingPrice: 1, pauseMs: 0, sleep: noSleep, samples: 2 };

/** A fake Jupiter: out = size * rate(size). Amounts arrive in token base units (price 1, 6 decimals). */
const fake = (rate: (usd: number) => number | "no_route" | "error"): QuoteFn =>
  async (_m, raw) => {
    const usd = Number(raw) / 1e6;
    const r = rate(usd);
    if (r === "no_route") return { ok: false, reason: "no_route" };
    if (r === "error") return { ok: false, reason: "error", detail: "boom" };
    return { ok: true, outUsdc: usd * r, routeLabels: ["Fake"], priceImpactPct: null };
  };

describe("tokenAmount", () => {
  it("converts USD to base units at the sizing price", () => {
    expect(tokenAmount(1_000, 2, 9)).toBe(500_000_000_000n);
    expect(tokenAmount(1, 47_500, 8)).toBe(2105n);
  });
});

describe("measureMarket", () => {
  it("measures loss against the $1k quote", async () => {
    const r = await measureMarket({
      ...base,
      sizesUsd: [1_000, 100_000, 1_000_000],
      stressUsd: 1_000_000,
      quote: fake((usd) => (usd >= 1_000_000 ? 0.5 : 1)),
    });
    expect(r.status).toBe("ok");
    expect(r.stressSamples).toEqual([0.5, 0.5]);
    const stress = r.curve.find((c) => c.isStress)!;
    expect(stress.lossMax).toBeCloseTo(0.5, 10);
    expect(r.curve.find((c) => c.sizeUsd === 100_000)!.lossMax).toBeCloseTo(0, 10);
  });

  it("records no route as null, not as a loss", async () => {
    const r = await measureMarket({
      ...base,
      sizesUsd: [1_000, 5_000_000],
      stressUsd: 5_000_000,
      quote: fake((usd) => (usd > 1_000_000 ? "no_route" : 1)),
    });
    expect(r.stressSamples).toEqual([null, null]);
    expect(r.curve[0].noRoute).toBe(2);
    expect(r.curve[0].lossMax).toBeNull();
  });

  it("no route even at $1k means nothing sells at any size", async () => {
    const r = await measureMarket({
      ...base,
      sizesUsd: [1_000, 100_000],
      stressUsd: 100_000,
      quote: fake(() => "no_route"),
    });
    expect(r.status).toBe("ok");
    expect(r.stressSamples).toEqual([null, null]);
  });

  it("an error at the stress size drops that sample, it is not read as no route", async () => {
    let n = 0;
    const r = await measureMarket({
      ...base,
      sizesUsd: [1_000, 1_000_000],
      stressUsd: 1_000_000,
      quote: async (m, raw) => {
        const usd = Number(raw) / 1e6;
        if (usd === 1_000_000 && n++ === 0) return { ok: false, reason: "error", detail: "429" };
        return { ok: true, outUsdc: usd, routeLabels: [], priceImpactPct: null };
      },
    });
    expect(r.stressSamples.length).toBe(1);
    expect(r.validSamples).toBe(1);
  });

  it("all samples failing gives status failed with the error", async () => {
    const r = await measureMarket({ ...base, sizesUsd: [1_000, 1_000_000], stressUsd: 1_000_000, quote: fake(() => "error") });
    expect(r.status).toBe("failed");
    expect(r.error).toBe("boom");
  });

  it("measures the curve even when there is no stress amount", async () => {
    const r = await measureMarket({ ...base, sizesUsd: [1_000, 100_000], stressUsd: null, quote: fake(() => 1) });
    expect(r.status).toBe("ok");
    expect(r.stressSamples).toEqual([]);
    expect(r.curve.length).toBe(1);
  });
});
