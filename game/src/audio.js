// Tiny WebAudio sound bank: engine hum, wind, chimes and thuds, all
// synthesized in code so the game ships with no audio files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Twin-prop engine: two detuned saws through a lowpass.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    this.engineOsc = [ctx.createOscillator(), ctx.createOscillator()];
    this.engineOsc[0].type = "sawtooth";
    this.engineOsc[1].type = "square";
    this.engineOsc[0].frequency.value = 72;
    this.engineOsc[1].frequency.value = 36;
    for (const osc of this.engineOsc) {
      osc.connect(filter);
      osc.start();
    }
    filter.connect(this.engineGain).connect(ctx.destination);

    // Wind: filtered noise whose gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 700;
    band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band).connect(this.windGain).connect(ctx.destination);
    noise.start();
  }

  setFlight(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.035 + throttle * 0.05 : 0, t, 0.15);
    this.engineOsc[0].frequency.setTargetAtTime(58 + throttle * 74, t, 0.1);
    this.engineOsc[1].frequency.setTargetAtTime(29 + throttle * 37, t, 0.1);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.05, speed / 4200) : 0, t, 0.25);
  }

  tone(freq, dur, type = "sine", gain = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  ringChime(combo) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.28, "sine", 0.14);
    this.tone(base * 1.5, 0.36, "sine", 0.1, 0.07);
  }

  parcelWhistle() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1500, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.9);
    g.gain.setValueAtTime(0.05, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.95);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1);
  }

  thud(hard = false) {
    this.tone(hard ? 58 : 84, hard ? 0.5 : 0.28, "triangle", hard ? 0.3 : 0.16);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.42, "triangle", 0.13, i * 0.13));
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
