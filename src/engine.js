// Engine: virtual canvas, pointer + keyboard input, seeded RNG, juice (shake, hit-stop,
// particles, flashes), drawing helpers and safe storage. No dependencies.

export const W = 360;
export const H = 640;

export const PAL = {
  ink: '#17131f',
  paper: '#fff6e6',
  cream: '#ffe9c7',
  red: '#ff3d2e',
  blue: '#2f6bff',
  yellow: '#ffd23f',
  green: '#1fc46a',
  pink: '#ff7ab6',
  purple: '#7c4dff',
  sky: '#8fd3ff',
  orange: '#ff9a1f',
  gray: '#d8cfbf',
  white: '#ffffff',
  skin: '#ffc89a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

// ---------- math ----------
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutBack = (t) => { const c = 1.70158; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeOutElastic = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1);

// ---------- RNG ----------
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export class Rng {
  constructor(seed) { this.f = seed == null ? Math.random : mulberry32(seed); }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(a + (b - a + 1) * this.f()); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
}
// Content RNG used by microgames. main.js reseeds it each round (deterministic in Daily Run).
export const rng = new Rng();
export function reseed(seed) { rng.f = seed == null ? Math.random : mulberry32(seed); }

export function todayUTC() { return new Date().toISOString().slice(0, 10); }

// ---------- storage ----------
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch { /* private mode etc. */ } },
};

// ---------- haptics ----------
export function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* ignore */ } }

// ---------- canvas / view ----------
export const view = { scale: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0, left: 0, top: 0 };
// The canvas covers only the letterboxed game rect; the margins are a static CSS background,
// so no pixels are wasted redrawing them every frame.
export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth, vh = window.innerHeight;
  // Leave room for notches / home indicators: the safe area insets are read from CSS vars.
  const cs = getComputedStyle(document.documentElement);
  const st = parseFloat(cs.getPropertyValue('--sat')) || 0;
  const sb = parseFloat(cs.getPropertyValue('--sab')) || 0;
  const avH = Math.max(100, vh - st - sb);
  const s = Math.min(vw / W, avH / H);
  const w = W * s, h = H * s;
  const left = (vw - w) / 2, top = st + (avH - h) / 2;
  Object.assign(canvas.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
  const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  view.scale = s; view.dpr = dpr; view.cw = w; view.ch = h;
  view.ox = 0; view.oy = 0; view.left = left; view.top = top;
}

// ---------- input ----------
// Per-frame snapshot. Events accumulate between frames; endFrame() clears the one-shot flags.
export const input = {
  x: W / 2, y: H / 2, down: false,
  tapped: false, tx: 0, ty: 0, taps: [],
  released: false, swipeUp: false, action: false,
  keys: new Set(), pressed: new Set(),
  onFirstGesture: null,
};
export function initInput(canvas) {
  const toV = (e) => ({ x: (e.clientX - view.left - view.ox) / view.scale, y: (e.clientY - view.top - view.oy) / view.scale });
  const ptrs = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = toV(e);
    ptrs.set(e.pointerId, { sx: p.x, sy: p.y, t: performance.now(), fired: false });
    input.x = p.x; input.y = p.y; input.down = true;
    input.tapped = true; input.tx = p.x; input.ty = p.y; input.taps.push(p);
    input.onFirstGesture?.();
  });
  canvas.addEventListener('pointermove', (e) => {
    const st = ptrs.get(e.pointerId);
    if (!st && e.pointerType !== 'mouse') return;
    const p = toV(e);
    input.x = p.x; input.y = p.y;
    if (st && !st.fired) {
      const dx = p.x - st.sx, dy = p.y - st.sy;
      if (dy < -28 && -dy > Math.abs(dx) * 1.1 && performance.now() - st.t < 400) { st.fired = true; input.swipeUp = true; }
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (!ptrs.size) input.down = false;
    input.released = true;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key;
    if (!e.repeat) {
      input.pressed.add(k);
      if (k === ' ' || k === 'Enter' || k === 'ArrowUp' || k === 'w') input.action = true;
      if (k === 'ArrowUp' || k === 'w') input.swipeUp = true;
    }
    input.keys.add(k);
    if (k === ' ' || k.startsWith('Arrow')) e.preventDefault();
    input.onFirstGesture?.();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key));
  window.addEventListener('blur', () => { input.keys.clear(); input.down = false; });
}
export function endFrame() {
  input.tapped = false; input.taps.length = 0; input.released = false;
  input.swipeUp = false; input.action = false; input.pressed.clear();
}

// ---------- juice ----------
const MAX_PARTS = 260;
export const fx = {
  shakeT: 0, shakeDur: 0, shakeA: 0, stop: 0, flashA: 0, flashC: '#fff',
  sx: 0, sy: 0, parts: [], pops: [],
  shake(a = 8, t = 0.3) { if (a >= this.shakeA * (this.shakeT / (this.shakeDur || 1))) { this.shakeA = a; this.shakeT = t; this.shakeDur = t; } },
  hitstop(ms) { this.stop = Math.max(this.stop, ms / 1000); },
  flash(c = '#fff', a = 0.8) { this.flashC = c; this.flashA = a; },
  burst(x, y, n = 14, colors = [PAL.yellow, PAL.red, PAL.blue, PAL.green, PAL.pink], spd = 220, opt = {}) {
    for (let i = 0; i < n && this.parts.length < MAX_PARTS; i++) {
      const a = opt.angle != null ? opt.angle + (Math.random() - 0.5) * (opt.spread ?? 1) : Math.random() * Math.PI * 2;
      const v = spd * (0.35 + Math.random() * 0.8);
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: opt.g ?? 520,
        life: 0, max: (opt.life ?? 0.7) * (0.6 + Math.random() * 0.6),
        s: (opt.size ?? 6) * (0.6 + Math.random() * 0.8), c: colors[(Math.random() * colors.length) | 0],
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, shape: opt.shape ?? (Math.random() < 0.5 ? 0 : 1),
      });
    }
  },
  pop(text, x, y, color = PAL.yellow, size = 28) { this.pops.push({ text, x, y, color, size, t: 0 }); },
  update(dt) {
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const k = this.shakeA * (this.shakeT / (this.shakeDur || 1));
      this.sx = (Math.random() * 2 - 1) * k; this.sy = (Math.random() * 2 - 1) * k;
    } else { this.sx = this.sy = 0; }
    this.flashA = Math.max(0, this.flashA - dt * 4);
    const ps = this.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i]; q.t += dt; if (q.t > 0.8) this.pops.splice(i, 1); }
  },
  draw(ctx) {
    for (const p of this.parts) {
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.fillStyle = p.c;
      if (p.shape === 0) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.5 * (0.5 + k * 0.5), 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const q of this.pops) {
      const t = q.t / 0.8;
      const s = t < 0.2 ? easeOutBack(t / 0.2) : 1;
      ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      text(ctx, q.text, q.x, q.y - t * 40, q.size * s, q.color);
    }
    ctx.globalAlpha = 1;
  },
  drawFlash(ctx) {
    if (this.flashA <= 0) return;
    ctx.globalAlpha = Math.min(1, this.flashA); ctx.fillStyle = this.flashC; ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1;
  },
  reset() { this.parts.length = 0; this.pops.length = 0; this.shakeT = 0; this.flashA = 0; this.stop = 0; },
};

// ---------- drawing helpers ----------
export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// Flat filled box with thick ink outline and an optional hard drop shadow.
export function box(ctx, x, y, w, h, r, fill, lw = 4, shadow = 0) {
  if (shadow) { ctx.fillStyle = PAL.ink; rr(ctx, x + shadow, y + shadow, w, h, r); ctx.fill(); }
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill();
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = PAL.ink; ctx.stroke(); }
}
export function circle(ctx, x, y, r, fill, lw = 4) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = PAL.ink; ctx.stroke(); }
}
export function font(size, weight = 900) { return `${weight} ${Math.round(size)}px ${FONT}`; }
// Chunky outlined text, centred by default.
export function text(ctx, str, x, y, size, fill = PAL.white, opt = {}) {
  ctx.font = font(size, opt.weight ?? 900);
  ctx.textAlign = opt.align ?? 'center';
  ctx.textBaseline = opt.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  if (opt.maxW) { const m = ctx.measureText(str).width; if (m > opt.maxW) { ctx.font = font(size * opt.maxW / m, opt.weight ?? 900); } }
  const lw = opt.stroke ?? Math.max(3, size * 0.2);
  if (opt.shadow !== false && lw > 0) { ctx.fillStyle = PAL.ink; ctx.fillText(str, x + size * 0.06, y + size * 0.09); }
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = PAL.ink; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fill; ctx.fillText(str, x, y);
}
export function label(ctx, str, x, y, size, fill = PAL.ink, align = 'center', weight = 800) {
  ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = fill; ctx.fillText(str, x, y);
}
// Halftone dot background used everywhere for the poidh-ish zine look.
const patCache = new Map();
export function dots(ctx, x, y, w, h, bg, dot, step = 18, r = 2) {
  const key = bg + dot + step + r;
  let pat = patCache.get(key);
  if (!pat) {
    const c = document.createElement('canvas'); c.width = c.height = step * 2;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = dot;
    for (const [px, py] of [[step / 2, step / 2], [step * 1.5, step * 1.5]]) { g.beginPath(); g.arc(px, py, r, 0, 6.283); g.fill(); }
    pat = ctx.createPattern(c, 'repeat'); patCache.set(key, pat);
  }
  ctx.fillStyle = pat; ctx.fillRect(x, y, w, h);
}
export function stamp(ctx, str, x, y, size, color, rot = -0.18, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.font = font(size); const w = ctx.measureText(str).width + size * 0.9; const h = size * 1.45;
  ctx.globalAlpha *= 0.95;
  ctx.lineWidth = size * 0.14; ctx.strokeStyle = color; rr(ctx, -w / 2, -h / 2, w, h, size * 0.25); ctx.stroke();
  ctx.lineWidth = size * 0.05; rr(ctx, -w / 2 + size * 0.16, -h / 2 + size * 0.16, w - size * 0.32, h - size * 0.32, size * 0.15); ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, 0, size * 0.05);
  ctx.restore();
}
