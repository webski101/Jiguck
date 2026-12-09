// Live poidh bounties for the title ticker. Reads /api/bounties (our Vercel function, which
// proxies poidh.xyz's public tRPC endpoint). Any failure falls back to a fixed sample list.

const POIDH = 'https://poidh.xyz';

// Shown only when the live feed is unreachable. Labelled "sample" in the UI.
export const FALLBACK = [
  { title: 'Pic of you landing a kickflip in public', amountEth: 0.01 },
  { title: 'A cat wearing a tiny party hat', amountEth: 0.005 },
  { title: 'Sunrise from the highest rooftop you can reach', amountEth: 0.02 },
  { title: 'Your dog riding a skateboard', amountEth: 0.015 },
  { title: 'Hand-drawn poidh logo on a napkin at a cafe', amountEth: 0.003 },
  { title: 'Snowman holding an ETH sign', amountEth: 0.01 },
  { title: 'Pizza with a blue circle made of toppings', amountEth: 0.004 },
  { title: 'Proof you touched grass today', amountEth: 0.002 },
  { title: 'A stranger high-fiving you on camera', amountEth: 0.008 },
  { title: 'Ten pushups on a moving train', amountEth: 0.012 },
].map((b) => ({ ...b, url: POIDH }));

const safeUrl = (u) => (typeof u === 'string' && u.startsWith(POIDH + '/') ? u : POIDH);

export function clean(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((b) => b && typeof b.title === 'string' && b.title.trim() && Number.isFinite(+b.amountEth))
    .slice(0, 20)
    .map((b) => ({ title: b.title.trim().slice(0, 70), amountEth: +b.amountEth, url: safeUrl(b.url) }));
}

export async function loadBounties(timeoutMs = 4000) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    const r = await fetch('/api/bounties', { signal: ctl.signal, headers: { accept: 'application/json' } });
    clearTimeout(timer);
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const list = clean(j && j.bounties);
    if (list.length) return { live: true, list };
  } catch { /* fall through */ }
  return { live: false, list: FALLBACK };
}

export function fmtEth(n) {
  if (n >= 1) return n.toFixed(2);
  if (n >= 0.01) return n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}
