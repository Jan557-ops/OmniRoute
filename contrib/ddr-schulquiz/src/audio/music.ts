/**
 * Eigene, ruhige Instrumentalkomposition im Klang der 1970er Jahre:
 * E-Piano, Kontrabass, Vibraphon und Besen, langsamer Bossa-Rhythmus.
 */
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

// Je Takt: Basston und Akkordtöne (MIDI). 16 Takte, Form A A' B A.
const BARS: { bass: number; chord: number[]; tune: [beat: number, note: number, len: number][] }[] = [
  { bass: 41, chord: [57, 60, 64, 67], tune: [[0, 76, 1.5], [1.5, 72, 0.5], [2, 69, 2]] },
  { bass: 38, chord: [57, 60, 64, 65], tune: [[1, 69, 0.5], [1.5, 72, 0.5], [2, 74, 2]] },
  { bass: 43, chord: [58, 62, 65, 69], tune: [[0, 74, 1.5], [1.5, 70, 0.5], [2, 67, 2]] },
  { bass: 36, chord: [58, 62, 64, 69], tune: [[1, 67, 0.5], [1.5, 70, 0.5], [2, 72, 2]] },
  { bass: 45, chord: [55, 60, 64, 67], tune: [[0, 72, 1], [1, 76, 1], [2, 79, 2]] },
  { bass: 38, chord: [54, 60, 64, 69], tune: [[0, 78, 1.5], [1.5, 76, 0.5], [2, 74, 2]] },
  { bass: 43, chord: [58, 62, 65, 69], tune: [[0.5, 74, 0.5], [1, 77, 1], [2, 74, 1], [3, 70, 1]] },
  { bass: 36, chord: [58, 62, 64, 69], tune: [[0, 72, 3]] },
  { bass: 46, chord: [57, 62, 65, 69], tune: [[0, 74, 1], [1, 77, 1], [2, 81, 2]] },
  { bass: 39, chord: [58, 61, 65, 67], tune: [[0, 79, 1.5], [1.5, 77, 0.5], [2, 73, 2]] },
  { bass: 45, chord: [55, 60, 64, 67], tune: [[0, 72, 1], [1, 76, 1], [2, 79, 2]] },
  { bass: 38, chord: [54, 57, 60, 65], tune: [[0.5, 77, 0.5], [1, 74, 1], [2, 72, 2]] },
  { bass: 43, chord: [58, 62, 65, 69], tune: [[0, 70, 1.5], [1.5, 74, 0.5], [2, 77, 2]] },
  { bass: 36, chord: [58, 62, 64, 69], tune: [[0, 76, 1], [1, 74, 1], [2, 70, 1], [3, 67, 1]] },
  { bass: 41, chord: [57, 60, 64, 67], tune: [[0, 69, 4]] },
  { bass: 36, chord: [58, 62, 64, 67], tune: [] },
];
const BEAT = 60 / 84;

export class Music {
  private timer: ReturnType<typeof setInterval> | null = null;
  private bar = 0;
  private nextAt = 0;
  private brush: AudioBuffer;
  private filter: BiquadFilterNode;

  constructor(private ctx: AudioContext, out: AudioNode) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 3600;
    this.filter.connect(out);
    this.brush = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const d = this.brush.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  }

  start() {
    if (this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.schedule(), 400);
    this.schedule();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    // Nach einem gedrosselten Hintergrund-Tab nicht alle versäumten Takte nachholen.
    if (this.nextAt < this.ctx.currentTime) this.nextAt = this.ctx.currentTime + 0.1;
    while (this.nextAt < this.ctx.currentTime + 1.6) {
      const b = BARS[this.bar % BARS.length];
      const rest = Math.floor(this.bar / BARS.length) % 3 === 2; // jede dritte Runde ohne Melodie
      const t = this.nextAt;
      this.tone(midi(b.bass), t, BEAT * 1.4, 0.34, 'triangle');
      this.tone(midi(b.bass + 7), t + BEAT * 1.5, BEAT * 0.5, 0.2, 'triangle');
      this.tone(midi(b.bass), t + BEAT * 2, BEAT * 1.6, 0.28, 'triangle');
      for (const at of [0, 1.5, 3]) b.chord.forEach((n, i) => this.piano(midi(n), t + BEAT * at + i * 0.012, BEAT * 1.3, 0.055));
      if (!rest) for (const [at, n, len] of b.tune) this.vibes(midi(n), t + BEAT * at + 0.01, BEAT * len);
      for (let e = 0; e < 8; e++) this.brushHit(t + BEAT * e * 0.5, e % 4 === 2 ? 0.05 : 0.018);
      this.nextAt += BEAT * 4;
      this.bar++;
    }
  }

  private tone(f: number, t: number, len: number, gain: number, type: OscillatorType, attack = 0.012) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.25);
    o.connect(g).connect(this.filter);
    o.start(t);
    o.stop(t + len + 0.3);
    return g;
  }
  private piano(f: number, t: number, len: number, gain: number) {
    this.tone(f, t, len, gain, 'sine');
    this.tone(f * 2, t, len * 0.5, gain * 0.35, 'sine');
    this.tone(f * 7, t, 0.03, gain * 0.12, 'sine', 0.003);
  }
  private vibes(f: number, t: number, len: number) {
    const g = this.tone(f, t, len + 0.7, 0.11, 'sine', 0.005);
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    lfo.frequency.value = 5;
    depth.gain.value = 0.018;
    lfo.connect(depth).connect(g.gain);
    lfo.start(t + 0.1);
    lfo.stop(t + len);
    this.tone(f * 4, t, 0.15, 0.02, 'sine', 0.003);
  }
  private brushHit(t: number, gain: number) {
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    s.buffer = this.brush;
    g.gain.value = gain;
    s.connect(g).connect(this.filter);
    s.start(t);
  }
}
