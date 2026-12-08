import { CONFIG } from "@/config/jiguck";
import type { ExitKind, ExitSummary } from "@/lib/engine/types";
import { lossRange } from "@/lib/format";

export type Tone = "good" | "warn" | "bad" | "muted";

export interface ExitBrief {
  text: string;
  tone: Tone;
}

/** One plain line for an exit, derived only from the engine's own summary. */
export function exitBrief(kind: ExitKind, s: ExitSummary): ExitBrief {
  switch (s.status) {
    case "ok":
      if (s.fillsStress === true && s.minLoss !== null && s.maxLoss !== null) {
        const tone: Tone = s.maxLoss <= CONFIG.greenMaxLoss ? "good" : s.maxLoss <= CONFIG.yellowMaxLoss ? "warn" : "bad";
        return { text: `Stress amount sells at ${lossRange(s.minLoss, s.maxLoss)} loss`, tone };
      }
      if (s.fillsStress === false) return { text: "Cannot take the full stress amount", tone: "bad" };
      return { text: "Result unclear", tone: "muted" };
    case "inconsistent":
      return { text: "Quotes disagree: sometimes it fills, sometimes not", tone: "muted" };
    case "too_few_samples":
      return { text: "Too few samples", tone: "muted" };
    case "stale":
      return { text: "Out of date", tone: "muted" };
    case "failed":
      return { text: "Source failed", tone: "muted" };
    case "unquantified":
      return { text: kind === "issuer_queued" ? "Exists, limits not published" : "Exists, not usable as cash", tone: "muted" };
    case "not_applicable":
      return { text: "Token has no such exit", tone: "muted" };
    case "not_checked":
    default:
      return { text: "Not checked yet", tone: "muted" };
  }
}
