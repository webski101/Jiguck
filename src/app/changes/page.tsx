import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Icon } from "@/components/Icon";
import { LabelChip } from "@/components/LabelChip";
import { TokenAvatar } from "@/components/TokenAvatar";
import { COVERAGE_BANNER } from "@/lib/copy";
import { ago } from "@/lib/format";
import { describeChange, detectChanges } from "@/lib/history";
import { loadHistory } from "@/lib/history-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Changes | Jiguck" };

const DIRECTION_TEXT = { better: "Looks easier to sell", worse: "Looks harder to sell", data: "Data changed" } as const;

export default async function ChangesPage() {
  const now = new Date();
  const r = await loadHistory();
  const history = r.ok ? r.history : null;
  const changes = history ? detectChanges(history) : [];
  const first = history?.entries[0]?.t;
  const runs = history?.entries.length ?? 0;

  return (
    <main className="wrap">
      <nav className="crumbs">
        <Link href="/"><Icon name="back" /> All collateral</Link>
      </nav>
      <header className="hero">
        <p className="eyebrow"><Icon name="clock" /> History and alerts</p>
        <h1>What <em>changed</em></h1>
        <p className="lede">
          Every hour Jiguck re-checks each token and keeps a short record. When a label changes and stays changed for a second check, it is listed here.
        </p>
        <p className="muted small" role="note">{COVERAGE_BANNER}</p>
      </header>

      {!r.ok && <p className="alert alert-bad" role="alert"><Icon name="alert" /> History is unavailable right now. {r.error} Nothing is shown rather than guessing.</p>}

      {r.ok && !history && (
        <section className="panel">
          <h2>History has not started yet</h2>
          <p className="muted">The record begins at the first hourly check after this feature was added. Nothing before that is filled in or guessed. Check back after the next run.</p>
        </section>
      )}

      {r.ok && history && (
        <>
          <p className="muted small">
            {runs} hourly check{runs === 1 ? "" : "s"} recorded since {first ? new Date(first).toUTCString().slice(5, 22) + " UTC" : "n/a"}, kept for 30 days. A missed hour is a gap, not a guess.
          </p>
          <section className="panel" aria-labelledby="chg-h">
            <h2 id="chg-h">Label changes</h2>
            {changes.length === 0 ? (
              <p className="muted">
                No label has changed since the record began{runs < 3 ? " (it needs at least three checks to confirm a change)" : ""}. That is itself useful: the picture on the overview has been stable.
              </p>
            ) : (
              <ul className="changes">
                {changes.map((c) => (
                  <li key={`${c.mint}-${c.confirmedAt}`} data-direction={c.direction}>
                    <TokenAvatar symbol={c.symbol} size="sm" />
                    <div>
                      <p>
                        <Link href={`/token/${c.mint}`}><b>{c.symbol}</b></Link> <LabelChip label={c.from} small /> <span aria-hidden="true">→</span> <LabelChip label={c.to} small />
                      </p>
                      <p className="muted small">{describeChange(c)}</p>
                    </div>
                    <div className="tiny muted">{DIRECTION_TEXT[c.direction]}<br />{ago(c.confirmedAt, now)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section className="panel" aria-labelledby="alerts-h">
        <h2 id="alerts-h">Get alerts</h2>
        <p className="muted">
          There are no accounts and nothing to sign. Add the feed to any reader, or to a Slack or Discord channel with an RSS app, and you will see each confirmed change.
        </p>
        <p><a className="btn btn-primary" href="/changes/feed.xml"><Icon name="link" /> Atom feed of changes</a></p>
        <p className="muted small">
          A change is listed only when the new label shows in two checks in a row, so one noisy quote does not raise an alert. UNKNOWN changes say what the data shows, not that anything got safer or riskier.
          A quote is an estimate at one moment.
        </p>
      </section>
      <Footer />
    </main>
  );
}
