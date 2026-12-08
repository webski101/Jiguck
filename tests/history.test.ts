import { describe, expect, it } from "vitest";
import { appendSnapshot, detectChanges, describeChange, emptyHistory, pointFromToken, timeline } from "@/lib/history";
import type { History } from "@/lib/history";
import type { Label } from "@/lib/engine/types";
import type { Snapshot, TokenSnapshot } from "@/lib/snapshot";

const M = "MINT1";
const hour = (n: number) => new Date(Date.UTC(2026, 11, 1) + n * 3_600_000).toISOString();

function tok(label: Label | null, samples: (number | null)[] = [0.01, 0.02], mint = M): TokenSnapshot {
  return {
    symbol: "TKN",
    mint,
    suppliedUsd: 20e6,
    stressUsd: 5e6,
    assessment: label ? ({ label, reasons: [], coverageNote: "" } as never) : null,
    exits: { market: { check: { stressLossSamples: samples } } },
  } as unknown as TokenSnapshot;
}
const snap = (n: number, tokens: TokenSnapshot[]) => ({ generatedAt: hour(n), tokens }) as unknown as Snapshot;

function run(labels: Label[]): History {
  let h: History | null = null;
  labels.forEach((l, i) => (h = appendSnapshot(h, snap(i, [tok(l)]))));
  return h!;
}

describe("history records", () => {
  it("stores label, worst loss, supplied and stress", () => {
    expect(pointFromToken(tok("GREEN", [0.01, 0.03]))).toEqual(["GREEN", 0.03, 20e6, 5e6]);
  });
  it("records no loss when any sample found no route", () => {
    expect(pointFromToken(tok("RED", [0.01, null]))![1]).toBeNull();
  });
  it("records no loss when nothing was measured", () => {
    expect(pointFromToken(tok("UNKNOWN", []))![1]).toBeNull();
  });
  it("skips liquid reserves, which have no assessment", () => {
    expect(pointFromToken(tok(null))).toBeNull();
    expect(appendSnapshot(null, snap(0, [tok(null)])).entries[0].k).toEqual({});
  });
  it("never duplicates a run", () => {
    const h = appendSnapshot(appendSnapshot(null, snap(0, [tok("GREEN")])), snap(0, [tok("GREEN")]));
    expect(h.entries).toHaveLength(1);
  });
  it("drops entries older than the retention window and keeps the rest", () => {
    let h = appendSnapshot(null, snap(0, [tok("GREEN")]));
    h = appendSnapshot(h, snap(24 * 31, [tok("GREEN")]));
    expect(h.entries.map((e) => e.t)).toEqual([hour(24 * 31)]);
  });
  it("starts fresh from an unknown file version", () => {
    const h = appendSnapshot({ ...emptyHistory(), version: 99, entries: [{ t: hour(0), k: {} }] }, snap(1, [tok("GREEN")]));
    expect(h.entries).toHaveLength(1);
  });
});

describe("label changes", () => {
  it("reports nothing with fewer than three runs", () => {
    expect(detectChanges(run(["GREEN", "YELLOW"]))).toEqual([]);
  });
  it("does not report a change seen in only the latest run", () => {
    expect(detectChanges(run(["GREEN", "GREEN", "YELLOW"]))).toEqual([]);
  });
  it("reports a change once it shows in two runs in a row", () => {
    const c = detectChanges(run(["GREEN", "GREEN", "YELLOW", "YELLOW"]));
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ from: "GREEN", to: "YELLOW", at: hour(2), confirmedAt: hour(3), direction: "worse" });
  });
  it("ignores a one-run flip", () => {
    expect(detectChanges(run(["GREEN", "YELLOW", "GREEN", "GREEN"]))).toEqual([]);
  });
  it("reports improvement and later changes in order, newest first", () => {
    const c = detectChanges(run(["YELLOW", "GREEN", "GREEN", "YELLOW", "YELLOW"]));
    expect(c.map((x) => `${x.from}>${x.to}`)).toEqual(["GREEN>YELLOW", "YELLOW>GREEN"]);
    expect(c[1].direction).toBe("better");
  });
  it("treats anything involving UNKNOWN as a data change, never better or worse", () => {
    const c = detectChanges(run(["GREEN", "UNKNOWN", "UNKNOWN", "GREEN", "GREEN"]));
    expect(c.map((x) => x.direction)).toEqual(["data", "data"]);
  });
  it("describes an UNKNOWN change without claiming risk", () => {
    const [c] = detectChanges(run(["GREEN", "UNKNOWN", "UNKNOWN"]));
    const text = describeChange(c);
    expect(text).toContain("cannot say");
    expect(text).not.toMatch(/unsafe|insolvent|unsellable/i);
  });
  it("tracks tokens separately", () => {
    let h: History | null = null;
    const a: Label[] = ["GREEN", "GREEN", "RED", "RED"];
    a.forEach((l, i) => (h = appendSnapshot(h, snap(i, [tok(l), tok("GREEN", [0.01], "MINT2")]))));
    const c = detectChanges(h!);
    expect(c).toHaveLength(1);
    expect(c[0].mint).toBe(M);
  });
  it("gives a per-token timeline", () => {
    expect(timeline(run(["GREEN", "YELLOW"]), M).map((x) => x.label)).toEqual(["GREEN", "YELLOW"]);
  });
});
