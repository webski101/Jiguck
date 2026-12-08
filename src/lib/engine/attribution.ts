import { CONFIG, type Config } from "@/config/jiguck";
import type { AttributionMethod } from "./types";

export interface MarketView {
  marketId: string;
  name: string;
  /** Collateral reserves (max LTV above 0) with their USD supply. */
  collateral: { mint: string; suppliedUsd: number }[];
  debtUsd: number;
}

export interface ExposureResult {
  marketId: string;
  name: string;
  tokenSuppliedUsd: number;
  collateralShare: number;
  marketDebtUsd: number;
  attributable: boolean;
}

export interface Attribution {
  method: AttributionMethod;
  debtUsd: number | null;
  /**
   * The most debt the token could possibly back across its markets: exact where
   * attributable, otherwise the smaller of the market's debt and the token's own
   * collateral value there (a loan cannot exceed its collateral). Never an estimate.
   */
  upperBoundDebtUsd: number | null;
  exposures: ExposureResult[];
  note: string;
}

/**
 * How much of a market's debt can be assigned to one collateral token.
 *
 * Only when the token is almost all of the market's collateral (config) is the
 * market's debt treated as backed by it, scaled by that share. In any market
 * with several material collateral types the debt is NOT assigned: the market's
 * debt is shown and coverage is marked not attributable. If the token sits in
 * more than one market, a single unattributable market makes the whole token
 * not attributable, because the missing piece could change the answer.
 */
export function attributeDebt(mint: string, markets: MarketView[], config: Config = CONFIG): Attribution {
  const exposures: ExposureResult[] = [];
  for (const m of markets) {
    const mine = m.collateral.filter((c) => c.mint === mint).reduce((s, c) => s + c.suppliedUsd, 0);
    if (mine < config.minMarketExposureUsd) continue;
    const total = m.collateral.reduce((s, c) => s + c.suppliedUsd, 0);
    const share = total > 0 ? mine / total : 0;
    exposures.push({
      marketId: m.marketId,
      name: m.name,
      tokenSuppliedUsd: mine,
      collateralShare: share,
      marketDebtUsd: m.debtUsd,
      attributable: share >= config.singleCollateralMinShare,
    });
  }

  if (exposures.length === 0) {
    return { method: "not_attributable", debtUsd: null, upperBoundDebtUsd: null, exposures, note: "No market with a material position in this token." };
  }
  const blocked = exposures.filter((e) => !e.attributable);
  if (blocked.length > 0) {
    const bound = exposures.reduce(
      (sum, e) =>
        sum + (e.attributable ? e.marketDebtUsd * e.collateralShare : Math.min(e.marketDebtUsd, e.tokenSuppliedUsd)),
      0,
    );
    return {
      method: "not_attributable",
      debtUsd: null,
      upperBoundDebtUsd: bound,
      exposures,
      note: `In ${blocked.map((b) => b.name).join(", ")} the market's debt is backed by several collateral types, so it cannot be assigned to this token.`,
    };
  }
  const debt = exposures.reduce((s, e) => s + e.marketDebtUsd * e.collateralShare, 0);
  return {
    method: "single_collateral_market",
    debtUsd: debt,
    upperBoundDebtUsd: debt,
    exposures,
    note: `Almost all collateral in ${exposures.map((e) => e.name).join(", ")} is this token, so the market's debt is assigned to it in proportion to its collateral share.`,
  };
}
