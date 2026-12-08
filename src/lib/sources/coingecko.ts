import { getJson, HttpError } from "@/lib/http";

const BASE = "https://pro-api.coingecko.com/api/v3";

function headers(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  // In a sandbox where a proxy injects the key, any placeholder works: the header is overwritten.
  return key ? { "x-cg-pro-api-key": key } : {};
}

const get = <T>(path: string) => getJson<T>(`${BASE}${path}`, { headers: headers() });

/** A 404 from CoinGecko means "no data for this token", which is an answer, not an outage. */
async function orNotFound<T>(p: Promise<T>, whenMissing: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return whenMissing;
    throw e;
  }
}

export interface CgOnchainToken {
  address: string;
  priceUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  coinId: string | null;
  name: string | null;
}

/** Onchain price, pooled reserve and 24h volume for up to 30 Solana tokens. Missing tokens are absent. */
export async function onchainTokens(mints: string[]): Promise<Map<string, CgOnchainToken>> {
  const out = new Map<string, CgOnchainToken>();
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const r = await get<{ data?: { attributes: Record<string, any> }[] }>(
      `/onchain/networks/solana/tokens/multi/${chunk.join(",")}`,
    );
    for (const d of r.data ?? []) {
      const a = d.attributes;
      out.set(a.address, {
        address: a.address,
        priceUsd: num(a.price_usd),
        reserveUsd: num(a.total_reserve_in_usd),
        volume24hUsd: num(a.volume_usd?.h24),
        coinId: a.coingecko_coin_id ?? null,
        name: a.name ?? null,
      });
    }
  }
  return out;
}

/** Coin-level USD price by contract address. Can disagree with the onchain price (seen for dSOL). */
export async function simplePrices(mints: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const r = await get<Record<string, { usd?: number }>>(
      `/simple/token_price/solana?contract_addresses=${chunk.join(",")}&vs_currencies=usd`,
    );
    for (const [k, v] of Object.entries(r)) if (typeof v.usd === "number") out.set(k, v.usd);
  }
  return out;
}

export interface PriceHistory {
  days: number;
  points: number;
  currentUsd: number;
  maxUsd: number;
  minUsd: number;
  /** Largest peak-to-trough fall inside the window, as a fraction. */
  maxDrawdown: number;
  /** Worst single-day fall, as a fraction. */
  worstDayFall: number;
  /** Daily closes, oldest first, for a sparkline. */
  series: [number, number][];
}

export async function priceHistory(mint: string, days = 90): Promise<PriceHistory | null> {
  const r = await orNotFound(
    get<{ prices?: [number, number][] }>(
      `/coins/solana/contract/${mint}/market_chart?vs_currency=usd&days=${days}&interval=daily`,
    ),
    {},
  );
  const p = (r.prices ?? []).filter((x) => Number.isFinite(x[1]) && x[1] > 0);
  if (p.length < 2) return null;
  let peak = p[0][1];
  let maxDd = 0;
  let worstDay = 0;
  for (let i = 0; i < p.length; i++) {
    peak = Math.max(peak, p[i][1]);
    maxDd = Math.max(maxDd, 1 - p[i][1] / peak);
    if (i > 0) worstDay = Math.max(worstDay, 1 - p[i][1] / p[i - 1][1]);
  }
  const vals = p.map((x) => x[1]);
  return {
    days,
    points: p.length,
    currentUsd: p[p.length - 1][1],
    maxUsd: Math.max(...vals),
    minUsd: Math.min(...vals),
    maxDrawdown: maxDd,
    worstDayFall: worstDay,
    series: p,
  };
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number | null;
  volume24hUsd: number | null;
}

export async function topPools(mint: string): Promise<PoolSummary[]> {
  const r = await orNotFound(
    get<{ data?: { attributes: Record<string, any>; relationships?: any }[] }>(
      `/onchain/networks/solana/tokens/${mint}/pools?page=1`,
    ),
    {},
  );
  return (r.data ?? []).slice(0, 8).map((d) => ({
    address: d.attributes.address,
    name: d.attributes.name,
    dex: d.relationships?.dex?.data?.id ?? "unknown",
    reserveUsd: num(d.attributes.reserve_in_usd),
    volume24hUsd: num(d.attributes.volume_usd?.h24),
  }));
}

export interface TickerSummary {
  exchange: string;
  pair: string;
  volumeUsd: number | null;
  costToMoveDownUsd: number | null;
  stale: boolean;
}

/** Exchange tickers with depth where the token is listed outside Solana. */
export async function tickers(coinId: string): Promise<TickerSummary[]> {
  const r = await orNotFound(
    get<{ tickers?: Record<string, any>[] }>(
      `/coins/${coinId}/tickers?depth=true&order=volume_desc&include_exchange_logo=false`,
    ),
    {},
  );
  return (r.tickers ?? []).slice(0, 6).map((t) => ({
    exchange: t.market?.name ?? "?",
    pair: `${t.base}/${t.target}`,
    volumeUsd: num(t.converted_volume?.usd),
    costToMoveDownUsd: num(t.cost_to_move_down_usd),
    stale: Boolean(t.is_stale),
  }));
}

function num(x: unknown): number | null {
  const n = typeof x === "string" ? Number(x) : (x as number);
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}
