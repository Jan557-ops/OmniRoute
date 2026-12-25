/* Alle Klänge entstehen live im Browser (WebAudio). Keine Aufnahmen, keine fremden Melodien. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  let ctx = null, master = null, wet = null, volume = 0.7, muted = false, bedTimer = null, bedName = null;
  const f = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI-Note → Frequenz

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    const head = ctx.createGain(); // Reserve, damit auch die lautesten Fanfaren nicht übersteuern
    head.gain.value = 0.78;
    master.connect(comp).connect(head).connect(ctx.destination);
    // Studiohall aus abklingendem Rauschen
    const len = ctx.sampleRate * 1.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = 0.22;
    wet.connect(conv).connect(master);
    apply();
    return true;
  }
  const apply = () => master && master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
  function out(node, dry) {
    node.connect(master);
    if (!dry) node.connect(wet);
  }
  function env(t, a, d, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    return g;
  }
  function osc(type, freq, t, dur, node, detune) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (detune) o.detune.value = detune;
    o.connect(node);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  // Blechbläser: verstimmte Sägezähne, Filter öffnet sich beim Anblasen
  function brass(notes, t, dur, gain) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(3400, t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    const v = (gain || 0.16) / Math.sqrt(notes.length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.025);
    g.gain.setValueAtTime(v * 0.85, t + Math.max(0.03, dur - 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    for (const n of notes) for (const d of [-7, 6]) osc("sawtooth", f(n), t, dur + 0.12, lp, d);
    lp.connect(g);
    out(g);
  }
  function bell(n, t, gain, dur) {
    const d = dur || 0.9;
    for (const [m, a] of [[1, 1], [2.01, 0.45], [3.02, 0.22], [5.4, 0.1]]) {
      const g = env(t, 0.004, d / Math.sqrt(m), (gain || 0.18) * a);
      osc("sine", f(n) * m, t, d, g);
      out(g);
    }
  }
  function bass(n, t, dur, gain) {
    const g = env(t, 0.008, dur, gain || 0.3);
    osc("triangle", f(n), t, dur, g);
    out(g, true);
  }
  function noise(t, dur, freq, q, gain, type, toFreq) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = env(t, 0.003, dur, gain);
    s.buffer = b;
    fl.type = type || "bandpass";
    fl.frequency.setValueAtTime(freq, t);
    if (toFreq) fl.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    fl.Q.value = q;
    s.connect(fl).connect(g);
    out(g);
    s.start(t);
  }
  const hat = (t, g) => noise(t, 0.05, 8500, 0.8, g || 0.08, "highpass");
  const snare = (t, g) => noise(t, 0.16, 1900, 0.7, g || 0.2);
  const crash = (t, g) => noise(t, 1.6, 6000, 0.3, g || 0.16, "highpass");
  function timp(n, t, gain) {
    const g = env(t, 0.004, 0.55, gain || 0.5), o = osc("sine", f(n) * 1.25, t, 0.6, g);
    o.frequency.exponentialRampToValueAtTime(f(n), t + 0.07);
    out(g);
  }
  const roll = (n, t, dur, gain) => { for (let i = 0, k = Math.floor(dur / 0.055); i < k; i++) timp(n, t + i * 0.055, (gain || 0.4) * (0.25 + 0.75 * (i / k))); };
  function sweep(t, a, b, dur, type, gain) {
    const g = env(t, 0.02, dur, gain || 0.12), o = osc(type || "sawtooth", a, t, dur, g);
    o.frequency.exponentialRampToValueAtTime(b, t + dur);
    out(g);
  }

  const SFX = {
    // Eigenes Thema in Es-Dur: Auftakt, Anlauf, Schlussakkord
    intro(t) {
      roll(39, t, 0.7);
      const b = 0.15, T = t + 0.75;
      [[0, [63, 67, 70], 1.6], [2, [63, 67, 70], 0.8], [3, [65, 68, 72], 0.8], [4, [67, 70, 75], 2.6], [7, [65, 70, 74], 0.8], [8, [68, 72, 77], 2.6], [11, [67, 72, 75], 0.8], [12, [70, 74, 79], 1.6], [14, [68, 72, 77], 1.6], [16, [67, 70, 75, 79], 7]].forEach(([p, n, d]) => brass(n, T + p * b, d * b, 0.2));
      [39, 39, 44, 44, 46, 46, 39, 39].forEach((n, i) => bass(n, T + i * 2 * b, 0.28));
      bass(39, T + 16 * b, 1.1);
      for (let i = 0; i < 16; i++) hat(T + i * b, i % 2 ? 0.04 : 0.09);
      [4, 12].forEach((p) => snare(T + p * b));
      crash(T, 0.12);
      crash(T + 16 * b, 0.2);
      timp(39, T + 16 * b);
      [87, 91, 94, 99].forEach((n, i) => bell(n, T + (16 + i * 0.7) * b, 0.07));
    },
    roundIntro(t, d) {
      const m = (d && d.mult) || 1;
      if (m === 1) {
        brass([63, 67, 70], t, 0.14); brass([63, 67, 70], t + 0.18, 0.14); brass([67, 70, 75], t + 0.36, 0.55, 0.2);
        bass(39, t, 0.3); bass(39, t + 0.36, 0.7); crash(t + 0.36, 0.1);
      } else if (m === 2) {
        for (const [o, k] of [[0, 0], [0.42, 5]]) { brass([60 + k, 63 + k, 67 + k], t + o, 0.15); brass([63 + k, 67 + k, 72 + k], t + o + 0.18, 0.2, 0.2); bass(36 + k, t + o, 0.35); timp(36 + k, t + o); }
        brass([67, 72, 75, 79], t + 0.9, 0.9, 0.24); crash(t + 0.9, 0.2); [84, 91].forEach((n, i) => bell(n, t + 0.9 + i * 0.15, 0.12));
      } else {
        roll(39, t, 0.6, 0.5);
        [0, 4, 7].forEach((k, i) => { brass([63 + k, 67 + k, 70 + k], t + 0.6 + i * 0.26, 0.2, 0.22); timp(39 + k, t + 0.6 + i * 0.26); });
        brass([75, 79, 82, 87], t + 1.4, 1.2, 0.26); bass(39, t + 1.4, 1.2, 0.4); crash(t + 1.4, 0.26); [87, 91, 94].forEach((n, i) => bell(n, t + 1.4 + i * 0.14, 0.13));
      }
    },
    duel(t) { [51, 51, 54, 51].forEach((n, i) => { bass(n, t + i * 0.13, 0.16, 0.34); hat(t + i * 0.13); }); brass([63, 66, 70], t + 0.52, 0.35, 0.16); timp(39, t + 0.52); },
    nextDuel(t) { SFX.duel(t); },
    buzz(t, d) {
      const n = d && d.team ? 58 : 65;
      const g = env(t, 0.004, 0.5, 0.26);
      osc("square", f(n), t, 0.5, g); osc("square", f(n) * 1.5, t, 0.5, g, 5); out(g);
      bell(n + 24, t, 0.1, 0.4);
    },
    correct(t, d) {
      const n = d && d.top ? [75, 79, 82, 87] : [75, 82];
      noise(t, 0.18, 1500, 1.5, 0.1, "bandpass", 6000);
      n.forEach((x, i) => bell(x, t + 0.1 + i * 0.09, 0.24));
      if (d && d.top) { brass([63, 67, 70, 75], t + 0.4, 0.45, 0.16); crash(t + 0.4, 0.08); }
    },
    reveal(t) { noise(t, 0.15, 1200, 1.5, 0.08, "bandpass", 4000); bell(75, t + 0.06, 0.12, 0.5); },
    wrong(t) {
      const g = env(t, 0.005, 0.75, 0.34), lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 900;
      osc("sawtooth", 98, t, 0.75, lp); osc("sawtooth", 103.5, t, 0.75, lp); osc("square", 49, t, 0.75, lp);
      lp.connect(g); out(g, true);
      timp(31, t, 0.5);
    },
    playerSwitch(t) { bell(82, t, 0.16, 0.25); },
    teamSwitch(t) { noise(t, 0.45, 500, 1.2, 0.14, "bandpass", 5000); brass([63, 70], t + 0.32, 0.12, 0.13); brass([68, 75], t + 0.47, 0.3, 0.16); },
    steal(t) {
      for (let i = 0; i < 3; i++) { sweep(t + i * 0.36, 420, 880, 0.17, "square", 0.09); sweep(t + i * 0.36 + 0.18, 880, 420, 0.17, "square", 0.09); }
      [51, 50, 49, 48].forEach((n, i) => { brass([n, n + 6, n + 12], t + i * 0.27, 0.2, 0.2); timp(n - 12, t + i * 0.27, 0.5); });
      brass([47, 53, 56, 59], t + 1.12, 1, 0.26); crash(t + 1.12, 0.2); timp(35, t + 1.12, 0.6);
    },
    roundWon(t) { [[0, [67, 70, 75]], [0.16, [67, 70, 75]], [0.32, [70, 75, 79]]].forEach(([o, n]) => brass(n, t + o, 0.13, 0.18)); brass([75, 79, 82], t + 0.5, 0.8, 0.22); bass(39, t + 0.5, 0.9); crash(t + 0.5, 0.16); for (let i = 0; i < 14; i++) bell(87 + (i % 3) * 4, t + 0.5 + i * 0.055, 0.035, 0.15); },
    void(t) { bell(63, t, 0.12); bell(60, t + 0.2, 0.12); },
    swap(t) { noise(t, 0.25, 3000, 1, 0.4, "bandpass", 700); },
    undo(t) { sweep(t, 900, 300, 0.22, "triangle", 0.14); },
    lang(t) { bell(79, t, 0.06, 0.25); bell(84, t + 0.07, 0.06, 0.25); },
    timerStart(t) { bell(91, t, 0.2, 0.18); },
    tick(t) { const g = env(t, 0.001, 0.045, 0.22); osc("square", 1250, t, 0.05, g); out(g, true); },
    tock(t) { const g = env(t, 0.001, 0.07, 0.3); osc("square", 1700, t, 0.07, g); out(g, true); },
    timeout(t) { for (let i = 0; i < 3; i++) { const g = env(t + i * 0.17, 0.004, 0.13, 0.2); osc("square", 740, t + i * 0.17, 0.13, g); osc("square", 587, t + i * 0.17, 0.13, g); out(g); } },
    finalIntro(t) {
      roll(36, t, 1.1, 0.55);
      [[0, [60, 64, 67]], [0.3, [62, 65, 70]], [0.6, [64, 67, 72]], [0.9, [65, 70, 74]]].forEach(([o, n]) => { brass(n, t + 1.1 + o, 0.26, 0.22); snare(t + 1.1 + o, 0.14); });
      brass([67, 72, 76, 79, 84], t + 2.3, 1.8, 0.3); bass(36, t + 2.3, 1.8, 0.42); crash(t + 2.3, 0.28); timp(36, t + 2.3, 0.6);
      [84, 88, 91, 96].forEach((n, i) => bell(n, t + 2.3 + i * 0.12, 0.1));
    },
    finalReady(t) { bass(36, t, 0.8, 0.4); brass([60, 63, 67], t, 0.7, 0.14); },
    finalStart(t) { bell(84, t, 0.2, 0.3); bell(96, t + 0.02, 0.1, 0.3); timp(36, t); },
    finalAnswer(t) { bell(88, t, 0.12, 0.2); },
    pass(t) { sweep(t, 500, 700, 0.09, "triangle", 0.16); },
    duplicate(t) { for (const o of [0, 0.14]) { const g = env(t + o, 0.003, 0.1, 0.3); osc("square", 220, t + o, 0.1, g); osc("square", 311, t + o, 0.1, g); out(g, true); } },
    finalBoard(t) { SFX.duel(t); },
    finalText(t) { for (let i = 0; i < 7; i++) { const g = env(t + i * 0.04, 0.001, 0.03, 0.09); osc("square", 900 + i * 60, t + i * 0.04, 0.03, g); out(g, true); } },
    finalPoints(t, d) {
      const p = (d && d.points) || 0;
      if (!p) { SFX.wrong(t); return; }
      const n = Math.min(8, 2 + Math.floor(p / 7));
      for (let i = 0; i < n; i++) bell(72 + [0, 4, 7, 12, 16, 19, 24, 28][i], t + i * 0.06, 0.16, 0.5);
      if (d.reached) SFX.roundWon(t + 0.5);
    },
    winner(t, d) {
      const big = !d || d.won !== false;
      SFX.intro(t);
      if (!big) return;
      const T = t + 4.6;
      [[0, [63, 67, 70]], [0.22, [65, 68, 72]], [0.44, [67, 70, 75]], [0.66, [68, 72, 77]], [0.88, [70, 74, 79]]].forEach(([o, n]) => { brass(n, T + o, 0.2, 0.2); timp(39, T + o, 0.35); });
      brass([63, 70, 75, 79, 82, 87], T + 1.15, 2.4, 0.34); bass(39, T + 1.15, 2.4, 0.45); crash(T + 1.15, 0.3); roll(39, T + 1.15, 1.5, 0.35);
      for (let i = 0; i < 26; i++) bell(75 + [0, 4, 7, 12, 16, 19][i % 6], T + 1.15 + i * 0.09, 0.07, 0.6);
    },
  };

  // Wie lange die Bühne zwischen zwei Ereignissen derselben Aktion wartet (ms)
  const GAP = { wrong: 950, correct: 900 };
  function play(name, data, delay) {
    if (!SFX[name] || muted || !init()) return;
    if (ctx.state === "suspended") ctx.resume();
    SFX[name](ctx.currentTime + 0.02 + (delay || 0) / 1000, data);
  }
  function playFx(list) {
    let at = 0;
    for (const fx of list) {
      play(fx.type, fx, at);
      at += GAP[fx.type] || 0;
    }
    return at;
  }

  // Spannungsteppich: Punkteklau (Herzschlag) und Finale (Ostinato)
  const BEDS = {
    steal: { step: 0.86, note(t) { timp(31, t, 0.4); timp(31, t + 0.2, 0.24); bass(51, t, 0.7, 0.07); } },
    final: { step: 0.25, note(t, i) { bass([36, 36, 39, 36, 41, 36, 39, 34][i % 8], t, 0.2, 0.2); if (i % 2 === 0) hat(t, 0.045); if (i % 8 === 4) snare(t, 0.06); } },
  };
  function bed(name) {
    if (name === bedName) return;
    bedName = name;
    clearInterval(bedTimer);
    if (!name || !init()) return;
    const b = BEDS[name];
    let i = 0, next = ctx.currentTime + (name === "steal" ? 2.6 : 0.1);
    bedTimer = setInterval(() => {
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.3) {
        if (!muted) b.note(next, i);
        i++;
        next += b.step;
      }
    }, 100);
  }

  HH.sound = {
    SFX, GAP, play, playFx, bed,
    set(v, m) {
      volume = Math.max(0, Math.min(1, v));
      muted = !!m;
      if (ctx) apply();
    },
    unlock() { if (init() && ctx.state === "suspended") ctx.resume(); },
    get ctx() { return ctx; },
  };
})();
