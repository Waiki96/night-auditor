// Every sound, synthesised as it plays: nothing recorded, nothing loaded. A soft
// hum under the office, footsteps, the coin's ring, paper tearing, the alert
// sting when a guard gives chase and the quiet chord when a floor is cleared.
let ctx = null;
let humGain = null;
let muted = false;

function ac() {
  if (ctx === null) {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    // A low hum, the building's air: one gain the whole game shares.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 52;
    const second = ctx.createOscillator();
    second.type = 'sine';
    second.frequency.value = 52 * 1.5;
    humGain = ctx.createGain();
    humGain.gain.value = 0.018;
    osc.connect(humGain);
    second.connect(humGain);
    humGain.connect(ctx.destination);
    osc.start();
    second.start();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (humGain) humGain.gain.value = value ? 0 : 0.018;
}

export function isMuted() {
  return muted;
}

/** Call once from the first key press or click: browsers need the gesture. */
export function unlock() {
  if (!muted) ac();
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const a = ac();
  const osc = a.createOscillator();
  const env = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + dur);
  env.gain.setValueAtTime(gain, a.currentTime);
  env.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  osc.connect(env);
  env.connect(a.destination);
  osc.start();
  osc.stop(a.currentTime + dur + 0.02);
}

function noiseBurst(dur, gain, freq) {
  if (muted) return;
  const a = ac();
  const frames = Math.floor(a.sampleRate * dur);
  const buffer = a.createBuffer(1, frames, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = a.createBufferSource();
  src.buffer = buffer;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const env = a.createGain();
  env.gain.value = gain;
  src.connect(filter);
  filter.connect(env);
  env.connect(a.destination);
  src.start();
}

export const sfx = {
  step(crouch) {
    noiseBurst(0.05, crouch ? 0.02 : 0.05, 900);
  },
  coin() {
    tone(1180, 0.09, 'triangle', 0.07);
    setTimeout(() => tone(1560, 0.14, 'triangle', 0.05), 60);
  },
  land() {
    tone(880, 0.1, 'triangle', 0.06);
    setTimeout(() => tone(660, 0.12, 'triangle', 0.04), 70);
  },
  paper() {
    noiseBurst(0.18, 0.09, 2600);
    setTimeout(() => noiseBurst(0.12, 0.05, 3400), 90);
  },
  alert() {
    tone(220, 0.42, 'sawtooth', 0.1, 640);
    setTimeout(() => tone(520, 0.3, 'square', 0.05, 760), 120);
  },
  camera() {
    tone(980, 0.16, 'square', 0.06, 490);
  },
  open() {
    tone(300, 0.3, 'sine', 0.08, 600);
  },
  caught() {
    tone(180, 0.7, 'sawtooth', 0.12, 60);
  },
  clear() {
    tone(392, 0.4, 'sine', 0.08);
    setTimeout(() => tone(494, 0.4, 'sine', 0.08), 140);
    setTimeout(() => tone(587, 0.6, 'sine', 0.08), 280);
  },
  win() {
    [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'sine', 0.08), i * 170));
  },
};
