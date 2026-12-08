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

/** One deposit or borrow line inside a position. */
export interface WalletLeg {
  mint: string;
  symbol: string;
  amountUsd: number;
  /** For deposits: the reserve has borrowers, so these funds are lent out to them. */
  lentToBorrowers?: boolean;
}

/** One kind of collateral a market accepts, with how much of it is supplied there. */
export interface BackingCollateral {
  mint: string;
  symbol: string;
  supplyUsd: number;
}

/** A market whose borrowers' collateral stands behind funds a wallet has lent. */
export interface BackingMarket {
  marketId: string;
  marketName: string;
  /** Share (0 to 1) of the position's lent funds that sits in this market. */
  shareOfPosition: number;
  /** Collateral this market accepts, largest first. This is what is on offer, not a split of the debt. */
  collateral: BackingCollateral[];
  marketDebtUsd: number | null;
}

export interface WalletPosition {
  lenderId: string;
  kind: "lend_obligation" | "vault";
  marketId?: string;
  marketName?: string;
  /** Obligation or vault address. */
  address: string;
  /** Vault: the vault's name or a short address. */
  title: string;
  depositedUsd: number;
  borrowedUsd: number;
  deposits: WalletLeg[];
  borrows: WalletLeg[];
  loanToValue?: number;
  liquidationLtv?: number;
  /** What backs the funds this wallet has lent. Empty when nothing is lent to borrowers. */
  backing: BackingMarket[];
}

export interface WalletResult {
  positions: WalletPosition[];
  /** Things the person must know: sources that failed, positions that could be missing. */
  warnings: string[];
  /** Positions under $1 that were left out. */
  hiddenDust: number;
}

export interface LenderAdapter {
  readonly id: string;
  readonly displayName: string;
  listMarkets(): Promise<LenderMarket[]>;
  getCollateral(marketId: string): Promise<CollateralReserve[]>;
  getDebt(marketId: string): Promise<MarketDebt>;
  getWalletPositions(wallet: string): Promise<WalletResult>;
}
