// =============================================================================
// 音響 — WebAudio 自作チップチューン (原作音源は使わない)
//   NES APU 5ch を模した多声: pulse1=旋律 / pulse2=ハーモニー / 三角=ベース / ノイズ=打楽器
//   出典: nesdev APU, MDN WebAudio Best practices, web.dev audio-scheduling
//   ・地上/地下の2テーマ切替 + 各ジングル
//   ・ミュートは master Gain=0 に加え sfx()/BGM生成を muted ガード(確実無音)
//   ・最初のユーザー操作で resume() して unlock
// =============================================================================

let ctx = null;
let master, busBgm, busSfx;
let unlocked = false;
let muted = false;
const stats = { sfx: 0, notes: 0, bgm: false, theme: null };

function ensureCtx() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);
  busBgm = ctx.createGain();
  busBgm.gain.value = 0.28;
  busBgm.connect(master);
  busSfx = ctx.createGain();
  busSfx.gain.value = 0.55;
  busSfx.connect(master);
}

const NOTE = {
  C2: 65.41, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};

function tone(type, f0, f1, t0, dur, gain, bus) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  o.type = type;
  const g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t0);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(bus || busSfx);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}
function noise(t0, dur, gain, hp) {
  if (!ctx) return;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp || 700;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(busSfx);
  src.start(t0);
}
function sfx(fn) {
  if (!unlocked || !ctx || muted) return; // muted ガード
  stats.sfx++;
  fn(ctx.currentTime);
}

// ---------------- BGM (多声シーケンサ) ----------------
// 地上テーマ(オリジナル I-V-vi-IV): pulse1 旋律 / pulse2 ハーモニー / 三角 ベース / ノイズ 打
const GROUND = {
  step: 0.135,
  mel: [
    'C5', 'E5', 'G5', 'E5', 'C5', 'E5', 'G5', 'B5',
    'D5', 'G5', 'B5', 'G5', 'D5', 'B4', 'G4', 'D5',
    'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'G5',
    'F4', 'A4', 'C5', 'A4', 'F4', 'G4', 'A4', 'B4',
  ],
  harm: [
    'E4', 0, 0, 0, 'G4', 0, 0, 0, 'B3', 0, 0, 0, 'D4', 0, 0, 0,
    'C4', 0, 0, 0, 'E4', 0, 0, 0, 'A3', 0, 0, 0, 'C4', 0, 0, 0,
  ],
  bass: [
    'C3', 0, 'G2', 0, 'C3', 0, 'E3', 0, 'G2', 0, 'D3', 0, 'G2', 0, 'B2', 0,
    'A2', 0, 'E3', 0, 'A2', 0, 'C3', 0, 'F2', 0, 'C3', 0, 'F2', 0, 'G2', 0,
  ],
  perc: true,
};
// 地下テーマ(疎で不気味)
const UNDER = {
  step: 0.16,
  mel: [
    'C5', 0, 'G4', 0, 'E4', 0, 'G4', 0, 'A4', 0, 'F4', 0, 'D4', 0, 'F4', 0,
    'B4', 0, 'G4', 0, 'D4', 0, 'F4', 0, 'E4', 0, 0, 0, 'C4', 0, 0, 0,
  ],
  harm: [
    'E3', 0, 0, 0, 'C3', 0, 0, 0, 'F3', 0, 0, 0, 'D3', 0, 0, 0,
    'G3', 0, 0, 0, 'B2', 0, 0, 0, 'C3', 0, 0, 0, 'C3', 0, 0, 0,
  ],
  bass: [
    'C2', 0, 0, 0, 'C2', 0, 0, 0, 'F2', 0, 0, 0, 'F2', 0, 0, 0,
    'G2', 0, 0, 0, 'G2', 0, 0, 0, 'C2', 0, 0, 0, 'C2', 0, 0, 0,
  ],
  perc: false,
};
let bgmTimer = null, bgmStep = 0, bgmNext = 0, cur = GROUND;
function bgmSched() {
  if (!ctx || muted) return; // muted: 何も鳴らさない
  while (bgmNext < ctx.currentTime + 0.14) {
    const sd = cur.step;
    const m = cur.mel[bgmStep % cur.mel.length];
    if (m) tone('square', NOTE[m], NOTE[m], bgmNext, sd * 0.85, 0.13, busBgm);
    const h = cur.harm[bgmStep % cur.harm.length];
    if (h) tone('square', NOTE[h], NOTE[h], bgmNext, sd * 3.5, 0.06, busBgm);
    const b = cur.bass[bgmStep % cur.bass.length];
    if (b) tone('triangle', NOTE[b], NOTE[b], bgmNext, sd * 0.95, 0.24, busBgm);
    if (cur.perc && bgmStep % 2 === 0) noise(bgmNext, 0.03, bgmStep % 8 === 0 ? 0.12 : 0.05, 4000);
    bgmStep++;
    bgmNext += sd;
    stats.notes++;
  }
}

function doUnlock() {
  ensureCtx();
  if (ctx && ctx.state !== 'running') ctx.resume();
  unlocked = true;
}

export const Audio = {
  init() {
    ensureCtx();
    window.addEventListener('keydown', doUnlock);
    window.addEventListener('pointerdown', doUnlock);
    if (typeof window !== 'undefined') window.__audio = Audio;
  },
  // ---- 効果音 ----
  jump() { sfx((t) => tone('square', 330, 760, t, 0.16, 0.22)); },
  coin() { sfx((t) => { tone('square', 988, 988, t, 0.06, 0.25); tone('square', 1319, 1319, t + 0.06, 0.42, 0.22); }); },
  stomp() { sfx((t) => { tone('sawtooth', 220, 50, t, 0.12, 0.3); noise(t, 0.1, 0.12); }); },
  bump() { sfx((t) => tone('square', 180, 120, t, 0.09, 0.25)); },
  brick() { sfx((t) => { noise(t, 0.18, 0.32, 500); tone('square', 150, 80, t, 0.12, 0.18); }); },
  powerupAppear() { sfx((t) => { tone('square', 392, 392, t, 0.08, 0.18); tone('square', 523, 523, t + 0.08, 0.08, 0.18); tone('square', 659, 659, t + 0.16, 0.14, 0.18); }); },
  powerup() { sfx((t) => { ['C5', 'E5', 'G5', 'C6', 'E5', 'G5', 'C6'].forEach((n, i) => tone('square', NOTE[n], NOTE[n], t + i * 0.05, 0.08, 0.2)); }); },
  fireball() { sfx((t) => tone('square', 720, 180, t, 0.1, 0.18)); },
  kick() { sfx((t) => { noise(t, 0.08, 0.18); tone('square', 300, 120, t, 0.07, 0.18); }); },
  pipe() { sfx((t) => tone('square', 600, 120, t, 0.35, 0.22)); },
  flag() { sfx((t) => tone('square', 1046, 262, t, 0.6, 0.24)); },
  tally() { sfx((t) => tone('square', 1319, 1319, t, 0.04, 0.16)); },
  clear() { sfx((t) => { ['G4', 'C5', 'E5', 'G5', 'C6', 'G5', 'C6'].forEach((n, i) => tone('square', NOTE[n], NOTE[n], t + i * 0.13, 0.18, 0.2, busBgm)); }); },
  oneup() { sfx((t) => { ['E5', 'G5', 'E6', 'C6', 'D6', 'G6'].forEach((n, i) => tone('square', NOTE[n], NOTE[n], t + i * 0.07, 0.1, 0.2)); }); },
  levelStart() { sfx((t) => { ['G4', 'C5', 'E5', 'G5'].forEach((n, i) => tone('square', NOTE[n], NOTE[n], t + i * 0.1, 0.12, 0.2)); }); },
  die() { sfx((t) => { tone('square', 660, 660, t, 0.12, 0.25); tone('square', 392, 392, t + 0.2, 0.1, 0.25); tone('square', 330, 110, t + 0.34, 0.5, 0.25); tone('triangle', 196, 60, t + 0.34, 0.5, 0.2, busBgm); }); },
  gameover() { sfx((t) => { ['C4', 'G3', 'E3', 'C3'].forEach((n, i) => tone('square', NOTE[n], NOTE[n], t + i * 0.18, 0.22, 0.2)); }); },
  // ---- BGM ----
  startBGM(theme) {
    cur = theme === 'underground' ? UNDER : GROUND;
    stats.theme = theme || 'ground';
    if (!ctx || !unlocked) { stats.bgm = false; return; }
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    stats.bgm = true;
    bgmStep = 0;
    bgmNext = ctx.currentTime + 0.1;
    bgmTimer = setInterval(bgmSched, 25);
  },
  stopBGM() {
    stats.bgm = false;
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  },
  // ---- ミキサ ----
  setBgmVolume(v) { if (busBgm) busBgm.gain.value = v; },
  setSfxVolume(v) { if (busSfx) busSfx.gain.value = v; },
  toggleMute() {
    muted = !muted;
    if (master && ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(muted ? 0 : 0.85, ctx.currentTime);
    } else if (master) {
      master.gain.value = muted ? 0 : 0.85;
    }
    return muted;
  },
  isMuted() { return muted; },
  // ---- 検証フック ----
  _unlock() { doUnlock(); },
  _stats() { return { ...stats, state: ctx ? ctx.state : 'none', unlocked, muted }; },
};
