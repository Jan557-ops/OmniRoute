/* Spielregeln als reine Zustandsmaschine: reduce(zustand, aktion, fragen) -> neuer Zustand.
   Kein DOM, keine Uhr, kein Zufall. Zeitstempel und Fragenauswahl kommen mit der Aktion.
   Unzulässige Aktionen geben denselben Zustand zurück, dadurch kann nichts doppelt gewertet werden. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});

  const MODES = {
    classic: { target: 300, rounds: 0, final: true },
    quick: { target: 0, rounds: 3, final: false },
    marathon: { target: 500, rounds: 0, final: true },
    custom: { target: 300, rounds: 0, final: true },
  };

  const DEFAULT_CONFIG = {
    mode: "classic",
    target: 300,
    rounds: 0, // 0 = bis zur Zielpunktzahl
    final: true,
    strikes: 3,
    answerTime: 5, // 0 = ohne Zeitlimit
    stealTime: 20,
    multipliers: [1, 1, 1, 2, 2, 3], // letzter Wert gilt für alle weiteren Runden
    finalTarget: 200,
    finalTimes: [15, 20],
    autoTimer: false,
    autoWrong: false,
    categories: [], // leer = alle
  };

  const DEFAULT_TEAMS = [
    { name: "Deutschland", lang: "de", color: "#f0b400", players: ["Spieler 1", "Spieler 2", "Spieler 3"] },
    { name: "Polen", lang: "pl", color: "#e5344b", players: ["Gracz 1", "Gracz 2", "Gracz 3"] },
  ];

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const other = (t) => 1 - t;

  function normalizeConfig(cfg) {
    const c = Object.assign({}, DEFAULT_CONFIG, cfg || {});
    const num = (v, min, max, d) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v))) : d);
    c.target = num(c.target, 0, 9999, 300);
    c.rounds = num(c.rounds, 0, 30, 0);
    if (!c.target && !c.rounds) c.rounds = 3;
    c.strikes = num(c.strikes, 1, 5, 3);
    c.answerTime = num(c.answerTime, 0, 120, 5);
    c.stealTime = num(c.stealTime, 0, 180, 20);
    c.finalTarget = num(c.finalTarget, 1, 999, 200);
    c.finalTimes = [num(c.finalTimes[0], 5, 180, 15), num(c.finalTimes[1], 5, 180, 20)];
    c.multipliers = c.multipliers.map((m) => num(m, 1, 9, 1));
    if (!c.multipliers.length) c.multipliers = [1];
    return c;
  }

  function create(config, teams, queue, finalQueue, id) {
    return {
      v: 1,
      id: id || "spiel",
      config: normalizeConfig(config),
      teams: teams.map((t, i) => ({
        name: t.name || DEFAULT_TEAMS[i].name,
        lang: t.lang === "pl" ? "pl" : "de",
        color: t.color || DEFAULT_TEAMS[i].color,
        players: (t.players.length ? t.players : ["1"]).slice(0, 6).map((n, k) => ({ id: "t" + i + "p" + k, name: String(n) })),
      })),
      scores: [0, 0],
      queue: queue.slice(), // Fragen-IDs in Spielreihenfolge
      finalQueue: finalQueue.slice(), // die ersten fünf werden gespielt, der Rest ist Reserve
      lang: "auto",
      phase: "opening",
      round: 0,
      qid: null,
      revealed: {}, // answerId -> {by: team|null, scored: bool}
      bank: 0,
      strikes: 0,
      active: null,
      turn: [0, 0],
      duel: null,
      result: null,
      timer: null,
      final: null,
      winner: null,
      log: [],
      fxn: 0,
      fx: [],
    };
  }

  const multiplier = (s, round) => {
    const m = s.config.multipliers;
    return m[Math.min(Math.max((round || s.round) - 1, 0), m.length - 1)];
  };
  const question = (s, qs) => (s.qid ? qs[s.qid] : null);
  const rankOf = (q, aid) => q.answers.findIndex((a) => a.id === aid);
  const hiddenIds = (s, q) => q.answers.filter((a) => !s.revealed[a.id]).map((a) => a.id);

  // ---- Uhr -------------------------------------------------------------
  const makeTimer = (sec, kind) => (sec > 0 ? { kind, total: sec * 1000, left: sec * 1000, since: null, expired: false } : null);
  function timerLeft(timer, now) {
    if (!timer) return 0;
    return Math.max(0, timer.since == null ? timer.left : timer.left - Math.max(0, now - timer.since));
  }
  function pauseTimer(s, now) {
    if (s.timer && s.timer.since != null) {
      s.timer.left = timerLeft(s.timer, now);
      s.timer.since = null;
    }
  }
  function armAnswerTimer(s, now) {
    s.timer = makeTimer(s.config.answerTime, "answer");
    if (s.timer && s.config.autoTimer) s.timer.since = now;
  }

  // ---- Hilfen für Übergänge ---------------------------------------------
  function duelPlayers(s) {
    const o = s.duel ? s.duel.offset : 0;
    return s.teams.map((t) => (s.round - 1 + o + t.players.length * 100) % t.players.length);
  }
  function currentPlayer(s) {
    if (s.phase === "duel" && s.duel.turn != null) return s.teams[s.duel.turn].players[duelPlayers(s)[s.duel.turn]] || null;
    if (s.phase === "play") return s.teams[s.active].players[s.turn[s.active]] || null;
    if (s.phase === "finalReady" || s.phase === "finalRun") return s.teams[s.final.team].players.find((p) => p.id === s.final.players[s.final.run]) || null;
    return null;
  }
  function advance(s) {
    const n = s.teams[s.active].players.length;
    s.turn[s.active] = (s.turn[s.active] + 1) % n;
  }
  function show(s, q, aid, team, scored) {
    const a = q.answers[rankOf(q, aid)];
    s.revealed[aid] = { by: team, scored };
    if (scored) s.bank += a.points;
    return a;
  }
  function finishRound(s, winner, reason) {
    const mult = multiplier(s);
    const amount = winner == null ? 0 : s.bank * mult;
    if (winner != null) s.scores[winner] += amount;
    s.result = { winner, amount, bank: s.bank, mult, reason };
    s.phase = "roundEnd";
    s.timer = null;
    s.log.push({ round: s.round, qid: s.qid, winner, amount, reason });
  }
  function winControl(s, team) {
    s.active = team;
    s.phase = "choice";
    s.timer = null;
    s.duel.winner = team;
  }
  function leader(s) {
    return s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
  }
  // Wer hat das Spiel nach dieser Runde entschieden? null = es geht weiter.
  function decided(s) {
    const c = s.config;
    const lead = leader(s);
    if (lead == null) return null;
    if (c.rounds && s.round >= c.rounds) return lead;
    if (c.target && s.scores[lead] >= c.target) return lead;
    return null;
  }
  function openRound(s) {
    s.round += 1;
    s.qid = s.queue[s.round - 1];
    s.phase = "roundIntro";
    s.revealed = {};
    s.bank = 0;
    s.strikes = 0;
    s.active = null;
    s.result = null;
    s.timer = null;
    s.duel = { offset: 0, first: null, turn: null, best: null, tries: [], winner: null };
  }
  function enterEnd(s, team, fx) {
    s.winner = team;
    if (s.config.final) {
      s.phase = "finalIntro";
      const p = s.teams[team].players;
      s.final = {
        team,
        players: [p[0].id, (p[1] || p[0]).id],
        qids: s.finalQueue.slice(0, 5),
        run: 0,
        cur: 0,
        runs: [[null, null, null, null, null], [null, null, null, null, null]],
        skipped: [],
        step: 0,
        showTop: false,
        won: null,
      };
      s.active = team;
      s.qid = null;
      fx("finalIntro");
    } else {
      s.phase = "winner";
      s.active = team;
      s.qid = null;
      fx("winner", { team, final: false });
    }
  }

  // ---- Finale -----------------------------------------------------------
  const REVEAL_STEPS = 20;
  function finalTotal(s, step) {
    if (!s.final) return 0;
    const n = step == null ? s.final.step : step;
    let sum = 0;
    for (let k = 0; k < n; k++) if (k % 2 === 1) sum += (s.final.runs[k < 10 ? 0 : 1][Math.floor((k % 10) / 2)] || { points: 0 }).points;
    return sum;
  }
  function nextOpen(s) {
    const run = s.final.runs[s.final.run];
    for (let k = 1; k <= 5; k++) {
      const i = (s.final.cur + k) % 5;
      if (!run[i]) return i;
    }
    return run[s.final.cur] ? null : s.final.cur;
  }
  const plain = (t) => (HH.search ? HH.search.normalize(t) : String(t).trim().toLowerCase());

  // ---- Reducer ----------------------------------------------------------
  const RULES = {
    NEXT_ROUND(s, a, qs, fx) {
      if (s.phase !== "opening" && s.phase !== "roundEnd") return false;
      if (s.phase === "roundEnd") {
        const w = decided(s);
        if (w != null) return enterEnd(s, w, fx);
      }
      if (!qs[s.queue[s.round]]) return false;
      openRound(s);
      const m = multiplier(s);
      fx("roundIntro", { round: s.round, mult: m });
    },
    SHOW_QUESTION(s, a, qs, fx) {
      if (s.phase !== "roundIntro") return false;
      s.phase = "duel";
      fx("duel");
    },
    BUZZ(s, a, qs, fx) {
      if (s.phase !== "duel" || s.duel.first != null) return false;
      s.duel.first = s.duel.turn = a.team;
      armAnswerTimer(s, a.now);
      fx("buzz", { team: a.team });
    },
    REVEAL(s, a, qs, fx) {
      const q = question(s, qs);
      if (!q || s.revealed[a.id]) return false;
      const rank = rankOf(q, a.id);
      if (rank < 0) return false;
      if (s.phase === "duel") {
        const d = s.duel;
        if (d.turn == null) return false;
        const team = d.turn;
        show(s, q, a.id, team, true);
        fx("correct", { slot: rank, top: rank === 0 });
        d.tries.push({ team, rank });
        if (rank === 0) return winControl(s, team);
        if (d.tries.length === 1) {
          d.best = { team, rank };
          d.turn = other(team);
          armAnswerTimer(s, a.now);
          return;
        }
        return winControl(s, d.best && d.best.rank < rank ? d.best.team : team);
      }
      if (s.phase === "play") {
        show(s, q, a.id, s.active, true);
        fx("correct", { slot: rank, top: rank === 0 });
        if (!hiddenIds(s, q).length) {
          finishRound(s, s.active, "cleared");
          fx("roundWon", { team: s.active, amount: s.result.amount, reason: "cleared" });
          return;
        }
        advance(s);
        armAnswerTimer(s, a.now);
        return;
      }
      if (s.phase === "steal") {
        show(s, q, a.id, s.active, true);
        fx("correct", { slot: rank, top: rank === 0 });
        finishRound(s, s.active, "stolen");
        fx("roundWon", { team: s.active, amount: s.result.amount, reason: "stolen" });
        return;
      }
      if (s.phase === "roundEnd") {
        show(s, q, a.id, null, false);
        fx("reveal", { slot: rank });
        return;
      }
      return false;
    },
    REVEAL_REST(s, a, qs, fx) {
      const q = question(s, qs);
      if (s.phase !== "roundEnd" || !q) return false;
      const left = hiddenIds(s, q);
      if (!left.length) return false;
      return RULES.REVEAL(s, { id: left[left.length - 1] }, qs, fx);
    },
    WRONG(s, a, qs, fx) {
      if (s.phase === "duel") {
        const d = s.duel;
        if (d.turn == null) return false;
        const team = d.turn;
        d.tries.push({ team, rank: null });
        fx("wrong", { count: 1, duel: true });
        if (d.tries.length === 1) {
          d.turn = other(team);
          armAnswerTimer(s, a.now);
          return;
        }
        if (d.best) return winControl(s, d.best.team);
        // beide daneben: die nächsten Spieler beider Teams treten an
        Object.assign(d, { offset: d.offset + 1, first: null, turn: null, best: null, tries: [] });
        s.timer = null;
        fx("nextDuel");
        return;
      }
      if (s.phase === "play") {
        s.strikes += 1;
        fx("wrong", { count: s.strikes });
        if (s.strikes >= s.config.strikes) {
          advance(s);
          s.active = other(s.active);
          s.phase = "steal";
          s.timer = makeTimer(s.config.stealTime, "steal");
          fx("steal", { team: s.active });
          return;
        }
        advance(s);
        armAnswerTimer(s, a.now);
        return;
      }
      if (s.phase === "steal") {
        fx("wrong", { count: 1, steal: true });
        s.active = other(s.active);
        finishRound(s, s.active, "defended");
        fx("roundWon", { team: s.active, amount: s.result.amount, reason: "defended" });
        return;
      }
      return false;
    },
    CHOOSE(s, a, qs, fx) {
      if (s.phase !== "choice") return false;
      const q = question(s, qs);
      if (!a.play) s.active = other(s.active);
      s.phase = "play";
      s.strikes = 0;
      // Nach dem Duell ist der jeweils nächste Spieler der Reihe dran.
      const d = duelPlayers(s);
      s.turn = s.teams.map((t, i) => (d[i] + 1) % t.players.length);
      s.duel.choice = a.play ? "play" : "pass";
      fx("teamSwitch", { team: s.active });
      if (!hiddenIds(s, q).length) {
        finishRound(s, s.active, "cleared");
        fx("roundWon", { team: s.active, amount: s.result.amount, reason: "cleared" });
        return;
      }
      armAnswerTimer(s, a.now);
    },
    VOID_ROUND(s, a, qs, fx) {
      if (!["duel", "choice", "play", "steal"].includes(s.phase)) return false;
      finishRound(s, null, "void");
      fx("void");
    },
    SWAP_QUESTION(s, a, qs, fx) {
      // Frage tauschen, solange noch nichts aufgedeckt ist
      if (!["roundIntro", "duel"].includes(s.phase) || Object.keys(s.revealed).length) return false;
      if (!a.id || !qs[a.id] || s.queue.slice(0, s.round).includes(a.id)) return false;
      const i = s.queue.indexOf(a.id);
      if (i >= 0) s.queue.splice(i, 1);
      s.queue[s.round - 1] = s.qid = a.id;
      s.duel = { offset: 0, first: null, turn: null, best: null, tries: [], winner: null };
      s.timer = null;
      fx("swap");
    },
    SET_NEXT(s, a, qs) {
      // Vorschau: nächste Frage austauschen
      if (!a.id || !qs[a.id] || s.queue.slice(0, s.round).includes(a.id)) return false;
      const i = s.queue.indexOf(a.id);
      if (i >= 0) s.queue.splice(i, 1);
      s.queue.splice(s.round, i >= 0 ? 0 : 1, a.id);
    },
    ADD_QUEUE(s, a, qs) {
      const add = a.ids.filter((id) => qs[id] && !s.queue.includes(id));
      if (!add.length) return false;
      s.queue.push(...add);
    },

    // Uhr
    TIMER_TOGGLE(s, a, qs, fx) {
      if (!s.timer || s.timer.expired) {
        if (RULES.TIMER_RESET(s, { now: a.now, start: true }) === false) return false;
        fx("timerStart");
        return;
      }
      if (s.timer.since == null) {
        s.timer.since = a.now;
        fx("timerStart");
      } else pauseTimer(s, a.now);
    },
    TIMER_RESET(s, a) {
      if (s.phase === "finalRun") return false;
      if (s.phase === "steal") s.timer = makeTimer(s.config.stealTime, "steal");
      else if (s.phase === "play" || (s.phase === "duel" && s.duel.turn != null)) s.timer = makeTimer(s.config.answerTime, "answer");
      else return false;
      if (!s.timer) return false;
      if (a.start) s.timer.since = a.now;
    },
    TIMER_EXPIRE(s, a, qs, fx) {
      if (!s.timer || s.timer.expired || s.timer.since == null || timerLeft(s.timer, a.now) > 0) return false;
      s.timer.left = 0;
      s.timer.since = null;
      s.timer.expired = true;
      fx("timeout", { kind: s.timer.kind });
    },

    // Finale
    FINAL_PLAYER(s, a) {
      if (!["finalIntro", "finalReady"].includes(s.phase)) return false;
      if (s.phase === "finalReady" && a.slot < s.final.run) return false;
      const team = s.teams[s.final.team].players;
      if (!team.some((p) => p.id === a.id)) return false;
      const sw = 1 - a.slot;
      if (team.length > 1 && s.final.players[sw] === a.id) {
        if (s.phase === "finalReady" && s.final.run > 0) return false;
        s.final.players[sw] = s.final.players[a.slot];
      }
      s.final.players[a.slot] = a.id;
    },
    FINAL_SWAP(s, a, qs) {
      if (s.phase !== "finalIntro" && !(s.phase === "finalReady" && s.final.run === 0)) return false;
      if (!qs[a.id] || s.final.qids.includes(a.id)) return false;
      s.final.qids[a.i] = a.id;
    },
    FINAL_READY(s, a, qs, fx) {
      if (s.phase !== "finalIntro" || s.final.qids.length < 5) return false;
      s.phase = "finalReady";
      fx("finalReady", { run: 0 });
    },
    FINAL_START(s, a, qs, fx) {
      if (s.phase !== "finalReady") return false;
      s.phase = "finalRun";
      s.final.cur = 0;
      s.timer = makeTimer(s.config.finalTimes[s.final.run], "final");
      s.timer.since = a.now;
      fx("finalStart", { run: s.final.run });
    },
    FINAL_ANSWER(s, a, qs, fx) {
      if (s.phase !== "finalRun") return false;
      const f = s.final;
      const q = qs[f.qids[f.cur]];
      const ans = a.id ? q.answers.find((x) => x.id === a.id) : null;
      const text = String(a.text || "").trim();
      if (!ans && !text) return false;
      if (f.run === 1) {
        const first = f.runs[0][f.cur];
        const same = first && (ans ? first.id === ans.id : !first.id && plain(first.text) === plain(text));
        if (same) {
          fx("duplicate");
          return;
        }
      }
      f.runs[f.run][f.cur] = { id: ans ? ans.id : null, text: ans ? "" : text, points: ans ? ans.points : 0 };
      fx("finalAnswer");
      const n = nextOpen(s);
      if (n == null) {
        pauseTimer(s, a.now);
        return;
      }
      f.cur = n;
    },
    FINAL_PASS(s, a, qs, fx) {
      if (s.phase !== "finalRun") return false;
      const n = nextOpen(s);
      if (n == null || n === s.final.cur) return false;
      s.final.cur = n;
      fx("pass");
    },
    FINAL_GOTO(s, a) {
      if (s.phase !== "finalRun" || !(a.i >= 0 && a.i < 5)) return false;
      s.final.cur = a.i;
    },
    FINAL_END_RUN(s, a, qs, fx) {
      if (s.phase !== "finalRun") return false;
      s.timer = null;
      if (s.final.run === 0) {
        s.final.run = 1;
        s.final.cur = 0;
        s.phase = "finalReady";
        fx("finalReady", { run: 1 });
      } else {
        s.phase = "finalReveal";
        s.final.step = 0;
        fx("finalBoard");
      }
    },
    FINAL_STEP(s, a, qs, fx) {
      if (s.phase !== "finalReveal") return false;
      const f = s.final;
      if (f.step >= REVEAL_STEPS) {
        f.won = finalTotal(s) >= s.config.finalTarget;
        s.phase = "winner";
        fx("winner", { team: f.team, final: true, won: f.won });
        return;
      }
      const before = finalTotal(s);
      f.step += 1;
      const total = finalTotal(s);
      const cell = f.runs[f.step <= 10 ? 0 : 1][Math.floor(((f.step - 1) % 10) / 2)];
      if (f.step % 2) fx("finalText");
      else fx("finalPoints", { points: cell ? cell.points : 0, reached: before < s.config.finalTarget && total >= s.config.finalTarget });
    },
    FINAL_TOP(s, a, qs, fx) {
      if (s.phase !== "finalReveal" || s.final.step < REVEAL_STEPS) return false;
      s.final.showTop = !s.final.showTop;
      fx("reveal", {});
    },

    // Korrekturen durch den Moderator
    SET_LANG(s, a, qs, fx) {
      if (!["auto", "de", "pl", "both"].includes(a.lang) || s.lang === a.lang) return false;
      s.lang = a.lang;
      fx("lang");
    },
    SET_SCORE(s, a) {
      if (!Number.isFinite(a.value)) return false;
      const v = Math.max(0, Math.round(a.value));
      if (v === s.scores[a.team]) return false;
      s.scores[a.team] = v;
    },
    SET_STRIKES(s, a) {
      if (s.phase !== "play" || a.value < 0 || a.value >= s.config.strikes || a.value === s.strikes) return false;
      s.strikes = a.value;
    },
    SET_TURN(s, a, qs, fx) {
      if (s.phase !== "play" || a.index === s.turn[s.active] || !s.teams[s.active].players[a.index]) return false;
      s.turn[s.active] = a.index;
      armAnswerTimer(s, a.now);
      fx("playerSwitch");
    },
    SET_ORDER(s, a) {
      const list = s.teams[a.team].players;
      const to = a.index + a.dir;
      if (!list[a.index] || !list[to]) return false;
      const cur = s.phase === "play" && s.active === a.team ? list[s.turn[a.team]].id : null;
      [list[a.index], list[to]] = [list[to], list[a.index]];
      if (cur) s.turn[a.team] = list.findIndex((p) => p.id === cur);
    },
    RENAME(s, a) {
      const name = String(a.name || "").trim().slice(0, 24);
      if (!name) return false;
      if (a.index == null) s.teams[a.team].name = name;
      else s.teams[a.team].players[a.index].name = name;
    },
    SET_ANSWER_TIME(s, a) {
      s.config.answerTime = Math.max(0, Math.min(120, Math.round(+a.value) || 0));
      if (s.timer && s.timer.kind === "answer") s.timer = makeTimer(s.config.answerTime, "answer");
      else if (!s.timer && s.config.answerTime && (s.phase === "play" || (s.phase === "duel" && s.duel.turn != null))) s.timer = makeTimer(s.config.answerTime, "answer");
    },
    FX(s, a, qs, fx) {
      fx(a.kind, a.data);
    },
  };

  function reduce(state, action, qs) {
    const rule = RULES[action.type];
    if (!rule) throw new Error("Unbekannte Aktion: " + action.type);
    const s = clone(state);
    s.fx = [];
    const fx = (type, data) => s.fx.push(Object.assign({ type }, data));
    if (rule(s, action, qs, fx) === false) return state;
    s.fxn += 1;
    return s;
  }

  // Was Enter in der aktuellen Phase auslöst
  function primaryAction(s, qs) {
    switch (s.phase) {
      case "opening":
        return "NEXT_ROUND";
      case "roundIntro":
        return "SHOW_QUESTION";
      case "choice":
        return "PLAY";
      case "roundEnd":
        return hiddenIds(s, question(s, qs)).length ? "REVEAL_REST" : "NEXT_ROUND";
      case "finalIntro":
        return "FINAL_READY";
      case "finalReady":
        return "FINAL_START";
      case "finalRun":
        return s.final.runs[s.final.run].every(Boolean) || !s.timer || s.timer.expired ? "FINAL_END_RUN" : null;
      case "finalReveal":
        return "FINAL_STEP";
      default:
        return null;
    }
  }

  // ---- Sprache auf der Leinwand ------------------------------------------
  // both: beide gleich groß. Sonst primary groß, secondary klein (null = ausgeblendet).
  function langView(s) {
    if (s.lang === "both") return { both: true, primary: "de", secondary: "pl" };
    if (s.lang !== "auto") return { both: false, primary: s.lang, secondary: null };
    const neutral = ["opening", "roundIntro", "duel"].includes(s.phase) || s.active == null;
    if (neutral) return { both: true, primary: "de", secondary: "pl" };
    const p = s.teams[s.active].lang;
    return { both: false, primary: p, secondary: p === "de" ? "pl" : "de" };
  }

  // ---- Öffentliche Sicht: enthält nichts, was das Publikum nicht sehen darf --
  function publicView(s, qs) {
    const q = question(s, qs);
    const visible = q && !["opening", "roundIntro"].includes(s.phase);
    const duel = s.duel && ["roundIntro", "duel"].includes(s.phase) ? duelPlayers(s) : null;
    const cur = currentPlayer(s);
    const v = {
      id: s.id,
      phase: s.phase,
      round: s.round,
      rounds: s.config.rounds,
      target: s.config.target,
      mult: s.round ? multiplier(s) : 1,
      lang: langView(s),
      teams: s.teams.map((t, i) => ({ name: t.name, lang: t.lang, color: t.color, players: t.players.map((p) => ({ id: p.id, name: p.name })), score: s.scores[i], duel: duel ? duel[i] : null })),
      active: s.phase === "duel" ? s.duel.turn : s.active,
      player: cur ? cur.id : null,
      buzzed: s.phase === "duel" ? s.duel.first : null,
      question: visible ? { de: q.de, pl: q.pl } : null,
      slots: visible
        ? q.answers.map((a) => (s.revealed[a.id] ? { de: a.de, pl: a.pl, points: a.points, scored: s.revealed[a.id].scored } : null))
        : [],
      bank: s.bank,
      strikes: s.strikes,
      maxStrikes: s.config.strikes,
      timer: s.timer,
      result: s.result,
      winner: s.winner,
      final: null,
      fxn: s.fxn,
      fx: s.fx,
    };
    if (s.final) {
      const f = s.final;
      const reveal = s.phase === "finalReveal" || s.phase === "winner";
      const running = s.phase === "finalRun";
      const cell = (run, i) => {
        const c = f.runs[run][i];
        const base = run * 10 + i * 2;
        if (!reveal || f.step <= base) return null;
        const a = c && c.id ? qs[f.qids[i]].answers.find((x) => x.id === c.id) : null;
        return { de: a ? a.de : c ? c.text : "–", pl: a ? a.pl : c ? c.text : "–", points: f.step > base + 1 ? (c ? c.points : 0) : null };
      };
      v.final = {
        team: f.team,
        players: f.players,
        run: f.run,
        cur: f.cur,
        done: running ? f.runs[f.run].map(Boolean) : null,
        question: running && !f.runs[f.run].every(Boolean) ? { de: qs[f.qids[f.cur]].de, pl: qs[f.qids[f.cur]].pl } : null,
        rows: reveal ? f.qids.map((id, i) => ({ de: qs[id].de, pl: qs[id].pl, cells: [cell(0, i), cell(1, i)], top: f.showTop ? { de: qs[id].answers[0].de, pl: qs[id].answers[0].pl, points: qs[id].answers[0].points } : null })) : null,
        total: finalTotal(s),
        target: s.config.finalTarget,
        step: f.step,
        won: f.won,
      };
    }
    return v;
  }

  HH.engine = { MODES, DEFAULT_CONFIG, DEFAULT_TEAMS, REVEAL_STEPS, normalizeConfig, create, reduce, publicView, langView, primaryAction, currentPlayer, duelPlayers, multiplier, timerLeft, hiddenIds, finalTotal, decided };
})();
