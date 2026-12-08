import { Connection, PublicKey } from "@solana/web3.js";
import { CONFIG } from "@/config/jiguck";
import { assessToken } from "@/lib/engine/label";
import { attributeDebt, type MarketView } from "@/lib/engine/attribution";
import { pricesConflict, priceGap } from "@/lib/engine/loss";
import type { ExitCheck, ExitKind } from "@/lib/engine/types";
import { KaminoAdapter } from "@/lib/lenders/kamino";
import { SCHEMA_VERSION, type ExitDetail, type MarketExposure, type ReferencePrices, type Snapshot, type SourceHealth, type TokenSnapshot } from "@/lib/snapshot";
import * as cg from "@/lib/sources/coingecko";
import { quoteToUsdc, USDC_MINT } from "@/lib/sources/jupiter";
import { OnreClient, ONYC_MINT } from "@/lib/sources/onre";
import { sleep } from "@/lib/http";
import { issuerFor } from "./issuers";
import { measureMarket } from "./market";
import { measureMarinade } from "./marinade-exit";
import { measureOnre } from "./onre-exit";
import { MSOL_MINT, WSOL_MINT, readSolLegLamports } from "@/lib/sources/marinade";

export interface RunOptions {
  rpcUrl: string;
  samples: number;
  /** Limit to these symbols (for testing). */
  only?: string[];
  log?: (msg: string) => void;
}

interface TokenAgg { mint: string; symbol: string; suppliedUsd: number }

export async function runCollector(opts: RunOptions): Promise<Snapshot> {
  const t0 = Date.now();
  const log = opts.log ?? (() => {});
  const health = new Map<string, SourceHealth>(
    ["Kamino", "CoinGecko", "Jupiter", "Solana RPC / OnRe", "Solana RPC / Marinade"].map((n) => [n, { name: n, ok: true }]),
  );
  const fail = (name: string, e: unknown) => {
    const h = health.get(name)!;
    h.ok = false;
    h.error = (e instanceof Error ? e.message : String(e)).slice(0, 200);
  };

  // 1. Kamino: markets, collateral, debt
  const kamino = new KaminoAdapter();
  const markets: (MarketView & { debtByAsset: { symbol: string; borrowedUsd: number }[] })[] = [];
  const tokens = new Map<string, TokenAgg>();
  try {
    for (const m of await kamino.listMarkets()) {
      const [col, debt] = await Promise.all([kamino.getCollateral(m.marketId), kamino.getDebt(m.marketId)]);
      markets.push({
        marketId: m.marketId,
        name: m.name,
        collateral: col.map((c) => ({ mint: c.mint, suppliedUsd: c.suppliedUsd })),
        debtUsd: debt.totalBorrowedUsd,
        debtByAsset: debt.byAsset.map((a) => ({ symbol: a.symbol, borrowedUsd: a.borrowedUsd })),
      });
      for (const c of col) {
        const t = tokens.get(c.mint) ?? { mint: c.mint, symbol: c.symbol, suppliedUsd: 0 };
        t.suppliedUsd += c.suppliedUsd;
        tokens.set(c.mint, t);
      }
    }
  } catch (e) {
    fail("Kamino", e);
    throw new Error(`Kamino unavailable, cannot build a snapshot: ${(e as Error).message}`);
  }
  log(`Kamino: ${markets.length} markets`);

  let list = [...tokens.values()]
    .filter((t) => t.suppliedUsd >= CONFIG.minCollateralUsd && t.mint !== USDC_MINT)
    .sort((a, b) => b.suppliedUsd - a.suppliedUsd);
  if (opts.only?.length) list = list.filter((t) => opts.only!.map((s) => s.toLowerCase()).includes(t.symbol.toLowerCase()));
  log(`${list.length} tokens at or above $${CONFIG.minCollateralUsd / 1e6}M`);

  // 2. CoinGecko reference prices, Solana decimals
  const mints = list.map((t) => t.mint);
  let onchain = new Map<string, cg.CgOnchainToken>();
  let simple = new Map<string, number>();
  try {
    [onchain, simple] = await Promise.all([cg.onchainTokens(mints), cg.simplePrices(mints)]);
  } catch (e) {
    fail("CoinGecko", e);
  }
  const conn = new Connection(opts.rpcUrl, "confirmed");
  const decimals = new Map<string, number>();
  try {
    for (let i = 0; i < mints.length; i += 100) {
      const chunk = mints.slice(i, i + 100);
      const infos = await conn.getMultipleParsedAccounts(chunk.map((m) => new PublicKey(m)));
      infos.value.forEach((a, j) => {
        const d = (a?.data as any)?.parsed?.info?.decimals;
        if (typeof d === "number") decimals.set(chunk[j], d);
      });
    }
  } catch (e) {
    fail("Solana RPC / OnRe", e);
  }

  const onre = new OnreClient(opts.rpcUrl);
  const out: TokenSnapshot[] = [];
  const nowIso = () => new Date().toISOString();

  for (const t of list) {
    const isLiquid = (CONFIG.liquidReserveSymbols as readonly string[]).includes(t.symbol);
    log(`-- ${t.symbol} ($${(t.suppliedUsd / 1e6).toFixed(1)}M)`);
    const dec = decimals.get(t.mint) ?? null;
    const cgTok = onchain.get(t.mint) ?? null;
    const cgSimple = simple.get(t.mint) ?? null;

    // Jupiter's own price for one whole token, as an independent cross-check and for sizing.
    let jupPrice: number | null = null;
    if (dec !== null) {
      const q = await quoteToUsdc(t.mint, BigInt(10 ** dec));
      await sleep(CONFIG.quotePauseMs);
      if (q.ok) jupPrice = q.outUsdc;
      else if (q.reason === "error") fail("Jupiter", q.detail);
    }

    const reference = referencePrices(cgTok?.priceUsd ?? null, cgSimple, jupPrice);
    const attr = attributeDebt(t.mint, markets);
    // Exact attributed debt when we have it; otherwise the worst-case bound, which the engine labels as such.
    const stressDebt: { attributedDebtUsd: number | null; method: import("@/lib/engine/types").AttributionMethod } =
      isLiquid
        ? { attributedDebtUsd: null, method: "not_attributable" }
        : attr.debtUsd !== null
          ? { attributedDebtUsd: attr.debtUsd, method: attr.method }
          : attr.upperBoundDebtUsd !== null
            ? { attributedDebtUsd: attr.upperBoundDebtUsd, method: "upper_bound" }
            : { attributedDebtUsd: null, method: "not_attributable" };
    const stressUsd = stressDebt.attributedDebtUsd !== null ? stressDebt.attributedDebtUsd * CONFIG.stressFraction : null;

    const exposure: MarketExposure[] = attr.exposures.map((e) => ({
      marketId: e.marketId,
      name: e.name,
      tokenSuppliedUsd: e.tokenSuppliedUsd,
      collateralShare: e.collateralShare,
      marketDebtUsd: e.marketDebtUsd,
      debtByAsset: markets.find((m) => m.marketId === e.marketId)?.debtByAsset ?? [],
      attributable: e.attributable,
    }));

    // Market exit
    let marketCheck: ExitCheck;
    let marketCurve: ExitDetail["curve"] = [];
    let routeLabels: string[] = [];
    if (dec === null || reference.sizingPrice === null) {
      marketCheck = { kind: "market", status: "not_checked", checkedAt: null, sampleCount: 0, stressLossSamples: [], note: "No price or decimals to size the quotes." };
    } else {
      const m = await measureMarket({
        mint: t.mint,
        decimals: dec,
        sizingPrice: reference.sizingPrice,
        sizesUsd: CONFIG.curveSizesUsd,
        stressUsd,
        samples: opts.samples,
        pauseMs: CONFIG.quotePauseMs,
      });
      if (m.status === "failed") fail("Jupiter", m.error);
      marketCurve = m.curve;
      routeLabels = m.routeLabels;
      marketCheck = {
        kind: "market",
        status: m.status,
        checkedAt: m.status === "ok" ? nowIso() : null,
        sampleCount: m.validSamples,
        stressLossSamples: m.stressSamples,
        sourceUrl: "https://lite-api.jup.ag/swap/v1/quote",
        note: m.status === "ok" ? `Jupiter quotes into USDC. Routes seen: ${routeLabels.slice(0, 4).join(", ") || "none"}.` : `Jupiter failed: ${m.error}`,
      };
    }

    // Issuer exits
    const issuer = issuerFor(t.mint);
    let instantCheck: ExitCheck = { kind: "issuer_instant", status: issuer.instant.status, checkedAt: null, sampleCount: 0, stressLossSamples: [], note: issuer.instant.note, sourceUrl: issuer.links[0]?.url };
    const queuedCheck: ExitCheck = { kind: "issuer_queued", status: issuer.queued.status, checkedAt: null, sampleCount: 0, stressLossSamples: [], note: issuer.queued.note, sourceUrl: issuer.links[0]?.url };
    let instantCurve: ExitDetail["curve"] = [];
    let instantExtra: Record<string, unknown> | undefined;
    let queuedExtra: Record<string, unknown> | undefined;

    if (issuer.measuredInstant === "onre" && t.mint === ONYC_MINT && !isLiquid) {
      const r = await measureOnre(onre, CONFIG.curveSizesUsd, stressUsd, opts.samples, 5_000);
      if (r.check.status === "failed") fail("Solana RPC / OnRe", r.error);
      instantCheck = r.check;
      instantCurve = r.curve;
      instantExtra = { navPrice: r.navPrice, peakProceeds: r.peak, state: r.state };
      queuedExtra = r.state
        ? { pendingRedemptionsOnyc: r.state.pendingRedemptionsOnyc, executedRedemptionsOnyc: r.state.executedRedemptionsOnyc, vaultUsdg: r.state.vaultUsdg, readAt: nowIso() }
        : undefined;
    }

    if (issuer.measuredInstant === "marinade" && t.mint === MSOL_MINT && !isLiquid) {
      const solUsd = onchain.get(WSOL_MINT)?.priceUsd ?? simple.get(WSOL_MINT) ?? null;
      const r = await measureMarinade(() => readSolLegLamports(opts.rpcUrl), solUsd, CONFIG.curveSizesUsd, stressUsd, opts.samples, 2_500);
      if (r.check.status === "failed") fail("Solana RPC / Marinade", r.error);
      instantCheck = r.check;
      instantCurve = r.curve;
      instantExtra = { poolCapacityUsd: r.capacityUsd, solUsd };
    }

    // CoinGecko extras: history, pools, tickers (best effort, never changes a label)
    let history: TokenSnapshot["history"] = null;
    let pools: TokenSnapshot["pools"] = [];
    let tickers: TokenSnapshot["tickers"] = [];
    try {
      history = await cg.priceHistory(t.mint, 90);
      pools = await cg.topPools(t.mint);
      if (cgTok?.coinId) tickers = await cg.tickers(cgTok.coinId);
    } catch (e) {
      fail("CoinGecko", e);
    }

    const assessment = isLiquid
      ? null
      : assessToken({
          now: new Date(),
          stress: stressDebt,
          referencePrice: { status: reference.status, note: reference.note },
          market: marketCheck,
          issuerInstant: instantCheck,
          issuerQueued: queuedCheck,
        });
    log(`   ${assessment?.label ?? "liquid reserve"}  stress=${stressUsd ? "$" + (stressUsd / 1e6).toFixed(1) + "M" : "n/a"}`);

    const exits: Record<ExitKind, ExitDetail> = {
      market: { check: marketCheck, curve: marketCurve, extra: { routes: routeLabels } },
      issuer_instant: { check: instantCheck, curve: instantCurve, extra: instantExtra },
      issuer_queued: { check: queuedCheck, curve: [], extra: queuedExtra },
    };
    out.push({
      symbol: t.symbol,
      mint: t.mint,
      decimals: dec,
      suppliedUsd: t.suppliedUsd,
      markets: exposure,
      attribution: { method: attr.method, debtUsd: attr.debtUsd, upperBoundDebtUsd: attr.upperBoundDebtUsd, note: attr.note },
      reference,
      stressUsd,
      stressIsUpperBound: stressDebt.method === "upper_bound",
      exits,
      assessment,
      history,
      pools,
      onchain: cgTok ? { reserveUsd: cgTok.reserveUsd, volume24hUsd: cgTok.volume24hUsd } : null,
      stressDaysOfVolume: stressUsd && cgTok?.volume24hUsd ? stressUsd / cgTok.volume24hUsd : null,
      tickers,
      issuerNotes: issuer.links.length ? { name: issuer.name, links: issuer.links } : null,
    });
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: nowIso(),
    durationMs: Date.now() - t0,
    coverage: { lenders: ["kamino"], note: "Kamino only for now. More lenders coming." },
    thresholds: {
      stressFraction: CONFIG.stressFraction,
      greenMaxLoss: CONFIG.greenMaxLoss,
      yellowMaxLoss: CONFIG.yellowMaxLoss,
      maxCheckAgeMs: CONFIG.maxCheckAgeMs,
      minSamples: CONFIG.minSamples,
    },
    sources: [...health.values()],
    tokens: out.filter((t) => t.assessment !== null),
    liquidReserves: out.filter((t) => t.assessment === null),
  };
}

export function referencePrices(onchain: number | null, simple: number | null, jup: number | null): ReferencePrices {
  const sizing = jup ?? onchain;
  const base = { coingeckoOnchain: onchain, coingeckoSimple: simple, jupiterImplied: jup, sizingPrice: sizing, jupiterGapVsCoingecko: jup !== null && onchain !== null ? priceGap(jup, onchain) : null };
  if (onchain === null) return { ...base, status: "missing", note: "CoinGecko has no onchain price for this token." };
  const pairs: [string, number | null][] = [["CoinGecko simple price", simple], ["Jupiter quote", jup]];
  const off = pairs.filter(([, p]) => p !== null && pricesConflict(p as number, onchain, CONFIG.priceConflictTolerance));
  if (off.length) {
    return { ...base, status: "conflict", note: `${off.map(([n, p]) => `${n} ${(p as number).toPrecision(4)}`).join(" and ")} differ from CoinGecko's onchain price ${onchain.toPrecision(4)} by more than ${CONFIG.priceConflictTolerance * 100}%.` };
  }
  return { ...base, status: "ok" };
}
