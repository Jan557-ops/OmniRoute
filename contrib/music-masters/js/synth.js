/* Macht aus den Noten der Probemusik Audio: Melodie, passende Akkorde, Bass und Schlagzeug, als WAV. Ohne Browser testbar. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const RATE = 32000;
  const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 },
    LEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
  const freq = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function parseNotes(text) {
    return text
      .trim()
      .split(/\s+/)
      .map((tok) => {
        const m = tok.match(/^(?:r|([a-g])([#b]?)(\d))([whqes])(\.*)$/);
        if (!m) throw new Error("Unbekannte Note: " + tok);
        let len = LEN[m[4]],
          add = len;
        for (let i = 0; i < m[5].length; i++) len += add /= 2;
        return {
          n: m[1] ? 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) : null,
          len,
        };
      });
  }
  // Pro Takt den Akkord wählen, der am besten zur Melodie passt
  function harmonize(notes, score) {
    const m = score.key.match(/^([A-G])([#b]?)(m?)$/),
      root = (PC[m[1].toLowerCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? 11 : 0)) % 12,
      minor = !!m[3];
    const tri = (d, q) => ({
      root: (root + d) % 12,
      tones: [0, q, 7].map((x) => (root + d + x) % 12),
    });
    const chords = minor
      ? [tri(0, 3), tri(7, 4), tri(5, 3), tri(8, 4), tri(3, 4), tri(10, 4)]
      : [tri(0, 4), tri(7, 4), tri(5, 4), tri(9, 3), tri(2, 3)];
    const span = score.meter >= 4 ? 2 : score.meter,
      bars = [];
    let t = -score.pickup;
    for (const x of notes) {
      let a = t,
        b = t + x.len;
      while (a < b - 1e-6) {
        const k = Math.floor(a / span + 1e-6),
          e = Math.min(b, (k + 1) * span);
        if (x.n != null && k >= 0)
          (bars[k] = bars[k] || []).push({
            pc: x.n % 12,
            w: (e - a) * (Math.abs(a - k * span) < 1e-6 ? 1.8 : 1),
          });
        a = e;
      }
      t = b;
    }
    let last = chords[0];
    return Array.from(bars, (bar) => {
      if (!bar) return last;
      let best = null,
        top = -1;
      chords.forEach((c, i) => {
        const v =
          bar.reduce((sum, x) => sum + (c.tones.includes(x.pc) ? x.w : 0), 0) -
          i * 0.12 +
          (c === last ? 0.05 : 0);
        if (v > top) {
          top = v;
          best = c;
        }
      });
      return (last = best);
    });
  }
  // Klangfarben: Obertöne [Vielfaches, Stärke, Abklingen], Hüllkurve
  const VOICE = {
    piano: {
      p: [
        [1, 1, 1.6],
        [2, 0.5, 2.4],
        [3, 0.24, 3.4],
        [4, 0.12, 4.5],
        [5, 0.07, 6],
      ],
      a: 0.004,
      r: 0.12,
    },
    strings: {
      p: [
        [1, 1, 0.12],
        [2, 0.55, 0.12],
        [3, 0.4, 0.12],
        [4, 0.22, 0.2],
        [5, 0.14, 0.2],
        [6, 0.08, 0.3],
      ],
      a: 0.05,
      r: 0.14,
      vib: 5.4,
    },
    brass: {
      p: [
        [1, 0.8, 0.25],
        [2, 0.75, 0.3],
        [3, 0.6, 0.5],
        [4, 0.4, 0.8],
        [5, 0.24, 1.2],
        [6, 0.13, 1.6],
      ],
      a: 0.022,
      r: 0.07,
    },
    organ: {
      p: [
        [0.5, 0.35, 0],
        [1, 1, 0],
        [2, 0.6, 0],
        [3, 0.32, 0],
        [4, 0.3, 0],
        [6, 0.12, 0],
      ],
      a: 0.012,
      r: 0.06,
    },
    flute: {
      p: [
        [1, 1, 0.1],
        [2, 0.18, 0.2],
        [3, 0.06, 0.4],
      ],
      a: 0.04,
      r: 0.1,
      vib: 5,
    },
    bells: {
      p: [
        [1, 1, 2.2],
        [2.76, 0.4, 3.6],
        [5.4, 0.16, 6],
        [2, 0.3, 2.6],
      ],
      a: 0.002,
      r: 0.5,
    },
    musicbox: {
      p: [
        [1, 1, 2.4],
        [3, 0.24, 5],
        [6.2, 0.1, 9],
        [2, 0.12, 3],
      ],
      a: 0.002,
      r: 0.45,
      up: 12,
    },
    pluck: {
      p: [
        [1, 1, 2.8],
        [2, 0.6, 3.8],
        [3, 0.36, 5.2],
        [4, 0.24, 6.5],
        [5, 0.12, 8],
      ],
      a: 0.003,
      r: 0.1,
    },
    pad: {
      p: [
        [1, 1, 0.1],
        [2, 0.3, 0.15],
        [3, 0.1, 0.2],
      ],
      a: 0.06,
      r: 0.2,
    },
    bass: {
      p: [
        [1, 1, 1],
        [2, 0.45, 1.6],
        [3, 0.14, 2.4],
      ],
      a: 0.008,
      r: 0.08,
    },
  };
  function tone(out, voice, n, at, dur, gain) {
    const v = VOICE[voice],
      f = freq(n + (v.up || 0)),
      a0 = Math.round(at * RATE),
      len = Math.min(out.length - a0, Math.round((dur + v.r) * RATE));
    if (a0 < 0 || len <= 0) return;
    const off = dur * RATE,
      at_ = v.a * RATE,
      rl = v.r * RATE;
    for (const [mul, amp, decay] of v.p) {
      const w = (2 * Math.PI * f * mul) / RATE;
      if (w > 2.8) continue;
      const k = Math.exp(-decay / RATE),
        vib = v.vib ? 0.0035 : 0,
        vw = v.vib ? (2 * Math.PI * v.vib) / RATE : 0;
      // Schwingung als Drehung statt sin() pro Sample
      let e = amp * gain,
        ph = 0;
      if (vib) {
        for (let i = 0; i < len; i++) {
          const env = i < at_ ? i / at_ : i > off ? Math.max(0, 1 - (i - off) / rl) : 1;
          out[a0 + i] += Math.sin(ph) * e * env;
          ph += w * (1 + vib * Math.sin(vw * i));
          e *= k;
        }
      } else {
        const c = Math.cos(w),
          s = Math.sin(w);
        let x = 0,
          y = 1;
        for (let i = 0; i < len; i++) {
          const env = i < at_ ? i / at_ : i > off ? Math.max(0, 1 - (i - off) / rl) : 1;
          out[a0 + i] += x * e * env;
          const nx = x * c + y * s;
          y = y * c - x * s;
          x = nx;
          e *= k;
        }
      }
    }
  }
  function drum(out, kind, at, gain, seed) {
    const a0 = Math.round(at * RATE),
      len = Math.round((kind === "kick" ? 0.16 : kind === "snare" ? 0.14 : 0.04) * RATE);
    let r = seed | 1,
      last = 0,
      ph = 0;
    for (let i = 0; i < len && a0 + i < out.length; i++) {
      r = Math.imul(r, 1664525) + 1013904223;
      const noise = (r >> 16) / 32768,
        env = Math.pow(1 - i / len, 3);
      ph += (2 * Math.PI * (50 + 90 * env)) / RATE;
      const x =
        kind === "kick"
          ? Math.sin(ph) * 1.5
          : kind === "snare"
            ? noise * 0.7 + Math.sin(i * 0.036) * 0.4
            : noise - last;
      last = noise;
      out[a0 + i] += x * env * gain;
    }
  }
  // Rendert mindestens `seconds` Sekunden, die Melodie wird dafür wiederholt
  function* steps(song, seconds) {
    const sc = song.score,
      notes = parseNotes(sc.notes),
      beat = 60 / sc.bpm,
      chords = harmonize(notes, sc),
      span = sc.meter >= 4 ? 2 : sc.meter;
    const beats = notes.reduce((a, x) => a + x.len, 0),
      body = Math.ceil((beats - sc.pickup) / sc.meter - 1e-6) * sc.meter + 0,
      loop = Math.max(beats, sc.pickup ? body : beats);
    const total = Math.max(seconds || 32, loop * beat),
      out = new Float32Array(Math.ceil((total + 0.6) * RATE));
    const beds = ["musicbox", "flute", "piano", "bells"].includes(sc.sound) ? 0.5 : 1,
      march = ["brass", "pluck", "strings"].includes(sc.sound) && sc.bpm >= 100;
    for (let rep = 0; rep * loop * beat < total; rep++) {
      const t0 = rep * loop * beat;
      let t = 0;
      for (const x of notes) {
        const at = t0 + t * beat;
        if (x.n != null && at < total) {
          tone(out, sc.sound, x.n, at, x.len * beat * 0.92, 0.3);
          if (sc.sound === "strings" || sc.sound === "brass")
            tone(out, sc.sound, x.n - 12, at, x.len * beat * 0.9, 0.11);
        }
        t += x.len;
        yield;
      }
      for (const [k, c] of chords.entries()) {
        yield;
        const at = t0 + (sc.pickup + k * span) * beat;
        if (at >= total || at + 0.05 >= t0 + loop * beat) continue;
        const low = 36 + ((c.root + 12 - 4) % 12) + 4;
        tone(out, "bass", low, at, span * beat * 0.6, 0.24 * beds);
        c.tones.forEach((pc) =>
          tone(out, "pad", 55 + ((pc - 55 + 120) % 12), at, span * beat * 0.94, 0.055 * beds)
        );
        if (march) {
          drum(out, "kick", at, 0.26, k + 7);
          for (let b = 1; b < span; b++) drum(out, "snare", at + b * beat, 0.09, k * 31 + b);
          for (let b = 0.5; b < span; b += 1) drum(out, "hat", at + b * beat, 0.05, k * 17 + b * 2);
        }
      }
    }
    let peak = 0;
    for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
    const g = peak ? 0.85 / peak : 1,
      end = Math.floor(total * RATE),
      fade = 0.5 * RATE;
    for (let i = 0; i < out.length; i++)
      out[i] *= g * (i > end ? Math.max(0, 1 - (i - end) / fade) : 1);
    return out;
  }
  function render(song, seconds) {
    const g = steps(song, seconds);
    let r;
    do r = g.next();
    while (!r.done);
    return r.value;
  }
  // In kleinen Häppchen, damit während der Show nichts ruckelt
  async function renderAsync(song, seconds) {
    const g = steps(song, seconds);
    for (;;) {
      const until = performance.now() + 5;
      do {
        const r = g.next();
        if (r.done) return r.value;
      } while (performance.now() < until);
      await new Promise((ok) => setTimeout(ok, 0));
    }
  }
  function wav(data, rate) {
    const b = new ArrayBuffer(44 + data.length * 2),
      v = new DataView(b),
      put = (o, s) => {
        for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
      };
    put(0, "RIFF");
    v.setUint32(4, 36 + data.length * 2, true);
    put(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate || RATE, true);
    v.setUint32(28, (rate || RATE) * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    put(36, "data");
    v.setUint32(40, data.length * 2, true);
    for (let i = 0; i < data.length; i++)
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
    return b;
  }
  MM.synth = { RATE, parseNotes, harmonize, render, renderAsync, wav };
})();
