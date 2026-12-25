/* Antwortsuche (deutsch + polnisch, tippfehlertolerant) und Duplikatprüfung. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});

  // Akzente weg, ß→ss, ł→l, ae/oe/ue wie ä/ö/ü: "Schluessel" = "Schlüssel", "zolty" = "żółty"
  function normalize(t) {
    return String(t == null ? "" : t)
      .toLowerCase()
      .replace(/ß/g, "ss")
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/([aou])e/g, "$1")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // Optimal String Alignment: Vertauschungen benachbarter Buchstaben zählen als ein Fehler
  function distance(a, b) {
    if (a === b) return 0;
    if (!a.length || !b.length) return a.length + b.length;
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p;
      p = c;
    }
    return p[b.length];
  }

  const FILLER = new Set(
    ("der die das den dem des ein eine einen einem einer und oder im in am an auf zu zum zur mit von vom fur bei man sich es ist sind mein meine sein seine ihr ihre " +
      "na w we z ze do od o u i a lub oraz sie to jest dla po za przy moj moja swoj swoja").split(" ")
  );
  const words = (n) => {
    const all = n.split(" ").filter(Boolean);
    const main = all.filter((w) => !FILLER.has(w));
    return main.length ? main : all;
  };

  function wordScore(q, w) {
    if (q === w) return 1;
    if (q.length >= 2 && w.startsWith(q)) return 0.8 + 0.15 * (q.length / w.length);
    if (w.length >= 4 && q.startsWith(w)) return 0.72 + 0.15 * (w.length / q.length);
    if (q.length >= 4 && w.includes(q)) return 0.72;
    if (w.length >= 4 && q.includes(w)) return 0.66;
    const max = Math.max(q.length, w.length);
    if (max < 4) return 0;
    const d = distance(q, w);
    const allowed = max <= 5 ? 1 : max <= 9 ? 2 : 3;
    // Beugung: gleicher Wortstamm, andere Endung (książka/książki, Hund/Hunde)
    let stem = 0;
    while (stem < q.length && q[stem] === w[stem]) stem++;
    if (stem >= 4 && stem / max >= 0.6) return 0.6 + 0.25 * (stem / max);
    return d <= allowed ? 0.9 * (1 - d / max) : 0;
  }

  function formScore(nq, form) {
    const nf = normalize(form);
    if (!nq || !nf) return 0;
    if (nq === nf || nq.replace(/ /g, "") === nf.replace(/ /g, "")) return 1;
    const Q = words(nq), F = words(nf);
    if (Q.join(" ") === F.join(" ")) return 0.98;
    const best = Q.map((q) => Math.max(...F.map((f) => wordScore(q, f))));
    const avg = best.reduce((x, y) => x + y, 0) / Q.length;
    const cover = Math.min(1, Q.length / F.length);
    return Math.min(0.96, avg * (0.86 + 0.14 * cover));
  }

  const forms = (a) => [a.de, a.pl].concat(a.synDe || [], a.synPl || []).filter(Boolean);

  /* Liefert [{answer, index, score, level, via}], beste zuerst. level: exact | likely | maybe */
  function findAnswers(question, text) {
    const nq = normalize(text);
    if (!nq) return [];
    return question.answers
      .map((answer, index) => {
        let score = 0, via = "";
        for (const f of forms(answer)) {
          const v = formScore(nq, f);
          if (v > score) { score = v; via = f; }
        }
        return { answer, index, score, via, level: score >= 0.95 ? "exact" : score >= 0.7 ? "likely" : "maybe" };
      })
      .filter((r) => r.score >= 0.5)
      .sort((a, b) => b.score - a.score || a.index - b.index);
  }

  // ---- Duplikate ---------------------------------------------------------
  // Floskeln der Fragestellung tragen nichts zum Inhalt bei
  const PHRASE = new Set(
    ("nenne nennen etwas was wie wo wer wen wem woran worauf wofur womit warum welche welches welcher welchen man viele oft gern gerne typisch typische typisches typischer typischerweise " +
      "haufig menschen leute kann hat haben wird werden macht machen tut gibt nicht kein keine noch immer besonders beim als wenn grund ding sache einem dass bekannt " +
      "wymien wymienic cos co jak gdzie kto kogo komu czego czym czemu dlaczego jaki jaka jakie jaki ktory ktora ktore ludzie czesto chetnie typowy typowa typowe zwykle mozna ma maja robi robia " +
      "nie jeszcze zawsze gdy kiedy powod rzecz ktorego ktorej ktorym ktorych znany znana").split(" ")
  );
  const core = (t) => normalize(t).split(" ").filter((w) => w && !FILLER.has(w) && !PHRASE.has(w));
  const stems = (t) => new Set(core(t).map((w) => w.slice(0, 5)));
  function trigrams(t) {
    const s = "  " + core(t).join(" ") + " ";
    const out = new Set();
    for (let i = 0; i < s.length - 2; i++) out.add(s.slice(i, i + 3));
    return out;
  }
  function dice(a, b) {
    if (!a.size || !b.size) return 0;
    let n = 0;
    for (const x of a) if (b.has(x)) n++;
    return (2 * n) / (a.size + b.size);
  }
  const cache = new WeakMap();
  function profile(q) {
    let p = cache.get(q);
    if (!p || p.key !== q.de + "|" + q.pl) {
      p = {
        key: q.de + "|" + q.pl,
        n: [normalize(q.de), normalize(q.pl)],
        s: [stems(q.de), stems(q.pl)],
        t: [trigrams(q.de), trigrams(q.pl)],
        a: (q.answers || []).map((a) => new Set(forms(a).map(normalize).filter(Boolean))),
      };
      cache.set(q, p);
    }
    return p;
  }
  function overlap(A, B) {
    if (!A.length || !B.length) return 0;
    let n = 0;
    for (const x of A) if (B.some((y) => [...x].some((f) => y.has(f)))) n++;
    return n / Math.min(A.length, B.length);
  }

  /* null oder {kind: identical | near | content, score}. Deutsch und Polnisch zählen als dieselbe Frage. */
  function compare(q1, q2) {
    const a = profile(q1), b = profile(q2);
    const ans = overlap(a.a, b.a);
    let tri = 0, stem = 0;
    for (const l of [0, 1]) {
      if (!a.n[l] || !b.n[l]) continue;
      if (a.n[l] === b.n[l]) return { kind: "identical", score: 1 };
      tri = Math.max(tri, dice(a.t[l], b.t[l]));
      stem = Math.max(stem, dice(a.s[l], b.s[l]));
    }
    const noAnswers = !a.a.length || !b.a.length;
    if (tri >= 0.94 || ((tri >= 0.78 || stem >= 0.8) && (noAnswers || ans >= 0.34))) return { kind: "near", score: Math.max(tri, stem) };
    if ((ans >= 0.6 && stem >= 0.34) || (ans >= 0.8 && Math.min(a.a.length, b.a.length) >= 4)) return { kind: "content", score: ans };
    return null;
  }

  function findDuplicates(q, list) {
    return list
      .filter((o) => o !== q && o.id !== q.id)
      .map((o) => ({ question: o, hit: compare(q, o) }))
      .filter((r) => r.hit)
      .sort((x, y) => y.hit.score - x.hit.score);
  }

  // Doppelte Antworten innerhalb einer Frage: Paare [i, j, Form]
  function duplicateAnswers(q) {
    const sets = q.answers.map((a) => new Set(forms(a).map(normalize).filter(Boolean)));
    const out = [];
    sets.forEach((s, i) => {
      for (let j = i + 1; j < sets.length; j++) for (const f of s) if (sets[j].has(f)) { out.push([i, j, f]); break; }
    });
    return out;
  }

  HH.search = { normalize, distance, findAnswers, formScore, compare, findDuplicates, duplicateAnswers };
})();
