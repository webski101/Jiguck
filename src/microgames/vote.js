// 5. WIN THE VOTE: open-bounty vote. Mash taps to push YES past 50% while NO pushes back.
import { W, PAL, rng, fx, text, box, rr, label, stamp, clamp, buzz } from '../engine.js';
import { drawAvatar, photoFrame, drawSkater } from '../art.js';
import { sfx } from '../audio.js';

const BX = 24, BY = 404, BW = W - 48, BH = 54;

export default {
  id: 'vote', name: 'Win the Vote', prompt: 'WIN THE VOTE!', hint: 'mash to vote YES',
  init(ctx, speed) {
    this.speed = speed; this.t = 0; this.res = null; this.locked = false; this.st = 0;
    this.yes = 0.24; this.shown = 0.24; this.push = 0.045; this.drain = 0.085 * speed;
    this.surge = 0; this.nextSurge = rng.range(0.6, 1.2); this.pulse = 0; this.taps = 0;
    this.yesAv = []; this.noAv = [0, 1, 2].map((i) => ({ v: (i + 2) % 5, x: 0, pop: 0 }));
  },
  update(dt, input) {
    this.t += dt; this.pulse = Math.max(0, this.pulse - dt * 6);
    if (this.locked) { this.st += dt; if (this.st > 0.45 && !this.res) this.res = 'win'; this.shown += (this.yes - this.shown) * Math.min(1, dt * 14); return; }
    const n = input.taps.length + (input.pressed.has(' ') || input.pressed.has('Enter') ? 1 : 0);
    if (n) {
      this.yes += this.push * n; this.pulse = 1; this.taps += n; sfx.tap(); buzz(8);
      fx.burst(BX + BW * this.shown, BY + BH / 2, 4 * n, [PAL.green, PAL.white], 160, { life: 0.4, size: 5 });
      if (this.taps % 6 === 0 && this.yesAv.length < 5) this.yesAv.push({ v: this.yesAv.length, pop: 1 });
    }
    this.nextSurge -= dt;
    if (this.nextSurge <= 0) { this.surge = 0.35; this.nextSurge = rng.range(0.7, 1.3) / this.speed; sfx.vote(); fx.shake(3, 0.15); }
    this.surge = Math.max(0, this.surge - dt);
    this.yes -= (this.drain + (this.surge > 0 ? 0.16 * this.speed : 0)) * dt;
    this.yes = clamp(this.yes, 0.04, 1);
    this.shown += (this.yes - this.shown) * Math.min(1, dt * 14);
    for (const a of this.yesAv) a.pop = Math.max(0, a.pop - dt * 4);
    if (this.yes > 0.5) {
      this.locked = true; this.yes = 0.62; sfx.stamp(); buzz(30);
      fx.burst(W / 2, BY, 30, [PAL.green, PAL.yellow, PAL.white], 300);
    }
  },
  onTimeout() { return this.yes > 0.5 ? 'win' : 'lose'; },
  draw(ctx) {
    ctx.fillStyle = '#efe4ff'; ctx.fillRect(0, 70, W, 540);
    // the claim being voted on
    box(ctx, 70, 84, 220, 198, 14, PAL.white, 4, 5);
    label(ctx, 'claim under vote', 86, 102, 12, PAL.ink, 'left', 900);
    ctx.save(); rr(ctx, 82, 114, 196, 126, 8); ctx.clip(); ctx.fillStyle = PAL.sky; ctx.fillRect(82, 114, 196, 126);
    ctx.fillStyle = '#c9bfae'; ctx.fillRect(82, 210, 196, 40);
    drawSkater(ctx, 180, 214, 0.9, { t: this.t, crouch: 0.4 });
    ctx.restore(); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; rr(ctx, 82, 114, 196, 126, 8); ctx.stroke();
    label(ctx, 'OPEN BOUNTY · 0.08 ETH', W / 2, 262, 12, PAL.ink, 'center', 800);
    // contributors
    const yAv = 330;
    this.noAv.forEach((a, i) => drawAvatar(ctx, W - 48 - i * 42, yAv + (this.surge > 0 ? Math.sin(this.t * 40 + i) * 3 : 0), 17, a.v, -1));
    this.yesAv.forEach((a, i) => drawAvatar(ctx, 48 + i * 42, yAv - a.pop * 14, 17, a.v + 1, 1));
    if (!this.yesAv.length) label(ctx, 'tap to rally YES voters', 24, yAv, 13, '#6a5f8a', 'left', 800);
    // vote bar
    const s = 1 + this.pulse * 0.04;
    ctx.save(); ctx.translate(W / 2, BY + BH / 2); ctx.scale(s, s); ctx.translate(-W / 2, -(BY + BH / 2));
    box(ctx, BX, BY, BW, BH, 27, PAL.red, 5, 6);
    ctx.save(); rr(ctx, BX, BY, BW, BH, 27); ctx.clip();
    ctx.fillStyle = PAL.green; ctx.fillRect(BX, BY, BW * this.shown, BH);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(BX, BY, BW, 12);
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = PAL.ink; rr(ctx, BX, BY, BW, BH, 27); ctx.stroke();
    // 50% marker
    ctx.fillStyle = PAL.ink; ctx.fillRect(W / 2 - 3, BY - 12, 6, BH + 24);
    label(ctx, '50%', W / 2, BY - 22, 13, PAL.ink, 'center', 900);
    text(ctx, `YES ${Math.round(this.shown * 100)}%`, BX + 14, BY + BH / 2, 20, PAL.white, { align: 'left' });
    text(ctx, `NO ${100 - Math.round(this.shown * 100)}%`, BX + BW - 14, BY + BH / 2, 20, PAL.white, { align: 'right' });
    ctx.restore();
    if (this.surge > 0 && !this.locked) text(ctx, 'NO VOTES INCOMING!', W / 2, 500, 20, PAL.red);
    if (this.locked) stamp(ctx, 'VOTE PASSED', W / 2, 520, 30, PAL.green, -0.1);
    else text(ctx, 'MASH!', W / 2, 560 + Math.sin(this.t * 20) * 2, 34, PAL.yellow);
  },
  result() { return this.res; },
};
