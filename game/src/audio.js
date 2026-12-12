// audio.js — every sound is synthesized with WebAudio: soft stone
// steps, a seal chime, the brass gate, the warden's bell, torches,
// and a low gamelan-ish plucked loop under the play. No audio files.
let ctx = null;
let muted = false;
let musicTimer = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
}

export function toggleMute() {
  muted = !muted;
  if (muted && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(90 + Math.random() * 30, 0.07, 'triangle', 0.03); },
  seal() { tone(880, 0.25, 'sine', 0.14); tone(1318, 0.35, 'sine', 0.10, null, 0.07); },
  key() { tone(1567, 0.18, 'triangle', 0.12); tone(2093, 0.22, 'triangle', 0.08, null, 0.06); },
  coin() { tone(1975, 0.10, 'square', 0.04); },
  gate() { tone(196, 0.5, 'sawtooth', 0.06, 98); tone(392, 0.4, 'triangle', 0.08, null, 0.1); },
  gateOpen() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'sine', 0.12, null, i * 0.09)); },
  torch() { tone(330, 0.3, 'triangle', 0.10, 495); },
  caught() { tone(1174, 0.6, 'sine', 0.16); tone(587, 0.8, 'sine', 0.12, null, 0.12); },
  buy() { tone(784, 0.15, 'triangle', 0.12); tone(1174, 0.25, 'triangle', 0.10, null, 0.08); },
  denied() { tone(220, 0.2, 'square', 0.05, 185); },
  escaped() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.45, 'triangle', 0.12, null, i * 0.11)); },
  won() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.6, 'sine', 0.13, null, i * 0.14)); },
  lost() { tone(392, 0.8, 'sine', 0.12, 196); tone(262, 1.1, 'sine', 0.10, 131, 0.25); },
  feat() { tone(1046, 0.2, 'sine', 0.10); tone(1568, 0.3, 'sine', 0.08, null, 0.08); },
};

// A slow pentatonic pluck loop — the drowned kraton's gamelan,
// heard through water. Starts on the first user gesture.
export function startMusic() {
  if (!ctx || muted || musicTimer) return;
  const scale = [262, 294, 330, 392, 440, 523, 587];
  let i = 0;
  musicTimer = setInterval(() => {
    if (muted) return;
    const f = scale[(i * 3 + ((i / 4) | 0)) % scale.length];
    tone(f, 1.4, 'sine', 0.045);
    tone(f * 2, 0.7, 'sine', 0.015);
    if (i % 8 === 0) tone(131, 2.2, 'sine', 0.05);
    i += 1;
  }, 620);
}
