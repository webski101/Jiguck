import { describe, expect, it } from "vitest";
import { referencePrices } from "@/lib/collector/run";

describe("referencePrices", () => {
  it("ok when sources agree", () => {
    const r = referencePrices(1.1739, 1.17, 1.1715);
    expect(r.status).toBe("ok");
    expect(r.sizingPrice).toBe(1.1715); // Jupiter's own price sizes the trades
  });

  it("missing when CoinGecko has no onchain price (aSOL), even if Jupiter quotes", () => {
    const r = referencePrices(null, null, 70);
    expect(r.status).toBe("missing");
    expect(r.sizingPrice).toBe(70);
  });

  it("conflict when CoinGecko's simple price is far off its onchain price (dSOL on 8 Dec)", () => {
    const r = referencePrices(68.05, 128.92, 72.3);
    expect(r.status).toBe("conflict");
    expect(r.note).toContain("CoinGecko simple price");
  });

  it("conflict when Jupiter sits far from CoinGecko (nOPAL: about 21% below)", () => {
    const r = referencePrices(1.0993, 1.12, 0.8889);
    expect(r.status).toBe("conflict");
    expect(r.jupiterGapVsCoingecko).toBeCloseTo(-0.1914, 3);
  });

  it("a missing cross-check is not a conflict", () => {
    expect(referencePrices(1, null, null).status).toBe("ok");
  });

  it("falls back to the CoinGecko price for sizing when Jupiter has no quote", () => {
    expect(referencePrices(2, 2, null).sizingPrice).toBe(2);
  });
});
