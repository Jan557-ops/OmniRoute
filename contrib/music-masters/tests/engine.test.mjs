import test from "node:test";
import assert from "node:assert/strict";
import { MM } from "./load.mjs";

const E = MM.engine,
  C = MM.catalog,
  songs = C.builtin.filter((s) => !s.demo),
  byId = new Map(C.builtin.map((s) => [s.id, s]));
const names = ["Anna", "Bartek", "Clara", "Dawid", "Emil", "Fela", "Gerd", "Hania", "Ingo", "Jola"];
const people = (n) =>
  names.slice(0, n).map((name, i) => ({ name, color: E.COLORS[i], lang: i % 2 ? "pl" : "de" }));
const ctx = (now = 0) => ({ now, song: (id) => byId.get(id) });
function game(n, change, seed = 7, list = songs, history = {}) {
  const cfg = E.defaults();
  if (change) change(cfg);
  const s = E.create({ cfg, players: people(n), songs: list, history, seed, now: 1000 });
  assert.ok(!s.error, s.error);
  return s;
}
// Kleiner Spieltisch mit eigener Uhr
function table(s) {
  const t = {
    s,
    now: 1000,
    do(action, x) {
      const b = t.s;
      t.s = E.reduce(b, Object.assign({ t: action }, x), ctx(t.now));
      return t.s !== b;
    },
    must(action, x) {
      assert.ok(t.do(action, x), `${action} in ${t.s.phase} nicht möglich`);
      return t;
    },
    wait(sec) {
      t.now += sec * 1000;
      return t;
    },
    score: (p) => E.player(t.s, p).score,
  };
  return t;
}
const only =
  (...r) =>
  (c) => {
    for (const k of E.ROUNDS) c.rounds[k].on = r.includes(k);
  };
const format =
  (f, n = 1) =>
  (c) => {
    only("challenge")(c);
    c.rounds.challenge.n = n;
    for (const k of E.FORMATS) c.rounds.challenge.formats[k] = k === f;
  };

test("Runde 1: Titel 100, Interpret 50, falsch −50, Sperre, Weitergabe", () => {
  const t = table(game(4, only("buzz")));
  t.must("next").must("next");
  assert.equal(t.s.phase, "ready");
  t.must("play").wait(3).must("buzz", { p: "p1" });
  assert.equal(t.s.music.st, "pause");
  assert.equal(t.s.music.pos, 3);
  assert.equal(E.timeLeft(t.s.timer, t.now), 5);
  t.must("judge", { ok: false });
  assert.equal(t.score("p1"), -50);
  assert.equal(t.s.phase, "play");
  assert.equal(t.s.music.st, "play");
  assert.equal(E.musicPos(t.s.music, t.now + 2000), 5, "Musik läuft an derselben Stelle weiter");
  assert.equal(t.do("buzz", { p: "p1" }), false, "gesperrt");
  t.must("buzz", { p: "p2" }).must("judge", { ok: null });
  assert.equal(t.score("p2"), 0);
  assert.equal(t.do("buzz", { p: "p2" }), false);
  t.must("buzz", { p: "p3" }).must("judge", { ok: true });
  assert.equal(t.score("p3"), 100);
  assert.equal(t.s.phase, "reveal");
  t.must("bonus");
  assert.equal(t.score("p3"), 150);
  assert.equal(t.do("bonus"), false, "Bonus nur einmal");
  assert.equal(t.do("judge", { ok: true }), false);
});
test("Runde 1: alle falsch löst auf, Musik endet nach höchstens 15 Sekunden", () => {
  const t = table(game(2, only("buzz")));
  t.must("next").must("next").must("play");
  assert.equal(t.s.music.len, 15);
  t.wait(40);
  assert.equal(E.musicPos(t.s.music, t.now), 15);
  t.must("musicEnd");
  for (const p of ["p1", "p2"]) t.must("buzz", { p }).must("judge", { ok: false });
  assert.equal(t.s.phase, "reveal");
  assert.equal(t.s.q.winner, null);
});
test("Antwortuhr läuft ab, die Moderation entscheidet", () => {
  const t = table(game(3, only("buzz")));
  t.must("next").must("next").must("play").must("buzz", { p: "p1" });
  assert.equal(t.do("timeUp"), false, "zu früh");
  t.wait(5).must("timeUp");
  assert.ok(t.s.q.over);
  t.must("timer", { op: "add", d: 5 });
  assert.equal(t.s.q.over, false);
  t.must("judge", { ok: true });
  assert.equal(t.score("p1"), 100);
});
test("Runde 2: 150 allein, 100 beim Übernehmen, gleich viele Auswahlrechte", () => {
  for (const n of [2, 3, 7, 10]) {
    const t = table(
      game(n, (c) => {
        only("category")(c);
        c.rounds.category.n = 2;
      })
    );
    t.must("next").must("next");
    const turns = {};
    for (let i = 0; t.s.phase === "board"; i++) {
      turns[t.s.turn] = (turns[t.s.turn] || 0) + 1;
      assert.equal(t.s.turn, "p" + ((i % n) + 1));
      const board = E.round(t.s).boards[t.s.board.bi],
        free = board.map((_, k) => k).filter((k) => !t.s.board.used.includes(k));
      assert.ok(free.length >= 2, "immer mindestens zwei Kategorien zur Wahl");
      t.must("pickCat", { i: free[0] });
      const song = byId.get(t.s.q.s);
      assert.ok(C.cat(t.s.q.cat).test(song), "Song passt zur Kategorie");
      const me = t.s.q.solo,
        other = t.s.players.find((p) => p.id !== me).id,
        a = t.score(me),
        b = t.score(other);
      t.must("play");
      assert.equal(t.do("buzz", { p: other }), false, "nur der aktive Spieler darf");
      t.must("buzz", { p: me });
      if (i % 2) {
        t.must("judge", { ok: true });
        assert.equal(t.score(me), a + 150);
      } else {
        t.must("judge", { ok: false });
        assert.equal(t.score(me), a);
        t.must("buzz", { p: other }).must("judge", { ok: true });
        assert.equal(t.score(other), b + 100);
      }
      t.must("next");
    }
    assert.deepEqual(Object.values(turns), Array(n).fill(2));
  }
});
test("Runde 3: niedrigstes Gebot, rotierender Gleichstand, nächster Bieter, exakte Dauer", () => {
  const t = table(game(4, only("seconds")));
  t.must("next").must("next");
  t.must("bid", { p: "p1", v: 5 })
    .must("bid", { p: "p2", v: 3 })
    .must("bid", { p: "p3", v: 3 })
    .must("bid", { p: "p4", v: 7 });
  t.must("closeBids");
  assert.deepEqual(t.s.q.queue, ["p2", "p3", "p1", "p4"]);
  assert.equal(t.s.music.len, 3);
  t.must("play").wait(3).must("musicEnd");
  assert.equal(t.s.phase, "answer");
  assert.equal(t.do("play"), false, "kein zweites Abspielen");
  t.must("judge", { ok: false });
  assert.equal(t.score("p2"), 0);
  assert.equal(t.s.q.who, "p3");
  t.must("play").wait(3).must("musicEnd").must("judge", { ok: null });
  assert.equal(t.s.q.who, "p1");
  assert.equal(t.s.music.len, 5);
  t.must("play").wait(5).must("musicEnd").must("judge", { ok: true });
  assert.equal(t.score("p1"), 150);
  t.must("next")
    .must("bid", { p: "p1", v: 3 })
    .must("bid", { p: "p4", v: 3 })
    .must("bid", { p: "p3", v: 3 })
    .must("closeBids");
  assert.deepEqual(t.s.q.queue, ["p3", "p4", "p1"], "Vorrang wandert mit jedem Song");
  for (const [v, pts] of Object.entries({ 7: 100, 5: 150, 3: 200, 2: 300, 1: 500 })) {
    const x = table(game(2, only("seconds")));
    x.must("next")
      .must("next")
      .must("bid", { p: "p2", v: +v })
      .must("closeBids")
      .must("play")
      .wait(+v)
      .must("musicEnd")
      .must("judge", { ok: true });
    assert.equal(x.score("p2"), pts);
  }
});
test("Runde 3: ohne Gebot wird aufgelöst", () => {
  const t = table(game(2, only("seconds")));
  t.must("next").must("next").must("closeBids");
  assert.equal(t.s.phase, "reveal");
});
test("Challenge: Jahrzehnt und Erscheinungsjahr", () => {
  let t = table(game(3, format("decade")));
  t.must("next").must("next").must("next").must("play");
  const d = C.decade(byId.get(t.s.q.s)),
    other = d === 1980 ? 1990 : 1980;
  t.must("guess", { p: "p1", v: d })
    .must("guess", { p: "p2", v: other })
    .must("guess", { p: "p3", v: d })
    .must("next");
  assert.deepEqual([t.score("p1"), t.score("p2"), t.score("p3")], [100, 0, 100]);
  t = table(game(3, format("year")));
  t.must("next").must("next").must("next").must("play");
  const y = byId.get(t.s.q.s).year;
  t.must("guess", { p: "p1", v: y - 4 })
    .must("guess", { p: "p2", v: y + 4 })
    .must("guess", { p: "p3", v: y + 5 })
    .must("next");
  assert.deepEqual(
    [t.score("p1"), t.score("p2"), t.score("p3")],
    [100, 100, 0],
    "gleich nah dran teilt"
  );
});
test("Challenge: Film, Titel, Interpret und Blitzrunde", () => {
  for (const [f, win, lose] of [
    ["film", 100, -50],
    ["title", 100, -50],
    ["artist", 100, -50],
    ["blitz", 50, 0],
  ]) {
    const t = table(game(3, format(f)));
    t.must("next").must("next").must("next").must("play");
    if (f === "film") assert.ok(byId.get(t.s.q.s).film);
    if (f === "title") assert.equal(E.view(t.s, ctx()).q.artist, byId.get(t.s.q.s).artist);
    if (f === "blitz") assert.equal(t.s.music.len, 5);
    t.must("buzz", { p: "p1" })
      .must("judge", { ok: false })
      .must("buzz", { p: "p2" })
      .must("judge", { ok: true });
    assert.deepEqual([t.score("p1"), t.score("p2")], [lose, win], f);
  }
});
test("Musikduell: jeder tritt an, nur das Paar darf antworten", () => {
  for (const n of [2, 5, 6]) {
    const t = table(game(n, format("duel")));
    t.must("next").must("next").must("next");
    const seen = new Set();
    while (t.s.phase === "pair") {
      const [a, b] = t.s.q.pair,
        out = t.s.players.map((p) => p.id).find((p) => p !== a && p !== b);
      seen.add(a).add(b);
      t.must("next").must("play");
      if (out) assert.equal(t.do("buzz", { p: out }), false);
      t.must("buzz", { p: a })
        .must("judge", { ok: false })
        .must("buzz", { p: b })
        .must("judge", { ok: true })
        .must("next");
    }
    assert.equal(seen.size, n);
  }
});
function toFinal(t) {
  while (t.s.phase !== "finalists") {
    if (t.s.phase === "play")
      t.must("buzz", { p: t.s.players[t.s.qi % 3].id }).must("judge", { ok: true });
    else t.must("next");
  }
}
test("Finale: 30 Sekunden, überspringen und zurückkehren, 100 je Song plus 500", () => {
  const t = table(
    game(5, (c) => {
      only("buzz", "final")(c);
      c.rounds.buzz.n = 6;
    })
  );
  t.must("adjust", { p: "p1", d: 30 })
    .must("adjust", { p: "p2", d: 20 })
    .must("adjust", { p: "p3", d: 10 });
  toFinal(t);
  assert.deepEqual(t.s.fin.order, ["p3", "p2", "p1"], "der Führende zuletzt");
  t.must("next");
  const before = t.score("p3");
  t.must("play").wait(4).must("skip");
  assert.equal(E.run(t.s).cur, 1);
  for (let i = 0; i < 6; i++) t.wait(2).must("judge", { ok: true });
  assert.equal(E.run(t.s).cur, 0, "übersprungener Song kommt zurück");
  t.must("play");
  const left = E.timeLeft(t.s.timer, t.now);
  t.wait(60);
  assert.equal(E.timeLeft(t.s.timer, t.now), left, "Pause hält die Uhr an");
  t.must("play").must("judge", { ok: true });
  assert.equal(t.s.phase, "fdone");
  assert.equal(t.score("p3"), before + 1200);
  t.must("next")
    .must("play")
    .wait(3)
    .must("judge", { ok: true })
    .must("judge", { ok: false })
    .wait(27)
    .must("timeUp");
  assert.equal(t.s.phase, "fdone");
  assert.equal(E.run(t.s).pts, 100);
  t.must("judge", { ok: true });
  assert.equal(E.run(t.s).pts, 200, "letzte Antwort kann noch zählen");
  assert.equal(t.do("judge", { ok: true }), false);
  t.must("next").must("play").wait(31).must("timeUp").must("next");
  assert.equal(t.s.phase, "winner");
  assert.equal(E.ranking(t.s)[0].id, "p3");
});
test("Gleichstand an der Finalgrenze und um den Sieg: Entscheidungsfrage, notfalls Los", () => {
  const t = table(
    game(4, (c) => {
      only("buzz", "final")(c);
      c.rounds.buzz.n = 1;
      c.rounds.final.k = 2;
    })
  );
  t.must("next").must("next").must("play").must("reveal").must("next").must("next");
  assert.equal(t.s.q.kind, "tie");
  assert.equal(t.s.q.eligible.length, 4);
  t.must("play").must("buzz", { p: "p3" }).must("judge", { ok: true }).must("next");
  assert.equal(t.s.q.kind, "tie", "noch ein Platz offen");
  assert.deepEqual(t.s.q.eligible, ["p1", "p2", "p4"]);
  t.must("play").must("buzz", { p: "p1" }).must("judge", { ok: false }).must("reveal").must("next");
  assert.equal(t.s.q.kind, "tie", "niemand wusste es: nächste Frage");
  t.must("play").must("buzz", { p: "p4" }).must("judge", { ok: true }).must("next");
  assert.equal(t.s.phase, "finalists");
  assert.deepEqual(t.s.fin.order.slice().sort(), ["p3", "p4"]);
  t.must("next");
  for (let i = 0; i < 2; i++) {
    t.must("play").must("judge", { ok: true }).wait(31).must("timeUp").must("next");
  }
  assert.equal(t.s.q.kind, "tie");
  assert.equal(t.s.tieFor.purpose, "win");
  const x = table(t.s);
  x.must("lot");
  assert.equal(x.s.phase, "winner");
  assert.notEqual(E.places(x.s).p3, E.places(x.s).p4);
  t.must("play").must("buzz", { p: "p4" }).must("judge", { ok: true }).must("next");
  assert.equal(t.s.phase, "winner");
  assert.equal(E.ranking(t.s)[0].id, "p4");
  assert.equal(E.places(t.s).p3, 2);
});
test("Gleichstand ohne Reservesongs führt zum Losentscheid", () => {
  const s = game(3, (c) => {
    only("buzz")(c);
    c.rounds.buzz.n = 1;
  });
  s.spare = [];
  const t = table(s);
  t.must("next").must("next").must("play").must("reveal").must("next").must("next");
  assert.equal(t.s.phase, "lot");
  t.must("next");
  assert.equal(t.s.phase, "winner");
});
test("Überspringen ersetzt den Song, gehörte Songs kommen nicht wieder", () => {
  const t = table(game(3, only("buzz")));
  t.must("next").must("next").must("play");
  const a = t.s.q.s;
  t.must("skip");
  assert.notEqual(t.s.q.s, a);
  assert.equal(t.s.phase, "ready");
  assert.ok(!E.planIds(t.s).slice(1).includes(a));
});
test("Punktekorrektur und Einfrieren", () => {
  const t = table(game(2, only("buzz")));
  t.must("adjust", { p: "p2", d: -120 });
  assert.equal(t.score("p2"), -120);
  t.must("next").must("next").must("play").wait(4);
  const f = E.freeze(t.s, t.now);
  assert.equal(f.music.st, "pause");
  assert.equal(f.music.pos, 4);
  assert.equal(t.s.music.st, "play", "Original bleibt unverändert");
});
test("Songplan: 55/40/5, keine Dubletten, vergleichbare Finalsätze, Jahrzehnte gemischt", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const s = game(7, null, seed),
      ids = E.planIds(s),
      list = ids.map((id) => byId.get(id)),
      keys = new Set();
    for (const x of list)
      for (const k of MM.text.titleKeys(x)) {
        assert.ok(!keys.has(k), "doppelt: " + x.title);
        keys.add(k);
      }
    const share = (p) => list.filter((x) => C.pool(x) === p).length / list.length;
    assert.ok(
      Math.abs(share("int") - 0.55) < 0.07 &&
        Math.abs(share("de") - 0.4) < 0.07 &&
        Math.abs(share("pl") - 0.05) < 0.03,
      `${share("int")} ${share("de")} ${share("pl")}`
    );
    const fin = s.rounds
      .find((r) => r.type === "final")
      .sets.map((set) => set.map((id) => byId.get(id)));
    const sums = fin.map((set) => set.reduce((a, x) => a + x.diff, 0));
    assert.ok(Math.max(...sums) - Math.min(...sums) <= 1, "Finalsätze ungleich schwer: " + sums);
    for (const set of fin)
      assert.ok(new Set(set.map(C.decade)).size >= 4, "zu wenige Jahrzehnte im Finale");
    assert.ok(new Set(list.map(C.decade)).size >= 7);
  }
});
test("Anteile, Jahrzehnte und Schwierigkeit sind einstellbar", () => {
  const s = game(4, (c) => {
    c.mix = { int: 0, de: 100, pl: 0 };
    c.decades = [1980, 1990];
    c.diff = "easy";
    c.rounds.challenge.on = false;
    c.rounds.final.k = 2;
  });
  for (const x of E.planIds(s).map((id) => byId.get(id))) {
    assert.equal(x.lang, "de");
    assert.ok([1980, 1990].includes(C.decade(x)));
    assert.equal(x.diff, 1);
  }
});
test("Verlauf: noch nicht gespielte Songs haben Vorrang", () => {
  const first = game(6, null, 3),
    heard = Object.fromEntries(E.planIds(first).map((id) => [id, 5]));
  const second = game(6, null, 4, songs, heard);
  const again = E.planIds(second).filter((id) => heard[id]);
  assert.ok(again.length <= 6, `${again.length} Wiederholungen`); // polnischer Bestand ist klein
});
test("Zu wenig Musik: klare Meldung und automatische Anpassung", () => {
  const demo = C.builtin.filter((s) => s.demo),
    cfg = E.defaults(),
    few = demo.slice(0, 9);
  const p = E.create({ cfg, players: people(7), songs: few, history: {}, seed: 1, now: 0 });
  assert.ok(p.error);
  assert.equal(p.have, 9);
  for (const [list, n] of [
    [demo, 7],
    [demo, 2],
    [demo, 10],
    [few, 6],
  ]) {
    const c = E.fit(cfg, n, list, {}, 5);
    assert.ok(c, "anpassbar");
    assert.ok(
      !E.create({ cfg: c, players: people(n), songs: list, history: {}, seed: 5, now: 0 }).error
    );
  }
  assert.ok(
    E.activeRounds(E.fit(cfg, 6, demo, {}, 5)).length >= 4,
    "Probemusik reicht für fast die ganze Show"
  );
  assert.equal(E.fit(cfg, 3, [], {}, 1), null);
});
test("Reparatur ersetzt Songs, deren Datei fehlt", () => {
  const s = game(4),
    gone = E.planIds(s).slice(0, 3),
    r = E.reduce(s, { t: "repair", ids: gone }, ctx());
  for (const id of gone) assert.ok(!E.planIds(r).includes(id));
});
