import { describe, expect, it } from "vitest";
import {
  lossVsBaseline,
  lossVsReference,
  priceGap,
  pricesConflict,
  range,
} from "@/lib/engine/loss";

describe("lossVsBaseline", () => {
  const baseline = { sizeUsd: 1_000, outUsd: 1_000 };

  it("is zero when the large quote matches the baseline rate", () => {
    expect(lossVsBaseline({ sizeUsd: 1_000_000, outUsd: 1_000_000 }, baseline)).toBeCloseTo(0, 10);
  });

  it("measures the rate lost against the baseline, not against 1:1", () => {
    // baseline already gives 0.9 per dollar; selling at 0.45 per dollar loses 50%
    const b = { sizeUsd: 1_000, outUsd: 900 };
    expect(lossVsBaseline({ sizeUsd: 1_000_000, outUsd: 450_000 }, b)).toBeCloseTo(0.5, 10);
  });

  it("reproduces the ONyc-style 45% sample", () => {
    expect(lossVsBaseline({ sizeUsd: 1_000_000, outUsd: 551_000 }, baseline)).toBeCloseTo(0.449, 3);
  });

  it("never returns a negative loss", () => {
    expect(lossVsBaseline({ sizeUsd: 100_000, outUsd: 100_300 }, baseline)).toBe(0);
  });

  it("caps at 100%", () => {
    expect(lossVsBaseline({ sizeUsd: 1_000_000, outUsd: 0 }, baseline)).toBe(1);
  });

  it("returns null instead of guessing on bad input", () => {
    expect(lossVsBaseline({ sizeUsd: 0, outUsd: 1 }, baseline)).toBeNull();
    expect(lossVsBaseline({ sizeUsd: 1, outUsd: -1 }, baseline)).toBeNull();
    expect(lossVsBaseline({ sizeUsd: 1, outUsd: NaN }, baseline)).toBeNull();
    expect(lossVsBaseline({ sizeUsd: 1_000, outUsd: 5 }, { sizeUsd: 1_000, outUsd: 0 })).toBeNull();
    expect(lossVsBaseline({ sizeUsd: 1_000, outUsd: 5 }, { sizeUsd: 0, outUsd: 5 })).toBeNull();
  });
});

describe("lossVsReference", () => {
  it("matches the measured OnRe quote: 1M ONyc at NAV 1.173854503", () => {
    expect(lossVsReference(886_070, 1_000_000 * 1.173854503)).toBeCloseTo(0.2452, 3);
  });
  it("is null without a usable reference", () => {
    expect(lossVsReference(1, 0)).toBeNull();
    expect(lossVsReference(-1, 10)).toBeNull();
  });
});

describe("price cross-checks", () => {
  it("flags the CoinGecko dSOL conflict seen on 8 Dec (128.92 vs 68.05)", () => {
    expect(pricesConflict(128.92, 68.0455, 0.05)).toBe(true);
  });
  it("accepts small differences", () => {
    expect(pricesConflict(1.17, 1.1718, 0.05)).toBe(false);
    expect(pricesConflict(1.12, 1.0993, 0.05)).toBe(false); // nOPAL, 1.9%
  });
  it("does not call missing prices a conflict", () => {
    expect(pricesConflict(0, 1, 0.05)).toBe(false);
  });
  it("priceGap is signed", () => {
    expect(priceGap(0.79, 1)).toBeCloseTo(-0.21, 10);
    expect(priceGap(0, 1)).toBeNull();
  });
});

describe("range", () => {
  it("returns min and max", () => expect(range([0.45, 0.83, 0.6])).toEqual({ min: 0.45, max: 0.83 }));
  it("is null when empty", () => expect(range([])).toBeNull());
});
