// All sound is synthesised with WebAudio. No audio files.
import { store } from './engine.js';

let ac = null;
let master = null;
let noiseBuf = null;
let muted = store.get('pr_muted') === '1';
let beatTimer = 0;
let beat = { bpm: 120, next: 0, step: 0, on: false };

export function unlockAudio() {
  if (!ac) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.55;
      const comp = ac.createDynamicsCompressor();
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { ac = null; return; }
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
export function suspendAudio() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); }
export function resumeAudio() { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); }
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; store.set('pr_muted', m ? '1' : '0');
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ac.currentTime, 0.02);
}

const live = () => ac && !muted && ac.state === 'running';

function tone(freq, dur, { type = 'square', vol = 0.2, at = 0, to = null, attack = 0.005 } = {}) {
  const t = ac.currentTime + at;
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.2, at = 0, type = 'bandpass', freq = 2000, q = 1 } = {}) {
  const t = ac.currentTime + at;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}

export const sfx = {
  blip(p = 1) { if (!live()) return; tone(660 * p, 0.07, { vol: 0.12 }); },
  tap() { if (!live()) return; tone(520 + Math.random() * 120, 0.05, { type: 'triangle', vol: 0.18 }); },
  select() { if (!live()) return; tone(440, 0.06, { vol: 0.12 }); tone(880, 0.08, { vol: 0.12, at: 0.05 }); },
  shutter() {
    if (!live()) return;
    noise(0.04, { vol: 0.5, freq: 3500, q: 0.8 });
    noise(0.07, { vol: 0.35, freq: 1800, q: 1.5, at: 0.06 });
    tone(180, 0.03, { type: 'square', vol: 0.15, at: 0.05 });
  },
  pass() {
    if (!live()) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { vol: 0.16, at: i * 0.06 }));
    tone(1568, 0.25, { type: 'triangle', vol: 0.12, at: 0.24 });
  },
  fail() {
    if (!live()) return;
    tone(220, 0.35, { type: 'sawtooth', vol: 0.18, to: 70 });
    tone(233, 0.35, { type: 'square', vol: 0.1, to: 75 });
  },
  coin() { if (!live()) return; tone(988, 0.06, { vol: 0.14 }); tone(1319, 0.14, { vol: 0.14, at: 0.06 }); },
  hurt() { if (!live()) return; noise(0.18, { vol: 0.4, freq: 600, q: 0.7 }); tone(160, 0.2, { type: 'sawtooth', vol: 0.15, to: 60 }); },
  whoosh() { if (!live()) return; noise(0.25, { vol: 0.25, type: 'bandpass', freq: 900, q: 0.6 }); },
  flip() { if (!live()) return; tone(300, 0.25, { type: 'triangle', vol: 0.2, to: 1200 }); noise(0.08, { vol: 0.2, freq: 4000 }); },
  thud() { if (!live()) return; tone(140, 0.15, { type: 'sine', vol: 0.4, to: 50 }); noise(0.06, { vol: 0.2, freq: 500 }); },
  tick(u = 0) { if (!live()) return; tone(1400 + u * 600, 0.025, { type: 'square', vol: 0.05 + u * 0.05 }); },
  prompt() { if (!live()) return; tone(392, 0.08, { vol: 0.15 }); tone(587, 0.12, { vol: 0.15, at: 0.08 }); },
  boss() { if (!live()) return; [0, 0.18, 0.36].forEach((a) => tone(110, 0.14, { type: 'sawtooth', vol: 0.2, at: a, to: 98 })); tone(82, 0.5, { type: 'square', vol: 0.15, at: 0.54 }); },
  speedup() { if (!live()) return; [392, 494, 587, 784].forEach((f, i) => tone(f, 0.08, { vol: 0.14, at: i * 0.05 })); },
  pop() { if (!live()) return; tone(900, 0.08, { type: 'sine', vol: 0.25, to: 300 }); noise(0.05, { vol: 0.2, freq: 3000 }); },
  vote() { if (!live()) return; tone(300, 0.12, { type: 'square', vol: 0.15, to: 150 }); },
  stamp() { if (!live()) return; tone(90, 0.12, { type: 'sine', vol: 0.45, to: 45 }); noise(0.07, { vol: 0.3, freq: 800 }); },
  gameover() {
    if (!live()) return;
    [392, 370, 349, 330].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.18, at: i * 0.22 }));
    tone(165, 0.7, { type: 'sawtooth', vol: 0.12, at: 0.88, to: 80 });
  },
};

// Tiny step sequencer: kick + hat, tempo follows game speed.
function schedule() {
  if (!ac || !beat.on) return;
  const spb = 60 / beat.bpm / 2; // eighth notes
  while (beat.next < ac.currentTime + 0.12) {
    if (!muted && ac.state === 'running') {
      const at = beat.next - ac.currentTime;
      const s = beat.step % 8;
      if (s === 0 || s === 4) tone(150, 0.12, { type: 'sine', vol: 0.32, at: Math.max(0, at), to: 45 });
      noise(0.03, { vol: s % 2 ? 0.05 : 0.08, type: 'highpass', freq: 7000, at: Math.max(0, at) });
      if (s === 2 || s === 6) noise(0.06, { vol: 0.07, type: 'bandpass', freq: 1800, at: Math.max(0, at) });
    }
    beat.next += spb; beat.step++;
  }
}
export function startBeat(bpm) {
  if (!ac) return;
  beat.bpm = bpm;
  if (!beat.on) { beat.on = true; beat.next = ac.currentTime + 0.05; beat.step = 0; }
  if (!beatTimer) beatTimer = setInterval(schedule, 30);
}
export function stopBeat() { beat.on = false; clearInterval(beatTimer); beatTimer = 0; }
