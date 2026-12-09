// Shared cartoon art, drawn with canvas paths. Everything is original and generated in code.
import { PAL, circle, rr, box } from './engine.js';

const INK = PAL.ink;

export function stroke(ctx, lw = 4) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }

// Skateboard deck seen from the side. `flip` 0..1 = kickflip rotation around the long axis.
export function drawBoard(ctx, x, y, s = 1, flip = 0, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  const c = Math.cos(flip * Math.PI * 2);
  ctx.scale(1, Math.max(0.12, Math.abs(c)));
  const top = c >= 0;
  ctx.beginPath();
  ctx.moveTo(-34, -6); ctx.quadraticCurveTo(-40, -10, -42, -14); ctx.lineTo(-38, -2);
  ctx.lineTo(38, -2); ctx.lineTo(42, -14); ctx.quadraticCurveTo(40, -10, 34, -6); ctx.closePath();
  ctx.fillStyle = top ? PAL.ink : PAL.pink; ctx.fill(); stroke(ctx, 3);
  ctx.fillStyle = PAL.yellow; ctx.fillRect(-24, -4, 48, 2);
  for (const wx of [-24, 24]) { circle(ctx, wx, 4, 5, PAL.white, 3); }
  ctx.restore();
}

export function drawSkater(ctx, x, y, s = 1, opt = {}) {
  const t = opt.t ?? 0, crouch = opt.crouch ?? 0, flip = opt.flip ?? 0, bail = opt.bail ?? 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (!opt.noBoard) drawBoard(ctx, 0, 0, 1, flip, opt.boardRot ?? 0);
  ctx.translate(0, -12 + crouch * 8);
  ctx.rotate(bail * 1.2);
  // legs
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-8, -26 + crouch * 6); ctx.lineTo(2, -40); stroke(ctx, 7);
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(12, -24 + crouch * 6); ctx.lineTo(4, -40); stroke(ctx, 7);
  ctx.strokeStyle = PAL.blue; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-8, -26 + crouch * 6); ctx.lineTo(2, -40); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(12, -24 + crouch * 6); ctx.lineTo(4, -40); ctx.stroke();
  // shoes
  box(ctx, -22, -6, 16, 7, 3, PAL.white, 3); box(ctx, 9, -6, 16, 7, 3, PAL.white, 3);
  // torso
  ctx.save(); ctx.translate(3, -40); ctx.rotate(0.15 + Math.sin(t * 8) * 0.04);
  box(ctx, -11, -30, 22, 32, 8, PAL.red, 4);
  // arms
  const sw = Math.sin(t * 6) * 0.3;
  ctx.beginPath(); ctx.moveTo(-8, -24); ctx.lineTo(-26, -12 + sw * 10); stroke(ctx, 6);
  ctx.beginPath(); ctx.moveTo(8, -24); ctx.lineTo(26, -14 - sw * 10); stroke(ctx, 6);
  // head + cap
  circle(ctx, 0, -42, 13, PAL.skin, 4);
  ctx.beginPath(); ctx.arc(0, -45, 13, Math.PI, 0); ctx.closePath(); ctx.fillStyle = PAL.yellow; ctx.fill(); stroke(ctx, 4);
  ctx.beginPath(); ctx.moveTo(10, -46); ctx.lineTo(22, -46); stroke(ctx, 5);
  circle(ctx, 5, -40, 2.2, INK, 0);
  ctx.restore();
  ctx.restore();
}

export function drawCat(ctx, x, y, s = 1, t = 0, color = PAL.orange) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const b = Math.sin(t * 14) * 3;
  // tail
  ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-48, -10 + b, -40, -34); stroke(ctx, 10);
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-48, -10 + b, -40, -34); ctx.stroke();
  // legs
  for (const lx of [-16, -4, 10, 20]) { ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx + Math.sin(t * 20 + lx) * 5, 24); stroke(ctx, 6); }
  // body
  ctx.beginPath(); ctx.ellipse(0, 4, 30, 16, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); stroke(ctx, 4);
  // head
  ctx.save(); ctx.translate(28, -12 + b * 0.3);
  ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(-10, -24); ctx.lineTo(-2, -12); ctx.lineTo(6, -24); ctx.lineTo(10, -6); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); stroke(ctx, 4);
  circle(ctx, 0, 0, 14, color, 4);
  circle(ctx, -5, -2, 2.5, INK, 0); circle(ctx, 6, -2, 2.5, INK, 0);
  ctx.beginPath(); ctx.moveTo(-1, 4); ctx.lineTo(1, 6); ctx.lineTo(3, 4); stroke(ctx, 2);
  ctx.restore();
  ctx.restore();
}

export function drawUFO(ctx, x, y, s = 1, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(Math.sin(t * 5) * 0.12);
  ctx.globalAlpha = 0.35; ctx.fillStyle = PAL.yellow;
  ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(14, 8); ctx.lineTo(30, 60); ctx.lineTo(-30, 60); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.ellipse(0, -8, 18, 16, 0, Math.PI, 0); ctx.fillStyle = PAL.sky; ctx.fill(); stroke(ctx, 4);
  circle(ctx, 0, -12, 5, PAL.green, 3);
  ctx.beginPath(); ctx.ellipse(0, 0, 40, 11, 0, 0, Math.PI * 2); ctx.fillStyle = '#b8b3c9'; ctx.fill(); stroke(ctx, 4);
  for (let i = -2; i <= 2; i++) circle(ctx, i * 14, 1, 3.5, Math.floor(t * 8 + i) % 2 ? PAL.yellow : PAL.red, 2);
  ctx.restore();
}

const AV = [
  { face: PAL.pink, hat: PAL.blue, kind: 0 },
  { face: PAL.sky, hat: PAL.yellow, kind: 1 },
  { face: PAL.green, hat: PAL.red, kind: 2 },
  { face: PAL.yellow, hat: PAL.purple, kind: 3 },
  { face: '#c9a7ff', hat: PAL.green, kind: 4 },
];
// Contributor avatar: a round blob face. mood: 0 neutral, 1 happy, -1 angry.
export function drawAvatar(ctx, x, y, r, variant = 0, mood = 0, blink = false) {
  const a = AV[variant % AV.length];
  ctx.save(); ctx.translate(x, y);
  circle(ctx, 0, 0, r, a.face, Math.max(3, r * 0.12));
  // headgear
  ctx.fillStyle = a.hat;
  if (a.kind === 0) { ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.98, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill(); stroke(ctx, r * 0.1); }
  else if (a.kind === 1) { ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.8); ctx.lineTo(0, -r * 1.55); ctx.lineTo(r * 0.5, -r * 0.8); ctx.closePath(); ctx.fill(); stroke(ctx, r * 0.1); circle(ctx, 0, -r * 1.58, r * 0.16, PAL.white, r * 0.08); }
  else if (a.kind === 2) { box(ctx, -r * 0.62, -r * 1.25, r * 1.24, r * 0.5, r * 0.12, a.hat, r * 0.1); }
  else if (a.kind === 3) { ctx.lineWidth = r * 0.16; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 1.04, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); circle(ctx, -r * 0.95, -r * 0.05, r * 0.25, a.hat, r * 0.08); circle(ctx, r * 0.95, -r * 0.05, r * 0.25, a.hat, r * 0.08); }
  else { for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.35, -r * 0.85); ctx.lineTo(i * r * 0.45, -r * 1.35); stroke(ctx, r * 0.1); } }
  // eyes
  const ey = -r * 0.08;
  if (blink) { ctx.beginPath(); ctx.moveTo(-r * 0.5, ey); ctx.lineTo(-r * 0.2, ey); ctx.moveTo(r * 0.2, ey); ctx.lineTo(r * 0.5, ey); stroke(ctx, r * 0.1); }
  else { circle(ctx, -r * 0.35, ey, r * 0.13, INK, 0); circle(ctx, r * 0.35, ey, r * 0.13, INK, 0); }
  if (mood < 0) { ctx.beginPath(); ctx.moveTo(-r * 0.6, ey - r * 0.35); ctx.lineTo(-r * 0.15, ey - r * 0.15); ctx.moveTo(r * 0.6, ey - r * 0.35); ctx.lineTo(r * 0.15, ey - r * 0.15); stroke(ctx, r * 0.1); }
  // mouth
  ctx.beginPath();
  if (mood > 0) ctx.arc(0, r * 0.25, r * 0.3, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood < 0) ctx.arc(0, r * 0.55, r * 0.25, 1.2 * Math.PI, 1.8 * Math.PI);
  else { ctx.moveTo(-r * 0.2, r * 0.38); ctx.lineTo(r * 0.2, r * 0.38); }
  stroke(ctx, r * 0.1);
  ctx.restore();
}

export function drawEth(ctx, x, y, s, fill = PAL.ink) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 1); ctx.lineTo(0, 4); ctx.lineTo(-6, 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(6, 3); ctx.lineTo(0, 11); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill();
  ctx.restore();
}
export function drawCoin(ctx, x, y, r, t = 0) {
  const sx = Math.max(0.15, Math.abs(Math.cos(t * 5)));
  ctx.save(); ctx.translate(x, y); ctx.scale(sx, 1);
  circle(ctx, 0, 0, r, PAL.yellow, 4);
  circle(ctx, 0, 0, r * 0.72, null, 0); ctx.lineWidth = 2; ctx.strokeStyle = '#d9a400'; ctx.stroke();
  drawEth(ctx, 0, 0, r / 13, PAL.ink);
  ctx.restore();
}
export function drawSpike(ctx, x, y, s = 1, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(Math.sin(t * 10) * 0.1);
  ctx.beginPath();
  const n = 8;
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; const rr2 = i % 2 ? 9 : 19; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
  ctx.closePath(); ctx.fillStyle = PAL.red; ctx.fill(); stroke(ctx, 3);
  ctx.fillStyle = PAL.white; ctx.font = '900 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GAS', 0, 1);
  ctx.restore();
}
export function drawChest(ctx, x, y, w, h, sq = 0, glow = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + sq, 1 - sq);
  if (glow > 0) { ctx.globalAlpha = glow * 0.5; ctx.fillStyle = PAL.yellow; ctx.beginPath(); ctx.ellipse(0, -h * 0.7, w * 0.7, h * 0.5, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
  box(ctx, -w / 2, -h * 0.62, w, h * 0.62, 6, '#a0622d', 4);
  box(ctx, -w / 2, -h * 0.95, w, h * 0.36, 10, '#c57a3a', 4);
  ctx.fillStyle = PAL.yellow;
  for (const bx of [-w / 2 + 10, w / 2 - 18]) { ctx.fillRect(bx, -h * 0.95, 8, h * 0.95); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(bx, -h * 0.95, 8, h * 0.95); }
  box(ctx, -9, -h * 0.68, 18, 16, 3, PAL.yellow, 3);
  circle(ctx, 0, -h * 0.68 + 7, 2.5, INK, 0);
  ctx.fillStyle = PAL.white; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('ESCROW', 0, -h * 0.22);
  ctx.restore();
}

// The Proof Rush logo mark: an original camera badge with speed lines and a check-eye lens.
export function drawLogoMark(ctx, x, y, s = 1, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.06);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-78 - i * 6, -14 + i * 14); ctx.lineTo(-54, -14 + i * 14); stroke(ctx, 6); }
  box(ctx, -44, -30, 88, 62, 14, PAL.red, 5, 6);
  box(ctx, -30, -42, 30, 14, 5, PAL.red, 5);
  box(ctx, 18, -24, 14, 9, 3, PAL.yellow, 3);
  circle(ctx, 2, 2, 22, PAL.white, 5);
  circle(ctx, 2, 2, 14, PAL.ink, 0);
  ctx.beginPath(); ctx.moveTo(-5, 2); ctx.lineTo(0, 8); ctx.lineTo(10, -4); ctx.lineWidth = 4; ctx.strokeStyle = PAL.yellow; ctx.stroke();
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  circle(ctx, -32, -18, 4 + pulse, PAL.yellow, 0);
  ctx.restore();
}

// Claim "photo" frame used in several microgames: white polaroid with ink border.
export function photoFrame(ctx, x, y, w, h, bg = PAL.sky) {
  box(ctx, x, y, w, h, 6, PAL.white, 4, 4);
  ctx.fillStyle = bg; rr(ctx, x + 7, y + 7, w - 14, h - 22, 3); ctx.fill();
}
