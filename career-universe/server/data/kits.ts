/**
 * Heim- und Auswärtstrikots für die gezeichneten Trikots. Grundfarben: Saison 2026/27, soweit öffentlich bekannt, sonst Vereinsfarben.
 * Muster sind eigene, vereinfachte Zeichnungen. Bundesligisten sind an den Trikots 2026/27 orientiert, andere am üblichen Vereinsmuster.
 * Keine Wappen, Sponsoren oder Herstellerzeichen. Format: Name|Heim|Auswärts, je Trikot „Muster Grund Zweitfarbe Ärmel Kragen“ (. = wie Grund). # = Nationalmannschaft.
 */
export type Kit = { pattern: string; color1: string; color2: string; sleeve: string; trim: string };
const RAW = `FC Bayern München|pin dc052d b80424 . ffffff|plain f7f7f5 1b2a6b . c8102e
Borussia Dortmund|plain fde100 111111 . 111111|brush 17181a 3a3b3e . fde100
Bayer 04 Leverkusen|rays 121315 d5121c . d5121c|plain d8e6e5 49657f 5f7f9a 49657f
RB Leipzig|pin f7f7f5 e58a96 . d8143a|plain d8143a 0f1f4d . f4c21c
Eintracht Frankfurt|stripes 15161a b31722 . f4f4f4|plain f7f7f5 15161a . 15161a
VfB Stuttgart|band f7f7f5 d8141f d8141f d8141f|band d8141f f7f7f5 . f7f7f5
SC Freiburg|pin d8141f f4f4f4 . 111111|wide f7f7f5 d8141f . d8141f
TSG Hoffenheim|tone 1a45c4 1739a4 f7f7f5 12256b|marble e0d9cc cfc5b4 . 2c3350
VfL Wolfsburg|bolt 1a3a2f 57d32a . 57d32a|plain c6d1ce 2b4a40 . 2b4a40
Borussia Mönchengladbach|marble f7f7f5 bcdcc4 . 0f9a58|plain 14161a 2a2c30 . 0f9a58
1. FSV Mainz 05|diamond d8141f e0444c . f4f4f4|plain f7f7f5 e4e4e4 . d8141f
FC Augsburg|marble ede6dc dcd2c2 . 7a2a20|marble 016c76 0b5b64 . e8d9a8
SV Werder Bremen|stripes 0f9a59 f7f7f5 . f7f7f5|plain 0a4432 0d5540 . f08a24
1. FC Union Berlin|tone e0131d c60f18 . f4f4f4|pin 3f4043 34353a . d8141f
FC St. Pauli|tone 3d2e27 33261f . f4f4f4|brush f4f3f0 4b3a31 . 4b3a31
1. FC Heidenheim|stripes d8141f b81019 . 14161a|stripes 1a45c4 1537a0 . f4f4f4
1. FC Köln|plain f7f7f5 d8141f . d8141f|pin d8141f f0a0a4 . f4f4f4
Hamburger SV|plain f7f7f5 1f4a9c . 1a45c4|plain 1f4a96 14161a 14161a f4f4f4
FC Schalke 04|check 1239b8 1b52d6 . 4aa3ff|plain f7f7f5 1b2350 . 1b2350
Hertha BSC|stripes 1a45c4 f7f7f5 14161a f4f4f4|swirl 0c0f55 2f7fe0 . f4f4f4
Hannover 96|tone d8141f c41019 . 0f7a48|centre 14161a 1f6b41 . f4f4f4
1. FC Nürnberg|plain 8f0f1c 14161a 14161a f4f4f4|line f7f7f5 d8141f d5d4da 14161a
Fortuna Düsseldorf|hoops f4f0ee c41622 b0101a f4f4f4|plain f7f7f5 d8141f . d8141f
1. FC Kaiserslautern|plain d8141f f4f4f4 . f4f4f4|plain 003981 c86a7c . e8a49a
Karlsruher SC|tone 1a45c4 1739a4 . f4f4f4|plain edece7 1a45c4 . 1a45c4
SC Paderborn 07|stripes 005ca9 14161a . f4f4f4|plain d8141f 005ca9 . 005ca9
SV Elversberg|quarters f7f7f5 14161a . b99653|plain 14161a b99653 . b99653
1. FC Magdeburg|plain 0b57b0 f4f4f4 . f4f4f4|plain b04c35 ffffff . ffffff
VfL Bochum|plain 313055 ffffff . ffffff|plain f7f7f5 005ca9 . 005ca9
Holstein Kiel|plain 1b4fd0 e2001a . e2001a|plain f7f7f5 0055a5 . 0055a5
SV Darmstadt 98|plain 1a45c4 ffffff . ffffff|plain f7f7f5 004c99 . 004c99
SpVgg Greuther Fürth|plain ffefdd 009a3e . 009a3e|plain 01744d ffffff . ffffff
Eintracht Braunschweig|plain ffdd00 004b8d . 004b8d|plain 1b4fd0 fdd600 . fdd600
Preußen Münster|plain f7f7f5 006a44 14161a 006a44|plain 14161a 006a44 . 006a44
Arminia Bielefeld|plain 1a45c4 ffffff . ffffff|plain f7f7f5 004e9e . 004e9e
Dynamo Dresden|plain ffcc00 111111 . 111111|plain 14161a fdd000 . fdd000
FC Hansa Rostock|plain 006eb9 ffffff . ffffff|plain f7f7f5 0068b1 . 0068b1
TSV 1860 München|plain a0c7e5 14161a . 14161a|plain 1b2c47 ffffff . ffffff
MSV Duisburg|hoops f7f7f5 0066b2 . 0066b2|plain 14161a ffffff . ffffff
Rot-Weiss Essen|plain f1ebdb d2001e . d2001e|plain d8141f ffffff . ffffff
SV Waldhof Mannheim|stripes 0c4da2 14161a . f4f4f4|plain f7f7f5 111111 . 111111
1. FC Saarbrücken|stripes 004b93 14161a . f4f4f4|plain f7f7f5 111111 . 111111
FC Energie Cottbus|plain cf1420 ffffff . ffffff|plain 14161a ffffff . ffffff
Alemannia Aachen|plain ffde00 111111 . 111111|plain 14161a fdd600 . fdd600
SSV Jahn Regensburg|plain f7f7f5 c8102e . c8102e|plain cf1420 ffffff . ffffff
SSV Ulm 1846|plain f7f7f5 1b1b1b . 1b1b1b|plain 585858 ffffff . ffffff
FC Ingolstadt 04|plain dc0000 111111 . 111111|plain f7f7f5 111111 . 111111
SC Verl|plain f7f7f5 111111 . 111111|plain 14161a ffffff . ffffff
VfL Osnabrück|plain 493aa6 ffffff . ffffff|plain 4d4d4d ffffff . ffffff
SV Wehen Wiesbaden|plain d8141f 111111 . 111111|plain f7f7f5 111111 . 111111
FC Erzgebirge Aue|plain 5b2d9c ffffff . ffffff|plain f7f7f5 5b2d82 . 5b2d82
FC Viktoria Köln|plain 14161a c8102e . c8102e|plain d8141f 111111 . 111111
TSV Havelse|plain d8141f ffffff . ffffff|plain 14161a ffffff . ffffff
1. FC Schweinfurt 05|plain 228b22 ffffff . ffffff|plain 14161a ffffff . ffffff
Manchester City|plain 98c6eb f4f4f4 . f4f4f4|plain 14161a 6cabdd . 6cabdd
Arsenal FC|plain d8141f f4f4f4 f4f4f4 f4f4f4|plain 0d1b5c c9a227 . c9a227
Liverpool FC|plain 8f1e32 00b2a9 . 00b2a9|plain f7f7f5 c8102e . c8102e
Chelsea FC|plain 14349b ffffff . ffffff|plain 14161a ffffff . ffffff
Manchester United|plain d8141f fbe122 . fbe122|plain 1a45c4 fbe122 . fbe122
Tottenham Hotspur|plain f7f7f5 132257 . 132257|plain 14161a 2a2c30 . f4f4f4
Newcastle United|stripes 17181b f7f7f5 . f7f7f5|plain 152640 ffffff . ffffff
Aston Villa|plain 69091c 95bfe5 95bfe5 95bfe5|plain 14161a 95bfe5 . 95bfe5
Brighton & Hove Albion|stripes 1a4fc8 f7f7f5 1a4fc8 f7f7f5|plain f7f7f5 0057b8 . 0057b8
Nottingham Forest|plain d70926 ffffff . ffffff|plain 0a3023 ffffff . ffffff
AFC Bournemouth|stripes c8141f 14161a . f4f4f4|plain 7a1f86 111111 . 111111
Crystal Palace|stripes c4122e 1b458f . f4f4f4|plain 14161a c4122e . c4122e
Brentford FC|stripes d8141f f7f7f5 d8141f 14161a|plain 000080 ffffff . ffffff
Fulham FC|plain f7f7f5 14161a . 14161a|plain c8141f 14161a . 14161a
Everton FC|plain 1a45c4 ffffff . ffffff|plain f7f7f5 003399 . 003399
West Ham United|plain 7e1823 87c8e6 87c8e6 87c8e6|plain efe5dc 7a263a . 7a263a
Wolverhampton Wanderers|plain f4b125 14161a . 14161a|plain 14161a f4b125 . f4b125
Leeds United|plain f7f7f5 1d428a . ffcd00|plain ffcd00 1d428a . 1d428a
Burnley FC|plain 6c1d45 99d6ea 99d6ea 99d6ea|plain f7f7f5 6c1d45 . 6c1d45
Sunderland AFC|stripes d8141f f7f7f5 . 14161a|plain ff9fbf eb172b . eb172b
Leicester City|plain 1a45c4 fdbe11 . fdbe11|plain 800000 fdbe11 . fdbe11
Ipswich Town|plain 0333a0 ffffff . ffffff|plain f7ebc8 0044a9 . 0044a9
Southampton FC|stripes d8141f f7f7f5 . 14161a|plain fbe122 ffffff . ffffff
West Bromwich Albion|stripes 122f67 f7f7f5 . 122f67|plain fdef00 122f67 . 122f67
Coventry City|plain 62b5e5 ffffff . ffffff|plain f5f3f1 59b9e8 . 59b9e8
Middlesbrough FC|plain d8141f ffffff . ffffff|plain f7f7f5 e21a22 . e21a22
Sheffield United|stripes d8141f f7f7f5 . 14161a|plain f7f7f5 ee2737 . ee2737
Norwich City|plain fbe122 00a650 . 00a650|plain 14161a fff200 . fff200
Birmingham City|plain 1a45c4 ffffff . ffffff|plain fbe122 0000ff . 0000ff
Watford FC|plain fdf200 ed2127 . ed2127|plain 111111 fbee23 . fbee23
Stoke City|stripes d8303a f7f7f5 . f4f4f4|plain 628267 ffffff . ffffff
Swansea City|plain f7f7f5 14161a . 14161a|plain 14161a f4f4f4 . f4f4f4
Hull City|stripes 14161a f18a01 . f18a01|plain f7f7f5 111111 . 111111
Bristol City|plain d8202f f4f4f4 . f4f4f4|plain f7f7f5 d8202f . 14161a
Queens Park Rangers|hoops f7f7f5 1d5ba4 . 1d5ba4|plain e7ddf7 1d5ba4 . 1d5ba4
Millwall FC|plain 000f36 ffffff . ffffff|plain f7f7f5 001d5e . 001d5e
Preston North End|plain f7f7f5 1c2b5a . 1c2b5a|plain 1b4fd0 ffffff . ffffff
Derby County|plain f7f7f5 14161a . 14161a|plain 14161a f4f4f4 . f4f4f4
Blackburn Rovers|halves f7f7f5 1f7fd0 . d8141f|plain c8202a 14161a . 14161a
Wrexham AFC|plain d8141f ffffff . ffffff|plain 87cefa d50032 . d50032
Portsmouth FC|plain 1a45c4 f4f4f4 . d8141f|plain fbe122 1a45c4 . 1a45c4
Oxford United|plain f9e758 001489 000040 001489|plain 222222 fff200 . fff200
Charlton Athletic|plain d8141f f4f4f4 . f4f4f4|plain f7f7f5 d8141f . 14161a
Sheffield Wednesday|stripes 0f57b4 f7f7f5 . f4f4f4|plain f0d715 0066b2 . 0066b2
Real Madrid|plain f7f7f5 1b2a6b . febe10|plain 162e32 febe10 . febe10
FC Barcelona|stripes 0a2a6e a50044 . febe10|plain 14161a 7f20e0 . 7f20e0
Atlético Madrid|stripes cb1f2c f7f7f5 . 272e61|plain 14161a cb3524 . cb3524
Athletic Club|stripes d8202a f7f7f5 . 14161a|plain 14161a ffffff . ffffff
Villarreal CF|plain fbe122 005187 . 005187|plain cbcbcb 005187 1880ff 005187
Real Betis|stripes 1f9a55 f7f7f5 . f4f4f4|plain 005c29 ffffff . ffffff
Real Sociedad|stripes 1b52c8 f7f7f5 . f4f4f4|plain 14161a ffffff . ffffff
Valencia CF|plain f7f7f5 111111 . 111111|plain 024560 ee3524 . ee3524
Sevilla FC|plain f7f7f5 d8202a . d8202a|plain e20001 ffffff . ffffff
RC Celta|plain 8ac3ee f4f4f4 . e5254e|plain 14161a 8ac3ee . 8ac3ee
CA Osasuna|plain c81a24 0a346f 0a346f f4f4f4|plain f7f7f5 0a346f . c81a24
Rayo Vallecano|sash f7f7f5 e02a24 . e02a24|sash d8202a f7f7f5 . f7f7f5
RCD Mallorca|plain d8141f 111111 . 111111|plain 14161a e20613 . e20613
Getafe CF|plain 1a45c4 ffffff . ffffff|plain 7b0018 ffffff . ffffff
Girona FC|stripes d8202f f7f7f5 . f4f4f4|plain 14161a ffffff . ffffff
RCD Espanyol|stripes 1479c4 f7f7f5 . f4f4f4|plain f3c21b 1479c4 . 1479c4
Deportivo Alavés|stripes 0f5fb4 f7f7f5 . f4f4f4|plain f7f7f5 0f5fb4 . 0f5fb4
Elche CF|band f7f7f5 05642c . 05642c|plain 5b2d9c ffffff . ffffff
Levante UD|stripes 1b3f8c a51c43 . f3c21b|plain f7f7f5 a51c43 . 1b3f8c
Real Oviedo|plain 173fb5 ffffff . ffffff|plain d0d0d0 0b4ea2 . 0b4ea2
Inter Mailand|stripes 12319c 14161a . f4f4f4|plain f7f7f5 111111 . 111111
SSC Neapel|plain 2f9ed8 f4f4f4 . f4f4f4|plain f7f7f5 2f9ed8 . 2f9ed8
Juventus Turin|stripes 17181b f7f7f5 . f7f7f5|plain ffa8c6 14161a . 14161a
AC Mailand|stripes d0141e 14161a . f4f4f4|plain f7f7f5 d0141e . 14161a
Atalanta Bergamo|stripes 1f62ac 14161a . f4f4f4|plain f7f7f5 1f62ac . 1f62ac
AS Rom|plain 8a1426 f0a63a . f0a63a|plain ece3da 8e1f2f . 8e1f2f
Lazio Rom|plain 88bff7 14161a . 14161a|plain f7f7f5 14161a . 14161a
AC Florenz|plain 552a79 ffffff . ffffff|plain f7f7f5 482e92 . 482e92
Bologna FC|stripes a8202c 17264a . f4f4f4|plain f7f7f5 1a2f48 . 1a2f48
Como 1907|plain 215aae f4f4f4 . f4f4f4|plain f7f7f5 215aae . 215aae
FC Turin|plain 7a1220 f4f4f4 . f4f4f4|plain f7f7f5 7a1220 . 7a1220
Udinese Calcio|stripes f7f7f5 17181b . 17181b|plain 000066 ffffff . ffffff
Genoa CFC|halves a21c26 0b2a4c . f4f4f4|plain f7f7f5 a21c26 . 0b2a4c
Sassuolo Calcio|stripes 0a9a46 14161a . 14161a|plain f7f7f5 0a9a46 . 14161a
Cagliari Calcio|halves a8202c 0b2350 . f4f4f4|plain f7f7f5 002350 . 002350
Parma Calcio|cross f7f7f5 14161a . f3c21b|plain ffcf00 1b4094 . 1b4094
Hellas Verona|plain 203664 ffe74a . ffe74a|plain ffdc00 003399 . 003399
US Lecce|stripes f3d512 d02a2a . 1f3f8f|plain f7f7f5 db2b2b . db2b2b
US Cremonese|stripes c8202a b4b6ba . f4f4f4|plain f7f7f5 c8202a . c8202a
Pisa SC|stripes 153a8a 14161a . f4f4f4|plain ffcc00 0c2340 . 0c2340
Paris Saint-Germain|centre 10214f c8202c . f4f4f4|plain f7f7f5 10214f . c8202c
Olympique Marseille|plain f7f7f5 2faee0 . 2faee0|plain 2c2c3e ffffff . ffffff
AS Monaco|diag d8141f f7f7f5 f7f7f5 f4f4f4|plain 542d34 ffffff . ffffff
Olympique Lyon|plain f7f7f5 c8202c 1a45a8 c8202c|plain f35764 14387f . 14387f
OGC Nizza|stripes cc1a24 14161a . f4f4f4|plain f7f7f5 111111 . 111111
LOSC Lille|plain d8141f 20325f . 20325f|plain f7f7f5 20325f . 20325f
RC Lens|stripes ffd400 d8202a . 14161a|plain f7f7f5 d8202a . 14161a
RC Straßburg|plain 173fb5 ffffff . ffffff|plain faf7f0 009fe3 . 009fe3
Stade Rennes|plain d8141f 111111 . 111111|plain f7f7f5 111111 . 111111
Stade Brest|plain d8141f f4f4f4 . f4f4f4|plain f7f7f5 d8141f . d8141f
FC Toulouse|plain 4a2480 f4f4f4 . f4f4f4|plain f7f7f5 5b2b82 . 5b2b82
FC Nantes|plain fbe122 0f9a45 0f9a45 0f9a45|plain 14161a fcd405 . fcd405
AJ Auxerre|plain f7f7f5 0b5ba1 . 0b5ba1|plain 0b5ba1 f4f4f4 . f4f4f4
SCO Angers|stripes 17181b f7f7f5 . f4f4f4|plain f7f7f5 111111 . 111111
Le Havre AC|plain 8ed6f9 0a2240 0d2142 0a2240|plain f0f7ef 0a2240 . 0a2240
FC Lorient|plain f58113 14161a . 14161a|plain f7f7f5 111111 . 111111
FC Metz|plain 6e0f22 f4f4f4 . f4f4f4|plain f7f7f5 6e0f22 . 6e0f22
Paris FC|plain 000060 7fb2e5 . 7fb2e5|plain f7f7f5 1b2a49 . 1b2a49
PSV Eindhoven|stripes d8202a f7f7f5 . 14161a|plain f7f7f5 14161a . d8202a
Ajax Amsterdam|block f7f7f5 d2122e . 14161a|plain 14161a ffffff . ffffff
Feyenoord Rotterdam|halves d6101f f7f7f5 . 14161a|plain 14161a f4f4f4 . d6101f
AZ Alkmaar|plain d8141f ffffff . ffffff|plain 1b4fd0 cc0001 f7f7f5 cc0001
FC Twente|plain d8141f ffffff . ffffff|plain 14161a ffffff . ffffff
FC Utrecht|plain ed1a2f ffffff . ffffff|plain 313c2c ffffff . ffffff
NEC Nijmegen|plain d8141f 006a4e . 006a4e|plain 14161a d40028 . d40028
Go Ahead Eagles|plain d8141f fff200 . fff200|plain f7f7f5 e30613 . e30613
SC Heerenveen|stripes 0f5ca9 f7f7f5 . d8202a|plain 8b1527 ffffff . ffffff
FC Groningen|centre f7f7f5 0f9b48 . 0f9b48|plain 14161a 0f9b48 . 0f9b48
Sparta Rotterdam|stripes d8202a f7f7f5 . 14161a|plain 2eccfa e30613 . e30613
Fortuna Sittard|plain fbe122 0f8a40 . 0f8a40|plain 14161a fbe122 . fbe122
Heracles Almelo|stripes f7f7f5 17181b . 17181b|plain 17181b f4f4f4 . f4f4f4
PEC Zwolle|plain 1a45c4 ffffff f7f7f5 ffffff|plain 104040 ffffff . ffffff
NAC Breda|plain fbe122 111111 . 111111|plain 14161a fff200 . fff200
FC Volendam|plain f97500 111111 . 111111|plain 14161a f58220 . f58220
SBV Excelsior|stripes d8202a 14161a . f4f4f4|plain a31124 f4f4f4 . f4f4f4
Telstar|plain f7f7f5 d9222a . d9222a|plain 1b3359 f4f4f4 . f4f4f4
Sporting CP|hoops f7f7f5 0a8057 . 14161a|plain d3b06c 008057 . 008057
SL Benfica|plain d8141f ffffff . ffffff|plain f7f7f5 e83030 . e83030
FC Porto|stripes 1a45a8 f7f7f5 . f4f4f4|plain 41001d ffffff . ffffff
SC Braga|plain d8141f f4f4f4 f4f4f4 f4f4f4|plain f7f7f5 dc1f26 . dc1f26
Vitória Guimarães|plain f7f7f5 111111 . 111111|plain 14161a ffffff . ffffff
FC Famalicão|plain f7f7f5 0b4ea2 . 0b4ea2|plain 000066 ffffff . ffffff
Gil Vicente FC|plain c81420 003b79 . 003b79|plain 000099 e30613 1a45c4 e30613
Moreirense FC|stripes f7f7f5 0a7a45 0a7a45 0a7a45|plain 1b4fd0 ffffff . ffffff
Rio Ave FC|stripes f7f7f5 0f853f . 0f853f|plain 000055 ffffff 87ceeb ffffff
Casa Pia AC|plain 14161a ffffff . ffffff|plain f7f7f5 111111 . 111111
Estoril Praia|plain ffe000 005ca9 . 005ca9|plain f7f7f5 005ca9 . 005ca9
Santa Clara|plain d8141f ffffff . ffffff|plain f7f7f5 c8102e . c8102e
AC Sparta Prag|plain 7a1e2f f7f7f5 . f7f7f5|plain f7f7f5 7a1e2f . 7a1e2f
FK Bodø/Glimt|plain ffe11a 14161a . 14161a|plain 14161a ffe11a . ffe11a
SK Slavia Prag|halves d8141f f7f7f5 . f7f7f5|plain 1c3f94 f7f7f5 . f7f7f5
Viking FK|plain 14265a f7f7f5 . f7f7f5|plain f7f7f5 14265a . 14265a
Omonia Nikosia|plain 0f7a45 f7f7f5 . f7f7f5|plain f7f7f5 0f7a45 . 0f7a45
Galatasaray|halves f7a713 a5102c . a5102c|plain 14161a f7a713 . a5102c
Fenerbahçe|stripes 14306a f8e01c . f4f4f4|plain f7f7f5 14306a . f8e01c
Beşiktaş|plain f7f7f5 14161a . 14161a|stripes 17181b f7f7f5 . f4f4f4
Trabzonspor|stripes 7a1a38 60b2e2 . f4f4f4|plain 74b7e6 8b1d41 . 8b1d41
Başakşehir|plain f36f21 1b3a68 1b3a68 1b3a68|plain f7f7f5 f36f21 . 1b3a68
Samsunspor|plain d8202a f4f4f4 . f4f4f4|plain f7f7f5 d8202a . d8202a
Göztepe|stripes d8202a fdd116 . 14161a|plain f7f7f5 d8202a . fdd116
Konyaspor|plain 008250 ffffff . ffffff|plain f7f7f5 009640 . 009640
Kasımpaşa|plain f7f7f5 0b3a82 . 0b3a82|plain 1a45c4 ffffff . ffffff
Antalyaspor|stripes d8202a f7f7f5 . f4f4f4|plain f7f7f5 e30613 . e30613
FC Red Bull Salzburg|plain f7f7f5 ed1c24 . ed1c24|plain 900018 ffffff . ffffff
SK Sturm Graz|plain 14161a ffffff . ffffff|plain f7f7f5 111111 . 111111
SK Rapid Wien|plain 009150 ffffff . ffffff|plain d8141f ffffff . ffffff
FK Austria Wien|plain 5a2a8c f4f4f4 . f4f4f4|plain f7f7f5 5a2a8c . 5a2a8c
LASK|stripes f7f7f5 17181b . 17181b|plain 14161a ffffff . ffffff
Wolfsberger AC|plain f7f7f5 111111 . 111111|plain 173fb5 ffffff . ffffff
TSV Hartberg|plain 1a45c4 ffffff . ffffff|plain 7ffed1 0061a8 . 0061a8
SCR Altach|plain 14161a fbe122 . fbe122|plain fbe122 111111 . 111111
FC Basel|halves c8202c 1a3f9c . f3c21b|plain f7f7f5 00428c . 00428c
BSC Young Boys|plain fbe122 111111 . 111111|plain aeaeae 111111 . 111111
FC Lugano|plain 14161a f4f4f4 . f4f4f4|plain f7f7f5 14161a . 14161a
Servette FC|plain 820013 ffffff . ffffff|plain f7f7f5 8b1d41 . 8b1d41
FC Zürich|plain f7f7f5 0066b2 . 0066b2|plain 14161a ffffff . ffffff
FC Luzern|plain 1b3f9c f4f4f4 . f4f4f4|plain f7f7f5 1b3f9c . 1b3f9c
FC St. Gallen|plain 087b57 ffffff . ffffff|plain 14161a ffffff . ffffff
Grasshopper Club Zürich|halves 1a4fa8 f7f7f5 . f4f4f4|plain 14161a ffffff . ffffff
Al-Hilal|plain 173fb5 ffffff . ffffff|plain f7f7f5 0b4ea2 . 0b4ea2
Al-Nassr|plain fbe122 0b4ea2 . 0b4ea2|plain 00122c fdd116 . fdd116
Al-Ittihad|stripes fbd712 14161a . 14161a|plain f7f7f5 111111 . 111111
Al-Ahli|stripes f7f7f5 0a8456 . 0a8456|plain 008456 ffffff . ffffff
Al-Qadsiah|plain fc1c14 f4f4f4 . f4f4f4|plain f7f7f5 c8102e . c8102e
Al-Ettifaq|plain 006b3c e30613 . e30613|plain d8141f 009640 . 009640
Inter Miami CF|plain ffb0c0 231f20 . 231f20|plain 191919 f7b5cd . f7b5cd
Los Angeles FC|plain 14161a c39e6d . c39e6d|plain f7f7f5 c39e6d . 14161a
LA Galaxy|sash f7f7f5 00245d . ffd200|plain 2a2a4e ffd200 . ffd200
Seattle Sounders|plain 12a65c f4f4f4 . f4f4f4|plain 2d364b f4f4f4 . f4f4f4
Columbus Crew|plain fff200 111111 . 111111|plain 14161a fef200 . fef200
New York City FC|plain abcae9 0b1f42 . 0b1f42|plain 0b1f42 f3703a . f3703a
Atlanta United|stripes 17181b 9a1420 . a19060|plain f7f7f5 9a1420 . a19060
FC Cincinnati|plain f05323 1a3a9c 1a3a9c f4f4f4|plain f7f7f5 1a3a9c . f05323
#Deutschland|plain f7f7f5 14161a . 14161a|plain dd42aa 241e76 . 241e76
#Österreich|plain d0141f f4f4f4 14161a f4f4f4|plain f7f7f5 d0141f . 14161a
#Schweiz|plain d8141f f4f4f4 . f4f4f4|plain d6e6e5 d52b1e . d52b1e
#England|plain f7f7f5 1d3f8f . 1d3f8f|plain fe080a f4f4f4 . f4f4f4
#Schottland|plain 000040 f4f4f4 . f4f4f4|plain fa4d4f f4f4f4 . f4f4f4
#Wales|plain cf1420 14713d . 14713d|plain f7f7f5 14713d . 14713d
#Irland|plain 005f31 f4f4f4 . f4f4f4|plain f7f7f5 169b62 . 169b62
#Frankreich|plain 17367f f4f4f4 . f4f4f4|plain bde4d7 1f3c88 . 1f3c88
#Spanien|plain c81420 ffc400 . ffc400|plain f7f7f5 c60b1e . c60b1e
#Portugal|plain a73737 0f6b3a . 0f6b3a|plain f7f7f5 0f6b3a . 0f6b3a
#Italien|plain 0048ba f4f4f4 . f4f4f4|plain f7f7f5 1464b4 . 1464b4
#Niederlande|plain ff5533 15181c . 15181c|plain f7f7f5 15181c . 15181c
#Belgien|plain ee3137 f4f4f4 . f4f4f4|plain 8bddf5 c8102e . c8102e
#Dänemark|plain d8141f f4f4f4 . f4f4f4|plain f7f7f5 c60c30 . c60c30
#Norwegen|plain ba0c14 14306a . f4f4f4|plain f7f7f5 16284c . 16284c
#Schweden|plain fecb1f 0b5aa8 . 0b5aa8|plain 14306a fecb1f . fecb1f
#Finnland|plain f7f7f5 1d4f91 . 1d4f91|plain 1a45c4 f4f4f4 . f4f4f4
#Island|plain 1b4fc0 f4f4f4 . d8202a|plain d9d9d9 1b4f9c . 1b4f9c
#Polen|plain f7f7f5 dc143c . dc143c|plain d8141f f4f4f4 . f4f4f4
#Tschechien|plain f6090f 1f4e79 . 1f4e79|plain e9e9e9 1f4e79 . 1f4e79
#Slowakei|plain 1a45c4 f4f4f4 . f4f4f4|plain f7f7f5 1b4f9c . 1b4f9c
#Ungarn|plain cf1420 2f6b47 . 2f6b47|plain f7f7f5 2f6b47 . 2f6b47
#Kroatien|check f7f7f5 d8202a . 1b3f8f|check 173fb5 14306a . d8202a
#Serbien|plain 1a45c4 b81d2c . b81d2c|plain f7f7f5 1f3c70 . 1f3c70
#Slowenien|plain f7f7f5 3b8f5a . 3b8f5a|plain 1b4fd0 f4f4f4 . f4f4f4
#Bosnien-Herzegowina|plain 001970 f7c600 . f7c600|plain f7f7f5 1d3f8f 001970 1d3f8f
#Albanien|plain d8141f 15181c . 15181c|plain f7f7f5 15181c . 15181c
#Kosovo|plain 173fb5 d0a650 . d0a650|plain f7f7f5 244aa5 . 244aa5
#Griechenland|plain f7f7f5 0d5eaf . 0d5eaf|plain 032f70 f4f4f4 . f4f4f4
#Türkei|plain d8141f f4f4f4 . f4f4f4|plain f7f7f5 e30a17 . e30a17
#Rumänien|plain feee00 1b3f94 . 1b3f94|plain 175eab fcd116 . fcd116
#Bulgarien|plain f7f7f5 1f8a5c . 1f8a5c|plain d8141f f4f4f4 . f4f4f4
#Ukraine|plain f9e733 1a5fb4 . 1a5fb4|plain 085cb9 ffd500 . ffd500
#Georgien|plain f7f7f5 d2122e . d2122e|plain 14161a f4f4f4 . f4f4f4
#USA|plain f7f7f5 1f2f5c . 1f2f5c|plain 090b02 f4f4f4 . f4f4f4
#Kanada|plain d8141f f4f4f4 . f4f4f4|plain 14161a f4f4f4 . f4f4f4
#Mexiko|plain 3a7257 f4f4f4 . f4f4f4|plain f7f7f5 0f6b46 . 0f6b46
#Brasilien|plain ffe540 0f8a45 . 0f8a45|plain 2a4a9f fcdc00 . fcdc00
#Argentinien|stripes 78b6e4 f7f7f5 . 14161a|plain 14204a 78b6e4 . 78b6e4
#Uruguay|plain 80bbff 15181c . 15181c|plain 0a0216 62b5e5 . 62b5e5
#Kolumbien|plain f4e201 1b3f94 . 1b3f94|plain 243561 fcd116 . fcd116
#Chile|plain d8141f 1d3f8f . 1d3f8f|plain e0d7cd 1d3f8f . 1d3f8f
#Ecuador|plain ffe80b 1d3f8f . 1d3f8f|plain 0d183b ffdd00 . ffdd00
#Peru|sash f7f7f5 d8202a . d8202a|plain 14161a f4f4f4 . f4f4f4
#Paraguay|stripes d8202a f7f7f5 . 1b3f8f|plain 000060 f4f4f4 . f4f4f4
#Venezuela|plain aa0000 f1c40f . f1c40f|plain f7f7f5 7b1e3a . 7b1e3a
#Marokko|plain d8141f 17693c . 17693c|plain f7f7f5 17693c . 17693c
#Algerien|plain f7f7f5 1d7a45 . 1d7a45|plain 1b4531 f4f4f4 . f4f4f4
#Tunesien|plain f7f7f5 d8202a . d8202a|plain d8141f f4f4f4 . f4f4f4
#Ägypten|plain d8141f 15181c . 15181c|plain f7f7f5 15181c . 15181c
#Senegal|plain f7f7f5 1d8a4c . 1d8a4c|plain 00924f f4f4f4 . f4f4f4
#Ghana|plain f7f7f5 15181c . 15181c|plain f8cd5c 15181c . 15181c
#Nigeria|brush 9fe773 0a7a45 00583c f4f4f4|plain f7f7f5 1a8f4c . 1a8f4c
#Kamerun|plain 0f8a45 d8202a . fcd116|plain f7f7f5 0f8a45 . d8202a
#Elfenbeinküste|plain ee6d13 1d8a4c . 1d8a4c|plain f7f7f5 1d8a4c . 1d8a4c
#Mali|plain f7f7f5 1d8a4c . 1d8a4c|plain fbe122 1d8a4c 136a11 1d8a4c
#DR Kongo|plain 00b7ef d2122e . d2122e|plain f7f7f5 d2122e . d2122e
#Südafrika|plain fce53d 17693c . 17693c|plain 400000 f7c600 . f7c600
#Japan|plain 001040 f4f4f4 . f4f4f4|plain f7f7f5 1b2d7a . 1b2d7a
#Südkorea|plain d20010 15181c . 15181c|plain 8f74cd 15181c . 15181c
#Australien|plain fbe122 17693c . 17693c|plain 07563e f7c600 . f7c600
#Iran|plain f7f7f5 c8102e ec0000 c8102e|plain ec0000 f4f4f4 . f4f4f4
#Saudi-Arabien|plain 43b88b f4f4f4 . f4f4f4|plain f7f7f5 17693c . 17693c
#China|plain d8141f f7c600 . f7c600|plain ffe900 d2122e . d2122e
#Indien|plain 00a9ff f4f4f4 . f4f4f4|plain ff6607 1f5fbf . 1f5fbf
#Neuseeland|plain f7f7f5 15181c . 15181c|plain 14161a f4f4f4 . f4f4f4`;
const kit = (s: string): Kit => { const [pattern, a, b, sl, tr] = s.split(" ") as [string, string, string, string, string]; return { pattern, color1: `#${a}`, color2: `#${b}`, sleeve: `#${sl === "." ? a : sl}`, trim: `#${tr}` }; };
export const KITS = new Map(RAW.split("\n").map((l) => { const [name, home, away] = l.split("|") as [string, string, string]; return [name, { home: kit(home), away: kit(away) }] as const; }));
