import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Icon } from "@/components/Icon";
import { LabelChip } from "@/components/LabelChip";
import { LossChart } from "@/components/LossChart";
import type { ChartSeries } from "@/components/LossChart";
import { Sparkline } from "@/components/Sparkline";
import { StatusBar } from "@/components/StatusBar";
import { EXIT_ICON } from "@/components/TokenCard";
import { TokenAvatar } from "@/components/TokenAvatar";
import { CONFIG } from "@/config/jiguck";
import { BOUND_NOTE, COVERAGE_LABEL_NOTE, EXIT_EXPLANATION, LABEL_DEFINITION, LABEL_TITLE, STRESS_EXPLANATION } from "@/lib/copy";
import { findToken } from "@/lib/data";
import { detectChanges, describeChange, timeline } from "@/lib/history";
import { loadHistory } from "@/lib/history-data";
import type { HistoryResult } from "@/lib/history-data";
import { EXIT_NAME } from "@/lib/engine/label";
import type { ExitKind } from "@/lib/engine/types";
import { exitBrief } from "@/lib/exit-brief";
import { ago, lossRange, pct, usd } from "@/lib/format";
import type { CurvePoint, Snapshot, TokenSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

const KINDS: ExitKind[] = ["market", "issuer_instant", "issuer_queued"];

export const metadata: Metadata = { title: "Token | Jiguck" };

function curveCell(p: CurvePoint): string {
  if (p.lossMax === null) return p.noRoute > 0 ? "no route" : "n/a";
  return lossRange(p.lossMin, p.lossMax);
}

function Extra({ extra }: { extra: Record<string, any> | undefined }) {
  if (!extra) return null;
  const peak = extra.peakProceeds;
  const s = extra.state;
  const pool: number[] | undefined = Array.isArray(extra.poolCapacityUsd) ? extra.poolCapacityUsd : undefined;
  if (!peak && !s && !(pool && pool.length)) return null;
  return (
    <dl className="facts">
      {pool && pool.length > 0 && (
        <>
          <dt>Cash the instant-unstake pool holds</dt>
          <dd>about {usd(Math.min(...pool), 0)} of SOL</dd>
        </>
      )}
      {peak && (
        <>
          <dt>Most cash one sale can raise</dt>
          <dd>
            {usd(peak.proceedsUsd, 2)} for {Math.round(peak.onycSold).toLocaleString("en-US")} tokens. Selling more returns less, then nothing.
          </dd>
        </>
      )}
      {s && (
        <>
          <dt>Cash in the redemption vault</dt>
          <dd>{usd(s.vaultUsdg, 2)}</dd>
          <dt>Pending redemption requests</dt>
          <dd>{Number(s.pendingRedemptionsOnyc).toLocaleString("en-US")} tokens</dd>
          <dt>Instant sell fee</dt>
          <dd>{s.propAmmSellFeeBps !== undefined ? `${s.propAmmSellFeeBps / 100}%` : "n/a"}</dd>
        </>
      )}
    </dl>
  );
}

const toPoints = (curve: CurvePoint[]) =>
  curve.map((p) => ({ x: p.sizeUsd, lo: p.lossMin, hi: p.lossMax, noRoute: p.lossMax === null && p.noRoute > 0 }));

export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const now = new Date();
  const r = await findToken(mint);
  const hist = await loadHistory();

  return (
    <main className="wrap">
      <nav className="crumbs">
        <Link href="/"><Icon name="back" /> All collateral</Link>
      </nav>

      {!r.ok ? (
        <p className="alert alert-bad" role="alert">
          Data is unavailable right now. {r.error} Nothing is shown rather than showing old or invented numbers.
        </p>
      ) : !r.token ? (
        notFound()
      ) : (
        <Body t={r.token} snapshot={r.snapshot} stale={r.stale} now={now} hist={hist} />
      )}
      <Footer />
    </main>
  );
}

function Body({ t, snapshot, stale, now, hist }: { t: TokenSnapshot; snapshot: Snapshot; stale: boolean; now: Date; hist: HistoryResult }) {
  const a = t.assessment;
  const debt = t.stressUsd === null ? null : t.stressUsd / CONFIG.stressFraction;
  // CoinGecko's ticker list also contains Solana pools named by raw mint addresses. Those are not exchange listings.
  const exchangeTickers = t.tickers.filter((k) => !/[A-Za-z0-9]{25,}/.test(k.pair));

  const series: ChartSeries[] = [
    { id: "market", name: "Market (Jupiter)", tone: "s1" as const, points: toPoints(t.exits.market.curve) },
    { id: "issuer", name: "Issuer, instant", tone: "s2" as const, points: toPoints(t.exits.issuer_instant.curve) },
  ].filter((s) => s.points.length > 0);

  const stressMarket = t.exits.market.curve.find((p) => p.isStress);

  return (
    <>
      <header className="t-hero">
        <div className="row">
          <TokenAvatar symbol={t.symbol} size="lg" />
          <div>
            <h1>{t.symbol}</h1>
            <p className="muted small">{usd(t.suppliedUsd)} supplied as collateral on Kamino</p>
          </div>
          {a && (
            <div className="chip-wrap" style={{ marginLeft: "auto" }}>
              <LabelChip label={a.label} />
              <span className="tiny">{LABEL_TITLE[a.label]}</span>
            </div>
          )}
        </div>
        {a ? (
          <>
            <p className="why" style={{ fontSize: "1.05rem" }}>{a.reasons[0]?.detail}</p>
            <p className="muted small">{LABEL_DEFINITION[a.label]}</p>
            {a.bounded && <p className="muted small">{BOUND_NOTE}</p>}
            <p className="tiny">{COVERAGE_LABEL_NOTE}</p>
          </>
        ) : (
          <p className="muted">Liquid reserve: shown for market depth only, so it has no label.</p>
        )}
      </header>

      <div className="kpis" style={{ marginTop: 12 }}>
        <div className="kpi">
          <span className="k">Stress amount</span>
          <span className="v num">{t.stressUsd === null ? "n/a" : usd(t.stressUsd)}</span>
          <span className="s">{t.stressUsd === null ? "Cannot be computed" : t.stressIsUpperBound ? `25% of at most ${usd(debt)}` : `25% of ${usd(debt)} debt`}</span>
        </div>
        <div className="kpi">
          <span className="k">Market sale at stress</span>
          <span className="v num">{stressMarket ? curveCell(stressMarket) : "n/a"}</span>
          <span className="s">loss, via Jupiter</span>
        </div>
        <div className="kpi">
          <span className="k">24h volume</span>
          <span className="v num">{t.onchain ? usd(t.onchain.volume24hUsd) : "n/a"}</span>
          <span className="s">{t.stressDaysOfVolume !== null ? `stress = ${t.stressDaysOfVolume.toFixed(1)} days of it` : "on Solana"}</span>
        </div>
        <div className="kpi">
          <span className="k">90-day drawdown</span>
          <span className="v num">{t.history ? pct(t.history.maxDrawdown) : "n/a"}</span>
          <span className="s">{t.history ? `worst day ${pct(t.history.worstDayFall)}` : "no CoinGecko history"}</span>
        </div>
      </div>

      <StatusBar snapshot={snapshot} stale={stale} now={now} />

      <section className="panel" aria-labelledby="curve-h">
        <h2 id="curve-h">Loss when selling, by size</h2>
        <p className="panel-sub">
          How much value is lost selling this much at once. The dashed line is the stress amount. {STRESS_EXPLANATION}
        </p>
        <LossChart series={series} stressUsd={t.stressUsd} />
      </section>

      <section className="panel" aria-labelledby="exits-h">
        <h2 id="exits-h">Three ways to turn it into cash</h2>
        <p className="panel-sub">{EXIT_EXPLANATION.note}</p>
        <div className="exit-grid">
          {KINDS.map((k) => {
            const d = t.exits[k];
            const sum = a?.exits[k];
            const brief = sum ? exitBrief(k, sum) : null;
            return (
              <article key={k} className="exit-card">
                <h3>
                  <span className="ico"><Icon name={EXIT_ICON[k]} /></span>
                  {EXIT_NAME[k]}
                </h3>
                <p className="muted small">{EXIT_EXPLANATION[k]}</p>
                {brief && <p className={`why tone-text-${brief.tone}`}>{brief.text}</p>}
                {d.curve.length > 0 && (
                  <table className="mini" aria-label={`${EXIT_NAME[k]} loss by size`}>
                    <thead>
                      <tr>
                        <th scope="col">Sale size</th>
                        <th scope="col">Loss</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.curve.map((p) => (
                        <tr key={p.sizeUsd}>
                          <th scope="row">{usd(p.sizeUsd, 0)}{p.isStress ? " (stress)" : ""}</th>
                          <td>{curveCell(p)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <Extra extra={d.extra as Record<string, any> | undefined} />
                {d.check.note && <p className="muted small">{d.check.note}</p>}
                <p className="tiny">
                  {d.check.sampleCount} samples · checked {ago(d.check.checkedAt, now)}
                  {d.check.sourceUrl && (
                    <>
                      {" · "}
                      <a href={d.check.sourceUrl} rel="noopener noreferrer">source</a>
                    </>
                  )}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="panel" aria-labelledby="hist-h">
        <h2 id="hist-h">Label history</h2>
        {!hist.ok ? (
          <p className="muted small">History is unavailable right now. {hist.error}</p>
        ) : !hist.history ? (
          <p className="muted small">History has not started yet. It begins at the first hourly check after this feature was added; nothing earlier is guessed.</p>
        ) : (
          (() => {
            const tl = timeline(hist.history, t.mint);
            const mine = detectChanges(hist.history).filter((c) => c.mint === t.mint);
            if (tl.length === 0) return <p className="muted small">No checks recorded for this token yet.</p>;
            return (
              <>
                <div className="strip" role="img" aria-label={`Label for each hourly check, oldest first. ${tl.length} checks. Latest: ${tl[tl.length - 1].label}.`}>
                  {tl.map((x) => (
                    <i key={x.t} className={`s-${x.label}`} title={`${new Date(x.t).toUTCString().slice(5, 22)} UTC: ${x.label}`} />
                  ))}
                </div>
                <p className="tiny">
                  {tl.length} hourly check{tl.length === 1 ? "" : "s"}, oldest on the left. Green, yellow, red and grey are GREEN, YELLOW, RED and UNKNOWN. A missed hour is a gap, not a guess.
                </p>
                {mine.length === 0 ? (
                  <p className="muted small">The label has not changed since the record began.</p>
                ) : (
                  <ul className="changes">
                    {mine.map((c) => (
                      <li key={c.confirmedAt} data-direction={c.direction} className="plain">
                        <p className="muted small">{describeChange(c)}</p>
                        <div className="tiny muted">{ago(c.confirmedAt, now)}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="tiny"><Link href="/changes">All changes and the alert feed</Link></p>
              </>
            );
          })()
        )}
      </section>

      <section className="panel" aria-labelledby="price-h">
        <h2 id="price-h">Price</h2>
        <div className="kpis">
          <div className="kpi"><span className="k">CoinGecko onchain</span><span className="v num">{t.reference.coingeckoOnchain?.toPrecision(5) ?? "n/a"}</span></div>
          <div className="kpi"><span className="k">CoinGecko coin</span><span className="v num">{t.reference.coingeckoSimple?.toPrecision(5) ?? "n/a"}</span></div>
          <div className="kpi"><span className="k">Jupiter implied</span><span className="v num">{t.reference.jupiterImplied?.toPrecision(5) ?? "n/a"}</span></div>
        </div>
        {t.reference.note && <p className="muted small">{t.reference.note}</p>}
        {t.history ? (
          <>
            <Sparkline series={t.history.series} label={`${t.symbol} price, last ${t.history.days} days`} />
            <p className="tiny">Last {t.history.days} days, daily closes from CoinGecko.</p>
          </>
        ) : (
          <p className="muted small">No price history from CoinGecko for this token.</p>
        )}
      </section>

      <section className="panel" aria-labelledby="pools-h">
        <h2 id="pools-h">Where it is traded on Solana</h2>
        {t.onchain && (
          <p className="panel-sub">
            Pool size is shown for context only; the cost of a sale comes from quotes.
          </p>
        )}
        {t.pools.length > 0 ? (
          <div className="table-card scroll-x" style={{ marginTop: 0 }}>
            <table className="reserve-table">
              <thead>
                <tr>
                  <th scope="col">Pool</th>
                  <th scope="col">Venue</th>
                  <th scope="col">Reserve</th>
                  <th scope="col">24h volume</th>
                </tr>
              </thead>
              <tbody>
                {t.pools.map((p) => (
                  <tr key={p.address}>
                    <th scope="row">{p.name}</th>
                    <td>{p.dex}</td>
                    <td>{usd(p.reserveUsd)}</td>
                    <td>{usd(p.volume24hUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted small">CoinGecko lists no pools for this token.</p>
        )}
        {exchangeTickers.length > 0 && (
          <>
            <h3>Also listed outside Solana</h3>
            <ul className="plain small">
              {exchangeTickers.map((k, i) => (
                <li key={i}>
                  {k.exchange} {k.pair}: volume {usd(k.volumeUsd)}, cost to move price down 2% {usd(k.costToMoveDownUsd)}
                  {k.stale && " (stale)"}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="markets-h">
        <h2 id="markets-h">Kamino markets that accept it</h2>
        <div className="table-card scroll-x" style={{ marginTop: 0 }}>
          <table className="reserve-table">
            <thead>
              <tr>
                <th scope="col">Market</th>
                <th scope="col">Token supplied</th>
                <th scope="col">Share of collateral</th>
                <th scope="col">Market debt</th>
                <th scope="col">Debt assigned</th>
              </tr>
            </thead>
            <tbody>
              {t.markets.map((m) => (
                <tr key={m.marketId}>
                  <th scope="row">{m.name}</th>
                  <td>{usd(m.tokenSuppliedUsd)}</td>
                  <td>{pct(m.collateralShare)}</td>
                  <td>{usd(m.marketDebtUsd)}</td>
                  <td>{m.attributable ? "Yes" : "Not attributable"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="tiny">{t.attribution.note} Where a market holds several collateral types, its debt is not assigned to one token.</p>
      </section>

      {t.issuerNotes && t.issuerNotes.links.length > 0 && (
        <section className="panel">
          <h2>Issuer: {t.issuerNotes.name}</h2>
          <ul className="plain small">
            {t.issuerNotes.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} rel="noopener noreferrer">{l.label}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
