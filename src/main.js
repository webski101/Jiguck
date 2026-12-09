// Proof Rush: state machine + main loop.
import {
  W, H, PAL, fitCanvas, initInput, input, endFrame, fx, view, reseed, Rng, hashStr, todayUTC, store, buzz,
  text, box, label, stamp, clamp, easeOutBack, easeOutElastic, easeInCubic, rr, circle,
} from './engine.js';
import { sfx, unlockAudio, setMuted, isMuted, startBeat, stopBeat, suspendAudio, resumeAudio } from './audio.js';
import * as cam from './camera.js';
import { drawProofCard, BOUNTY_URL } from './proofcard.js';
import { loadBounties, fmtEth } from './bounties.js';
import { drawLogoMark, drawCat, drawUFO, drawSkater, drawCoin } from './art.js';
import snap from './microgames/snap.js';
import kickflip from './microgames/kickflip.js';
import spotfake from './microgames/spotfake.js';
import escrow from './microgames/escrow.js';
import vote from './microgames/vote.js';
import deadline from './microgames/deadline.js';
import showred from './microgames/showred.js';
import lightson from './microgames/lightson.js';
import boss from './microgames/boss.js';

const ALL_GAMES = [snap, kickflip, spotfake, escrow, vote, deadline, showred, lightson];
// Test hooks: ?games=snap,vote limits the pool, ?noboss skips boss rounds.
const params = new URLSearchParams(location.search);
const only = (params.get('games') || '').split(',').filter(Boolean);
const GAMES = only.length ? ALL_GAMES.filter((g) => only.includes(g.id)) : ALL_GAMES;
const NO_BOSS = params.has('noboss');
const BOSS = boss;
const LIVES = 4;
const PROMPT_T = 1.0, SPLASH_T = 0.6;

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const ctx = canvas.getContext('2d', { alpha: false });

const S = {
  screen: 'title', phase: 'idle', mode: 'classic', date: todayUTC(),
  round: 0, lives: LIVES, score: 0, speed: 1, bag: [], last: null, orderRng: null,
  game: null, boss: false, t: 0, dur: 4, phaseT: 0, outcome: null, gain: 0, speedUp: false,
  wins: {}, photos: [], paused: false, lostAt: -1, tickAcc: 0, titleT: 0, cardBlob: null, runId: 0,
};
window.__proofRush = S; // handy for debugging / automated tests
S.view = view;

// ---------------------------------------------------------------- screens
const screens = ['title', 'gate', 'over', 'pause'];
function show(id) { for (const s of screens) $('#' + s).classList.toggle('hidden', s !== id); }
function hideAll() { for (const s of screens) $('#' + s).classList.add('hidden'); }

const bestKey = (mode) => (mode === 'daily' ? `pr_best_daily_${todayUTC()}` : 'pr_best_classic');
const getBest = (mode) => parseInt(store.get(bestKey(mode), '0'), 10) || 0;
function refreshBests() {
  $('#best-classic').textContent = getBest('classic').toLocaleString('en-US');
  $('#best-daily').textContent = getBest('daily').toLocaleString('en-US');
  $('#daily-date').textContent = todayUTC();
}

// ---------------------------------------------------------------- run flow
function startRun(mode) {
  unlockAudio();
  S.runId++;
  S.mode = mode; S.date = todayUTC();
  S.round = 0; S.lives = LIVES; S.score = 0; S.wins = {}; S.photos = []; S.bag = []; S.last = null;
  S.orderRng = new Rng(mode === 'daily' ? hashStr('proofrush:' + S.date) : null);
  S.paused = false; S.lostAt = -1; S.cardBlob = null;
  fx.reset(); cam.stop();
  hideAll(); document.body.classList.add('playing');
  S.screen = 'game';
  nextRound();
}

function pool() { return GAMES.filter((g) => !g.camera || cam.usable()); }
function drawFromBag() {
  const avail = pool();
  for (let guard = 0; guard < 40; guard++) {
    if (!S.bag.length) {
      S.bag = S.orderRng.shuffle(avail.map((g) => g.id));
      if (S.bag.length > 1 && S.bag[S.bag.length - 1] === S.last) { const b = S.bag; [b[0], b[b.length - 1]] = [b[b.length - 1], b[0]]; }
    }
    const id = S.bag.pop();
    const g = avail.find((x) => x.id === id);
    if (g) { S.last = id; return g; }
  }
  return avail[0];
}

function nextRound() {
  S.round++;
  const sp = 1 + 0.1 * Math.floor((S.round - 1) / 8);
  S.speedUp = S.round > 1 && sp > S.speed + 1e-6;
  S.speed = Math.round(sp * 10) / 10;
  S.boss = !NO_BOSS && S.round % 8 === 0;
  const g = S.boss ? BOSS : drawFromBag();
  reseed(S.mode === 'daily' ? hashStr(`${S.date}:${S.round}`) : null);
  if (g.camera) {
    if (cam.getState() === 'unknown') { S.pendingGame = g; S.game = null; S.phase = 'gate'; show('gate'); return; }
    cam.start(); // permission already granted; a failure surfaces as result 'skip' (no penalty)
  }
  beginPrompt(g);
}

function beginPrompt(g) {
  S.game = g;
  const base = g.base ?? 4;
  S.dur = S.boss ? 8 : Math.max(2.4, base / S.speed);
  g.init(ctx, S.speed, { camera: cam, boss: S.boss, duration: S.dur });
  S.phase = 'prompt'; S.phaseT = 0; S.t = 0; S.tickAcc = 0;
  if (S.boss) sfx.boss(); else if (S.speedUp) sfx.speedup(); else sfx.prompt();
}

// Camera gate buttons
async function gateEnable() {
  unlockAudio();
  $('#gate-enable').disabled = true;
  $('#gate-msg').textContent = 'Waiting for camera permission…';
  const ok = await cam.start();
  $('#gate-enable').disabled = false; $('#gate-msg').textContent = '';
  hideAll();
  if (S.screen !== 'game') { cam.stop(); return; }
  if (ok) beginPrompt(S.pendingGame);
  else { swapNonCamera('No camera, no problem. Swapping in another round.'); }
}
function gateSkip() { cam.skip(); hideAll(); swapNonCamera(); }
function swapNonCamera(msg) {
  if (msg) fx.pop(msg, W / 2, 330, PAL.white, 14);
  const g = drawFromBag();
  beginPrompt(g);
}

function finishRound(r) {
  const g = S.game;
  if (g.camera) cam.stop();
  if (r === 'skip') {
    // camera failed mid-round: never punish, replay the round with a non-camera game
    stopBeat(); fx.pop('camera unavailable, swapping round', W / 2, 330, PAL.white, 14);
    S.round--; S.speed = Math.round((1 + 0.1 * Math.floor((S.round - 1) / 8)) * 10) / 10; nextRound(); return;
  }
  S.outcome = r; S.phase = 'splash'; S.phaseT = 0;
  if (r === 'win') {
    S.gain = Math.round((S.boss ? 500 : 100) * S.speed);
    S.score += S.gain;
    S.wins[g.id] = (S.wins[g.id] || 0) + 1;
    if (g.photo) S.photos.push({ img: g.photo, label: g.photoLabel || g.name, cam: !!g.camera });
    sfx.pass(); fx.hitstop(90); buzz(30);
    fx.burst(W / 2, H / 2, 40, undefined, 380, { life: 1 });
  } else {
    S.lives--; S.lostAt = S.lives; S.gain = 0;
    sfx.fail(); fx.hitstop(150); fx.shake(14, 0.45); buzz([80, 40, 120]);
  }
}

// ---------------------------------------------------------------- game over + proof card
function bestGameName() {
  let best = null, n = 0;
  for (const g of [...GAMES, BOSS]) { const w = S.wins[g.id] || 0; if (w > n || (w === n && w > 0 && g === BOSS)) { best = g; n = w; } }
  return best ? `${best.name}${n > 1 ? ' ×' + n : ''}` : '';
}
function pickPhotos() {
  const camFirst = [...S.photos.filter((p) => p.cam), ...S.photos.filter((p) => !p.cam)];
  return camFirst.slice(0, 4);
}

async function gameOver() {
  S.screen = 'over'; S.phase = 'idle';
  stopBeat(); cam.stop(); sfx.gameover(); buzz([100, 60, 200]);
  document.body.classList.remove('playing');
  const prev = getBest(S.mode);
  const isBest = S.score > prev;
  if (isBest) store.set(bestKey(S.mode), S.score);
  refreshBests();
  $('#over-score').textContent = S.score.toLocaleString('en-US');
  $('#over-rounds').textContent = String(S.round);
  $('#over-best').textContent = isBest && S.score > 0 ? 'NEW BEST!' : `best ${Math.max(prev, S.score).toLocaleString('en-US')}`;
  $('#over-mode').textContent = S.mode === 'daily' ? `Daily Run · ${S.date}` : 'Classic';
  const img = $('#card-img');
  img.removeAttribute('src'); img.classList.remove('in');
  $('#card-wrap').classList.add('loading');
  show('over');
  const run = S.runId;
  try {
    const card = await drawProofCard({
      score: S.score, rounds: S.round, mode: S.mode, date: S.date, best: bestGameName(),
      photos: pickPhotos(), bestScore: Math.max(prev, S.score), claimId: 1000 + (hashStr(S.date + S.score + S.round) % 9000),
    });
    if (run !== S.runId) return;
    const blob = await new Promise((res) => card.toBlob(res, 'image/png'));
    if (run !== S.runId) return;
    S.cardBlob = blob;
    if (S.cardUrl) URL.revokeObjectURL(S.cardUrl);
    S.cardUrl = blob ? URL.createObjectURL(blob) : card.toDataURL('image/png');
    img.src = S.cardUrl;
    img.onload = () => { img.classList.add('in'); $('#card-wrap').classList.remove('loading'); };
  } catch (e) { console.warn('proof card failed', e); $('#card-wrap').classList.remove('loading'); }
}

function shareText() { return `I scored ${S.score.toLocaleString('en-US')} in Proof Rush (${S.round} rounds). Pics or it didn't happen. ${BOUNTY_URL}`; }
async function shareCard() {
  if (!S.cardBlob) return;
  const file = new File([S.cardBlob], `proof-rush-${S.score}.png`, { type: 'image/png' });
  const withFile = { files: [file], title: 'Proof Rush', text: shareText() };
  try {
    if (navigator.canShare && navigator.canShare(withFile)) { await navigator.share(withFile); return; }
    if (navigator.share) { await navigator.share({ title: 'Proof Rush', text: shareText(), url: location.href }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  downloadCard();
}
function downloadCard() {
  if (!S.cardUrl) return;
  const a = document.createElement('a');
  a.href = S.cardUrl; a.download = `proof-rush-${S.score}.png`;
  document.body.appendChild(a); a.click(); a.remove();
}

function toTitle() {
  S.runId++; S.screen = 'title'; S.phase = 'idle'; stopBeat(); cam.stop();
  document.body.classList.remove('playing');
  refreshBests(); show('title');
}

// ---------------------------------------------------------------- pause
function pause() {
  if (S.screen !== 'game' || S.paused || S.phase === 'gate') return;
  S.paused = true; stopBeat(); suspendAudio(); show('pause');
}
function resume() {
  if (!S.paused) return;
  S.paused = false; hideAll(); resumeAudio(); unlockAudio();
  if (S.phase === 'play') startBeat(tempo());
  if (S.game && S.game.camera && (S.phase === 'prompt' || S.phase === 'play')) { S.game.wait = 0; cam.start(); }
  last = performance.now();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); suspendAudio(); cam.stop(); } else if (S.screen !== 'game') resumeAudio(); });
window.addEventListener('pagehide', () => cam.stop());

const tempo = () => (S.boss ? 150 : 112) + (S.speed - 1) * 120;

// ---------------------------------------------------------------- update
function update(dt) {
  if (S.screen === 'title' || S.screen === 'over') { S.titleT += dt; return; }
  if (S.screen !== 'game' || S.paused) return;
  const g = S.game;
  if (S.phase === 'prompt') {
    S.phaseT += dt;
    if (S.phaseT >= PROMPT_T) { S.phase = 'play'; S.t = 0; startBeat(tempo()); }
  } else if (S.phase === 'play') {
    const waiting = g.waiting && g.waiting();
    if (!g.locked && !waiting) S.t += dt;
    g.update(dt, input);
    let r = g.result();
    if (!r && S.t >= S.dur && !g.locked) r = g.onTimeout ? g.onTimeout() : 'lose';
    // fuse ticks speed up as time runs out
    const left = S.dur - S.t;
    S.tickAcc += dt;
    const iv = left < 1 ? 0.125 : left < 2 ? 0.25 : 0.5;
    if (!g.locked && S.tickAcc >= iv) { S.tickAcc = 0; sfx.tick(left < 1 ? 1 : 0); }
    if (r) finishRound(r);
  } else if (S.phase === 'splash') {
    S.phaseT += dt;
    if (S.phaseT >= SPLASH_T) {
      stopBeat();
      if (S.lives <= 0) gameOver(); else nextRound();
    }
  }
}

// ---------------------------------------------------------------- draw
const PROMPT_COLORS = [PAL.blue, PAL.purple, PAL.red, PAL.green, PAL.orange, PAL.pink];

function drawTicket(x, y, state, t) {
  // state: 1 alive, 0 lost, 2 being torn
  ctx.save(); ctx.translate(x, y);
  if (state === 2) { const k = clamp(t / 0.5, 0, 1); ctx.rotate(k * 0.6); ctx.translate(0, k * 20); ctx.globalAlpha = 1 - k * 0.6; }
  const w = 42, h = 28;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2, -5); ctx.arc(w / 2, 0, 5, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.lineTo(-w / 2, 5); ctx.arc(-w / 2, 0, 5, Math.PI / 2, -Math.PI / 2, true); ctx.closePath();
  ctx.fillStyle = state === 0 ? '#bdb3a3' : PAL.yellow; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; ctx.stroke();
  ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(w / 2 - 9, -h / 2 + 3); ctx.lineTo(w / 2 - 9, h / 2 - 3); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, 'CLAIM', -2, 1, 7, state === 0 ? '#7d7466' : PAL.ink, 'center', 900);
  if (state === 0) { ctx.beginPath(); ctx.moveTo(-w / 2 + 4, -h / 2 + 4); ctx.lineTo(w / 2 - 4, h / 2 - 4); ctx.lineWidth = 4; ctx.strokeStyle = PAL.red; ctx.stroke(); }
  ctx.restore();
}

function drawHUD() {
  ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, W, 66);
  for (let i = 0; i < LIVES; i++) {
    let st = i < S.lives ? 1 : 0;
    if (i === S.lostAt && S.phase === 'splash' && S.outcome === 'lose') st = 2;
    drawTicket(30 + i * 46, 33, st, S.phaseT);
  }
  label(ctx, S.boss ? 'BOSS' : `ROUND ${S.round}`, 236, 24, 13, S.boss ? PAL.red : PAL.yellow, 'center', 900);
  label(ctx, `×${S.speed.toFixed(1)}`, 236, 44, 12, '#bdb3a3', 'center', 800);
  label(ctx, S.score.toLocaleString('en-US'), W - 12, 33, 20, PAL.white, 'right', 900);
}

function drawFuse() {
  const y = 622, x0 = 18, x1 = W - 18;
  const left = clamp(1 - S.t / S.dur, 0, 1);
  const p = S.phase === 'prompt' ? 1 : left;
  ctx.fillStyle = PAL.ink; ctx.fillRect(0, 604, W, 36);
  ctx.lineCap = 'round';
  ctx.lineWidth = 8; ctx.strokeStyle = '#3a3346'; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  const xe = x0 + (x1 - x0) * p;
  ctx.lineWidth = 8; ctx.strokeStyle = left < 0.25 ? PAL.red : PAL.orange; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(xe, y); ctx.stroke();
  ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeStyle = PAL.yellow; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(xe, y); ctx.stroke(); ctx.setLineDash([]);
  if (S.phase === 'play' && !S.game.locked) {
    const fl = 7 + Math.random() * 5;
    circle(ctx, xe, y, fl, PAL.yellow, 0); circle(ctx, xe, y, fl * 0.5, PAL.white, 0);
    if (Math.random() < 0.5) fx.burst(xe, y, 1, [PAL.yellow, PAL.orange], 90, { g: 200, life: 0.35, size: 4 });
  }
}

function drawPrompt() {
  const t = S.phaseT;
  const inK = easeOutElastic(clamp(t / 0.45, 0, 1));
  const outK = t > PROMPT_T - 0.15 ? easeInCubic((t - (PROMPT_T - 0.15)) / 0.15) : 0;
  ctx.fillStyle = `rgba(23,19,31,${0.55 * (1 - outK)})`; ctx.fillRect(0, 66, W, 538);
  const col = S.boss ? PAL.red : PROMPT_COLORS[S.round % PROMPT_COLORS.length];
  ctx.save(); ctx.translate(W / 2, 330 - outK * 500); ctx.rotate(-0.05 + (1 - inK) * 0.3); ctx.scale(0.4 + inK * 0.6, 0.4 + inK * 0.6);
  box(ctx, -160, -110, 320, 220, 22, col, 6, 10);
  // stripes
  ctx.save(); rr(ctx, -160, -110, 320, 220, 22); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.12)';
  for (let i = -8; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * 40 + t * 60, -110); ctx.lineTo(i * 40 + 20 + t * 60, -110); ctx.lineTo(i * 40 - 60 + t * 60, 110); ctx.lineTo(i * 40 - 80 + t * 60, 110); ctx.fill(); }
  ctx.restore();
  const words = S.game.prompt.split(' ');
  const lines = []; let cur = '';
  ctx.font = '900 46px system-ui, sans-serif';
  for (const w of words) { const tryS = cur ? cur + ' ' + w : w; if (ctx.measureText(tryS).width > 280 && cur) { lines.push(cur); cur = w; } else cur = tryS; }
  lines.push(cur);
  const top = S.boss ? -38 : -22;
  if (S.boss) text(ctx, 'BOSS ROUND', 0, -78, 22, PAL.yellow);
  else if (S.speedUp) text(ctx, 'SPEED UP!', 0, -82, 20, PAL.yellow);
  lines.forEach((l, i) => text(ctx, l, 0, top + (i - (lines.length - 1) / 2) * 50 + (lines.length === 1 ? 10 : 0), 44, PAL.white, { maxW: 290 }));
  if (S.game.hint) label(ctx, S.game.hint, 0, 86, 15, PAL.white, 'center', 800);
  ctx.restore();
}

function drawSplash() {
  const t = S.phaseT / SPLASH_T;
  const win = S.outcome === 'win';
  ctx.fillStyle = win ? 'rgba(31,196,106,.35)' : 'rgba(255,61,46,.35)'; ctx.fillRect(0, 66, W, 538);
  const k = easeOutBack(clamp(t / 0.3, 0, 1));
  stamp(ctx, win ? 'ACCEPTED' : 'REJECTED', W / 2, 300, 46, win ? PAL.green : PAL.red, win ? -0.14 : 0.12, 2.2 - k * 1.2);
  if (win) text(ctx, `+${S.gain}`, W / 2, 390 - t * 20, 36, PAL.yellow);
  else text(ctx, S.lives > 0 ? `${S.lives} claim${S.lives === 1 ? '' : 's'} left` : 'out of claims', W / 2, 390, 24, PAL.white);
}

function drawAttract(t) {
  // playful doodles floating behind the title menu
  ctx.fillStyle = PAL.red; ctx.fillRect(0, 0, W, H);
  const items = [
    (x, y) => drawCat(ctx, x, y, 0.8, t), (x, y) => drawUFO(ctx, x, y, 0.8, t),
    (x, y) => drawSkater(ctx, x, y, 0.8, { t }), (x, y) => drawCoin(ctx, x, y, 16, t),
  ];
  for (let i = 0; i < 8; i++) {
    const x = ((i * 97 + t * (20 + i * 6)) % (W + 120)) - 60;
    const y = 80 + ((i * 131) % 520) + Math.sin(t * 1.5 + i) * 12;
    ctx.globalAlpha = 0.28; items[i % 4](x, y); ctx.globalAlpha = 1;
  }
}

function drawFrame() {
  const { dpr, scale: s } = view;
  const playing = S.screen === 'game';
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  if (fx.sx || fx.sy) { ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, W, H); }
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * fx.sx * s, dpr * fx.sy * s);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  if (!playing) { drawAttract(S.titleT); ctx.restore(); return; }
  ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H);
  if (S.game) S.game.draw(ctx);
  fx.draw(ctx);
  drawHUD();
  drawFuse();
  if (S.phase === 'prompt') drawPrompt();
  if (S.phase === 'splash') drawSplash();
  fx.drawFlash(ctx);
  ctx.restore();
}

// ---------------------------------------------------------------- loop
let last = performance.now();
let needFit = true;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (needFit) { fitCanvas(canvas); needFit = false; }
  if (!S.paused) {
    if (fx.stop > 0) fx.stop -= dt; else update(dt);
    fx.update(dt);
  }
  // Skip canvas work while an opaque menu covers it
  if (!(S.screen === 'over' && document.body.classList.contains('cover'))) drawFrame();
  endFrame();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
function bindTap(el, fn) {
  el.addEventListener('click', (e) => { e.preventDefault(); fn(e); });
}
function boot() {
  initInput(canvas);
  input.onFirstGesture = unlockAudio;
  window.addEventListener('resize', () => { needFit = true; });
  window.addEventListener('orientationchange', () => { needFit = true; });
  // block pinch-zoom / double-tap zoom gestures during play
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  bindTap($('#play'), () => { sfx.select(); startRun('classic'); });
  bindTap($('#daily'), () => { sfx.select(); startRun('daily'); });
  bindTap($('#again'), () => startRun(S.mode));
  bindTap($('#menu'), () => toTitle());
  bindTap($('#share'), shareCard);
  bindTap($('#download'), downloadCard);
  bindTap($('#gate-enable'), gateEnable);
  bindTap($('#gate-skip'), gateSkip);
  bindTap($('#resume'), resume);
  $('#pause').addEventListener('pointerdown', (e) => { if (e.target === $('#pause')) resume(); });
  const mute = $('#mute');
  const syncMute = () => { mute.setAttribute('aria-pressed', String(isMuted())); mute.querySelector('.on').toggleAttribute('hidden', isMuted()); mute.querySelector('.off').toggleAttribute('hidden', !isMuted()); mute.setAttribute('aria-label', isMuted() ? 'Unmute sound' : 'Mute sound'); };
  bindTap(mute, () => { unlockAudio(); setMuted(!isMuted()); syncMute(); if (!isMuted()) sfx.blip(); });
  syncMute();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') { setMuted(!isMuted()); syncMute(); }
    if (e.key === 'Escape' || e.key === 'p') { if (S.paused) resume(); else pause(); }
    if (S.screen === 'over' && (e.key === 'r' || e.key === 'R')) startRun(S.mode);
  });
  refreshBests();
  cam.detect();
  loadBounties().then(renderTicker);
  show('title');
  requestAnimationFrame((t) => { last = t; frame(t); });
}

function renderTicker({ live, list }) {
  const track = $('#ticker-track');
  const tag = $('#ticker-tag');
  tag.textContent = live ? 'LIVE' : 'SAMPLE';
  tag.classList.toggle('live', live);
  tag.title = live ? 'Open bounties on poidh right now' : 'poidh is unreachable right now, showing sample bounties';
  track.textContent = '';
  const make = () => {
    const frag = document.createDocumentFragment();
    for (const b of list) {
      const a = document.createElement('a');
      a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
      const t = document.createElement('span'); t.textContent = b.title;
      const e = document.createElement('b'); e.textContent = `${fmtEth(b.amountEth)} ETH`;
      a.append(t, e); frag.append(a);
    }
    return frag;
  };
  track.append(make(), make()); // duplicated for a seamless loop
  track.style.setProperty('--dur', `${Math.max(20, list.length * 5)}s`);
}

boot();
