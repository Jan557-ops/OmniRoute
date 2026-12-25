# Hallo Halo

Zweisprachiges Familienquiz (Deutsch und Polnisch) für einen Laptop und einen großen Bildschirm. Zwei Teams raten die
beliebtesten Antworten, ein Moderator steuert alles. Läuft vollständig offline: kein Server, keine Konten, keine
Handys, keine Installation.

Name, Logo, Schrift, Farben und Klänge sind eigene Arbeiten. Es werden keine Grafiken, Musik oder Fragen einer
Fernsehsendung verwendet. Dieser Ordner ist unabhängig vom übrigen Repository.

## Starten

`index.html` doppelklicken und in Chrome oder Edge öffnen (geprüft mit Chromium). Alternativ mit `npm run build` eine einzelne Datei erzeugen:
`dist/familienquiz.html` enthält alles und lässt sich auf einen USB-Stick kopieren.

1. Beamer oder Fernseher anschließen und den Bildschirm **erweitern**, nicht spiegeln.
2. **Neues Spiel**, Teams eintragen, **Show starten**.
3. **Leinwand öffnen**, das neue Fenster auf den großen Bildschirm ziehen und dort `F` drücken.

Die Leinwand zeigt keine Lösungen und keine Bedienelemente. Wer nur einen Bildschirm hat, wählt bei der Anzeige
**Ein Bildschirm** und druckt das Moderationsblatt vorher aus.

## Tasten

| Taste | Wirkung |
| --- | --- |
| `1` bis `8` | Antwort aufdecken |
| `X` | falsche Antwort |
| `Leertaste` | Uhr starten oder anhalten |
| `Enter` | nächster Schritt (der große gelbe Knopf) |
| `N` | nächste Runde |
| `Z` | rückgängig |
| `Q`, `P` | Buzzer Team 1, Team 2 |
| `A` | abgeben, im Finale überspringen |
| `S` | Antwort suchen, deutsch oder polnisch |
| `L` | Sprache der Leinwand |
| `M`, `F` | Ton, Vollbild |

Alle Tasten lassen sich in den Einstellungen ändern. Beim Tippen in Textfeldern sind sie abgeschaltet.

## Sprache

`Auto` zeigt die Sprache des Teams groß, das gerade dran ist, und die andere kleiner darunter. Beim Buzzerduell sind
beide gleich groß. `Deutsch` und `Polski` zeigen nur diese eine Sprache, `Beide` immer beide gleich groß.

## Fragen

460 Fragen fürs Hauptspiel in 20 Kategorien (je 23) und 70 fürs Finale, zusammen 530. **Die Punktwerte sind simuliert**, es wurden keine
100 Menschen befragt; das steht so auch in der Moderation. Echte Umfragen lassen sich in der Fragenverwaltung pro Frage
auswerten (eine Antwort je Zeile einfügen) und werden dann mit Teilnehmerzahl und Quelle gekennzeichnet.

Import und Export als JSON oder CSV (Trennzeichen `;`, eine Zeile je Antwort). Am einfachsten einmal exportieren und die
Datei als Vorlage nehmen. Jede importierte Frage wird auf Vollständigkeit und Dubletten geprüft, auch über die
Sprachgrenze hinweg. Gespielte Fragen merkt sich das Spiel dauerhaft und meidet sie; der Verlauf ist in den
Einstellungen zurücksetzbar.

Spielstand, eigene Fragen und Einstellungen liegen im Browser. Wer den Browser oder den Speicherort der Datei wechselt,
nimmt eigene Fragen über Export und Import mit.

## Weitere Spiele

Unter **Einstellungen → Gameshow-Regal** lassen sich andere Quizspiele, etwa ein Jeopardy, als Link ablegen. Sie
erscheinen dann im Hauptmenü. Es wird nur der Link gespeichert, die Spiele selbst bleiben unberührt.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `js/engine.js` | Spielregeln als reine Funktion, ohne Browser testbar |
| `js/library.js`, `js/search.js` | Fragen, Import, Umfragen, Suche, Dublettenprüfung |
| `js/app.js`, `js/store.js` | Sitzung, Tasten, Speichern, Abgleich der Fenster |
| `js/stage.js`, `js/host.js`, `js/menu.js` | Leinwand, Moderation, Menüs |
| `js/sound.js`, `js/i18n.js` | erzeugte Klänge, Texte |
| `data/` | Fragen |
| `tools/led_font.py` | erzeugt die LED-Schrift (`pip install fonttools brotli`) |

## Prüfen

```bash
npm test
```

```bash
npm run test:e2e
```

Der zweite Befehl spielt ganze Partien im Browser durch und braucht Playwright.

Lizenz der Schrift Saira Condensed: siehe `assets/fonts/LIZENZ.txt`.
