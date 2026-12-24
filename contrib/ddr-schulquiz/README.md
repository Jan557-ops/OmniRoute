# Zurück in die Schule | DDR Edition

Mehrspieler-Quiz für einen Spieleabend: 705 Fragen, 12 Klassen, 16 Fächer. Eigenständiges Projekt, unabhängig von OmniRoute.

## Spielen

`dist/index.html` per Doppelklick in Chrome oder Edge öffnen. Es wird weder ein Server noch Internet benötigt.

**Ein Bildschirm:** Laptop per HDMI anschließen, „Vollbild“ drücken (Taste V). Die Lösung erscheint erst nach zweimaligem Klick.

**Zwei Bildschirme:** Anzeige unter Windows auf „Erweitern“ stellen (Windows + P), am Mac die Bildschirmsynchronisierung ausschalten. Im Spiel „Zwei Bildschirme“ wählen, das neue Fenster auf den Fernseher ziehen und hineinklicken. Der Laptop zeigt dann das Lehrerpult mit Lösungen, der Fernseher nur die Tafel.

Tasten: Leertaste Animation überspringen, L Lösung, R richtig, F falsch, N weiter, U rückgängig, K Klassenbuch, P Pause, V Vollbild.

## Entwickeln

```bash
npm ci --ignore-scripts
npm run dev
npm run build
npm test
npm run test:e2e   # nach dem Bauen, benötigt Playwright mit Chromium
```

## Aufbau

- `data/` Fragenkatalog, wird beim Bauen eingebettet. Im Spiel lässt sich unter „Fragen“ eine andere Excel-Datei laden.
- `src/game/` reine Spiellogik
- `src/importer/` Excel-Import mit Prüfung. Spalten: Klasse, Fach, Frage, Lösung
- `src/store/` Zustand, Speicherung, Abgleich zwischen den Fenstern
- `src/audio/` eingebaute, rechnerisch erzeugte Klänge und Musik
- `src/stage/` öffentliche Ansicht, `src/host/` Spielleiter

## Eigene Klänge

Eine mp3-, ogg-, wav- oder m4a-Datei in `src/assets/audio/<kanal>/` legen und neu bauen. Sie ersetzt den eingebauten Klang. Kanäle: musik, glocke, kreide, schwamm, schluessel, glas, lineal, stempel, richtig.
