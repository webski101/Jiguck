// 7. SHOW ME RED (camera): fill the centre box with the target colour and hold it for 300ms.
// Target is picked at random from red, blue, green or yellow.
import { rng } from '../engine.js';
import { camRound, swatch, text, label, box, PAL, BY } from '../camround.js';

const TARGETS = {
  RED: { color: PAL.red, test: (h) => h < 18 || h >= 335 },
  BLUE: { color: PAL.blue, test: (h) => h >= 190 && h < 255 },
  GREEN: { color: PAL.green, test: (h) => h >= 80 && h < 165 },
  YELLOW: { color: PAL.yellow, test: (h) => h >= 40 && h < 70 },
};

const game = camRound({
  id: 'showred', name: 'Show Me Colour', prompt: 'SHOW ME RED!', hint: 'point your camera at something red',
  setup() {
    this.target = rng.pick(Object.keys(TARGETS));
    // the prompt card reads the live target
    game.prompt = `SHOW ME ${this.target}!`;
    game.hint = `point your camera at something ${this.target.toLowerCase()}`;
  },
  check(s) { return s.s > 0.35 && s.v > 0.25 && TARGETS[this.target].test(s.h); },
  photoLabel() { return `${this.target.toLowerCase()} proof`; },
  drawInfo(ctx) {
    const t = TARGETS[this.target];
    box(ctx, 40, 104, 280, 50, 25, PAL.white, 4, 4);
    label(ctx, 'SHOW ME', 128, 130, 20, PAL.ink, 'center', 900);
    text(ctx, this.target, 238, 130, 26, t.color, { stroke: 6 });
    swatch(ctx, 64, BY + 164, this.sample);
    label(ctx, this.sample ? (this.ok ? 'match! hold it…' : 'not quite…') : '', 86, BY + 164, 14, PAL.white, 'left', 800);
  },
});
export default game;
