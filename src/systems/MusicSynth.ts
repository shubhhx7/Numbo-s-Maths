import { Random } from '../utils/Random';

/**
 * Gentle, original background music generated live with the Web Audio API.
 * Used because no suitably licensed looping track is available in the asset packs.
 * Soft pad + bass + arpeggio + a seeded pentatonic melody, all at low volume.
 */

export interface MusicStyle {
  root: number; // MIDI note of the key centre
  tempo: number;
  mode: 'major' | 'mixolydian' | 'dorian' | 'lydian';
  lead: OscillatorType;
  seed?: number;
}

const MODES: Record<MusicStyle['mode'], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

// Chord progressions as scale degrees (0-based).
const PROGRESSIONS = [
  [0, 4, 5, 3],
  [0, 3, 4, 0],
  [0, 5, 3, 4],
  [0, 3, 0, 4],
];

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class MusicSynth {
  private ctx: AudioContext;
  private out: GainNode;
  private master: GainNode;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0; // eighth-note counter
  private style: MusicStyle;
  private melody: (number | null)[] = [];
  private progression: number[];
  private scale: number[];
  private noise: AudioBuffer;
  private stopped = false;

  constructor(ctx: AudioContext, destination: AudioNode, style: MusicStyle, volume = 0.5) {
    this.ctx = ctx;
    this.style = style;
    this.scale = MODES[style.mode];
    const rng = new Random(style.seed ?? style.root * 31 + style.tempo);
    this.progression = rng.pick(PROGRESSIONS);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    this.master.connect(lp).connect(comp);
    this.out = ctx.createGain();
    this.out.gain.value = volume;
    comp.connect(this.out).connect(destination);
    // Melody: 32 eighth notes (4 bars), pentatonic, mostly stepwise, with rests.
    const penta = [0, 1, 2, 4, 5]; // indices into the 7-note scale -> pentatonic feel
    let idx = 2;
    for (let i = 0; i < 32; i++) {
      if (i % 8 === 7 || rng.chance(0.22)) { this.melody.push(null); continue; }
      idx = Math.max(0, Math.min(penta.length * 2 - 1, idx + rng.pick([-1, -1, 0, 1, 1, 2, -2])));
      const octave = Math.floor(idx / penta.length);
      this.melody.push(penta[idx % penta.length] + octave * 7);
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  }

  start(): void {
    this.stopped = false;
    this.nextTime = this.ctx.currentTime + 0.1;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(1, now + 1.5);
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stop(fade = 0.6): void {
    if (this.stopped) return;
    this.stopped = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + fade);
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    window.setTimeout(() => { try { this.out.disconnect(); } catch { /* already gone */ } }, (fade + 0.2) * 1000);
  }

  setVolume(v: number): void {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2);
  }

  private degreeToMidi(degree: number, octave = 0): number {
    const n = this.scale.length;
    const o = Math.floor(degree / n);
    const d = ((degree % n) + n) % n;
    return this.style.root + this.scale[d] + 12 * (o + octave);
  }

  private schedule(): void {
    if (this.ctx.state !== 'running') return;
    const eighth = 60 / this.style.tempo / 2;
    while (this.nextTime < this.ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextTime, eighth);
      this.nextTime += eighth;
      this.step += 1;
    }
  }

  private playStep(step: number, t: number, eighth: number): void {
    const bar = Math.floor(step / 8) % 8;
    const inBar = step % 8;
    const chordDeg = this.progression[bar % 4];
    const chord = [chordDeg, chordDeg + 2, chordDeg + 4];
    // Pad at the start of each bar.
    if (inBar === 0) {
      for (const d of chord) this.tone(midiToHz(this.degreeToMidi(d, 0)), t, eighth * 8, 'sine', 0.045, 0.4, 0.6);
    }
    // Bass on beats 1 and 3.
    if (inBar === 0 || inBar === 4) this.tone(midiToHz(this.degreeToMidi(chordDeg, -2)), t, eighth * 3, 'triangle', 0.13, 0.02, 0.2);
    // Arpeggio on eighth notes.
    const arp = chord[[0, 1, 2, 1][inBar % 4]];
    this.tone(midiToHz(this.degreeToMidi(arp, 1)), t, eighth * 0.9, 'triangle', 0.028, 0.01, 0.12);
    // Melody in bars 4-7 (second half of the 8-bar loop) for a calm A/B structure.
    if (bar >= 4) {
      const m = this.melody[(bar - 4) * 8 + inBar];
      if (m !== null && m !== undefined) this.tone(midiToHz(this.degreeToMidi(m, 1)), t, eighth * 1.6, this.style.lead, this.style.lead === 'square' ? 0.022 : 0.05, 0.02, 0.25);
    }
    // Soft shaker on off-beats.
    if (inBar % 2 === 1) this.hat(t, 0.012);
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, attack: number, release: number): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + attack);
    gain.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
    gain.gain.linearRampToValueAtTime(0, t + dur + release);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + release + 0.05);
  }

  private hat(t: number, vol: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(hp).connect(gain).connect(this.master);
    src.start(t);
  }
}
