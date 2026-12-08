import type { Assessment, ExitCheck, ExitKind } from "@/lib/engine/types";
import type { PriceHistory, PoolSummary, TickerSummary } from "@/lib/sources/coingecko";

export const SCHEMA_VERSION = 1;

export interface SourceHealth {
  name: string;
  ok: boolean;
  error?: string;
}

export interface MarketExposure {
  marketId: string;
  name: string;
  tokenSuppliedUsd: number;
  /** Token's share of the market's collateral value (reserves with max LTV above 0). */
  collateralShare: number;
  marketDebtUsd: number;
  debtByAsset: { symbol: string; borrowedUsd: number }[];
  attributable: boolean;
}

export interface ReferencePrices {
  coingeckoOnchain: number | null;
  coingeckoSimple: number | null;
  jupiterImplied: number | null;
  /** Price used to size trades in USD. */
  sizingPrice: number | null;
  status: "ok" | "missing" | "conflict";
  /** Jupiter price vs CoinGecko onchain price, signed. */
  jupiterGapVsCoingecko: number | null;
  note?: string;
}

export interface CurvePoint {
  sizeUsd: number;
  /** Lowest and highest loss across samples that found a route, as fractions. */
  lossMin: number | null;
  lossMax: number | null;
  samples: number;
  noRoute: number;
  /** Whether this point is the stress amount. */
  isStress?: boolean;
}

export interface ExitDetail {
  check: ExitCheck;
  curve: CurvePoint[];
  extra?: Record<string, unknown>;
}

export interface TokenSnapshot {
  symbol: string;
  mint: string;
  decimals: number | null;
  suppliedUsd: number;
  markets: MarketExposure[];
  attribution: { method: string; debtUsd: number | null; upperBoundDebtUsd: number | null; note: string };
  reference: ReferencePrices;
  stressUsd: number | null;
  /** True when stressUsd is a worst-case bound (25% of the most debt the token could back), not attributed debt. */
  stressIsUpperBound: boolean;
  exits: Record<ExitKind, ExitDetail>;
  /** null for liquid reserves, which are not judged. */
  assessment: Assessment | null;
  history: PriceHistory | null;
  pools: PoolSummary[];
  /** Pooled reserve and 24h volume from CoinGecko's onchain data. */
  onchain: { reserveUsd: number | null; volume24hUsd: number | null } | null;
  /** Stress amount divided by 24h onchain volume. */
  stressDaysOfVolume: number | null;
  tickers: TickerSummary[];
  issuerNotes: { name: string; links: { label: string; url: string }[] } | null;
}

export interface Snapshot {
  schemaVersion: number;
  generatedAt: string;
  durationMs: number;
  coverage: { lenders: string[]; note: string };
  thresholds: {
    stressFraction: number;
    greenMaxLoss: number;
    yellowMaxLoss: number;
    maxCheckAgeMs: number;
    minSamples: number;
  };
  sources: SourceHealth[];
  tokens: TokenSnapshot[];
  liquidReserves: TokenSnapshot[];
}
