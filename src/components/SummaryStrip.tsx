import type { Label } from "@/lib/engine/types";
import { usd } from "@/lib/format";
import type { TokenSnapshot } from "@/lib/snapshot";
import { LabelChip } from "./LabelChip";

const ORDER: Label[] = ["GREEN", "YELLOW", "RED", "UNKNOWN"];
const MEANING: Record<Label, string> = {
  GREEN: "Instant exit, 5% loss or less",
  YELLOW: "Up to 15% loss, or queued only",
  RED: "Every exit checked, none covers it",
  UNKNOWN: "Not enough data to say",
};

/** The five-second answer: how the collateral value splits across the four labels. */
export function SummaryStrip({ tokens }: { tokens: TokenSnapshot[] }) {
  const sums: Record<Label, { usd: number; n: number }> = {
    GREEN: { usd: 0, n: 0 },
    YELLOW: { usd: 0, n: 0 },
    RED: { usd: 0, n: 0 },
    UNKNOWN: { usd: 0, n: 0 },
  };
  for (const t of tokens) {
    if (!t.assessment) continue;
    sums[t.assessment.label].usd += t.suppliedUsd;
    sums[t.assessment.label].n++;
  }
  const total = ORDER.reduce((s, l) => s + sums[l].usd, 0);
  if (total <= 0) return null;

  return (
    <section className="summary" aria-label="Summary">
      <div className="summary-top">
        <div>
          <p className="kicker">Collateral tracked on Kamino</p>
          <p className="big num">{usd(total)}</p>
        </div>
        <p className="muted small" style={{ maxWidth: "38ch" }}>
          {tokens.length} tokens, split by how they can be turned into cash. UNKNOWN means not enough data, not danger. It stays UNKNOWN when an
          issuer publishes no redemption limit or when price sources disagree, because a guess could be wrong either way.
        </p>
      </div>
      <div className="stackbar" role="img" aria-label={ORDER.map((l) => `${l} ${Math.round((sums[l].usd / total) * 100)}%`).join(", ")}>
        {ORDER.filter((l) => sums[l].usd > 0).map((l) => (
          <span key={l} className={`seg-${l}`} style={{ flex: sums[l].usd }} />
        ))}
      </div>
      <div className="legend">
        {ORDER.map((l) => (
          <div className="legend-item" key={l}>
            <LabelChip label={l} small />
            <b className="num">{usd(sums[l].usd)}</b>
            <span className="tiny">
              {sums[l].n} token{sums[l].n === 1 ? "" : "s"} · {MEANING[l]}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
