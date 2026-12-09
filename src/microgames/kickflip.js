// 2. LAND THE KICKFLIP: swipe up while the skater is on the ramp lip.
// A nod to poidh's world-record kickflip bounty.
import { W, PAL, rng, fx, text, box, label, stamp, circle, clamp, buzz } from '../engine.js';
import { drawSkater, drawBoard } from '../art.js';
import { sfx } from '../audio.js';

const GY = 470;          // ground
const RAMP0 = 140, LIP = 212, LIPY = 422;
const START = 10;

export default {
  id: 'kickflip', name: 'Land the Kickflip', prompt: 'LAND THE KICKFLIP!', hint: 'swipe up at the ramp',
  init(ctx, speed) {
    this.speed = speed;
    this.x = START; this.y = GY; this.v = rng.range(118, 132) * speed;
    this.win = Math.max(26, 46 / Math.sqrt(speed));
    this.state = 'roll'; this.t = 0; this.st = 0; this.res = null; this.locked = false;
    this.vy = 0; this.flip = 0; this.rot = 0; this.bx = 0; this.by = 0; this.bvx = 0; this.bvy = 0;
    this.crowd = rng.int(0, 999);
  },
  groundAt(x) {
    if (x < RAMP0) return GY;
    if (x <= LIP) return GY - (GY - LIPY) * ((x - RAMP0) / (LIP - RAMP0));
    return GY;
  },
  inWindow() { return this.x >= LIP - this.win && this.x <= LIP + 4; },
  bail(kind) {
    this.state = 'bail'; this.st = 0; this.locked = true; this.kind = kind;
    this.vy = -260; this.bx = this.x; this.by = this.y; this.bvx = this.v * 1.6; this.bvy = -300;
    sfx.hurt(); fx.shake(10, 0.35); buzz([40, 30, 60]);
  },
  update(dt, input) {
    this.t += dt; this.st += dt;
    const swipe = input.swipeUp || input.pressed.has(' ');
    if (this.state === 'roll') {
      this.x += this.v * dt; this.y = this.groundAt(this.x);
      if (swipe) {
        if (this.inWindow()) {
          this.state = 'air'; this.st = 0; this.locked = true; this.vy = -430; this.vx = this.v * 1.1;
          sfx.flip(); fx.burst(this.x, this.y, 10, [PAL.white, PAL.yellow], 160, { angle: -Math.PI / 2, spread: 2 }); buzz(25);
        } else this.bail('early');
      } else if (this.x > LIP + 4) this.bail('late');
    } else if (this.state === 'air') {
      this.vy += 1250 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
      this.flip = clamp(this.st / 0.55, 0, 1);
      if (this.y >= GY && this.vy > 0) {
        this.y = GY; this.state = 'landed'; this.st = 0; sfx.thud(); fx.shake(5, 0.15);
        fx.burst(this.x, GY, 16, [PAL.yellow, PAL.white, PAL.red], 220, { angle: -Math.PI / 2, spread: 2.4 });
        fx.pop('KICKFLIP!', this.x - 20, GY - 120, PAL.yellow, 32);
      }
    } else if (this.state === 'landed') {
      this.x += this.v * 0.6 * dt;
      if (this.st > 0.35 && !this.res) this.res = 'win';
    } else if (this.state === 'bail') {
      this.vy += 1100 * dt; this.y = Math.min(GY + 4, this.y + this.vy * dt); this.x += this.v * 0.5 * dt;
      this.rot = Math.min(1.4, this.rot + dt * 5);
      this.bvy += 1100 * dt; this.bx += this.bvx * dt; this.by = Math.min(GY, this.by + this.bvy * dt);
      if (this.st > 0.5 && !this.res) this.res = 'lose';
    }
  },
  draw(ctx) {
    // sky + billboard
    ctx.fillStyle = PAL.sky; ctx.fillRect(0, 70, W, GY - 70);
    box(ctx, 40, 120, 280, 96, 10, PAL.white, 4, 5);
    label(ctx, 'OPEN BOUNTY', W / 2, 142, 13, PAL.red, 'center', 900);
    label(ctx, 'KICKFLIP WORLD RECORD', W / 2, 168, 20, PAL.ink, 'center', 900);
    label(ctx, 'pics or it didn’t happen', W / 2, 194, 13, PAL.ink, 'center', 700);
    ctx.fillStyle = PAL.ink; ctx.fillRect(90, 216, 8, 70); ctx.fillRect(262, 216, 8, 70);
    // crowd
    for (let i = 0; i < 9; i++) {
      const cx = 20 + i * 40, hop = Math.abs(Math.sin(this.t * 6 + i)) * (this.state === 'landed' ? 14 : 3);
      circle(ctx, cx, 330 - hop, 14, [PAL.pink, PAL.yellow, PAL.green, PAL.purple][(i + this.crowd) % 4], 3);
    }
    ctx.fillStyle = '#7fb069'; ctx.fillRect(0, 340, W, GY - 340);
    // ground
    ctx.fillStyle = '#c9bfae'; ctx.fillRect(0, GY, W, 140);
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, GY, W, 4);
    // ramp
    ctx.beginPath(); ctx.moveTo(RAMP0 - 6, GY + 2); ctx.lineTo(LIP, LIPY); ctx.lineTo(LIP + 8, LIPY); ctx.lineTo(LIP + 8, GY + 2); ctx.closePath();
    ctx.fillStyle = PAL.orange; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = 'round'; ctx.stroke();
    // window hint glow on the lip
    if (this.state === 'roll' && this.inWindow()) { circle(ctx, LIP, LIPY - 4, 10 + Math.sin(this.t * 30) * 2, PAL.yellow, 3); }
    // skater
    const ang = this.state === 'roll' && this.x > RAMP0 && this.x < LIP ? -Math.atan2(GY - LIPY, LIP - RAMP0) : 0;
    if (this.state === 'bail') {
      drawBoard(ctx, this.bx, this.by - 4, 1, this.st * 2, this.st * 6);
      drawSkater(ctx, this.x, this.y, 1, { t: this.t, bail: this.rot, noBoard: true });
    } else {
      ctx.save(); ctx.translate(this.x, this.y - 6); ctx.rotate(ang);
      if (this.state === 'air') {
        drawBoard(ctx, 0, 0, 1, this.flip);
        drawSkater(ctx, 0, -10 - Math.sin(this.flip * Math.PI) * 18, 1, { t: this.t, crouch: 1, noBoard: true });
      } else drawSkater(ctx, 0, 0, 1, { t: this.t, crouch: this.state === 'landed' ? 0.8 : 0.2 });
      ctx.restore();
    }
    // timing meter
    const mx = 40, mw = 280, my = 540;
    box(ctx, mx, my, mw, 22, 11, PAL.white, 4);
    const toM = (x) => mx + clamp((x - START) / (LIP + 30 - START), 0, 1) * mw;
    ctx.fillStyle = PAL.green; ctx.fillRect(toM(LIP - this.win), my + 4, toM(LIP + 4) - toM(LIP - this.win), 14);
    const mk = toM(this.state === 'roll' ? this.x : this.x);
    ctx.fillStyle = PAL.ink; ctx.fillRect(mk - 3, my - 6, 6, 34);
    if (this.state === 'roll') text(ctx, 'SWIPE ↑ ON THE LIP', W / 2, 588, 18, PAL.yellow);
    if (this.state === 'bail') stamp(ctx, this.kind === 'early' ? 'TOO EARLY' : 'TOO LATE', W / 2, 300, 30, PAL.red, 0.1);
    if (this.state === 'landed') stamp(ctx, 'LANDED', W / 2, 300, 34, PAL.green, -0.12);
  },
  result() { return this.res; },
};
