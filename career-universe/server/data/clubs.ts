/**
 * Startwelt. Vereinsnamen und Farben sind Fakten, alle Zahlenwerte (Niveau, Prestige, Finanzkraft) sind Schätzwerte
 * von Career Universe – keine Daten aus EA FC. Ligazugehörigkeit: Stand Saison 2025/26, in der App je Verein änderbar.
 * Format: Name|Kürzel|Farbe1|Farbe2|Niveau|Prestige|Finanzkraft|Philosophie (B/G/U/T/F/D)
 */
export const LEAGUES: { name: string; country: string; tier: number; cup: string; clubs: string }[] = [
  { name: "Bundesliga", country: "Deutschland", tier: 1, cup: "DFB-Pokal", clubs: `FC Bayern München|FCB|#dc052d|#0066b2|86|95|94|B
Borussia Dortmund|BVB|#fde100|#111111|81|87|82|U
Bayer 04 Leverkusen|B04|#e32221|#111111|82|80|80|B
RB Leipzig|RBL|#dd0741|#001f47|80|76|84|G
Eintracht Frankfurt|SGE|#e1000f|#111111|79|76|68|U
VfB Stuttgart|VFB|#e32219|#ffffff|78|74|62|B
SC Freiburg|SCF|#d0021b|#111111|76|66|52|G
TSG Hoffenheim|TSG|#1961b5|#ffffff|76|62|64|G
VfL Wolfsburg|WOB|#65b32e|#ffffff|76|66|74|D
Borussia Mönchengladbach|BMG|#00a551|#111111|75|74|58|B
1. FSV Mainz 05|M05|#c3141e|#ffffff|76|62|48|G
FC Augsburg|FCA|#ba3733|#46714d|74|58|46|D
SV Werder Bremen|SVW|#1d9053|#ffffff|75|70|48|B
1. FC Union Berlin|FCU|#eb1923|#fde100|74|64|50|T
FC St. Pauli|STP|#6b4a33|#ffffff|72|62|36|T
1. FC Heidenheim|FCH|#e2001a|#003b79|71|50|32|D
1. FC Köln|KOE|#ed1c24|#ffffff|73|70|50|F
Hamburger SV|HSV|#0a3f86|#ffffff|73|74|50|B` },
  { name: "2. Bundesliga", country: "Deutschland", tier: 2, cup: "DFB-Pokal", clubs: `FC Schalke 04|S04|#004d9d|#ffffff|70|72|42|G
Hertha BSC|BSC|#005ca9|#ffffff|70|66|40|U
Hannover 96|H96|#009b48|#111111|70|60|38|B
1. FC Nürnberg|FCN|#aa1124|#ffffff|68|62|36|B
Fortuna Düsseldorf|F95|#da251d|#ffffff|69|60|36|F
1. FC Kaiserslautern|FCK|#c8102e|#ffffff|69|64|36|D
Karlsruher SC|KSC|#0061a8|#ffffff|68|54|30|U
SC Paderborn 07|SCP|#005ca9|#111111|69|48|26|B
SV Elversberg|ELV|#1b1b1b|#ffffff|69|40|24|U
1. FC Magdeburg|FCM|#0051a0|#ffffff|68|50|26|B
VfL Bochum|BOC|#005ca9|#ffffff|69|58|36|D
Holstein Kiel|KSV|#0055a5|#e2001a|68|50|32|B
SV Darmstadt 98|D98|#004c99|#ffffff|68|52|32|D
SpVgg Greuther Fürth|SGF|#009a3e|#ffffff|66|48|26|B
Eintracht Braunschweig|EBS|#fdd600|#004b8d|65|54|26|T
Preußen Münster|PRM|#006a44|#111111|65|44|20|D
Arminia Bielefeld|DSC|#004e9e|#ffffff|67|54|26|G
Dynamo Dresden|SGD|#fdd000|#111111|67|58|28|G` },
  { name: "3. Liga", country: "Deutschland", tier: 3, cup: "DFB-Pokal", clubs: `FC Hansa Rostock|FCH|#0068b1|#ffffff|64|54|22|G
TSV 1860 München|M60|#6cb4e4|#ffffff|63|56|22|D
MSV Duisburg|MSV|#0066b2|#ffffff|62|52|20|F
Rot-Weiss Essen|RWE|#d2001e|#ffffff|64|50|20|D
SV Waldhof Mannheim|SVW|#0c4da2|#111111|62|44|18|U
1. FC Saarbrücken|FCS|#004b93|#111111|64|44|18|B
FC Energie Cottbus|FCE|#d2001e|#ffffff|64|44|16|U
Alemannia Aachen|AAC|#fdd600|#111111|62|50|18|D
SSV Jahn Regensburg|SSV|#c8102e|#ffffff|62|40|16|T
SSV Ulm 1846|ULM|#1b1b1b|#ffffff|62|42|16|G
FC Ingolstadt 04|FCI|#c8102e|#111111|62|40|20|G
SC Verl|SCV|#111111|#ffffff|62|30|12|B
VfL Osnabrück|OSN|#5b2d82|#ffffff|63|46|18|D
SV Wehen Wiesbaden|WIE|#c8102e|#111111|61|36|16|T
FC Erzgebirge Aue|AUE|#5b2d82|#ffffff|61|44|16|D
FC Viktoria Köln|VIK|#c8102e|#111111|60|32|14|B
TSV Havelse|HAV|#c8102e|#ffffff|56|22|8|T
1. FC Schweinfurt 05|SFU|#0b8f43|#ffffff|56|28|8|D` },
  { name: "Premier League", country: "England", tier: 1, cup: "FA Cup", clubs: `Manchester City|MCI|#6cabdd|#1c2c5b|86|92|98|B
Arsenal FC|ARS|#ef0107|#ffffff|86|91|94|B
Liverpool FC|LIV|#c8102e|#00b2a9|86|94|94|G
Chelsea FC|CHE|#034694|#ffffff|83|88|94|B
Manchester United|MUN|#da291c|#fbe122|81|92|94|U
Tottenham Hotspur|TOT|#132257|#ffffff|81|84|90|G
Newcastle United|NEW|#241f20|#ffffff|82|79|90|G
Aston Villa|AVL|#670e36|#95bfe5|81|78|80|B
Brighton & Hove Albion|BHA|#0057b8|#ffffff|79|68|76|B
Nottingham Forest|NFO|#dd0000|#ffffff|79|70|74|U
AFC Bournemouth|BOU|#da291c|#111111|78|60|72|G
Crystal Palace|CRY|#1b458f|#c4122e|79|66|72|U
Brentford FC|BRE|#e30613|#ffffff|77|60|70|D
Fulham FC|FUL|#111111|#ffffff|77|64|70|B
Everton FC|EVE|#003399|#ffffff|77|72|72|D
West Ham United|WHU|#7a263a|#1bb1e7|77|70|74|U
Wolverhampton Wanderers|WOL|#fdb913|#231f20|76|64|68|U
Leeds United|LEE|#ffcd00|#1d428a|75|70|68|G
Burnley FC|BUR|#6c1d45|#99d6ea|74|56|62|T
Sunderland AFC|SUN|#eb172b|#ffffff|75|62|64|D` },
  { name: "EFL Championship", country: "England", tier: 2, cup: "FA Cup", clubs: `Leicester City|LEI|#003090|#fdbe11|74|66|58|B
Ipswich Town|IPS|#0044a9|#ffffff|73|56|54|B
Southampton FC|SOU|#d71920|#ffffff|74|64|56|B
West Bromwich Albion|WBA|#122f67|#ffffff|71|58|44|D
Coventry City|COV|#59b9e8|#ffffff|71|52|42|U
Middlesbrough FC|MID|#e21a22|#ffffff|71|56|44|B
Sheffield United|SHU|#ee2737|#ffffff|72|58|50|D
Norwich City|NOR|#fff200|#00a650|71|56|46|B
Birmingham City|BIR|#0000ff|#ffffff|71|56|52|B
Watford FC|WAT|#fbee23|#ed2127|69|54|44|U
Stoke City|STK|#e03a3e|#ffffff|69|54|44|D
Swansea City|SWA|#121212|#ffffff|69|52|40|B
Hull City|HUL|#f18a01|#111111|69|48|38|U
Bristol City|BRC|#e21c38|#ffffff|69|46|40|G
Queens Park Rangers|QPR|#1d5ba4|#ffffff|68|52|40|F
Millwall FC|MIL|#001d5e|#ffffff|69|46|36|T
Preston North End|PNE|#1c2b5a|#ffffff|68|46|32|D
Derby County|DER|#111111|#ffffff|68|54|36|T
Blackburn Rovers|BLB|#009ee0|#ffffff|68|54|36|G
Wrexham AFC|WRE|#d50032|#ffffff|69|56|52|D
Portsmouth FC|POR|#001489|#ffffff|67|52|34|U
Oxford United|OXU|#fff200|#001489|66|40|30|T
Charlton Athletic|CHA|#d4021d|#ffffff|66|46|30|T
Sheffield Wednesday|SHW|#0066b2|#ffffff|65|56|24|D` },
  { name: "LaLiga", country: "Spanien", tier: 1, cup: "Copa del Rey", clubs: `Real Madrid|RMA|#febe10|#00529f|87|98|97|U
FC Barcelona|BAR|#a50044|#004d98|87|97|86|B
Atlético Madrid|ATM|#cb3524|#272e61|83|87|82|T
Athletic Club|ATH|#ee2523|#ffffff|81|77|66|G
Villarreal CF|VIL|#ffe667|#005187|80|74|64|U
Real Betis|BET|#0bb363|#ffffff|79|74|58|B
Real Sociedad|RSO|#0067b1|#ffffff|79|74|62|B
Valencia CF|VAL|#ee3524|#111111|76|76|50|U
Sevilla FC|SEV|#d81920|#ffffff|76|77|50|G
RC Celta|CEL|#8ac3ee|#e5254e|77|64|48|B
CA Osasuna|OSA|#d91a21|#0a346f|76|60|44|D
Rayo Vallecano|RAY|#e53027|#ffffff|77|56|40|G
RCD Mallorca|MLL|#e20613|#111111|76|56|42|T
Getafe CF|GET|#005999|#ffffff|75|54|38|T
Girona FC|GIR|#cd2534|#ffffff|76|60|46|B
RCD Espanyol|ESP|#007fc8|#ffffff|75|62|42|D
Deportivo Alavés|ALA|#0761af|#ffffff|74|50|36|T
Elche CF|ELC|#05642c|#ffffff|73|46|32|B
Levante UD|LEV|#005cab|#b1184a|73|48|32|U
Real Oviedo|OVI|#0b4ea2|#ffffff|72|50|32|D` },
  { name: "Serie A", country: "Italien", tier: 1, cup: "Coppa Italia", clubs: `Inter Mailand|INT|#010e80|#111111|85|90|82|U
SSC Neapel|NAP|#12a0d7|#ffffff|83|84|76|U
Juventus Turin|JUV|#111111|#ffffff|82|91|82|D
AC Mailand|ACM|#fb090b|#111111|82|90|78|U
Atalanta Bergamo|ATA|#1e71b8|#111111|81|77|68|G
AS Rom|ROM|#8e1f2f|#f0bc42|81|82|72|D
Lazio Rom|LAZ|#87d8f7|#ffffff|79|76|58|U
AC Florenz|FIO|#482e92|#ffffff|78|73|60|B
Bologna FC|BOL|#1a2f48|#a21c26|79|68|56|B
Como 1907|COM|#1c4a97|#ffffff|78|60|78|B
FC Turin|TOR|#8a1e03|#ffffff|76|66|50|D
Udinese Calcio|UDI|#111111|#ffffff|75|58|44|D
Genoa CFC|GEN|#a21c26|#002039|75|62|44|T
Sassuolo Calcio|SAS|#00a752|#111111|75|54|44|B
Cagliari Calcio|CAG|#a11a2d|#002350|74|56|38|T
Parma Calcio|PAR|#fdd116|#1b4094|75|60|44|U
Hellas Verona|VER|#ffe74a|#003399|73|56|34|D
US Lecce|LEC|#ffed00|#db2b2b|73|48|32|G
US Cremonese|CRE|#e30613|#a7a8aa|73|42|32|T
Pisa SC|PIS|#0c2340|#111111|72|44|32|D` },
  { name: "Ligue 1", country: "Frankreich", tier: 1, cup: "Coupe de France", clubs: `Paris Saint-Germain|PSG|#004170|#da291c|88|93|99|B
Olympique Marseille|OM|#2faee0|#ffffff|80|82|68|G
AS Monaco|ASM|#e7192f|#ffffff|79|77|68|G
Olympique Lyon|OL|#14387f|#da291c|78|78|54|B
OGC Nizza|NIC|#e30613|#111111|77|68|58|U
LOSC Lille|LIL|#e01e13|#20325f|78|72|56|U
RC Lens|RCL|#ffe500|#ed1c24|77|66|50|G
RC Straßburg|STR|#009fe3|#ffffff|77|62|62|B
Stade Rennes|REN|#e23312|#111111|77|66|60|B
Stade Brest|BRT|#e2001a|#ffffff|75|50|38|G
FC Toulouse|TOU|#5b2b82|#ffffff|75|54|42|G
FC Nantes|NAN|#fcd405|#00843d|73|62|40|T
AJ Auxerre|AUX|#0b5ba1|#ffffff|73|54|34|U
SCO Angers|ANG|#111111|#ffffff|71|46|30|T
Le Havre AC|HAC|#6db7e5|#0a2240|72|44|30|T
FC Lorient|LOR|#f58113|#111111|73|48|38|B
FC Metz|MET|#6e0f12|#ffffff|71|50|32|D
Paris FC|PFC|#1b2a49|#7fb2e5|74|48|68|B` },
  { name: "Eredivisie", country: "Niederlande", tier: 1, cup: "KNVB-Pokal", clubs: `PSV Eindhoven|PSV|#ed1c24|#ffffff|79|76|56|G
Ajax Amsterdam|AJA|#d2122e|#ffffff|77|83|56|B
Feyenoord Rotterdam|FEY|#d6001c|#111111|77|76|52|G
AZ Alkmaar|AZ|#cc0001|#ffffff|75|62|40|B
FC Twente|TWE|#e4032e|#ffffff|74|60|38|F
FC Utrecht|UTR|#e31e24|#ffffff|73|56|34|D
NEC Nijmegen|NEC|#d40028|#006a4e|71|42|24|B
Go Ahead Eagles|GAE|#e30613|#fff200|71|38|20|F
SC Heerenveen|HEE|#005ca9|#ffffff|70|50|24|F
FC Groningen|GRO|#009b48|#ffffff|70|50|24|D
Sparta Rotterdam|SPA|#e30613|#ffffff|69|42|20|T
Fortuna Sittard|FOR|#ffed00|#009640|69|34|20|U
Heracles Almelo|HER|#111111|#ffffff|67|34|16|B
PEC Zwolle|PEC|#0061a8|#ffffff|67|36|16|T
NAC Breda|NAC|#fff200|#111111|68|42|18|G
FC Volendam|VOL|#f58220|#111111|66|32|12|B
SBV Excelsior|EXC|#e30613|#111111|66|30|12|U
Telstar|TEL|#ffffff|#d9222a|64|24|8|D` },
  { name: "Liga Portugal", country: "Portugal", tier: 1, cup: "Taça de Portugal", clubs: `Sporting CP|SCP|#008057|#ffffff|81|80|60|B
SL Benfica|SLB|#e83030|#ffffff|81|84|64|G
FC Porto|FCP|#00428c|#ffffff|80|83|56|G
SC Braga|BRA|#dc1f26|#ffffff|76|66|42|B
Vitória Guimarães|VSC|#111111|#ffffff|73|56|28|U
FC Famalicão|FAM|#0b4ea2|#ffffff|71|40|24|U
Gil Vicente FC|GIL|#e30613|#003b79|70|34|16|B
Moreirense FC|MOR|#006a44|#ffffff|69|30|14|T
Rio Ave FC|RIO|#00853f|#ffffff|69|38|20|G
Casa Pia AC|CAS|#111111|#ffffff|68|28|12|T
Estoril Praia|EST|#fff200|#005ca9|68|34|14|B
Santa Clara|STC|#c8102e|#ffffff|69|30|14|D` },
  { name: "Süper Lig", country: "Türkei", tier: 1, cup: "Türkischer Pokal", clubs: `Galatasaray|GAL|#a90432|#fdb912|80|81|70|G
Fenerbahçe|FEN|#163962|#ffed00|79|79|68|B
Beşiktaş|BJK|#111111|#ffffff|76|76|54|U
Trabzonspor|TRA|#8b1d41|#60b2e2|75|66|42|D
Başakşehir|BAS|#f36f21|#1b3a68|73|54|36|B
Samsunspor|SAM|#e30613|#ffffff|72|48|28|U
Göztepe|GOZ|#e30613|#fdd116|71|48|26|G
Konyaspor|KON|#009640|#ffffff|70|44|22|T
Kasımpaşa|KAS|#0b3a82|#ffffff|69|38|18|B
Antalyaspor|ANT|#e30613|#ffffff|69|42|20|D` },
  { name: "Österreichische Bundesliga", country: "Österreich", tier: 1, cup: "ÖFB-Cup", clubs: `FC Red Bull Salzburg|RBS|#ed1c24|#ffffff|74|68|50|G
SK Sturm Graz|STU|#111111|#ffffff|73|60|28|G
SK Rapid Wien|RAP|#009640|#ffffff|71|62|28|U
FK Austria Wien|FAK|#4b2582|#ffffff|70|58|22|D
LASK|LAS|#111111|#ffffff|70|50|24|G
Wolfsberger AC|WAC|#111111|#ffffff|69|44|16|D
TSV Hartberg|HAR|#0061a8|#ffffff|67|30|10|B
SCR Altach|ALT|#111111|#fdd116|65|28|10|T` },
  { name: "Super League (Schweiz)", country: "Schweiz", tier: 1, cup: "Schweizer Cup", clubs: `FC Basel|BAS|#e30613|#00428c|73|66|32|U
BSC Young Boys|YB|#fdd116|#111111|73|62|32|G
FC Lugano|LUG|#111111|#ffffff|71|44|24|B
Servette FC|SER|#8b1d41|#ffffff|70|50|22|B
FC Zürich|FCZ|#0066b2|#ffffff|70|54|22|D
FC Luzern|FCL|#0055a5|#ffffff|69|46|18|G
FC St. Gallen|FSG|#009640|#ffffff|70|48|18|G
Grasshopper Club Zürich|GCZ|#0a4da2|#ffffff|67|52|18|T` },
  { name: "Saudi Pro League", country: "Saudi-Arabien", tier: 1, cup: "King's Cup", clubs: `Al-Hilal|HIL|#0b4ea2|#ffffff|80|70|98|B
Al-Nassr|NAS|#fdd116|#0b4ea2|79|70|97|U
Al-Ittihad|ITT|#fdd116|#111111|78|67|96|U
Al-Ahli|AHL|#009640|#ffffff|78|64|95|G
Al-Qadsiah|QAD|#c8102e|#fdd116|76|50|86|B
Al-Ettifaq|ETT|#009640|#e30613|72|42|68|D` },
  { name: "Major League Soccer", country: "USA", tier: 1, cup: "U.S. Open Cup", clubs: `Inter Miami CF|MIA|#f7b5cd|#231f20|75|66|74|B
Los Angeles FC|LAF|#c39e6d|#111111|75|58|68|U
LA Galaxy|LAG|#00245d|#ffd200|72|60|62|B
Seattle Sounders|SEA|#5d9741|#005595|73|54|54|B
Columbus Crew|CLB|#fef200|#111111|73|48|48|B
New York City FC|NYC|#6cace4|#041e42|72|52|62|B
Atlanta United|ATL|#80000a|#a19060|72|54|60|G
FC Cincinnati|CIN|#f05323|#263b80|73|46|54|D` },
];
export const PHILO: Record<string, string> = { B: "Ballbesitz", G: "Gegenpressing", U: "Umschaltspiel", T: "Tiefer Block", F: "Flügelspiel", D: "Direktes Spiel" };
export const EXTRA_COMPETITIONS: [string, string, string | null][] = [
  ["UEFA Champions League", "continental", null], ["UEFA Europa League", "continental", null], ["UEFA Conference League", "continental", null],
  ["Freundschaftsspiel", "friendly", null], ["Länderspiel (Freundschaft)", "international", null], ["Nations League", "international", null],
  ["EM-Qualifikation", "international", null], ["WM-Qualifikation", "international", null], ["Europameisterschaft", "international", null], ["Weltmeisterschaft", "international", null],
  ["DFL-Supercup", "cup", "Deutschland"], ["Relegation", "league", null],
];
