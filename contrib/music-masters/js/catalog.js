/* Songkatalog: Metadaten aufbereiten, Kategorien, Jahrzehnte, Filter. Ohne Browser testbar. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const T = MM.text;
  const list = (s, sep) =>
    s
      ? s
          .split(sep || ";")
          .map((x) => x.trim())
          .filter(Boolean)
      : [];

  const GENRES = {
    pop: ["Pop", "Pop"],
    rock: ["Rock", "Rock"],
    dpop: ["Deutschpop", "Niemiecki pop"],
    schlager: ["Schlager", "Szlagiery niemieckie"],
    rap: ["Deutschrap", "Niemiecki rap"],
    classic: ["Internationale Klassiker", "Światowe klasyki"],
    disco: ["Disco", "Disco"],
    dance: ["Dance", "Dance"],
    film: ["Film und Serie", "Film i serial"],
    summer: ["Sommerhits", "Hity lata"],
    party: ["Partyhits", "Hity imprezowe"],
    xmas: ["Weihnachten", "Święta"],
    musical: ["Musical", "Musical"],
    esc: ["Eurovision", "Eurowizja"],
    ohw: ["One-Hit-Wonder", "Gwiazdy jednego hitu"],
    klassik: ["Klassische Musik", "Muzyka klasyczna"],
    folk: ["Volks- und Kinderlieder", "Piosenki ludowe i dziecięce"],
  };
  const DECADES = [1900, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
  const LANGS = ["en", "de", "pl", "it", "es", "fr", "pt", "xx"];

  const pool = (s) => (s.lang === "de" || s.lang === "pl" ? s.lang : "int");
  const decade = (s) => (!s.year ? 0 : s.year < 1960 ? 1900 : Math.floor(s.year / 10) * 10);

  const dec = (d) => (s) => decade(s) === d;
  const gen =
    (...g) =>
    (s) =>
      g.some((x) => s.genres.includes(x));
  // Kategorien der zweiten Runde
  const CATS = [
    {
      id: "de",
      de: "Deutsche Hits",
      pl: "Niemieckie hity",
      icon: "mic",
      hue: 45,
      test: (s) => pool(s) === "de" && !gen("klassik", "folk")(s),
    },
    {
      id: "d80",
      de: "Musik der 80er",
      pl: "Muzyka lat 80.",
      icon: "tape",
      hue: 320,
      test: dec(1980),
    },
    {
      id: "d90",
      de: "Musik der 90er",
      pl: "Muzyka lat 90.",
      icon: "cd",
      hue: 175,
      test: dec(1990),
    },
    {
      id: "int",
      de: "Internationale Hits",
      pl: "Światowe hity",
      icon: "globe",
      hue: 210,
      test: (s) => pool(s) === "int" && !gen("klassik", "folk")(s),
    },
    {
      id: "schlager",
      de: "Schlager",
      pl: "Szlagiery",
      icon: "heart",
      hue: 345,
      test: gen("schlager"),
    },
    {
      id: "rock",
      de: "Rockklassiker",
      pl: "Klasyki rocka",
      icon: "guitar",
      hue: 12,
      test: gen("rock"),
    },
    { id: "summer", de: "Sommerhits", pl: "Hity lata", icon: "sun", hue: 38, test: gen("summer") },
    { id: "film", de: "Filmhits", pl: "Hity filmowe", icon: "film", hue: 265, test: gen("film") },
    {
      id: "d60",
      de: "Musik der 60er",
      pl: "Muzyka lat 60.",
      icon: "vinyl",
      hue: 28,
      test: dec(1960),
    },
    {
      id: "d70",
      de: "Musik der 70er",
      pl: "Muzyka lat 70.",
      icon: "disco",
      hue: 290,
      test: dec(1970),
    },
    {
      id: "d00",
      de: "Musik der 2000er",
      pl: "Muzyka lat 2000.",
      icon: "phones",
      hue: 195,
      test: dec(2000),
    },
    {
      id: "d10",
      de: "2010 bis heute",
      pl: "Od 2010 do dziś",
      icon: "wave",
      hue: 155,
      test: (s) => s.year >= 2010,
    },
    {
      id: "party",
      de: "Partyhits",
      pl: "Hity imprezowe",
      icon: "disco",
      hue: 305,
      test: gen("party"),
    },
    {
      id: "dance",
      de: "Disco und Dance",
      pl: "Disco i dance",
      icon: "wave",
      hue: 185,
      test: gen("disco", "dance"),
    },
    { id: "rap", de: "Deutschrap", pl: "Niemiecki rap", icon: "mic", hue: 95, test: gen("rap") },
    {
      id: "pl",
      de: "Polnische Hits",
      pl: "Polskie hity",
      icon: "star",
      hue: 355,
      test: (s) => pool(s) === "pl",
    },
    {
      id: "xmas",
      de: "Weihnachtsmusik",
      pl: "Muzyka świąteczna",
      icon: "snow",
      hue: 140,
      test: gen("xmas"),
    },
    {
      id: "musical",
      de: "Musicalmusik",
      pl: "Musicale",
      icon: "mask",
      hue: 275,
      test: gen("musical"),
    },
    { id: "esc", de: "Eurovision", pl: "Eurowizja", icon: "star", hue: 225, test: gen("esc") },
    {
      id: "ohw",
      de: "One-Hit-Wonder",
      pl: "Gwiazdy jednego hitu",
      icon: "star",
      hue: 60,
      test: gen("ohw"),
    },
    {
      id: "klassik",
      de: "Klassische Musik",
      pl: "Muzyka klasyczna",
      icon: "note",
      hue: 40,
      test: gen("klassik"),
    },
    {
      id: "folk",
      de: "Volks- und Kinderlieder",
      pl: "Piosenki ludowe i dziecięce",
      icon: "note",
      hue: 120,
      test: gen("folk"),
    },
    {
      id: "old",
      de: "Lieder von anno dazumal",
      pl: "Piosenki z dawnych lat",
      icon: "vinyl",
      hue: 30,
      test: dec(1900),
    },
  ];
  const cat = (id) => CATS.find((c) => c.id === id);

  function parse(row, demo) {
    const c = row.split("|").map((x) => x.trim());
    const film = !demo && c[8] ? c[8].split(" / ") : null;
    const s = {
      id: (demo ? "d" : "c") + T.hash(c[0] + "|" + c[1]),
      title: c[0],
      artist: c[1],
      year: +c[2],
      genres: list(c[3], ","),
      lang: c[4],
      diff: +c[5],
      alts: list(c[6]),
      artistAlts: demo ? [] : list(c[7]),
      film: film ? { de: film[0], pl: film[1] || film[0] } : null,
    };
    if (demo) {
      s.demo = true;
      s.trad = /volkslied|gospel/i.test(s.artist);
      s.score = { sound: c[7], bpm: +c[8], key: c[9], meter: +c[10], pickup: +c[11], notes: c[12] };
    }
    return s;
  }
  const builtin = (MM.rows || [])
    .map((r) => parse(r))
    .concat((MM.demoRows || []).map((r) => parse(r, true)));

  // Passt ein Song zu den Einstellungen einer Partie?
  function allowed(s, cfg) {
    if (s.demo && cfg.demo === false) return false;
    if (cfg.decades && !cfg.decades.includes(decade(s) || 1900)) return false;
    if (cfg.genres && !s.genres.some((g) => cfg.genres.includes(g))) return false;
    if (!(cfg.mix[pool(s)] > 0)) return false;
    return cfg.diff === "hard" || (cfg.diff === "easy" ? s.diff <= 1 : s.diff <= 2);
  }
  MM.catalog = { GENRES, DECADES, LANGS, CATS, cat, pool, decade, builtin, allowed, parse };
})();
