const MIN_GAIN = 0.0001;
const MIN_CUTOFF_HZ = 220;
const MAX_CUTOFF_HZ = 1400;
const DRONE_VOICES = [
  { freq: 73.42, type: 'sine', detune: -3, gain: 0.42 },
  { freq: 110.0, type: 'triangle', detune: 2.5, gain: 0.24 },
  { freq: 164.81, type: 'sine', detune: 5, gain: 0.22 },
];
const MORPH_CHORDS = [
  [293.66, 369.99, 440.0, 554.37, 659.25],
  [329.63, 440.0, 554.37, 659.25, 880.0],
  [369.99, 440.0, 493.88, 659.25, 739.99],
  [293.66, 329.63, 440.0, 587.33, 739.99],
];

export class SoundEngine {
  constructor(options = {}) {
    this._masterVolume = Math.min(1, Math.max(0.01, options.masterVolume ?? 0.22));
    this._tickCooldownMs = options.tickCooldownMs ?? 36;
    this._ctx = null; this._masterGain = null; this._droneFilter = null; this._sfxGain = null;
    this._droneNodes = []; this._lfoNode = null; this._lfoGain = null;
    this._enabled = false; this._initialized = false; this._destroyed = false; this._lastTickTime = 0;
  }
  get isEnabled() { return this._enabled; }
  _initGraph() {
    if (this._initialized) return true;
    if (this._destroyed || typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx(), now = ctx.currentTime;
    const masterGain = ctx.createGain(); masterGain.gain.setValueAtTime(MIN_GAIN, now); masterGain.connect(ctx.destination);
    const droneFilter = ctx.createBiquadFilter(); droneFilter.type = 'lowpass'; droneFilter.frequency.setValueAtTime(MIN_CUTOFF_HZ, now); droneFilter.Q.setValueAtTime(3.2, now);
    const droneGain = ctx.createGain(); droneGain.gain.setValueAtTime(0.55, now);
    droneFilter.connect(droneGain); droneGain.connect(masterGain);
    const sfxGain = ctx.createGain(); sfxGain.gain.setValueAtTime(0.85, now); sfxGain.connect(masterGain);
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lfo.type = 'sine'; lfo.frequency.setValueAtTime(0.09, now); lfoGain.gain.setValueAtTime(38, now);
    lfo.connect(lfoGain); lfoGain.connect(droneFilter.frequency); lfo.start(now);
    const droneNodes = DRONE_VOICES.map((v) => {
      const osc = ctx.createOscillator(), vg = ctx.createGain();
      osc.type = v.type; osc.frequency.setValueAtTime(v.freq, now); osc.detune.setValueAtTime(v.detune, now);
      vg.gain.setValueAtTime(v.gain, now); osc.connect(vg); vg.connect(droneFilter); osc.start(now);
      return { osc, voiceGain: vg };
    });
    this._ctx = ctx; this._masterGain = masterGain; this._droneFilter = droneFilter; this._sfxGain = sfxGain;
    this._droneNodes = droneNodes; this._lfoNode = lfo; this._lfoGain = lfoGain; this._initialized = true;
    return true;
  }
  enable() {
    if (this._destroyed || !this._initGraph()) return false;
    if (this._ctx.state === 'suspended') this._ctx.resume().catch(() => {});
    const now = this._ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(now);
    this._masterGain.gain.setTargetAtTime(this._masterVolume, now, 0.18);
    this._enabled = true; return true;
  }
  disable() {
    this._enabled = false;
    if (!this._initialized || !this._ctx) return false;
    const now = this._ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(now);
    this._masterGain.gain.setTargetAtTime(MIN_GAIN, now, 0.12);
    return false;
  }
  toggle() { return this._enabled ? this.disable() : this.enable(); }
  setPointerVelocity(v) {
    if (!this._enabled || !this._ctx || !this._droneFilter) return;
    const safeV = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    this._droneFilter.frequency.setTargetAtTime(MIN_CUTOFF_HZ + Math.pow(safeV, 0.78) * (MAX_CUTOFF_HZ - MIN_CUTOFF_HZ), this._ctx.currentTime, 0.14);
  }
  playMorphChime(index = 0) {
    if (!this._enabled || !this._ctx) return;
    const ctx = this._ctx, now = ctx.currentTime;
    const notes = MORPH_CHORDS[((Math.trunc(index) % 4) + 4) % 4];
    notes.forEach((freq, i) => {
      const st = now + i * 0.068, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(MIN_GAIN, st); g.gain.exponentialRampToValueAtTime(0.11 / (1 + i * 0.12), st + 0.025); g.gain.exponentialRampToValueAtTime(MIN_GAIN, st + 1.45);
      osc.connect(g); g.connect(this._sfxGain); osc.start(st); osc.stop(st + 1.49);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }
  playBlueprintToggle(isBlueprint) {
    if (!this._enabled || !this._ctx) return;
    const ctx = this._ctx, now = ctx.currentTime, osc = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBlueprint ? 310 : 1320, now);
    osc.frequency.exponentialRampToValueAtTime(isBlueprint ? 1480 : 290, now + 0.28);
    flt.type = 'bandpass'; flt.frequency.setValueAtTime(isBlueprint ? 400 : 1500, now); flt.Q.setValueAtTime(4.5, now);
    g.gain.setValueAtTime(MIN_GAIN, now); g.gain.exponentialRampToValueAtTime(0.14, now + 0.02); g.gain.exponentialRampToValueAtTime(MIN_GAIN, now + 0.34);
    osc.connect(flt); flt.connect(g); g.connect(this._sfxGain); osc.start(now); osc.stop(now + 0.36);
    osc.onended = () => { osc.disconnect(); flt.disconnect(); g.disconnect(); };
  }
  playTick() {
    if (!this._enabled || !this._ctx) return;
    const pn = performance.now(); if (pn - this._lastTickTime < this._tickCooldownMs) return; this._lastTickTime = pn;
    const ctx = this._ctx, now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(2480, now); osc.frequency.exponentialRampToValueAtTime(1520, now + 0.026);
    g.gain.setValueAtTime(MIN_GAIN, now); g.gain.exponentialRampToValueAtTime(0.028, now + 0.004); g.gain.exponentialRampToValueAtTime(MIN_GAIN, now + 0.032);
    osc.connect(g); g.connect(this._sfxGain); osc.start(now); osc.stop(now + 0.038);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }
  destroy() {
    this._destroyed = true; this._enabled = false;
    if (this._ctx && this._ctx.state !== 'closed') this._ctx.close().catch(() => {});
  }
}
export default SoundEngine;
