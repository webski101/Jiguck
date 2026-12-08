import { describeChange, detectChanges } from "@/lib/history";
import { loadHistory } from "@/lib/history-data";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Atom feed of confirmed label changes, for any feed reader. Read-only, no accounts. */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const r = await loadHistory();
  if (!r.ok) return new Response(`History is unavailable right now. ${r.error}`, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  const changes = r.history ? detectChanges(r.history).slice(0, 50) : [];
  const updated = changes[0]?.confirmedAt ?? r.history?.entries.at(-1)?.t ?? new Date(0).toISOString();
  const items = changes
    .map(
      (c) => `<entry>
<id>tag:jiguck,2026:${esc(c.mint)}:${esc(c.confirmedAt)}</id>
<title>${esc(`${c.symbol}: ${c.from} to ${c.to}`)}</title>
<updated>${esc(c.confirmedAt)}</updated>
<link href="${esc(`${origin}/token/${c.mint}`)}"/>
<summary>${esc(describeChange(c))}</summary>
</entry>`,
    )
    .join("\n");
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<id>tag:jiguck,2026:changes</id>
<title>Jiguck: label changes</title>
<subtitle>Kamino only for now. A change is listed once it shows in two hourly runs in a row.</subtitle>
<updated>${esc(updated)}</updated>
<link rel="self" href="${esc(`${origin}/changes/feed.xml`)}"/>
<link href="${esc(`${origin}/changes`)}"/>
${items}
</feed>`;
  return new Response(xml, { headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}
