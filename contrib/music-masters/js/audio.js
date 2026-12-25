/* Musikausschnitte: Dateien prüfen, vorladen, gleich laut und auf die Hundertstelsekunde genau abspielen. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const CLIP = 45,
    KEEP = 12,
    TARGET = 0.14; // Sekunden je Ausschnitt, Ausschnitte im Speicher, Ziel-Lautheit (RMS)
  let ctx = null,
    gain = null,
    analyser = null,
    bins = null,
    volume = 0.9,
    muted = false;
  const clips = new Map(),
    loading = new Map();
  let cur = null; // {id, at, src, g}

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: "interactive" });
    gain = ctx.createGain();
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 2;
    lim.ratio.value = 20;
    lim.attack.value = 0.002;
    lim.release.value = 0.12;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.72;
    bins = new Uint8Array(analyser.frequencyBinCount);
    lim.connect(analyser);
    lim.connect(gain).connect(ctx.destination);
    init.input = lim;
    apply();
    return ctx;
  }
  const apply = () =>
    gain && gain.gain.setTargetAtTime(muted ? 0 : volume * volume, ctx.currentTime, 0.015);
  const unlock = () => {
    init();
    if (ctx.state === "suspended") return ctx.resume().catch(() => {});
  };

  const decode = async (blob) => {
    init();
    // Eigener Kontext zum Dekodieren: funktioniert auch, bevor der Ton freigegeben ist
    const off = new OfflineAudioContext(2, 1, ctx.sampleRate);
    return off.decodeAudioData(await blob.arrayBuffer());
  };
  // Lautheit: Blöcke von 0,4 s, leise Stellen zählen nicht mit, Bass wird abgesenkt
  function loudness(buf, a, b) {
    const rate = buf.sampleRate,
      n = Math.floor(rate * 0.4),
      from = Math.floor(a * rate),
      to = Math.min(buf.length, Math.floor(b * rate)),
      ch = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
    const blocks = [];
    let peak = 0;
    for (let i = from; i + n / 2 < to; i += n) {
      let sum = 0,
        c = 0;
      for (const d of ch) {
        let lp = 0;
        for (let k = i; k < Math.min(to, i + n); k += 2) {
          const x = d[k];
          lp += (x - lp) * 0.02;
          const h = x - lp * 0.7;
          sum += h * h;
          c++;
          const p = x < 0 ? -x : x;
          if (p > peak) peak = p;
        }
      }
      blocks.push(Math.sqrt(sum / Math.max(1, c)));
    }
    if (!blocks.length) return { rms: 0, peak };
    const top = Math.max(...blocks),
      use = blocks.filter((x) => x > top * 0.25);
    return { rms: Math.sqrt(use.reduce((s, x) => s + x * x, 0) / use.length), peak };
  }
  // Ganzer Song: Probemusik entsteht aus Noten, alles andere kommt aus dem Browserspeicher
  async function source(song) {
    if (song.file.synth) {
      const data = await MM.synth.renderAsync(song, song.file.dur),
        buf = new AudioBuffer({
          length: data.length,
          numberOfChannels: 1,
          sampleRate: MM.synth.RATE,
        });
      buf.copyToChannel(data, 0);
      return buf;
    }
    const blob = await MM.store.audio.get(song.id);
    if (!blob) throw new Error("Datei fehlt");
    return decode(blob);
  }
  async function build(song) {
    const full = await source(song),
      rate = full.sampleRate,
      start = Math.min(song.file.start, Math.max(0, full.duration - 1)),
      a = Math.floor(start * rate),
      len = Math.min(full.length - a, CLIP * rate);
    // Nur den Ausschnitt behalten, der Rest des Songs wird sofort wieder freigegeben
    const buf = ctx.createBuffer(Math.min(2, full.numberOfChannels), len, rate);
    for (let c = 0; c < buf.numberOfChannels; c++)
      buf.copyToChannel(full.getChannelData(c).subarray(a, a + len), c);
    const l = loudness(buf, 0, Math.min(20, len / rate));
    return {
      key: keyOf(song),
      buf,
      gain: l.rms > 0.0005 ? Math.max(0.2, Math.min(6, TARGET / l.rms)) : 1,
      rms: l.rms,
    };
  }
  const keyOf = (song) => song.file.start + ":" + song.file.added;
  function load(id) {
    const song = MM.store.library.song(id);
    if (!song || !song.file) return Promise.reject(new Error("Datei fehlt"));
    const have = clips.get(id);
    if (have && have.key === keyOf(song)) {
      clips.delete(id);
      clips.set(id, have);
      return Promise.resolve(have);
    }
    if (loading.has(id)) return loading.get(id);
    const p = build(song)
      .then((c) => {
        clips.set(id, c);
        return c;
      })
      .finally(() => loading.delete(id));
    loading.set(id, p);
    return p;
  }
  // Der Reihe nach vorladen; was nicht mehr gebraucht wird, fliegt raus
  let wanted = [],
    busy = false;
  async function prepare(ids) {
    wanted = ids.slice(0, KEEP);
    if (busy) return;
    busy = true;
    try {
      for (
        let id;
        (id = wanted.find((x) => {
          const s = MM.store.library.song(x),
            c = clips.get(x);
          return s && s.file && !(c && c.key === keyOf(s)) && !(c && c.bad);
        }));
      ) {
        try {
          await load(id);
        } catch (e) {
          clips.set(id, { bad: true, key: "" });
        }
        for (const k of [...clips.keys()])
          if (clips.size > KEEP && !wanted.includes(k) && (!cur || cur.id !== k)) clips.delete(k);
      }
    } finally {
      busy = false;
    }
  }
  const ready = (id) => {
    const s = MM.store.library.song(id),
      c = clips.get(id);
    return !!(s && s.file && c && !c.bad && c.key === keyOf(s));
  };
  const broken = (id) => {
    const c = clips.get(id);
    return !!(c && c.bad);
  };

  function stop(fade) {
    if (!cur) return;
    const c = cur,
      t = ctx.currentTime,
      f = fade || 0.012;
    cur = null;
    c.g.gain.cancelScheduledValues(t);
    c.g.gain.setTargetAtTime(0, t, f / 3);
    try {
      c.src.stop(t + f * 2);
    } catch (e) {
      /* schon zu Ende */
    }
  }
  function start(id, clip, pos, o) {
    stop();
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      t = ctx.currentTime + 0.004,
      dur = clip.buf.duration;
    src.buffer = clip.buf;
    src.loop = !!o.loop;
    src.connect(g).connect(init.input);
    const fadeIn = o.soft ? 1.1 : 0.006;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(clip.gain, t + fadeIn);
    if (o.loop) src.start(t, pos % dur);
    else {
      const left = Math.max(0.01, Math.min(o.len, dur) - pos);
      g.gain.setValueAtTime(clip.gain, t + Math.max(fadeIn, left - 0.012));
      g.gain.linearRampToValueAtTime(0, t + Math.max(fadeIn + 0.001, left));
      src.start(t, pos, left + 0.01);
    }
    cur = { id, src, g, at: o.at, began: performance.now(), t };
    return cur;
  }
  // Gleicht die Wiedergabe an den Spielstand an
  let token = 0;
  async function sync(m, now) {
    if (!m || m.st !== "play") {
      token++;
      return stop(0.03);
    }
    if (cur && cur.id === m.s && cur.at === m.at) return;
    const mine = ++token;
    unlock();
    let clip = ready(m.s) ? clips.get(m.s) : null;
    if (!clip) {
      stop();
      try {
        clip = await load(m.s);
      } catch (e) {
        clips.set(m.s, { bad: true, key: "" });
        return;
      }
      if (mine !== token) return;
    }
    const pos = MM.engine.musicPos(m, now());
    if (!m.loop && pos >= m.len) return;
    start(m.s, clip, pos, { len: m.len, loop: m.loop, at: m.at, soft: m.free && m.pos > 0 });
  }
  // Vorschau in der Bibliothek
  let prev = null,
    prevToken = null;
  async function preview(blobOrId, start_, len, onEnd) {
    stopPreview();
    await unlock();
    const mine = (prevToken = {}),
      buf =
        blobOrId instanceof AudioBuffer
          ? blobOrId
          : typeof blobOrId === "string"
            ? await source(MM.store.library.song(blobOrId))
            : await decode(blobOrId);
    if (mine !== prevToken) return;
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      l = loudness(buf, start_, start_ + Math.min(20, len));
    src.buffer = buf;
    g.gain.value = l.rms > 0.0005 ? Math.max(0.2, Math.min(6, TARGET / l.rms)) : 1;
    src.connect(g).connect(init.input);
    src.start(ctx.currentTime + 0.01, start_, len);
    const me = (prev = { src, at: ctx.currentTime + 0.01, start: start_ });
    src.onended = () => {
      if (prev === me) {
        prev = null;
        if (onEnd) onEnd();
      }
    };
  }
  function stopPreview() {
    prevToken = null;
    if (prev) {
      const p = prev;
      prev = null;
      p.src.onended = null;
      try {
        p.src.stop();
      } catch (e) {
        /* schon zu Ende */
      }
    }
  }

  // Datei prüfen: Länge, Stille am Anfang, markante Stelle (dichtestes, lautes Stück im vorderen Teil)
  async function inspect(blob, buffer) {
    const buf = buffer || (await decode(blob)),
      rate = buf.sampleRate,
      d = buf.getChannelData(0),
      step = Math.floor(rate / 4),
      env = [];
    for (let i = 0; i < d.length; i += step) {
      let s = 0;
      for (let k = i; k < Math.min(d.length, i + step); k += 4) s += d[k] * d[k];
      env.push(Math.sqrt((s * 4) / step));
    }
    const max = Math.max(...env, 1e-9),
      first =
        Math.max(
          0,
          env.findIndex((x) => x > max * 0.06)
        ) / 4;
    let best = first,
      top = -1;
    const win = 60,
      last = Math.min(env.length - win, Math.floor(env.length * 0.66)),
      mean = env.reduce((a, b) => a + b, 0) / env.length;
    for (let i = Math.round(first * 4); i < last; i += 2) {
      let s = 0;
      for (let k = i; k < i + win; k++) s += env[k];
      const rise = env[i] - (env[Math.max(0, i - 3)] || 0); // Einsatz statt Mitten-hinein
      const v = s / win / mean + (rise / max) * 0.5 - (i / env.length) * 0.15;
      if (v > top) {
        top = v;
        best = i / 4;
      }
    }
    return {
      dur: buf.duration,
      first: Math.round(first * 100) / 100,
      best: Math.round(best * 100) / 100,
      buf,
    };
  }
  function peaks(buf, n) {
    const d = buf.getChannelData(0),
      out = new Float32Array(n),
      w = d.length / n;
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let k = Math.floor(i * w); k < (i + 1) * w; k += 8) m = Math.max(m, Math.abs(d[k]));
      out[i] = m;
    }
    return out;
  }
  // 24 Frequenzbänder von 0 bis 1 für Equalizer und LED-Wand
  function levels() {
    if (!analyser || !(cur || prev)) return null;
    analyser.getByteFrequencyData(bins);
    const out = [],
      hz = ctx.sampleRate / analyser.fftSize;
    for (let i = 0; i < 24; i++) {
      const a = Math.floor((45 * Math.pow(250, i / 24)) / hz),
        b = Math.max(a + 1, Math.floor((45 * Math.pow(250, (i + 1) / 24)) / hz));
      let m = 0;
      for (let k = a; k < b; k++) m = Math.max(m, bins[k] || 0);
      out.push(Math.min(1, Math.round((m / 255) ** 1.25 * (0.85 + i * 0.035) * 100) / 100));
    }
    return out;
  }
  MM.audio = {
    CLIP,
    init,
    unlock,
    prepare,
    ready,
    broken,
    load,
    sync,
    stop,
    preview,
    stopPreview,
    source,
    inspect,
    decode,
    peaks,
    loudness,
    levels,
    clips,
    set(v, m) {
      volume = Math.max(0, Math.min(1, v));
      muted = !!m;
      if (ctx) apply();
    },
    get previewPos() {
      return prev ? prev.start + Math.max(0, ctx.currentTime - prev.at) : null;
    },
    get playing() {
      return cur;
    },
    get ctx() {
      return ctx;
    },
    get output() {
      return gain;
    },
  };
})();
