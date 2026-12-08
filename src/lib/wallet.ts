import type { Label } from "@/lib/engine/types";
import type { BackingCollateral, WalletPosition } from "@/lib/lenders/types";
import type { TokenSnapshot } from "@/lib/snapshot";

/** How Jiguck sees one collateral token. */
export type TokenView =
  | { kind: "assessed"; label: Label; symbol: string; mint: string }
  | { kind: "reserve"; symbol: string; mint: string }
  | { kind: "not_assessed"; symbol: string; mint: string };

export type TokenIndex = Map<string, TokenSnapshot>;

export function indexTokens(tokens: TokenSnapshot[], liquidReserves: TokenSnapshot[]): TokenIndex {
  return new Map([...tokens, ...liquidReserves].map((t) => [t.mint, t]));
}

/**
 * Assessed: a collateral token Jiguck labels. Reserve: SOL, USDC and similar, shown without a label.
 * Anything else was not assessed (under the size cutoff, or not covered), and is never given a label.
 */
export function viewToken(mint: string, symbol: string, index: TokenIndex): TokenView {
  const t = index.get(mint);
  if (t?.assessment) return { kind: "assessed", label: t.assessment.label, symbol: t.symbol, mint };
  if (t) return { kind: "reserve", symbol: t.symbol, mint };
  return { kind: "not_assessed", symbol, mint };
}

/** Collateral worth showing: at least this share of the collateral supplied, at most `max` rows. */
export const MIN_SHARE = 0.01;

export interface ShownCollateral extends BackingCollateral {
  /** Share of the collateral supplied in that market, 0 to 1. */
  share: number;
}

export function materialCollateral(list: BackingCollateral[], max = 8): { shown: ShownCollateral[]; hidden: number } {
  const total = list.reduce((s, c) => s + c.supplyUsd, 0);
  if (total <= 0) return { shown: [], hidden: list.length };
  const withShare = [...list].sort((a, b) => b.supplyUsd - a.supplyUsd).map((c) => ({ ...c, share: c.supplyUsd / total }));
  const shown = withShare.filter((c) => c.share >= MIN_SHARE).slice(0, max);
  return { shown, hidden: list.length - shown.length };
}

export interface WalletSummary {
  /** Distinct tokens Jiguck labels that sit behind this wallet's positions, with their labels. */
  assessed: { symbol: string; mint: string; label: Label }[];
  counts: Record<Label, number>;
  /** Distinct shown collateral tokens that Jiguck does not label. */
  notAssessed: number;
}

/**
 * Which labelled tokens are behind a wallet: collateral the wallet posted itself (when it borrows),
 * and the collateral that backs funds it has lent. Each token is counted once.
 */
export function summarizeWallet(positions: WalletPosition[], index: TokenIndex): WalletSummary {
  const assessed = new Map<string, { symbol: string; mint: string; label: Label }>();
  const other = new Set<string>();
  const consider = (mint: string, symbol: string) => {
    const v = viewToken(mint, symbol, index);
    if (v.kind === "assessed") assessed.set(mint, { symbol: v.symbol, mint, label: v.label });
    else if (v.kind === "not_assessed") other.add(mint);
  };
  for (const p of positions) {
    if (p.borrows.length > 0) for (const d of p.deposits) consider(d.mint, d.symbol);
    for (const b of p.backing) for (const c of materialCollateral(b.collateral).shown) consider(c.mint, c.symbol);
  }
  const counts: Record<Label, number> = { GREEN: 0, YELLOW: 0, RED: 0, UNKNOWN: 0 };
  for (const a of assessed.values()) counts[a.label]++;
  return { assessed: [...assessed.values()], counts, notAssessed: other.size };
}
