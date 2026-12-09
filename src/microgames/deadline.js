// 6. DEADLINE DASH: drag the claim card into the submit slot before the clock hits 11:59.
import { W, PAL, rng, fx, text, box, rr, label, stamp, circle, clamp, buzz, easeOutBack } from '../engine.js';
import { photoFrame, drawCat, stroke } from '../art.js';
import { sfx } from '../audio.js';

const CARD_W = 104, CARD_H = 130;
const HOME = { x: 70, y: 480 };

export default {
  id: 'deadline', name: 'Deadline Dash', prompt: 'BEAT THE DEADLINE!', hint: 'drag your claim into the slot',
  init(ctx, speed, opts = {}) {
    this.speed = speed; this.dur = opts.duration || 4; this.t = 0; this.res = null; this.locked = false; this.st = 0;
    this.cx = HOME.x; this.cy = HOME.y; this.drag = false; this.ox = 0; this.oy = 0; this.sq = 0;
    this.slot = { x: rng.range(220, 290), y: 352, w: 120, h: 150 };
    this.slotV = speed > 1.05 ? rng.pick([-1, 1]) * 70 * speed : 0;
    this.slot0 = this.slot.x; this.tilt = 0; this.claimId = rng.int(1000, 9999);
  },
  inSlot() { const s = this.slot; return Math.abs(this.cx - s.x) < s.w / 2 + 6 && Math.abs(this.cy - s.y) < s.h / 2 + 6; },
  update(dt, input) {
    this.t += dt;
    if (this.locked) {
      this.st += dt; this.cx += (this.slot.x - this.cx) * Math.min(1, dt * 18); this.cy += (this.slot.y - this.cy) * Math.min(1, dt * 18);
      if (this.st > 0.4 && !this.res) this.res = 'win'; return;
    }
    if (this.slotV) {
      this.slot.x += this.slotV * dt;
      if (this.slot.x > W - 70) { this.slot.x = W - 70; this.slotV *= -1; }
      if (this.slot.x < 200) { this.slot.x = 200; this.slotV *= -1; }
    }
    if (input.tapped && Math.abs(input.tx - this.cx) < CARD_W / 2 + 14 && Math.abs(input.ty - this.cy) < CARD_H / 2 + 14) {
      this.drag = true; this.ox = this.cx - input.tx; this.oy = this.cy - input.ty; sfx.blip(1.2); this.sq = 0.12; buzz(8);
    }
    if (this.drag && input.down) {
      const nx = input.x + this.ox, ny = input.y + this.oy;
      this.tilt = clamp((nx - this.cx) * 0.02, -0.4, 0.4);
      this.cx = clamp(nx, 40, W - 40); this.cy = clamp(ny, 110, 580);
    } else if (this.drag) {
      this.drag = false;
      if (this.inSlot()) {
        this.locked = true; sfx.stamp(); buzz(25); fx.burst(this.slot.x, this.slot.y, 26, undefined, 260);
      } else { sfx.blip(0.7); }
    }
    if (!this.drag && !this.locked) { this.cx += (HOME.x - this.cx) * Math.min(1, dt * 10); this.cy += (HOME.y - this.cy) * Math.min(1, dt * 10); }
    this.tilt *= Math.pow(0.002, dt); this.sq *= Math.pow(0.001, dt);
  },
  drawClock(ctx) {
    const p = clamp(this.t / this.dur, 0, 1);
    const totalSec = 55 * 60 + p * 4 * 60;
    const mm = Math.floor(totalSec / 60), ss = Math.floor(totalSec % 60);
    const urgent = p > 0.7;
    const cx = 92, cy = 175, r = 64;
    const shake = urgent && !this.locked ? Math.sin(this.t * 60) * 2 : 0;
    ctx.save(); ctx.translate(shake, 0);
    circle(ctx, cx, cy, r + 8, urgent ? PAL.red : PAL.ink, 0);
    circle(ctx, cx, cy, r, PAL.white, 5);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * (r - 6), cy - Math.cos(a) * (r - 6)); ctx.lineTo(cx + Math.sin(a) * (r - 14), cy - Math.cos(a) * (r - 14)); stroke(ctx, 4); }
    // deadline wedge 11:59
    ctx.fillStyle = 'rgba(255,61,46,.25)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r - 4, -Math.PI / 2 - 0.1, -Math.PI / 2); ctx.closePath(); ctx.fill();
    const ha = (11 + mm / 60) / 12 * Math.PI * 2, ma = mm / 60 * Math.PI * 2 + ss / 3600 * Math.PI * 2, sa = ss / 60 * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ha) * r * 0.5, cy - Math.cos(ha) * r * 0.5); stroke(ctx, 7);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(ma) * r * 0.8, cy - Math.cos(ma) * r * 0.8); stroke(ctx, 5);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(sa) * r * 0.85, cy - Math.cos(sa) * r * 0.85); ctx.lineWidth = 2; ctx.strokeStyle = PAL.red; ctx.stroke();
    circle(ctx, cx, cy, 5, PAL.ink, 0);
    ctx.restore();
    box(ctx, 176, 128, 160, 64, 12, PAL.ink, 0);
    label(ctx, `11:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 256, 162, 30, urgent ? PAL.red : PAL.green, 'center', 900);
    label(ctx, 'claims close 11:59', 256, 210, 13, PAL.ink, 'center', 800);
  },
  draw(ctx) {
    ctx.fillStyle = '#ffe2d6'; ctx.fillRect(0, 70, W, 540);
    this.drawClock(ctx);
    // slot
    const s = this.slot;
    const hot = this.drag && this.inSlot();
    box(ctx, s.x - s.w / 2 - 8, s.y - s.h / 2 - 30, s.w + 16, s.h + 46, 16, PAL.ink, 0);
    label(ctx, 'SUBMIT CLAIM', s.x, s.y - s.h / 2 - 14, 13, PAL.yellow, 'center', 900);
    ctx.setLineDash([8, 6]); ctx.lineWidth = 4; ctx.strokeStyle = hot ? PAL.green : PAL.white;
    rr(ctx, s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, 10); ctx.stroke(); ctx.setLineDash([]);
    if (!this.locked) { const a = Math.sin(this.t * 8) * 6; text(ctx, '↓', s.x, s.y + a, 40, hot ? PAL.green : PAL.yellow); }
    // card
    ctx.save(); ctx.translate(this.cx, this.cy); ctx.rotate(this.tilt);
    const k = this.drag ? 1.08 : 1;
    ctx.scale(k * (1 + this.sq), k * (1 - this.sq));
    photoFrame(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, '#fff0a8');
    ctx.save(); rr(ctx, -CARD_W / 2 + 7, -CARD_H / 2 + 7, CARD_W - 14, CARD_H - 22, 3); ctx.clip();
    drawCat(ctx, -4, -6, 0.75, this.t, PAL.orange);
    ctx.restore();
    label(ctx, `claim #${this.claimId}`, 0, CARD_H / 2 - 8, 10, PAL.ink, 'center', 900);
    ctx.restore();
    if (this.locked) stamp(ctx, 'SUBMITTED', W / 2, 520, 30, PAL.green, -0.12, easeOutBack(Math.min(1, this.st / 0.2)));
    else if (!this.drag) text(ctx, 'DRAG IT!', HOME.x + 100, HOME.y + 70, 20, PAL.yellow);
  },
  result() { return this.res; },
};
