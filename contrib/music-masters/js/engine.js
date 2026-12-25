/* Spielregeln als reine Funktionen: Songplan, Ablauf, Punkte, Auswertung. Kein DOM, kein Ton, keine Uhr. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const { titleKeys } = MM.text;
  const C = MM.catalog;

  const PTS = {
    title: 100,
    artist: 50,
    wrong: -50,
    cat: 150,
    steal: 100,
    bid: { 7: 100, 5: 150, 3: 200, 2: 300, 1: 500 },
    challenge: 100,
    duel: 150,
    blitz: 50,
    final: 100,
    finalAll: 500,
  };
  const BIDS = [7, 5, 3, 2, 1],
    FINAL_SONGS = 7,
    MAX_CLIP = 15;
  const ROUNDS = ["buzz", "category", "seconds", "challenge", "final"];
  const FORMATS = ["artist", "title", "decade", "year", "film", "duel", "blitz"];
  const COLLECT = ["decade", "year"];
  const PENALTY = ["buzz", "artist", "title", "film"];
  const COLORS = [
    "#ff5a5f",
    "#33b5ff",
    "#ffd23f",
    "#5ce08a",
    "#c77dff",
    "#ff9f45",
    "#ff7ac6",
    "#3fe0d0",
    "#b8e34a",
    "#e6ecff",
  ];

  const defaults = () => ({
    mix: { int: 55, de: 40, pl: 5 },
    decades: C.DECADES.slice(),
    genres: Object.keys(C.GENRES),
    diff: "normal",
    clip: 15,
    answer: 5,
    after: true,
    demo: true,
    rounds: {
      buzz: { on: true, n: 10 },
      category: { on: true, n: 1 },
      seconds: { on: true, n: 5 },
      challenge: {
        on: true,
        n: 2,
        blitz: 5,
        formats: {
          artist: true,
          title: true,
          decade: true,
          year: true,
          film: true,
          duel: true,
          blitz: true,
        },
      },
      final: { on: true, k: 3, time: 30 },
    },
  });

  // ---- Zufall mit Startwert, damit Partien nachvollziehbar sind ------------
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rnd) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---- Songplan -------------------------------------------------------------
  const hasYear = (s) => s.year >= 1960,
    hasArtist = (s) => !s.trad && !!s.artist;
  // Bei „Titel gesucht“ steht der Interpret auf der Leinwand; er darf den Titel nicht enthalten (Dschinghis Khan)
  const tellsNothing = (s) =>
    hasArtist(s) && !titleKeys(s).some((k) => MM.text.squeeze(s.artist).includes(k));
  const FIT = {
    film: (s) => !!s.film,
    decade: hasYear,
    year: hasYear,
    artist: hasArtist,
    title: tellsNothing,
  };
  const activeRounds = (cfg) =>
    ROUNDS.filter(
      (r) =>
        cfg.rounds[r].on &&
        (r !== "challenge" || FORMATS.some((f) => cfg.rounds.challenge.formats[f]))
    );
  const finalists = (cfg, players) => Math.min(cfg.rounds.final.k, players);
  const boardsFor = (turns, size) => Math.ceil(turns / Math.max(1, size - 1));
  function challengeItems(cfg, players) {
    const c = cfg.rounds.challenge,
      out = [];
    if (!c.on) return out;
    for (const f of FORMATS) {
      if (!c.formats[f]) continue;
      const n = f === "duel" ? Math.ceil(players / 2) : f === "blitz" ? c.blitz : c.n;
      for (let i = 0; i < n; i++) out.push({ f, i, of: n });
    }
    return out;
  }
  // Wie viele Songs braucht diese Partie?
  function need(cfg, players) {
    const r = cfg.rounds,
      out = { buzz: 0, category: 0, seconds: 0, challenge: 0, final: 0 };
    if (r.buzz.on) out.buzz = r.buzz.n;
    if (r.category.on) out.category = boardsFor(players * r.category.n, 8) * 8;
    if (r.seconds.on) out.seconds = r.seconds.n;
    const items = challengeItems(cfg, players);
    out.challenge = items.length;
    if (r.final.on) out.final = FINAL_SONGS * finalists(cfg, players);
    out.film = items.filter((x) => x.f === "film").length;
    out.dated = items.filter((x) => COLLECT.includes(x.f)).length;
    out.total = out.buzz + out.category + out.seconds + out.challenge + out.final;
    return out;
  }

  /* Wählt Songs der Reihe nach so, dass Sprachanteile, Jahrzehnte, Richtungen und Interpreten ausgewogen bleiben,
     nie zwei Fassungen desselben Songs vorkommen und lange nicht Gespieltes Vorrang hat. */
  function picker(pool, cfg, history, rnd) {
    const keys = new Set(),
      used = new Set(),
      cnt = { lang: {}, dec: {}, gen: {}, art: {} };
    let n = 0;
    const inc = (o, k) => (o[k] = (o[k] || 0) + 1);
    const keyOf = new Map(pool.map((s) => [s.id, titleKeys(s)])),
      keysOf = (s) => keyOf.get(s.id);
    const times = Object.values(history || {}),
      newest = Math.max(0, ...times),
      oldest = Math.min(newest, ...times);
    const free = (s) => !used.has(s.id) && !keyOf.get(s.id).some((k) => keys.has(k));
    const artist = (s) => MM.text.squeeze(String(s.artist).split(/ feat\.| & |,/)[0]);
    function cost(s, o) {
      let c = rnd();
      const h = history && history[s.id];
      if (h) c += 4 + (newest > oldest ? (2 * (h - oldest)) / (newest - oldest) : 0);
      c += ((cnt.dec[C.decade(s)] || 0) / (n / 7 + 1)) * 1.3;
      c +=
        (s.genres.reduce((a, g) => a + (cnt.gen[g] || 0), 0) / s.genres.length / (n / 6 + 1)) * 0.9;
      c += (cnt.art[artist(s)] || 0) * 4;
      if (o.diff) c += Math.abs(s.diff - o.diff) * 6;
      else c += cfg.diff === "hard" ? (3 - s.diff) * 0.6 : (s.diff - 1) * 0.5;
      if (o.not && o.not.includes(C.decade(s))) c += 1.5;
      return c;
    }
    function take(filter, opt) {
      const o = opt || {},
        ok = pool.filter((s) => free(s) && (!filter || filter(s)));
      if (!ok.length) return null;
      const langs = Object.keys(cfg.mix)
        .filter((l) => cfg.mix[l] > 0)
        .sort(
          (a, b) =>
            (2 * (cnt.lang[a] || 0) + 1) / cfg.mix[a] - (2 * (cnt.lang[b] || 0) + 1) / cfg.mix[b]
        );
      let best = null;
      for (const l of langs) {
        let top = Infinity;
        for (const s of ok)
          if (C.pool(s) === l) {
            const c = cost(s, o);
            if (c < top) {
              top = c;
              best = s;
            }
          }
        if (best) break;
      }
      if (!best) return null;
      if (!o.peek) commit(best);
      return best;
    }
    function commit(s) {
      n++;
      used.add(s.id);
      keyOf.get(s.id).forEach((k) => keys.add(k));
      inc(cnt.lang, C.pool(s));
      inc(cnt.dec, C.decade(s));
      s.genres.forEach((g) => inc(cnt.gen, g));
      inc(cnt.art, artist(s));
    }
    return { take, commit, free, keysOf, left: () => pool.filter(free) };
  }

  function plan(cfg, players, songs, history, seed) {
    const pool = songs.filter((s) => C.allowed(s, cfg)),
      fail = (error, extra) =>
        Object.assign({ error, have: pool.length, need: need(cfg, players) }, extra);
    const rnd = rng(seed),
      pk = picker(pool, cfg, history, rnd),
      rounds = {};
    // Zuerst die Songs mit den engsten Bedingungen
    const items = challengeItems(cfg, players);
    for (const f of ["film", "year", "decade", "artist", "title", "duel", "blitz"])
      for (const it of items.filter((x) => x.f === f)) {
        const s = pk.take(FIT[f]);
        if (!s) return fail(FIT[f] && pk.left().length ? "format" : "songs", { format: f });
        it.s = s.id;
      }
    if (cfg.rounds.category.on) {
      const turns = players * cfg.rounds.category.n;
      let boards = null;
      for (let size = 8; size >= 3 && !boards; size--)
        boards = tryBoards(pk, rnd, turns, size, pool);
      if (!boards) return fail("categories");
      rounds.category = { type: "category", turns, boards };
      boards.flat().forEach((x) => pk.commit(pool.find((s) => s.id === x.s)));
    }
    if (cfg.rounds.final.on) {
      const k = finalists(cfg, players),
        sets = Array.from({ length: k }, () => []);
      for (let i = 0; i < FINAL_SONGS; i++) {
        let diff = 0;
        for (const set of i % 2 ? sets.slice().reverse() : sets) {
          const s = pk.take(null, { diff, not: set.map((x) => x.dec) });
          if (!s) return fail("songs");
          diff = diff || s.diff;
          set.push({ s: s.id, dec: C.decade(s) });
        }
      }
      rounds.final = {
        type: "final",
        sets: sets.map((set) => set.map((x) => x.s)),
        time: cfg.rounds.final.time,
      };
    }
    for (const r of ["buzz", "seconds"]) {
      if (!cfg.rounds[r].on) continue;
      const got = [];
      for (let i = 0; i < cfg.rounds[r].n; i++) {
        const s = pk.take();
        if (!s) return fail("songs");
        got.push({ f: r, s: s.id, i, of: cfg.rounds[r].n });
      }
      rounds[r] = { type: r, items: shuffle(got, rnd).map((x, i) => Object.assign(x, { i })) };
    }
    if (items.length) rounds.challenge = { type: "challenge", items };
    const spare = [];
    while (spare.length < 14) {
      const s = pk.take();
      if (!s) break;
      spare.push(s.id);
    }
    return { rounds: activeRounds(cfg).map((r) => rounds[r]), spare };
  }
  function tryBoards(pk, rnd, turns, size, pool) {
    const boards = [],
      taken = new Set(),
      last = {};
    const keys = new Set();
    const ok = (s) => pk.free(s) && !taken.has(s.id) && !pk.keysOf(s).some((k) => keys.has(k));
    for (let b = 0; b < boardsFor(turns, size); b++) {
      const free = pool.filter(ok);
      // Bekannte Kategorien zuerst, bereits gezeigte später, seltene vor häufigen besetzen
      const cands = C.CATS.map((c, i) => ({
        c,
        n: free.filter(c.test).length,
        w: i * 0.35 + rnd() * 4 + (last[c.id] || 0) * 6,
      }))
        .filter((x) => x.n > 0)
        .sort((x, y) => x.w - y.w);
      const board = [];
      for (const { c } of cands
        .slice(0, size + 6)
        .sort(
          (x, y) =>
            (cands.indexOf(x) < size ? 0 : 1) - (cands.indexOf(y) < size ? 0 : 1) || x.n - y.n
        )) {
        if (board.length === size) break;
        const s = pk.take((x) => ok(x) && c.test(x), { peek: true });
        if (!s) continue;
        taken.add(s.id);
        pk.keysOf(s).forEach((k) => keys.add(k));
        last[c.id] = (last[c.id] || 0) + 1;
        board.push({ c: c.id, s: s.id });
      }
      if (board.length < size) return null;
      boards.push(shuffle(board, rnd));
    }
    return boards;
  }

  /* Kürzt eine Partie schrittweise, bis der vorhandene Bestand reicht. Liefert die angepasste Einstellung oder null. */
  function fit(cfg, players, songs, history, seed) {
    const c = JSON.parse(JSON.stringify(cfg)),
      r = c.rounds,
      ch = r.challenge;
    const works = () => {
      const p = plan(c, players, songs, history, seed);
      return p.error ? p : null;
    };
    const steps = [
      () => ch.n > 1 && ch.n--,
      () => r.buzz.n > 8 && (r.buzz.n = 8),
      () => r.category.n > 1 && r.category.n--,
      () => r.seconds.n > 3 && (r.seconds.n = 3),
      () => ch.blitz > 4 && (ch.blitz = 4),
      () => r.buzz.n > 5 && r.buzz.n--,
      () => r.final.k > 2 && r.final.k--,
      () => ch.formats.blitz && !(ch.formats.blitz = false),
      () => ch.formats.duel && !(ch.formats.duel = false),
      () => r.buzz.n > 3 && r.buzz.n--,
      () => r.seconds.n > 1 && r.seconds.n--,
      () => ch.on && !(ch.on = false),
      () => r.category.on && !(r.category.on = false),
      () => r.seconds.on && !(r.seconds.on = false),
      () => r.final.on && r.buzz.on && !(r.final.on = false),
      () => r.buzz.n > 1 && r.buzz.n--,
    ];
    for (let guard = 0; guard < 80; guard++) {
      const bad = works();
      if (!bad) return c;
      if (bad.error === "format") {
        ch.formats[bad.format] = false;
        if (!FORMATS.some((f) => ch.formats[f])) ch.on = false;
        continue;
      }
      if (bad.error === "categories") {
        r.category.on = false;
        continue;
      }
      const step = steps.find((s) => s());
      if (!step) return null;
    }
    return null;
  }

  // ---- Partie anlegen --------------------------------------------------------
  function create({ cfg, players, songs, history, seed, now }) {
    const p = plan(cfg, players.length, songs, history, seed);
    if (p.error) return p;
    const s = {
      v: 1,
      id: "g" + (now || 0).toString(36) + seed.toString(36),
      seed,
      started: now || 0,
      cfg: JSON.parse(JSON.stringify(cfg)),
      players: players.map((x, i) => ({
        id: "p" + (i + 1),
        name: x.name,
        color: x.color,
        lang: x.lang,
        score: 0,
      })),
      rounds: p.rounds,
      spare: p.spare,
      no: {},
      ri: -1,
      qi: 0,
      phase: "title",
      q: null,
      board: null,
      fin: null,
      tie: {},
      tieFor: null,
      duels: {},
      music: { s: null, st: "stop", pos: 0, at: 0, len: 0, loop: false, free: false },
      timer: null,
      heard: [],
      log: [],
      places: [],
      sel: null,
      fx: [],
      fxn: 0,
    };
    let no = 0;
    for (const id of planIds(s)) s.no[id] = ++no;
    return s;
  }
  function planIds(s) {
    const out = [];
    for (const r of s.rounds)
      out.push(
        ...(r.items
          ? r.items.map((x) => x.s)
          : r.boards
            ? r.boards.flat().map((x) => x.s)
            : r.sets.flat())
      );
    return out.concat(s.spare);
  }

  // ---- Hilfen ------------------------------------------------------------------
  const player = (s, id) => s.players.find((p) => p.id === id);
  const round = (s) => s.rounds[s.ri] || null;
  function ranking(s) {
    const idx = new Map(s.players.map((p, i) => [p.id, i]));
    const list = s.players
      .map((p) => ({ id: p.id, score: p.score, tie: s.tie[p.id] || 0 }))
      .sort((a, b) => b.score - a.score || b.tie - a.tie || idx.get(a.id) - idx.get(b.id));
    list.forEach((x, i) => {
      const y = list[i - 1];
      x.place = y && y.score === x.score && y.tie === x.tie ? y.place : i + 1;
    });
    return list;
  }
  const places = (s) => Object.fromEntries(ranking(s).map((x) => [x.id, x.place]));
  function fx(s, type, data) {
    s.fx.push(Object.assign({ n: ++s.fxn, type }, data));
  }
  function score(s, p, d) {
    if (!d) return;
    player(s, p).score += d;
    fx(s, d > 0 ? "gain" : "loss", { p, d });
  }
  const musicPos = (m, now) =>
    m.st === "play"
      ? Math.min(m.loop ? Infinity : m.len, m.pos + Math.max(0, now - m.at) / 1000)
      : m.pos;
  const timeLeft = (t, now) =>
    !t ? 0 : t.run ? Math.max(0, t.left - (now - t.at) / 1000) : t.left;
  function mSet(s, id, len, loop) {
    s.music = { s: id, st: "stop", pos: 0, at: 0, len, loop: !!loop, free: false };
  }
  function mPlay(s, now) {
    const m = s.music;
    if (!m.s) return;
    if (m.st === "done" || (!m.loop && m.pos >= m.len - 0.05)) m.pos = 0;
    m.st = "play";
    m.at = now;
    if (!s.heard.includes(m.s)) s.heard.push(m.s);
  }
  function mPause(s, now) {
    const m = s.music;
    if (m.st === "play") {
      m.pos = musicPos(m, now);
      m.st = "pause";
    }
  }
  const mStop = (s) => {
    s.music.st = "stop";
    s.music.pos = 0;
  };
  const tStart = (s, sec, now) => {
    s.timer = { total: sec, left: sec, run: true, at: now };
  };
  const tPause = (s, now) => {
    if (s.timer && s.timer.run) {
      s.timer.left = timeLeft(s.timer, now);
      s.timer.run = false;
    }
  };
  const tRun = (s, now) => {
    if (s.timer && !s.timer.run && s.timer.left > 0) {
      s.timer.run = true;
      s.timer.at = now;
    }
  };
  const clipLen = (s, ctx, id) => {
    const x = ctx.song(id);
    return Math.min(MAX_CLIP, s.cfg.clip, (x && x.len) || MAX_CLIP);
  };

  // Hält Uhr und Musik an, etwa beim Laden oder Rückgängigmachen
  function freeze(s, now) {
    const c = JSON.parse(JSON.stringify(s));
    mPause(c, now);
    tPause(c, now);
    c.fx = [];
    return c;
  }
  function record(s, ctx, p, ok, pts, extra) {
    const x = ctx.song(s.q ? s.q.s : extra.s) || { genres: [], year: 0, lang: "xx" };
    s.log.push(
      Object.assign(
        {
          p,
          ok,
          pts,
          k: s.q ? s.q.kind : "final",
          r: s.ri,
          dec: C.decade(x),
          g: x.genres,
          pool: C.pool(x),
          demo: !!x.demo,
        },
        extra
      )
    );
  }

  // ---- Fragen -----------------------------------------------------------------
  function setQ(s, ctx, kind, id, extra) {
    s.q = Object.assign(
      {
        kind,
        s: id,
        i: 0,
        of: 1,
        locked: [],
        who: null,
        solo: null,
        steal: false,
        eligible: null,
        bids: {},
        queue: [],
        guesses: {},
        cat: null,
        winner: null,
        gained: {},
        artistOk: false,
        over: false,
        late: false,
      },
      extra
    );
    s.sel = null;
    s.timer = null;
    mSet(s, id, kind === "blitz" ? 5 : clipLen(s, ctx, id));
  }
  const inPlay = (s, p) =>
    !s.q.locked.includes(p) &&
    (!s.q.eligible || s.q.eligible.includes(p)) &&
    (!s.q.solo || s.q.solo === p);
  const openPlayers = (s) => s.players.filter((p) => inPlay(s, p.id)).map((p) => p.id);
  const canBuzz = (s, p) =>
    s.phase === "play" && !COLLECT.includes(s.q.kind) && s.q.kind !== "seconds" && inPlay(s, p);
  const rotated = (s, start) =>
    s.players.map((_, i) => s.players[(start + i) % s.players.length].id);

  function enterRound(s, ctx) {
    s.ri++;
    s.qi = 0;
    s.q = null;
    s.board = null;
    mSet(s, null, 0);
    s.timer = null;
    const r = round(s);
    if (!r) return finish(s, ctx);
    if (r.type === "final") return qualify(s, ctx);
    s.phase = "intro";
    fx(s, "round", { type: r.type });
  }
  function beginItem(s, ctx) {
    const r = round(s);
    if (r.type === "category") {
      const per = r.boards[0].length - 1 || 1,
        bi = Math.floor(s.qi / per);
      if (!s.board || s.board.bi !== bi) s.board = { bi, used: [] };
      s.q = null;
      s.turn = s.players[s.qi % s.players.length].id;
      s.phase = "board";
      mSet(s, null, 0);
      fx(s, "board");
      return;
    }
    const it = r.items[s.qi];
    if (r.type === "challenge" && it.i === 0 && s.fmt !== it.f) {
      s.fmt = it.f;
      s.q = null;
      mSet(s, null, 0);
      s.phase = "format";
      fx(s, "format", { f: it.f });
      return;
    }
    startItem(s, ctx, it);
  }
  function startItem(s, ctx, it) {
    setQ(s, ctx, it.f, it.s, { i: it.i, of: it.of });
    s.phase = "ready";
    if (it.f === "seconds") s.phase = "bid";
    if (it.f === "duel") {
      s.q.pair = suggestPair(s);
      s.phase = "pair";
    }
    fx(s, "question", { kind: it.f });
  }
  // Wer am seltensten im Duell stand, kommt zuerst dran; Gegner möglichst auf ähnlichem Rang
  function suggestPair(s) {
    const pl = places(s),
      by = s.players
        .map((p) => p.id)
        .sort((a, b) => (s.duels[a] || 0) - (s.duels[b] || 0) || pl[a] - pl[b]);
    const a = by[0],
      least = s.duels[by[1]] || 0;
    const b = by
      .slice(1)
      .filter((x) => (s.duels[x] || 0) === least)
      .sort((x, y) => Math.abs(pl[x] - pl[a]) - Math.abs(pl[y] - pl[a]))[0];
    return [a, b];
  }
  function reveal(s, ctx, now) {
    s.phase = "reveal";
    s.timer = null;
    s.sel = null;
    s.places.push(places(s));
    const m = s.music,
      x = ctx.song(m.s),
      max = (x && x.avail) || 40;
    if (m.s) {
      const from = musicPos(m, now);
      Object.assign(m, {
        len: Math.max(max, 1),
        free: true,
        pos: from >= max - 2 ? 0 : from,
        st: "pause",
      });
      if (s.cfg.after && s.q.kind !== "blitz") mPlay(s, now);
    }
    fx(s, "reveal", { ok: !!s.q.winner || Object.values(s.q.gained).some((d) => d > 0) });
  }
  function goOn(s, ctx, now) {
    // Nach falscher oder fehlender Antwort: weiterspielen oder auflösen
    s.q.who = null;
    s.timer = null;
    if (!openPlayers(s).length) return reveal(s, ctx, now);
    s.phase = "play";
    mPlay(s, now);
  }
  function nextBidder(s, ctx, now) {
    const next = s.q.queue.find((p) => !s.q.locked.includes(p));
    s.timer = null;
    if (!next) {
      s.q.who = null;
      return reveal(s, ctx, now);
    }
    s.q.who = next;
    s.phase = "bidshow";
    mSet(s, s.q.s, s.q.bids[next]);
    fx(s, "bidwin", { p: next, v: s.q.bids[next] });
  }
  function advance(s, ctx) {
    const q = s.q,
      r = round(s);
    if (q && q.kind === "tie") return afterTie(s, ctx);
    s.qi++;
    const n = r.type === "category" ? r.turns : r.items.length;
    if (s.qi < n) return beginItem(s, ctx);
    s.q = null;
    s.board = null;
    mSet(s, null, 0);
    s.phase = "standings";
    fx(s, "standings");
  }
  function takeSpare(s, ctx, pred) {
    const i = s.spare.findIndex((id) => {
      const x = ctx.song(id);
      return x && !s.heard.includes(id) && (!pred || pred(x));
    });
    return i < 0 ? null : s.spare.splice(i, 1)[0];
  }

  // ---- Gleichstand -------------------------------------------------------------
  function askTie(s, ctx, purpose, ids) {
    s.tieFor = { purpose, ids };
    const id = takeSpare(s, ctx);
    if (!id) {
      s.q = null;
      mSet(s, null, 0);
      s.timer = null;
      s.phase = "lot";
      fx(s, "tie");
      return;
    }
    setQ(s, ctx, "tie", id, { eligible: ids.slice() });
    s.phase = "ready";
    fx(s, "tie", { ids });
  }
  const winTie = (s, p) => {
    s.tie[p] = 1000 - Object.keys(s.tie).length;
  };
  function afterTie(s, ctx) {
    const { purpose, ids } = s.tieFor;
    if (!s.q.winner) return askTie(s, ctx, purpose, ids);
    s.tieFor = null;
    s.q = null;
    mSet(s, null, 0);
    return purpose === "final" ? qualify(s, ctx) : finish(s, ctx);
  }
  const level = (s, a) =>
    s.players.filter((p) => p.score === a.score && (s.tie[p.id] || 0) === a.tie).map((p) => p.id);
  function qualify(s, ctx) {
    const r = round(s),
      k = r.sets.length,
      list = ranking(s);
    if (list.length > k && list[k - 1].score === list[k].score && list[k - 1].tie === list[k].tie)
      return askTie(s, ctx, "final", level(s, list[k]));
    const ids = list
      .slice(0, k)
      .map((x) => x.id)
      .reverse(); // der Führende spielt zuletzt
    s.fin = {
      order: ids,
      fi: 0,
      runs: ids.map((p, i) => ({
        p,
        slots: r.sets[i].map((id) => ({ s: id, st: "open" })),
        cur: -1,
        pts: 0,
        bonus: 0,
      })),
    };
    s.q = null;
    s.tie = {};
    s.phase = "finalists";
    fx(s, "finalIntro");
  }
  function finish(s, ctx) {
    const list = ranking(s);
    if (list.length > 1 && list[0].score === list[1].score && list[0].tie === list[1].tie)
      return askTie(s, ctx, "win", level(s, list[0]));
    s.q = null;
    s.timer = null;
    mSet(s, null, 0);
    s.phase = "winner";
    s.places.push(places(s));
    fx(s, "winner");
  }

  // ---- Finale -------------------------------------------------------------------
  const run = (s) => (s.fin ? s.fin.runs[s.fin.fi] : null);
  function readyFinalist(s) {
    s.phase = "fready";
    const r = run(s);
    r.cur = 0;
    mSet(s, r.slots[0].s, 45, true);
    s.timer = { total: round(s).time, left: round(s).time, run: false, at: 0 };
    fx(s, "finalReady", { p: r.p });
  }
  function nextSlot(s, now) {
    const r = run(s),
      n = r.slots.length,
      open = (st) => {
        for (let i = 1; i <= n; i++) {
          const k = (r.cur + i) % n;
          if (r.slots[k].st === st) return k;
        }
        return -1;
      };
    // Erst alle neuen Songs, danach die übersprungenen
    let k = open("open");
    if (k < 0) k = open("skip");
    if (k < 0) return endRun(s, now);
    r.cur = k;
    mSet(s, r.slots[k].s, 45, true);
    mPlay(s, now);
    tRun(s, now);
  }
  function endRun(s, now) {
    tPause(s, now);
    mPause(s, now);
    s.phase = "fdone";
    s.places.push(places(s));
    fx(s, "finalDone", { p: run(s).p, all: run(s).bonus > 0 });
  }
  function judgeFinal(s, ctx, ok, now) {
    const r = run(s),
      slot = r.slots[r.cur];
    if (!slot || slot.st === "ok" || slot.st === "bad") return false;
    slot.st = ok ? "ok" : "bad";
    record(s, ctx, r.p, !!ok, ok ? PTS.final : 0, { s: slot.s, k: "final" });
    fx(s, ok ? "right" : "wrong", { p: r.p, fast: true });
    if (ok) {
      r.pts += PTS.final;
      score(s, r.p, PTS.final);
    }
    if (r.slots.every((x) => x.st === "ok") && !r.bonus) {
      r.bonus = PTS.finalAll;
      score(s, r.p, PTS.finalAll);
      fx(s, "bonus", { p: r.p });
    }
    return true;
  }

  // ---- Wertung ---------------------------------------------------------------------
  function award(s, ctx, p, ok, artist, now) {
    const q = s.q,
      kind = q.kind,
      m = s.music;
    const ms =
      kind === "seconds" || kind === "category"
        ? null
        : Math.round((q.at != null ? q.at : musicPos(m, now)) * 1000);
    if (ok) {
      let d = PTS.challenge;
      if (kind === "buzz") d = PTS.title;
      else if (kind === "category") d = q.steal ? PTS.steal : PTS.cat;
      else if (kind === "seconds") d = PTS.bid[q.bids[p]];
      else if (kind === "duel") d = PTS.duel;
      else if (kind === "blitz") d = PTS.blitz;
      else if (kind === "tie") d = 0;
      if (artist && kind === "buzz") {
        d += PTS.artist;
        q.artistOk = true;
      }
      q.winner = p;
      q.gained[p] = (q.gained[p] || 0) + d;
      record(s, ctx, p, true, d, { ms, bid: q.bids[p] });
      fx(s, "right", { p, fast: kind === "blitz" });
      score(s, p, d);
      if (kind === "tie") winTie(s, p);
      return reveal(s, ctx, now);
    }
    q.locked.push(p);
    const wrong = ok === false,
      d = wrong && PENALTY.includes(kind) ? PTS.wrong : 0;
    if (wrong || kind === "category" || kind === "seconds")
      record(s, ctx, p, false, d, { bid: q.bids[p] });
    if (d) q.gained[p] = (q.gained[p] || 0) + d;
    fx(s, wrong ? "wrong" : "noanswer", { p });
    score(s, p, d);
    if (kind === "seconds") return nextBidder(s, ctx, now);
    if (kind === "category" && !q.steal) {
      q.solo = null;
      q.steal = true;
      fx(s, "steal");
    }
    goOn(s, ctx, now);
  }
  function closeGuesses(s, ctx, now) {
    const q = s.q,
      x = ctx.song(q.s),
      entries = Object.entries(q.guesses);
    let hit = () => false;
    if (q.kind === "decade") hit = (v) => v === C.decade(x);
    else if (entries.length) {
      const best = Math.min(...entries.map(([, v]) => Math.abs(v - x.year)));
      hit = (v) => Math.abs(v - x.year) === best;
    }
    for (const [p, v] of entries) {
      const ok = hit(v),
        d = ok ? PTS.challenge : 0;
      record(s, ctx, p, ok, d, {});
      if (ok) {
        q.gained[p] = d;
        score(s, p, d);
      }
    }
    fx(s, Object.keys(q.gained).length ? "right" : "wrong", {});
    reveal(s, ctx, now);
  }

  // ---- Aktionen ----------------------------------------------------------------------
  const ACTIONS = {
    next(s, a, ctx, now) {
      switch (s.phase) {
        case "title":
        case "standings":
          return enterRound(s, ctx);
        case "intro":
          return beginItem(s, ctx);
        case "format":
          return startItem(s, ctx, round(s).items[s.qi]);
        case "ready":
        case "bidshow":
        case "fready":
          return ACTIONS.play(s, a, ctx, now);
        case "pair":
          s.q.eligible = s.q.pair.slice();
          s.q.pair.forEach((p) => (s.duels[p] = (s.duels[p] || 0) + 1));
          s.phase = "ready";
          fx(s, "duel");
          return;
        case "bid":
          return ACTIONS.closeBids(s, a, ctx, now);
        case "play":
          if (s.q.kind === "seconds") return false;
          return COLLECT.includes(s.q.kind) ? closeGuesses(s, ctx, now) : reveal(s, ctx, now);
        case "reveal":
          return advance(s, ctx);
        case "lot":
          return ACTIONS.lot(s, a, ctx);
        case "finalists":
          s.fin.fi = 0;
          return readyFinalist(s);
        case "fdone":
          if (++s.fin.fi < s.fin.runs.length) return readyFinalist(s);
          s.fin.fi--;
          return finish(s, ctx);
        case "winner":
          s.phase = "awards";
          return;
        case "awards":
          s.phase = "stats";
          return;
        default:
          return false;
      }
    },
    // Leertaste: Musik starten oder anhalten
    play(s, a, ctx, now) {
      const m = s.music;
      if (["ready", "bidshow"].includes(s.phase)) {
        s.phase = "play";
        mPlay(s, now);
        fx(s, "play");
        return;
      }
      if (s.phase === "fready") {
        s.phase = "frun";
        mPlay(s, now);
        tRun(s, now);
        fx(s, "finalStart");
        return;
      }
      if (s.phase === "frun") {
        if (s.timer.run) {
          tPause(s, now);
          mPause(s, now);
        } else {
          mPlay(s, now);
          tRun(s, now);
        }
        return;
      }
      if (
        s.phase === "reveal" ||
        (s.phase === "play" && (s.q.kind !== "seconds" || m.st !== "done"))
      ) {
        if (m.st === "play") mPause(s, now);
        else mPlay(s, now);
        return;
      }
      return false;
    },
    musicEnd(s, a, ctx, now) {
      const m = s.music;
      if (m.st !== "play" || m.loop) return false;
      m.st = "done";
      m.pos = m.len;
      if (s.phase === "play" && s.q.kind === "seconds") {
        s.phase = "answer";
        s.q.at = m.len;
        tStart(s, s.cfg.answer, now);
        fx(s, "answer", { p: s.q.who });
      }
    },
    buzz(s, a, ctx, now) {
      if (s.phase === "play" && s.q.kind === "seconds" && s.q.who === a.p) {
        mPause(s, now);
        s.phase = "answer";
        tStart(s, s.cfg.answer, now);
        fx(s, "answer", { p: a.p });
        return;
      }
      if (!canBuzz(s, a.p)) return false;
      s.q.at = musicPos(s.music, now);
      mPause(s, now);
      s.q.who = a.p;
      s.q.late = false;
      s.phase = "answer";
      tStart(s, s.cfg.answer, now);
      fx(s, "buzz", { p: a.p });
    },
    // ok: true richtig, false falsch, null keine Antwort
    judge(s, a, ctx, now) {
      if (s.phase === "frun") {
        if (a.ok === null) return false;
        if (!judgeFinal(s, ctx, a.ok, now)) return false;
        return nextSlot(s, now);
      }
      if (s.phase === "fdone" && a.ok === true && s.timer && s.timer.left <= 0) {
        const r = run(s);
        if (r.slots[r.cur].st !== "open" && r.slots[r.cur].st !== "skip") return false;
        return judgeFinal(s, ctx, true, now) ? undefined : false;
      }
      let p = s.phase === "answer" ? s.q.who : null;
      if (s.phase === "play") {
        p = s.q.kind === "seconds" ? s.q.who : s.q.solo;
        if (p) {
          s.q.at = musicPos(s.music, now);
          mPause(s, now);
        }
      }
      if (!p) return false;
      award(s, ctx, p, a.ok, a.artist, now);
    },
    // Nachträglicher Bonus für den Interpreten in Runde 1
    bonus(s, a, ctx, now) {
      if (s.phase === "answer" && s.q.kind === "buzz")
        return ACTIONS.judge(s, { ok: true, artist: true }, ctx, now);
      if (s.phase !== "reveal" || s.q.kind !== "buzz" || !s.q.winner || s.q.artistOk) return false;
      s.q.artistOk = true;
      s.q.gained[s.q.winner] += PTS.artist;
      fx(s, "right", { p: s.q.winner, fast: true });
      score(s, s.q.winner, PTS.artist);
      s.places[s.places.length - 1] = places(s);
    },
    adjust(s, a) {
      if (!player(s, a.p) || !Number.isFinite(a.d) || !a.d) return false;
      score(s, a.p, Math.round(a.d));
    },
    pickCat(s, a, ctx) {
      if (s.phase !== "board") return false;
      const tile = round(s).boards[s.board.bi][a.i];
      if (!tile || s.board.used.includes(a.i)) return false;
      s.board.used.push(a.i);
      setQ(s, ctx, "category", tile.s, {
        cat: tile.c,
        solo: s.turn,
        turn: s.turn,
        i: s.qi,
        of: round(s).turns,
      });
      s.phase = "ready";
      fx(s, "pick", { c: tile.c });
    },
    select(s, a) {
      s.sel = s.sel === a.p ? null : a.p;
    },
    bid(s, a) {
      if (s.phase !== "bid" || !player(s, a.p)) return false;
      if (a.v == null || s.q.bids[a.p] === a.v) delete s.q.bids[a.p];
      else if (BIDS.includes(a.v)) s.q.bids[a.p] = a.v;
      else return false;
      s.sel = null;
      fx(s, "bid", { p: a.p, v: a.v });
    },
    closeBids(s, a, ctx, now) {
      if (s.phase !== "bid") return false;
      const q = s.q,
        order = rotated(s, s.qi % s.players.length);
      q.queue = Object.keys(q.bids).sort(
        (x, y) => q.bids[x] - q.bids[y] || order.indexOf(x) - order.indexOf(y)
      );
      nextBidder(s, ctx, now);
    },
    guess(s, a) {
      if (!["ready", "play"].includes(s.phase) || !COLLECT.includes(s.q.kind) || !player(s, a.p))
        return false;
      if (a.v == null) delete s.q.guesses[a.p];
      else if (
        s.q.kind === "decade" ? C.DECADES.includes(a.v) && a.v >= 1960 : a.v >= 1900 && a.v <= 2100
      )
        s.q.guesses[a.p] = a.v;
      else return false;
      s.sel = null;
      fx(s, "guess", { p: a.p });
    },
    pair(s, a) {
      if (s.phase !== "pair" || a.a === a.b || !player(s, a.a) || !player(s, a.b)) return false;
      s.q.pair = [a.a, a.b];
    },
    reveal(s, a, ctx, now) {
      if (!["ready", "play", "answer", "bid", "bidshow"].includes(s.phase)) return false;
      if (COLLECT.includes(s.q.kind) && Object.keys(s.q.guesses).length)
        return closeGuesses(s, ctx, now);
      s.q.who = null;
      reveal(s, ctx, now);
    },
    skip(s, a, ctx, now) {
      if (s.phase === "frun") {
        const r = run(s),
          slot = r.slots[r.cur];
        if (slot.st === "open") slot.st = "skip";
        fx(s, "skip");
        return nextSlot(s, now);
      }
      if (!s.q || !["ready", "play", "answer", "bid", "bidshow", "pair"].includes(s.phase))
        return false;
      const q = s.q,
        cat = q.cat && C.cat(q.cat),
        pred = cat ? cat.test : FIT[q.kind];
      const id = takeSpare(s, ctx, pred);
      mSet(s, null, 0);
      fx(s, "skip");
      if (!id) {
        if (q.kind === "tie") return askTie(s, ctx, s.tieFor.purpose, s.tieFor.ids);
        return advance(s, ctx);
      }
      const phase =
        q.kind === "seconds" ? "bid" : q.kind === "duel" && s.phase === "pair" ? "pair" : "ready";
      setQ(s, ctx, q.kind, id, {
        i: q.i,
        of: q.of,
        cat: q.cat,
        turn: q.turn,
        solo: q.cat ? q.turn : null,
        eligible: q.eligible,
        pair: q.pair,
      });
      s.phase = phase;
    },
    timeUp(s, a, ctx, now) {
      if (!s.timer || timeLeft(s.timer, now) > 0.06) return false;
      s.timer.left = 0;
      s.timer.run = false;
      if (s.phase === "frun") {
        mPause(s, now);
        fx(s, "timeout");
        s.phase = "fdone";
        s.places.push(places(s));
        fx(s, "finalDone", { p: run(s).p });
        return;
      }
      if (s.phase === "answer") {
        s.q.over = true;
        fx(s, "timeout");
        return;
      }
    },
    timer(s, a, ctx, now) {
      if (!s.timer) return false;
      if (a.op === "toggle") {
        if (s.phase === "frun") return ACTIONS.play(s, a, ctx, now);
        if (s.timer.run) tPause(s, now);
        else tRun(s, now);
      } else if (a.op === "add") {
        const was = s.timer.run;
        s.timer.left = Math.max(0, timeLeft(s.timer, now) + a.d);
        s.timer.total = Math.max(s.timer.total, s.timer.left);
        s.timer.at = now;
        s.timer.run = was;
        if (s.q) s.q.over = false;
      } else if (a.op === "reset") {
        s.timer.left = s.timer.total;
        s.timer.at = now;
        if (s.q) s.q.over = false;
        if (s.phase === "answer") s.timer.run = true;
      }
    },
    lot(s, a, ctx) {
      if (!s.tieFor) return false;
      const ids = s.tieFor.ids,
        p = ids[Math.floor(rng(s.seed + s.fxn)() * ids.length)],
        purpose = s.tieFor.purpose;
      winTie(s, p);
      s.tieFor = null;
      s.q = null;
      fx(s, "lot", { p });
      if (purpose === "final") qualify(s, ctx);
      else finish(s, ctx);
    },
    // Fehlt beim Fortsetzen eine Datei, ersetzt ein Reservesong den Platz
    repair(s, a, ctx) {
      const gone = new Set(a.ids),
        swap = (o) => {
          if (gone.has(o.s)) {
            const id = takeSpare(s, ctx);
            if (id) o.s = id;
          }
        };
      s.spare = s.spare.filter((id) => !gone.has(id));
      s.rounds.forEach((r) => {
        if (r.items) r.items.forEach(swap);
        if (r.boards) r.boards.flat().forEach(swap);
        if (r.sets)
          r.sets = r.sets.map((set) =>
            set.map((id) => {
              const o = { s: id };
              swap(o);
              return o.s;
            })
          );
      });
      if (s.fin) s.fin.runs.forEach((r) => r.slots.filter((x) => x.st === "open").forEach(swap));
      if (s.q && gone.has(s.q.s) && s.phase !== "reveal") ACTIONS.skip(s, a, ctx, 0);
    },
  };

  function reduce(state, action, ctx) {
    const s = JSON.parse(JSON.stringify(state));
    s.fx = [];
    const f = ACTIONS[action.t];
    if (!f || f(s, action, ctx, ctx.now) === false) return state;
    return s;
  }

  // ---- Auswertung ------------------------------------------------------------------------
  function stats(s) {
    return s.players.map((p) => {
      const log = s.log.filter((x) => x.p === p.id),
        ok = log.filter((x) => x.ok),
        top = (f) => {
          const m = {};
          for (const x of log)
            for (const k of [].concat(f(x))) {
              m[k] = m[k] || { ok: 0, n: 0 };
              m[k].n++;
              if (x.ok) m[k].ok++;
            }
          const b = Object.entries(m)
            .filter(([, v]) => v.ok)
            .sort((a, c) => c[1].ok - a[1].ok || c[1].ok / c[1].n - a[1].ok / a[1].n)[0];
          return b ? { key: b[0], ok: b[1].ok, n: b[1].n } : null;
        };
      const times = ok.filter((x) => x.ms != null).map((x) => x.ms);
      return {
        id: p.id,
        ok: ok.length,
        n: log.length,
        rate: log.length ? ok.length / log.length : 0,
        dec: top((x) => (x.dec ? String(x.dec) : [])),
        gen: top((x) => x.g),
        fast: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
        fastN: times.length,
        count: (f) => ok.filter(f).length,
        bid: Math.min(99, ...ok.filter((x) => x.bid).map((x) => x.bid)),
        climb: (() => {
          const h = s.places.map((x) => x[p.id]).filter(Boolean);
          return h.length ? Math.max(...h) - h[h.length - 1] : 0;
        })(),
      };
    });
  }
  // Auszeichnungen; jeder bekommt mindestens eine
  function awards(s) {
    const st = stats(s),
      pl = places(s),
      out = [],
      given = new Set();
    const best = (key, val, min) => {
      const top = st
        .map((x) => ({ id: x.id, v: val(x) }))
        .filter((x) => x.v != null && x.v >= min)
        .sort(
          (a, b) =>
            b.v - a.v ||
            (given.has(a.id) ? 1 : 0) - (given.has(b.id) ? 1 : 0) ||
            pl[a.id] - pl[b.id]
        )[0];
      if (top) {
        out.push({ key, p: top.id, v: top.v });
        given.add(top.id);
      }
    };
    best("legend", (x) => (pl[x.id] === 1 ? 1 : null), 1);
    const quick = st
      .filter((x) => x.fast != null && x.fastN >= (st.some((y) => y.fastN >= 2) ? 2 : 1))
      .sort((a, b) => a.fast - b.fast)[0];
    if (quick) {
      out.push({ key: "fast", p: quick.id, v: Math.round(quick.fast / 100) / 10 });
      given.add(quick.id);
    }
    best("k80", (x) => x.count((l) => l.dec === 1980), 1);
    best("schlager", (x) => x.count((l) => l.g.includes("schlager")), 1);
    best("world", (x) => x.count((l) => l.pool === "int"), 1);
    best("comeback", (x) => x.climb, 2);
    best("gambler", (x) => (x.bid <= 7 ? 8 - x.bid : null), 5);
    best("polish", (x) => x.count((l) => l.pool === "pl"), 1);
    const named = new Set();
    for (const x of st)
      if (!given.has(x.id) && x.gen && !named.has(x.gen.key)) {
        out.push({ key: "expert", p: x.id, v: x.gen.ok, g: x.gen.key });
        given.add(x.id);
        named.add(x.gen.key);
      }
    for (const [key, val, min] of [
      ["sniper", (x) => (x.n >= 3 ? Math.round(x.rate * 100) : null), 50],
      ["brave", (x) => x.n, 1],
      ["fan", () => 1, 1],
    ])
      for (const x of st)
        if (!given.has(x.id)) {
          const v = val(x);
          if (v != null && v >= min) {
            out.push({ key, p: x.id, v });
            given.add(x.id);
          }
        }
    return out;
  }

  /* Alles, was die Leinwand wissen darf. Titel, Interpret, Datei und Song-ID des laufenden Songs stehen hier
     erst in der Auflösung; davor nur neutrale Hinweise. */
  function view(s, ctx) {
    const r = round(s),
      q = s.q,
      pl = places(s),
      info = (id) => {
        const x = ctx.song(id);
        return x
          ? { title: x.title, artist: x.artist, year: x.year, film: x.film || null }
          : { title: "–", artist: "", year: 0, film: null };
      };
    const v = {
      phase: s.phase,
      ri: s.ri,
      rounds: s.rounds.map((x) => x.type),
      type: r ? r.type : null,
      qi: s.qi,
      fx: s.fx,
      fxn: s.fxn,
      answer: s.cfg.answer,
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        lang: p.lang,
        score: p.score,
        place: pl[p.id],
      })),
      music: {
        st: s.music.st,
        pos: s.music.pos,
        at: s.music.at,
        len: s.music.len,
        loop: s.music.loop,
        free: s.music.free,
      },
      timer: s.timer,
    };
    if (r && r.type === "category") {
      v.turn = s.turn;
      v.turns = r.turns;
      if (s.phase === "board")
        v.board = r.boards[s.board.bi].map((x, i) => ({ c: x.c, used: s.board.used.includes(i) }));
    }
    if (s.phase === "format") v.format = { f: s.fmt, of: r.items[s.qi].of };
    if (q) {
      const x = ctx.song(q.s) || { genres: [] };
      v.q = {
        kind: q.kind,
        i: q.i,
        of: q.of,
        locked: q.locked,
        who: q.who,
        solo: q.solo,
        steal: q.steal,
        eligible: q.eligible,
        pair: q.pair,
        cat: q.cat,
        over: q.over,
        at: q.at,
      };
      if (q.kind === "seconds") {
        v.q.hint = { dec: C.decade(x), gen: x.genres[0] };
        v.q.bids = q.bids;
        v.q.queue = q.queue;
      }
      if (q.kind === "title") v.q.artist = x.artist;
      if (COLLECT.includes(q.kind)) v.q.in = Object.keys(q.guesses);
      if (s.phase === "reveal") {
        v.q.song = info(q.s);
        v.q.winner = q.winner;
        v.q.gained = q.gained;
        v.q.artistOk = q.artistOk;
        if (COLLECT.includes(q.kind)) v.q.guesses = q.guesses;
      }
    }
    if (s.phase === "lot" || (q && q.kind === "tie")) v.tie = s.tieFor;
    if (s.fin) {
      const f = run(s);
      v.fin = {
        order: s.fin.order,
        fi: s.fin.fi,
        time: r ? r.time : 30,
        results: s.fin.runs.map((x) => ({
          p: x.p,
          pts: x.pts + x.bonus,
          ok: x.slots.filter((y) => y.st === "ok").length,
        })),
        p: f.p,
        cur: f.cur,
        pts: f.pts,
        bonus: f.bonus,
        slots: f.slots.map((x) => ({ st: x.st })),
      };
      if (s.phase === "fdone")
        v.fin.slots = f.slots.map((x) => Object.assign({ st: x.st }, info(x.s)));
    }
    if (["winner", "awards", "stats"].includes(s.phase)) {
      v.stats = stats(s).map((x) => ({
        id: x.id,
        ok: x.ok,
        n: x.n,
        rate: x.rate,
        dec: x.dec,
        gen: x.gen,
      }));
      v.awards = awards(s);
    }
    return v;
  }

  // Nächste Songs in Spielreihenfolge, zum Vorladen und für die Vorschau
  function upcoming(s, n) {
    const out = [],
      add = (id) => {
        if (id && !out.includes(id)) out.push(id);
      };
    if (s.music.s) add(s.music.s);
    const r = round(s);
    if (s.fin && !["winner", "awards", "stats"].includes(s.phase)) {
      const f = run(s);
      f.slots.forEach((_, i) => {
        const x = f.slots[(Math.max(0, f.cur) + i) % f.slots.length];
        if (x.st === "open" || x.st === "skip") add(x.s);
      });
      const nx = s.fin.runs[s.fin.fi + (s.phase === "finalists" ? 0 : 1)];
      if (nx && s.phase !== "frun") nx.slots.forEach((x) => add(x.s));
      return out.slice(0, 9);
    }
    const items = (rr, from) => {
      if (rr.items) rr.items.slice(from).forEach((x) => add(x.s));
      else if (rr.boards)
        (rr.boards[from === 0 && rr !== r ? 0 : s.board ? s.board.bi : 0] || []).forEach((x, i) => {
          if (rr !== r || !s.board || !s.board.used.includes(i)) add(x.s);
        });
      else rr.sets[0].forEach(add);
    };
    if (r && r.type !== "final") items(r, s.qi + (s.q ? 1 : 0));
    if (out.length < n && s.rounds[s.ri + 1]) items(s.rounds[s.ri + 1], 0);
    if (s.q && s.q.kind === "tie") s.spare.slice(0, 2).forEach(add);
    return out.slice(0, n);
  }

  MM.engine = {
    PTS,
    BIDS,
    ROUNDS,
    FORMATS,
    COLLECT,
    COLORS,
    FINAL_SONGS,
    defaults,
    need,
    plan,
    fit,
    create,
    planIds,
    reduce,
    view,
    ranking,
    places,
    stats,
    awards,
    musicPos,
    timeLeft,
    freeze,
    canBuzz,
    inPlay,
    openPlayers,
    upcoming,
    round,
    run,
    player,
    rng,
    shuffle,
    activeRounds,
    finalists,
  };
})();
