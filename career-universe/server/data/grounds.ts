/**
 * Wo gespielt wird, wenn es nicht das Stadion eines Vereins aus der Startwelt ist: Gegner aus anderen Ligen und Städte für
 * Testspiele, Supercups und Endspiele. Stadien und Koordinaten sind echt (auf ein paar hundert Meter genau).
 */
type Ground = [names: string, city: string, land: string, lat: number, lon: number, stadium: string];
const read = (t: string): Ground[] => t.trim().split("\n").map((l) => { const [n, c, d, a, o, s] = l.split("|"); return [n!, c!, d!, +a!, +o!, s ?? ""]; });

/** Name, weitere Namen nach „=“. */
export const FAR_CLUBS = read(`
ESTAC Troyes=ES Troyes=Troyes|Troyes|Frankreich|48.3075|4.0986|Stade de l’Aube
Le Mans FC=Le Mans|Le Mans|Frankreich|47.9586|0.2244|MMArena
FC Sochaux=FC Sochaux-Montbéliard=FCSM|Montbéliard|Frankreich|47.5122|6.8106|Stade Auguste-Bonal
AS Saint-Étienne=AS St. Étienne=Saint-Etienne|Saint-Étienne|Frankreich|45.4608|4.3903|Stade Geoffroy-Guichard
Stade Reims=Stade de Reims|Reims|Frankreich|49.2469|4.0250|Stade Auguste-Delaune
Montpellier HSC|Montpellier|Frankreich|43.6222|3.8119|Stade de la Mosson
Clermont Foot|Clermont-Ferrand|Frankreich|45.8158|3.1214|Stade Gabriel-Montpied
Dijon FCO|Dijon|Frankreich|47.3244|5.0683|Stade Gaston-Gérard
EA Guingamp|Guingamp|Frankreich|48.5661|-3.1644|Stade de Roudourou
SC Bastia|Bastia|Frankreich|42.6514|9.4425|Stade Armand-Cesari
AC Ajaccio|Ajaccio|Frankreich|41.9308|8.7767|Stade Michel-Moretti
SM Caen|Caen|Frankreich|49.1794|-0.3967|Stade Michel-d’Ornano
Girondins Bordeaux|Bordeaux|Frankreich|44.8975|-0.5614|Stade Atlantique
Red Star FC|Saint-Ouen|Frankreich|48.9060|2.3414|Stade Bauer
Grenoble Foot|Grenoble|Frankreich|45.1875|5.7403|Stade des Alpes
Amiens SC|Amiens|Frankreich|49.8942|2.2636|Stade de la Licorne
AS Nancy|Nancy|Frankreich|48.6953|6.2106|Stade Marcel-Picot
Rodez AF|Rodez|Frankreich|44.3514|2.5731|Stade Paul-Lignon
Stade Laval|Laval|Frankreich|48.0844|-0.7536|Stade Francis-Le Basser
FC Annecy|Annecy|Frankreich|45.9164|6.1181|Parc des Sports
USL Dunkerque|Dünkirchen|Frankreich|51.0361|2.3806|Stade Marcel-Tribut
Omonia Nikosia=Omonoia Nikosia|Nikosia|Zypern|35.1144|33.3631|GSP-Stadion
Pafos FC|Limassol|Zypern|34.6730|32.9330|Alphamega-Stadion
FK Bodø/Glimt=Bodö/Glimt=Bodo Glimt|Bodø|Norwegen|67.2766|14.3845|Aspmyra
Rosenborg BK|Trondheim|Norwegen|63.4125|10.4046|Lerkendal
Viking FK=Viking Stavanger|Stavanger|Norwegen|58.9143|5.7306|SR-Bank Arena
AC Sparta Prag=Sparta Prag=Sparta Praha|Prag|Tschechien|50.0998|14.4158|epet Arena
SK Slavia Prag=Slavia Prag=Slavia Praha|Prag|Tschechien|50.0675|14.4716|Fortuna Arena
Viktoria Pilsen|Pilsen|Tschechien|49.7500|13.3856|Doosan Arena
Celtic=Celtic Glasgow=Celtic FC|Glasgow|Schottland|55.8497|-4.2055|Celtic Park
Rangers FC=Glasgow Rangers|Glasgow|Schottland|55.8532|-4.3093|Ibrox
Heart of Midlothian=Hearts|Edinburgh|Schottland|55.9391|-3.2322|Tynecastle Park
Club Brügge=FC Brügge=Club Brugge|Brügge|Belgien|51.1933|3.1806|Jan-Breydel-Stadion
RSC Anderlecht|Brüssel|Belgien|50.8342|4.2983|Lotto Park
Union Saint-Gilloise=Royale Union SG|Brüssel|Belgien|50.8181|4.3297|Stade Joseph Marien
KRC Genk|Genk|Belgien|51.0050|5.5333|Cegeka Arena
KAA Gent|Gent|Belgien|51.0161|3.7342|Planet Group Arena
Royal Antwerpen=Royal Antwerp|Antwerpen|Belgien|51.2325|4.4731|Bosuilstadion
Olympiakos Piräus=Olympiacos|Piräus|Griechenland|37.9462|23.6645|Karaiskakis-Stadion
Panathinaikos Athen|Athen|Griechenland|37.9872|23.7539|Leoforos-Alexandras-Stadion
AEK Athen|Athen|Griechenland|38.0361|23.7424|Agia Sofia
PAOK Saloniki=PAOK Thessaloniki|Thessaloniki|Griechenland|40.6137|22.9724|Toumba-Stadion
Roter Stern Belgrad=Crvena Zvezda|Belgrad|Serbien|44.7832|20.4649|Stadion Rajko Mitić
Partizan Belgrad|Belgrad|Serbien|44.7887|20.4593|Partizan-Stadion
Dinamo Zagreb|Zagreb|Kroatien|45.8190|16.0183|Maksimir
Ferencváros Budapest|Budapest|Ungarn|47.4753|19.0956|Groupama Aréna
Slovan Bratislava|Bratislava|Slowakei|48.1640|17.1370|Tehelné pole
FC Kopenhagen=FC København|Kopenhagen|Dänemark|55.7026|12.5722|Parken
FC Midtjylland|Herning|Dänemark|56.1172|8.9522|MCH Arena
Brøndby IF|Brøndby|Dänemark|55.6489|12.4183|Brøndby-Stadion
Malmö FF|Malmö|Schweden|55.5836|12.9877|Eleda Stadion
Qarabağ FK=FK Qarabag|Baku|Aserbaidschan|40.3972|49.8525|Tofiq-Bəhramov-Stadion
Kairat Almaty|Almaty|Kasachstan|43.2381|76.9242|Zentralstadion
Legia Warschau|Warschau|Polen|52.2204|21.0407|Stadion Wojska Polskiego
Lech Posen|Posen|Polen|52.3975|16.8581|Enea Stadion
FCSB=Steaua Bukarest|Bukarest|Rumänien|44.4372|26.1525|Arena Națională
Ludogorez Rasgrad|Rasgrad|Bulgarien|43.5333|26.5278|Huvepharma Arena
Shamrock Rovers|Dublin|Irland|53.2836|-6.3737|Tallaght Stadium
CF Montréal|Montreal|Kanada|45.5631|-73.5525|Stade Saputo
Boca Juniors|Buenos Aires|Argentinien|-34.6356|-58.3648|La Bombonera
River Plate|Buenos Aires|Argentinien|-34.5453|-58.4498|Monumental
Flamengo|Rio de Janeiro|Brasilien|-22.9121|-43.2302|Maracanã
Palmeiras|São Paulo|Brasilien|-23.5275|-46.6783|Allianz Parque
`);

/** Städte, in denen auf neutralem Platz gespielt wird. Erster Name ist der, der angezeigt wird. */
export const HOSTS = read(`
Los Angeles|Los Angeles|USA|33.9535|-118.3392|SoFi Stadium
Chicago|Chicago|USA|41.8623|-87.6167|Soldier Field
New York=East Rutherford=New Jersey|New York|USA|40.8135|-74.0745|MetLife Stadium
Miami|Miami|USA|25.9580|-80.2389|Hard Rock Stadium
Houston|Houston|USA|29.6847|-95.4107|NRG Stadium
Atlanta|Atlanta|USA|33.7554|-84.4008|Mercedes-Benz Stadium
Dallas=Arlington|Dallas|USA|32.7473|-97.0945|AT&T Stadium
Orlando|Orlando|USA|28.5390|-81.4028|Camping World Stadium
Las Vegas|Las Vegas|USA|36.0909|-115.1833|Allegiant Stadium
San Francisco=Santa Clara|San Francisco|USA|37.4030|-121.9700|Levi’s Stadium
Philadelphia|Philadelphia|USA|39.9008|-75.1675|Lincoln Financial Field
Boston=Foxborough|Boston|USA|42.0909|-71.2643|Gillette Stadium
Charlotte|Charlotte|USA|35.2258|-80.8528|Bank of America Stadium
Seattle|Seattle|USA|47.5952|-122.3316|Lumen Field
Mexiko-Stadt|Mexiko-Stadt|Mexiko|19.3029|-99.1505|Aztekenstadion
Toronto|Toronto|Kanada|43.6332|-79.4186|BMO Field
Tokio|Tokio|Japan|35.6779|139.7145|Nationalstadion
Osaka|Osaka|Japan|34.8030|135.5383|Suita-Stadion
Seoul|Seoul|Südkorea|37.5683|126.8973|WM-Stadion
Singapur|Singapur|Singapur|1.3044|103.8743|National Stadium
Hongkong|Hongkong|China|22.3236|114.1987|Kai-Tak-Stadion
Shanghai|Shanghai|China|31.1833|121.4375|Shanghai Stadium
Peking|Peking|China|39.9296|116.4473|Arbeiterstadion
Bangkok|Bangkok|Thailand|13.7555|100.6222|Rajamangala-Stadion
Kuala Lumpur|Kuala Lumpur|Malaysia|3.0547|101.6911|Bukit Jalil
Jakarta|Jakarta|Indonesien|-6.2187|106.8025|Gelora Bung Karno
Sydney|Sydney|Australien|-33.8471|151.0634|Stadium Australia
Melbourne|Melbourne|Australien|-37.8200|144.9834|Melbourne Cricket Ground
Doha|Doha|Katar|25.2894|51.5664|Stadion 974
Riad|Riad|Saudi-Arabien|24.7888|46.8392|King-Fahd-Stadion
Dschidda|Dschidda|Saudi-Arabien|21.7628|39.1643|King Abdullah Sports City
Abu Dhabi|Abu Dhabi|Emirate|24.4157|54.4537|Zayed Sports City
Marrakesch|Marrakesch|Marokko|31.7065|-7.9806|Grand Stade
Astana|Astana|Kasachstan|51.1083|71.4026|Astana Arena
London=Wembley|London|England|51.5560|-0.2796|Wembley
Berlin|Berlin|Deutschland|52.5147|13.2395|Olympiastadion
München|München|Deutschland|48.2188|11.6247|Allianz Arena
Saint-Denis=Paris|Saint-Denis|Frankreich|48.9245|2.3601|Stade de France
Rom|Rom|Italien|41.9340|12.4547|Stadio Olimpico
Turin|Turin|Italien|45.1096|7.6413|Allianz Stadium
Sevilla|Sevilla|Spanien|37.4172|-6.0047|La Cartuja
Madrid|Madrid|Spanien|40.4362|-3.5995|Metropolitano
Barcelona|Barcelona|Spanien|41.3809|2.1228|Camp Nou
Lissabon|Lissabon|Portugal|38.7527|-9.1847|Estádio da Luz
Oeiras|Oeiras|Portugal|38.7093|-9.2606|Estádio Nacional
Rotterdam|Rotterdam|Niederlande|51.8939|4.5231|De Kuip
Amsterdam|Amsterdam|Niederlande|52.3143|4.9418|Johan-Cruijff-Arena
Klagenfurt|Klagenfurt|Österreich|46.6090|14.2780|Wörthersee-Stadion
Salzburg|Salzburg|Österreich|47.8164|12.9982|Red Bull Arena
Budapest|Budapest|Ungarn|47.5030|19.0980|Puskás Aréna
Warschau|Warschau|Polen|52.2395|21.0453|Nationalstadion
Athen|Athen|Griechenland|38.0361|23.7424|Agia Sofia
Istanbul|Istanbul|Türkei|41.0744|28.7656|Atatürk-Olympiastadion
Kopenhagen|Kopenhagen|Dänemark|55.7026|12.5722|Parken
Stockholm|Stockholm|Schweden|59.3725|18.0003|Strawberry Arena
Helsinki|Helsinki|Finnland|60.1870|24.9270|Olympiastadion
Tallinn|Tallinn|Estland|59.4213|24.7322|A. Le Coq Arena
`);

/** Endspiele mit festem oder schon vergebenem Ort. Die europäischen hat die UEFA so vergeben (Stand September 2026), je Endjahr der Saison. */
export const FINALS: [comp: RegExp, city: string, year?: number][] = [
  [/^dfb-pokal$/i, "Berlin"], [/^coupe de france$/i, "Saint-Denis"], [/^fa cup$|league cup|carabao/i, "London"], [/^copa del rey$/i, "Sevilla"], [/^coppa italia$/i, "Rom"], [/^knvb/i, "Rotterdam"], [/^taça de portugal$/i, "Oeiras"], [/^öfb-cup$/i, "Klagenfurt"],
  [/champions league/i, "Madrid", 2027], [/champions league/i, "München", 2028], [/champions league/i, "Barcelona", 2029],
  [/uefa supercup/i, "Salzburg", 2026], [/uefa supercup/i, "Amsterdam", 2027], [/uefa supercup/i, "Astana", 2028],
];
