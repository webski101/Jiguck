import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer } from "@/components/Footer";
import { LabelChip } from "@/components/LabelChip";
import { Sparkline } from "@/components/Sparkline";
import { StatusBar } from "@/components/StatusBar";
import { CONFIG } from "@/config/jiguck";
import { BOUND_NOTE, COVERAGE_BANNER, COVERAGE_LABEL_NOTE, EXIT_EXPLANATION, LABEL_DEFINITION, LABEL_TITLE, STRESS_EXPLANATION } from "@/lib/copy";
import { findToken } from "@/lib/data";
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
  if (!peak && !s) return null;
  return (
    <dl className="facts">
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

export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const now = new Date();
  const r = await findToken(mint);

  return (
    <main className="wrap">
      <nav className="crumbs">
        <Link href="/">← All collateral</Link>
      </nav>
      <p className="banner" role="note">{COVERAGE_BANNER}</p>

      {!r.ok ? (
        <p className="alert alert-bad" role="alert">
          Data is unavailable right now. {r.error} Nothing is shown rather than showing old or invented numbers.
        </p>
      ) : !r.token ? (
        notFound()
      ) : (
        <Body t={r.token} snapshot={r.snapshot} stale={r.stale} now={now} />
      )}
      <Footer />
    </main>
  );
}

function Body({ t, snapshot, stale, now }: { t: TokenSnapshot; snapshot: Snapshot; stale: boolean; now: Date }) {
  const a = t.assessment;
  const debt = t.stressUsd === null ? null : t.stressUsd / CONFIG.stressFraction;
  // CoinGecko's ticker list also contains Solana pools named by raw mint addresses. Those are not exchange listings.
  const exchangeTickers = t.tickers.filter((k) => !/[A-Za-z0-9]{25,}/.test(k.pair));

  return (
    <>
      <header className="hero">
        <div className="card-head">
          <div>
            <h1>{t.symbol}</h1>
            <p className="muted small">{usd(t.suppliedUsd)} supplied as collateral on Kamino</p>
          </div>
          {a && (
            <div className="chip-wrap">
              <LabelChip label={a.label} />
              <span className="muted tiny">{LABEL_TITLE[a.label]}</span>
            </div>
          )}
        </div>
        {a ? (
          <>
            <p className="why">{a.reasons[0]?.detail}</p>
            <p className="muted small">{LABEL_DEFINITION[a.label]}</p>
            {a.bounded && <p className="muted small">{BOUND_NOTE}</p>}
            <p className="muted small">{COVERAGE_LABEL_NOTE}</p>
          </>
        ) : (
          <p className="muted">Liquid reserve: shown for market depth only, so it has no label.</p>
        )}
      </header>

      <StatusBar snapshot={snapshot} stale={stale} now={now} />

      <section className="panel">
        <h2>Stress amount</h2>
        <p>
          {t.stressUsd === null ? "Cannot be computed for this token." : (
            <>
              <strong>{usd(t.stressUsd)}</strong>{" "}
              <span className="muted">
                {t.stressIsUpperBound ? `(25% of the most debt it could back, ${usd(debt)})` : `(25% of the ${usd(debt)} of debt it backs)`}
              </span>
            </>
          )}
        </p>
        <p className="muted small">{STRESS_EXPLANATION}</p>
        <p className="muted small">{t.attribution.note}</p>
      </section>

      <section className="panel">
        <h2>Three ways to turn it into cash</h2>
        <p className="muted small">{EXIT_EXPLANATION.note}</p>
        <div className="exit-grid">
          {KINDS.map((k) => {
            const d = t.exits[k];
            const sum = a?.exits[k];
            const brief = sum ? exitBrief(k, sum) : null;
            return (
              <article key={k} className="exit-card">
                <h3>{EXIT_NAME[k]}</h3>
                <p className="muted small">{EXIT_EXPLANATION[k]}</p>
                {brief && <p className={`why tone-text-${brief.tone}`}>{brief.text}</p>}
                {d.curve.length > 0 && (
                  <table className="mini" aria-label={`${EXIT_NAME[k]} loss by size`}>
                    <thead>
                      <tr>
                        <th scope="col">Sale size</th>
                        <th scope="col">Loss (range of samples)</th>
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
                <p className="muted tiny">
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

      <section className="panel">
        <h2>Prices</h2>
        <dl className="facts">
          <dt>CoinGecko onchain</dt>
          <dd>{t.reference.coingeckoOnchain?.toPrecision(5) ?? "not available"}</dd>
          <dt>CoinGecko coin price</dt>
          <dd>{t.reference.coingeckoSimple?.toPrecision(5) ?? "not available"}</dd>
          <dt>Jupiter implied</dt>
          <dd>{t.reference.jupiterImplied?.toPrecision(5) ?? "not available"}</dd>
        </dl>
        {t.reference.note && <p className="muted small">{t.reference.note}</p>}
        {t.history ? (
          <>
            <Sparkline series={t.history.series} label={`${t.symbol} price, last ${t.history.days} days`} />
            <p className="muted small">
              Last {t.history.days} days: deepest fall from a peak {pct(t.history.maxDrawdown)}, worst single day {pct(t.history.worstDayFall)}.
            </p>
          </>
        ) : (
          <p className="muted small">No price history from CoinGecko for this token.</p>
        )}
      </section>

      <section className="panel">
        <h2>Where it is traded on Solana</h2>
        {t.onchain && (
          <p className="muted small">
            24h volume {usd(t.onchain.volume24hUsd)}
            {t.stressDaysOfVolume !== null && <> · the stress amount is {t.stressDaysOfVolume.toFixed(1)} days of that volume</>}. Pool size
            is shown for context only; sale cost comes from quotes.
          </p>
        )}
        {t.pools.length > 0 ? (
          <div className="scroll-x">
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

      <section className="panel">
        <h2>Kamino markets that accept it</h2>
        <div className="scroll-x">
          <table className="reserve-table">
            <thead>
              <tr>
                <th scope="col">Market</th>
                <th scope="col">Token supplied</th>
                <th scope="col">Share of market collateral</th>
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
        <p className="muted small">
          Where a market holds several collateral types, its debt is not assigned to one token.
        </p>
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
