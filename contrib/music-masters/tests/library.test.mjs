// Katalog, Texte, Zuordnung von Dateien, erzeugte Musik
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { MM } from "./load.mjs";
const root = new URL("../", import.meta.url),
  read = (f) => readFileSync(new URL(f, root), "utf8");
vm.runInThisContext(read("js/i18n.js"));
const X = MM.text,
  C = MM.catalog,
  real = C.builtin.filter((s) => !s.demo);

test("Katalog: über 300 Songs, vollständig, eindeutig, alle Jahrzehnte und Musikrichtungen", () => {
  assert.ok(real.length >= 300, String(real.length));
  assert.equal(new Set(C.builtin.map((s) => s.id)).size, C.builtin.length);
  for (const s of C.builtin) {
    assert.ok(
      s.title && s.artist && s.lang && s.genres.length && s.diff >= 1 && s.diff <= 3,
      s.title
    );
    assert.ok(
      s.genres.every((g) => C.GENRES[g]),
      s.title + ": " + s.genres
    );
    assert.ok(Number.isInteger(s.year) && s.year > 1500 && s.year <= 2026, s.title);
  }
  for (const s of real) assert.ok(s.year >= 1930, s.title);
  const wanted = [
    "pop",
    "rock",
    "dpop",
    "schlager",
    "rap",
    "classic",
    "disco",
    "dance",
    "film",
    "summer",
    "party",
    "xmas",
    "musical",
    "esc",
    "ohw",
  ];
  for (const g of wanted) assert.ok(C.GENRES[g], "Musikrichtung fehlt: " + g);
  for (const g of wanted)
    assert.ok(
      real.filter((s) => s.genres.includes(g)).length >= 8,
      `${g}: ${real.filter((s) => s.genres.includes(g)).length}`
    );
  for (let d = 1960; d <= 2020; d += 10)
    assert.ok(real.filter((s) => C.decade(s) === d).length >= 12, String(d));
});
test("kein Song steht doppelt im Katalog", () => {
  const seen = new Map();
  for (const s of real) {
    const k = X.squeeze(s.title) + "|" + X.squeeze(s.artist);
    assert.ok(!seen.has(k), s.title);
    seen.set(k, s);
  }
});
test("jeder Song wird aus üblichen Dateinamen und Angaben wiedererkannt", () => {
  for (const s of real) {
    const names = [
      `${s.artist} - ${s.title}.mp3`,
      `${s.title} - ${s.artist}.ogg`,
      `07 ${s.artist} - ${s.title}.wav`,
      `${s.artist} - ${s.title} (Official Video).m4a`,
      `${s.artist} - ${s.title} (2011 Remaster).mp3`,
    ];
    for (const n of names)
      for (const v of [n, n.normalize("NFD"), n.replace(/ /g, "_")]) {
        const hit = X.matchSong(X.fromFilename(v.replace(/[/?:*"<>|]/g, "_")), real);
        assert.ok(hit && hit.sure && hit.song.id === s.id, `${v} → ${hit && hit.song.title}`);
      }
  }
});
test("fremde Songs werden nicht falsch zugeordnet", () => {
  for (const n of [
    "Tante Frieda - Mein Gartenlied.mp3",
    "Unbekannt - Hello my Friend.mp3",
    "Chor Beispielstadt - Dancing Shoes.mp3",
    "aufnahme 2023-04-01.wav",
  ]) {
    const h = X.matchSong(X.fromFilename(n), real);
    assert.ok(!h || !h.sure, `${n} → ${h && h.song.title}`);
  }
});
test("Sprache neuer Songs", () => {
  assert.equal(X.guessLang("Unser Lied", "Tante Frieda", "Schlager"), "de");
  assert.equal(X.guessLang("Długa droga", "Ktoś"), "pl");
  assert.equal(X.guessLang("Summer Song", "Band", "Pop"), "en");
  assert.equal(X.guessLang("Mydełko", "Ktoś", "Disco Polo"), "pl");
});
test("alle Texte sind zweisprachig, vollständig und haben dieselben Platzhalter", () => {
  const D = MM.i18n.D,
    holes = (s) =>
      (s.match(/\{\w+\}/g) || [])
        .filter((x) => x !== "{a}" || true)
        .sort()
        .join();
  for (const k in D) {
    assert.ok(D[k][0] && D[k][1], k);
    assert.equal(holes(D[k][0]), holes(D[k][1]), k);
  }
  const src = readdirSync(new URL("js/", root))
    .filter((f) => f !== "i18n.js")
    .map((f) => read("js/" + f))
    .join("\n");
  const used = new Set(
    [...src.matchAll(/\b(?:T|H|t|bi|duo|both)\((?:[^"'()`]*\? ?)?"([a-z][\w]*(?:\.[\w]+)+)"/g)].map(
      (m) => m[1]
    )
  );
  assert.ok(used.size > 60, String(used.size));
  for (const k of used) assert.ok(D[k], "Text fehlt: " + k);
});
test("Leinwand und Bedienung teilen keine Klassennamen, die sich gegenseitig verstellen", () => {
  // Nur Regeln, die mit genau einer Klasse beginnen und nicht unter .stage, .mi, .btn usw. stehen, wirken überall
  const bare = (css) =>
    new Set([
      ...css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\{[^{}]*\}/g, "{}")
        .split(/[{},]+/)
        .map((s) => s.trim())
        .filter((s) => /^\.[\w-]+$/.test(s))
        .map((s) => s.slice(1)),
    ]);
  const stage = new Set(
    [...read("js/stage.js").matchAll(/class="([^"]*)"/g)].flatMap(
      (m) => m[1].match(/[a-zA-Z][\w-]*/g) || []
    )
  );
  const both = [...bare(read("css/host.css"))].filter(
    (c) => stage.has(c) && c !== "ic" && c !== "menucard"
  );
  assert.deepEqual(both, []);
});
