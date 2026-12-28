"""Baut die Karten unter public/karte aus Overture Maps (OpenStreetMap, ODbL). Aufruf: python bauen.py <Ausgabe> <Ort> [<Ort> ...] oder ohne Orte für alle.
Braucht pyarrow, shapely und requests sowie `ov.py` (Zugriff auf die Parquet-Dateien) im selben Ordner."""
import json, math, os, pickle, sys, time, unicodedata
import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, shapely
from shapely.geometry import MultiLineString, box, mapping
from shapely.ops import linemerge, unary_union
from concurrent.futures import ThreadPoolExecutor
import orte
from ov import RF, foot, ls, rng

HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.environ.get("KARTE_CACHE", HERE)
SEG, WAT, USE, LAND, DIV = "theme=transportation/type=segment", "theme=base/type=water", "theme=base/type=land_use", "theme=base/type=land", "theme=divisions/type=division"
IDX = pickle.load(open(f"{CACHE}/idx.pkl", "rb")); META = {}
def groups(theme, b):
    return [(k, n, r) for k, n, g, _ in IDX[theme] for r, (x0, x1, y0, y1, _c) in enumerate(g) if x0 <= b[2] and x1 >= b[0] and y0 <= b[3] and y1 >= b[1]]
def rows(theme, b, cols, classes=None):
    want = {c.split(".")[0] for c in cols} | {"bbox", "geometry"}
    def one(g):
        k, n, r = g; m = META.get(k) or META.setdefault(k, foot(k, n)); rg = m.row_group(r); f = RF(k, n)
        sp = sorted((rg.column(i).dictionary_page_offset or rg.column(i).data_page_offset, rg.column(i).total_compressed_size) for i in range(rg.num_columns) if any(m.schema.column(i).path == c or m.schema.column(i).path.startswith(c + ".") for c in [*cols, "bbox", "geometry"]))
        run = []
        for a, s in sp:
            if run and a - run[-1][1] < 65536: run[-1][1] = a + s
            else: run.append([a, a + s])
        for a, e in run: f.load(a, e)
        t = pq.ParquetFile(f, metadata=m).read_row_group(r, columns=[*cols, "bbox", "geometry"]); q = t["bbox"].combine_chunks()
        t = t.filter(pc.and_(pc.and_(pc.less_equal(q.field("xmin"), b[2]), pc.greater_equal(q.field("xmax"), b[0])), pc.and_(pc.less_equal(q.field("ymin"), b[3]), pc.greater_equal(q.field("ymax"), b[1]))))
        if classes: t = t.filter(pc.is_in(t["class"], pa.array(sorted(classes))))
        return t.drop_columns(["bbox"]).to_pylist()
    with ThreadPoolExecutor(8) as ex: return sum(ex.map(one, groups(theme, b)), [])
latin = lambda s: all(ord(c) < 0x250 or not c.isalpha() or 0x1E00 <= ord(c) < 0x1F00 for c in s)
def name(n):
    if not n: return None
    c = dict(n.get("common") or []); x = next((y for y in (c.get("de"), n.get("primary"), c.get("en")) if y and latin(y)), None)
    return x and x.strip()[:48]
def polyline(pts, o, q):
    out, px, py = [], round(o[0] / q), round(o[1] / q)
    for x, y in pts:
        ix, iy = round(x / q), round(y / q)
        for d in (iy - py, ix - px):
            v = ~(d << 1) if d < 0 else d << 1
            while v >= 32: out.append(chr((32 | (v & 31)) + 63)); v >>= 5
            out.append(chr(v + 63))
        px, py = ix, iy
    return "".join(out)
ROAD = {"motorway": "a", "trunk": "a", "primary": "b", "secondary": "c", "tertiary": "d", "residential": "e", "living_street": "e", "unclassified": "e", "pedestrian": "e"}
GREEN = {"park", "forest", "wood", "grass", "golf_course", "cemetery", "nature_reserve", "garden", "meadow", "national_park", "recreation_ground", "allotments", "village_green", "protected", "grassland", "scrub", "heath", "zoo"}
def bbox(lat, lon, km): dx = km / (111.32 * math.cos(math.radians(lat))); dy = km / 110.57; return (lon - dx, lat - dy, lon + dx, lat + dy)
def lines(g): return [l for l in (g.geoms if hasattr(g, "geoms") else [g]) if l.geom_type == "LineString" and len(l.coords) > 1]
def polys(g): return [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.geom_type == "Polygon" and not p.is_empty]
def build(key, title, lat, lon, km, full=None):
    b = bbox(lat, lon, km); clip = box(*b); tol = km * 1000 / (1700 if full else 1000) / 111320; q = 1e-5 if full else max(1e-5, round(tol / 2, 6)); o = (b[0], b[1]); stad = []
    fb = bbox(*full) if full else None; fclip = fb and box(*fb); k = math.cos(math.radians(lat)); m2 = 111320 * 111320 * k
    # Straßen und Schienen
    ways = {}; label = {}
    for s in rows(SEG, b, ["subtype", "class", "names"], {c for c, k in ROAD.items() if k != "e" or full} | {"standard_gauge", "narrow_gauge"}):
        c = ROAD.get(s["class"]) if s["subtype"] == "road" else "z" if s["subtype"] == "rail" and s["class"] in ("standard_gauge", "narrow_gauge") else None
        if not c or (c in "de" and not full and (c == "e" or km > 22)): continue
        g = shapely.from_wkb(s["geometry"])
        if g.geom_type != "LineString": continue
        ways.setdefault(c, []).append(g)
        n = name(s["names"])
        if full and n and c in "bcde" and g.intersects(fclip): label.setdefault((c, n), []).append(g)
    out = {}
    for c, l in ways.items():
        inner = c in "de" and full; area = fclip if inner else clip
        g = linemerge(MultiLineString(l)) if len(l) > 1 else l[0]; res = []
        for x in lines(g):
            y = x.intersection(area)
            for z in lines(y):
                if c == "z" and z.length < tol * 60: continue
                if z.length < tol * (6 if not full else 2): continue
                t = 2.2e-5 if inner else min(tol, 5e-5) if full else tol; w = z.simplify(t); res.append(polyline(w.coords, o, q))
        out[c] = res
    names = []
    for (c, n), l in label.items():
        g = linemerge(MultiLineString(l)) if len(l) > 1 else l[0]; x = max(lines(g), key=lambda z: z.length); m = x.length * 111320
        if m < {"b": 500, "c": 450, "d": 380, "e": 330}[c]: continue
        p, u, v = x.interpolate(0.5, normalized=True), x.interpolate(0.42, normalized=True), x.interpolate(0.58, normalized=True); a = math.degrees(math.atan2(-(v.y - u.y), (v.x - u.x) * k)); a = a - 180 if a > 90 else a + 180 if a < -90 else a
        if fclip.contains(p): names.append([n, round(p.y, 5), round(p.x, 5), round(a), c, round(m)])
    names.sort(key=lambda x: -x[5])
    # Flächen
    def fill(l, t, least):
        if not l: return []
        l = [x for x in l if x.area > least / 4]
        if not l: return []
        g = unary_union([x if x.is_valid else x.buffer(0) for x in l]).intersection(clip); res = []
        for p in polys(g.simplify(t)):
            if p.area < least: continue
            res.append([polyline(p.exterior.coords, o, q), *[polyline(i.coords, o, q) for i in p.interiors if shapely.Polygon(i).area > least]])
        return res
    least = (tol * 5) ** 2; water, stream = [], []
    for w in rows(WAT, b, ["subtype", "class"]):
        g = shapely.from_wkb(w["geometry"])
        if "Polygon" in g.geom_type and w["class"] not in ("swimming_pool", "fountain") and w["subtype"] != "physical": water.append(g)  # „physical“ sind grobe Umrisse ganzer Meere, die Inseln zudecken
        elif "LineString" in g.geom_type and w["subtype"] in ("river", "canal"): stream.append(g)
    green, sand, field, reef = [], [], [], []
    for u in rows(USE, b, ["subtype", "class", "names"], GREEN | {"stadium", "aerodrome", "airport", "airfield"}):
        g = shapely.from_wkb(u["geometry"]); c = u["class"]
        if "Polygon" not in g.geom_type: continue
        if c == "stadium" or (u["subtype"] == "recreation" and c == "stadium"):
            n = name(u["names"])
            if n: stad.append([n, round(g.centroid.y, 5), round(g.centroid.x, 5), round(g.area * m2)])
        if c in GREEN: green.append(g)
        elif c in ("aerodrome", "airport", "airfield") or u["subtype"] == "transportation" and c in ("airport",): field.append(g)
    peaks = []
    for u in rows(LAND, b, ["subtype", "class", "names", "elevation"], GREEN | {"beach", "sand", "dune", "glacier", "peak", "volcano", "reef"}):
        c = u["class"]; g = shapely.from_wkb(u["geometry"])
        if g.geom_type == "Point":
            n = name(u["names"])
            if c in ("peak", "volcano") and n and u.get("elevation"): peaks.append([n, round(g.y, 5), round(g.x, 5), int(u["elevation"])])
        elif "Polygon" not in g.geom_type: continue
        elif c in GREEN: green.append(g)
        elif c in ("beach", "sand", "dune"): sand.append(g)
        elif c == "glacier": field.append(g)
        elif c == "reef": reef.append(g)
    peaks.sort(key=lambda x: -x[3])
    spots = {}
    for d in rows(DIV, b, ["subtype", "class", "names", "population", "hierarchies"][:4]):
        n = name(d["names"]); g = shapely.from_wkb(d["geometry"])
        if not n or not clip.contains(g) or d["subtype"] not in ("locality", "borough", "macrohood", "neighborhood", "microhood"): continue
        r = {"city": 0, "town": 1, "village": 2, "hamlet": 3}.get(d["class"], 2) if d["subtype"] == "locality" else 3 if d["subtype"] == "borough" else 4
        if r == 4 and not full and km > 20: continue
        if n not in spots or spots[n][3] > r: spots[n] = [n, round(g.y, 5), round(g.x, 5), r, d["population"] or 0]
    spots = sorted(spots.values(), key=lambda x: (x[3], -x[4]))
    cap = 260 if full else 70
    data = {"id": key, "name": title, "c": [lat, lon], "b": [round(x, 5) for x in b], "q": q, **({"full": [round(x, 5) for x in fb]} if full else {}), "water": fill(water, min(tol, 6e-5) if full else tol, least), "stream": [polyline(z.simplify(tol).coords, o, q) for g in stream for x in lines(g.intersection(clip)) for z in [x] if z.length > tol * 60], "green": fill(green, tol * 1.6, least * 9), **({"reef": fill(reef, tol * 1.5, least * 4)} if reef else {}), "sand": fill(sand, tol, least * 2), "field": fill(field, tol * 1.5, least * 8), "roads": out, "names": [x[:5] for x in names[:520]], "spots": [x[:4] for x in spots[:cap]], "peaks": peaks[:12] if km > 9 else []}
    return data, sorted(stad, key=lambda x: -x[3])
FEW = {"Niederlande": {"Eindhoven", "Amsterdam", "Rotterdam", "Alkmaar", "Utrecht", "Enschede"}, "Portugal": {"Lissabon", "Porto", "Braga"}, "Türkei": {"Istanbul", "Trabzon", "Izmir", "Antalya"}, "Österreich": {"Salzburg", "Wien", "Graz", "Linz"}, "Schweiz": {"Basel", "Bern", "Zürich", "Genf"}}
def plan():
    c = json.load(open(f"{CACHE}/cities.json")); c.update({k: v for k, v in orte.ALIAS.items() if isinstance(v, tuple)}); c["Cottbus"] = (51.7567, 14.3357); back = {v: k for k, v in orte.SHARED.items()}; out = {}
    slug = lambda s: "".join(x for x in unicodedata.normalize("NFKD", s.lower().replace("ß", "ss").replace("ı", "i").replace("ø", "o")) if x.isalnum() and ord(x) < 128)
    for land, t in orte.CLUBS.items():
        for x in t.split("|"):
            if land in FEW and x.split("=")[1] not in FEW[land]: continue
            s = x.split("=")[1]; k = back.get(s) or slug(s); out[k] = (k, s, *c[s], orte.WIDE.get(s, 9), orte.FULL.get(s))
    for k, (la, lo, km) in orte.DESTS.items(): out[k] = (k, k, la, lo, km, None)
    return out
if __name__ == "__main__":
    dest = sys.argv[1]; p = plan(); want = sys.argv[2:] or list(p); os.makedirs(dest, exist_ok=True); t0 = time.time()
    def one(k):
        f = f"{dest}/{k}.json"
        try:
            t = time.time(); d, st = build(*p[k]); s = json.dumps(d, ensure_ascii=False, separators=(",", ":")); open(f, "w").write(s); json.dump(st, open(f"{CACHE}/stadien/{k}.json", "w"), ensure_ascii=False)
            print(k, len(s) // 1024, "KB", round(time.time() - t, 1), "s", {a: (sum(len(z) for z in v) if a != "roads" else {r: sum(map(len, z)) for r, z in v.items()}) for a, v in d.items() if isinstance(v, (list, dict)) and a not in ("c", "b", "full")}, st[:3], flush=True)
        except Exception as e: print("FEHLER", k, type(e).__name__, str(e)[:200], flush=True)
    with ThreadPoolExecutor(int(os.environ.get("KARTE_ZUGLEICH", "3"))) as ex: list(ex.map(one, want))
    print("fertig", round(time.time() - t0), "s")
