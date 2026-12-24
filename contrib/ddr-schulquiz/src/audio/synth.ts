/**
 * Erzeugt alle Geräusche rechnerisch. Dadurch sind sie frei von Rechten Dritter
 * und das Spiel klingt auch ohne Audiodateien vollständig.
 */
export type SoundName =
  | 'glocke' | 'kreide' | 'schwamm' | 'schluessel' | 'glas' | 'lineal' | 'stempel' | 'richtig';

const TAU = Math.PI * 2;

function prng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const buf = (sr: number, seconds: number) => new Float32Array(Math.ceil(sr * seconds));

function ping(out: Float32Array, sr: number, at: number, freq: number, decay: number, gain: number) {
  const start = Math.floor(at * sr);
  const end = Math.min(out.length, start + Math.floor(decay * 7 * sr));
  const w = (TAU * freq) / sr;
  const k = Math.exp(-1 / (decay * sr));
  let env = gain;
  for (let i = start; i < end; i++) { out[i] += Math.sin((i - start) * w) * env; env *= k; }
}

/** Gefiltertes Rauschen mit frei wählbarer Hüllkurve und Mittenfrequenz. */
function noise(
  out: Float32Array, sr: number, rnd: () => number, at: number, dur: number,
  env: (t: number) => number, freq: (t: number) => number, q: number,
) {
  const start = Math.floor(at * sr);
  const n = Math.min(out.length - start, Math.floor(dur * sr));
  let low = 0; let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = 2 * Math.sin((Math.PI * Math.min(freq(t), sr / 6.5)) / sr);
    low += f * band;
    band += f * (rnd() * 2 - 1 - low - band / q);
    out[start + i] += band * env(t);
  }
}

function normalize(out: Float32Array, peak: number) {
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] *= peak / max;
  const fade = Math.min(800, out.length);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

const RECIPES: Record<SoundName, (sr: number) => Float32Array> = {
  // Mechanische Schulklingel: Ein Klöppel schlägt rund 24-mal pro Sekunde auf eine Metallglocke.
  glocke(sr) {
    const out = buf(sr, 3.6);
    const rnd = prng(11);
    const modes = [[1180, 0.5, 0.5], [2090, 0.42, 1], [2145, 0.4, 0.7], [3420, 0.26, 0.75], [4870, 0.16, 0.5], [6530, 0.09, 0.35]];
    for (let t = 0.01; t < 2.35; t += 1 / 24 + (rnd() - 0.5) * 0.005) {
      const hit = 0.75 + rnd() * 0.35;
      for (const [f, d, g] of modes) ping(out, sr, t, f, d * 0.8, g * hit * (0.8 + rnd() * 0.4));
      noise(out, sr, rnd, t, 0.012, (x) => (1 - x) * 2.2 * hit, () => 3200, 1.2);
    }
    return normalize(out, 0.85);
  },
  // Kreide: kurze, raue Striche mit leichtem Klopfen beim Aufsetzen. Wird als Schleife gespielt.
  kreide(sr) {
    const out = buf(sr, 4);
    const rnd = prng(23);
    let t = 0.02;
    while (t < 3.8) {
      const dur = 0.05 + rnd() * 0.11;
      const f = 2300 + rnd() * 2400;
      const g = 0.35 + rnd() * 0.65;
      noise(out, sr, rnd, t, 0.006, (x) => (1 - x) * 1.6 * g, () => 1500, 1);
      noise(out, sr, rnd, t, dur, (x) => Math.sin(Math.PI * x) ** 0.6 * g * (0.75 + 0.25 * Math.sin(x * 190)), (x) => f * (1 + 0.25 * x), 1.6);
      t += dur + 0.015 + rnd() * (rnd() > 0.8 ? 0.16 : 0.05);
    }
    return normalize(out, 0.5);
  },
  schwamm(sr) {
    const out = buf(sr, 1.25);
    const rnd = prng(31);
    [0, 0.36, 0.72].forEach((t, i) =>
      noise(out, sr, rnd, t, 0.42, (x) => Math.sin(Math.PI * x), (x) => 520 + 520 * (i % 2 ? 1 - x : x), 0.7));
    return normalize(out, 0.5);
  },
  schluessel(sr) {
    const out = buf(sr, 1.1);
    const rnd = prng(43);
    for (let i = 0; i < 34; i++) {
      const t = rnd() * 0.85;
      const f = 2700 + rnd() * 5200;
      ping(out, sr, t, f, 0.03 + rnd() * 0.05, 0.3 + rnd() * 0.7);
      ping(out, sr, t, f * 1.51, 0.02, 0.3);
    }
    return normalize(out, 0.55);
  },
  glas(sr) {
    const out = buf(sr, 2.4);
    const rnd = prng(57);
    noise(out, sr, rnd, 0, 0.09, (x) => (1 - x) ** 2 * 5, () => 1900, 0.8);
    noise(out, sr, rnd, 0, 0.5, (x) => (1 - x) ** 3 * 2.4, (x) => 6200 - 2200 * x, 0.9);
    ping(out, sr, 0, 95, 0.06, 2.4);
    for (let i = 0; i < 95; i++) {
      const t = rnd() ** 2.1 * 1.7;
      ping(out, sr, t, 2400 + rnd() * 6400, 0.02 + rnd() * 0.09, (1 - t / 2) * rnd() * 0.75);
    }
    return normalize(out, 0.9);
  },
  lineal(sr) {
    const out = buf(sr, 1);
    const rnd = prng(71);
    // Schlag bei 0,2 s: davor das Sausen, danach das Schwirren des Holzes.
    noise(out, sr, rnd, 0, 0.21, (x) => x ** 2.4 * 1.1, (x) => 500 + 2600 * x, 1.6);
    noise(out, sr, rnd, 0.2, 0.05, (x) => (1 - x) ** 2 * 6, () => 2500, 0.7);
    for (const [f, d, g] of [[210, 0.06, 2], [540, 0.045, 1.6], [1180, 0.03, 1.2], [2300, 0.015, 1]]) ping(out, sr, 0.2, f, d, g);
    for (let k = 0; k < 7; k++) ping(out, sr, 0.27 + k * 0.045 * (1 - k * 0.04), 170 + k * 14, 0.018, 0.5 * 0.72 ** k);
    return normalize(out, 0.95);
  },
  stempel(sr) {
    const out = buf(sr, 0.7);
    const rnd = prng(83);
    for (const [f, d, g] of [[62, 0.11, 2.6], [118, 0.07, 1.8], [265, 0.035, 1]]) ping(out, sr, 0, f, d, g);
    noise(out, sr, rnd, 0, 0.045, (x) => (1 - x) ** 2 * 2.8, () => 950, 0.8);
    noise(out, sr, rnd, 0.3, 0.09, (x) => Math.sin(Math.PI * x) * 0.3, () => 2100, 0.8);
    return normalize(out, 0.95);
  },
  richtig(sr) {
    const out = buf(sr, 1.6);
    [[0, 783.99], [0.12, 1046.5], [0.24, 1318.5]].forEach(([t, f]) => {
      ping(out, sr, t, f, 0.3, 1);
      ping(out, sr, t, f * 3.01, 0.08, 0.28);
      ping(out, sr, t, f * 5.4, 0.03, 0.12);
    });
    return normalize(out, 0.45);
  },
};

export const renderSound = (name: SoundName, sampleRate: number) => RECIPES[name](sampleRate);
