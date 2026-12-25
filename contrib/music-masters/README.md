# Music Masters | Mistrzowie Muzyki

Musikquizshow für Familie und Freunde: 2 bis 10 Personen, eine Moderation, ein Beamer oder Fernseher. Deutsch und Polnisch. Eigenständiges Projekt, unabhängig von OmniRoute.

## Spielen

`index.html` per Doppelklick in Chrome oder Edge öffnen. Kein Server, kein Internet, kein Konto.

1. **Neues Spiel** wählen, Namen und Sprachen eintragen, **Show starten**.
2. Das Leinwandfenster auf den Beamer ziehen und einmal hineinklicken (Vollbild). Unter Windows vorher `Windows + P` und „Erweitern“, am Mac „Bildschirme synchronisieren“ ausschalten.
3. Moderiert wird am Laptop: Dort stehen Lösung, Schaltflächen und Tasten.

**Nur ein Bildschirm?** „Ein Bildschirm“ wählen. Lösungen bleiben dann verborgen, das **Moderationsblatt** lässt sich vorher ausdrucken.

## Musik

Das Spiel bringt 623 Songs als reine Angaben mit (Titel, Interpret, Jahr), aber keine Aufnahmen. Wählbar wird ein Song erst mit einer eigenen Datei:

- **Musikbibliothek** öffnen, Berechtigung bestätigen, Dateien oder ganze Ordner hineinziehen (MP3, WAV, M4A, OGG).
- Zugeordnet wird nach den Angaben in der Datei oder dem Dateinamen, zum Beispiel `Interpret - Titel.mp3`. Unbekannte Songs kommen als eigene Songs dazu.
- **Bearbeiten** zeigt die Wellenform: Startpunkt anklicken und vorhören.
- „Bitte prüfen“ sammelt unsichere Zuordnungen und neue Songs.

Die Dateien bleiben im Browser dieses Rechners. „Bibliothek sichern“ speichert Zuordnungen, Startpunkte und eigene Songs, nicht die Musik selbst.

Zum sofortigen Ausprobieren gibt es 50 gemeinfreie Melodien, die das Spiel selbst erzeugt. Eine Standardshow mit sechs Personen braucht 62 passende Songs. Reicht die Musik nicht, passt „Show automatisch anpassen“ die Runden an.

## Tasten

| Taste        | Wirkung                                                     |
| ------------ | ----------------------------------------------------------- |
| 1 bis 9, 0   | Spieler 1 bis 10                                            |
| Leertaste    | Musik starten oder anhalten                                 |
| R, B, X, K   | richtig, Titel und Interpret richtig, falsch, keine Antwort |
| Enter oder N | nächster Schritt                                            |
| A, S, Z      | auflösen, überspringen, rückgängig                          |
| T, M, F, L   | Uhr anhalten, Ton aus, Vollbild, Sprache wechseln           |

Sekundenwette und Jahrzehnt: erst die Spielertaste, dann die Zahl. Alle Tasten außer den Ziffern sind in den Einstellungen änderbar.

## Entwickeln

```bash
npm test
npm run test:e2e
npm run build
```

`test:e2e` braucht Playwright mit Chromium und ffmpeg. `npm run build` packt alles in `dist/music-masters.html`. Mit `MM_PAGE=<Adresse>` prüft `test:e2e` diese Datei.

- `data/` Songangaben und Noten der Probemusik
- `js/engine.js` Spielregeln ohne Oberfläche; `view()` liefert der Leinwand nur, was sie zeigen darf
- `js/audio.js`, `synth.js`, `sound.js` Wiedergabe, Probemusik, Klänge
- `js/library.js`, `tags.js`, `text.js` Import und Zuordnung
- `js/stage.js` Leinwand, `js/host.js` Regiepult, `js/menu.js` Menüs, `js/app.js` Ablauf
- `js/store.js` Speicher und Verbindung der Fenster, `js/i18n.js` alle Texte

Grafiken, Klänge und Logo sind eigens für das Spiel entstanden. Schriften: Righteous, Barlow Semi Condensed und DSEG7 (SIL Open Font License, siehe `assets/fonts/LIZENZEN.txt`).
