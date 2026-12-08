import Link from "next/link";
import { CONFIG } from "@/config/jiguck";
import { COVERAGE_LABEL_NOTE, LABEL_TITLE } from "@/lib/copy";
import { EXIT_NAME } from "@/lib/engine/label";
import type { ExitKind } from "@/lib/engine/types";
import { exitBrief } from "@/lib/exit-brief";
import { ago, lossRange, usd } from "@/lib/format";
import type { CurvePoint, TokenSnapshot } from "@/lib/snapshot";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";
import { LabelChip } from "./LabelChip";
import { TokenAvatar } from "./TokenAvatar";

export const EXIT_ICON: Record<ExitKind, IconName> = { market: "market", issuer_instant: "issuer", issuer_queued: "clock" };
const KINDS: ExitKind[] = ["market", "issuer_instant", "issuer_queued"];
const SIZES = [100_000, 1_000_000, 5_000_000];

function point(curve: CurvePoint[], size: number): CurvePoint | undefined {
  return curve.find((c) => c.sizeUsd === size);
}

function tone(loss: number | null): string {
  if (loss === null) return "t-none";
  return loss <= CONFIG.greenMaxLoss ? "t-good" : loss <= CONFIG.yellowMaxLoss ? "t-warn" : "t-bad";
}

export function TokenCard({ t, now }: { t: TokenSnapshot; now: Date }) {
  const a = t.assessment!;
  const debt = t.stressUsd === null ? null : t.stressUsd / CONFIG.stressFraction;
  const checkedAt = t.exits.market.check.checkedAt;
  const marketNames = t.markets.map((m) => m.name);

  return (
    <article className="card" data-label={a.label}>
      <header className="card-head">
        <div className="id">
          <TokenAvatar symbol={t.symbol} />
          <div style={{ minWidth: 0 }}>
            <h3 className="sym">
              <Link href={`/token/${t.mint}`}>{t.symbol}</Link>
            </h3>
            <p>
              {usd(t.suppliedUsd)} on Kamino
              {marketNames.length > 0 && <> · {marketNames.length === 1 ? marketNames[0] : `${marketNames.length} markets`}</>}
            </p>
          </div>
        </div>
        <div className="chip-wrap">
          <LabelChip label={a.label} />
          <span className="tiny">{LABEL_TITLE[a.label]}</span>
        </div>
      </header>

      <p className="why">{a.reasons[0]?.detail}</p>

      <div className="stress">
        <span className="kicker" style={{ margin: 0 }}>Stress amount</span>
        {t.stressUsd === null ? (
          <b>Cannot be computed</b>
        ) : (
          <>
            <b className="num">{usd(t.stressUsd)}</b>
            <span className="tiny">
              {t.stressIsUpperBound
                ? `25% of the most debt it could back (${usd(debt)}); its actual debt is not attributable`
                : `25% of the ${usd(debt)} of debt it backs`}
            </span>
          </>
        )}
      </div>

      <div className="meter" role="group" aria-label={`${t.symbol}: loss when selling on the market`}>
        <div className="meter-cap">
          <span>Sell on market</span>
          <span>Loss</span>
        </div>
        {SIZES.map((s) => {
          const p = point(t.exits.market.curve, s);
          const max = p?.lossMax ?? null;
          const text = !p ? "n/a" : max === null ? "no route" : lossRange(p.lossMin, p.lossMax);
          return (
            <div className="meter-row" key={s}>
              <span className="lab">{usd(s, 0)}</span>
              <span className="track" aria-hidden="true">
                <i className={tone(max)} style={{ width: `${max === null ? 0 : Math.max(1.5, Math.min(100, max * 100))}%` }} />
              </span>
              <span className="val num">{text}</span>
            </div>
          );
        })}
      </div>

      <ul className="exits">
        {KINDS.map((k) => {
          const b = exitBrief(k, a.exits[k]);
          return (
            <li key={k} className={`tone-${b.tone}`}>
              <span className="ico"><Icon name={EXIT_ICON[k]} /></span>
              <span>
                <b>{EXIT_NAME[k]}</b>
                {b.text}
              </span>
            </li>
          );
        })}
      </ul>

      <footer className="card-foot">
        <span className="tiny">
          {COVERAGE_LABEL_NOTE} Checked {ago(checkedAt, now)}.
        </span>
        <Link href={`/token/${t.mint}`} className="go" aria-label={`Details for ${t.symbol}`}>
          Details <Icon name="arrow" />
        </Link>
      </footer>
    </article>
  );
}
