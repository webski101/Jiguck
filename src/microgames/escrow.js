// 4. FUND THE ESCROW: drag the chest, catch 5 ETH coins, dodge red gas spikes.
import { W, PAL, rng, fx, text, box, clamp, buzz } from '../engine.js';
import { drawCoin, drawSpike, drawChest, drawEth } from '../art.js';
import { sfx } from '../audio.js';

const CY = 560, CHW = 82, CHH = 62, NEED = 5;

export default {
  id: 'escrow', name: 'Fund the Escrow', prompt: 'FUND THE ESCROW!', hint: 'drag to catch 5 ETH',
  init(ctx, speed) {
    this.speed = speed; this.t = 0; this.res = null; this.locked = false; this.st = 0;
    this.x = W / 2; this.tx = W / 2; this.got = 0; this.sq = 0; this.glow = 0; this.hit = false;
    this.fall = 400 * speed;
    this.items = [];
    let lx = W / 2;
    // pre-placed coins so the action starts right away
    for (const y of [150, 0, -150]) { lx = clamp(lx + rng.range(-130, 130), 40, W - 40); this.items.push({ k: 'coin', x: lx, y, ph: rng.range(0, 6) }); }
    this.nextCoin = 0.18; this.nextSpike = 0.5; this.lx = lx;
  },
  spawn(k) {
    if (k === 'coin') { this.lx = clamp(this.lx + rng.range(-150, 150), 34, W - 34); this.items.push({ k, x: this.lx, y: 70, ph: rng.range(0, 6) }); }
    else this.items.push({ k, x: clamp(this.x + rng.range(-90, 90), 30, W - 30), y: 70, ph: 0 });
  },
  update(dt, input) {
    this.t += dt;
    this.sq *= Math.pow(0.001, dt); this.glow = Math.max(0, this.glow - dt * 3);
    if (this.locked) { this.st += dt; if (this.st > 0.4 && !this.res) this.res = this.hit ? 'lose' : 'win'; }
    if (!this.locked) {
      if (input.down) this.tx = input.x;
      if (input.keys.has('ArrowLeft') || input.keys.has('a')) this.tx = this.x - 420 * dt;
      if (input.keys.has('ArrowRight') || input.keys.has('d')) this.tx = this.x + 420 * dt;
      this.tx = clamp(this.tx, CHW / 2, W - CHW / 2);
      const nx = this.x + (this.tx - this.x) * Math.min(1, dt * 22);
      this.sq += clamp((nx - this.x) * 0.002, -0.06, 0.06);
      this.x = nx;
      this.nextCoin -= dt; this.nextSpike -= dt;
      if (this.nextCoin <= 0) { this.spawn('coin'); this.nextCoin = 0.34 / this.speed; }
      if (this.nextSpike <= 0) { this.spawn('spike'); this.nextSpike = rng.range(0.6, 1.0) / this.speed; }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.y += this.fall * (it.k === 'spike' ? 1.15 : 1) * dt; it.ph += dt;
      if (!this.locked && it.y > CY - CHH && it.y < CY - 10 && Math.abs(it.x - this.x) < CHW / 2 + 6) {
        this.items.splice(i, 1);
        if (it.k === 'coin') {
          this.got++; this.sq = -0.18; this.glow = 1; sfx.coin(); buzz(10);
          fx.burst(it.x, CY - CHH, 10, [PAL.yellow, PAL.white], 180, { angle: -Math.PI / 2, spread: 2 });
          fx.pop(`${this.got}/${NEED}`, this.x, CY - 100, PAL.yellow, 26);
          if (this.got >= NEED) { this.locked = true; sfx.pass(); }
        } else {
          this.hit = true; this.locked = true; sfx.hurt(); fx.shake(12, 0.35); fx.flash(PAL.red, 0.5); buzz([60, 30, 60]);
          fx.burst(it.x, it.y, 18, [PAL.red, PAL.ink], 260);
        }
        continue;
      }
      if (it.y > 680) this.items.splice(i, 1);
    }
  },
  draw(ctx) {
    ctx.fillStyle = '#2b2350'; ctx.fillRect(0, 70, W, 540);
    // block-grid backdrop (Base-y blue blocks)
    ctx.fillStyle = 'rgba(47,107,255,.25)';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * 60 + 6, 90 + y * 80, 48, 60);
    // counter
    box(ctx, W / 2 - 70, 84, 140, 44, 22, PAL.white, 4, 4);
    drawEth(ctx, W / 2 - 40, 106, 1.3, PAL.blue);
    text(ctx, `${this.got} / ${NEED}`, W / 2 + 14, 107, 24, PAL.yellow);
    for (const it of this.items) { if (it.k === 'coin') drawCoin(ctx, it.x, it.y, 16, it.ph); else drawSpike(ctx, it.x, it.y, 1.05, it.ph); }
    ctx.fillStyle = '#1c1738'; ctx.fillRect(0, CY, W, 50);
    drawChest(ctx, this.x, CY + 4, CHW, CHH, this.sq, this.glow);
    if (this.locked && this.hit) text(ctx, 'GAS SPIKE!', W / 2, 320, 36, PAL.red);
    if (this.locked && !this.hit) text(ctx, 'FUNDED!', W / 2, 320, 40, PAL.green);
  },
  result() { return this.res; },
};
