/* Alle Texte auf Deutsch und Polnisch. Songtitel und Künstlernamen werden nie übersetzt. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const D = {};
  const add = (text) =>
    text
      .trim()
      .split("\n")
      .forEach((l) => {
        const [k, de, pl] = l.split(" | ");
        D[k.trim()] = [de, pl];
      });
  // ---- Leinwand ----
  add(`
ready.title | Herzlich willkommen! | Serdecznie witamy!
sub.title | Wer kennt die Hits? | Kto zna te przeboje?
r.buzz | Wer erkennt den Song zuerst? | Kto pierwszy rozpozna piosenkę?
r.category | Kategorieauswahl | Wybór kategorii
r.seconds | Die Sekundenwette | Zakład o sekundy
r.challenge | Musikchallenge | Muzyczne wyzwanie
r.final | Das große Finale | Wielki finał
rs.buzz | Song erkennen | Jaka to piosenka?
rs.category | Kategorieauswahl | Wybór kategorii
rs.seconds | Sekundenwette | Zakład o sekundy
rs.challenge | Musikchallenge | Muzyczne wyzwanie
rs.final | Finale | Finał
rs.tie | Entscheidungsfrage | Dogrywka
round | Runde {n} | Runda {n}
how.buzz1 | Musik hören, erkennen, sofort melden. | Słuchaj, rozpoznaj i od razu się zgłoś.
how.buzz2 | Fünf Sekunden Zeit für die Antwort. | Pięć sekund na odpowiedź.
how.buzz2n | {n} Sekunden Zeit für die Antwort. | Czas na odpowiedź w sekundach: {n}.
how.category1 | Der Reihe nach eine Kategorie wählen. | Wybierajcie kategorię po kolei.
how.category2 | Falsch geraten? Dann dürfen die anderen. | Zła odpowiedź? Szansa dla pozostałych.
how.seconds1 | Wie wenige Sekunden reichen dir? | Ilu sekund potrzebujesz?
how.seconds2 | Das niedrigste Gebot antwortet zuerst. | Najniższa stawka odpowiada jako pierwsza.
how.challenge1 | Jedes Mal eine andere Aufgabe. | Za każdym razem inne zadanie.
how.challenge2 | Genau hinschauen, was gesucht ist! | Uważajcie, o co pytamy!
how.final1 | Sieben Songs, {n} Sekunden. | Siedem piosenek, {n} sekund.
how.final2 | Alle sieben richtig: 500 Bonuspunkte. | Wszystkie siedem: 500 punktów premii.
p.title | Titel | Tytuł
p.artist | Interpret dazu | Wykonawca dodatkowo
p.wrong | Falsch | Błąd
p.solo | Eigene Kategorie | Własna kategoria
p.steal | Übernommen | Przejęcie
p.song | Pro Song | Za piosenkę
p.all7 | Alle sieben | Komplet siedmiu
p.right | Richtig | Dobrze
f.artist | Interpret gesucht | Kto to śpiewa?
f.title | Titel gesucht | Jaki to tytuł?
f.decade | Welches Jahrzehnt? | Która dekada?
f.year | Erscheinungsjahr | Rok wydania
f.film | Film oder Serie gesucht | Jaki to film lub serial?
f.duel | Musikduell | Pojedynek muzyczny
f.blitz | Blitzrunde | Runda błyskawiczna
fx.artist | Wer singt oder spielt diesen Song? | Kto śpiewa lub gra tę piosenkę?
fx.title | Der Name steht da. Wie heißt der Song? | Wykonawcę już znasz. Jaki to tytuł?
fx.decade | In welchem Jahrzehnt erschien der Song? | W której dekadzie wydano tę piosenkę?
fx.year | Alle schätzen. Wer am nächsten liegt, gewinnt. | Zgadują wszyscy. Wygrywa najbliższy wynik.
fx.film | Aus welchem Film oder welcher Serie? | Z jakiego filmu lub serialu?
fx.duel | Eins gegen eins: Wer ist schneller? | Jeden na jednego: kto będzie szybszy?
fx.blitz | {n} kurze Songs direkt hintereinander. | Krótkie piosenki jedna po drugiej: {n}.
i.ready | Ohren auf! | Uszy do góry!
i.buzz | Wie heißt der Song? Melden! | Jaki to tytuł? Zgłoś się!
i.artist | Wer ist der Interpret? Melden! | Kto to śpiewa? Zgłoś się!
i.title | Welcher Song von {a}? | Jaki to tytuł? Wykonawca: {a}
i.film | Welcher Film, welche Serie? | Jaki to film, jaki serial?
i.decade | Welches Jahrzehnt? Alle raten! | Która dekada? Zgadują wszyscy!
i.year | Welches Jahr? Alle schätzen! | Który to rok? Zgadują wszyscy!
i.duel | {a} gegen {b} | {a} kontra {b}
i.blitz | Schnell! Wie heißt der Song? | Szybko! Jaki to tytuł?
i.tie | Entscheidungsfrage: Wer erkennt den Song zuerst? | Dogrywka: kto pierwszy rozpozna piosenkę?
i.pick | {a}, wähle eine Kategorie! | {a}, wybierz kategorię!
i.solo | {a}, wie heißt der Song? | {a}, jaki to tytuł?
i.steal | Jetzt dürfen alle anderen! | Teraz szansa dla pozostałych!
i.answer | {a}, deine Antwort? | {a}, twoja odpowiedź?
i.over | Die Zeit ist um! | Czas minął!
i.done | Letzte Chance: Wer weiß es? | Ostatnia szansa: kto wie?
i.bid | Wie viele Sekunden brauchst du? | Ilu sekund potrzebujesz?
i.bidwin | {a} wettet auf {n}! | {a} stawia na {n}!
i.hint | Hinweis | Podpowiedź
i.standings | Zwischenstand | Klasyfikacja
i.finalists | Im Finale | W finale
i.fready | {a}, bist du bereit? | {a}, zaczynamy?
i.fdone | Geschafft! | Koniec czasu!
i.lot | Das Los entscheidet! | Zdecyduje losowanie!
i.tietitle | Gleichstand! | Remis!
i.nobody | Diesmal wusste es niemand | Tym razem nikt nie wiedział
i.solved | Gelöst von {a} | Odpowiedź: {a}
i.winner | Sieg für {a}! | Wygrywa {a}!
i.awards | Die Auszeichnungen des Abends | Wyróżnienia wieczoru
i.stats | Die Bilanz des Abends | Bilans wieczoru
i.bonus | Alle sieben! | Komplet!
i.wait | Gleich geht es los | Zaraz zaczynamy
i.wait2 | Die Moderation bereitet die Show vor. | Prowadzący przygotowuje program.
sec1 | 1 Sekunde | 1 sekundę
sec2 | 2 Sekunden | 2 sekundy
sec3 | 3 Sekunden | 3 sekundy
sec5 | 5 Sekunden | 5 sekund
sec7 | 7 Sekunden | 7 sekund
points | Punkte | punkty
song | Song {n} von {m} | Piosenka {n} z {m}
turn | Auswahl {n} von {m} | Wybór {n} z {m}
place | Platz {n} | Miejsce {n}
known | Erkannt | Rozpoznane
rate | Trefferquote | Skuteczność
bestdec | Stärkstes Jahrzehnt | Najlepsza dekada
bestcat | Stärkste Kategorie | Najlepsza kategoria
dec.1900 | vor 1960 | przed 1960
dec.0 | Jahr unbekannt | rok nieznany
dec.1960 | 60er | lata 60.
dec.1970 | 70er | lata 70.
dec.1980 | 80er | lata 80.
dec.1990 | 90er | lata 90.
dec.2000 | 2000er | lata 2000.
dec.2010 | 2010er | lata 2010.
dec.2020 | 2020er | lata 2020.
a.legend | Musiklegende | Legenda muzyki
a.fast | Schnellste Ohren | Najszybsze uszy
a.k80 | Krone der 80er | Korona lat 80.
a.schlager | Schlagerexpertise | Znawstwo szlagierów
a.world | Internationale Meisterklasse | Światowa klasa
a.comeback | Comeback des Abends | Powrót wieczoru
a.gambler | Mut zur Sekunde | Odwaga co do sekundy
a.polish | Polnisches Herz | Polskie serce
a.sniper | Treffsicher | Celne ucho
a.expert | Fachgebiet: {g} | Specjalność: {g}
a.brave | Immer dabei | Zawsze w grze
a.fan | Liebling des Publikums | Ulubieniec publiczności
av.legend | Gesamtsieg | Zwycięstwo
av.fast | im Schnitt {n} Sekunden | średnio {n} s
av.k80 | Treffer: {n} | Trafienia: {n}
av.schlager | Treffer: {n} | Trafienia: {n}
av.world | Treffer: {n} | Trafienia: {n}
av.polish | Treffer: {n} | Trafienia: {n}
av.comeback | Plätze gutgemacht: {n} | Awans o miejsca: {n}
av.gambler | niedrigstes Siegergebot | najniższa wygrana stawka
av.sniper | {n} % richtig | {n}% trafień
av.expert | Treffer: {n} | Trafienia: {n}
av.brave | Antworten: {n} | Odpowiedzi: {n}
av.fan | Danke fürs Mitspielen! | Dziękujemy za grę!
`);
  // ---- Moderation, Menüs ----
  add(`
m.new | Neues Spiel | Nowa gra
m.resume | Spiel fortsetzen | Wznów grę
m.library | Musikbibliothek | Biblioteka muzyki
m.rules | Spielregeln | Zasady gry
m.settings | Einstellungen | Ustawienia
m.board | Bestenliste | Najlepsze wyniki
m.games | Spielauswahl | Wybór gier
m.none | Kein laufendes Spiel gespeichert | Brak zapisanej gry
m.saved | {p}, gespeichert {t} | {p}, zapisano {t}
m.ready | Spielbereit: {n} von {m} Songs | Gotowe do gry: {n} z {m} piosenek
m.nomusic | Noch keine Musik zugeordnet. Probemusik laden oder eigene Dateien importieren. | Brak przypisanej muzyki. Wczytaj muzykę próbną albo zaimportuj własne pliki.
back | Zurück | Wstecz
close | Schließen | Zamknij
cancel | Abbrechen | Anuluj
save | Speichern | Zapisz
del | Löschen | Usuń
yes | Ja | Tak
lang.de | Deutsch | Deutsch
lang.pl | Polski | Polski
lang.both | Beide | Obie
lang.auto | Automatisch | Automatycznie
lang.stage | Sprache der Leinwand | Język ekranu
lang.host | Sprache der Moderation | Język prowadzącego
s.players | Spieler | Gracze
s.player | Spieler {n} | Gracz {n}
s.add | Spieler hinzufügen | Dodaj gracza
s.shuffle | Reihenfolge auslosen | Losuj kolejność
s.name | Name | Imię
s.color | Farbe | Kolor
s.lang | Sprache | Język
s.up | Nach oben | W górę
s.down | Nach unten | W dół
s.music | Musik | Muzyka
s.mix | Sprachanteile | Udział języków
s.int | International | Zagraniczne
s.de | Deutschsprachig | Niemieckie
s.pl | Polnisch | Polskie
s.decades | Jahrzehnte | Dekady
s.genres | Musikrichtungen | Gatunki
s.diff | Schwierigkeit | Trudność
s.easy | Leicht: nur Riesenhits | Łatwy: tylko wielkie hity
s.normal | Normal: bekannte Songs | Normalny: znane piosenki
s.hard | Schwer: auch Kniffliges | Trudny: także trudniejsze
s.clip | Länge der Ausschnitte | Długość fragmentów
s.answer | Zeit zum Antworten | Czas na odpowiedź
s.sec | {n} s | {n} s
s.demo | Probemusik mitspielen lassen | Uwzględnij muzykę próbną
s.after | Song nach der Auflösung weiterspielen | Graj dalej po rozwiązaniu
s.rounds | Runden | Rundy
s.songs | Songs | Piosenki
s.picks | Auswahl je Spieler | Wybory na gracza
s.performat | Songs je Format | Piosenki na zadanie
s.finalk | Finalisten | Finaliści
s.finaltime | Zeit im Finale | Czas w finale
s.preset | Länge der Show | Długość programu
s.short | Kurz | Krótki
s.standard | Standard | Standardowy
s.long | Lang | Długi
s.need | Benötigt: {n}, passend und spielbereit: {m} | Potrzebne: {n}, pasujące i gotowe: {m}
s.enough | Es ist genug Musik da. | Muzyki wystarczy.
s.few | Für diese Einstellungen fehlt Musik. | Za mało muzyki do tych ustawień.
s.fewformat | Für „{f}“ fehlen passende Songs. | Brakuje piosenek do zadania „{f}”.
s.fewcats | Für die Kategorieauswahl fehlen verschiedene Kategorien. | Za mało różnych kategorii do wyboru.
s.fit | Show automatisch anpassen | Dopasuj program automatycznie
s.fitted | Die Show wurde an die vorhandene Musik angepasst. | Program dopasowano do dostępnej muzyki.
s.start | Show starten | Rozpocznij program
s.stage | Leinwand öffnen | Otwórz ekran
s.mode | Anzeige | Wyświetlanie
s.two | Zwei Fenster: Leinwand und Moderation | Dwa okna: ekran i prowadzący
s.one | Ein Bildschirm: Lösungen bleiben verborgen | Jeden ekran: rozwiązania ukryte
s.print | Moderationsblatt drucken | Drukuj arkusz prowadzącego
s.min | Mindestens zwei Spieler | Co najmniej dwóch graczy
s.dup | Namen bitte unterscheidbar wählen | Imiona muszą się różnić
s.minutes | etwa {n} Minuten | około {n} minut
s.overwrite | Es gibt eine laufende Partie. Neues Spiel starten und die alte verwerfen? | Trwa zapisana gra. Rozpocząć nową i porzucić poprzednią?
l.otherlang | Andere oder ohne Text | Inny lub bez słów
l.search | Titel oder Interpret suchen | Szukaj tytułu lub wykonawcy
l.all | Alle | Wszystkie
l.ready | Spielbereit | Gotowe
l.missing | Datei fehlt | Brak pliku
l.check | Bitte prüfen | Do sprawdzenia
l.own | Eigene Songs | Własne piosenki
l.demo | Probemusik | Muzyka próbna
l.import | Dateien importieren | Importuj pliki
l.folder | Ordner importieren | Importuj folder
l.drop | MP3, WAV, M4A oder OGG hierher ziehen | Przeciągnij tu pliki MP3, WAV, M4A lub OGG
l.rights | Ich darf diese Musik für unseren Spieleabend verwenden. | Mam prawo używać tej muzyki podczas naszego wieczoru gier.
l.rightsneed | Bitte zuerst bestätigen, dass du die Musik verwenden darfst. | Najpierw potwierdź, że możesz używać tej muzyki.
l.demoload | Probemusik laden | Wczytaj muzykę próbną
l.demodone | Probemusik ist geladen | Muzyka próbna wczytana
l.demohint | 50 gemeinfreie Melodien, vom Spiel selbst erzeugt | 50 melodii z domeny publicznej, wygenerowanych przez grę
l.demodel | Probemusik entfernen | Usuń muzykę próbną
l.missinglist | Liste fehlender Songs | Lista brakujących piosenek
l.metaout | Bibliothek sichern | Zapisz bibliotekę
l.metain | Sicherung einlesen | Wczytaj kopię
l.metahint | Angaben und Startpunkte, ohne Musikdateien | Opisy i punkty startu, bez plików muzycznych
l.new | Song anlegen | Dodaj piosenkę
l.title | Titel | Tytuł
l.artist | Interpret | Wykonawca
l.year | Erscheinungsjahr | Rok wydania
l.genre | Musikrichtung | Gatunek
l.lang | Sprache des Songs | Język piosenki
l.diff | Bekanntheit | Popularność
l.diff1 | Riesenhit | Wielki hit
l.diff2 | Bekannt | Znana
l.diff3 | Für Kenner | Dla znawców
l.alts | Andere Schreibweisen des Titels, mit Semikolon getrennt | Inne wersje tytułu, rozdzielone średnikiem
l.aalts | Andere Namen des Interpreten, mit Semikolon getrennt | Inne nazwy wykonawcy, rozdzielone średnikiem
l.filmde | Film oder Serie, deutscher Titel | Film lub serial, tytuł niemiecki
l.filmpl | Film oder Serie, polnischer Titel | Film lub serial, tytuł polski
l.file | Audiodatei | Plik audio
l.start | Beginn des Ausschnitts | Początek fragmentu
l.len | Länge des Ausschnitts | Długość fragmentu
l.assign | Datei zuordnen | Przypisz plik
l.replace | Datei ersetzen | Zamień plik
l.unassign | Datei entfernen | Usuń plik
l.preview | Ausschnitt anhören | Posłuchaj fragmentu
l.stop | Stopp | Stop
l.edit | Bearbeiten | Edytuj
l.reset | Ursprüngliche Angaben wiederherstellen | Przywróć pierwotne dane
l.wave | In die Wellenform klicken, um den Beginn zu setzen | Kliknij w wykres, aby ustawić początek
l.auto | Markante Stelle suchen | Znajdź wyrazisty fragment
l.busy | Lese {n} von {m} | Wczytuję {n} z {m}
l.report | Import abgeschlossen | Import zakończony
l.rmatched | Zugeordnet | Przypisane
l.rnew | Neu aufgenommen | Dodane jako nowe
l.rdup | Schon vorhanden, übersprungen | Już są, pominięte
l.rbad | Nicht lesbar | Nieczytelne
l.rcheck | Neue Songs stehen unter „Bitte prüfen“. Kontrolliere dort Jahr, Sprache und Richtung. | Nowe piosenki są w „Do sprawdzenia”. Sprawdź tam rok, język i gatunek.
l.show | Songs angezeigt: {n} | Wyświetlone piosenki: {n}
l.more | Mehr anzeigen | Pokaż więcej
l.checked | Angaben stimmen | Dane się zgadzają
l.used | Zuletzt gespielt: {t} | Ostatnio grane: {t}
l.full | Der Browserspeicher ist voll. Bitte Dateien entfernen oder Platz schaffen. | Pamięć przeglądarki jest pełna. Usuń pliki lub zwolnij miejsce.
l.lost | Bei diesen Songs ist die Datei nicht mehr im Browserspeicher: {n} | Piosenki, których pliku nie ma już w pamięci przeglądarki: {n}
l.delsong | Diesen Song mit seiner Datei löschen? | Usunąć tę piosenkę razem z plikiem?
l.badmeta | Diese Datei ist keine Sicherung aus Music Masters. | Ten plik nie jest kopią z Music Masters.
l.metadone | Sicherung eingelesen. Musikdateien bitte erneut importieren, sie werden wieder zugeordnet. | Kopia wczytana. Zaimportuj ponownie pliki muzyczne, zostaną przypisane.
h.solution | Lösung | Rozwiązanie
h.accept | Zählt auch | Uznaj także
h.filmis | Film oder Serie | Film lub serial
h.file | Datei | Plik
h.next | Als Nächstes | Następnie
h.nextround | Nächste Runde | Następna runda
h.hidden | verborgen | ukryte
h.play | Musik starten | Włącz muzykę
h.pause | Musik anhalten | Zatrzymaj muzykę
h.again | Noch einmal | Jeszcze raz
h.resume | Weiter | Dalej
h.afteron | Song weiterspielen | Graj dalej
h.right | Richtig | Dobrze
h.rightboth | Titel und Interpret | Tytuł i wykonawca
h.titleonly | Titel richtig | Dobry tytuł
h.bonus | Interpret auch richtig | Wykonawca też dobrze
h.wrong | Falsch | Źle
h.none | Keine Antwort | Brak odpowiedzi
h.solve | Auflösen | Pokaż rozwiązanie
h.skip | Song überspringen | Pomiń piosenkę
h.skipf | Überspringen | Pomiń
h.undo | Rückgängig | Cofnij
h.go.title | Show beginnen | Rozpocznij program
h.go.intro | Los geht's | Zaczynamy
h.go.format | Los geht's | Zaczynamy
h.go.pair | Dieses Duell starten | Rozpocznij pojedynek
h.go.bid | Gebote abschließen | Zamknij stawki
h.go.bidshow | Einsatz abspielen | Odtwórz fragment
h.go.reveal | Nächster Song | Następna piosenka
h.go.revealcat | Nächste Auswahl | Następny wybór
h.go.standings | Nächste Runde | Następna runda
h.go.laststand | Zur Siegerehrung | Do dekoracji
h.go.lot | Los ziehen | Losuj
h.go.finalists | Finale beginnen | Rozpocznij finał
h.go.fready | Zeit läuft! | Start czasu!
h.go.fdone | Nächster Finalist | Następny finalista
h.go.fdonelast | Zur Siegerehrung | Do dekoracji
h.go.winner | Auszeichnungen zeigen | Pokaż wyróżnienia
h.go.awards | Bilanz zeigen | Pokaż bilans
h.go.stats | Show beenden | Zakończ program
h.go.collect | Antworten auflösen | Pokaż odpowiedzi
h.who | Wer meldet sich? | Kto się zgłasza?
h.pick | {a} wählt eine Kategorie | {a} wybiera kategorię
h.solo | {a} antwortet. Ist die Antwort schon da, sofort werten. | Odpowiada {a}. Jeśli odpowiedź padła, od razu oceń.
h.bidhow | Gebot anklicken. Mit Tasten: Spieler, dann Sekunden. | Kliknij stawkę. Klawiszami: gracz, potem sekundy.
h.guesshow | Antworten eintragen. Tipp: alle schreiben gleichzeitig auf Papier. | Wpisz odpowiedzi. Rada: niech wszyscy piszą naraz na kartce.
h.pairhow | Wer tritt an? Der Vorschlag lässt sich ändern. | Kto staje do pojedynku? Propozycję można zmienić.
h.answering | {a} antwortet | Odpowiada: {a}
h.timeup | Zeit abgelaufen. Wie lautet die Wertung? | Czas minął. Jaka ocena?
h.last | Letzte Antwort zählt noch | Ostatnia odpowiedź się liczy
h.players | Spieler und Punkte | Gracze i punkty
h.pick2 | {a} wettet: | {a} stawia:
h.nosong | Noch kein Song an der Reihe. | Na razie brak piosenki.
h.tstop | Uhr anhalten | Zatrzymaj
h.tgo | Uhr starten | Wznów
h.treset | Zurücksetzen | Od nowa
h.set | Songfolge {n} | Zestaw {n}
b.year | Jahr | Rok
s.modeone | Ein Bildschirm | Jeden ekran
s.modetwo | Zwei Fenster | Dwa okna
m.menu | Hauptmenü | Menu główne
ru.buzz | Sobald sich jemand meldet, stoppt die Musik. Ist die Antwort falsch, läuft sie weiter und die anderen dürfen raten. | Gdy ktoś się zgłosi, muzyka milknie. Po złej odpowiedzi gra dalej i zgadują pozostali.
ru.category | Alle wählen gleich oft. Die Musik gehört zuerst nur der Person, die gewählt hat. | Wszyscy wybierają tyle samo razy. Najpierw odpowiada tylko osoba, która wybierała.
ru.seconds | Bei gleichem Gebot entscheidet die Reihenfolge, die nach jedem Song wechselt. Nach einer falschen Antwort ist das nächsthöhere Gebot dran. | Przy równych stawkach decyduje kolejność, która zmienia się co piosenkę. Po złej odpowiedzi gra następna stawka.
ru.challenge | Diese Aufgaben kommen vor: | Oto możliwe zadania:
ru.final | Die Uhr läuft beim Hören und beim Antworten. Übersprungene Songs kommen am Ende noch einmal. | Zegar biegnie także podczas odpowiedzi. Pominięte piosenki wracają na końcu.
ru.tiehead | Gleichstand | Remis
ru.tie | Geht es um den Finalplatz oder den Sieg, entscheidet eine Zusatzfrage: Wer den Song zuerst erkennt, liegt vorn. | Gdy chodzi o finał lub zwycięstwo, decyduje dogrywka: wygrywa ten, kto pierwszy rozpozna piosenkę.
o.autohint | Automatisch: Wer an der Reihe ist, liest die eigene Sprache groß. Bei gemeinsamen Fragen stehen beide gleich groß da. | Automatycznie: osoba na zmianie widzi swój język większą czcionką. Przy wspólnych pytaniach oba języki są równe.
snd.round | Rundenbeginn | Początek rundy
snd.buzz | Melden | Zgłoszenie
snd.pick | Musikauswahl | Wybór muzyki
snd.right | Richtig | Dobrze
snd.wrong | Falsch | Źle
snd.gain | Punktegewinn | Zdobyte punkty
snd.loss | Punktverlust | Stracone punkty
snd.bidwin | Sekundenwette | Zakład o sekundy
snd.timeout | Zeitablauf | Koniec czasu
snd.finalIntro | Finalbeginn | Początek finału
snd.winner | Sieg | Zwycięstwo
lang.screen | Leinwand | Ekran
h.start1 | Leinwand öffnen, auf den Beamer ziehen und einmal hineinklicken. Dann geht es los. | Otwórz ekran, przeciągnij go na projektor i kliknij w niego raz. Potem zaczynamy.
h.start2 | Alles bereit. Die Leinwand begrüßt das Publikum. | Wszystko gotowe. Ekran wita publiczność.
h.locked | gesperrt | zablokowany
h.timer | Uhr | Zegar
h.volume | Lautstärke | Głośność
h.vmusic | Musik | Muzyka
h.vsfx | Effekte | Efekty
h.vbed | Hintergrund | Tło
h.mute | Ton aus | Wycisz
h.unmute | Ton an | Włącz dźwięk
h.connected | Leinwand verbunden | Ekran połączony
h.disconnected | Leinwand nicht geöffnet | Ekran nie jest otwarty
h.open | Leinwand öffnen | Otwórz ekran
h.blocked | Der Browser hat das Fenster blockiert. Bitte Pop-ups für diese Seite erlauben. | Przeglądarka zablokowała okno. Zezwól na wyskakujące okna.
h.loading | Musik wird vorbereitet | Przygotowuję muzykę
h.preview | So sieht es die Leinwand | Tak wygląda ekran
h.menu | Menü | Menu
h.nr | Song Nr. {n} | Piosenka nr {n}
h.quit | Zum Hauptmenü? Der Spielstand bleibt gespeichert. | Wrócić do menu? Stan gry zostanie zapisany.
h.broken | Diese Musikdatei lässt sich nicht abspielen. Bitte den Song überspringen. | Nie można odtworzyć tego pliku. Pomiń piosenkę.
h.repaired | Ersetzte Songs, weil die Datei fehlt: {n} | Zastąpione piosenki z powodu braku pliku: {n}
h.sheet | Moderationsblatt | Arkusz prowadzącego
h.sheetnote | Nur für die Moderation. Die Nummer steht im Einzelbildschirm unten in der Leiste. | Tylko dla prowadzącego. Numer widać w trybie jednego ekranu na dolnym pasku.
h.spare | Reserve | Rezerwa
h.nosave | Der Spielstand lässt sich nicht speichern. Bitte Browserspeicher prüfen. | Nie można zapisać stanu gry. Sprawdź pamięć przeglądarki.
h.paused | Zweites Moderationsfenster: Das Spiel läuft in einem anderen Fenster. | Drugie okno prowadzącego: gra toczy się w innym oknie.
h.takeover | Hier weitermachen | Kontynuuj tutaj
h.fullscreen | Vollbild | Pełny ekran
h.clickfull | Einmal klicken für Vollbild | Kliknij, aby włączyć pełny ekran
b.empty | Noch keine Ergebnisse. Nach der ersten Show stehen sie hier. | Brak wyników. Pojawią się tu po pierwszym programie.
b.date | Datum | Data
b.score | Punkte | Punkty
b.clear | Bestenliste leeren | Wyczyść listę
b.clearask | Alle Einträge der Bestenliste löschen? | Usunąć wszystkie wyniki?
b.save | In die Bestenliste eintragen | Zapisz w najlepszych wynikach
b.saved | Ergebnis ist eingetragen | Wynik zapisany
o.keys | Tasten | Klawisze
o.keyhint | Taste anklicken, dann die neue Taste drücken | Kliknij klawisz, potem naciśnij nowy
o.keyreset | Tasten zurücksetzen | Przywróć klawisze
o.keytaken | Diese Taste ist schon belegt: {a} | Ten klawisz jest już zajęty: {a}
o.calm | Ruhige Darstellung: weniger Bewegung und Lichtwechsel | Spokojny obraz: mniej ruchu i zmian światła
o.history | Verlauf gespielter Songs | Historia granych piosenek
o.historyn | Bereits gespielt: {n} | Już zagrane: {n}
o.historydel | Verlauf zurücksetzen | Wyczyść historię
o.historyask | Den Verlauf löschen? Alle Songs gelten dann wieder als neu. | Wyczyścić historię? Wszystkie piosenki będą znowu nowe.
o.sound | Ton | Dźwięk
o.test | Probe | Próba
o.display | Darstellung | Wygląd
o.home | Adresse der Spielauswahl | Adres wyboru gier
k.play | Musik starten oder anhalten | Włącz lub zatrzymaj muzykę
k.go | Nächster Schritt | Następny krok
k.right | Antwort richtig | Dobra odpowiedź
k.bonus | Titel und Interpret richtig | Dobry tytuł i wykonawca
k.wrong | Antwort falsch | Zła odpowiedź
k.none | Keine Antwort | Brak odpowiedzi
k.next | Nächster Song | Następna piosenka
k.skip | Song überspringen | Pomiń piosenkę
k.solve | Auflösen | Pokaż rozwiązanie
k.undo | Letzte Aktion rückgängig | Cofnij ostatnią akcję
k.full | Vollbild | Pełny ekran
k.lang | Sprache wechseln | Zmień język
k.mute | Stummschalten | Wycisz
k.timer | Uhr anhalten | Zatrzymaj zegar
k.digits | 1 bis 9 und 0: Spieler 1 bis 10 | 1 do 9 i 0: gracze 1 do 10
key.space | Leertaste | Spacja
key.enter | Enter | Enter
key.escape | Esc | Esc
`);
  const at = (l) => (l === "pl" ? 1 : 0);
  const fill = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? "") : s);
  function t(key, lang, p) {
    const e = D[key];
    if (!e) return key;
    if (p) {
      p = Object.assign({}, p);
      for (const k in p) if (Array.isArray(p[k])) p[k] = p[k][at(lang)];
    }
    return fill(e[at(lang)], p);
  }
  MM.i18n = { D, t, has: (k) => !!D[k], both: (k) => D[k] };
})();
