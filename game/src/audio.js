// EMBERWARD — synthesized WebAudio SFX. No audio files, no network.

let ctx = null;
let muted = false;
let unlocked = false;
// Browsers require a user gesture before audio may start; stay silent until then.
if (typeof window !== 'undefined') {
  const unlock = () => { unlocked = true; };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + (delay || 0);
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 1200;
  const g = c.createGain(); g.gain.setValueAtTime(vol || 0.15, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.05, 700); tone(220, 0.1, 'sine', 0.04, 180); },
  swing() { noise(0.14, 0.1, 2600); },
  hit() { noise(0.16, 0.2, 900); tone(140, 0.16, 'square', 0.07, 70); },
  crit() { noise(0.22, 0.26, 1800); tone(880, 0.2, 'sawtooth', 0.08, 220); tone(1320, 0.14, 'triangle', 0.08, null, 0.03); },
  miss() { noise(0.16, 0.07, 3400); },
  bow() { tone(520, 0.12, 'triangle', 0.07, 980); noise(0.08, 0.05, 3000); },
  magic() { tone(340, 0.3, 'sawtooth', 0.06, 920); tone(680, 0.3, 'sine', 0.07, 1360, 0.04); },
  boom() { noise(0.5, 0.34, 420); tone(90, 0.5, 'sine', 0.24, 38); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.08, null, i * 0.09)); },
  poison() { tone(300, 0.25, 'sawtooth', 0.05, 140); },
  death() { tone(220, 0.45, 'triangle', 0.12, 55); noise(0.3, 0.1, 500); },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.09, null, i * 0.1)); },
  boon() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'sine', 0.09, null, i * 0.1)); },
  banner() { tone(196, 0.3, 'triangle', 0.12); tone(294, 0.34, 'triangle', 0.1, null, 0.12); },
  victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, null, i * 0.16)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42, 'triangle', 0.1, null, i * 0.24)); },
  click() { tone(520, 0.05, 'triangle', 0.05); },
  error() { tone(160, 0.14, 'square', 0.06, 120); },
};
