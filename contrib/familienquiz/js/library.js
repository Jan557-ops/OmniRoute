/* Fragenbibliothek: Textformat der mitgelieferten Fragen, Prüfung, Import/Export, Umfragen, Auswahl. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});

  const CATEGORIES = [
    ["alltag", "Alltag", "Codzienność"],
    ["familie", "Familie", "Rodzina"],
    ["essen", "Essen und Getränke", "Jedzenie i napoje"],
    ["deutschland", "Deutschland", "Niemcy"],
    ["polen", "Polen", "Polska"],
    ["urlaub", "Urlaub", "Wakacje"],
    ["schule", "Schule", "Szkoła"],
    ["berufe", "Berufe", "Zawody"],
    ["tiere", "Tiere", "Zwierzęta"],
    ["sport", "Sport", "Sport"],
    ["weihnachten", "Weihnachten", "Boże Narodzenie"],
    ["haushalt", "Haushalt", "Dom i porządki"],
    ["beziehungen", "Beziehungen", "Związki"],
    ["freizeit", "Freizeit", "Czas wolny"],
    ["kindheit", "Kindheit", "Dzieciństwo"],
    ["technik", "Technik", "Technika"],
    ["lustig", "Lustiger Alltag", "Śmieszne sytuacje"],
    ["gewohnheiten", "Gewohnheiten", "Przyzwyczajenia"],
    ["reisen", "Reisen", "Podróże"],
    ["feste", "Feste und Traditionen", "Święta i tradycje"],
  ].map(([id, de, pl]) => ({ id, de, pl }));
  const isCategory = (id) => CATEGORIES.some((c) => c.id === id);

  const builtin = [];

  /* Kompaktes Textformat:
       # kategorie [final]
       ID Deutsche Frage | Polnische Frage
       34 Antwort; Synonym, Synonym | odpowiedź; synonim, synonim   */
  function parse(text) {
    const out = [];
    let cat = null, kind = "main", q = null;
    const side = (t) => {
      const [main, syn] = t.split(";");
      return [main.trim(), (syn || "").split(",").map((x) => x.trim()).filter(Boolean)];
    };
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line[0] === "#") {
        const [c, k] = line.slice(1).trim().split(/\s+/);
        cat = c;
        kind = k === "final" ? "final" : "main";
        continue;
      }
      const [de, pl] = line.split("|");
      if (pl == null) throw new Error("Zeile ohne |: " + line);
      const m = /^(\d+)\s+(.*)$/.exec(de.trim());
      if (m) {
        const [d, synDe] = side(m[2]);
        const [p, synPl] = side(pl);
        q.answers.push({ id: "a" + (q.answers.length + 1), de: d, pl: p, synDe, synPl, points: +m[1] });
      } else {
        const sp = de.trim().indexOf(" ");
        q = { id: de.trim().slice(0, sp), kind, category: cat, de: de.trim().slice(sp + 1), pl: pl.trim(), answers: [], origin: { type: "simulated" } };
        out.push(q);
      }
    }
    return out;
  }
  const add = (text) => builtin.push(...parse(text));

  // ---- Prüfen und Vereinheitlichen ---------------------------------------
  const str = (x) => String(x == null ? "" : x).replace(/\s+/g, " ").trim();
  const list = (x) => (Array.isArray(x) ? x : str(x).split(/[,;/]/)).map(str).filter(Boolean);
  function newId() {
    return "E" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  /* Gibt {question, errors:[code]} zurück. Antworten werden nach Punkten sortiert, IDs bleiben erhalten. */
  function sanitize(raw) {
    const errors = [];
    const q = {
      id: str(raw.id) || newId(),
      kind: raw.kind === "final" ? "final" : "main",
      category: isCategory(raw.category) ? raw.category : "alltag",
      de: str(raw.de),
      pl: str(raw.pl),
      answers: [],
      origin: { type: "simulated" },
    };
    const o = raw.origin || {};
    if (o.type === "survey") q.origin = { type: "survey", n: Math.max(0, Math.round(+o.n) || 0), source: str(o.source), date: str(o.date) };
    const used = new Set();
    for (const a of Array.isArray(raw.answers) ? raw.answers : []) {
      if (!a) continue;
      const de = str(a.de), pl = str(a.pl);
      if (!de && !pl) continue;
      let id = str(a.id);
      if (!id || used.has(id)) for (let n = 1; ; n++) if (!used.has("a" + n)) { id = "a" + n; break; }
      used.add(id);
      const points = Math.round(+a.points);
      q.answers.push({ id, de, pl, synDe: list(a.synDe || []), synPl: list(a.synPl || []), points: Number.isFinite(points) ? points : 0 });
    }
    q.answers.sort((x, y) => y.points - x.points);
    if (!q.de || !q.pl) errors.push("questionText");
    if (q.answers.length < 3 || q.answers.length > 8) errors.push("answerCount");
    if (q.answers.some((a) => !a.de || !a.pl)) errors.push("answerText");
    if (q.answers.some((a) => a.points < 1 || a.points > 100)) errors.push("points");
    if (q.answers.reduce((s, a) => s + a.points, 0) > 100) errors.push("sum");
    if (HH.search.duplicateAnswers(q).length) errors.push("duplicateAnswers");
    return { question: q, errors };
  }

  // ---- CSV ---------------------------------------------------------------
  function parseCsv(text) {
    text = String(text).replace(/^\ufeff/, "");
    const first = text.split(/\r?\n/, 1)[0];
    const sep = [";", "\t", ","].map((s) => [first.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = [];
    let row = [], cell = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += c;
      } else if (c === '"') inQ = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  // Eine Zeile je Antwort; Zeilen mit gleicher id gehören zur selben Frage
  const CSV_COLS = ["id", "kind", "category", "question_de", "question_pl", "answer_id", "answer_de", "answer_pl", "synonyms_de", "synonyms_pl", "points", "origin", "survey_n", "survey_source", "survey_date"];
  function toCsv(questions) {
    // Zellen, die eine Tabellenkalkulation als Formel lesen würde, werden mit ' entschärft
    const esc = (v) => '"' + String(v == null ? "" : v).replace(/^([=+@-])/, "'$1").replace(/"/g, '""') + '"';
    const rows = [CSV_COLS.join(";")];
    for (const q of questions) for (const a of q.answers)
      rows.push([q.id, q.kind, q.category, q.de, q.pl, a.id, a.de, a.pl, a.synDe.join(", "), a.synPl.join(", "), a.points, q.origin.type, q.origin.n, q.origin.source, q.origin.date].map(esc).join(";"));
    return "\ufeff" + rows.join("\r\n");
  }
  function fromCsv(text) {
    const rows = parseCsv(text);
    const head = rows.shift().map((h) => h.trim().toLowerCase());
    if (!head.includes("question_de") && !head.includes("question_pl")) throw new Error("csvHeader");
    const map = new Map();
    for (const r of rows) {
      const g = (k) => (head.includes(k) ? (r[head.indexOf(k)] || "").trim().replace(/^'([=+@-])/, "$1") : "");
      const key = g("id") || g("question_de") || g("question_pl");
      if (!map.has(key)) map.set(key, { id: g("id"), kind: g("kind"), category: g("category").toLowerCase(), de: g("question_de"), pl: g("question_pl"), answers: [], origin: { type: g("origin"), n: g("survey_n"), source: g("survey_source"), date: g("survey_date") } });
      map.get(key).answers.push({ id: g("answer_id"), de: g("answer_de"), pl: g("answer_pl"), synDe: g("synonyms_de"), synPl: g("synonyms_pl"), points: g("points") });
    }
    return [...map.values()];
  }
  function parseImport(text) {
    const t = String(text).trim();
    if (t[0] === "{" || t[0] === "[") {
      const j = JSON.parse(t);
      const arr = Array.isArray(j) ? j : j.questions;
      if (!Array.isArray(arr)) throw new Error("jsonFormat");
      return arr;
    }
    return fromCsv(t);
  }

  /* Prüft importierte Fragen gegen Bestand und gegeneinander. */
  function checkImport(rawList, existing) {
    const accepted = [], rejected = [];
    const byId = new Map(existing.map((q) => [q.id, q]));
    for (const raw of rawList) {
      const { question: q, errors } = sanitize(raw || {});
      if (errors.length) { rejected.push({ question: q, errors }); continue; }
      const dup = HH.search.findDuplicates(q, accepted.concat(existing))[0];
      if (dup) { rejected.push({ question: q, errors: ["duplicate"], dup: dup.question, kind: dup.hit.kind }); continue; }
      const old = byId.get(q.id);
      if (accepted.some((x) => x.id === q.id)) q.id = newId();
      accepted.push(q);
      if (old && JSON.stringify(old) === JSON.stringify(q)) { accepted.pop(); rejected.push({ question: q, errors: ["unchanged"] }); }
    }
    return { accepted, rejected };
  }

  // ---- Echte Umfragen ----------------------------------------------------
  /* Text: eine Antwort je Zeile, wahlweise mit Anzahl ("Handtuch;34"). Ordnet sie den vorhandenen
     Antworten zu und fasst den Rest zu neuen Vorschlägen zusammen. */
  function tallySurvey(question, text) {
    const known = new Map(question.answers.map((a) => [a.id, 0]));
    const groups = [];
    let n = 0;
    for (const raw of String(text).split(/\r?\n/)) {
      const m = /^(.*?)(?:\s*[;\t]\s*(\d+))?\s*$/.exec(raw);
      const label = str(m[1]).replace(/^"|"$/g, "");
      const count = m[2] ? +m[2] : 1;
      if (!label || !count) continue;
      n += count;
      const hit = HH.search.findAnswers(question, label)[0];
      if (hit && hit.score >= 0.8) { known.set(hit.answer.id, known.get(hit.answer.id) + count); continue; }
      const g = groups.find((x) => HH.search.formScore(HH.search.normalize(label), x.label) >= 0.8);
      if (g) g.count += count;
      else groups.push({ label, count });
    }
    groups.sort((a, b) => b.count - a.count);
    return { n, known: question.answers.map((a) => ({ id: a.id, count: known.get(a.id) })), groups };
  }
  /* Antworten mit Zählung -> Punkte je 100 Befragte, höchstens acht, Einzelnennungen unter 1 Punkt fallen weg. */
  function applySurvey(question, tally, extra, meta) {
    const rows = tally.known.map((k) => Object.assign({}, question.answers.find((a) => a.id === k.id), { count: k.count }));
    for (const e of extra || []) rows.push({ de: e.de, pl: e.pl, synDe: [], synPl: [], count: e.count });
    const answers = rows
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map((r) => ({ id: r.id, de: r.de, pl: r.pl, synDe: r.synDe, synPl: r.synPl, points: Math.floor((r.count / tally.n) * 100 + 0.5) }))
      .filter((r) => r.points >= 1);
    // Rundung darf die Summe nicht über 100 heben
    let over = answers.reduce((s, a) => s + a.points, 0) - 100;
    for (let i = 0; over > 0 && i < answers.length; i++) { answers[i].points -= 1; over -= 1; }
    return Object.assign({}, question, { answers, origin: { type: "survey", n: tally.n, source: str(meta && meta.source), date: str(meta && meta.date) } });
  }

  // ---- Auswahl -----------------------------------------------------------
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /* Wählt n Fragen: ungespielte zuerst, danach die am längsten nicht gespielten; reihum durch die
     Kategorien; nie zwei inhaltlich ähnliche. history: {id: Zeitstempel} */
  function pick(all, opt) {
    const { n, kind = "main", categories = [], history = {}, exclude = [], rng = Math.random } = opt;
    const skip = new Set(exclude);
    const chosen = [];
    const avoid = all.filter((q) => skip.has(q.id));
    const take = (pool) => {
      const byCat = new Map();
      for (const q of shuffle(pool, rng)) (byCat.get(q.category) || byCat.set(q.category, []).get(q.category)).push(q);
      const cats = shuffle([...byCat.keys()], rng);
      for (const c of cats) byCat.get(c).sort((a, b) => (history[a.id] || 0) - (history[b.id] || 0));
      while (chosen.length < n) {
        // Kategorien, deren nächste Frage am längsten zurückliegt, zuerst
        const heads = cats.filter((c) => byCat.get(c).length);
        if (!heads.length) return;
        const count = (c) => chosen.filter((q) => q.category === c).length;
        heads.sort((a, b) => (history[byCat.get(a)[0].id] ? 1 : 0) - (history[byCat.get(b)[0].id] ? 1 : 0) || count(a) - count(b));
        const q = byCat.get(heads[0]).shift();
        if (chosen.some((x) => HH.search.compare(x, q)) || avoid.some((x) => HH.search.compare(x, q))) continue;
        chosen.push(q);
      }
    };
    const ofKind = all.filter((q) => q.kind === kind && !skip.has(q.id));
    take(categories.length ? ofKind.filter((q) => categories.includes(q.category)) : ofKind);
    // zu wenige in den gewünschten Kategorien: mit anderen auffüllen
    if (chosen.length < n && categories.length) {
      const got = new Set(chosen.map((q) => q.id));
      take(ofKind.filter((q) => !got.has(q.id)));
    }
    return chosen;
  }

  HH.library = { CATEGORIES, builtin, parse, add, sanitize, parseImport, checkImport, toCsv, fromCsv, tallySurvey, applySurvey, pick, newId };
})();
