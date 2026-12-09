// Camera: only requested after an explicit tap, sampled on-device, never uploaded.
// state: 'unknown' (not asked yet) | 'granted' | 'denied' | 'skipped' | 'none' (no camera / insecure context)
let state = 'unknown';
let stream = null;
let video = null;
let starting = null;
let crop = { sx: 0, sy: 0, sw: 1, sh: 1, dx: 0, dy: 0, dw: 1, dh: 1 };

const sampler = document.createElement('canvas');
sampler.width = sampler.height = 64;
const sctx = sampler.getContext('2d', { willReadFrequently: true });

export const getState = () => state;
export const usable = () => state === 'unknown' || state === 'granted';
export function skip() { state = 'skipped'; stop(); }

// Called once on load. Never asks for permission: only checks whether a camera could exist.
export async function detect() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { state = 'none'; return; }
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    if (Array.isArray(devs) && !devs.some((d) => d.kind === 'videoinput')) state = 'none';
  } catch { /* unknown: let the player try */ }
}

export function start() {
  if (stream && stream.active) return Promise.resolve(true);
  if (starting) return starting;
  starting = (async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
      stream = s;
      if (!video) {
        video = document.createElement('video');
        video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.muted = true; video.autoplay = true;
      }
      video.srcObject = s;
      await video.play().catch(() => {});
      state = 'granted';
      return true;
    } catch (e) {
      state = e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'none' : 'denied';
      return false;
    } finally { starting = null; }
  })();
  return starting;
}

export function stop() {
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
  if (video) { try { video.pause(); } catch { /* ignore */ } video.srcObject = null; }
}

export const ready = () => !!(video && stream && stream.active && video.readyState >= 2 && video.videoWidth > 0);
export const failed = () => !starting && !(stream && stream.active) && state !== 'granted';

// Draw the live video into a rect with "cover" cropping. Remembers the mapping for sampling.
export function draw(ctx, x, y, w, h) {
  if (!ready()) return false;
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.max(w / vw, h / vh);
  const sw = w / s, sh = h / s;
  crop = { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh, dx: x, dy: y, dw: w, dh: h };
  ctx.drawImage(video, crop.sx, crop.sy, sw, sh, x, y, w, h);
  return true;
}

export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: mx ? d / mx : 0, v: mx };
}

// Average colour of a box (in display coords) → {r,g,b,h,s,v}. Uses a 64x64 offscreen canvas.
export function sample(bx, by, bw, bh) {
  if (!ready()) return null;
  const k = crop.sw / crop.dw;
  const sx = crop.sx + (bx - crop.dx) * k, sy = crop.sy + (by - crop.dy) * k;
  sctx.drawImage(video, sx, sy, bw * k, bh * k, 0, 0, 64, 64);
  const d = sctx.getImageData(0, 0, 64, 64).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4;
  r /= n; g /= n; b /= n;
  return { r, g, b, ...rgbToHsv(r, g, b) };
}

// 256x256 JPEG of the centre square of the current frame, for the proof card. Stays in memory.
export function capture() {
  if (!ready()) return null;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh);
  c.getContext('2d').drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, 256, 256);
  const img = new Image();
  img.src = c.toDataURL('image/jpeg', 0.85);
  return img;
}
