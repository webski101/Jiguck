import type { Label } from "@/lib/engine/types";
import type { Snapshot, TokenSnapshot } from "@/lib/snapshot";

/**
 * History: one compact record per hourly collection, kept for 30 days on the data branch.
 * Nothing is backfilled. History starts at the first run that wrote it, and a missed run is a gap, not a guess.
 */

export const HISTORY_VERSION = 1;
export const RETAIN_DAYS = 30;

/** [label, worst market loss at the stress amount (null: no route or not measured), supplied USD, stress USD] */
export type HistoryPoint = [Label, number | null, number, number | null];

export interface HistoryEntry {
  /** ISO time the snapshot was generated. */
  t: string;
  /** Keyed by token mint. */
  k: Record<string, HistoryPoint>;
}

export interface History {
  version: number;
  symbols: Record<string, string>;
  entries: HistoryEntry[];
}

export function pointFromToken(t: TokenSnapshot): HistoryPoint | null {
  if (!t.assessment) return null;
  const samples = t.exits.market.check.stressLossSamples;
  const measured = samples.filter((s): s is number => s !== null);
  // If any sample found no route, the worst case is "no route", not the best measured number.
  const loss = samples.length === 0 || measured.length < samples.length ? null : Math.max(...measured);
  return [t.assessment.label, loss, t.suppliedUsd, t.stressUsd];
}

export function emptyHistory(): History {
  return { version: HISTORY_VERSION, symbols: {}, entries: [] };
}

/** Adds one snapshot, drops entries older than the retention window, and never duplicates a run. */
export function appendSnapshot(prev: History | null, snap: Snapshot, retainDays = RETAIN_DAYS): History {
  const h: History = prev && prev.version === HISTORY_VERSION ? { ...prev, symbols: { ...prev.symbols }, entries: [...prev.entries] } : emptyHistory();
  const k: Record<string, HistoryPoint> = {};
  for (const t of snap.tokens) {
    const p = pointFromToken(t);
    if (p) {
      k[t.mint] = p;
      h.symbols[t.mint] = t.symbol;
    }
  }
  if (!h.entries.some((e) => e.t === snap.generatedAt)) h.entries.push({ t: snap.generatedAt, k });
  h.entries.sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const cutoff = Date.parse(snap.generatedAt) - retainDays * 86_400_000;
  h.entries = h.entries.filter((e) => Date.parse(e.t) >= cutoff);
  return h;
}

export interface LabelChange {
  mint: string;
  symbol: string;
  from: Label;
  to: Label;
  /** First run that showed the new label. */
  at: string;
  /** Run that confirmed it, one run later. */
  confirmedAt: string;
  /** "data": involves UNKNOWN, so it says what we can see, not that the exit got better or worse. */
  direction: "better" | "worse" | "data";
}

const RANK: Record<Label, number> = { GREEN: 0, YELLOW: 1, RED: 2, UNKNOWN: 9 };

export function directionOf(from: Label, to: Label): LabelChange["direction"] {
  if (from === "UNKNOWN" || to === "UNKNOWN") return "data";
  return RANK[to] < RANK[from] ? "better" : "worse";
}

/**
 * Label changes per token. A change is only reported once the new label shows in two runs in a row,
 * so one noisy quote does not raise an alert. The latest run alone is never enough.
 * Newest first.
 */
export function detectChanges(h: History): LabelChange[] {
  const out: LabelChange[] = [];
  const mints = new Set<string>();
  for (const e of h.entries) for (const m of Object.keys(e.k)) mints.add(m);
  for (const mint of mints) {
    const seq = h.entries.filter((e) => e.k[mint]).map((e) => ({ t: e.t, label: e.k[mint][0] }));
    if (seq.length < 3) continue;
    let confirmed = seq[0].label;
    for (let i = 1; i < seq.length - 1; i++) {
      if (seq[i].label !== confirmed && seq[i].label === seq[i + 1].label) {
        out.push({
          mint,
          symbol: h.symbols[mint] ?? mint.slice(0, 4),
          from: confirmed,
          to: seq[i].label,
          at: seq[i].t,
          confirmedAt: seq[i + 1].t,
          direction: directionOf(confirmed, seq[i].label),
        });
        confirmed = seq[i].label;
      }
    }
  }
  return out.sort((a, b) => Date.parse(b.confirmedAt) - Date.parse(a.confirmedAt));
}

export function describeChange(c: LabelChange): string {
  if (c.to === "UNKNOWN") return `${c.symbol} went from ${c.from} to UNKNOWN. A source was missing, failed or out of date, so Jiguck cannot say.`;
  if (c.from === "UNKNOWN") return `${c.symbol} went from UNKNOWN to ${c.to}. The data needed to judge it came back.`;
  return `${c.symbol} moved from ${c.from} to ${c.to}. Selling it at the stress amount now ${c.direction === "better" ? "looks easier" : "looks harder"} than before.`;
}

export function timeline(h: History, mint: string): { t: string; label: Label; loss: number | null }[] {
  return h.entries.filter((e) => e.k[mint]).map((e) => ({ t: e.t, label: e.k[mint][0], loss: e.k[mint][1] }));
}
