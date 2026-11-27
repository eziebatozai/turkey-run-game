const MELODY_NOTES = [
  392.0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0, 329.63,
  392.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 392.0,
];

const BASS_NOTES = [
  196.0, 146.83, 196.0, 146.83, 164.81, 146.83, 196.0, 146.83,
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicActive = false;
    this.stageIndex = 0;
    this.stepIndex = 0;
    this.nextStepTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  setMusicState(active, stageIndex = 0) {
    this.musicActive = active;
    this.stageIndex = stageIndex;
    if (active && this.ctx && this.nextStepTime < this.ctx.currentTime) {
      this.nextStepTime = this.ctx.currentTime + 0.08;
    }
  }

  update() {
    if (!this.musicActive || this.muted || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const bpm = this.stageIndex === 0 ? 124 : this.stageIndex === 1 ? 136 : 150;
    const stepSec = 60 / bpm / 2;

    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this._scheduleMusicStep(this.nextStepTime, this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % MELODY_NOTES.length;
      this.nextStepTime += stepSec;
    }
  }

  _scheduleMusicStep(time, step) {
    const freq = MELODY_NOTES[step];
    this._tone('triangle', freq, freq * 0.995, time, 0.12, 0.045);
    if (step % 2 === 0) {
      const bass = BASS_NOTES[(step / 2) % BASS_NOTES.length];
      this._tone('sine', bass, bass * 0.98, time, 0.18, 0.055);
    }
  }

  _canPlay() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  _tone(type, startFreq, endFreq, startTime, duration, gainPeak) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _noise(duration, filterFreq, gainPeak, q = 1.4) {
    if (!this._canPlay()) return;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
  }

  playGobble() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const start = t + i * 0.055;
      const base = 460 + (i % 2) * 140;
      this._tone('sawtooth', base, base * 0.68, start, 0.05, 0.08);
    }
  }

  playFlap(scale = 1) {
    if (!this._canPlay()) return;
    this._noise(0.09, 680, 0.09 * scale, 1.2);
  }

  playHide() {
    if (!this._canPlay()) return;
    this._noise(0.11, 420, 0.08, 1.0);
  }

  playKnifeWhoosh(scale = 1) {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('triangle', 1480, 560, t, 0.14, 0.06 * scale);
    this._noise(0.12, 2400, 0.06 * scale, 3.2);
  }

  playOvenBurst() {
    if (!this._canPlay()) return;
    this._noise(0.32, 260, 0.15, 0.8);
    this._noise(0.18, 1500, 0.07, 2.5);
  }

  playFarmerAlert() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('square', 520, 740, t, 0.09, 0.06);
    this._tone('square', 740, 920, t + 0.09, 0.12, 0.06);
  }

  playPickup(isCranberry = false, combo = 1) {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const mult = 1 + Math.min(combo, 5) * 0.08;
    const base = isCranberry ? 660 : 520;
    this._tone('triangle', base * mult, base * mult * 1.35, t, 0.11, 0.09);
  }

  playCloseShave() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('sine', 784, 1046, t, 0.12, 0.09);
  }

  playStealthSlip() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('triangle', 587, 880, t, 0.1, 0.08);
    this._tone('triangle', 880, 1175, t + 0.09, 0.14, 0.08);
  }

  playHit() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('sawtooth', 320, 110, t, 0.22, 0.12);
    this._noise(0.16, 520, 0.11, 1.0);
  }

  playCaught() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    this._tone('sawtooth', 420, 160, t, 0.48, 0.1);
    this._tone('triangle', 260, 95, t + 0.24, 0.45, 0.1);
  }

  playVictory() {
    if (!this._canPlay()) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone('triangle', n, n * 1.01, t + idx * 0.11, 0.22, 0.1);
    });
  }
}
