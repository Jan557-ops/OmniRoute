# Career Universe

Your career. Your decisions. Your legacy.

Begleit-App für den Karrieremodus von EA SPORTS FC 27. Sie läuft als private Seite in Claude (Artefakt) auf Handy, Tablet oder Laptop, während du auf der Konsole spielst. Eine Installation ist nicht nötig.

## So benutzt du sie

1. **Karriere anlegen:** Neue Karriere → Spieler oder Trainer, Verein, Vertrag, bisherige Statistik, Realismus. Was du nicht weißt, bleibt leer; es wird nichts dazuerfunden. Einstieg mitten in der Saison ist möglich.
2. **Nach jedem Spiel:** Matchday Center → Ergebnis eintragen oder „Ergebnis fotografieren“. Claude liest das Foto vom Fernseher aus, du prüfst die Zeilen und übernimmst sie erst dann.
3. **Zeit weiterstellen:** Mit Tag, Woche oder Spieltag oben rechts. Dabei entstehen Nachrichten, News, Interviews, Angebote, Buchungen und Story-Ereignisse.
4. **Entscheidungen treffen:** Sie wirken auf Beziehungen, Ruf, Vertrag und Geld, teils erst Wochen später.
5. **Saison abschließen:** Endplatzierung und Titel eintragen. Danach gibt es Rückblick, Ruhmeshalle und Karrierebuch (PDF oder Markdown).

**Verklickt?** Unter „Spielstände“ kannst du jede Aktion zurückspulen, einen Checkpoint laden oder den Spielstand als Datei sichern und wieder einlesen.

**Mehrere Geräte:** Der Stand liegt in deinem Claude-Konto. Offene Geräte übernehmen Änderungen von selbst. Außerhalb von Claude speichert die App nur im jeweiligen Browser („Lokal gespeichert“).

**KI:** Alles funktioniert auch ohne. Mit Claude werden Texte abwechslungsreicher, und zehn Rollen (Berater, Trainer, Journalist …) antworten auf deine Karriere bezogen. Claude läuft nur, wenn du einen Knopf drückst, und zählt auf dein normales Claude-Kontingent. Umschalten: Seite „KI & Kontext“. Dort gibt es auch den Kontext-Export für andere Chats und den Import von Storylines.

## Annahmen und Grenzen

- EA bietet keine dokumentierte Schnittstelle zum Karrieremodus. Daten kommen deshalb von Hand, per CSV/JSON oder Foto; Spieldateien werden nicht angefasst.
- Umgekehrt ändert die App nichts in EA FC. Virtuelle Angebote sind als solche gekennzeichnet. Ein Wechsel gilt erst, wenn du ihn im Spiel vollzogen und hier bestätigt hast.
- Fotoerkennung kann sich irren, darum wird nie ungeprüft gespeichert. Gerade und nah fotografieren hilft.
- Vereinsstärken und Finanzkraft sind Schätzwerte, die Ligen entsprechen der Saison 2025/26. Beides ist anpassbar; fehlende Vereine lassen sich frei anlegen.
- Medien, Marken, Immobilien und Fahrzeugangebote sind fiktiv. Beiträge von Vereinen und Seiten wie 433 im Social-Media-Feed sind simuliert und beziehen sich nur auf deine eingetragenen Spiele.
- Eigene Bilder für Social Media werden verkleinert und ohne Aufnahmeort als Upload des Artefakts gespeichert. Der Spielstand enthält nur die Kennung, deshalb fehlen sie in exportierten Dateien, die auf einem anderen Konto geöffnet werden.
- Die Fußballstars im Feed (`server/data/stars.ts`) sind echte Namen mit ausgedachten, harmlosen Beiträgen und als „simuliert“ gekennzeichnet. Kontonamen sind erfunden, Fotos gibt es nicht. Creator und alle Fans in den Kommentaren sind frei erfunden. Über dich schreiben sie nur, was du eingetragen hast.
- EA FC verrät keinen Trainingsplan. Training, Abreise und freie Tage werden deshalb aus deinen eingetragenen Spielen abgeleitet. Kontakte kennen diesen Plan; an Reisetagen und auswärts lässt sich nichts verabreden.
- Verabredungen im Chat (Restaurants, Ausflüge, Reisen) und ihre Preise sind erfunden. Gebucht wird erst, wenn du unter dem Chat auf „Ausmachen“ tippst; Geld geht am Tag der Verabredung ab.
- Das Internet im Spiel (HardJet, Lifthansa, mobil.eh, ImmoWelpe und weitere) besteht aus erfundenen Parodien. Bezahlt wird mit Spielgeld. Flüge gehen ab dem Folgetag und nur in Zeiträumen ohne geplantes Spiel; kommt später eines dazu, wird die Reise vor dem Abflug nach den Regeln der Airline storniert.
- Interviewfragen stützen sich nur auf eingetragene Daten. Eine Frage kommt erst wieder, wenn alle passenden schon dran waren; unbeantwortete Anfragen verfallen nach 14 Tagen (vor einem Spiel nach drei) ohne Folgen.
- Ein Finale mit eingetragener Runde, das du gewinnst, bringt den Titel automatisch in die Vitrine. Korrigierst du das Ergebnis, verschwindet er wieder. Hinspiele und Ligaspiele zählen nicht als Finale.
- Trikottausch kostet Spielgeld vom privaten Konto. Der Preis richtet sich nach Gegner und Bedeutung des Spiels und ist erfunden. Tauschen geht nur bei Spielen, die einzeln eingetragen sind.
- Kleine Entscheidungen (Autogramm, Wette, Trikottausch) verfallen am nächsten Tag ohne Folgen. Wie oft sie kommen, steht in den Realismus-Einstellungen; 0 schaltet sie ab.
- Dein Umfeld kennt nur Spiele, die eingetragen sind. Kommt ein Termin erst kurz vorher dazu, werden Verabredungen an dem Tag abgesagt.
- Wappen und Pokale sind selbst gezeichnete Platzhalter in Vereinsfarben. Trikots gibt es je Verein und Nation als Heim- und Auswärtstrikot in den echten Farben (`server/data/kits.ts`), Bundesligisten angelehnt an 2026/27, andere mit dem üblichen Vereinsmuster. Ohne Wappen, Sponsoren und Herstellerzeichen.
- **Echter Spielplan:** `server/data/schedules.ts` enthält Termine und Gegner ohne Ergebnisse, aktuell 1. FC Union Berlin 2026/27 (Stand 27.12.2026). Im Matchday Center lädt man ihn in die passende Saison. Einige Termine der Rückrunde waren noch nicht genau angesetzt.
- **Verletzung:** Einmal eintragen (Cockpit, Spielformular oder über den Hinweis im Chat), danach rechnet `server/engine/injury.ts` aus Spielen und Einträgen aus, an welchen Tagen du fehlst. Kalender, Nachrichten, Interviews, Ereignisse und Spielformular fragen alle dieselbe Stelle. Ein Einsatz oder „Ich bin wieder fit“ beendet die Pause. Eigene Texte dafür stehen in `server/data/hurt.ts`.
- **Titel, Auszeichnungen, Finale:** `server/engine/honours.ts` ist die eine Stelle dafür. Beweist die eingetragene Tabelle die Meisterschaft (auch unter Kurznamen wie „PSG“), kommt der Titel von allein in die Vitrine und geht wieder, wenn du die Tabelle berichtigst. Erzählst du im Chat oder in einem Beitrag von einem Titel oder einer Auszeichnung, fragt eine Leiste einmal nach, gespeichert wird erst mit deinem Ja. Danach gratulieren die Leute über mehrere Tage verteilt, jede Person einmal, und wer es schon von dir weiß, bleibt still. Vor einem Endspiel reden ab zehn Tagen vorher alle davon, am Vorabend und am Finaltag meldet sich der engste Kreis sicher. Bist du verletzt, bleibt das aus. Die Texte stehen in `server/data/honours.ts`.
- **Ausgedachte Ergebnisse:** Für frühere Saisons, an die sich niemand mehr genau erinnert, kann der Import Spiele mit `made_up: true` anlegen (`match.info_class = simulated`). Sie stehen mit dem Vermerk „ausgedacht“ im Spielplan und in der Vitrine, zählen aber in keiner Statistik, keinem Rekord und keinem Text für Claude. Wer so ein Spiel von Hand ändert und speichert, macht es zu einem echten. Gibt es für die alte Saison schon Gesamtwerte, zählen nachgetragene Spiele nicht noch einmal.
- **Im Datum zurück:** `server/engine/goback.ts` spult über das Änderungsprotokoll zurück und legt vorher einen Checkpoint an. Eingaben des Nutzers (Spiele, Mannschaft, Personen, Einstellungen) bleiben, Ergebnisse nach dem gewählten Tag werden wieder zu geplanten Spielen. Es geht bis zum Beginn des Protokolls in der laufenden Saison.
- **Spiele ohne Ergebnis:** Neue Spiele gelten als noch nicht gespielt, solange ihr Tag nicht vorbei ist. Ein Ergebnis ist nie Pflicht, auch beim Import nicht.
- **Frühere Saisons** lassen sich im Matchday Center nachtragen. Das ändert Statistik und Vitrine, erzeugt aber keine Nachrichten, Zahlungen oder Aufgaben.
- **Mannschaft** (Spielerkarriere): Startelf, Bank und Reserve mit Position und Rating, von Hand, als Liste oder per Foto. Fehlende Werte bleiben leer und werden nicht geschätzt.
- **Karte:** `src/pages/map.tsx` zeichnet echte Städte, Straßen und Küsten auf ein Canvas, ohne Kartendienst und ohne Netzzugriff. Stadien und Flughäfen liegen richtig. Wohnung, Eltern, Arbeit, Lokale und Hotels sind erfunden und werden im passenden Ort an eine Straße gesetzt; man kann sie verschieben, umbenennen oder ausblenden. Trag dort keine echten Privatadressen ein.
- **Spiele auf der Karte:** `karte?v=spiele` zeigt jedes Spiel mit Strecke. Entfernungen sind Luftlinie ab dem eigenen Stadion, auswärts hin und zurück; Testspiele, die weit weg und kurz nacheinander stattfinden, zählen als eine Tour. Spielorte stehen in `server/data/grounds.ts`. Fehlt der Ort, fragt die Karte nach, statt zu raten. Ausgesuchte Städte sind als solche markiert.
- **Auslosung:** Matchday Center → Auslosung. Du trägst die Gegner aus EA FC ein, die App lost nichts selbst. Die Ziehung läuft beim nächsten Öffnen einmal von allein, vorher verraten weder News noch Nachrichten etwas. Spiele ohne Termin bekommen ihn später.
- **Hintergrund:** wechselt mit dem Wettbewerb des nächsten Spiels in den kommenden sieben Tagen. Farben und Muster sind selbst gemacht (`shared/looks.ts`) und unter Einstellungen → Hintergrund wählbar. Jede Farbe behält die Helligkeit des Originals, damit alles lesbar bleibt.
- **Zahlen aus EA FC:** In der Statistik lassen sich die Saisonsummen aus dem Spiel übernehmen (`season.numbers`). Sie gelten für alles bis zu diesem Tag, einzelne Spiele bleiben stehen und zählen nicht doppelt. Je Wettbewerb sind nur Einsätze und Tore bekannt, der Rest steht als „–“.
- Steuern, Mieten und Preise sind vereinfacht und keine Beratung.
- Arbeiten zwei Geräte im selben Moment, gilt der zuletzt gespeicherte Stand.
- **Heimat und Wohnorte:** Unter Einstellungen, Profil & Umfeld steht, wo du aufgewachsen bist und was dein Umfeld sonst wissen soll. Familie und Freunde wohnen ohne eigene Angabe dort, bei mehreren Orten hat jede Person einen festen davon; Partnerin oder Partner lebt ohne Angabe bei dir. Ob jemand in der Nähe wohnt, wird am Vereinsnamen erkannt. Wer weiter weg wohnt, schlägt nichts Spontanes vor und kommt frühestens am nächsten Tag.

## Entwicklung

Node 22.18 oder neuer.

```bash
npm ci
```

```bash
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run build` | fertige Seite in `dist/`, so wird sie veröffentlicht |
| `npm run typecheck` | Typprüfung |
| `npm test` / `npm run test:web` | Regeln, Speicherung und sechs simulierte Saisons je Modus; `test:web` nutzt die Browser-Datenbank |
| `npm run test:ui` | echter Browser: wichtige Abläufe und jede Schaltfläche (vorher bauen; braucht Playwright). Teile einzeln: `-- ereignisse`, `-- klicks-player` usw. |

**Aufbau:** `shared/` Listen und Prüfschemas · `server/` Regelwerk und Datenmodell (SQLite, läuft im Browser als WebAssembly) · `web/` Browser-Datenbank, Speicherung im Konto, Anbindung an Claude · `src/` Oberfläche · `tests/` Tests.

**Ablauf:** Die Oberfläche ruft `web/backend.ts`, dieses `server/routes.ts`. Jede Änderung ist ein geprüftes Kommando mit Protokoll, dadurch ist alles rückspulbar. KI-Antworten werden gegen ein Schema geprüft und können nur Texte liefern, keine Datenbankeinträge ändern. Weitere KI-Anbieter lassen sich über `setModel()` in `server/ai.ts` anschließen.

**Neue Inhalte:** Story-Vorlagen liegen in `server/story/`, Vereine und Stammdaten in `server/data/`, das Datenmodell in `server/db/migrations.ts`.

### Kartendaten

`public/karte/*.json` stammt aus Overture Maps (© OpenStreetMap-Mitwirkende, ODbL) und Natural Earth (gemeinfrei); die Quellenangabe steht auf der Karte und muss dort bleiben. Neu bauen: `tools/karte/bauen.py <ziel> <ausschnitte …>` holt nur die nötigen Teile der Overture-Dateien (braucht `pyarrow`, `shapely`), `welt.py` macht die Übersichtskarte, `verzeichnis.py` schreibt danach `server/data/atlas.ts`. Welche Vereine und Reiseziele einen Ausschnitt bekommen, steht in `tools/karte/orte.py`.

## Laufende Karrieren übernehmen

`createCareer` nimmt optional `past` entgegen (`server/engine/past.ts`): frühere Saisons, Verträge, Titel, Ergebnisse und Spielplan. Übernommenes löst keine Meldungen, Zahlungen oder Marktwertänderungen aus. Unbekanntes bleibt leer und wird als „–“ oder „unbekannt“ angezeigt. Eine Vorab-Zeile mit `until` enthält alle Spiele bis zu diesem Tag, damit einzelne Ergebnisse nicht doppelt zählen.
