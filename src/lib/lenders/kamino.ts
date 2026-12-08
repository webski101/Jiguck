import { getJson } from "@/lib/http";
import { parseObligation, parseVaultPosition, sortedCollateral } from "./kamino-wallet";
import type { RawObligation, RawReserveInfo, RawVaultAllocations, RawVaultMetrics, RawVaultPosition } from "./kamino-wallet";
import type {
  BackingMarket,
  CollateralReserve,
  LenderAdapter,
  LenderMarket,
  MarketDebt,
  WalletPosition,
  WalletResult,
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

  /**
   * Everything the wallet has in Kamino: lend/borrow positions in every market, plus vault shares.
   * A request that fails is reported in `warnings`; it is never skipped silently.
   */
  async getWalletPositions(wallet: string): Promise<WalletResult> {
    const warnings: string[] = [];
    const markets = await this.listMarkets();

    // 1. Obligations, one request per market, a few at a time.
    const found: { market: LenderMarket; raw: RawObligation }[] = [];
    let failedMarkets = 0;
    let next = 0;
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        while (next < markets.length) {
          const m = markets[next++];
          try {
            const list = await getJson<RawObligation[]>(`${BASE}/kamino-market/${m.marketId}/users/${wallet}/obligations`, { retries: 1 });
            for (const raw of list) found.push({ market: m, raw });
          } catch {
            failedMarkets++;
          }
        }
      }),
    );
    if (failedMarkets > 0) {
      warnings.push(`${failedMarkets} of ${markets.length} Kamino markets could not be read, so positions in them may be missing.`);
    }

    const positions: WalletPosition[] = [];
    let hiddenDust = 0;
    for (const { market, raw } of found) {
      const rs = await this.reserves(market.marketId);
      const byReserve = new Map<string, RawReserveInfo>(rs.map((r) => [r.reserve, r]));
      const { position, unknownReserves } = parseObligation(raw, market.marketId, market.name, byReserve);
      if (unknownReserves > 0) warnings.push(`${market.name}: ${unknownReserves} token(s) could not be identified.`);
      if (position.depositedUsd + position.borrowedUsd < 1) {
        hiddenDust++;
        continue;
      }
      const lentUsd = position.deposits.filter((d) => d.lentToBorrowers).reduce((s, d) => s + d.amountUsd, 0);
      const backing: BackingMarket[] = [];
      if (lentUsd > 0) {
        const lentMints = new Set(position.deposits.filter((d) => d.lentToBorrowers).map((d) => d.mint));
        const collateral = (await this.getCollateral(market.marketId))
          .filter((c) => !lentMints.has(c.mint) && c.suppliedUsd > 0)
          .map((c) => ({ mint: c.mint, symbol: c.symbol, supplyUsd: c.suppliedUsd }));
        const debt = await this.getDebt(market.marketId);
        backing.push({
          marketId: market.marketId,
          marketName: market.name,
          shareOfPosition: 1,
          collateral: sortedCollateral(collateral),
          marketDebtUsd: debt.totalBorrowedUsd,
        });
      }
      positions.push({ ...position, backing });
    }

    // 2. Vault shares.
    try {
      const held = await getJson<RawVaultPosition[]>(`${BASE}/kvaults/users/${wallet}/positions`);
      for (const h of held) {
        try {
          const [metrics, alloc] = await Promise.all([
            getJson<RawVaultMetrics>(`${BASE}/kvaults/${h.vaultAddress}/metrics`),
            getJson<RawVaultAllocations>(`${BASE}/kvaults/vaults/${h.vaultAddress}/allocations`),
          ]);
          const v = parseVaultPosition(h, metrics, alloc);
          if (!v) continue;
          if (v.depositedUsd < 1) {
            hiddenDust++;
            continue;
          }
          for (const b of v.backing) {
            try {
              b.marketDebtUsd = (await this.getDebt(b.marketId)).totalBorrowedUsd;
            } catch {
              b.marketDebtUsd = null;
            }
          }
          positions.push(v);
        } catch {
          warnings.push(`A vault position (${h.vaultAddress.slice(0, 4)}…) could not be read, so it is not shown.`);
        }
      }
    } catch {
      warnings.push("Kamino vault positions could not be read, so vault deposits may be missing.");
    }

    positions.sort((a, b) => b.depositedUsd + b.borrowedUsd - (a.depositedUsd + a.borrowedUsd));
    return { positions, warnings, hiddenDust };
  }
}
