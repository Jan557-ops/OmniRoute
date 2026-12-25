/* Die Spiele der Plattform. Ein neues Spiel braucht nur einen Eintrag hier.
   path = Startseite, probe = Stylesheet daneben, an dem die Auswahl erkennt, dass das Spiel da ist.
   Spiele werden nur verlinkt und nie verändert. home: Das Spiel kennt den Rückweg (?home=...). */
window.GAMES = [
  {
    id: "music",
    path: "../music-masters/index.html",
    probe: "../music-masters/css/fonts.css",
    home: true,
    art: "vinyl",
    a: "#7a3df0",
    b: "#150f4d",
    g: "#f6c445",
    name: "Music Masters",
    de: [
      "Mistrzowie Muzyki",
      "Songs erkennen, auf Sekunden wetten, im Finale sieben Titel in 30 Sekunden.",
    ],
    pl: [
      "Mistrzowie Muzyki",
      "Rozpoznawaj piosenki, obstawiaj sekundy, w finale siedem tytułów w 30 sekund.",
    ],
  },
  {
    id: "family",
    path: "../familienquiz/index.html",
    probe: "../familienquiz/css/fonts.css",
    art: "board",
    a: "#0f7c86",
    b: "#061b30",
    g: "#ffb52e",
    name: "Hallo Halo",
    de: [
      "Familienquiz",
      "Zwei Teams suchen die häufigsten Antworten. Zweisprachig, mit Buzzerduell und Finale.",
    ],
    pl: [
      "Quiz rodzinny",
      "Dwie drużyny szukają najczęstszych odpowiedzi. Dwujęzycznie, z pojedynkiem i finałem.",
    ],
  },
  {
    id: "school",
    path: "../ddr-schulquiz/dist/index.html",
    probe: "",
    art: "chalk",
    a: "#3f7a52",
    b: "#16301f",
    g: "#f5efd8",
    name: "Zurück in die Schule",
    de: ["DDR-Schulquiz", "Durch zwölf Klassen und sechzehn Fächer an der Schultafel."],
    pl: [
      "Quiz szkolny z NRD",
      "Dwanaście klas i szesnaście przedmiotów przy szkolnej tablicy. Po niemiecku.",
    ],
  },
  {
    id: "jeopardy",
    path: "",
    probe: "",
    art: "grid",
    a: "#2f5bd8",
    b: "#0c1c57",
    g: "#ffd76a",
    name: "Jeopardy",
    de: ["Eigenes Spiel", "Trage hier einmal ein, wo dein Jeopardy liegt."],
    pl: ["Własna gra", "Wpisz tu raz, gdzie znajduje się twoje Jeopardy."],
  },
];
