// 8. LIGHTS ON (camera): point the camera at something bright, hold 300ms.
// Bright = average V > 0.7 (spec) and average luminance > 0.55, so a saturated blue wall doesn't count.
import { clamp } from '../engine.js';
import { camRound, label, box, PAL, BY, BOX } from '../camround.js';

const THRESH = 0.7;

export default camRound({
  id: 'lightson', name: 'Lights On', prompt: 'LIGHTS ON!', hint: 'point your camera at something bright',
  setup() {},
  check(s) { return s.v > THRESH && (0.299 * s.r + 0.587 * s.g + 0.114 * s.b) / 255 > 0.55; },
  photoLabel() { return 'bright proof'; },
  drawInfo(ctx) {
    box(ctx, 40, 104, 280, 50, 25, PAL.white, 4, 4);
    label(ctx, 'FIND THE LIGHT', 180, 130, 20, PAL.ink, 'center', 900);
    // brightness meter
    const x = 300, y = BY, h = BOX;
    box(ctx, x, y, 22, h, 11, '#2a2433', 3);
    const v = this.sample ? clamp(this.sample.v, 0, 1) : 0;
    ctx.fillStyle = v > THRESH ? PAL.yellow : '#9a8fb0';
    ctx.fillRect(x + 4, y + h - 4 - (h - 8) * v, 14, (h - 8) * v);
    ctx.fillStyle = PAL.red; ctx.fillRect(x - 6, y + h - (h * THRESH), 34, 4);
    ctx.beginPath(); ctx.arc(311, y - 18, 9, 0, Math.PI * 2); ctx.fillStyle = PAL.yellow; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; ctx.stroke();
    label(ctx, this.sample ? `${Math.round(v * 100)}%` : '', 311, y + h + 16, 13, PAL.white, 'center', 900);
  },
});
