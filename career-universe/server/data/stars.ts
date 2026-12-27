/** Echte Fußballstars im Feed, auf Wunsch des Nutzers. Nur Name, Land und Position sind echt. Alle Beiträge und Kommentare sind ausgedacht und in der App als simuliert gekennzeichnet.
 *  Darum gilt hier: nur harmloser Fußballalltag. Keine Aussagen über andere echte Personen, Vereine, Transfers, Ergebnisse, Familie, Politik oder Werbung, und keine echten Kontonamen.
 *  Nicht aufgenommen: Minderjährige, Verstorbene und Personen mit schweren Vorwürfen. */
export type StarTongue = "de" | "en" | "es" | "fr" | "pt" | "it" | "nl";
type Role = "T" | "V" | "M" | "A" | "L";
export interface Star { h: string; n: string; what: string; kind: "star"; tag: "profi"; reach: number; posts: string[]; lang: StarTongue }
const ROLE: Record<Role, string> = { T: "Tor", V: "Abwehr", M: "Mittelfeld", A: "Angriff", L: "Legende" };

/** Land, Sprache, Namen mit Position. Ein Stern steht für die größten Accounts. */
const PEOPLE: [string, StarTongue, string][] = [
  ["Deutschland", "de", "Florian Wirtz:M*,Jamal Musiala:M*,Kai Havertz:A,Joshua Kimmich:M*,Leroy Sané:A,Serge Gnabry:A,Antonio Rüdiger:V,Jonathan Tah:V,Nico Schlotterbeck:V,Marc-André ter Stegen:T,Manuel Neuer:T*,Niclas Füllkrug:A,Deniz Undav:A,Nick Woltemade:A,Karim Adeyemi:A,Aleksandar Pavlović:M,Angelo Stiller:M,Maximilian Beier:A,David Raum:V,Robert Andrich:M,Leon Goretzka:M,İlkay Gündoğan:M,Julian Brandt:M,Oliver Baumann:T,Lennart Karl:M,Thomas Müller:A*,Alexandra Popp:A,Lena Oberdorf:M,Klara Bühl:A,Giulia Gwinn:V,Ann-Katrin Berger:T,Jule Brand:A,Toni Kroos:L*,Mats Hummels:L,Marco Reus:A,Philipp Lahm:L,Bastian Schweinsteiger:L,Miroslav Klose:L,Michael Ballack:L,Lukas Podolski:A"],
  ["Österreich", "de", "David Alaba:V,Marcel Sabitzer:M,Konrad Laimer:M,Marko Arnautović:A,Christoph Baumgartner:M"], ["Schweiz", "de", "Granit Xhaka:M,Manuel Akanji:V,Gregor Kobel:T,Yann Sommer:T"],
  ["Frankreich", "fr", "Kylian Mbappé:A*,Ousmane Dembélé:A*,Michael Olise:A*,Désiré Doué:A,Bradley Barcola:A,Rayan Cherki:M,William Saliba:V,Dayot Upamecano:V,Ibrahima Konaté:V,Jules Koundé:V,Aurélien Tchouaméni:M,Eduardo Camavinga:M,Warren Zaïre-Emery:M,Marcus Thuram:A,Mike Maignan:T,Antoine Griezmann:A*,N’Golo Kanté:M,Hugo Ekitiké:A,Randal Kolo Muani:A,Kadidiatou Diani:A,Wendie Renard:V,Zinédine Zidane:L*,Thierry Henry:L*"],
  ["Spanien", "es", "Lamine Yamal:A*,Pedri:M*,Gavi:M,Rodri:M*,Nico Williams:A,Dani Olmo:M,Ferran Torres:A,Fabián Ruiz:M,Mikel Merino:M,Martín Zubimendi:M,Pau Cubarsí:V,Marc Cucurella:V,Dean Huijsen:V,Unai Simón:T,David Raya:T,Mikel Oyarzabal:A,Álvaro Morata:A,Aitana Bonmatí:M*,Alexia Putellas:M*,Sergio Ramos:V*,Andrés Iniesta:L*,Xavi:L,Iker Casillas:L"],
  ["England", "en", "Jude Bellingham:M*,Harry Kane:A*,Bukayo Saka:A*,Phil Foden:M,Cole Palmer:M*,Declan Rice:M,Trent Alexander-Arnold:V,Jordan Pickford:T,John Stones:V,Reece James:V,Marcus Rashford:A,Ollie Watkins:A,Eberechi Eze:M,Morgan Rogers:M,Jack Grealish:M,Lauren James:A,Alessia Russo:A,Lucy Bronze:V,Leah Williamson:V,David Beckham:L*,Wayne Rooney:L"],
  ["Argentinien", "es", "Lionel Messi:A*,Julián Álvarez:A,Lautaro Martínez:A,Enzo Fernández:M,Alexis Mac Allister:M,Emiliano Martínez:T,Cristian Romero:V,Rodrigo De Paul:M,Franco Mastantuono:M,Ángel Di María:A,Nico Paz:M"],
  ["Brasilien", "pt", "Vinícius Júnior:A*,Rodrygo:A,Raphinha:A*,Neymar:A*,Endrick:A,Estêvão:A,Marquinhos:V,Gabriel Magalhães:V,Alisson:T,Ederson:T,Bruno Guimarães:M,Casemiro:M,Matheus Cunha:A,Gabriel Martinelli:A,Marta:A*,Ronaldinho:L*,Kaká:L*,Cafu:L"],
  ["Portugal", "pt", "Cristiano Ronaldo:A*,Vitinha:M*,João Neves:M,Nuno Mendes:V,Bruno Fernandes:M,Bernardo Silva:M,Rúben Dias:V,Rafael Leão:A,Gonçalo Ramos:A,João Félix:A,Diogo Costa:T,Geovany Quenda:A,Luís Figo:L"],
  ["Italien", "it", "Gianluigi Donnarumma:T*,Nicolò Barella:M,Sandro Tonali:M,Alessandro Bastoni:V,Federico Dimarco:V,Federico Chiesa:A,Moise Kean:A,Riccardo Calafiori:V,Gianluigi Buffon:L*,Andrea Pirlo:L,Francesco Totti:L,Alessandro Del Piero:L"],
  ["Niederlande", "nl", "Virgil van Dijk:V*,Frenkie de Jong:M,Cody Gakpo:A,Xavi Simons:M,Memphis Depay:A,Denzel Dumfries:V,Ryan Gravenberch:M,Tijjani Reijnders:M,Matthijs de Ligt:V,Jeremie Frimpong:V,Micky van de Ven:V,Vivianne Miedema:A,Arjen Robben:L,Wesley Sneijder:L"],
  ["Belgien", "en", "Kevin De Bruyne:M*,Thibaut Courtois:T,Romelu Lukaku:A,Jérémy Doku:A,Leandro Trossard:A,Eden Hazard:L"], ["Norwegen", "en", "Erling Haaland:A*,Martin Ødegaard:M,Alexander Sørloth:A,Antonio Nusa:A,Caroline Graham Hansen:A,Ada Hegerberg:A"], ["Schweden", "en", "Alexander Isak:A*,Viktor Gyökeres:A*,Dejan Kulusevski:M,Lucas Bergvall:M,Zlatan Ibrahimović:L*"], ["Dänemark", "en", "Victor Froholdt:M,Rasmus Højlund:A,Pierre-Emile Højbjerg:M,Andreas Christensen:V,Pernille Harder:A"],
  ["Polen", "en", "Robert Lewandowski:A*,Wojciech Szczęsny:T,Ewa Pajor:A"], ["Kroatien", "en", "Luka Modrić:M*,Joško Gvardiol:V,Mateo Kovačić:M"], ["Georgien", "en", "Kvicha Kvaraskhelia:A*,Giorgi Mamardashvili:T"], ["Slowenien", "en", "Jan Oblak:T,Benjamin Šeško:A"], ["Ukraine", "en", "Artem Dovbyk:A,Oleksandr Zinchenko:V"], ["Türkei", "en", "Arda Güler:M*,Kenan Yıldız:A,Hakan Çalhanoğlu:M"], ["Schottland", "en", "Scott McTominay:M,Andrew Robertson:V"], ["Wales", "en", "Gareth Bale:L*"], ["Ungarn", "en", "Dominik Szoboszlai:M"], ["Slowakei", "en", "Milan Škriniar:V"],
  ["Ägypten", "en", "Mohamed Salah:A*,Omar Marmoush:A"], ["Marokko", "fr", "Brahim Díaz:A,Yassine Bounou:T,Bilal El Khannouss:M"], ["Senegal", "fr", "Sadio Mané:A*,Nicolas Jackson:A"], ["Nigeria", "en", "Victor Osimhen:A*,Ademola Lookman:A,Asisat Oshoala:A"], ["Kamerun", "fr", "Bryan Mbeumo:A,André Onana:T"], ["Ghana", "en", "Mohammed Kudus:A,Antoine Semenyo:A"], ["Guinea", "fr", "Serhou Guirassy:A"], ["Gabun", "fr", "Pierre-Emerick Aubameyang:A"], ["Elfenbeinküste", "fr", "Amad Diallo:A,Didier Drogba:L*"],
  ["Ecuador", "es", "Willian Pacho:V,Moisés Caicedo:M,Piero Hincapié:V"], ["Uruguay", "es", "Federico Valverde:M*,Ronald Araújo:V,Darwin Núñez:A,Luis Suárez:A*"], ["Kolumbien", "es", "Luis Díaz:A*,James Rodríguez:M,Linda Caicedo:A"], ["Mexiko", "es", "Santiago Giménez:A,Edson Álvarez:M"], ["Chile", "es", "Alexis Sánchez:A"],
  ["USA", "en", "Christian Pulisic:A*,Weston McKennie:M,Tyler Adams:M,Folarin Balogun:A,Trinity Rodman:A,Alex Morgan:L"], ["Kanada", "en", "Alphonso Davies:V*,Jonathan David:A"], ["Australien", "en", "Sam Kerr:A"], ["Südkorea", "en", "Heung-min Son:A*,Kang-in Lee:M,Min-jae Kim:V"], ["Japan", "en", "Takefusa Kubo:A,Kaoru Mitoma:A,Wataru Endo:M"],
];

/** Beiträge je Sprache. Vor „::“ steht die Position, für die sie passen, nach „||“ die Kommentare dazu. */
const POSTS: Record<StarTongue, string> = {
  de: `Gute Einheit heute. Beine schwer, Laune gut||Schwere Beine kenn ich. Vom Treppensteigen|Stark, weiter so
Regeneration. Sprich: Couch||Endlich eine Sportart, die ich auch kann >> Weltklasse sogar|Verdient
Regen, Flutlicht, kurzer Rasen. Besser wird’s nicht||Gänsehaut nur vom Lesen|Doch. Mit Bratwurst >> ok, stimmt
Heute verloren im Fußballtennis. Es war aus. Klar aus||Der Ball war drin, gib’s zu|Videobeweis bitte
Morgen Matchday. Früh ins Bett||Und dann bis zwei am Handy >> erwischt|Viel Erfolg!
Kabine ist heute sehr laut. Ich sag nicht, wer||Wir wissen alle, wer|Playlist bitte
Tag frei. Und was mach ich? Fußball schauen||Wir sind gleich >> bis auf das Gehalt|Berufskrankheit
Danke für die Stimmung gestern. Man hört euch auf dem Platz wirklich||Meine Stimme ist immer noch weg|Immer wieder gern
Kreisspiel verloren, zwei Tunnel kassiert. Reden wir nicht drüber||Zu spät, wir reden drüber|Zwei?? Autsch
Eistonne. Vier Grad. Warum macht man das||Ich dusche schon bei 30 mit Schal|Respekt
Neue Schuhe eingelaufen. Fersen sagen nein||Blasenpflaster-Gang|Welche Farbe denn?
Wieder Training mit dem Team. Hat gefehlt||Schön, dass du wieder dabei bist|Darauf hab ich gewartet
T::Zu null im Training. Zählt nicht, freut mich trotzdem||Doch, zählt|Weiße Weste ist weiße Weste
T::Handschuhe nass, Knie grün, alles gut||Torhüter sind einfach anders gebaut|Wichtigste Position auf dem Platz
V::Eine Grätsche kann auch schön sein||Kunst. Einfach Kunst|Mein Trainer hat geweint vor Glück
V::Heute im Training vorne gespielt. Versteh jetzt, warum die nie zurücklaufen||😂😂😂|Endlich sagt’s einer
M::Zwölf Kilometer. Meine Uhr hat gratuliert||Zwölf? Mit dem Auto ja|Lunge aus Stahl
M::Der schönste Pass ist der, den vorher keiner sieht||Ich seh ihn nachher auch nicht|Fußball-Poesie
A::Abschlusstraining. Drei Latten, ein Tor. Nehm ich||Hauptsache, der eine zählt|Die Latte hat Angst vor dir
A::Freistöße bis zum Flutlicht||Und danach die Bälle selber holen >> das ist das eigentliche Training|Bitte am Wochenende genau so einen
L::Heute wieder gekickt. Kopf ist 25, Knie nicht||Knie sind überbewertet|Technik verlernt man nicht
L::Altes Trikot im Schrank gefunden. Schöne Zeit||Das waren Spiele damals 🥹|Bitte ins Museum`,
  en: `Good session today. Onto the next one||Work never stops|Machine
Recovery day. Doing absolutely nothing and doing it well||Finally something we have in common|Elite resting technique
Matchday tomorrow. Love this feeling||Can’t sleep either >> and you’re not even playing|Let’s goooo
Lost at foot tennis again. The line was wrong||The line has never been wrong|VAR says out
Rain, floodlights, wet grass. That’s football||Poetry|Add a pie and I’m there
Thank you for the noise. We heard every one of you||My throat is gone, worth it|Always
Two nutmegs against me in training today. Moving house||We need names|Pack light 😂
Ice bath. Three minutes. Felt like a season||I complain when the shower takes ten seconds|Respect
Day off, so obviously I’m watching football||It’s a disease >> no cure|Same but unpaid
Boots on, music up. See you out there||What’s on the playlist?|Ready
Bus is quiet. Someone fell asleep on my shoulder||Name and shame|Lucky pillow
Some days are hard. You show up anyway||Needed this today|Mentality
T::Clean sheet in training. Yes, I’m counting it||Counts. I checked|Keepers’ union approves
T::Gloves still wet from yesterday. Lucky pair||Never wash them >> please wash them|Superstition works
V::A good tackle feels as good as a goal||Better, honestly|Defenders unite
V::Headers with no goalkeeper today. Missed one. Nobody saw||We saw|It’s on camera isn’t it
M::Scan, turn, pass. Repeat until dark||Coach is printing this|Simple game, hard to play
M::My legs have officially filed a complaint||Denied|Twelve km will do that
A::Stayed late for finishing. Bar, bar, post, goal||The goal counts double then|Woodwork needs a day off
A::First touch, then everything else||Mine goes straight to the opponent|Class
L::Played with the old boys tonight. Lungs left at half-time||Mine didn’t show up at all|Class is permanent
L::Found my old boots. They still remember things I don’t||Legend 🥹|Frame them`,
  es: `Buen trabajo hoy. Seguimos||Vamos!!|Trabajo y más trabajo
Mañana hay partido. No hace falta decir más||Qué ganas|Hoy no duermo yo tampoco
Día libre. Siesta larga||Eso también es entrenar|Mi deporte favorito
Rondo perdido. Dos caños. No quiero hablar||Hablemos de los caños 😂|¿Quién fue?
Lluvia, luces y césped mojado. Esto es fútbol||Pelos de punta|No hay nada igual
Gracias por el ambiente de ayer. Se os escucha en el campo||Me quedé sin voz|Siempre con vosotros
Hielo en las piernas y sonrisa en la cara||Yo con hielo solo en el vaso|Crack
Balón nuevo, misma ilusión||De niño a grande, igual|Qué bonito
El vestuario hoy suena muy fuerte||Queremos la lista de canciones|Ya sabemos quién fue
Unos días sale todo y otros nada. Mañana otra vez||Cabeza arriba|Grande
T::Portería a cero en el entreno. Yo la cuento||Cuenta, claro|El portero siempre solo y siempre firme
V::Despejar también es un arte||Mi entrenador llora de emoción|Muro
M::El mejor pase es el que nadie espera||Magia|Yo tampoco lo espero cuando la doy
A::Me quedé un rato más tirando a puerta. Palo, palo y gol||El palo ya pide vacaciones|Así se hace
L::Pachanga con amigos. La cabeza va, las piernas no||Clase eterna|El talento no se jubila`,
  fr: `Bonne séance aujourd’hui. On continue||Allez !!|Toujours au boulot
Demain c’est match. On est prêts||Moi aussi, sur mon canapé|Hâte
Jour de repos. Objectif : ne rien faire||Enfin un sport pour moi|Mérité
Toro perdu, deux petits ponts. On n’en parle pas||Si si, on en parle 😂|Des noms !
Pluie, projecteurs, pelouse mouillée. J’adore||Le vrai foot|Frissons
Merci pour l’ambiance hier. On vous entend sur le terrain||Plus de voix ce matin|Toujours là
Bain froid. Trois minutes très, très longues||Je tiens dix secondes|Courage
Le vestiaire est bruyant ce matin. Je ne dirai pas qui||On sait tous qui|La playlist, vite
Des jours avec, des jours sans. On revient demain||Le mental|Respect
Crampons propres. Pour l’instant||Ça va durer cinq minutes|La photo avant le désastre
T::Zéro but encaissé à l’entraînement. Oui, ça compte||Ça compte double|Le mur
V::Un beau tacle, ça se savoure||De l’art|Mon coach valide
M::Regarder avant de recevoir. Tout commence là||Leçon du jour|Quelle vision
A::Resté après la séance pour frapper. Barre, barre, but||La barre demande une pause|Travail travail
L::Petit match entre anciens. Le cerveau va vite, les jambes discutent||La classe ne part jamais|Légende`,
  pt: `Bom treino hoje. Seguimos||Bora!!|Foco total
Amanhã tem jogo. Dormir cedo||Eu é que não durmo|Vamos com tudo
Dia de folga. Sofá e futebol na televisão||Vida boa|Merecido
Levei duas canetas no rondo. Não quero falar disso||Queremos nomes 😂|Eu falo!
Chuva, luzes e relva molhada. Que saudades||Futebol raiz|Arrepio
Obrigado pelo apoio de ontem. Dá para ouvir tudo em campo||Fiquei sem voz|Sempre juntos
Gelo nas pernas, música alta||Qual é a música?|Craque
Um dia de cada vez. Trabalho e alegria||É isso|Inspiração
Chuteiras novas. Agora é marcar o caminho||Lindas|Que venham muitas alegrias
T::Baliza a zero no treino. Conta, sim||Conta muito|Paredão
V::Um corte limpo vale tanto como um golo||Vale mais|Respeita a zaga
M::Olhar antes de receber. O resto é fácil||Fácil para ti 😂|Que visão
A::Fiquei a rematar até apagarem as luzes||Por isso é que entra|Dedicação
L::Pelada com os amigos. A alegria é a mesma||Que saudades de te ver jogar 🥹|Magia pura`,
  it: `Buon allenamento oggi. Avanti così||Forza!|Sempre sul pezzo
Domani si gioca. Che bella sensazione||Non vedo l’ora|Forza ragazzi
Giorno libero. Divano titolare||Divano capitano|Meritato
Torello perso, due tunnel. Cambiamo argomento||No no, parliamone 😂|Chi è stato?
Pioggia, riflettori, erba bagnata. Il calcio||Brividi|Poesia
Grazie per il tifo di ieri. In campo si sente tutto||Senza voce da ieri|Sempre con voi
Gambe pesanti, testa leggera||Io il contrario|Grande
Oggi si ricomincia. Con calma e con fame||Così si fa|Mentalità
T::Porta inviolata in allenamento. Per me vale||Vale eccome|Saracinesca
V::Una chiusura fatta bene è una piccola gioia||Arte pura|Scuola difensiva
M::Prima guardo, poi ricevo||Lezione gratis|Che visione
A::Rimasto in campo a calciare. Palo, traversa, gol||Il palo ringrazia|Lavoro
L::Partitella tra vecchi amici. I piedi ricordano tutto||Classe eterna|Mi mancano quelle domeniche 🥹`,
  nl: `Goede training vandaag. Door||Lekker bezig|Machine
Morgen wedstrijd. Vroeg naar bed||Ik ook, van de zenuwen|Succes!
Vrije dag. Dus voetbal kijken||Herkenbaar|Verslaafd
Twee keer door de benen in de rondo. Geen commentaar||Wij wel 😂|Wie was het?
Regen, lampen, nat gras. Mooier wordt het niet||Kippenvel|Met patat erbij wel
Dank voor de steun gisteren. Je hoort alles op het veld||Stem kwijt, geen spijt|Altijd
IJsbad. Drie minuten duren lang||Ik haal er drie seconden|Respect
V::Een goede sliding is ook kunst||Museum in|Verdedigers knikken
M::Kijken, draaien, passen. Tot het donker is||Simpel en toch zo moeilijk|Klasse
A::Nog even afwerken na de training. Paal, lat, goal||De paal vraagt vrij|Altijd blijven oefenen
L::Balletje getrapt met oude vrienden. Morgen spierpijn||Techniek roest niet|Legende`,
};
interface Entry { role: Role | ""; text: string; under: string[] }
const entries = Object.fromEntries(Object.entries(POSTS).map(([l, s]) => [l, s.split("\n").map((x): Entry => { const [a, b = ""] = x.split("||"), m = /^([TVMAL])::/.exec(a!); return { role: (m?.[1] ?? "") as Role | "", text: a!.replace(/^[TVMAL]::/, ""), under: b.split("|") }; })])) as Record<StarTongue, Entry[]>;
/** Legenden haben kein Training und keinen Spieltag mehr. */
const RETIRED_OK: Record<StarTongue, RegExp> = { de: /^(Regen,|Tag frei)/, en: /^(Rain,|Some days)/, es: /^(Lluvia|Día libre)/, fr: /^(Pluie|Des jours)/, pt: /^(Dia de folga|Chuva|Um dia)/, it: /^(Pioggia|Giorno libero)/, nl: /^(Regen,|Vrije dag)/ };
const pools = new Map<string, string[]>();
const poolOf = (l: StarTongue, r: Role) => { const k = l + r; if (!pools.has(k)) pools.set(k, entries[l].filter((e) => e.role === r || (!e.role && (r !== "L" || RETIRED_OK[l].test(e.text)))).map((e) => e.text)); return pools.get(k)!; };
export const plain = (n: string) => n.toLowerCase().replace(/ø/g, "o").replace(/ı/g, "i").replace(/ß/g, "ss").normalize("NFD").replace(/[^a-z0-9]+/g, "");
export const STARS: Star[] = PEOPLE.flatMap(([land, lang, names]) => names.split(",").map((x): Star => { const [n, r] = x.split(":") as [string, string], role = r[0] as Role; return { h: `${plain(n)}.cu`, n, what: `${land}, ${ROLE[role]}`, kind: "star", tag: "profi", reach: r.endsWith("*") ? 1_400_000 : 380_000, posts: poolOf(lang, role), lang }; }));
export const STAR_UNDER = new Map(Object.values(entries).flat().map((e) => [e.text, e.under]));

type Say = Record<StarTongue, string[]>;
const say = (o: Record<StarTongue, string>): Say => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split("|")])) as Say;
/** Kurze Kommentare der Stars, je nach Anlass. */
export const STAR_SAYS: Record<"match" | "photo" | "post" | "loss" | "friends" | "mate", Say> = {
  match: say({ de: "Stark, {last} 👏|Gutes Spiel, Junge|Respekt|Macht Spaß, dir zuzuschauen|Weiter so 💪", en: "Baller 🔥|Top performance 👏|What a player|Keep going brother|Levels", es: "Qué partido 👏|Crack|Enorme, {last}|Vamos!!|Jugadorazo", fr: "Quel match 👏|Très fort|Énorme, {last}|Continue comme ça|Costaud 🔥", pt: "Craque 👏|Jogou muito|Que jogo, {last}|Monstro 🔥|Pra cima", it: "Grande partita 👏|Fortissimo|Che giocatore|Avanti così|Bravo {last}", nl: "Klasse 👏|Sterk gespeeld|Lekker man|Topper|Zo door, {last}" }),
  photo: say({ de: "Starkes Bild|🔥🔥|Rahmen drum|Sauber", en: "Clean 🔥|Cold 🥶|Great shot|📸👏", es: "Fotón 🔥|Elegante|📸👏|Qué estilo", fr: "Belle photo 👌|Propre|🔥🔥|La classe", pt: "Que foto 🔥|Estilo puro|📸👏|Top", it: "Che foto 🔥|Elegante|📸👏|Stile", nl: "Mooie foto|🔥🔥|Strak|📸👏" }),
  post: say({ de: "So ist es 👊|Genau richtig|Weitermachen|💯", en: "Facts 💯|Say no more|👊|That’s it", es: "Así es 👊|Tal cual|💯|Vamos", fr: "Exactement 👊|C’est ça|💯|On lâche rien", pt: "É isso 👊|Falou tudo|💯|Vamos", it: "Esatto 👊|Proprio così|💯|Forza", nl: "Precies 👊|Zo is het|💯|Door" }),
  loss: say({ de: "Kopf hoch, weiter geht’s|Kenn ich. Nächstes Spiel 👊|Mund abputzen", en: "Head up brother|Next one 👊|Part of the game", es: "Cabeza arriba|A por el siguiente 👊|Ánimo", fr: "Tête haute|On se relève 👊|Prochain match", pt: "Cabeça erguida|Próximo jogo 👊|Força", it: "Testa alta|Alla prossima 👊|Forza", nl: "Kop op|Volgende wedstrijd 👊|Hoort erbij" }),
  friends: say({ de: "😂😂|Kenn ich|🔥|👏👏|Legende", en: "😂😂|Same here|🔥|👏👏|Legend", es: "😂😂|Igual que yo|🔥|👏👏|Grande", fr: "😂😂|Pareil|🔥|👏👏|Le meilleur", pt: "😂😂|Igual|🔥|👏👏|Lenda", it: "😂😂|Anch’io|🔥|👏👏|Numero uno", nl: "😂😂|Herkenbaar|🔥|👏👏|Topper" }),
  mate: say({ de: "Mein Mann 🤝|Bis morgen im Training 😄|Mit dir macht’s Spaß|Du zahlst das Essen|Stolz auf dich, Bruder", en: "My brother 🤝|See you at training 😄|Love playing with you|Dinner’s on you|Always together 💪", es: "Hermano 🤝|Mañana nos vemos en el entreno 😄|Qué gusto jugar contigo|Hoy pagas tú la cena|Siempre juntos 💪", fr: "Mon frère 🤝|À demain à l’entraînement 😄|Un plaisir de jouer avec toi|C’est toi qui paies le resto|Toujours ensemble 💪", pt: "Meu irmão 🤝|Até amanhã no treino 😄|É um prazer jogar contigo|Hoje pagas tu o jantar|Sempre juntos 💪", it: "Fratello 🤝|Ci vediamo all’allenamento 😄|Un piacere giocare con te|Oggi offri tu la cena|Sempre insieme 💪", nl: "Mijn maat 🤝|Tot morgen op training 😄|Lekker om met jou te spelen|Jij betaalt het eten|Altijd samen 💪" }),
};
/** Beiträge der Stars über deine Spiele. {n} Tore, {s} Ergebnis, {opp} Gegner, {r} Note. Nur Zahlen, die eingetragen sind. */
export const STAR_ABOUT: Record<"three" | "goal" | "good" | "win" | "coach", Say> = {
  three: say({ de: "{n} Tore, {last}. Respekt 👏|Den Ball nimmst du hoffentlich mit, {last}. {n} Stück!", en: "{n} goals. Take a bow, {last} 👏|{last} on a different level tonight. {n}!", es: "{n} goles. Qué noche, {last} 👏|Locura lo de {last}. {n}!", fr: "{n} buts. Chapeau, {last} 👏|Quelle soirée de {last}. {n} !", pt: "{n} golos. Que noite, {last} 👏|{last} está noutro nível. {n}!", it: "{n} gol. Complimenti, {last} 👏|Che serata per {last}. {n}!", nl: "{n} goals. Petje af, {last} 👏|{last} op een ander niveau. {n}!" }),
  goal: say({ de: "Schönes Tor, {last} 👌|{last} trifft gegen {opp}. Stark", en: "What a goal, {last} 👌|{last} scores against {opp}. Quality", es: "Golazo, {last} 👌|Gol de {last} contra {opp}. Calidad", fr: "Joli but, {last} 👌|{last} marque contre {opp}. Bien joué", pt: "Que golo, {last} 👌|{last} marca ao {opp}. Qualidade", it: "Bel gol, {last} 👌|{last} segna contro {opp}. Qualità", nl: "Mooie goal, {last} 👌|{last} scoort tegen {opp}. Klasse" }),
  good: say({ de: "Starkes Spiel von {last}. Note {r}, passt|{last} heute richtig gut", en: "Top game from {last}. {r}, deserved|{last} ran the show today", es: "Partidazo de {last}. {r}, merecido|Qué bien {last} hoy", fr: "Gros match de {last}. {r}, mérité|Très bon {last} aujourd’hui", pt: "Grande jogo do {last}. {r}, merecido|Muito bem {last} hoje", it: "Grande partita di {last}. {r}, meritato|Molto bene {last} oggi", nl: "Sterke wedstrijd van {last}. {r}, verdiend|{last} was goed vandaag" }),
  win: say({ de: "{s} für {club}. Glückwunsch, {last}|Gutes Ding, {last}. {s}", en: "{s} for {club}. Congrats, {last}|Good win, {last}. {s}", es: "{s} para {club}. Felicidades, {last}|Buena victoria, {last}. {s}", fr: "{s} pour {club}. Bravo, {last}|Belle victoire, {last}. {s}", pt: "{s} para {club}. Parabéns, {last}|Boa vitória, {last}. {s}", it: "{s} per {club}. Complimenti, {last}|Bella vittoria, {last}. {s}", nl: "{s} voor {club}. Gefeliciteerd, {last}|Mooie zege, {last}. {s}" }),
  coach: say({ de: "Gut gecoacht, {last}. {s}|{club} spielt richtig guten Fußball gerade", en: "Great coaching, {last}. {s}|{club} are fun to watch right now", es: "Gran trabajo, {last}. {s}|Da gusto ver a {club}", fr: "Beau travail, {last}. {s}|{club}, un plaisir à regarder", pt: "Grande trabalho, {last}. {s}|Dá gosto ver {club}", it: "Gran lavoro, {last}. {s}|{club} è bello da vedere", nl: "Knap werk, {last}. {s}|{club} is leuk om naar te kijken" }),
};
/** Wenn du einem Star schreibst. */
export const STAR_TO_YOU: Say = say({ de: "Danke dir 🙏|Haha, abgemacht 🤝|Dir auch viel Erfolg|Bis bald auf dem Platz|Ich nehm dich beim Wort 😄|Jederzeit|Stark, danke!|Wir sehen uns", en: "Thank you brother 🙏|Haha, deal 🤝|Good luck for the next one|See you on the pitch|I’ll hold you to that 😄|Anytime|Appreciate it!|Respect", es: "Gracias, hermano 🙏|Jaja, hecho 🤝|Mucha suerte|Nos vemos en el campo|Te tomo la palabra 😄|Cuando quieras|Un abrazo|Respeto", fr: "Merci frérot 🙏|Haha, ça marche 🤝|Bonne chance pour la suite|On se voit sur le terrain|Je te prends au mot 😄|Quand tu veux|Merci !|Respect", pt: "Obrigado, irmão 🙏|Haha, combinado 🤝|Boa sorte|Vemo-nos em campo|Vou cobrar 😄|Quando quiseres|Um abraço|Respeito", it: "Grazie, fratello 🙏|Haha, affare fatto 🤝|In bocca al lupo|Ci vediamo in campo|Ti prendo in parola 😄|Quando vuoi|Un abbraccio|Rispetto", nl: "Dank je, broer 🙏|Haha, deal 🤝|Succes met de volgende|Zie je op het veld|Ik hou je eraan 😄|Altijd|Waardeer ik!|Respect" });
