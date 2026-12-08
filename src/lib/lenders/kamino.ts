import { getJson } from "@/lib/http";
import type {
  CollateralReserve,
  LenderAdapter,
  LenderMarket,
  MarketDebt,
  WalletPosition,
} from "./types";

const BASE = "https://api.kamino.finance";
const ID = "kamino";

interface RawMarket { name: string; lendingMarket: string }
interface RawReserve {
  reserve: string;
  liquidityToken: string;
  liquidityTokenMint: string;
  maxLtv: string;
  totalSupplyUsd: string;
  totalBorrowUsd: string;
}

export class KaminoAdapter implements LenderAdapter {
  readonly id = ID;
  readonly displayName = "Kamino";
  private reserveCache = new Map<string, Promise<RawReserve[]>>();

  async listMarkets(): Promise<LenderMarket[]> {
    const m = await getJson<RawMarket[]>(`${BASE}/v2/kamino-market`);
    return m.map((x) => ({ lenderId: ID, marketId: x.lendingMarket, name: x.name }));
  }

  private reserves(marketId: string): Promise<RawReserve[]> {
    let p = this.reserveCache.get(marketId);
    if (!p) {
      p = getJson<RawReserve[]>(`${BASE}/kamino-market/${marketId}/reserves/metrics`);
      this.reserveCache.set(marketId, p);
    }
    return p;
  }

  async getCollateral(marketId: string): Promise<CollateralReserve[]> {
    const rs = await this.reserves(marketId);
    return rs
      .filter((r) => Number(r.maxLtv) > 0)
      .map((r) => ({
        lenderId: ID,
        marketId,
        reserveId: r.reserve,
        mint: r.liquidityTokenMint,
        symbol: r.liquidityToken,
        suppliedUsd: Number(r.totalSupplyUsd),
        maxLtv: Number(r.maxLtv),
        borrowable: Number(r.totalBorrowUsd) > 0,
      }));
  }

  async getDebt(marketId: string): Promise<MarketDebt> {
    const rs = await this.reserves(marketId);
    const byAsset = rs
      .filter((r) => Number(r.totalBorrowUsd) > 1)
      .map((r) => ({ symbol: r.liquidityToken, mint: r.liquidityTokenMint, borrowedUsd: Number(r.totalBorrowUsd) }));
    return {
      lenderId: ID,
      marketId,
      totalBorrowedUsd: byAsset.reduce((s, x) => s + x.borrowedUsd, 0),
      byAsset,
    };
  }

  async getWalletPositions(_wallet: string): Promise<WalletPosition[]> {
    throw new Error("Kamino wallet positions are implemented with the wallet view (12 Dec)");
  }
}
