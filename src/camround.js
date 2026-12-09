// Shared logic for camera microgames: live viewfinder, centre box sampling, 300ms hold to win.
import { W, PAL, fx, text, box, rr, label, stamp, circle, clamp, buzz } from './engine.js';
import * as cam from './camera.js';
import { sfx } from './audio.js';

const VF = { x: 20, y: 96, w: 320, h: 430 };
const BOX = 128;
export const BX = W / 2 - BOX / 2, BY = VF.y + VF.h / 2 - BOX / 2 - 10;
const HOLD = 0.3;

// def: { id, name, prompt, hint, setup(), check(sample) -> boolean, drawInfo(ctx, game), photoLabel() }
export function camRound(def) {
  return {
    ...def,
    camera: true,
    base: 5, // camera rounds get one extra second: you have to physically point at something
    init(ctx, speed) {
      this.speed = speed; this.t = 0; this.res = null; this.locked = false; this.st = 0;
      this.hold = 0; this.wait = 0; this.sample = null; this.ok = false; this.photo = null;
      def.setup.call(this);
    },
    waiting() { return !cam.ready() && this.wait < 3.5; },
    update(dt, input) {
      this.t += dt;
      if (this.locked) { this.st += dt; if (this.st > 0.4 && !this.res) this.res = 'win'; return; }
      if (!cam.ready()) {
        this.wait += dt;
        if ((this.wait > 0.5 && cam.failed()) || this.wait >= 3.5) this.res = 'skip';
        return;
      }
      this.sample = cam.sample(BX, BY, BOX, BOX);
      this.ok = !!this.sample && def.check.call(this, this.sample);
      if (this.ok) { this.hold += dt; if (Math.floor(this.hold * 20) !== Math.floor((this.hold - dt) * 20)) sfx.blip(1 + this.hold * 2); }
      else this.hold = Math.max(0, this.hold - dt * 2);
      if (this.hold >= HOLD) {
        this.locked = true;
        this.photo = cam.capture();
        this.photoLabel = def.photoLabel.call(this);
        sfx.shutter(); fx.flash('#fff', 1); buzz([20, 40, 20]);
        fx.burst(W / 2, BY + BOX / 2, 26, undefined, 280);
      }
    },
    draw(ctx) {
      box(ctx, 8, 78, W - 16, 520, 24, PAL.ink, 0);
      ctx.save(); rr(ctx, VF.x, VF.y, VF.w, VF.h, 16); ctx.clip();
      ctx.fillStyle = '#2a2433'; ctx.fillRect(VF.x, VF.y, VF.w, VF.h);
      const live = cam.draw(ctx, VF.x, VF.y, VF.w, VF.h);
      if (!live) {
        label(ctx, 'starting camera…', W / 2, VF.y + VF.h / 2 + 100, 16, PAL.white, 'center', 800);
      }
      // darken outside the box so the target area pops
      ctx.fillStyle = 'rgba(23,19,31,.35)';
      ctx.fillRect(VF.x, VF.y, VF.w, BY - VF.y); ctx.fillRect(VF.x, BY + BOX, VF.w, VF.y + VF.h - BY - BOX);
      ctx.fillRect(VF.x, BY, BX - VF.x, BOX); ctx.fillRect(BX + BOX, BY, VF.x + VF.w - BX - BOX, BOX);
      ctx.restore();
      // centre box + hold ring
      const k = clamp(this.hold / HOLD, 0, 1);
      ctx.lineWidth = 6; ctx.strokeStyle = this.locked ? PAL.green : this.ok ? PAL.green : PAL.white;
      rr(ctx, BX, BY, BOX, BOX, 10); ctx.stroke();
      if (k > 0 && !this.locked) {
        ctx.lineWidth = 10; ctx.strokeStyle = PAL.yellow; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(W / 2, BY + BOX / 2, BOX * 0.62, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
      }
      def.drawInfo.call(this, ctx);
      label(ctx, 'on-device only · nothing is uploaded', W / 2, VF.y + VF.h - 14, 11, PAL.white, 'center', 700);
      if (this.locked) stamp(ctx, 'PROOF!', W / 2, BY - 34, 30, PAL.green, -0.12);
    },
    result() { return this.res; },
  };
}

// small helper used by the info panels
export function swatch(ctx, x, y, s) {
  if (!s) { circle(ctx, x, y, 14, '#555', 3); return; }
  circle(ctx, x, y, 14, `rgb(${s.r | 0},${s.g | 0},${s.b | 0})`, 3);
}
export { VF, BOX };
export { text, label, box, PAL };
