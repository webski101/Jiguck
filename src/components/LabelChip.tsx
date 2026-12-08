import type { Label } from "@/lib/engine/types";
import { LABEL_TITLE } from "@/lib/copy";

/** Colour is never the only signal: the label name is always written out. */
export function LabelChip({ label }: { label: Label }) {
  return (
    <span className={`chip chip-${label.toLowerCase()}`} title={LABEL_TITLE[label]}>
      <span className="chip-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
