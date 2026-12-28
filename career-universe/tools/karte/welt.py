"""Die Weltkarte aus Natural Earth (gemeinfrei): Land, Grenzen, Seen, Flüsse, Länder- und Städtenamen. Aufruf: python welt.py <Ordner mit den Zip-Dateien> <Ausgabe>"""
import json, sys, shapefile, shapely
from shapely.geometry import shape
from bauen import polyline, polys, lines
src, dest = sys.argv[1:3]; q = 0.005; o = (-180, -90)
def read(n): return shapefile.Reader(f"{src}/{n}.zip", encoding="utf-8", encodingErrors="replace")
def ring(l, t, least): return [[polyline(p.exterior.coords, o, q), *[polyline(i.coords, o, q) for i in p.interiors if shapely.Polygon(i).area > least]] for g in l for p in polys(shapely.make_valid(g).simplify(t)) if p.area > least]
land = ring([shape(s) for s in read("ne_50m_land").shapes()], 0.02, 0.0012)
lakes = ring([shape(r.shape) for r in read("ne_50m_lakes").shapeRecords() if r.record["scalerank"] <= 3], 0.02, 0.02)
border = [polyline(l.coords, o, q) for s in read("ne_50m_admin_0_boundary_lines_land").shapes() for l in lines(shape(s).simplify(0.03))]
rivers = [polyline(l.coords, o, q) for r in read("ne_50m_rivers_lake_centerlines").shapeRecords() if r.shape.points and r.record["scalerank"] <= 5 for l in lines(shape(r.shape).simplify(0.03)) if l.length > 1]
lands = sorted([[r["NAME_DE"], round(r["LABEL_Y"], 2), round(r["LABEL_X"], 2), int(r["LABELRANK"])] for r in read("ne_110m_admin_0_countries").records()], key=lambda x: x[3])
city = sorted([[r["NAME_DE"] or r["NAME"], round(r["LATITUDE"], 3), round(r["LONGITUDE"], 3), int(r["SCALERANK"]), int(r["POP_MAX"]), r["ISO_A2"]] for r in read("pp").records()], key=lambda x: (x[3], -x[4]))
json.dump({"q": q, "b": [-180, -90, 180, 90], "land": land, "lakes": lakes, "border": border, "rivers": rivers, "lands": lands, "cities": [c[:4] for c in city if c[3] <= 7]}, open(f"{dest}/welt.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump([c[:3] + [c[5]] for c in city if c[3] <= 8], open(f"{src}/staedte.json", "w"), ensure_ascii=False)
print(len(land), len(city), [sum(len(str(x)) for x in v) for v in (land, lakes, border, rivers, city)])
