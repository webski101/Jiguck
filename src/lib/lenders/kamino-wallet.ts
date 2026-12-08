import type { BackingCollateral, BackingMarket, WalletLeg, WalletPosition } from "./types";

/** Kamino stores money as 128-bit fixed point ("Sf") with 60 fractional bits. */
export function sfToUsd(sf: string | undefined | null): number {
  if (!sf) return 0;
  try {
    return Number(BigInt(sf)) / 2 ** 60;
  } catch {
    return 0;
  }
}

const EMPTY_RESERVE = "11111111111111111111111111111111";

export interface RawReserveInfo {
  reserve: string;
  liquidityToken: string;
  liquidityTokenMint: string;
  maxLtv: string;
  totalSupplyUsd: string;
  totalBorrowUsd: string;
}

export interface RawObligation {
  obligationAddress: string;
  state: {
    deposits: { depositReserve: string; marketValueSf: string }[];
    borrows: { borrowReserve: string; marketValueSf: string }[];
  };
  refreshedStats?: { loanToValue?: string; liquidationLtv?: string };
}

/** Turns one raw Kamino obligation into a position. Reserves it cannot identify are reported, never guessed. */
export function parseObligation(
  raw: RawObligation,
  marketId: string,
  marketName: string,
  reserves: Map<string, RawReserveInfo>,
): { position: Omit<WalletPosition, "backing">; unknownReserves: number } {
  let unknown = 0;
  const leg = (reserveId: string, sf: string): WalletLeg | null => {
    if (reserveId === EMPTY_RESERVE) return null;
    const amountUsd = sfToUsd(sf);
    const r = reserves.get(reserveId);
    if (!r) {
      unknown++;
      return { mint: reserveId, symbol: "Unknown token", amountUsd };
    }
    return {
      mint: r.liquidityTokenMint,
      symbol: r.liquidityToken,
      amountUsd,
      lentToBorrowers: Number(r.totalBorrowUsd) > 0,
    };
  };
  const deposits = raw.state.deposits.map((d) => leg(d.depositReserve, d.marketValueSf)).filter((x): x is WalletLeg => x !== null && x.amountUsd > 0);
  const borrows = raw.state.borrows.map((b) => leg(b.borrowReserve, b.marketValueSf)).filter((x): x is WalletLeg => x !== null && x.amountUsd > 0);
  const sum = (l: WalletLeg[]) => l.reduce((s, x) => s + x.amountUsd, 0);
  const ltv = Number(raw.refreshedStats?.loanToValue);
  const liq = Number(raw.refreshedStats?.liquidationLtv);
  return {
    unknownReserves: unknown,
    position: {
      lenderId: "kamino",
      kind: "lend_obligation",
      marketId,
      marketName,
      address: raw.obligationAddress,
      title: marketName,
      depositedUsd: sum(deposits),
      borrowedUsd: sum(borrows),
      deposits,
      borrows,
      loanToValue: Number.isFinite(ltv) && borrows.length > 0 ? ltv : undefined,
      liquidationLtv: Number.isFinite(liq) && borrows.length > 0 ? liq : undefined,
    },
  };
}

export interface RawVaultPosition {
  vaultAddress: string;
  totalShares: string;
}

export interface RawVaultMetrics {
  sharePrice: string;
}

export interface RawVaultAllocations {
  capitalDeployedUsd: string;
  allocations: {
    market: string;
    marketName: string;
    symbol: string;
    tokenMint: string;
    suppliedUsd: string;
    collateral?: { mint: string; symbol: string; totalSupplyUsd: string }[];
  }[];
}

export function sortedCollateral(list: BackingCollateral[]): BackingCollateral[] {
  return [...list].sort((a, b) => b.supplyUsd - a.supplyUsd);
}

/** A vault position: value from the vault's share price, backing from where the vault lends. */
export function parseVaultPosition(
  pos: RawVaultPosition,
  metrics: RawVaultMetrics,
  alloc: RawVaultAllocations,
): Omit<WalletPosition, "marketId"> | null {
  const shares = Number(pos.totalShares);
  const price = Number(metrics.sharePrice);
  if (!Number.isFinite(shares) || !Number.isFinite(price) || shares <= 0 || price <= 0) return null;
  const valueUsd = shares * price;
  const deployed = Number(alloc.capitalDeployedUsd);
  const symbol = alloc.allocations[0]?.symbol ?? "tokens";
  const backing: BackingMarket[] = alloc.allocations
    .map((a) => {
      const supplied = Number(a.suppliedUsd);
      return {
        marketId: a.market,
        marketName: a.marketName,
        shareOfPosition: deployed > 0 && Number.isFinite(supplied) ? supplied / deployed : 0,
        collateral: sortedCollateral(
          (a.collateral ?? []).map((c) => ({ mint: c.mint, symbol: c.symbol, supplyUsd: Number(c.totalSupplyUsd) })),
        ),
        marketDebtUsd: null,
      };
    })
    .filter((b) => b.shareOfPosition > 0.0001)
    .sort((a, b) => b.shareOfPosition - a.shareOfPosition);
  return {
    lenderId: "kamino",
    kind: "vault",
    address: pos.vaultAddress,
    title: `${symbol} vault ${pos.vaultAddress.slice(0, 4)}…${pos.vaultAddress.slice(-4)}`,
    depositedUsd: valueUsd,
    borrowedUsd: 0,
    deposits: [{ mint: alloc.allocations[0]?.tokenMint ?? "", symbol, amountUsd: valueUsd, lentToBorrowers: true }],
    borrows: [],
    backing,
  };
}
