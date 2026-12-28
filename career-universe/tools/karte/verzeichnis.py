"""Schreibt server/data/atlas.ts: Kartenausschnitte, Stadt und Stadion je Verein, Städte und Gemeinden zum Nachschlagen.
Aufruf: python verzeichnis.py <Ordner mit Karten> <Ordner mit Stadien> <staedte.json> <server/data/clubs.ts> <Ausgabe>"""
import glob, json, math, os, re, sys, unicodedata
from orte import CLUBS, DESTS, SHARED
maps, grounds, cities, clubs, dest = sys.argv[1:6]
# Verein: Suchwort im Stadionnamen der Kartendaten oder Name und fester Punkt, wenn die Daten es nicht hergeben.
GROUND = {
 "FC Bayern München": ("Allianz Arena", 48.2188, 11.6247), "Borussia Dortmund": "signal iduna", "Bayer 04 Leverkusen": ("BayArena", 51.0383, 7.0022), "RB Leipzig": "red bull arena", "Eintracht Frankfurt": "deutsche bank park", "VfB Stuttgart": "mhp", "SC Freiburg": "europa-park", "TSG Hoffenheim": "snp|prezero", "VfL Wolfsburg": "volkswagen", "Borussia Mönchengladbach": "borussia-park", "1. FSV Mainz 05": "mewa", "FC Augsburg": "wwk", "SV Werder Bremen": "weserstadion", "1. FC Union Berlin": "alten försterei", "FC St. Pauli": "millerntor", "1. FC Heidenheim": "voith", "1. FC Köln": "rheinenergie", "Hamburger SV": "volkspark", "FC Schalke 04": ("Veltins-Arena", 51.5546, 7.0676), "Hertha BSC": "olympiastadion", "Hannover 96": "heinz-von-heiden", "1. FC Nürnberg": "max-morlock", "Fortuna Düsseldorf": "merkur spiel", "1. FC Kaiserslautern": "fritz-walter", "Karlsruher SC": "wildpark", "SC Paderborn 07": "home deluxe", "SV Elversberg": "ursapharm", "1. FC Magdeburg": "avnet", "VfL Bochum": "ruhrstadion|vonovia", "Holstein Kiel": "holstein-stadion", "SV Darmstadt 98": "böllenfalltor", "SpVgg Greuther Fürth": "ronhof", "Eintracht Braunschweig": "eintracht-stadion", "Preußen Münster": "preußenstadion", "Arminia Bielefeld": "schüco", "Dynamo Dresden": "rudolf-harbig",
 "Manchester City": "etihad", "Arsenal FC": ("Emirates Stadium", 51.5549, -0.1084), "Liverpool FC": "anfield", "Chelsea FC": ("Stamford Bridge", 51.4817, -0.1910), "Manchester United": "old trafford$", "Tottenham Hotspur": "tottenham", "Newcastle United": "st\\.? james", "Aston Villa": "villa park", "Brighton & Hove Albion": "american express", "Nottingham Forest": "city ground", "AFC Bournemouth": "vitality|dean court", "Crystal Palace": ("Selhurst Park", 51.3983, -0.0855), "Brentford FC": ("Gtech Community Stadium", 51.4908, -0.2887), "Fulham FC": ("Craven Cottage", 51.4749, -0.2217), "Everton FC": "hill dickinson", "West Ham United": ("London Stadium", 51.5386, -0.0166), "Wolverhampton Wanderers": "molineux", "Leeds United": "elland", "Burnley FC": "turf moor", "Sunderland AFC": "stadium of light",
 "Real Madrid": ("Santiago Bernabéu", 40.4531, -3.6883), "FC Barcelona": ("Camp Nou", 41.3809, 2.1228), "Atlético Madrid": ("Metropolitano", 40.4362, -3.5995), "Athletic Club": "san mam", "Villarreal CF": ("Estadio de la Cerámica", 39.9441, -0.1036), "Real Betis": ("Benito Villamarín", 37.3565, -5.9817), "Real Sociedad": "anoeta|reale", "Valencia CF": "mestalla", "Sevilla FC": ("Ramón Sánchez-Pizjuán", 37.3841, -5.9706), "RC Celta": "bala[ií]dos", "CA Osasuna": "sadar", "Rayo Vallecano": "vallecas", "RCD Mallorca": "son moix", "Getafe CF": "coliseum", "Girona FC": ("Montilivi", 41.9613, 2.8285), "RCD Espanyol": ("RCDE Stadium", 41.3479, 2.0757), "Deportivo Alavés": "mendizo", "Elche CF": "mart[ií]nez valero", "Levante UD": "ciutat de val|ciudad de val", "Real Oviedo": "tartiere",
 "Inter Mailand": ("San Siro", 45.4781, 9.1240), "AC Mailand": ("San Siro", 45.4781, 9.1240), "SSC Neapel": "maradona", "Juventus Turin": ("Allianz Stadium", 45.1096, 7.6413), "Atalanta Bergamo": "new balance|gewiss|atleti azzurri", "AS Rom": ("Stadio Olimpico", 41.9341, 12.4547), "Lazio Rom": ("Stadio Olimpico", 41.9341, 12.4547), "AC Florenz": "franchi", "Bologna FC": "ara", "Como 1907": ("Stadio Sinigaglia", 45.8139, 9.0723), "FC Turin": "olimpico|grande torino", "Udinese Calcio": "friuli|bluenergy", "Genoa CFC": "ferraris", "Sassuolo Calcio": "mapei", "Cagliari Calcio": ("Unipol Domus", 39.2001, 9.1378), "Parma Calcio": "tardini", "Hellas Verona": ("Bentegodi", 45.4353, 10.9686), "US Lecce": "via del mare", "US Cremonese": "zini", "Pisa SC": ("Arena Garibaldi", 43.7253, 10.4006),
 "Paris Saint-Germain": ("Parc des Princes", 48.8414, 2.2530), "Paris FC": "jean-bouin", "Olympique Marseille": "v[eé]lodrome", "AS Monaco": ("Stade Louis II", 43.7276, 7.4156), "Olympique Lyon": ("Groupama Stadium", 45.7653, 4.9820), "OGC Nizza": ("Allianz Riviera", 43.7051, 7.1926), "LOSC Lille": "pierre[- ]mauroy", "RC Lens": "bollaert", "RC Straßburg": "meinau", "Stade Rennes": ("Roazhon Park", 48.1075, -1.7128), "Stade Brest": "francis[- ]le", "FC Toulouse": "stadium( |$)", "FC Nantes": "beaujoire", "AJ Auxerre": "abb[eé]", "SCO Angers": "raymond[- ]kopa", "Le Havre AC": "oc[eé]ane", "FC Lorient": "moustoir", "FC Metz": "symphorien",
 "FC Utrecht": ("Stadion Galgenwaard", 52.0783, 5.146), "AZ Alkmaar": ("AFAS Stadion", 52.6127, 4.7423), "FC Twente": ("De Grolsch Veste", 52.2367, 6.8376), "SC Braga": ("Estádio Municipal de Braga", 41.5625, -8.43), "Sparta Rotterdam": ("Het Kasteel", 51.92, 4.4336), "SK Sturm Graz": ("Merkur Arena", 47.0461, 15.4544), "Başakşehir": ("Başakşehir Stadion", 41.1229, 28.8075), "Göztepe": ("Gürsel Aksel Stadion", 38.3957, 27.0758), "Columbus Crew": ("ScottsMiracle-Gro Field", 39.9685, -83.0171), "FC Cincinnati": ("TQL Stadium", 39.1111, -84.5222), "PSV Eindhoven": "philips", "Ajax Amsterdam": ("Johan Cruijff ArenA", 52.3143, 4.9419), "Feyenoord Rotterdam": ("De Kuip", 51.8939, 4.5231), "FC Porto": ("Estádio do Dragão", 41.1618, -8.5836), "Sporting CP": ("Estádio José Alvalade", 38.7612, -9.1608), "SL Benfica": ("Estádio da Luz", 38.7527, -9.1847), "Galatasaray": ("Rams Park", 41.1035, 28.9911), "Fenerbahçe": ("Şükrü Saracoğlu", 40.9877, 29.0369), "Beşiktaş": ("Beşiktaş Park", 41.0392, 28.9948), "FC Red Bull Salzburg": "red bull arena", "SK Rapid Wien": ("Allianz Stadion", 48.1981, 16.2653), "FK Austria Wien": ("Generali-Arena", 48.1623, 16.3870), "FC Basel": "jakob", "BSC Young Boys": "wankdorf", "Inter Miami CF": ("Chase Stadium", 26.1931, -80.1610), "Los Angeles FC": ("BMO Stadium", 34.0128, -118.2841), "LA Galaxy": ("Dignity Health Sports Park", 33.8644, -118.2611), "New York City FC": ("Yankee Stadium", 40.8296, -73.9262), "Seattle Sounders": ("Lumen Field", 47.5952, -122.3316),
}
# Vereine ohne eigenen Eintrag in orte.py, deren Name die Stadt nicht hergibt oder die in der Städteliste fehlt.
CITY = {"NEC Nijmegen": ("Nijmegen", 51.843, 5.855), "Go Ahead Eagles": ("Deventer", 52.255, 6.160), "SC Heerenveen": ("Heerenveen", 52.960, 5.920), "Fortuna Sittard": ("Sittard", 51.000, 5.870), "Heracles Almelo": ("Almelo", 52.357, 6.662), "PEC Zwolle": ("Zwolle", 52.512, 6.094), "NAC Breda": ("Breda", 51.587, 4.776), "Vitória Guimarães": ("Guimarães", 41.444, -8.296), "Moreirense FC": ("Guimarães", 41.444, -8.296), "FC Famalicão": ("Vila Nova de Famalicão", 41.408, -8.520), "Rio Ave FC": ("Vila do Conde", 41.353, -8.744), "Wolfsberger AC": ("Wolfsberg", 46.838, 14.844), "TSV Hartberg": ("Hartberg", 47.280, 15.970), "SCR Altach": ("Altach", 47.356, 9.650), "FC St. Gallen": ("St. Gallen", 47.424, 9.377), "Al-Qadsiah": ("Chobar", 26.279, 50.208), "Al-Ettifaq": ("Chobar", 26.279, 50.208), "1. FC Saarbrücken": "Saarbrücken", "SSV Ulm 1846": "Ulm", "SC Verl": ("Verl", 51.883, 8.517), "FC Erzgebirge Aue": ("Aue", 50.588, 12.703), "TSV Havelse": ("Garbsen", 52.409, 9.600), "SV Wehen Wiesbaden": "Wiesbaden", "West Bromwich Albion": "Birmingham", "Birmingham City": "Birmingham", "Queens Park Rangers": "London", "Millwall FC": "London", "Charlton Athletic": "London", "Watford FC": ("Watford", 51.655, -0.396), "Wrexham AFC": ("Wrexham", 53.046, -2.993), "FC Viktoria Köln": "Köln", "TSV 1860 München": "München", "Alemannia Aachen": ("Aachen", 50.776, 6.084), "1. FC Schweinfurt 05": ("Schweinfurt", 50.045, 10.233), "Stoke City": ("Stoke-on-Trent", 53.003, -2.179), "Hull City": ("Kingston upon Hull", 53.744, -0.336), "Preston North End": ("Preston", 53.763, -2.703), "Derby County": ("Derby", 52.922, -1.475), "Blackburn Rovers": ("Blackburn", 53.748, -2.483), "Sheffield Wednesday": "Sheffield", "Bristol City": "Bristol", "Swansea City": "Swansea"}
plain = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s.replace("ß", "ss").lower()).encode("ascii", "ignore").decode())
def km(a, b): return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))
regions, towns = {}, {}
for f in sorted(glob.glob(f"{maps}/*.json")):
    k = os.path.basename(f)[:-5]
    if k == "welt": continue
    d = json.load(open(f)); regions[k] = d
    for n, la, lo, r in d["spots"]:
        if r <= 1: towns.setdefault(plain(n), []).append([n, la, lo, r])
city_of = {l.split("=")[0]: l.split("=")[1] for v in CLUBS.values() for l in v.split("|")}
by_name = {d["name"]: k for k, d in regions.items()}; shared = {v: k for k, v in SHARED.items()}
ne = json.load(open(cities)); near = {}
for n, la, lo, iso in ne: near.setdefault(plain(n), []).append((n, la, lo, iso))
all_clubs = [x.split("|")[0].strip() for m in re.finditer(r"clubs: `([^`]*)`", open(clubs).read()) for x in m[1].strip().split("\n")]
out, gaps = [], []
for c in all_clubs:
    city, x, spot, label = city_of.get(c), CITY.get(c), None, ""
    if isinstance(x, tuple): city, spot = x[0], x[1:]
    elif x: city = x
    if not city:
        hit = next((n for w in re.split(r"[\s-]+", c) if len(w) > 3 for n in near.get(plain(w), []) if n[3] in ("DE", "GB")), None)
        if hit: city = hit[0]
    reg = shared.get(city) or by_name.get(city); reg = reg if reg in regions else None
    g = GROUND.get(c)
    if isinstance(g, tuple): label, spot = g[0], g[1:]
    elif g and reg and os.path.exists(f"{grounds}/{reg}.json"):
        hit = next((s for s in json.load(open(f"{grounds}/{reg}.json")) if re.search(g, s[0], re.I)), None)
        if hit: label, spot = hit[0].split(" | ")[0], (hit[1], hit[2])
    if not reg and not spot:
        l = near.get(plain(city or ""), []); spot = l[0][1:3] if l else None
    if not label: gaps.append((c, reg, city, "ohne Stadion" if spot or reg else "OHNE ORT"))
    if spot or reg:
        p = spot or regions[reg]["c"]; out.append([c, city or "", reg or "", round(p[0], 4), round(p[1], 4), label])
for n, la, lo, iso in ne:
    l = towns.setdefault(plain(n), [])
    if not any(km(x[1:3], (la, lo)) < 25 for x in l): l.append([n, la, lo, 0])
rows = []
for l in towns.values():
    done = []
    for x in sorted(l, key=lambda x: x[3]):
        if all(km(x[1:3], y[1:3]) > 12 for y in done): done.append(x); rows.append(f"{x[0].replace('|', ' ').replace('`', '’')}|{x[1]:.3f}|{x[2]:.3f}")
order = {d: 1 for d in DESTS} | {d: 1 for d in SHARED}
js = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
label = lambda k, d: "" if d["name"] == k else d["name"]
with open(dest, "w") as f:
    f.write("/** Erzeugt von tools/karte/verzeichnis.py, nicht von Hand ändern. Kartendaten © OpenStreetMap-Mitwirkende, Overture Maps Foundation; Städte weltweit: Natural Earth. */\n")
    f.write("/** Ausschnitte mit eigener Karte: Name (leer: heißt wie das Reiseziel), Mitte als Breite und Länge, Grenzen als West, Süd, Ost, Nord. */\nexport const REGIONS: Record<string, [name: string, lat: number, lon: number, w: number, s: number, e: number, n: number]> = {\n")
    for k, d in regions.items(): f.write(f"  {js(k)}: {js([label(k, d), *[round(x, 4) for x in d['c']], *[round(x, 4) for x in d['b']]])},\n")
    f.write("};\n/** Verein, Stadt, Kartenausschnitt, Stadion (ohne Namen: nur die Stadt ist bekannt). */\nexport const GROUNDS: [club: string, city: string, region: string, lat: number, lon: number, stadium: string][] = [\n")
    for r in out: f.write(f"  {js(r)},\n")
    f.write("];\n/** Städte und Gemeinden zum Nachschlagen: Name|Breite|Länge */\nexport const TOWNS = `" + "\n".join(sorted(rows)) + "`;\n")
print(len(regions), "Ausschnitte,", len(out), "von", len(all_clubs), "Vereinen,", len(rows), "Orte")
for g in gaps: print("  ", g)
