// Synthesized rink sounds with WebAudio: stone rumble, granite clack,
// brush swish and score chimes. No audio files, nothing to download.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Looping filtered noise for sweeping, gain driven by sweep power.
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 2400; filter.Q.value = 0.7;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    src.connect(filter).connect(this.sweepGain).connect(this.master);
    src.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  setSweep(power) {
    if (!this.sweepGain) return;
    const target = this.muted ? 0 : Math.min(0.22, power * 0.22);
    this.sweepGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  noiseBurst(duration, freq, gainValue, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + duration + 0.02);
  }

  tone(freq, duration, gainValue, type = 'sine', delay = 0) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime + delay;
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + duration + 0.02);
  }

  release() { this.noiseBurst(0.5, 500, 0.12, 'lowpass'); }
  clack(strength) {
    this.noiseBurst(0.09, 3200, 0.1 + strength * 0.3);
    this.tone(1900 + strength * 700, 0.07, 0.05 + strength * 0.1, 'triangle');
  }
  score(good) {
    const notes = good ? [523, 659, 784] : [392, 330, 262];
    notes.forEach((n, i) => this.tone(n, 0.35, 0.12, 'triangle', i * 0.13));
  }
  click() { this.tone(880, 0.06, 0.06, 'triangle'); }
}
