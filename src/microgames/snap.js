// 1. SNAP THE PROOF: tap the shutter while the subject is inside the centre frame.
import { W, PAL, rng, fx, text, box, rr, label, stamp, circle, buzz } from '../engine.js';
import { drawSkater, drawCat, drawUFO } from '../art.js';
import { sfx } from '../audio.js';

const VF = { x: 22, y: 118, w: 316, h: 360 };
const CX = W / 2, CY = VF.y + VF.h / 2;
const FR = 50; // half-width of the centre frame
const SUBJECTS = {
  skater: { label: 'a skater mid-trick', y: 70 },
  cat: { label: 'a cat on the run', y: 60 },
  ufo: { label: 'a real UFO', y: -40 },
};

export default {
  id: 'snap', name: 'Snap the Proof', prompt: 'SNAP THE PROOF!', hint: 'tap when it’s in the frame',
  init(ctx, speed) {
    this.speed = speed;
    this.kind = rng.pick(Object.keys(SUBJECTS));
    this.dir = rng.chance(0.5) ? 1 : -1;
    this.x = this.dir > 0 ? VF.x - 50 : VF.x + VF.w + 50;
    this.v = rng.range(250, 300) * speed;
    this.t = 0; this.res = null; this.locked = false; this.photo = null;
    this.shot = 0; this.good = false; this.ghost = 0;
    this.bounty = rng.pick(['0.01', '0.02', '0.005', '0.05']);
    this.catColor = rng.pick([PAL.orange, PAL.gray, PAL.pink]);
  },
  subjectY() {
    const base = CY + SUBJECTS[this.kind].y;
    if (this.kind === 'ufo') return base + Math.sin(this.t * 4) * 26;
    if (this.kind === 'cat') return base - Math.abs(Math.sin(this.t * 9)) * 22;
    return base;
  },
  inFrame() { return Math.abs(this.x - CX) < FR - 4; },
  update(dt, input) {
    this.t += dt;
    if (this.locked) {
      this.shot += dt;
      if (this.shot > 0.42 && !this.res) this.res = this.good ? 'win' : 'lose';
      return;
    }
    this.x += this.dir * this.v * dt;
    const lo = VF.x + 34, hi = VF.x + VF.w - 34;
    if (this.x > hi && this.dir > 0 && this.t > 0.3) this.dir = -1;
    if (this.x < lo && this.dir < 0 && this.t > 0.3) this.dir = 1;
    if (input.tapped || input.action) {
      this.locked = true; this.good = this.inFrame(); this.ghost = this.dir * this.v * 0.05;
      sfx.shutter(); fx.flash('#fff', 0.9); buzz(20);
      if (this.good) { this.photo = this.capture(); fx.burst(CX, CY, 18, undefined, 260); }
      else { fx.shake(6, 0.2); }
    }
  },
  drawSubject(ctx, x, y) {
    if (this.kind === 'skater') drawSkater(ctx, x, y, 1, { t: this.t, crouch: 0.3 });
    else if (this.kind === 'cat') drawCat(ctx, x, y, 1, this.t, this.catColor);
    else drawUFO(ctx, x, y, 1, this.t);
  },
  drawScene(ctx) {
    // street scene inside the viewfinder
    ctx.fillStyle = PAL.sky; ctx.fillRect(VF.x, VF.y, VF.w, VF.h);
    circle(ctx, VF.x + VF.w - 60, VF.y + 60, 26, PAL.yellow, 4);
    ctx.fillStyle = '#6aa6ff';
    for (let i = 0; i < 6; i++) { const bx = VF.x + i * 56 - 8; const bh = 90 + ((i * 37) % 70); box(ctx, bx, VF.y + VF.h * 0.62 - bh, 48, bh + 4, 4, i % 2 ? '#b7c6ff' : '#9fb4ff', 3); }
    ctx.fillStyle = '#c9bfae'; ctx.fillRect(VF.x, VF.y + VF.h * 0.62, VF.w, VF.h * 0.38);
    ctx.fillStyle = PAL.ink; ctx.fillRect(VF.x, VF.y + VF.h * 0.62, VF.w, 4);
    ctx.fillStyle = '#b3a993'; for (let i = 0; i < 7; i++) ctx.fillRect(VF.x + 10 + i * 48, VF.y + VF.h * 0.8, 26, 5);
    const y = this.subjectY();
    if (this.locked && !this.good) {
      ctx.globalAlpha = 0.35;
      for (let k = 3; k >= 1; k--) this.drawSubject(ctx, this.x - this.ghost * k * 3, y);
      ctx.globalAlpha = 1;
    }
    this.drawSubject(ctx, this.x, y);
  },
  capture() {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      const k = 256 / 200;
      g.translate(128, 128); g.scale(k, k); g.translate(-this.x, -(this.subjectY() - 10));
      this.drawScene(g);
      return c;
    } catch { return null; }
  },
  draw(ctx) {
    // camera body
    box(ctx, 10, 98, W - 20, 470, 26, PAL.ink, 0);
    ctx.save(); rr(ctx, VF.x, VF.y, VF.w, VF.h, 14); ctx.clip();
    this.drawScene(ctx);
    // grid
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(VF.x + VF.w * i / 3, VF.y); ctx.lineTo(VF.x + VF.w * i / 3, VF.y + VF.h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(VF.x, VF.y + VF.h * i / 3); ctx.lineTo(VF.x + VF.w, VF.y + VF.h * i / 3); ctx.stroke();
    }
    if (this.locked && !this.good) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(VF.x, VF.y, VF.w, VF.h); }
    ctx.restore();
    // centre frame brackets
    const inF = this.inFrame();
    const col = this.locked ? (this.good ? PAL.green : PAL.red) : inF ? PAL.green : PAL.yellow;
    const fh = 150, fy = CY - fh / 2 + 10;
    ctx.lineWidth = 6; ctx.strokeStyle = col; ctx.lineCap = 'square';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const bx = CX + sx * FR, by = (sy < 0 ? fy : fy + fh);
      ctx.beginPath(); ctx.moveTo(bx, by - sy * 22); ctx.lineTo(bx, by); ctx.lineTo(bx - sx * 22, by); ctx.stroke();
    }
    // HUD on viewfinder
    if (Math.floor(this.t * 3) % 2 === 0) circle(ctx, VF.x + 22, VF.y + 22, 7, PAL.red, 0);
    label(ctx, 'REC', VF.x + 36, VF.y + 23, 13, PAL.white, 'left');
    label(ctx, `BOUNTY: ${SUBJECTS[this.kind].label} · ${this.bounty} ETH`, CX, VF.y + VF.h - 16, 11, PAL.white, 'center', 800);
    // shutter button
    const pressed = this.locked && this.shot < 0.12;
    circle(ctx, CX, 528, 30, PAL.white, 5);
    circle(ctx, CX, 528, pressed ? 19 : 22, PAL.red, 4);
    if (this.locked) {
      if (this.good) {
        const s = Math.min(1, this.shot / 0.15);
        stamp(ctx, 'SHARP!', CX, CY - 40, 30, PAL.green, -0.15, 0.6 + 0.4 * s);
      } else {
        stamp(ctx, 'BLURRY', CX, CY - 40, 30, PAL.red, 0.12, 1);
      }
    } else {
      text(ctx, 'TAP!', CX, 586, 22, PAL.yellow);
    }
  },
  result() { return this.res; },
};
