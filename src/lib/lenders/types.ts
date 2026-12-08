/**
 * One interface per lender. The exit engine and the labels only ever see the
 * normalized shapes below, so adding a lender means writing one adapter and
 * registering it; nothing in `src/lib/engine` changes.
 */

export interface LenderMarket {
  lenderId: string;
  marketId: string;
  name: string;
}

export interface CollateralReserve {
  lenderId: string;
  marketId: string;
  reserveId: string;
  mint: string;
  symbol: string;
  /** Tokens deposited in the reserve, in USD. For borrowable assets this includes lent-out deposits. */
  suppliedUsd: number;
  /** Max loan-to-value; collateral means > 0. */
  maxLtv: number;
  /** Whether the reserve can also be borrowed (so supply is not pure collateral). */
  borrowable: boolean;
}

export interface MarketDebt {
  lenderId: string;
  marketId: string;
  totalBorrowedUsd: number;
  /** Per-asset borrowed amounts, for display. */
  byAsset: { symbol: string; mint: string; borrowedUsd: number }[];
}

export interface WalletCollateralLeg {
  mint: string;
  symbol: string;
  amountUsd: number;
}

export interface WalletPosition {
  lenderId: string;
  kind: "lend_obligation" | "vault";
  marketId?: string;
  address: string;
  depositedUsd: number;
  borrowedUsd: number;
  /** For lend obligations: the collateral legs. For vaults: what the vault lends against. */
  collateral: WalletCollateralLeg[];
  loanToValue?: number;
}

export interface LenderAdapter {
  readonly id: string;
  readonly displayName: string;
  listMarkets(): Promise<LenderMarket[]>;
  getCollateral(marketId: string): Promise<CollateralReserve[]>;
  getDebt(marketId: string): Promise<MarketDebt>;
  getWalletPositions(wallet: string): Promise<WalletPosition[]>;
}
