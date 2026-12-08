import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Icon } from "@/components/Icon";
import { LabelGuide } from "@/components/LabelGuide";
import { StatusBar } from "@/components/StatusBar";
import { SummaryStrip } from "@/components/SummaryStrip";
import { TokenAvatar } from "@/components/TokenAvatar";
import { TokenCard } from "@/components/TokenCard";
import { TokenTable } from "@/components/TokenTable";
import { CONFIG } from "@/config/jiguck";
import { loadSnapshot } from "@/lib/data";
import type { Label } from "@/lib/engine/types";
import { lossRange, usd } from "@/lib/format";

// Rendered per request so a failed load is never frozen into the page. The data fetch itself is cached for 5 minutes.
export const dynamic = "force-dynamic";

const FILTERS: { id: string; text: string; label?: Label }[] = [
  { id: "all", text: "All" },
  { id: "green", text: "Green", label: "GREEN" },
  { id: "yellow", text: "Yellow", label: "YELLOW" },
  { id: "red", text: "Red", label: "RED" },
  { id: "unknown", text: "Unknown", label: "UNKNOWN" },
];

export default async function Home() {
  const now = new Date();
  const r = await loadSnapshot(now);
  const tokens = r.ok ? [...r.snapshot.tokens].sort((a, b) => b.suppliedUsd - a.suppliedUsd) : [];
  const count = (l?: Label) => tokens.filter((t) => !l || t.assessment?.label === l).length;

  return (
    <main className="wrap">
      <header className="hero">
        <p className="eyebrow"><Icon name="shield" /> Collateral exit monitor for Kamino</p>
        <h1>See what&apos;s really <em>backing your yield.</em></h1>
        <p className="lede">
          People lend stablecoins on Kamino. Borrowers post other tokens as collateral. If loans go bad, that collateral has to be turned into
          cash. For each token, Jiguck shows how it can actually be sold, and how much of that is possible now.
        </p>
        <div className="hero-actions">
          <Link className="btn btn-primary" href="/wallet"><Icon name="wallet" /> What backs my deposit?</Link>
          <a className="btn" href="#collateral">Browse collateral <Icon name="arrow" /></a>
        </div>
      </header>

      {!r.ok ? (
        <p className="alert alert-bad" role="alert">
          Data is unavailable right now. {r.error} Nothing is shown rather than showing old or invented numbers.
        </p>
      ) : (
        <>
          <StatusBar snapshot={r.snapshot} stale={r.stale} now={now} />
          <SummaryStrip tokens={tokens} />
          <LabelGuide />

          <section aria-labelledby="collateral-h" id="collateral">
            <div className="section-head">
              <h2 id="collateral-h">Collateral with {usd(CONFIG.minCollateralUsd, 0)} or more on Kamino</h2>
            </div>
            <div className="results">
              <div className="toolbar">
                <div className="filters" role="radiogroup" aria-label="Filter by label">
                  {FILTERS.map((f, i) => (
                    <span key={f.id} style={{ display: "contents" }}>
                      <input type="radio" name="f" id={`f-${f.id}`} defaultChecked={i === 0} />
                      <label htmlFor={`f-${f.id}`}>
                        {f.text}
                        <span>{count(f.label)}</span>
                      </label>
                    </span>
                  ))}
                </div>
                <div className="filters views" role="radiogroup" aria-label="Choose a view">
                  <input type="radio" name="v" id="v-cards" defaultChecked />
                  <label htmlFor="v-cards">Cards</label>
                  <input type="radio" name="v" id="v-table" />
                  <label htmlFor="v-table">Table</label>
                </div>
              </div>
              <div className="grid">
                {tokens.map((t) => (
                  <TokenCard key={t.mint} t={t} now={now} />
                ))}
              </div>
              <TokenTable tokens={tokens} />
            </div>
          </section>

          <section aria-labelledby="reserves">
            <div className="section-head">
              <h2 id="reserves">Liquid reserves</h2>
            </div>
            <p className="muted small">
              Mostly cash that lenders deposited to be borrowed, not collateral backing loans, so they are not given a label. Market depth only.
            </p>
            <div className="table-card scroll-x">
              <table className="reserve-table">
                <thead>
                  <tr>
                    <th scope="col">Token</th>
                    <th scope="col">On Kamino</th>
                    <th scope="col">Loss at $1M</th>
                    <th scope="col">Loss at $5M</th>
                  </tr>
                </thead>
                <tbody>
                  {r.snapshot.liquidReserves.map((t) => {
                    const at = (s: number) => {
                      const p = t.exits.market.curve.find((c) => c.sizeUsd === s);
                      return !p ? "n/a" : p.lossMax === null ? "no route" : lossRange(p.lossMin, p.lossMax);
                    };
                    return (
                      <tr key={t.mint}>
                        <th scope="row">
                          <Link href={`/token/${t.mint}`} style={{ display: "inline-flex", gap: 10, alignItems: "center", color: "var(--text)" }}>
                            <TokenAvatar symbol={t.symbol} size="sm" />
                            {t.symbol}
                          </Link>
                        </th>
                        <td>{usd(t.suppliedUsd)}</td>
                        <td>{at(1_000_000)}</td>
                        <td>{at(5_000_000)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <Footer />
    </main>
  );
}
