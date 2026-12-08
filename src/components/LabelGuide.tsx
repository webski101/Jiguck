import { EXIT_EXPLANATION, LABEL_DEFINITION, STRESS_EXPLANATION } from "@/lib/copy";
import type { Label } from "@/lib/engine/types";
import { LabelChip } from "./LabelChip";

const ORDER: Label[] = ["GREEN", "YELLOW", "RED", "UNKNOWN"];

export function LabelGuide() {
  return (
    <>
      <ol className="steps" style={{ listStyle: "none", padding: 0 }}>
        <li className="step">
          <span className="step-n">1</span>
          <span>
            <b>Imagine a bad day</b>
            Jiguck assumes a quarter of the debt a token backs has to be repaid by selling it. That is the stress amount.
          </span>
        </li>
        <li className="step">
          <span className="step-n">2</span>
          <span>
            <b>Check three exits</b>
            Sell on the market, sell to the issuer now, or ask the issuer to redeem and wait. Each is measured on its own.
          </span>
        </li>
        <li className="step">
          <span className="step-n">3</span>
          <span>
            <b>Read the label</b>
            GREEN, YELLOW, RED or UNKNOWN. Missing data is never shown as green or red.
          </span>
        </li>
      </ol>
      <details className="guide">
        <summary>Full definitions</summary>
        <p>{STRESS_EXPLANATION}</p>
        <ul className="plain">
          <li><strong>Market:</strong> {EXIT_EXPLANATION.market}</li>
          <li><strong>Issuer, instant:</strong> {EXIT_EXPLANATION.issuer_instant}</li>
          <li><strong>Issuer, queued:</strong> {EXIT_EXPLANATION.issuer_queued}</li>
        </ul>
        <p className="muted small">{EXIT_EXPLANATION.note}</p>
        <dl className="defs">
          {ORDER.map((l) => (
            <div key={l}>
              <dt><LabelChip label={l} /></dt>
              <dd>{LABEL_DEFINITION[l]}</dd>
            </div>
          ))}
        </dl>
        <p className="muted small">
          Thresholds are a starting proposal and live in one config file. Where a market backs its debt with several collateral types, the debt
          is not assigned to one token: the label uses the most the token could possibly back and says so.
        </p>
      </details>
    </>
  );
}
