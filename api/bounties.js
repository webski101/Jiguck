// Vercel serverless function: GET /api/bounties
// Fetches open bounties from poidh's public tRPC API and trims them to {title, amountEth, url}.
//
// Endpoint (read from the source of github.com/picsoritdidnthappen/poidh-app,
// src/trpc/routers/bounties.ts `fetchAll`, and github.com/backmeupplz/poidh, which calls it as
// q('bounties.fetchAll', { status: 'open', sortType: 'value', limit: 12 }) through
// /api/trpc/<proc>?batch=1&input={"0":{"json":<input>}} and reads result.data.json):
//   GET https://poidh.xyz/api/trpc/bounties.fetchAll?batch=1&input=...
//   -> [{ result: { data: { json: { items: [{ id, chainId, title, amount /* wei string */ }], nextCursor } } } }]
// Bounty pages live at https://poidh.xyz/<base|arbitrum|mainnet>/bounty/<id>.

const UPSTREAM = 'https://poidh.xyz';
const CHAINS = { 8453: 'base', 42161: 'arbitrum', 1: 'mainnet' };

function weiToEth(wei) {
  try {
    const w = BigInt(String(wei));
    return Number(w / 10n ** 12n) / 1e6; // 6 decimals is plenty for a ticker
  } catch { return NaN; }
}

async function fetchOpen(limit) {
  const input = encodeURIComponent(JSON.stringify({ 0: { json: { status: 'open', sortType: 'value', limit } } }));
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`${UPSTREAM}/api/trpc/bounties.fetchAll?batch=1&input=${input}`, {
      signal: ctl.signal,
      headers: { accept: 'application/json', origin: UPSTREAM, referer: UPSTREAM + '/', 'user-agent': 'proof-rush-ticker/1.0' },
    });
    if (!r.ok) throw new Error('upstream ' + r.status);
    const body = await r.json();
    const item = Array.isArray(body) ? body[0] : body;
    const json = item && item.result && item.result.data && item.result.data.json;
    const items = Array.isArray(json) ? json : json && json.items;
    if (!Array.isArray(items)) throw new Error('unexpected shape');
    return items;
  } finally { clearTimeout(timer); }
}

module.exports = async function handler(req, res) {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  try {
    const items = await fetchOpen(20);
    const bounties = items
      .filter((b) => b && CHAINS[b.chainId] && typeof b.title === 'string')
      .map((b) => ({
        title: b.title.replace(/\s+/g, ' ').trim().slice(0, 80),
        amountEth: weiToEth(b.amount),
        url: `${UPSTREAM}/${CHAINS[b.chainId]}/bounty/${Number(b.bountyId ?? b.id)}`,
      }))
      .filter((b) => b.title && Number.isFinite(b.amountEth))
      .slice(0, 15);
    if (!bounties.length) throw new Error('empty');
    res.setHeader('cache-control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.statusCode = 200;
    res.end(JSON.stringify({ source: 'poidh.xyz', bounties }));
  } catch (e) {
    // Short cache so a poidh hiccup does not stick; the client falls back to its sample list.
    res.setHeader('cache-control', 'public, s-maxage=60');
    // 200 + empty list keeps browser consoles clean; the client treats it as "not live".
    res.statusCode = 200;
    res.end(JSON.stringify({ source: 'fallback', error: String((e && e.message) || e), bounties: [] }));
  }
};
