import "server-only";
import { readFile } from "node:fs/promises";
import { HISTORY_VERSION } from "@/lib/history";
import type { History } from "@/lib/history";

export type HistoryResult =
  | { ok: true; history: History | null }
  | { ok: false; error: string };

/**
 * History file next to the snapshot (data/history.json on the data branch). Locations, in order:
 *  - HISTORY_URL, or SNAPSHOT_URL with latest.json swapped for history.json
 *  - HISTORY_FILE for local development
 * "No file yet" is a normal state shown as such (history starts at the first run that wrote it). Any other failure is reported.
 */
export async function loadHistory(): Promise<HistoryResult> {
  try {
    const snap = process.env.SNAPSHOT_URL;
    const url = process.env.HISTORY_URL ?? (snap ? snap.replace(/latest\.json(\?.*)?$/, "history.json") : undefined);
    const file = process.env.HISTORY_FILE;
    let raw: string;
    if (url && url !== snap) {
      let res = await fetch(url, { next: { revalidate: 300 } });
      if (!res.ok && res.status !== 404) res = await fetch(url, { cache: "no-store" });
      if (res.status === 404) return { ok: true, history: null };
      if (!res.ok) return { ok: false, error: `The history file could not be loaded (HTTP ${res.status}).` };
      raw = await res.text();
    } else if (file) {
      raw = await readFile(file, "utf8");
    } else {
      return { ok: false, error: "No history location is configured." };
    }
    const h = JSON.parse(raw) as History;
    if (h.version !== HISTORY_VERSION) return { ok: false, error: `The history file has an unexpected version (${h.version}).` };
    return { ok: true, history: h };
  } catch (e) {
    return { ok: false, error: `The history file could not be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}
