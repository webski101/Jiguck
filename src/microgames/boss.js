// BOSS, THE OPEN BOUNTY: three contributors try to vote your claim down.
// Tap each NO bubble before it fills up and turns into a vote. It speeds up. Two NO votes and you lose.
import { W, PAL, rng, fx, text, box, rr, label, stamp, circle, clamp, lerp, buzz } from '../engine.js';
import { drawAvatar, drawSkater } from '../art.js';
import { sfx } from '../audio.js';

const XS = [66, 180, 294];
const AY = 176, BUB_Y = 278, MAX_NO = 2;
const NAMES = ['degen.eth', '0xfren', 'kickflip.base'];

export default {
  id: 'boss', name: 'The Open Bounty', prompt: 'THE OPEN BOUNTY', hint: 'pop every NO bubble before it votes!',
  init(ctx, speed, opts = {}) {
    this.speed = speed; this.dur = opts.duration || 8; this.t = 0; this.res = null; this.locked = false; this.st = 0;
    this.no = 0; this.popped = 0; this.flashT = 0; this.warned = false;
    this.av = XS.map((x, i) => ({ x, i, state: 'idle', wait: 0.35 + i * 0.35 + rng.range(0, 0.3), p: 0, ct: 1, hit: 0, mood: 0 }));
  },
  progress() { return clamp(this.t / this.dur, 0, 1); },
  update(dt, input) {
    this.t += dt; this.flashT = Math.max(0, this.flashT - dt);
    if (this.locked) { this.st += dt; if (this.st > 0.5 && !this.res) this.res = 'lose'; return; }
    const pr = this.progress();
    if (pr > 0.5 && !this.warned) { this.warned = true; fx.pop('IT SPEEDS UP!', W / 2, 360, PAL.red, 26); sfx.boss(); }
    // taps / keys
    const hits = [];
    for (const tp of input.taps) hits.push(tp);
    for (const k of ['1', '2', '3']) if (input.pressed.has(k)) hits.push({ x: XS[+k - 1], y: BUB_Y });
    for (const h of hits) {
      for (const a of this.av) {
        if (a.state === 'charge' && Math.hypot(h.x - a.x, h.y - BUB_Y) < 52) {
          a.state = 'idle'; a.wait = rng.range(0.25, 0.9) * lerp(1, 0.45, pr); a.p = 0; a.mood = 0;
          this.popped++; sfx.pop(); buzz(12);
          fx.burst(a.x, BUB_Y, 14, [PAL.red, PAL.white, PAL.yellow], 220);
          fx.pop('POP!', a.x, BUB_Y - 30, PAL.yellow, 20);
        }
      }
    }
    for (const a of this.av) {
      a.hit = Math.max(0, a.hit - dt * 3);
      if (a.state === 'idle') {
        a.wait -= dt;
        if (a.wait <= 0) { a.state = 'charge'; a.p = 0; a.ct = lerp(1.55, 0.8, pr) / Math.sqrt(this.speed); a.mood = -1; sfx.blip(0.6); }
      } else if (a.state === 'charge') {
        a.p += dt / a.ct;
        if (a.p >= 1) {
          a.state = 'idle'; a.wait = rng.range(0.5, 1.0); a.p = 0; a.hit = 1; a.mood = -1;
          this.no++; this.flashT = 0.3; sfx.vote(); sfx.hurt(); fx.shake(10, 0.3); buzz([50, 30, 50]);
          fx.pop('NO VOTE!', a.x, AY - 40, PAL.red, 22);
          if (this.no >= MAX_NO) { this.locked = true; }
        }
      }
    }
  },
  onTimeout() { return this.no < MAX_NO ? 'win' : 'lose'; },
  draw(ctx) {
    const pr = this.progress();
    ctx.fillStyle = this.flashT > 0 ? '#ffd0cc' : '#2b2350'; ctx.fillRect(0, 66, W, 540);
    // stage lights
    ctx.fillStyle = 'rgba(255,210,63,.08)';
    for (const x of XS) { ctx.beginPath(); ctx.moveTo(x - 20, 66); ctx.lineTo(x + 20, 66); ctx.lineTo(x + 60, 240); ctx.lineTo(x - 60, 240); ctx.fill(); }
    label(ctx, 'CONTRIBUTORS ARE VOTING', W / 2, 92, 15, PAL.yellow, 'center', 900);
    for (const a of this.av) {
      const wob = a.state === 'charge' ? Math.sin(this.t * (20 + a.p * 30)) * (2 + a.p * 4) : 0;
      drawAvatar(ctx, a.x + wob, AY - a.hit * 10, 36, a.i, a.mood, Math.floor(this.t * 2 + a.i) % 7 === 0);
      label(ctx, NAMES[a.i], a.x, AY + 52, 11, PAL.white, 'center', 800);
      if (a.state === 'charge') {
        const s = 0.7 + a.p * 0.5;
        ctx.save(); ctx.translate(a.x, BUB_Y); ctx.scale(s, s);
        // speech bubble tail
        ctx.beginPath(); ctx.moveTo(-10, -30); ctx.lineTo(0, -52); ctx.lineTo(10, -30); ctx.fillStyle = PAL.white; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.stroke();
        circle(ctx, 0, 0, 38, PAL.white, 5);
        ctx.lineWidth = 8; ctx.strokeStyle = a.p > 0.7 ? PAL.red : PAL.orange; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + a.p * Math.PI * 2); ctx.stroke();
        text(ctx, 'NO', 0, 2, 26, PAL.red, { stroke: 5 });
        ctx.restore();
      }
    }
    // your claim + tally
    box(ctx, 40, 382, 280, 150, 16, PAL.white, 4, 6);
    label(ctx, 'YOUR CLAIM', 60, 402, 13, PAL.ink, 'left', 900);
    ctx.save(); rr(ctx, 56, 414, 96, 100, 8); ctx.fillStyle = PAL.sky; ctx.fill(); ctx.clip();
    ctx.fillStyle = '#c9bfae'; ctx.fillRect(56, 490, 96, 30); drawSkater(ctx, 104, 494, 0.62, { t: this.t, crouch: 0.3 });
    ctx.restore(); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; rr(ctx, 56, 414, 96, 100, 8); ctx.stroke();
    label(ctx, 'NO votes', 236, 422, 14, PAL.ink, 'center', 900);
    for (let i = 0; i < MAX_NO; i++) circle(ctx, 214 + i * 44, 456, 16, i < this.no ? PAL.red : '#eee', 4);
    label(ctx, `popped ${this.popped}`, 236, 498, 13, PAL.ink, 'center', 800);
    // vote clock
    box(ctx, 40, 546, 280, 22, 11, '#3a3346', 3);
    ctx.fillStyle = PAL.green; rr(ctx, 43, 549, 274 * pr, 16, 8); ctx.fill();
    label(ctx, 'hold out until the vote ends', W / 2, 588, 13, PAL.white, 'center', 800);
    if (this.locked) stamp(ctx, 'VOTED DOWN', W / 2, 330, 34, PAL.red, 0.1);
  },
  result() { return this.res; },
};
