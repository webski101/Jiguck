import Link from "next/link";
import { CONFIG } from "@/config/jiguck";
import { COVERAGE_LABEL_NOTE, LABEL_TITLE } from "@/lib/copy";
import { EXIT_NAME } from "@/lib/engine/label";
import type { ExitKind } from "@/lib/engine/types";
import { exitBrief } from "@/lib/exit-brief";
import { ago, lossRange, usd } from "@/lib/format";
import type { CurvePoint, TokenSnapshot } from "@/lib/snapshot";
import { LabelChip } from "./LabelChip";

const KINDS: ExitKind[] = ["market", "issuer_instant", "issuer_queued"];
const SIZES = [100_000, 1_000_000, 5_000_000];

function cell(curve: CurvePoint[], size: number): string {
  const p = curve.find((c) => c.sizeUsd === size);
  if (!p) return "n/a";
  if (p.lossMax === null) return p.noRoute > 0 ? "no route" : "n/a";
  return lossRange(p.lossMin, p.lossMax);
}

export function TokenCard({ t, now }: { t: TokenSnapshot; now: Date }) {
  const a = t.assessment!;
  const debt = t.stressUsd === null ? null : t.stressUsd / CONFIG.stressFraction;
  const checkedAt = t.exits.market.check.checkedAt;
  const marketNames = t.markets.map((m) => m.name);

  return (
    <article className="card">
      <header className="card-head">
        <div>
          <h3 className="sym">
            <Link href={`/token/${t.mint}`}>{t.symbol}</Link>
          </h3>
          <p className="muted small">
            {usd(t.suppliedUsd)} on Kamino
            {marketNames.length > 0 && <> · {marketNames.length === 1 ? marketNames[0] : `${marketNames.length} markets`}</>}
          </p>
        </div>
        <div className="chip-wrap">
          <LabelChip label={a.label} />
          <span className="muted tiny">{LABEL_TITLE[a.label]}</span>
        </div>
      </header>

      <p className="why">{a.reasons[0]?.detail}</p>
      {a.bounded && a.reasons.some((r) => r.code === "bound_covers") && (
        <p className="why muted small">{a.reasons.find((r) => r.code === "bound_covers")!.detail}</p>
      )}

      <dl className="stress">
        <dt>Stress amount</dt>
        <dd>
          {t.stressUsd === null ? (
            "Cannot be computed"
          ) : (
            <>
              {usd(t.stressUsd)}{" "}
              <span className="muted small">
                {t.stressIsUpperBound
                  ? `(25% of the most debt it could back, ${usd(debt)}; its actual debt is not attributable)`
                  : `(25% of the ${usd(debt)} of debt it backs)`}
              </span>
            </>
          )}
        </dd>
      </dl>

      <table className="mini" aria-label={`${t.symbol} market loss by sale size`}>
        <thead>
          <tr>
            <th scope="col">Sell on market</th>
            {SIZES.map((s) => (
              <th key={s} scope="col">{usd(s)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Loss</th>
            {SIZES.map((s) => (
              <td key={s}>{cell(t.exits.market.curve, s)}</td>
            ))}
          </tr>
        </tbody>
      </table>

      <ul className="exits">
        {KINDS.map((k) => {
          const b = exitBrief(k, a.exits[k]);
          return (
            <li key={k} className={`tone-${b.tone}`}>
              <span className="exit-name">{EXIT_NAME[k]}</span>
              <span className="exit-text">{b.text}</span>
            </li>
          );
        })}
      </ul>

      <footer className="card-foot">
        <span className="muted tiny">{COVERAGE_LABEL_NOTE}</span>
        <span className="muted tiny">
          Checked {ago(checkedAt, now)} ·{" "}
          <Link href={`/token/${t.mint}`}>Details</Link>
        </span>
      </footer>
    </article>
  );
}
