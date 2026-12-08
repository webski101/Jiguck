import { describe, expect, it } from "vitest";
import { attributeDebt, type MarketView } from "@/lib/engine/attribution";

const market = (name: string, collateral: [string, number][], debtUsd: number): MarketView => ({
  marketId: name,
  name,
  collateral: collateral.map(([mint, suppliedUsd]) => ({ mint, suppliedUsd })),
  debtUsd,
});

describe("attributeDebt", () => {
  it("assigns debt in proportion when the token is almost all of the collateral (ONyc market shape)", () => {
    const a = attributeDebt("ONYC", [market("OnRe", [["ONYC", 154.1e6], ["PT1", 0.56e3], ["PT2", 1.1e6]], 85.8e6)]);
    expect(a.method).toBe("single_collateral_market");
    expect(a.debtUsd).toBeCloseTo(85.8e6 * (154.1e6 / (154.1e6 + 0.56e3 + 1.1e6)), 0);
  });

  it("does not assign a multi-collateral market's debt to one token", () => {
    const a = attributeDebt("A", [market("Main", [["A", 60e6], ["B", 40e6]], 50e6)]);
    expect(a.method).toBe("not_attributable");
    expect(a.debtUsd).toBeNull();
    expect(a.exposures[0].marketDebtUsd).toBe(50e6); // the market's debt is still reported
  });

  it("one unattributable market makes the whole token unattributable", () => {
    const a = attributeDebt("A", [
      market("Solo", [["A", 20e6]], 10e6),
      market("Mixed", [["A", 5e6], ["B", 5e6]], 4e6),
    ]);
    expect(a.method).toBe("not_attributable");
  });

  it("sums attributable markets", () => {
    const a = attributeDebt("A", [market("S1", [["A", 20e6]], 10e6), market("S2", [["A", 10e6]], 4e6)]);
    expect(a.debtUsd).toBe(14e6);
  });

  it("ignores markets where the token is only dust", () => {
    const a = attributeDebt("A", [market("Solo", [["A", 20e6]], 10e6), market("Other", [["A", 1_000], ["B", 90e6]], 50e6)]);
    expect(a.method).toBe("single_collateral_market");
    expect(a.exposures.length).toBe(1);
  });

  it("not attributable when there is no exposure", () => {
    expect(attributeDebt("A", [market("M", [["B", 1e6]], 1e6)]).method).toBe("not_attributable");
  });
});
