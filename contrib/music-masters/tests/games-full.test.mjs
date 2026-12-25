import test from "node:test";
import assert from "node:assert/strict";
import { autoplay, MM, E, byId } from "./autoplay.mjs";

for (const [n, seed] of [
  [2, 11],
  [3, 12],
  [6, 13],
  [7, 14],
  [10, 15],
])
  test(`Vollständige Partie mit ${n} Spielern`, () => {
    const { t, counts, turns } = autoplay(n, seed);
    for (const k of ["buzz", "category", "seconds", ...E.FORMATS])
      assert.ok(counts.kinds.has(k), "nicht gespielt: " + k);
    assert.deepEqual(Object.values(turns), Array(n).fill(1));
    assert.equal(new Set(t.s.heard).size, t.s.heard.length, "Song doppelt gespielt");
    const keys = t.s.heard.flatMap((id) => MM.text.titleKeys(byId.get(id)));
    assert.equal(new Set(keys).size, keys.length, "zwei Fassungen desselben Songs");
    const r = E.ranking(t.s),
      aw = E.awards(t.s);
    assert.equal(r[0].score, Math.max(...r.map((x) => x.score)));
    assert.equal(r.filter((x) => x.place === 1).length, 1);
    assert.equal(new Set(aw.map((a) => a.p)).size, n, "jeder bekommt eine Auszeichnung");
    assert.ok(E.stats(t.s).every((x) => x.rate >= 0 && x.rate <= 1));
  });
