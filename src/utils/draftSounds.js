// Draft night sounds: the pick chime (an mp3) and one gag sound per meme tier,
// synthesized with Web Audio so there are no clips to license or host.

const CHIME_URL = '/draft-pick.mp3';

let chime = null;
let chimeRequested = false;
function getChime() {
  if (!chime && typeof Audio !== 'undefined') {
    chime = new Audio(CHIME_URL);
    chime.preload = 'auto';
  }
  return chime;
}

let ctx = null;
function getCtx() {
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) ctx = new Ctor();
  }
  return ctx;
}

// Phones only allow sound that a tap has unlocked, and picks arrive on their
// own. The first tap anywhere unlocks both players for the rest of the visit.
function unlock() {
  const c = getCtx();
  if (c?.state === 'suspended') c.resume().catch(() => {});
  const a = getChime();
  if (!a || chimeRequested) return;
  a.muted = true;
  a.play().then(() => {
    if (!chimeRequested) { a.pause(); a.currentTime = 0; }
    a.muted = false;
  }).catch(() => { a.muted = false; });
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { once: true, capture: true });
}

export function playPickChime() {
  const a = getChime();
  if (!a) return;
  chimeRequested = true;
  a.muted = false;
  a.currentTime = 0;
  a.play().catch(() => {});
}

function envelope(c, out, t, dur, gain, attack = 0.015, release = 0.08) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, Math.max(t + attack, t + dur - release));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  g.connect(out);
  return g;
}

function osc(c, dest, t, dur, type, from, to = from) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
  return o;
}

function lfo(c, param, t, dur, rate, depth) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g);
  g.connect(param);
  o.start(t);
  o.stop(t + dur);
}

function noise(c, dest, t, dur) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  s.connect(dest);
  s.start(t);
}

function filter(c, dest, type, freq, q = 1) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(dest);
  return f;
}

// Wah, wah, wah, waaaah.
function sadTrombone(c, out, t0) {
  const notes = [[233, 0.38], [220, 0.38], [208, 0.38], [196, 1.4]];
  let t = t0;
  notes.forEach(([freq, dur], i) => {
    const wah = filter(c, envelope(c, out, t, dur, 0.5, 0.04, 0.12), 'lowpass', 500, 3);
    wah.frequency.setValueAtTime(450, t);
    wah.frequency.linearRampToValueAtTime(1700, t + dur * 0.35);
    wah.frequency.linearRampToValueAtTime(550, t + dur);
    const last = i === notes.length - 1;
    const o = osc(c, wah, t, dur, 'sawtooth', freq, last ? freq * 0.9 : freq);
    if (last) lfo(c, o.frequency, t, dur, 6, 7);
    t += dur + 0.04;
  });
}

// Game-show wrong answer: "EHH-EHHHH".
function buzzer(c, out, t0) {
  [[0, 0.3], [0.42, 0.95]].forEach(([at, dur]) => {
    const f = filter(c, envelope(c, out, t0 + at, dur, 0.32, 0.01, 0.04), 'lowpass', 2200);
    osc(c, f, t0 + at, dur, 'sawtooth', 147);
    osc(c, f, t0 + at, dur, 'square', 156);
  });
}

// Cartoon snore: a rattling inhale, then a whistling exhale, twice.
function snore(c, out, t0) {
  [0, 1.75].forEach(at => {
    const t = t0 + at;
    const inhale = envelope(c, out, t, 0.85, 0.55, 0.3, 0.12);
    lfo(c, inhale.gain, t + 0.05, 0.78, 26, 0.4);
    noise(c, filter(c, inhale, 'bandpass', 420, 2.5), t, 0.85);
    osc(c, inhale, t, 0.85, 'sawtooth', 85, 120);
    const whistle = osc(c, envelope(c, out, t + 0.95, 0.65, 0.16, 0.12, 0.25), t + 0.95, 0.65, 'sine', 1250, 620);
    lfo(c, whistle.frequency, t + 0.95, 0.65, 9, 25);
  });
}

// Slide whistle on the way down, then the crash.
function dropAndCrash(c, out, t0) {
  const fall = osc(c, envelope(c, out, t0, 1.1, 0.28, 0.03, 0.05), t0, 1.1, 'sine', 1700, 260);
  lfo(c, fall.frequency, t0, 1.1, 11, 30);
  const hit = t0 + 1.15;
  osc(c, envelope(c, out, hit, 0.35, 0.7, 0.005, 0.3), hit, 0.35, 'sine', 150, 45);
  noise(c, filter(c, envelope(c, out, hit, 0.6, 0.45, 0.005, 0.55), 'highpass', 900), hit, 0.6);
  [0.18, 0.31, 0.4, 0.46].forEach((d, i) => {
    osc(c, envelope(c, out, hit + d, 0.12, 0.2 - i * 0.035, 0.003, 0.11), hit + d, 0.12, 'triangle', 720 - i * 60);
  });
}

// Bumpers ricocheting, then the jackpot bell.
function pinball(c, out, t0) {
  const ding = (at, freq, dur, gain) => {
    const g = envelope(c, out, t0 + at, dur, gain, 0.003, dur * 0.9);
    osc(c, g, t0 + at, dur, 'triangle', freq);
    osc(c, g, t0 + at, dur, 'sine', freq * 2.01);
  };
  [0, 0.13, 0.22, 0.4, 0.49, 0.56, 0.72, 0.79, 0.86].forEach((at, i) => ding(at, [880, 1175, 988, 1319][i % 4], 0.16, 0.24));
  for (let i = 0; i < 14; i++) ding(1.05 + i * 0.075, i % 2 ? 1568 : 2093, 0.14, 0.2);
}

export const MEME_SOUNDS = { potato: sadTrombone, zero: buzzer, bench: snore, dropped: dropAndCrash, pinball };

export function playMemeSound(tier) {
  const play = MEME_SOUNDS[tier];
  const c = getCtx();
  if (!play || !c) return;
  const start = () => {
    const volume = c.createGain();
    volume.gain.value = 0.45; // close to the pick chime
    volume.connect(c.destination);
    play(c, volume, c.currentTime + 0.03);
  };
  if (c.state === 'running') { start(); return; }
  // Still locked: only play if it unlocks while this pick is still on screen.
  const asked = Date.now();
  c.resume().then(() => { if (Date.now() - asked < 1500) start(); }).catch(() => {});
}
