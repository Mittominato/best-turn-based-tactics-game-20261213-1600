// Synthesized WebAudio — no audio files. A soft plucked-string palette
// fits the lantern-and-parchment theme; everything is a few oscillators.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, t0, dur, type = "triangle", vol = 0.12, slideTo = null) {
  const a = ac(); if (!a || muted) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + t0 + dur);
  g.gain.setValueAtTime(0, a.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, a.currentTime + t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}

function noise(t0, dur, vol = 0.08, freq = 900) {
  const a = ac(); if (!a || muted) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + t0);
}

// Named effects used by the game loop. Pentatonic-ish, gentle.
export const sfx = {
  select()  { tone(660, 0, 0.09, "triangle", 0.07); },
  move()    { noise(0, 0.14, 0.035, 500); tone(392, 0, 0.1, "sine", 0.05, 330); },
  attack()  { noise(0, 0.12, 0.1, 1600); tone(220, 0, 0.16, "sawtooth", 0.05, 110); },
  bow()     { tone(880, 0, 0.14, "triangle", 0.07, 440); noise(0.05, 0.08, 0.05, 2400); },
  fire()    { noise(0, 0.35, 0.11, 700); tone(180, 0, 0.3, "sawtooth", 0.045, 90); },
  heal()    { [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.22, "sine", 0.08)); },
  shield()  { tone(494, 0, 0.25, "sine", 0.09); tone(740, 0.05, 0.25, "sine", 0.06); },
  hurt()    { tone(196, 0, 0.18, "square", 0.05, 147); },
  death()   { tone(330, 0, 0.4, "triangle", 0.09, 82); noise(0.05, 0.3, 0.05, 400); },
  turn()    { tone(587, 0, 0.14, "triangle", 0.08); tone(880, 0.1, 0.2, "triangle", 0.08); },
  enemy()   { tone(233, 0, 0.2, "triangle", 0.08); tone(175, 0.12, 0.26, "triangle", 0.08); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.34, "triangle", 0.1)); },
  defeat()  { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.36, "triangle", 0.09)); },
  click()   { tone(740, 0, 0.05, "sine", 0.05); },
  error()   { tone(160, 0, 0.14, "square", 0.045); },
};
