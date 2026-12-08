/**
 * Collector CLI. Reads Kamino, Jupiter, CoinGecko and OnRe, writes one snapshot file.
 *   npx tsx scripts/collect.ts --samples=2 --out=out/snapshot.json [--only=ONyc,SOL]
 * Never signs or sends a transaction. Keys come from the environment and are never logged.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { runCollector } from "../src/lib/collector/run";

const arg = (name: string, def?: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? def;

async function main() {
  const out = arg("out", "out/snapshot.json")!;
  const samples = Number(arg("samples", "2"));
  const only = arg("only")?.split(",").filter(Boolean);
  const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const started = Date.now();
  const stamp = () => `[${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s]`;
  const snap = await runCollector({ rpcUrl, samples, only, log: (m) => console.log(stamp(), m) });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(snap));
  console.log(`\nWrote ${out} in ${(snap.durationMs / 1000).toFixed(0)}s`);
  for (const s of snap.sources) console.log(`  ${s.ok ? "ok  " : "FAIL"} ${s.name}${s.error ? ": " + s.error : ""}`);
  for (const t of [...snap.tokens, ...snap.liquidReserves]) console.log(`  ${t.symbol.padEnd(10)} ${t.assessment?.label ?? "-"}`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
