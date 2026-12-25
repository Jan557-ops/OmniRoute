/* Eigenes Klangdesign, live erzeugt: ein Funk- und Discothema in c-Moll/Es-Dur, Effekte und Hintergrundklang. Keine Aufnahmen. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  let ctx = null,
    master = null,
    wet = null,
    bedGain = null,
    volume = 0.6,
    bedVolume = 0.35,
    muted = false,
    ducked = false,
    bedName = null,
    bedTimer = null,
    bus = null;
  const f = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function init() {
    if (ctx) return true;
    ctx = MM.audio.init();
    master = ctx.createGain();
    bedGain = ctx.createGain();
    const comp = ctx.createDynamicsCompressor(),
      head = ctx.createGain();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    head.gain.value = 0.8;
    const len = ctx.sampleRate * 1.8,
      ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const conv = ctx.createConvolver(),
      wg = ctx.createGain();
    conv.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = 0.2;
    wet.connect(conv).connect(wg);
    wg.connect(master);
    master.connect(comp);
    bedGain.connect(comp);
    comp.connect(head).connect(ctx.destination);
    bus = master;
    apply(true);
    return true;
  }
  function apply(now) {
    if (!ctx) return;
    const k = now ? 0.001 : 0.03;
    master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, k);
    // Hintergrund blendet aus, sobald ein Musikausschnitt läuft
    bedGain.gain.setTargetAtTime(
      muted || ducked ? 0 : bedVolume,
      ctx.currentTime,
      ducked ? 0.05 : 0.5
    );
  }
  function out(node, dry) {
    node.connect(bus);
    if (!dry && bus === master) node.connect(wet);
  }
  function env(t, a, d, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    return g;
  }
  function osc(type, fr, t, dur, node, det) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(fr, t);
    if (det) o.detune.value = det;
    o.connect(node);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  // Discostreicher: viele leicht verstimmte Stimmen
  function strings(notes, t, dur, gain) {
    const g = ctx.createGain(),
      lp = ctx.createBiquadFilter(),
      v = (gain || 0.12) / Math.sqrt(notes.length);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.linearRampToValueAtTime(5200, t + Math.min(0.3, dur));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.05);
    g.gain.setValueAtTime(v, t + Math.max(0.06, dur - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    for (const n of notes) for (const d of [-11, 0, 9]) osc("sawtooth", f(n), t, dur + 0.25, lp, d);
    lp.connect(g);
    out(g);
  }
  // E-Piano
  function keys(notes, t, dur, gain) {
    for (const n of [].concat(notes)) {
      const g = env(t, 0.005, dur, (gain || 0.14) / Math.sqrt([].concat(notes).length)),
        m = ctx.createGain(),
        o = osc("sine", f(n), t, dur, g);
      m.gain.setValueAtTime(f(n) * 1.6, t);
      m.gain.exponentialRampToValueAtTime(1, t + dur * 0.5);
      osc("sine", f(n) * 2, t, dur, m);
      m.connect(o.frequency);
      out(g);
    }
  }
  function bell(n, t, gain, dur) {
    const d = dur || 0.9;
    for (const [m, a] of [
      [1, 1],
      [2.76, 0.32],
      [5.4, 0.12],
    ]) {
      const g = env(t, 0.003, d / Math.sqrt(m), (gain || 0.16) * a);
      osc("sine", f(n) * m, t, d, g);
      out(g);
    }
  }
  // Funkbass mit Filterschnapper
  function bass(n, t, dur, gain) {
    const g = env(t, 0.006, dur, gain || 0.26),
      lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 7;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(170, t + Math.min(0.22, dur));
    osc("sawtooth", f(n), t, dur, lp);
    osc("square", f(n - 12), t, dur, lp);
    lp.connect(g);
    out(g, true);
  }
  let noiseBuf = null;
  function noise(t, dur, fr, q, gain, type, to) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(),
      fl = ctx.createBiquadFilter(),
      g = env(t, 0.003, dur, gain);
    s.buffer = noiseBuf;
    fl.type = type || "bandpass";
    fl.Q.value = q;
    fl.frequency.setValueAtTime(fr, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(fl).connect(g);
    out(g);
    s.start(t, Math.random() * 1.2, dur + 0.05);
  }
  const hat = (t, g, open) => noise(t, open ? 0.2 : 0.045, 9000, 0.7, g || 0.07, "highpass");
  const clap = (t, g) =>
    [0, 0.012, 0.026].forEach((o) => noise(t + o, 0.13, 1500, 0.9, (g || 0.16) * 0.7));
  const crash = (t, g) => noise(t, 1.9, 5200, 0.3, g || 0.14, "highpass");
  function kick(t, gain) {
    const g = env(t, 0.002, 0.24, gain || 0.5),
      o = osc("sine", 150, t, 0.25, g);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    out(g, true);
  }
  function sweep(t, a, b, dur, type, gain) {
    const g = env(t, 0.02, dur, gain || 0.1),
      o = osc(type || "sawtooth", a, t, dur, g);
    o.frequency.exponentialRampToValueAtTime(b, t + dur);
    out(g);
  }
  // Plattenkratzer
  const scratch = (t, g) => {
    noise(t, 0.09, 700, 2.5, g || 0.4, "bandpass", 3600);
    noise(t + 0.1, 0.11, 3200, 2.5, g || 0.4, "bandpass", 600);
  };
  const beat = (t, b, n) => {
    for (let i = 0; i < n; i++) {
      kick(t + i * b);
      hat(t + i * b + b / 2, 0.07, true);
      if (i % 2) clap(t + i * b);
    }
  };

  const SFX = {
    // Eigenes Titelthema: Plattenkratzer, Discobeat, aufsteigende Streicherlinie
    intro(t) {
      const b = 0.48,
        T = t + 0.45;
      scratch(t);
      scratch(t + 0.22, 0.3);
      beat(T, b, 8);
      [39, 39, 51, 39, 44, 44, 56, 44, 46, 46, 58, 46, 48, 50, 51, 46].forEach((n, i) =>
        bass(n, T + (i * b) / 2, b * 0.42)
      );
      [
        [0, [67, 70, 75], 1.5],
        [1.5, [70, 75, 79], 0.5],
        [2, [72, 75, 80], 1.5],
        [3.5, [75, 80, 84], 0.5],
        [4, [74, 77, 82], 1.5],
        [5.5, [77, 82, 86], 0.5],
        [6, [75, 79, 82], 0.5],
        [6.5, [77, 80, 84], 0.5],
        [7, [79, 82, 87], 0.5],
        [7.5, [82, 86, 91], 0.5],
      ].forEach(([o, n, l]) => strings(n, T + o * b, l * b * 0.92));
      [0.75, 1.75, 2.75, 3.75, 4.75, 5.75].forEach((o, i) =>
        keys(
          [63, 67, 70].map((x) => x + [0, 0, 5, 5, 7, 7][i]),
          T + o * b,
          0.2,
          0.18
        )
      );
      strings([75, 79, 82, 87, 91], T + 8 * b, 1.7, 0.2);
      bass(39, T + 8 * b, 1.4, 0.34);
      kick(T + 8 * b, 0.6);
      crash(T, 0.1);
      crash(T + 8 * b, 0.2);
      [87, 91, 94, 99, 103].forEach((n, i) => bell(n, T + 8 * b + i * 0.09, 0.09));
    },
    round(t) {
      scratch(t, 0.32);
      const T = t + 0.24,
        b = 0.2;
      [39, 51, 44, 56, 46, 58].forEach((n, i) => {
        bass(n, T + i * b, 0.16);
        hat(T + i * b);
      });
      strings([67, 70, 75], T, 0.35);
      strings([68, 72, 77], T + 2 * b, 0.35);
      strings([70, 74, 79], T + 4 * b, 0.35);
      strings([75, 79, 82, 87], T + 6 * b, 1.1, 0.2);
      kick(T + 6 * b, 0.6);
      bass(39, T + 6 * b, 0.9, 0.34);
      crash(T + 6 * b, 0.18);
    },
    format(t) {
      scratch(t, 0.25);
      [70, 75, 79].forEach((n, i) => keys(n, t + 0.22 + i * 0.09, 0.4, 0.2));
      strings([75, 79, 82], t + 0.5, 0.5, 0.13);
      bass(39, t + 0.5, 0.4);
    },
    question(t) {
      keys([67, 74], t, 0.35, 0.12);
      hat(t);
    },
    board(t) {
      [63, 67, 70, 74, 77, 82].forEach((n, i) => bell(n + 12, t + i * 0.055, 0.07, 0.35));
    },
    pick(t) {
      scratch(t, 0.34);
      keys([63, 70, 75], t + 0.22, 0.6, 0.2);
      bass(39, t + 0.22, 0.4);
    },
    buzz(t) {
      const g = env(t, 0.003, 0.42, 0.2);
      osc("square", f(75), t, 0.42, g);
      osc("square", f(82), t, 0.42, g, 6);
      out(g);
      kick(t, 0.5);
      bell(99, t, 0.1, 0.4);
    },
    answer(t) {
      bell(87, t, 0.1, 0.3);
    },
    duel(t) {
      [0, 0.16, 0.32].forEach((o, i) => {
        kick(t + o);
        strings([51 + i, 58 + i], t + o, 0.1, 0.2);
      });
      strings([54, 60, 66], t + 0.48, 0.5, 0.22);
    },
    bid(t, d) {
      const n = { 7: 70, 5: 74, 3: 77, 2: 81, 1: 86 }[d.v] || 65;
      keys(n, t, 0.3, 0.2);
      bell(n + 12, t + 0.05, 0.08, 0.3);
    },
    bidwin(t, d) {
      const hot = d.v <= 2;
      for (let i = 0; i < 14; i++) hat(t + i * 0.05, 0.03 + i * 0.006);
      sweep(t, 110, hot ? 880 : 520, 0.75, "sawtooth", 0.09);
      strings(hot ? [63, 66, 72, 75, 78] : [63, 67, 70, 75], t + 0.8, hot ? 1.3 : 0.8, 0.22);
      kick(t + 0.8, 0.7);
      bass(39, t + 0.8, 1, 0.36);
      crash(t + 0.8, 0.2);
      if (hot) [87, 90, 94, 99].forEach((n, i) => bell(n, t + 0.8 + i * 0.1, 0.1));
    },
    guess(t) {
      bell(91, t, 0.09, 0.2);
    },
    right(t, d) {
      if (d.fast) {
        [79, 86, 91].forEach((n, i) => bell(n, t + i * 0.05, 0.17, 0.4));
        return;
      }
      [75, 79, 82, 87].forEach((n, i) => bell(n, t + i * 0.075, 0.19));
      strings([75, 79, 82], t + 0.3, 0.55, 0.15);
      kick(t + 0.3, 0.45);
      clap(t + 0.3);
      bass(51, t + 0.3, 0.3);
    },
    wrong(t, d) {
      const l = d.fast ? 0.3 : 0.6,
        g = env(t, 0.004, l, 0.26),
        lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1200, t);
      lp.frequency.exponentialRampToValueAtTime(260, t + l);
      for (const n of [46, 47, 52]) {
        const o = osc("sawtooth", f(n), t, l, lp);
        o.frequency.exponentialRampToValueAtTime(f(n) * 0.72, t + l);
      }
      lp.connect(g);
      out(g, true);
      kick(t, 0.5);
    },
    noanswer(t) {
      keys(63, t, 0.3, 0.16);
      keys(58, t + 0.16, 0.45, 0.16);
    },
    steal(t) {
      [0, 0.13, 0.26].forEach((o) => {
        bell(82, t + o, 0.12, 0.2);
        bell(88, t + o + 0.06, 0.12, 0.2);
      });
    },
    gain(t, d) {
      const n = Math.min(12, 4 + Math.round((d.d || 100) / 60));
      for (let i = 0; i < n; i++)
        bell(
          [75, 77, 79, 82, 84, 87, 89, 91, 94, 96, 99, 101][i],
          t + 0.35 + i * 0.045,
          0.05,
          0.18
        );
    },
    loss(t) {
      [70, 67, 63, 58].forEach((n, i) => keys(n, t + 0.25 + i * 0.07, 0.14, 0.1));
    },
    bonus(t) {
      SFX.right(t, {});
      strings([79, 82, 87, 91], t + 0.7, 1.4, 0.2);
      crash(t + 0.7, 0.2);
      for (let i = 0; i < 14; i++) bell(87 + [0, 4, 7, 12][i % 4], t + 0.7 + i * 0.08, 0.06, 0.4);
    },
    reveal(t, d) {
      if (!d.ok) {
        keys([60, 63, 67], t, 0.8, 0.16);
        return;
      }
      noise(t, 0.5, 900, 1, 0.1, "bandpass", 6500);
    },
    skip(t) {
      noise(t, 0.16, 3000, 2, 0.22, "bandpass", 900);
    },
    standings(t) {
      [63, 67, 70, 75].forEach((n, i) => {
        keys([n, n + 7], t + i * 0.14, 0.3, 0.16);
        bass(39 + [0, 0, 5, 7][i], t + i * 0.14, 0.12);
      });
      strings([75, 79, 82], t + 0.56, 0.8, 0.15);
    },
    timeout(t) {
      for (let i = 0; i < 3; i++) {
        const g = env(t + i * 0.15, 0.003, 0.11, 0.16);
        osc("square", 698, t + i * 0.15, 0.11, g);
        osc("square", 554, t + i * 0.15, 0.11, g);
        out(g);
      }
    },
    tick(t) {
      const g = env(t, 0.001, 0.04, 0.16);
      osc("square", 1180, t, 0.05, g);
      out(g, true);
    },
    tie(t) {
      for (let i = 0; i < 12; i++) kick(t + i * 0.09, 0.15 + i * 0.03);
      strings([60, 66, 72], t + 1.1, 1, 0.2);
      crash(t + 1.1, 0.14);
    },
    lot(t) {
      for (let i = 0; i < 18; i++)
        bell(75 + ((i * 5) % 12), t + Math.pow(i / 18, 1.6) * 1.4, 0.08, 0.15);
      bell(87, t + 1.5, 0.2);
    },
    finalIntro(t) {
      for (let i = 0; i < 16; i++) kick(t + i * 0.09, 0.12 + i * 0.025);
      sweep(t, 65, 260, 1.45, "sawtooth", 0.08);
      const T = t + 1.5;
      [
        [0, [60, 63, 67]],
        [0.36, [62, 65, 70]],
        [0.72, [63, 67, 72]],
        [1.08, [65, 68, 74]],
      ].forEach(([o, n]) => {
        strings(n, T + o, 0.3, 0.2);
        kick(T + o, 0.6);
        bass(n[0] - 24, T + o, 0.3);
        clap(T + o + 0.18);
      });
      strings([67, 72, 75, 79, 84], T + 1.44, 2.2, 0.28);
      bass(36, T + 1.44, 1.8, 0.4);
      kick(T + 1.44, 0.7);
      crash(T + 1.44, 0.26);
      [84, 87, 91, 96, 99].forEach((n, i) => bell(n, T + 1.44 + i * 0.11, 0.1));
    },
    finalReady(t) {
      bass(36, t, 0.7, 0.36);
      strings([60, 63, 67], t, 0.8, 0.12);
    },
    finalStart(t) {
      bell(96, t, 0.14, 0.25);
      kick(t, 0.6);
    },
    finalDone(t, d) {
      if (d.all) return;
      strings([63, 67, 70, 75], t + 0.5, 0.9, 0.18);
      kick(t + 0.5);
      crash(t + 0.5, 0.1);
    },
    winner(t) {
      SFX.intro(t);
      const T = t + 5.1;
      for (let i = 0; i < 12; i++) kick(T + i * 0.08, 0.15 + i * 0.03);
      strings([75, 79, 82, 87, 91, 94], T + 1, 2.6, 0.3);
      bass(39, T + 1, 2, 0.42);
      crash(T + 1, 0.3);
      for (let i = 0; i < 30; i++)
        bell(75 + [0, 4, 7, 12, 16, 19][i % 6], T + 1 + i * 0.085, 0.06, 0.6);
    },
  };
  function play(name, data, delay) {
    if (!SFX[name] || muted || !init()) return;
    MM.audio.unlock();
    bus = master;
    SFX[name](ctx.currentTime + 0.02 + (delay || 0) / 1000, data || {});
  }
  function playFx(list) {
    let at = 0;
    const has = (n) => list.some((x) => x.type === n);
    for (const x of list) {
      if (x.type === "reveal" && (has("right") || has("wrong") || has("noanswer"))) continue;
      play(x.type, x, at);
      if (x.type === "wrong" || x.type === "noanswer") at += 350;
    }
  }
  // Hintergrund: Foyer (Menü, Pausen), Spannung (Gebote, Auswahl)
  const BEDS = {
    lounge: {
      step: 0.27,
      note(t, i) {
        const bar = Math.floor(i / 8) % 4,
          r = [39, 36, 44, 46][bar];
        if (i % 8 === 0) {
          kick(t, 0.3);
          keys([r + 24, r + 28 + (bar === 1 ? -1 : 0), r + 31, r + 34], t, 1.8, 0.16);
        }
        if (i % 8 === 4) {
          kick(t, 0.22);
          clap(t, 0.05);
        }
        if (i % 2) hat(t, 0.025);
        if ([0, 3, 6].includes(i % 8)) bass(r + (i % 8 === 6 ? 12 : 0), t, 0.2, 0.14);
        if (i % 16 === 11) bell(r + 43, t, 0.04, 0.6);
      },
    },
    tension: {
      step: 0.42,
      note(t, i) {
        if (i % 2 === 0) kick(t, 0.32);
        bass([36, 36, 36, 39, 36, 36, 35, 34][i % 8], t, 0.26, 0.15);
        if (i % 2) hat(t, 0.03);
        if (i % 16 === 8) strings([60, 63, 66], t, 1.4, 0.05);
      },
    },
  };
  function bed(name) {
    if (name === bedName) return;
    bedName = name;
    clearInterval(bedTimer);
    if (name) init();
    if (!name || !ctx || ctx.state !== "running") {
      bedName = null;
      return;
    } // noch gesperrt: beim nächsten Aufruf erneut
    init();
    const b = BEDS[name];
    let i = 0,
      next = ctx.currentTime + 0.4;
    bedTimer = setInterval(() => {
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.35) {
        if (!muted && !ducked && bedVolume > 0) {
          bus = bedGain;
          b.note(next, i);
          bus = master;
        }
        i++;
        next += b.step;
      }
    }, 110);
  }
  MM.sound = {
    SFX,
    play,
    playFx,
    bed,
    init,
    duck(on) {
      if (on !== ducked) {
        ducked = on;
        apply();
      }
    },
    set(v, b, m) {
      volume = v;
      bedVolume = b;
      muted = !!m;
      apply();
    },
    get ducked() {
      return ducked;
    },
    get bedLevel() {
      return bedGain ? bedGain.gain.value : 0;
    },
    get bedName() {
      return bedName;
    },
  };
})();
