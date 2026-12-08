import { LabelGuide } from "@/components/LabelGuide";
import { StatusBar } from "@/components/StatusBar";
import { TokenCard } from "@/components/TokenCard";
import { Footer } from "@/components/Footer";
import { CONFIG } from "@/config/jiguck";
import { COVERAGE_BANNER } from "@/lib/copy";
import { loadSnapshot } from "@/lib/data";
import { lossRange, usd } from "@/lib/format";
import Link from "next/link";

// Rendered per request so a failed load is never frozen into the page. The data fetch itself is cached for 5 minutes.
export const dynamic = "force-dynamic";

export default async function Home() {
  const now = new Date();
  const r = await loadSnapshot(now);

  return (
    <main className="wrap">
      <header className="hero">
        <p className="brand">Jiguck</p>
        <h1>See what&apos;s really backing your yield.</h1>
        <p className="lede">
          People lend stablecoins on Kamino. Borrowers post other tokens as collateral. If loans go bad, that collateral has to be turned
          into cash. For each token, here is how it can actually be sold, and how much of that is possible now.
        </p>
        <p className="banner" role="note">{COVERAGE_BANNER}</p>
        <p>
          <Link className="btn" href="/wallet">What backs my deposit?</Link>
        </p>
      </header>

      {!r.ok ? (
        <p className="alert alert-bad" role="alert">
          Data is unavailable right now. {r.error} Nothing is shown rather than showing old or invented numbers.
        </p>
      ) : (
        <>
          <StatusBar snapshot={r.snapshot} stale={r.stale} now={now} />
          <LabelGuide />

          <section aria-labelledby="collateral">
            <h2 id="collateral">Collateral tokens with {usd(CONFIG.minCollateralUsd, 0)} or more on Kamino</h2>
            <div className="grid">
              {r.snapshot.tokens.map((t) => (
                <TokenCard key={t.mint} t={t} now={now} />
              ))}
            </div>
          </section>

          <section aria-labelledby="reserves" className="reserves">
            <h2 id="reserves">Liquid reserves</h2>
            <p className="muted">
              Mostly cash that lenders deposited to be borrowed, not collateral backing loans, so they are not given a label. Market depth only.
            </p>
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
                      <th scope="row"><Link href={`/token/${t.mint}`}>{t.symbol}</Link></th>
                      <td>{usd(t.suppliedUsd)}</td>
                      <td>{at(1_000_000)}</td>
                      <td>{at(5_000_000)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
      <Footer />
    </main>
  );
}
