import test from "node:test";
import assert from "node:assert/strict";
import { HH } from "./load.mjs";
const { library: L, search: S } = HH;
const all = L.builtin;
const copy = (q, x) => ({ ...JSON.parse(JSON.stringify(q)), id: "NEU", ...x });

test("Umfang: mindestens 500 Fragen, davon 50 fürs Finale, alle Kategorien, DE und PL gleich stark", () => {
  const main = all.filter((q) => q.kind === "main");
  assert.ok(all.length >= 500);
  assert.ok(all.filter((q) => q.kind === "final").length >= 50);
  for (const c of L.CATEGORIES) assert.ok(main.filter((q) => q.category === c.id).length >= 20, c.id);
  const n = (c) => all.filter((q) => q.category === c).length;
  assert.equal(n("deutschland"), n("polen"));
  assert.equal(new Set(all.map((q) => q.id)).size, all.length);
});
test("Jede Frage ist vollständig, gültig und als simuliert gekennzeichnet", () => {
  for (const q of all) {
    assert.deepEqual(L.sanitize(q).errors, [], q.id);
    assert.equal(q.origin.type, "simulated");
    assert.ok(q.answers[0].points > q.answers[1].points, `${q.id}: Spitzenantwort eindeutig`);
    for (const a of q.answers) assert.ok(a.de.length <= 27 && a.pl.length <= 27, `${q.id}: ${a.de} / ${a.pl}`);
  }
});
test("Keine Dubletten in der Bibliothek", () => {
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.equal(S.compare(all[i], all[j]), null, `${all[i].id} / ${all[j].id}`);
});
test("Suche findet jede Antwort und jedes Synonym auf Deutsch und Polnisch", () => {
  for (const q of all) for (const a of q.answers) for (const t of [a.de, a.pl, ...a.synDe, ...a.synPl]) assert.equal(S.findAnswers(q, t)[0].answer.id, a.id, `${q.id}: ${t}`);
});
test("Suche verzeiht Akzente, Umlaute, Tippfehler und Anfänge", () => {
  const q = all.find((x) => x.id === "UR01");
  const top = (t) => S.findAnswers(q, t)[0]?.answer.de;
  assert.equal(top("recznik"), "Handtuch");
  assert.equal(top("Hantuch"), "Handtuch");
  assert.equal(top("sonnenkreme"), "Sonnencreme");
  assert.equal(top("stroj kapielowy"), "Badesachen");
  assert.equal(top("okul"), "Sonnenbrille");
  assert.equal(top("ein Buch"), "Buch");
  assert.equal(top("książki"), "Buch");
  assert.equal(top("Elefant"), undefined);
  assert.equal(top(""), undefined);
  assert.equal(S.normalize("Schlüssel"), S.normalize("SCHLUESSEL"));
});
test("Duplikatprüfung: gleich, fast gleich, umformuliert, nur eine Sprache", () => {
  const q = all.find((x) => x.id === "UR01");
  const kind = (n) => S.findDuplicates(n, all)[0]?.hit.kind;
  assert.equal(kind(copy(q)), "identical");
  assert.equal(kind(copy(q, { de: "völlig anderer Text", answers: [] })), "identical", "polnische Fassung genügt");
  assert.ok(kind(copy(q, { de: "Was nimmst du mit zum Strand?", pl: "Co zabierasz na plaże?" })));
  assert.equal(kind(copy(q, { de: "Welche Dinge packt man für einen Badetag ein?", pl: "Co pakujemy, jadąc się kąpać?" })), "content");
  assert.equal(kind({ id: "N", de: "Was hört man in der Oper?", pl: "Co słychać w operze?", answers: [] }), undefined);
});
test("Import: gültige rein, Fehler und Dubletten raus, CSV und JSON verlustfrei", () => {
  const neu = { de: "Was hört man in der Oper?", pl: "Co słychać w operze?", category: "freizeit", answers: [{ de: "Arie", pl: "aria", points: 40 }, { de: "Orchester", pl: "orkiestra", points: 30 }, { de: "Husten", pl: "kaszel", points: 20 }] };
  const r = L.checkImport([neu, { ...neu, de: "Was hört man in der Oper" }, { de: "Nur Text?", pl: "", answers: [] }, copy(all[3])], all);
  assert.equal(r.accepted.length, 1);
  assert.deepEqual(r.rejected.map((x) => x.errors[0]), ["duplicate", "questionText", "duplicate"]);
  const twice = { ...neu, answers: [...neu.answers, { de: "Die Arie", pl: "aria", points: 5 }] };
  assert.ok(L.sanitize(twice).errors.includes("duplicateAnswers"));
  const back = L.fromCsv(L.toCsv(all)).map((q) => L.sanitize(q).question);
  assert.deepEqual(back, all.map((q) => L.sanitize(q).question));
  assert.deepEqual(L.parseImport(JSON.stringify({ questions: all })), JSON.parse(JSON.stringify(all)));
  assert.throws(() => L.parseImport("a;b\n1;2"));
});
test("Echte Umfrage: zählt, ordnet zu und kennzeichnet die Herkunft", () => {
  const q = all.find((x) => x.id === "UR01");
  const t = L.tallySurvey(q, "Handtuch;30\nręcznik;10\nSonnencreme\nsonnencreme\nHund;5\nHunde;3\n");
  assert.equal(t.n, 50);
  assert.equal(t.known.find((k) => k.id === "a1").count, 40);
  assert.equal(t.known.find((k) => k.id === "a2").count, 2);
  assert.deepEqual(t.groups.map((g) => g.count), [8]);
  const s = L.applySurvey(q, t, [{ de: "Hund", pl: "pies", count: 8 }], { source: "Familie", date: "2026-12-24" });
  assert.deepEqual(s.answers.map((a) => a.points), [80, 16, 4]);
  assert.deepEqual(s.origin, { type: "survey", n: 50, source: "Familie", date: "2026-12-24" });
  assert.deepEqual(L.sanitize(s).errors, []);
});
test("Auswahl: keine Wiederholung, Verlauf wird gemieden, Kategorien gelten", () => {
  const main = all.filter((q) => q.kind === "main");
  const history = Object.fromEntries(main.slice(0, 170).map((q, i) => [q.id, i + 1]));
  const p = L.pick(all, { n: 30, history });
  assert.equal(new Set(p.map((q) => q.id)).size, 30);
  assert.ok(p.every((q) => !history[q.id]), "erst alle ungespielten");
  const old = Object.fromEntries(main.map((q, i) => [q.id, i + 1]));
  assert.ok(L.pick(all, { n: 5, history: old }).length === 5, "auch wenn alles gespielt wurde");
  assert.ok(L.pick(all, { n: 8, categories: ["tiere", "sport"] }).every((q) => ["tiere", "sport"].includes(q.category)));
  assert.equal(L.pick(all, { n: 14, categories: ["tiere"] }).length, 14, "füllt bei Bedarf auf");
  assert.equal(new Set(L.pick(all, { n: 5, kind: "final" }).map((q) => q.category)).size, 5);
});
