import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The app signs and sends nothing. This fails if any source file reaches for a signing or sending API. */
const FORBIDDEN = [
  /sendTransaction/,
  /sendRawTransaction/,
  /sendAndConfirm/,
  /signTransaction/,
  /signAllTransactions/,
  /signMessage/,
  /\bKeypair\b/,
  /secretKey/,
  /\.sign\(/,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

describe("read-only guarantee", () => {
  const files = [...walk("src"), ...walk("scripts").filter((f) => !f.includes("probe"))];

  it("scans a non-trivial number of files", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it("no source file uses a signing or sending API", () => {
    const hits: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      for (const re of FORBIDDEN) if (re.test(text)) hits.push(`${f}: ${re}`);
    }
    expect(hits).toEqual([]);
  });

  it("the OnRe client only simulates", () => {
    const text = readFileSync("src/lib/sources/onre.ts", "utf8");
    expect(text).toContain("simulateTransaction");
  });
});
