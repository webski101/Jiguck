// 3. SPOT THE FAKE: four claim thumbnails, one has an obvious edit tell. Tap it.
import { W, PAL, rng, fx, text, box, rr, label, stamp, circle, buzz, easeOutBack } from '../engine.js';
import { stroke } from '../art.js';
import { sfx } from '../audio.js';

const CW = 150, CH = 176;
const SLOTS = [[22, 150], [188, 150], [22, 346], [188, 346]];
const BGS = [PAL.sky, '#ffd6e8', '#d7f5c4', '#fff0a8', '#e1d6ff'];
const TELLS = { hand: 'EXTRA FINGER', sign: 'WARPED TEXT', ball: 'FLOATING SHADOW' };

function hand(ctx, x, y, fake, skin) {
  const n = fake ? 6 : 5;
  ctx.save(); ctx.translate(x, y);
  // fingers fanned above the palm
  for (let i = 0; i < n - 1; i++) {
    const a = -0.42 + (i / (n - 2)) * 0.84;
    ctx.save(); ctx.translate(-4 + (i - (n - 2) / 2) * 3, -14); ctx.rotate(a);
    box(ctx, -6.5, -40, 13, 40, 6.5, skin, 3);
    ctx.restore();
  }
  // thumb
  ctx.save(); ctx.translate(-22, 10); ctx.rotate(-1.0); box(ctx, -6.5, -30, 13, 30, 6.5, skin, 3); ctx.restore();
  box(ctx, -24, -20, 46, 46, 14, skin, 3);
  ctx.fillStyle = skin; ctx.fillRect(-20, -22, 38, 10);
  box(ctx, -16, 24, 30, 26, 4, PAL.blue, 3);
  ctx.restore();
}
function sign(ctx, x, y, fake, shirt) {
  ctx.save(); ctx.translate(x, y);
  circle(ctx, 0, -28, 15, PAL.skin, 3);
  circle(ctx, -5, -30, 2, PAL.ink, 0); circle(ctx, 5, -30, 2, PAL.ink, 0);
  box(ctx, -18, -12, 36, 40, 10, shirt, 3);
  box(ctx, -48, -6, 96, 40, 4, PAL.white, 3);
  const word = 'POIDH';
  ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = PAL.ink;
  for (let i = 0; i < word.length; i++) {
    const lx = -32 + i * 16;
    ctx.save();
    if (fake) {
      ctx.translate(lx, 14 + Math.sin(i * 1.7) * 9); ctx.rotate(Math.sin(i * 2.3) * 0.7); ctx.scale(1 + (i % 2) * 0.5, 1 - (i % 2) * 0.35);
      if (i === 2) ctx.scale(-1, 1);
    } else ctx.translate(lx, 14);
    ctx.fillText(word[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
function ball(ctx, x, y, fake, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(23,19,31,.45)';
  ctx.beginPath();
  if (fake) ctx.ellipse(30, -46, 22, 6, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, 30, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, 0, 6, 24, color, 3);
  ctx.beginPath(); ctx.arc(0, 6, 24, -0.6, 0.6); ctx.moveTo(-24, 6); ctx.lineTo(24, 6); stroke(ctx, 3);
  ctx.restore();
}

export default {
  id: 'spotfake', name: 'Spot the Fake', prompt: 'SPOT THE FAKE!', hint: 'tap the edited claim',
  init(ctx, speed) {
    this.speed = speed; this.t = 0; this.res = null; this.locked = false; this.pick = -1; this.st = 0;
    this.type = rng.pick(['hand', 'sign', 'ball']);
    this.fake = rng.int(0, 3);
    const bgs = rng.shuffle(BGS.slice());
    this.cards = SLOTS.map((p, i) => ({
      x: p[0], y: p[1], bg: bgs[i], id: rng.int(1000, 9999),
      tint: rng.pick([PAL.red, PAL.green, PAL.purple, PAL.orange, PAL.pink]),
      skin: rng.pick([PAL.skin, '#e0a370', '#9c6b43', '#ffd7b5']),
      wob: rng.range(0, 6),
    }));
  },
  update(dt, input) {
    this.t += dt;
    if (this.locked) { this.st += dt; if (this.st > (this.pick === this.fake ? 0.4 : 0.55) && !this.res) this.res = this.pick === this.fake ? 'win' : 'lose'; return; }
    let hit = -1;
    for (const k of ['1', '2', '3', '4']) if (input.pressed.has(k)) hit = +k - 1;
    if (input.tapped) {
      this.cards.forEach((c, i) => { if (input.tx >= c.x && input.tx <= c.x + CW && input.ty >= c.y && input.ty <= c.y + CH) hit = i; });
    }
    if (hit >= 0) {
      this.pick = hit; this.locked = true;
      const c = this.cards[hit];
      if (hit === this.fake) { sfx.stamp(); fx.burst(c.x + CW / 2, c.y + CH / 2, 20, undefined, 240); buzz(20); }
      else { sfx.hurt(); fx.shake(8, 0.3); buzz([40, 30, 40]); }
    }
  },
  draw(ctx) {
    ctx.fillStyle = '#f3e3c3'; ctx.fillRect(0, 70, W, 540);
    text(ctx, 'ONE OF THESE CLAIMS IS EDITED', W / 2, 118, 17, PAL.white);
    this.cards.forEach((c, i) => {
      const sel = i === this.pick;
      const s = sel ? 1 + 0.08 * easeOutBack(Math.min(1, this.st / 0.2)) : 1 + Math.sin(this.t * 3 + c.wob) * 0.008;
      ctx.save(); ctx.translate(c.x + CW / 2, c.y + CH / 2); ctx.scale(s, s); ctx.rotate(Math.sin(c.wob) * 0.025);
      ctx.translate(-CW / 2, -CH / 2);
      box(ctx, 0, 0, CW, CH, 10, PAL.white, 4, 5);
      label(ctx, `claim #${c.id}`, 10, 15, 11, PAL.ink, 'left', 800);
      label(ctx, `${i + 1}`, CW - 14, 15, 11, '#8a7f70', 'center', 900);
      ctx.save(); rr(ctx, 8, 26, CW - 16, CH - 54, 6); ctx.fillStyle = c.bg; ctx.fill(); ctx.clip();
      const cx = CW / 2, cy = 26 + (CH - 54) / 2 + 6;
      const f = i === this.fake;
      if (this.type === 'hand') hand(ctx, cx, cy + 6, f, c.skin);
      else if (this.type === 'sign') sign(ctx, cx, cy + 4, f, c.tint);
      else { ctx.fillStyle = '#c9bfae'; ctx.fillRect(0, cy + 34, CW, 60); ball(ctx, cx - 6, cy + 4, f, c.tint); }
      ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; rr(ctx, 8, 26, CW - 16, CH - 54, 6); ctx.stroke();
      // footer like a claim card
      box(ctx, 8, CH - 23, 54, 16, 8, PAL.yellow, 2);
      label(ctx, 'vote', 35, CH - 15, 10, PAL.ink, 'center', 900);
      label(ctx, '0.01 eth', CW - 10, CH - 15, 10, PAL.ink, 'right', 800);
      if (this.locked && (sel || i === this.fake)) {
        ctx.lineWidth = 6; ctx.strokeStyle = i === this.fake ? PAL.green : PAL.red; rr(ctx, -3, -3, CW + 6, CH + 6, 12); ctx.stroke();
      }
      ctx.restore();
    });
    if (this.locked) {
      const c = this.cards[this.pick];
      if (this.pick === this.fake) stamp(ctx, TELLS[this.type], W / 2, 560, 22, PAL.green, -0.06);
      else { stamp(ctx, 'THAT ONE’S REAL', W / 2, 560, 22, PAL.red, 0.06); text(ctx, '✕', c.x + CW / 2, c.y + CH / 2, 70, PAL.red); }
    } else text(ctx, 'TAP THE FAKE', W / 2, 562, 20, PAL.yellow);
  },
  result() { return this.res; },
};
