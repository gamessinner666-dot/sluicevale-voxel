// A tiny synthesised soundscape: dig thuds, stone clicks, mill chimes and a low river bed.
// Nothing is loaded; every sound is generated with WebAudio the first time the player clicks.
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambient = null;
    this.enabled = true;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startRiver();
  }

  startRiver() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.96 + white * 0.04;
      data[i] = last * 2.4;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    const gain = ctx.createGain();
    gain.gain.value = 0.14;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.ambient = gain;
  }

  tone(freq, duration, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  noise(duration = 0.12, gain = 0.1, freq = 900) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  dig() {
    this.noise(0.08, 0.07, 620);
  }

  breakBlock() {
    this.noise(0.18, 0.14, 420);
    this.tone(140, 0.14, 'triangle', 0.05, -60);
  }

  place() {
    this.tone(220, 0.09, 'square', 0.045, 40);
    this.noise(0.06, 0.05, 1200);
  }

  step(strength = 1) {
    this.noise(0.06, 0.04 * strength, 380);
  }

  empty() {
    this.tone(150, 0.1, 'square', 0.04, -40);
  }

  hurt() {
    this.tone(180, 0.24, 'sawtooth', 0.08, -90);
    this.noise(0.2, 0.08, 300);
  }

  chime(index = 0) {
    const notes = [523.25, 587.33, 659.25, 783.99, 880];
    const base = notes[index % notes.length];
    this.tone(base, 0.5, 'sine', 0.1);
    this.tone(base * 1.5, 0.6, 'sine', 0.055);
    this.tone(base * 2, 0.35, 'triangle', 0.03);
  }

  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.7, 'sine', 0.09), i * 140));
    setTimeout(() => this.tone(1318.5, 1.1, 'sine', 0.06), 620);
  }

  dry() {
    this.tone(196, 1.2, 'sine', 0.08, -120);
    this.tone(146.8, 1.4, 'triangle', 0.05, -60);
  }

  /** M mutes the whole mix and tells the HUD which way it went. */
  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.5 : 0, this.ctx.currentTime, 0.03);
    return this.enabled;
  }

  setRiver(amount) {
    if (!this.ambient || !this.ctx) return;
    const target = 0.05 + Math.min(0.2, amount * 0.00012);
    this.ambient.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }
}
