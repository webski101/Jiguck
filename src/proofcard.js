// The shareable proof card: a 1080x1350 PNG drawn like a poidh claim card.
import { PAL, text, label, box, rr, dots, stamp } from './engine.js';
import { drawLogoMark, drawCat, drawUFO, drawSkater, drawCoin, drawAvatar } from './art.js';

const CW = 1080, CH = 1350;
export const BOUNTY_URL = 'https://poidh.xyz/base/bounty/1584';

function placeholder(g, x, y, s, i) {
  const bgs = [PAL.sky, '#ffd6e8', '#d7f5c4', '#fff0a8'];
  g.fillStyle = bgs[i % 4]; g.fillRect(x, y, s, s);
  g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
  const cx = x + s / 2, cy = y + s / 2, k = s / 200;
  if (i % 4 === 0) drawCat(g, cx - 10 * k, cy + 10 * k, 1.9 * k, 0.3, PAL.orange);
  else if (i % 4 === 1) drawUFO(g, cx, cy - 10 * k, 1.9 * k, 0.2);
  else if (i % 4 === 2) drawSkater(g, cx, cy + 50 * k, 1.5 * k, { crouch: 0.3 });
  else drawCoin(g, cx, cy, 52 * k, 0);
  g.restore();
  g.fillStyle = 'rgba(23,19,31,.75)'; rr(g, x + 10, y + s - 40, 150, 30, 15); g.fill();
  label(g, 'pic pending', x + 85, y + s - 25, 18, PAL.white, 'center', 800);
}

async function ready(img) {
  if (!img || img instanceof HTMLCanvasElement) return img;
  try { if (img.decode) await img.decode(); } catch { return null; }
  return img;
}

/**
 * data: { score, rounds, mode: 'classic'|'daily', date, best, photos: [{img, label}], bestScore, claimId }
 * returns a canvas
 */
export async function drawProofCard(data) {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d');
  dots(g, 0, 0, CW, CH, PAL.red, '#e0301f', 28, 5);
  // card
  box(g, 60, 56, 960, 1232, 36, PAL.white, 8, 18);
  // header bar
  g.save(); rr(g, 60, 56, 960, 110, 36); g.clip(); g.fillStyle = PAL.ink; g.fillRect(60, 56, 960, 110); g.restore();
  g.lineWidth = 8; g.strokeStyle = PAL.ink; rr(g, 60, 56, 960, 1232, 36); g.stroke();
  drawLogoMark(g, 170, 112, 0.62);
  label(g, 'pics or it didn’t happen', 250, 112, 44, PAL.white, 'left', 900);

  text(g, 'PROOF RUSH', CW / 2, 245, 118, PAL.yellow, { stroke: 18 });
  label(g, `claim #${data.claimId} · for bounty #1584 on base`, CW / 2, 330, 30, '#6d6457', 'center', 700);

  // score
  label(g, 'SCORE', CW / 2, 392, 30, PAL.red, 'center', 900);
  text(g, data.score.toLocaleString('en-US'), CW / 2, 478, 140, PAL.white, { stroke: 20 });

  // stat chips
  const chips = [
    ['ROUNDS SURVIVED', String(data.rounds)],
    ['BEST MICROGAME', data.best || '—'],
    [data.mode === 'daily' ? 'DAILY RUN' : 'MODE', data.mode === 'daily' ? data.date : 'Classic'],
  ];
  chips.forEach(([k, v], i) => {
    const x = 100 + i * 300, y = 572, w = 280, h = 116;
    box(g, x, y, w, h, 20, [PAL.sky, '#fff0a8', '#d7f5c4'][i], 6, 8);
    label(g, k, x + w / 2, y + 34, 22, PAL.ink, 'center', 900);
    g.font = '900 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    let fs = 40; while (g.measureText(v).width > w - 30 && fs > 20) { fs -= 2; g.font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; }
    label(g, v, x + w / 2, y + 78, fs, PAL.ink, 'center', 900);
  });

  // photo grid 2x2
  const photos = [];
  for (const p of data.photos.slice(0, 4)) photos.push({ img: await ready(p.img), label: p.label });
  const S = 222, G = 20, gx = 104, gy = 728;
  label(g, 'PROOF', gx, gy - 6, 24, PAL.ink, 'left', 900);
  for (let i = 0; i < 4; i++) {
    const x = gx + (i % 2) * (S + G), y = gy + 18 + Math.floor(i / 2) * (S + G);
    box(g, x - 8, y - 8, S + 16, S + 16, 10, PAL.white, 6, 8);
    const p = photos[i];
    if (p && p.img) {
      g.drawImage(p.img, x, y, S, S);
      if (p.label) { g.fillStyle = 'rgba(23,19,31,.75)'; rr(g, x + 10, y + S - 40, Math.min(S - 20, 20 + p.label.length * 10), 30, 15); g.fill(); label(g, p.label, x + 20, y + S - 25, 18, PAL.white, 'left', 800); }
    } else placeholder(g, x, y, S, i);
    g.lineWidth = 4; g.strokeStyle = PAL.ink; g.strokeRect(x, y, S, S);
  }

  // vote panel
  const vx = 640, vy = 730, vw = 340, vh = 470;
  box(g, vx, vy, vw, vh, 24, '#f6eedf', 6);
  label(g, 'CONTRIBUTOR VOTE', vx + vw / 2, vy + 40, 24, PAL.ink, 'center', 900);
  const happened = data.score > 0;
  for (let i = 0; i < 3; i++) drawAvatar(g, vx + 80 + i * 90, vy + 120, 34, i, happened ? 1 : -1);
  const yes = happened ? Math.min(100, 55 + Math.round(data.rounds * 3)) : 12;
  box(g, vx + 30, vy + 190, vw - 60, 44, 22, PAL.red, 5);
  g.save(); rr(g, vx + 30, vy + 190, vw - 60, 44, 22); g.clip(); g.fillStyle = PAL.green; g.fillRect(vx + 30, vy + 190, (vw - 60) * yes / 100, 44); g.restore();
  g.lineWidth = 5; g.strokeStyle = PAL.ink; rr(g, vx + 30, vy + 190, vw - 60, 44, 22); g.stroke();
  label(g, `YES ${yes}%`, vx + 46, vy + 213, 22, PAL.white, 'left', 900);
  label(g, `NO ${100 - yes}%`, vx + vw - 46, vy + 213, 22, PAL.white, 'right', 900);
  stamp(g, happened ? 'IT HAPPENED' : 'NO PROOF', vx + vw / 2, vy + 330, 44, happened ? PAL.green : PAL.red, -0.16);
  if (data.bestScore) label(g, `personal best ${data.bestScore.toLocaleString('en-US')}`, vx + vw / 2, vy + 425, 22, '#6d6457', 'center', 800);

  // footer
  label(g, 'poidh.xyz/base/bounty/1584', CW / 2, 1250, 34, PAL.ink, 'center', 900);
  label(g, 'Built for poidh bounty #1584 · play Proof Rush', CW / 2, 1316, 24, PAL.white, 'center', 800);
  return c;
}
