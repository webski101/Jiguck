import type { Label } from "@/lib/engine/types";
import { LABEL_TITLE } from "@/lib/copy";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";

const ICON: Record<Label, IconName> = { GREEN: "check", YELLOW: "alert", RED: "x", UNKNOWN: "help" };

/** Colour is never the only signal: each label has its own icon, and the name is always written out. */
export function LabelChip({ label, small = false }: { label: Label; small?: boolean }) {
  return (
    <span className={`chip chip-${label.toLowerCase()}${small ? " chip-sm" : ""}`} title={LABEL_TITLE[label]}>
      <Icon name={ICON[label]} />
      {label}
    </span>
  );
}
