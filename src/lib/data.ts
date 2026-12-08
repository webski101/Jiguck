import "server-only";
import { readFile } from "node:fs/promises";
import { CONFIG } from "@/config/jiguck";
import { assessToken } from "@/lib/engine/label";
import type { Assessment, AttributionMethod } from "@/lib/engine/types";
import type { Snapshot, TokenSnapshot } from "@/lib/snapshot";
import { SCHEMA_VERSION } from "@/lib/snapshot";

export type SnapshotResult =
  | { ok: true; snapshot: Snapshot; ageMs: number; stale: boolean }
  | { ok: false; error: string };

/**
 * Where the latest snapshot comes from:
 *  - SNAPSHOT_URL: the published file (production)
 *  - SNAPSHOT_FILE: a local path to a real collected snapshot (development only)
 * If neither works the page says so. There is no built-in fallback data.
 */
export async function loadSnapshot(now = new Date()): Promise<SnapshotResult> {
  try {
    const url = process.env.SNAPSHOT_URL;
    const file = process.env.SNAPSHOT_FILE;
    let raw: string;
    if (url) {
      // A good file is cached for 5 minutes. A failure is never cached: it is retried straight away.
      let res = await fetch(url, { next: { revalidate: 300 } });
      if (!res.ok) res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return { ok: false, error: `The data file could not be loaded (HTTP ${res.status}).` };
      raw = await res.text();
    } else if (file) {
      raw = await readFile(file, "utf8");
    } else {
      return { ok: false, error: "No data source is configured (SNAPSHOT_URL is not set)." };
    }
    const snapshot = JSON.parse(raw) as Snapshot;
    if (snapshot.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: `The data file has an unexpected version (${snapshot.schemaVersion}).` };
    }
    const ageMs = now.getTime() - Date.parse(snapshot.generatedAt);
    // Re-judge every token at view time, so a stored result never outlives its own freshness limit.
    const fresh: Snapshot = {
      ...snapshot,
      tokens: snapshot.tokens.map((t) => ({ ...t, assessment: reassess(t, now) })),
    };
    return { ok: true, snapshot: fresh, ageMs, stale: ageMs > CONFIG.maxCheckAgeMs };
  } catch (e) {
    return { ok: false, error: `The data file could not be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Rebuild the engine's input from a stored token and judge it again at `now`. */
export function reassess(t: TokenSnapshot, now: Date): Assessment | null {
  if (t.assessment === null) return null;
  const method: AttributionMethod =
    t.stressUsd === null ? "not_attributable" : t.stressIsUpperBound ? "upper_bound" : (t.attribution.method as AttributionMethod);
  return assessToken({
    now,
    stress: {
      attributedDebtUsd: t.stressUsd === null ? null : t.stressUsd / CONFIG.stressFraction,
      method,
    },
    referencePrice: { status: t.reference.status, note: t.reference.note },
    market: t.exits.market.check,
    issuerInstant: t.exits.issuer_instant.check,
    issuerQueued: t.exits.issuer_queued.check,
  });
}

export async function findToken(mint: string) {
  const r = await loadSnapshot();
  if (!r.ok) return r;
  const t = [...r.snapshot.tokens, ...r.snapshot.liquidReserves].find((x) => x.mint === mint);
  return { ...r, token: t ?? null };
}
