import { getJson, HttpError, sleep } from "@/lib/http";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BASE = "https://lite-api.jup.ag/swap/v1/quote";

export type JupQuote =
  | { ok: true; outUsdc: number; routeLabels: string[]; priceImpactPct: number | null }
  | { ok: false; reason: "no_route" }
  | { ok: false; reason: "error"; detail: string };

interface RawQuote {
  outAmount: string;
  priceImpactPct?: string;
  routePlan?: { swapInfo?: { label?: string } }[];
}

/** Quote `amountRaw` (base units) of `mint` into USDC. One request; the caller paces. */
export async function quoteToUsdc(mint: string, amountRaw: bigint): Promise<JupQuote> {
  if (amountRaw <= 0n) return { ok: false, reason: "error", detail: "amount must be positive" };
  const url = `${BASE}?inputMint=${mint}&outputMint=${USDC_MINT}&amount=${amountRaw}&slippageBps=50`;
  try {
    const q = await getJson<RawQuote>(url, { noRetryStatuses: [400, 404] });
    return {
      ok: true,
      outUsdc: Number(q.outAmount) / 1e6,
      routeLabels: (q.routePlan ?? []).map((r) => r.swapInfo?.label ?? "?"),
      priceImpactPct: q.priceImpactPct !== undefined ? Number(q.priceImpactPct) : null,
    };
  } catch (e) {
    if (e instanceof HttpError && (e.status === 400 || e.status === 404)) {
      // Jupiter answers 400 with COULD_NOT_FIND_ANY_ROUTE / TOKEN_NOT_TRADABLE when nothing fills.
      if (/route|tradable|liquidity/i.test(e.body)) return { ok: false, reason: "no_route" };
    }
    return { ok: false, reason: "error", detail: e instanceof Error ? e.message : String(e) };
  }
}

export { sleep };
