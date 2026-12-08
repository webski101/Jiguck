/**
 * Adds the latest snapshot to the history file and, if ALERT_WEBHOOK_URL is set, posts label changes confirmed by this run.
 *   npx tsx scripts/update-history.ts --snapshot=out/snapshot.json --history=../data-branch/data/history.json
 * Reads and writes files only. Never signs or sends a transaction. The webhook URL comes from the environment and is never logged.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { appendSnapshot, describeChange, detectChanges } from "../src/lib/history";
import type { History } from "../src/lib/history";
import type { Snapshot } from "../src/lib/snapshot";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

async function main() {
  const snapPath = arg("snapshot");
  const histPath = arg("history");
  if (!snapPath || !histPath) throw new Error("Usage: update-history --snapshot=<file> --history=<file>");
  const snap = JSON.parse(await readFile(snapPath, "utf8")) as Snapshot;
  let prev: History | null = null;
  try {
    prev = JSON.parse(await readFile(histPath, "utf8")) as History;
  } catch {
    console.log("No earlier history file. Starting one.");
  }
  const before = prev ? new Set(detectChanges(prev).map((c) => `${c.mint}|${c.confirmedAt}`)) : new Set<string>();
  const next = appendSnapshot(prev, snap);
  await mkdir(dirname(histPath), { recursive: true });
  await writeFile(histPath, JSON.stringify(next));
  console.log(`History: ${next.entries.length} runs, ${(JSON.stringify(next).length / 1024).toFixed(0)} KB`);

  const fresh = detectChanges(next).filter((c) => !before.has(`${c.mint}|${c.confirmedAt}`));
  for (const c of fresh) console.log(`Confirmed change: ${describeChange(c)}`);
  const hook = process.env.ALERT_WEBHOOK_URL;
  if (hook && fresh.length > 0) {
    const text = fresh.map(describeChange).join("\n") + "\nJiguck is read-only and a quote is an estimate at one moment. Kamino only for now.";
    try {
      const res = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: text, text }) });
      console.log(`Webhook: HTTP ${res.status}`);
    } catch {
      console.log("Webhook: request failed (not retried).");
    }
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
