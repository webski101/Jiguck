import { EXIT_EXPLANATION, LABEL_DEFINITION, STRESS_EXPLANATION } from "@/lib/copy";
import type { Label } from "@/lib/engine/types";
import { LabelChip } from "./LabelChip";

const ORDER: Label[] = ["GREEN", "YELLOW", "RED", "UNKNOWN"];

export function LabelGuide() {
  return (
    <details className="guide">
      <summary>How to read this</summary>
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
  );
}
