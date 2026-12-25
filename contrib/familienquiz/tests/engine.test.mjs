import test from "node:test";
import assert from "node:assert/strict";
import { HH } from "./load.mjs";
const { engine: E, library: L, search: S } = HH;

const qs = Object.fromEntries(L.builtin.map((q) => [q.id, q]));
const mains = L.builtin.filter((q) => q.kind === "main");
const finals = L.builtin.filter((q) => q.kind === "final");
const rngFrom = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function game(cfg = {}, sizes = [3, 3], queue) {
  const teams = E.DEFAULT_TEAMS.map((t, i) => ({ ...t, players: Array.from({ length: sizes[i] }, (_, k) => `${i ? "P" : "D"}${k + 1}`) }));
  let s = E.create(cfg, teams, queue || mains.slice(0, 30).map((q) => q.id), finals.slice(0, 7).map((q) => q.id), "test");
  let now = 1000;
  const g = {
    get s() { return s; },
    get q() { return qs[s.qid]; },
    get now() { return now; },
    wait: (ms) => (now += ms),
    do(type, a = {}) { now += 10; const before = s; s = E.reduce(s, { type, now, ...a }, qs); return s !== before; },
    ans: (rank) => g.do("REVEAL", { id: g.q.answers[rank].id }),
    set: (x) => (s = x),
  };
  return g;
}
// bis zur Teamphase: Team gewinnt das Duell mit der Top-Antwort und spielt selbst
function toPlay(g, team = 0) {
  assert.ok(g.do("NEXT_ROUND"));
  assert.ok(g.do("SHOW_QUESTION"));
  assert.ok(g.do("BUZZ", { team }));
  assert.ok(g.ans(0));
  assert.equal(g.s.phase, "choice");
  assert.ok(g.do("CHOOSE", { play: true }));
}

test("Duellpaare folgen der Reihenfolge und beginnen von vorn, auch bei ungleichen Teams", () => {
  const g = game({}, [3, 2]);
  const pairs = [];
  for (let r = 0; r < 4; r++) {
    toPlay(g);
    pairs.push(E.duelPlayers(g.s).join("-"));
    g.do("VOID_ROUND");
  }
  assert.deepEqual(pairs, ["0-0", "1-1", "2-0", "0-1"]);
});

test("Buzzer: der erste sperrt den zweiten", () => {
  const g = game();
  g.do("NEXT_ROUND");
  assert.equal(g.do("BUZZ", { team: 0 }), false, "vor der Frage gesperrt");
  g.do("SHOW_QUESTION");
  assert.ok(g.do("BUZZ", { team: 1 }));
  assert.equal(g.do("BUZZ", { team: 0 }), false);
  assert.equal(g.s.duel.first, 1);
});

test("Duell: niedrigere Antwort, Gegner überbietet, unterbietet oder patzt", () => {
  for (const [second, winner] of [[1, 1], [3, 0], ["x", 0], [0, 1]]) {
    const g = game();
    g.do("NEXT_ROUND"); g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 });
    g.ans(2);
    assert.equal(g.s.duel.turn, 1);
    second === "x" ? g.do("WRONG") : g.ans(second);
    assert.equal(g.s.phase, "choice");
    assert.equal(g.s.active, winner, `zweite Antwort ${second}`);
  }
});

test("Duell: beide falsch, die nächsten Spieler treten an; erst falsch, dann richtig gewinnt", () => {
  const g = game();
  g.do("NEXT_ROUND"); g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 });
  g.do("WRONG"); g.do("WRONG");
  assert.equal(g.s.phase, "duel");
  assert.equal(g.s.duel.first, null);
  assert.deepEqual(E.duelPlayers(g.s), [1, 1]);
  g.do("BUZZ", { team: 1 }); g.do("WRONG"); g.ans(4);
  assert.equal(g.s.active, 0);
  assert.equal(g.s.strikes, 0, "Fehler im Duell zählen nicht als Fehlversuche");
});

test("Abgeben: das andere Team spielt", () => {
  const g = game();
  g.do("NEXT_ROUND"); g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 }); g.ans(0);
  g.do("CHOOSE", { play: false });
  assert.equal(g.s.active, 1);
  assert.equal(g.s.phase, "play");
});

test("Spieler wechseln nach richtig und falsch, auch bei einem und sechs Spielern", () => {
  const g = game({}, [6, 1]);
  toPlay(g, 0);
  const seen = [];
  for (const step of [1, "x", 2, "x"]) {
    seen.push(E.currentPlayer(g.s).name);
    step === "x" ? g.do("WRONG") : g.ans(step);
  }
  assert.deepEqual(seen, ["D2", "D3", "D4", "D5"]);
  const h = game({}, [6, 1]);
  toPlay(h, 1);
  h.ans(1);
  assert.equal(E.currentPlayer(h.s).name, "P1");
});

test("Aufgedeckte Antwort zählt nie doppelt", () => {
  const g = game();
  toPlay(g);
  const bank = g.s.bank;
  assert.equal(g.ans(0), false);
  assert.equal(g.s.bank, bank);
});

test("Drei Fehler, Punkteklau gelingt samt neuer Antwort", () => {
  const g = game();
  toPlay(g);
  g.ans(1);
  g.do("WRONG"); g.do("WRONG");
  assert.equal(g.s.phase, "play");
  g.do("WRONG");
  assert.equal(g.s.phase, "steal");
  assert.equal(g.s.active, 1);
  assert.equal(E.langView(g.s).primary, "pl", "Sprache wechselt zum klauenden Team");
  const p = g.q.answers;
  g.ans(3);
  assert.deepEqual(g.s.scores, [0, p[0].points + p[1].points + p[3].points]);
  assert.equal(g.s.phase, "roundEnd");
});

test("Punkteklau misslingt: das ursprüngliche Team behält die Bank", () => {
  const g = game();
  toPlay(g);
  for (let i = 0; i < 4; i++) g.do("WRONG");
  assert.deepEqual(g.s.scores, [g.q.answers[0].points, 0]);
  assert.equal(g.s.result.reason, "defended");
  assert.equal(g.do("WRONG"), false, "keine zweite Wertung");
});

test("Restantworten nach Rundenende geben keine Punkte", () => {
  const g = game();
  toPlay(g);
  for (let i = 0; i < 4; i++) g.do("WRONG");
  const { scores, bank } = g.s;
  let n = 0;
  while (g.do("REVEAL_REST")) n++;
  assert.equal(n, g.q.answers.length - 1);
  assert.deepEqual(g.s.scores, scores);
  assert.equal(g.s.bank, bank);
});

test("Multiplikatoren 1,1,1,2,2,3,3 und frei konfigurierbar", () => {
  const g = game({ target: 9999 });
  const m = [];
  for (let r = 0; r < 7; r++) { toPlay(g); m.push(E.multiplier(g.s)); const b = g.s.bank, before = g.s.scores[0]; for (let i = 0; i < 4; i++) g.do("WRONG"); assert.equal(g.s.scores[0] - before, b * m[r]); }
  assert.deepEqual(m, [1, 1, 1, 2, 2, 3, 3]);
  const h = game({ multipliers: [2, 5], target: 9999 });
  toPlay(h); assert.equal(E.multiplier(h.s), 2);
  h.do("VOID_ROUND"); toPlay(h); assert.equal(E.multiplier(h.s), 5);
});

test("Schnellspiel: nach drei Runden Sieger, bei Gleichstand Entscheidungsrunde", () => {
  const g = game({ mode: "quick", ...E.MODES.quick });
  for (let r = 0; r < 3; r++) { toPlay(g, 1); while (g.s.phase === "play") g.do("WRONG"); g.do("WRONG"); }
  g.do("SET_SCORE", { team: 0, value: g.s.scores[1] });
  g.do("NEXT_ROUND");
  assert.equal(g.s.phase, "roundIntro");
  assert.equal(g.s.round, 4);
  g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 }); g.ans(0); g.do("CHOOSE", { play: true });
  for (let i = 0; i < 4; i++) g.do("WRONG");
  g.do("NEXT_ROUND");
  assert.equal(g.s.phase, "winner");
  assert.equal(g.s.winner, 0);
});

test("Sprachregeln: Duell gleichwertig, danach Teamsprache, manuelle Modi haben Vorrang", () => {
  const g = game();
  g.do("NEXT_ROUND"); g.do("SHOW_QUESTION");
  assert.equal(E.langView(g.s).both, true);
  g.do("BUZZ", { team: 1 });
  assert.equal(E.langView(g.s).both, true);
  g.ans(0); g.do("CHOOSE", { play: true });
  assert.deepEqual(E.langView(g.s), { both: false, primary: "pl", secondary: "de" });
  const shown = Object.keys(g.s.revealed).length;
  g.do("SET_LANG", { lang: "de" });
  assert.deepEqual(E.langView(g.s), { both: false, primary: "de", secondary: null });
  g.do("SET_LANG", { lang: "both" });
  assert.equal(E.langView(g.s).both, true);
  assert.equal(Object.keys(g.s.revealed).length, shown);
});

test("Uhr: starten, pausieren, ablaufen, zurücksetzen", () => {
  const g = game();
  toPlay(g);
  g.do("TIMER_TOGGLE"); g.wait(2000); g.do("TIMER_TOGGLE");
  assert.ok(Math.abs(g.s.timer.left - 2990) <= 10);
  assert.equal(g.do("TIMER_EXPIRE"), false);
  g.do("TIMER_TOGGLE"); g.wait(4000);
  assert.ok(g.do("TIMER_EXPIRE"));
  assert.equal(g.do("TIMER_EXPIRE"), false, "läuft nur einmal ab");
  g.do("TIMER_TOGGLE");
  assert.equal(E.timerLeft(g.s.timer, g.now), 5000);
  const h = game({ answerTime: 0 });
  toPlay(h);
  assert.equal(h.s.timer, null);
});

test("Leinwandsicht verrät nichts Verdecktes", () => {
  const g = game();
  g.do("NEXT_ROUND");
  assert.equal(E.publicView(g.s, qs).question, null, "Frage vor dem Duell geheim");
  g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 }); g.ans(1);
  const text = JSON.stringify(E.publicView(g.s, qs));
  g.q.answers.forEach((a, i) => { if (i !== 1) assert.ok(!text.includes(`"${a.de}"`), a.de); });
  assert.ok(!text.includes("queue"));
  assert.equal(E.publicView(g.s, qs).slots.filter(Boolean).length, 1);
});

function toFinal(sizes = [3, 3]) {
  const g = game({ target: 20 }, sizes);
  toPlay(g, 1);
  for (let i = 0; i < 4; i++) g.do("WRONG");
  g.do("NEXT_ROUND");
  assert.equal(g.s.phase, "finalIntro");
  return g;
}
test("Finale: 15/20 Sekunden, Überspringen, Doppelte, Aufdecken, 200 Punkte", () => {
  const g = toFinal();
  assert.equal(g.s.final.team, 1);
  g.do("FINAL_PLAYER", { slot: 0, id: "t1p2" });
  g.do("FINAL_READY");
  g.do("FINAL_START");
  assert.equal(E.timerLeft(g.s.timer, g.now), 15000);
  const fq = (i) => qs[g.s.final.qids[i]];
  g.do("FINAL_PASS");
  assert.equal(g.s.final.cur, 1);
  for (const i of [1, 2, 3, 4]) { assert.equal(g.s.final.cur, i); g.do("FINAL_ANSWER", { id: fq(i).answers[0].id }); }
  assert.equal(g.s.final.cur, 0, "übersprungene Frage kommt wieder");
  g.do("FINAL_ANSWER", { text: "Quatsch" });
  assert.equal(g.s.timer.since, null, "Uhr hält, wenn alles beantwortet ist");
  let v = E.publicView(g.s, qs);
  assert.ok(!JSON.stringify(v).includes(fq(1).answers[0].de));
  g.do("FINAL_END_RUN");
  assert.equal(g.s.phase, "finalReady");
  assert.equal(E.publicView(g.s, qs).final.rows, null, "Antworten des ersten Spielers bleiben verdeckt");
  g.do("FINAL_START");
  assert.equal(E.timerLeft(g.s.timer, g.now), 20000);
  g.do("FINAL_ANSWER", { text: " quatsch " });
  assert.equal(g.s.fx[0].type, "duplicate");
  assert.equal(g.s.final.runs[1][0], null);
  g.do("FINAL_ANSWER", { id: fq(0).answers[0].id });
  g.do("FINAL_ANSWER", { id: fq(1).answers[0].id });
  assert.equal(g.s.fx[0].type, "duplicate");
  for (const i of [1, 2, 3, 4]) g.do("FINAL_ANSWER", { id: fq(i).answers[1].id });
  g.do("FINAL_END_RUN");
  const want = fq(0).answers[0].points + [1, 2, 3, 4].reduce((n, i) => n + fq(i).answers[0].points + fq(i).answers[1].points, 0);
  let hits = 0;
  for (let i = 0; i < E.REVEAL_STEPS; i++) { assert.ok(g.do("FINAL_STEP")); if (g.s.fx.some((f) => f.reached)) hits++; }
  assert.equal(E.finalTotal(g.s), want);
  assert.equal(hits, want >= 200 ? 1 : 0);
  g.do("FINAL_STEP");
  assert.equal(g.s.phase, "winner");
  assert.equal(g.s.final.won, want >= 200);
});
test("Finale: Zeitablauf lässt offene Fragen mit null Punkten; Einzelspieler spielt beide Durchgänge", () => {
  const g = toFinal([3, 1]);
  assert.deepEqual(g.s.final.players, ["t1p0", "t1p0"]);
  g.do("FINAL_READY"); g.do("FINAL_START"); g.wait(16000);
  assert.ok(g.do("TIMER_EXPIRE"));
  assert.equal(E.primaryAction(g.s, qs), "FINAL_END_RUN");
  g.do("FINAL_END_RUN"); g.do("FINAL_START"); g.do("FINAL_END_RUN");
  while (g.s.phase === "finalReveal") g.do("FINAL_STEP");
  assert.equal(g.s.final.won, false);
});
test("Frage tauschen nur vor der ersten Aufdeckung und nie gegen eine gespielte", () => {
  const g = game();
  toPlay(g); const first = g.s.qid; g.do("VOID_ROUND"); g.do("NEXT_ROUND");
  assert.equal(g.do("SWAP_QUESTION", { id: first }), false);
  assert.ok(g.do("SWAP_QUESTION", { id: mains[60].id }));
  assert.equal(g.s.qid, mains[60].id);
  g.do("SHOW_QUESTION"); g.do("BUZZ", { team: 0 }); g.ans(0);
  assert.equal(g.do("SWAP_QUESTION", { id: mains[61].id }), false);
});
test("Reihenfolge korrigieren verändert nicht, wer dran ist", () => {
  const g = game(); toPlay(g);
  const who = E.currentPlayer(g.s).id;
  g.do("SET_ORDER", { team: 0, index: 1, dir: 1 });
  assert.equal(E.currentPlayer(g.s).id, who);
  g.do("SET_TURN", { index: 0 });
  assert.notEqual(E.currentPlayer(g.s).id, who);
});

/* ---- Vollständige Partien ------------------------------------------------
   Zufällige, aber reproduzierbare Partien. Eine zweite, unabhängige Buchführung im Test
   rechnet die Punkte mit und muss nach jeder Runde mit dem Spiel übereinstimmen. */
const PARTIEN = [
  { name: "klassisch 3 gegen 3", cfg: { mode: "classic" }, sizes: [3, 3] },
  { name: "Schnellspiel 1 gegen 1", cfg: { mode: "quick", ...E.MODES.quick }, sizes: [1, 1] },
  { name: "Marathon 6 gegen 6", cfg: { mode: "marathon", ...E.MODES.marathon }, sizes: [6, 6] },
  { name: "ungleich 2 gegen 5", cfg: { mode: "classic", answerTime: 10 }, sizes: [2, 5] },
  { name: "eigene Regeln 4 gegen 3", cfg: { mode: "custom", target: 150, strikes: 2, multipliers: [1, 4], answerTime: 0, finalTimes: [30, 40], finalTarget: 120 }, sizes: [4, 3] },
  { name: "klassisch 3 gegen 1", cfg: { mode: "classic", answerTime: 3 }, sizes: [3, 1] },
];
for (const [n, p] of PARTIEN.entries()) for (const seed of [1, 2, 3, 4])
  test(`Partie: ${p.name} (${seed})`, () => {
    const rng = rngFrom(n * 97 + seed * 7919 + 5);
    const queue = L.pick(L.builtin, { n: 30, rng }).map((q) => q.id);
    const g = game(p.cfg, p.sizes, queue);
    const book = [0, 0], played = [];
    let guard = 0;
    while (g.s.phase !== "winner" && g.s.phase !== "finalIntro") {
      assert.ok(guard++ < 40, "Partie endet nicht");
      assert.ok(g.do("NEXT_ROUND"));
      if (g.s.phase !== "roundIntro") break;
      played.push(g.s.qid);
      const mult = p.cfg.multipliers ? p.cfg.multipliers[Math.min(g.s.round - 1, p.cfg.multipliers.length - 1)] : [1, 1, 1, 2, 2, 3][Math.min(g.s.round - 1, 5)];
      const open = new Set(g.q.answers.map((a) => a.id));
      let bank = 0, strikes = 0;
      const say = (chance) => {
        if (rng() < chance) {
          const id = [...open][Math.floor(rng() * open.size)];
          bank += g.q.answers.find((a) => a.id === id).points;
          open.delete(id);
          assert.ok(g.do("REVEAL", { id }));
          return true;
        }
        assert.ok(g.do("WRONG"));
        return false;
      };
      g.do("SHOW_QUESTION");
      while (g.s.phase === "duel") { if (g.s.duel.first == null) g.do("BUZZ", { team: rng() < 0.5 ? 0 : 1 }); say(0.6); }
      g.do("CHOOSE", { play: rng() < 0.8 });
      const team = g.s.active;
      let winner = null;
      while (winner == null) {
        assert.equal(g.s.bank, bank);
        assert.equal(g.s.strikes, strikes);
        if (g.s.config.answerTime) { g.do("TIMER_TOGGLE"); g.wait(500); }
        if (say(0.55)) { if (!open.size) winner = team; }
        else if (++strikes === (p.cfg.strikes || 3)) {
          assert.equal(g.s.phase, "steal");
          assert.equal(g.s.active, 1 - team);
          winner = say(0.4) ? 1 - team : team;
        }
      }
      book[winner] += bank * mult;
      assert.equal(g.s.phase, "roundEnd");
      assert.deepEqual(g.s.scores, book, `Runde ${g.s.round}`);
      while (g.do("REVEAL_REST"));
      assert.deepEqual(g.s.scores, book);
      // Speichern und Laden mitten im Spiel
      g.set(JSON.parse(JSON.stringify(g.s)));
    }
    assert.equal(new Set(played).size, played.length, "keine Frage doppelt");
    const best = book[0] > book[1] ? 0 : 1;
    assert.equal(g.s.winner, best);
    if (g.s.config.final) {
      assert.ok(book[best] >= g.s.config.target);
      g.do("FINAL_READY");
      let sum = 0;
      const first = [];
      for (const run of [0, 1]) {
        g.do("FINAL_START");
        while (g.s.final.runs[run].includes(null)) {
          const i = g.s.final.cur, q = qs[g.s.final.qids[i]];
          if (rng() < 0.2 && g.do("FINAL_PASS")) continue;
          const a = q.answers[Math.floor(rng() * q.answers.length)];
          const dup = run === 1 && first[i] === a.id;
          g.do("FINAL_ANSWER", { id: a.id });
          assert.equal(g.s.final.runs[run][i] === null, dup);
          if (!dup) { sum += a.points; if (!run) first[i] = a.id; }
        }
        g.do("FINAL_END_RUN");
      }
      while (g.s.phase === "finalReveal") g.do("FINAL_STEP");
      assert.equal(E.finalTotal(g.s), sum);
      assert.equal(g.s.final.won, sum >= g.s.config.finalTarget);
    }
    assert.equal(g.s.phase, "winner");
  });
