# Spielauswahl

Eine gemeinsame Startseite für die Quizshows in diesem Ordner. Sie verlinkt die Spiele nur und verändert keines davon. Jedes Spiel läuft weiterhin allein.

`index.html` in Chrome oder Edge öffnen. Nachbarordner mit `music-masters` und `familienquiz` werden erkannt. `ddr-schulquiz` muss vorher gebaut sein und wird im Paket (siehe unten) erkannt, sonst über „Spiel einbinden“. Dort lässt sich auch ein eigenes Jeopardy eintragen, als Dateipfad oder Internetadresse.

## Paket zum Weitergeben

```bash
node tools/build.mjs
```

Der Befehl legt `dist/Spieleabend/` an: `Start.html` und alle vorhandenen Spiele. Andere Orte lassen sich angeben, zum Beispiel `node tools/build.mjs school=/pfad/index.html jeopardy=/pfad/jeopardy.html`.

## Neues Spiel aufnehmen

Einen Eintrag in `games.js` ergänzen. `npm test` prüft die Auswahl im Browser (Playwright mit Chromium).
