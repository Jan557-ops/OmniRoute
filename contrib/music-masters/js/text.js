/* Titel und Namen vergleichen: Schreibweisen, Remixe, Livefassungen, Dateinamen. Ohne Browser testbar. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const FOLD = { ß: "ss", ł: "l", ø: "o", æ: "ae", œ: "oe", đ: "d", ð: "d", þ: "th", ı: "i" };
  const VERSION =
    /\b(re-?mix(ed)?|re-?master(ed)?|live|edit|version|fassung|mix|feat|ft|featuring|acoustic|akustik|unplugged|instrumental|karaoke|demo|extended|radio|mono|stereo|bonus|official|offiziell\w*|lyrics?|video|audio|hd|hq|4k|deluxe|re-?recorded|single|album|soundtrack|from|aus dem|z filmu|cover|reprise|club|dub|sped up|slowed|nightcore|anniversary|taylor's|\d{4})\b/i;

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[ßłøæœđðþı]/g, (c) => FOLD[c])
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’`´]/g, "")
      .replace(/&|\+/g, " ")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }
  // Entfernt Zusätze wie „(Live 2011)“, „- Radio Edit“ oder „feat. X“, lässt echte Klammern im Titel stehen
  function base(title) {
    let t = String(title || "").replace(/[([{]([^)\]}]*)[)\]}]/g, (all, inner) =>
      VERSION.test(inner) ? " " : all
    );
    for (let cut = true; cut;) {
      cut = false;
      const m = t.match(/^(.+?)\s+[-–—|]\s+([^-–—|]+)$/);
      if (m && VERSION.test(m[2])) {
        t = m[1];
        cut = true;
      }
    }
    return t.replace(/\s+(feat|ft|featuring)\.?\s.+$/i, "").trim();
  }
  const squeeze = (s) =>
    norm(s)
      .replace(/^(the|a|der|die|das) (?=\S)/, "")
      .replace(/\b(and|und|i|y|e|n)\b/g, "")
      .replace(/ /g, "");
  // Alle Schlüssel, unter denen ein Song als „derselbe“ gilt; beim Import tausendfach gebraucht, daher gemerkt
  const keyMemo = new Map();
  function titleKeys(song) {
    const id = [song.title].concat(song.alts || []).join("\n");
    let k = keyMemo.get(id);
    if (!k) {
      if (keyMemo.size > 5000) keyMemo.clear();
      keyMemo.set(id, (k = makeKeys(song)));
    }
    return k;
  }
  function makeKeys(song) {
    const out = new Set();
    for (const t of [song.title].concat(song.alts || [])) {
      const b = base(t);
      for (const v of [b, b.replace(/[([{][^)\]}]*[)\]}]/g, " ")]) {
        const k = squeeze(v) || norm(v).replace(/ /g, "");
        if (k) out.add(k);
      }
    }
    return [...out];
  }
  function dice(a, b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const m = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const g = a.slice(i, i + 2);
      m.set(g, (m.get(g) || 0) + 1);
    }
    let hit = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const g = b.slice(i, i + 2),
        n = m.get(g) || 0;
      if (n) {
        hit++;
        m.set(g, n - 1);
      }
    }
    return (2 * hit) / (a.length + b.length - 2);
  }
  const artistNames = (song) => [song.artist].concat(song.artistAlts || []);
  function artistScore(song, artist) {
    const parts = (s) =>
      [s]
        .concat(String(s).split(/\s*(?:,|&|;|\/|\bfeat\.?|\bft\.?|\bund\b|\band\b)\s*/i))
        .map(squeeze)
        .filter(Boolean);
    let best = 0;
    const mine = artistNames(song).flatMap(parts);
    for (const x of parts(artist)) for (const y of mine) best = Math.max(best, dice(x, y));
    return best;
  }

  // Dateiname → mögliche Paare (Titel, Interpret)
  function fromFilename(name) {
    let s = String(name)
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    s = s.replace(/^\s*(\d{1,3}[-.]\d{1,3}|\d{1,3})\s*[-.)\s]\s*(?=\S)/, (all, n, at, str) =>
      /^\d+\s+(luftballons|jahren|kleine|nackte|millionen)/i.test(str) ? all : ""
    );
    const p = s
      .split(/\s+[-–—]\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (p.length >= 3 && VERSION.test(p[p.length - 1])) p.pop();
    if (p.length >= 3 && /^\d+$/.test(p[0])) p.shift();
    if (p.length === 1) return [{ title: p[0], artist: "" }];
    if (p.length === 2)
      return [
        { artist: p[0], title: p[1] },
        { artist: p[1], title: p[0] },
      ];
    return [
      { artist: p[0], title: p.slice(1).join(" - ") },
      { artist: p[0], title: p[p.length - 1] },
      { artist: p[1], title: p[2] },
    ];
  }

  /* Datei einem Song zuordnen. guesses: [{title, artist}], beste Vermutung zuerst.
     sure = Titel und Interpret passen; sonst nur Vorschlag, den die Moderation bestätigt. */
  function matchSong(guesses, songs) {
    let best = null;
    for (const g of guesses) {
      const keys = titleKeys({ title: g.title });
      if (!keys.length) continue;
      for (const song of songs) {
        let t = 0;
        // Bei sehr verschiedener Länge sind 0,8 unerreichbar
        for (const a of titleKeys(song))
          for (const b of keys)
            if (Math.min(a.length, b.length) * 1.5 >= Math.max(a.length, b.length) - 1)
              t = Math.max(t, dice(a, b));
        if (t < 0.8) continue;
        const a = g.artist ? artistScore(song, g.artist) : 0;
        const score = t * 2 + a;
        if (!best || score > best.score + 1e-9)
          best = {
            song,
            score,
            title: t,
            artist: a,
            sure: t >= 0.86 && a >= 0.72,
            hasArtist: !!g.artist,
          };
      }
    }
    if (!best) return null;
    if (best.sure) return best;
    // ohne Interpret nur bei exaktem, eindeutigem Titel vorschlagen
    return best.title === 1 && !best.hasArtist ? best : null;
  }
  // Genre-Angaben wie "Schlager", "Deutschrap" oder "Disco Polo" sagen mehr über die Sprache als einzelne Wörter
  function guessLang(title, artist, genre) {
    const s = `${title} ${artist}`;
    if (/[ąęłńśźż]/i.test(s)) return "pl";
    if (/polsk|polish|disco polo/i.test(genre || "")) return "pl";
    if (/schlager|deutsch|german|volksmusik|\bndw\b|neue deutsche/i.test(genre || "")) return "de";
    if (
      /[äöüß]/i.test(s) ||
      /\b(ich|du|und|nicht|der|die|das|ein|eine|mein|meine|dein|deine|unser|unsere|wir|sie|er|mit|auf|für|ist|sind|bist|kein|keine|wenn|liebe|lied|nacht|leben|immer|heute)\b/i.test(
        title
      )
    )
      return "de";
    return "en";
  }
  const hash = (s) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    return (h >>> 0).toString(36);
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  MM.text = {
    norm,
    base,
    squeeze,
    titleKeys,
    dice,
    artistScore,
    fromFilename,
    matchSong,
    guessLang,
    hash,
    esc,
  };
})();
