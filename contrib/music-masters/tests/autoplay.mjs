// Ein Zufallsmoderator für ganze Partien, genutzt von games-*.test.mjs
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
/* Ganze Partien: ein Zufallsmoderator spielt bis zur Siegerehrung. Nach jeder Aktion wird geprüft,
   dass die Leinwand nichts verrät und die Punkte aufgehen. */
export function autoplay(n, seed, change) {
  const rnd = E.rng(seed),
    pick = (a) => a[Math.floor(rnd() * a.length)],
    t = table(game(n, change, seed));
  const counts = { steps: 0, kinds: new Set(), reveals: 0 },
    turns = {},
    sum = {};
  t.s.players.forEach((p) => (sum[p.id] = 0));
  const act = (a, x) => {
    const before = t.s,
      ok = t.do(a, x);
    if (ok) for (const f of t.s.fx) if (f.type === "gain" || f.type === "loss") sum[f.p] += f.d;
    if (ok) for (const p of t.s.players) assert.equal(p.score, sum[p.id]);
    const v = E.view(t.s, ctx(t.now)),
      text = JSON.stringify(v),
      cur = byId.get(t.s.music.s);
    if (cur && t.s.phase !== "reveal" && t.s.phase !== "fdone") {
      assert.ok(!text.includes(cur.id), "Song-ID auf der Leinwand");
      assert.ok(
        !text.includes(JSON.stringify(cur.title)),
        `Titel verraten in ${t.s.phase}: ${cur.title}`
      );
      if (t.s.q?.kind !== "title")
        assert.ok(!text.includes(JSON.stringify(cur.artist)), `Interpret verraten in ${t.s.phase}`);
    }
    return ok && before !== t.s;
  };
  while (t.s.phase !== "awards") {
    assert.ok(++counts.steps < 4000, "Partie hängt in " + t.s.phase);
    const s = t.s;
    t.wait(rnd() * 3);
    if (s.q) counts.kinds.add(s.q.kind);
    if (s.phase === "board") {
      turns[s.turn] = (turns[s.turn] || 0) + 1;
      const b = E.round(s).boards[s.board.bi];
      act("pickCat", { i: pick(b.map((_, i) => i).filter((i) => !s.board.used.includes(i))) });
    } else if (s.phase === "bid") {
      for (const p of s.players) if (rnd() < 0.8) act("bid", { p: p.id, v: pick(E.BIDS) });
      act("closeBids");
    } else if (s.phase === "play") {
      if (E.COLLECT.includes(s.q.kind)) {
        for (const p of s.players)
          act("guess", {
            p: p.id,
            v: s.q.kind === "decade" ? pick(C.DECADES.slice(1)) : 1960 + Math.floor(rnd() * 65),
          });
        act("next");
      } else if (s.q.kind === "seconds") {
        t.wait(s.music.len);
        act("musicEnd");
      } else if (rnd() < 0.08) act("reveal");
      else if (rnd() < 0.05) act("skip");
      else act("buzz", { p: pick(E.openPlayers(s)) });
    } else if (s.phase === "answer")
      act("judge", { ok: rnd() < 0.5 ? true : rnd() < 0.7 ? false : null, artist: rnd() < 0.4 });
    else if (s.phase === "frun") {
      t.wait(1.5);
      if (!act("timeUp")) {
        if (rnd() < 0.2) act("skip");
        else act("judge", { ok: rnd() < 0.75 });
      }
    } else {
      if (s.phase === "reveal") counts.reveals++;
      act("next");
    }
  }
  return { t, counts, turns };
}
export { MM, E, C, byId };
