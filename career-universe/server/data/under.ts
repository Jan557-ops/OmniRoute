import { CREATORS, FORMER } from "./cast.ts";
import { STAR_UNDER } from "./stars.ts";
/** Kommentare, die nur zu genau einem Beitrag passen. Je Account eine Zeile pro Beitrag, in derselben Reihenfolge wie dort. */
const UNDER: Record<string, string> = {
  keetz23: `Die Lampe hat angefangen|Bei mir ist es der Türrahmen, 1,68 😂 >> wie
Um sechs schlaf ich im Tiefschlaf Phase drei|Triffst du dann auch im Dunkeln?
Ich hab einmal unter so einem Korb gestanden. Einmal|Zahnarzt grüßt
Größe 51 ist ein Kinderbett|Verkäufer hier. Ich bete noch
Unsere Nummer 6 rollt fünfmal >> und steht dann im Halteverbot|Ein Ellbogen am Tag hält wach
Ich hätte Linsen für 400 da|Komm zu meiner Mutter. Sie freut sich seit Jahren auf so jemanden
Couch ungeschlagen seit 1997|Auswärtssieg für das Kissen
Ich saß in 14B und hab deine Knie kennengelernt|Beinfreiheit ist auch nur ein Wort
Der Baum hat hoffentlich gelächelt|Kind hat recht`,
  lottebrandvoort: `Nose has its own ranking now|Welche Banane war besser
14 rackets?? I have one and it’s bent|One pair of jeans is confidence
Coaches and rest days, name a worse love story|Fire him. After the run
Little brothers are undefeated >> can confirm, am little brother|We will talk about it at Christmas
My washing machine says thanks too|Red socks, green socks, no white socks
It was a lawyer, I’m sure|Tiebreaks took two years off my life
Song list please|The car knows all the words by now
Which dog? Asking for the dog >> he’s verified now|Best autograph ever
Me, feeding a baby in Leeds 👋|Hier! Schichtdienst grüßt`,
  dariovesc: `Der Stau kennt keine Pole Position|Hupen hilft übrigens nicht, hab’s getestet
Bei mir umgekehrt: Kopf aus, Helm vergessen|Kurz und gut
Schuhe ohne Schnürsenkel, gern geschehen|5 g hab ich nur in der Briefwaage
Regen ist, wenn alle anderen langsamer werden|Team schaut schon böse aufs Radar
Kombi mit Dachbox? >> bitte sag ja|Mein Fahrlehrer liest hier mit
Quadratische Augen, runde Lenkräder|Welche Strecke war’s?
2,1 Sekunden brauch ich zum Seufzen|Die linke Socke ist immer das Problem
Mein Navi sagt 1 Std. 20|Zu Fuß merkt man erst, dass da ein Berg ist
Was hast du gesungen?? >> Schlager. Er singt immer Schlager|Funkspruch als Klingelton bitte`,
  bigmodreyling: `Mama hat trotzdem recht|Hast du ihr wenigstens den Mundschutz gezeigt
Samstag dann aber zwei Stück|Die Waage lügt, sag ich seit Jahren
Ich lach morgens nie, bin ich jetzt Boxer|Seil hat mich heute auch umgehauen
Wespen sind auch das Endlevel|Nächster Gegner bitte im Wespenkostüm
Welche Richtung hatte sie denn vorher|Charakternase. Lassen
Talent sichern, sofort Verträge machen|Meiner ist sechs und schlägt auch sehr schnell. Vor allem Türen zu
Ein paar davon hätte ich gern für den Berufsverkehr|Meine Dusche reicht mir für solche Wörter
Und der Kaffee?|Guten Morgen, Champ. Ich lieg noch
Wie laut hast du geschnarcht >> Reihe 9 hier: sehr|Actionfilm verloren durch K. o.`,
  runaeikeseth: `Meanwhile I wear a coat at plus 12|Minus 18 und lächeln, Respekt
Adulting with a rifle. Put it on a shirt|My heart rate is 180 on the stairs
Smooth hands season|Das riecht noch drei Wochen, oder
I would honk AND wave|Mein Dorf hätte sofort die Zeitung gerufen
Reindeer 1, Olympic dreams 0|Rentier hatte Vorfahrt, rechts vor links
Show the dog please >> THE DOG|Fünf von fünf, ich treff nicht mal den Mülleimer
Recipe? For emergencies|Der Löffel steht, dann ist er gut
Nine hours is efficient, I still think about 2011|Der letzte Schuss wohnt im Kopf mietfrei`,
  tjark_ohlendieck: `Haare sind das neue Kreuzband|Weitermachen ist deine Therapie, oder
Mein Lenkrad klebt seit der C-Jugend|Waschmaschine hat gekündigt
Und dann gibt’s nicht mal Freiwurf >> 😂😂|Handballer haben halt andere Knochen
Der Torwart redet mit keinem, das ist normal|Wie viele waren drin? Ehrlich
Bockwurst hat mich überzeugt|Bin da, Reihe 3, mit Senf
Kann dein Knie auch Lottozahlen|Besser als jede App
Bestimmt wieder drei Stunden Mitgröl-Hits|Beschwerde Nummer vier: von mir, von zu Hause aus
Bitte nicht in die Sonne legen|Mit Sprudel aufgießen und trinken`,
  "elodie.marchandeau": `Les miennes l’ont obtenu, le divorce|180 km schaff ich im Jahr. Mit dem Bus
Les vaches t’ont doublée ? >> deux fois|C’est ça, la vraie vue
On peut remplacer vélo par canapé ?|La semaine parfaite
11, c’est un petit déjeuner|La science a parlé
Le vent a une carte d’abonnement|C’est la loi du cycliste
Ta mère lit les commentaires 👀 >> oups|Il dort dans la chambre, j’espère
La boue, c’est du maquillage|Regen, Matsch, Montag. Kenn ich`,
  talvensaari77: `Whose tooth is it then?? >> we need answers|Zahnfee macht Überstunden
And mine are for complaining|Eis ist zum Essen, Mika
91 und sauniert täglich, der Mann hat’s verstanden|Your grandpa is my new coach
Please post the photo|My passport photo has the same story
I wear shorts in winter. I regret everything|Kurze Hose im Januar ist ein Charaktertest
What time is the nap exactly, need it for my calendar|Goals, honestly
Two more words: ice bath|Beine aus Pudding, kenn ich vom Treppenhaus`,
  inescarvalhosa: `Almoço também não fugia 😂|Ich hab beim Lesen Salz geschmeckt
O mar e a minha avó acordam à mesma hora|5h?? Só para apanhar avião
E em março ainda sai|Mein Shampoo sagt nein
As gaivotas mandam em Portugal|Die Möwe von Norderney hat Verwandtschaft
Descansa em paz, prancha 🏄|Humor intakt ist das Wichtigste
Decisão certa|Zwei für mich bitte
Eu tento e caio, dois em um|Hab’s probiert. Der Sand war weich`,
  kofi_9komma9: `Vier Jahre für neun Sekunden, und ich hab keine Geduld für die Mikrowelle|Welche Soße auf den Hotdog?
Wecker ist auch nur ein Fehlstart|Bei mir war’s genau andersrum. Nein, war’s nicht
Der Bus hat ja auch nur einen Gang|Einmal als Busfahrer: bitte nicht einsteigen, vorauslaufen
Frosch-Weltrekord incoming|Quak
Wer hat gewonnen >> der Hund. Immer der Hund|Mein Dackel fühlt sich angesprochen
Bei mir sind’s die Pfannen|Ordnung wird überschätzt
0,3 Ausreden könnt ich dir leihen|Rückenwind hab ich nur beim Heimfahren mit dem Rad
„Locker“ und „nur kurz“ sind verwandt|Trainer lügen aus Liebe`,
  tankdubrowski: `Second breakfast is a right|How many is a dozen in your world
We see you, big men|Linemen are the bass player of football
And the second truck needs a small truck for snacks|Mein Fahrrad fühlt sich klein
Respect for trying 🤝|Bei Minute 20 hätte ich dich auswechseln lassen
Taco is the real coach|Same schedule, minus the film study
Hat hair, helmet hair, no hair. The circle of life|Frisur sitzt. Irgendwo
Sled remains undefeated|Schlitten will ein Rückspiel`,
  paulinazwirn: `Bei mir ist es beides|Wie viele Stufen waren’s
Mit Hafermilch geht’s >> nein|Montag schmeckt immer ein bisschen nach Kreide
Und im Bus hält einen keiner|Zehn Zentimeter ist mein Schreibtisch auch noch frei
Nenn ihn „Der Dennis“ >> was hab ich gemacht|Blaue Flecken zählen als Applaus
Ich hing einmal. Drei Sekunden. Nie wieder|Der Hausmeister musste mich abnehmen
Tasche: 1, Paulina: 1|Das ist meine ganze Karriere in einem Satz
Bei mir der kleine Muskel hinterm Ellbogen, vom Popcorn|Gibt es dafür Punkte`,
  karadenli_judo: `Kollar gitti, ruh kaldı 😂|400?? Benim en fazla sofaya
Verbeugen könnten wir im Büro auch mal einführen|Schön gesagt
Mit sechs! Vertrag anbieten|Hast du geweint
Baklava ist die beste Gewichtsklasse|Mit Pistazie bitte
Ich trau mich. Per Kommentar|Nächste Woche. Vielleicht. Nein
Abi doğru söylüyor|Erst Tee, dann alles
Sofa hat abgeklopft|Kannst du Samstag? Dritter Stock, kein Aufzug`,
  "hoshikane.climbs": `指、お疲れさま 😂|Kann man Finger krankschreiben
41 tries is also a sport|I gave up on a jar at try 3
Extra crunchy rice|Kreide im Essen ist mein Kindheitstrauma
Looked easy. Tried a door frame. Fell|Kameras lügen, sag ich auch immer
Honesty hurts my knees|Runter ist immer schwerer, sagt auch meine Katze
見るだけもトレーニング|Wände anstarren kann ich auch, montags
Best nap spots, a list|Weicher als meine Matratze`,
  bullseye_leroy: `Pie first, darts second|Welche Pastete, das ist wichtig
I heard that sigh in Cardiff|Double 16 ist der Elfmeter des kleinen Mannes
Tell the forearm I’m sorry|Alles, was ich nicht kann, ist Sport
Can you see it from space|Mein Fernseher hat die Farbe runtergedreht
RIP clock >> it’s still right twice a day|She’s going to love the hole in the wall
Parking is triple 20 with witnesses|Einparken hat halt keine Übungsscheibe`,
  "femke.oosterdiep": `Humor 0 is my favourite temperature|4:45 is geen tijd, dat is een straf
Lekker fris toch|Besser als Umkleide
Teach me the eating part|Tapern kann ich. Nur ohne vorher
Straighter than my whole life|Handschrift schwimmt auch gegen den Strom
Eén keer telt niet|Rustdag, zei ze
Sleeves are overrated|Schultern sind das neue Kleid`,
  betancorpadel: `Corre y sufre, sí. Abrazar, solo si gana|Klingt wie meine Ehe
Yo dije siesta|Smash den Montag
Con la pared al menos no se discute|Die Wand meldet sich nie krank
¿De qué sabor?|Bilanz stimmt, Steuerberater nickt
Queremos partido con la abuela YA >> pago entrada|Omas Rückhand gefürchtet im ganzen Viertel
Soy el del coche rojo. Te perdono >> 😂😂|Mein Auto ist auch rot, ich park jetzt woanders`,
  carlawinterhalder: `Flutlicht und Freistöße, mehr braucht’s nicht|Der Platzwart will auch mal heim >> Platzwart hier: soll bleiben
Sie sind im Netz. Im blauen. Nein, im anderen|Und wer sie wieder nicht eingesammelt hat
Meine war eine davon!! Sie schläft im Trikot|Genau dafür macht man das
Dehnen ist Yoga ohne Musik|Ich dehn mich nur nach der Fernbedienung
30 Grad oder 40? Fachfrage|Meine Waschmaschine hat Angst
Drei?? Wer war das >> wir schweigen|Beine zu, Kapitänin 😄
Und wer singt schief|Eine Kabine ohne Lärm ist ein Wartezimmer
Gerd hier. Danke. Hatte was im Auge|Ohne die geht gar nichts`,
  dedemontalvar10: `And the boots had nails|Früher war sogar das Früher besser
Heart still plays 90|Knie in Rente, Zunge nicht
Best answer in football history|Grüße an die Mama
Best comment on ageing ever|Rücken hat Vertrag bis Lebensende
Told my son. He looked up. Ball hit him|Kopf hoch, im wahrsten Sinne
Offside before nine is healthy|Kaffee, Zeitung, schimpfen: Lebensziel
Who was the victim? >> his neighbour|58 und immer noch gemein`,
  "ozan.freestyle": `Zwei Sekunden, die ich fünfzigmal schaue|4 Stunden schaff ich nur bei Serien
Bei mir liegt die Fernbedienung da|Hat er ein eigenes Kissen
Meine Beine fühlen sich bedroht|Bitte einmal gegen unseren Abwehrchef
Das halbe Brötchen war von mir|Besser bezahlt als mein Praktikum
Montagmorgen kann ich auch, sogar dienstags|Name passt perfekt
Ich wohn auch unter so einem. Teppich hilft nicht|Nachbar mit Stil`,
  kevinkannsnicht: `Vier Minuten Profi, das schaffen nicht alle|Trainingslager im Bett
Ich sag beim Kino „danke, Ihnen auch“ >> beim Film?? >> beim FILM|Kellner erzählen sich das abends
Meiner heißt Murat und kennt meine Geheimnisse|„Kevin, wie immer?“ „Wie immer“
11 Minuten ist Bestwert|Und wie hast du das gemessen >> am Handy
Der Bauch war noch drei Straßen weiter zu hören|Bademeister im Ruhestand seitdem
Meine schickt mir Mitleid|Sag ihr: selten
Nichte 1, Kevin 0. Ewige Tabelle|Hat sie auch „such ihn im Gebüsch“ gerufen
Und ich glaub dir jedes Mal|Fünf Minuten sind ein Gefühl
In der 90. dann Interview|Kreisliga-Karriere: Einlauf, Auslauf
Hat der andere wenigstens danke gesagt|Hauptsache irgendein Auto ist sauber`,
  zockermaxe: `Popcorn steht. Ohrstöpsel auch|Geschrei reicht mir völlig
Schweigeminute für alle sechs|Warst du das oder die Wand
Der Router ist Abseitsspezialist|Wie geht es den Blumen >> auch schlecht
Wir haben als Chat versagt. Oder gewonnen|Torwart im Sturm trifft öfter als mein Neuner
Ich hab elf davon. Ganze Mannschaft|Links verteidigt sich halt nicht von allein
Unhöflich UND richtig|Du lagst HINTEN 😂
Wohnt bestimmt ruhig|Meine Mutter. Sie wohnt bei mir oben
Wie geht’s dem Verein denn? >> finanziell schwierig|Saison 14, Ehejahr 0
Pantomime-Stream wann|Endlich konnte ich mitreden
Wir sagen nix. Hallo Mama von Maxe 👋|Um 4 Uhr nachts wird es philosophisch`,
  tantegisela: `Zählt ein warmes Croissant|Ich fühl mich erwischt, Gisela
Gisela an die Seitenlinie|Der Linienrichter hat’s auch nicht verstanden
In der Wiederholung hat er dich aber gehört|Zweimal schreien, sicher ist sicher
Trinken Sie viel, dann geht das weg 😂|Viral mit Wärmflasche
Aerodynamisch! Ich schmeiß mich weg|Damit kommst du durch jede Abwehr
Foto vom Hund SOFORT|Hund ist jetzt die Nummer 7
Ich schau unterm Kissen durch|Und wenn’s gut ausgeht, war ich die ganze Zeit dabei
Endlich sagt es eine|Rheinland gegen Schwaben in 3, 2, 1 >> mit Brühe. Ende
Hab das Handy weggelegt. Nach diesem Kommentar|1974 war auch schon alles richtig`,
  taktiktill: `Ich bin bei 4/27 und brauch eine Pause|27 Teile, ich nehm mir Urlaub
Schreib das an jede Kabinentür|Mein Trainer lässt trotzdem Runden laufen
Weite Einwürfe: ja oder ja|6 Stunden?? Geht es dir gut >> nein
Halbraum ist mein Flur|Er hat es wieder gesagt
Und meistens bin das ich|Tanzkurs für die Viererkette
Und die braucht bald einen Co-Trainer|Magnete sind alle beim Kühlschrank
Der Pass vor dem Pass vor dem Pass|Eishockey nickt
Gabel auf der Doppelsechs?|Der Löffel gehört auf die Bank`,
  lenalaeuft: `Frühstückslauf, da bin ich dabei|Welche Marmelade gibt bei km 7 Schwung
Meine Ausreden haben eigene Schuhe|Schuhe stehen da. Seit März
Mein Körper sagt „hä“ schon beim Aufstehen|Schreib ich auf den Spiegel
Ehrlichster Laufpost des Jahres|Keine Lust ist auch ein Tempo
Mit 16 hatte ich noch Knöchel|Danke, umgeknickt wird ab jetzt weniger
Der sagt „gleich da“ und ist es nie|Meiner lügt schon ab Kilometer zwei
Losgegangen. Zum Kühlschrank. Zählt >> zählt|Brauchte ich heute, danke
Meine quietschen in Moll|Regen von innen und außen
Hart geübt, ganzes Wochenende|Da bin ich Olympia`,
  loeffelweise: `Meins schmeckt nach Leitung|Badewanne, ertappt
Meine Anrufe kommen immer bei Rührei|Geduld ist ausverkauft
Eine Zehe heißt eine Knolle|Kein Vampir seit 1990 hier gewesen
Bei uns heißt es „Augen zu“|Mittwoch schmeckt jeden Tag anders
Ein Topf, eine Gabel, eine Decke|Danke im Namen meiner Spüle
Hat jemand nach dem Rezept gefragt, die Tür zieht|Hauptsache selbst gebacken
Langeweile war der beste Teil|Reis, Huhn, Traurigkeit
Ich hab die 8 Minuten 2021 mal erwischt|Avocado ist Glücksspiel
Ich hab Angst. Vor Käse auf dem Hemd|Neapel hat geliked`,
  kofferkind: `Und die Jacke mit neun Taschen|Am Gate dann Sauna
Fenster + Mitte frei = Lottogewinn|Ich bin der Niemand, sorry
So fangen alle guten Geschichten an|Name vom Dorf bitte! >> nein, sonst sind wir alle da
Du hast nicht geschlafen, ich hab’s durchgehört|Der zwölfte war auch nicht besser, sorry
Oma-Kompass schlägt jede App|Und nie, wo Fotos auf der Karte sind
Einfach überall lächeln|„Danke“ geht immer mit Essen im Mund
Zwei Jahre? Ich find noch Sand von 2014|Strand zum Mitnehmen
Reisepass hast du aber? >> …|Ladekabel gibt’s nur für die anderen`,
  djohrwurm: `Welcher Hund, welche Rasse, welcher Takt|Jury hat vier Pfoten und recht
Es ist 3 Uhr nachts. DANKE|Ich summ das jetzt beim Zahnarzt
Kleinkleckersdorf wartet|Hamm! Uns weckt sonst keiner
Der Schlagzeuger ist eine Pfütze|Wer trägt da freiwillig Schwarz
Kabine an Studio: bitte melden|Bei uns läuft seit 2016 dasselbe
Die Müllabfuhr hat Rhythmus, unterschätzt|Dienstag 6:10, Remix wann
Die Vögel wollen Tantiemen|Lerche auf der Zweitstimme, stark`,
  karimzieht: `Eine Träne hab ich gesehen, Minute 14|50 Packs und mein Bruder zieht ihn im ersten
Welche Linie, die S-Bahn hat gute Werte|Und selbst die kam zu spät
Kein Problem, ein Talent. Oder beides|Du brauchst Urlaub. Ich auch
MIT SCHALE hat er gesagt, wir haben’s alle gehört|Zitrone liegt schon bereit
Wenigstens Vitamine|Gesicht bitte in Zeitlupe
Wie geht’s der Tür|Der Nachbar dachte, es brennt
Sechs. Und ein Gebet|Fünf, einer muss ja den Bus fahren`,
  fraeuleinfehlpass: `Die vierte Minute ist nur Atmen|Meine Mailbox klingt genauso
Hier. Platz 2. Mein Beruf ist eigentlich Bäcker|Und nach 80 Minuten: „hab ich doch gesagt“
Wir müssen reden, ich hass die auch|Kurze Ecke = nächstes Date fällt aus
Die Schlange ist das eigentliche Spitzenspiel|Ich hab die zweite Hälfte 1x in der Schlange verbracht
Objektiv: Das war NIEMALS Abseits|Zweite Minute: heiser
Platz 1 muss aus dem Osten kommen, sorry >> fight|Freitag nehm ich mir frei
Welches Jahr haben wir|„Nur kurz“ ist die größte Lüge im Fußball
In der Sauna!! 😂|Schal ist kein Kleidungsstück, Schal ist Haltung`,
  horstmachts: `Und dann nochmal zum Baumarkt|Bei mir: nie messen, viermal fluchen
Kunst ist, wenn’s wackelt|Bei mir hängt viel Kunst
Nachbar hier: bin bereit|40 Euro und ein Finger
Ich hab drei 13er und keinen 10er >> tausche|Der 10er wohnt bei den Socken
Haus von 1920, da ist gerade eine Meinung|Wasserwaage zurückgeben, Haus behalten
Schwiegersohn liest mit 👋|Der meint es gut, das ist das Schlimme
Tiefsinniger wird’s heute nicht|Meine Dübel sind eher Bekannte`,
  miaminimal: `Der andere Schuh ist immer das zehnte Outfit|Kapsel-Garderobe, Kapsel-Chaos
Weiß war gestern|Ich trag Tüten drüber. Mode
Weste gewinnt sogar gegen Hitze|Wo landet der mit den Badelatschen
Endlich hat der Satz Beweise|Ich hab ausgemistet und alles zurückgeholt
Mein Bruder sucht die Jacke seit 2019|Geliehen für immer
Verwaschen kann ich, 60 Grad|Mein ganzer Schrank ist im Trend
Hab ich zur Taufe gemacht. Stille|Welche Nummer passt zu grau?`,
  quizonkel: `60?! Ich hab nachgezählt. Stimmt. Frechheit|Meiner hat keine Luft und trotzdem Ecken
Mein Mitbewohner verlangt Nachzählung|Koala ist mein neues Vorbild
Wegen der Uhr, sagt mein Opa >> Opa klingt überzeugt|Damit Zuschauer beschäftigt sind
Canberra! Einmal im Leben war Erdkunde gut|Ich hab Sydney gesagt. Leise
Das Gewissen, eindeutig, nach 22 Uhr|Hängt vom Kuchen ab
Bei uns: bis das Kind den Löffel findet|Dienstag ist großzügig`,
  wetterwolle: `Rasenheizung auf Balkon wann|Heiter bin ich erst nach Kaffee
Also doch Schirm. Also doch kein Schirm|Trefferquote 50 Prozent, wie meine Tipps
Flanke aus Bremen gerade in Hannover angekommen|Frisur auch auf eigene Gefahr
Block A sieht oft nicht mehr >> autsch|Ich war da. Glaube ich
Woher weißt du, wo ich wohne|Immer wir. IMMER
👏👏 kurz genug?|Einmal im Jahr hat jeder recht`,
  julevloggt: `Die Laune hätte ich dagelassen|Kaffee zuerst, gute Reihenfolge
Mein ganzer Morgen in einem Satz|20 Minuten ist noch pünktlich
Und hat sie zurückgeherzt?|Kündigen, umziehen, neuer Name
Bei mir stand es danach vor der Tür|Zimmer neu, Chaos alt
Frag ich trotzdem: WER IST ES|Der mit der blauen Mütze, oder >> OMG
Meiner: auch Wäsche|Zählt bügeln als eigene Folge
Willkommen im Club, Bonbons sind Pflicht|Welches Stadion?! Und wann wieder`,
  nutmegtwins: `Did the letters still arrive|Postbote an Verein: bitte melden
The other one|Left twin. Or right. Whichever
RIP plants 🪴|Mum’s flowers never stood a chance
Flip-flop physics is a science|My record: hit myself
Sign Mum immediately|Mütter treffen immer, wenn’s verboten ist
My uncle. With pride|Pike ist Tradition
What happened to the other two|98 kluge Menschen`,
  abuelafutbol: `Abuela tiene razón siempre|El nieto está castigado
Y sin croquetas|Regel erklärt. Danke Oma
Guárdeme cuatro|El partido puede esperar, las croquetas no
Y que traiga el cambio exacto|Der Schiri sucht heute noch den Bäcker
Eso es rendimiento|¿Y las camisas ganaron?
Con bufanda y todo|Mein Torwart könnte so eine Oma brauchen`,
  profballon: `Moi c’est l’inverse, je fonds|Ball ja, Knie nein
La mienne lit ce compte, prof|Exemple validé
L’inverse chez moi : 100 % mur|Bei mir trifft Physik immer die Mauer
Et alors, combien ?|Avec une petite ou une grande main
Copie blanche, monsieur|Handspiel ist, wenn alle schreien`,
  stattosteve: `Big if true|Source: the line
And then a chart of the charts, please|My therapist has one about me
I fear all of them|Unser Rekord: 61. Kein Witz
Expected ghosting: 2.7|0.03 is above league average
Actually…|72 %, um genau zu sein
Somebody finally explained corners|Gruppenkuscheln mit Trikotziehen`,
  papaabseits: `Meine sagt: „Der Ball ist schuld.“ Auch gut|Mit fünf schon Bundestrainerin
Grasflecken: Gallseife. Bitte|Titel verteidigt, Respekt
Hausrat zahlt nur einmal, Tipp von mir >> aua|Torwart heißt neue Lampen
Schönstes Spiel der Welt in einem Satz|Und einer pflückt Blumen
„Magen“ ist immer glaubwürdig|Lehrerin hier. Wir wissen es
Mittwoch auch, rate ich mal|Gegen Sechsjährige grätscht man nicht. Ich weiß das jetzt
Mahlzeit|Glanzkarte? Dann war’s teuer`,
};
const by = new Map<string, string[]>();
const LISTED = [...FORMER, ...CREATORS];
for (const f of LISTED) { const l = (UNDER[f.h] ?? "").split("\n"); f.posts.forEach((p, i) => by.set(p, l[i] ? l[i]!.trim().split("|") : [])); }
for (const [t, l] of STAR_UNDER) by.set(t, l);
export const under = (post: string): string[] => by.get(post) ?? [];
export const missing = () => LISTED.flatMap((f) => { const n = (UNDER[f.h] ?? "").split("\n").length; return n === f.posts.length ? [] : [`${f.h}: ${f.posts.length} Beiträge, ${n} Zeilen`]; });
