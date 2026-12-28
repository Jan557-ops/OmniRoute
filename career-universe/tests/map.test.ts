import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GROUNDS, REGIONS, TOWNS } from "../server/data/atlas.ts";
import { LEAGUES } from "../server/data/clubs.ts";
import { DESTS } from "../server/data/web.ts";
import { goBack } from "../server/engine/goback.ts";
import { regionAt, townOf } from "../server/engine/places.ts";
import { view } from "../server/views.ts";
import { decode, km, settle, toLat, toLon, mx, my, type Region } from "../src/atlas.ts";
import { setup, type World } from "./helpers.ts";

const map = (w: World) => view(w.store, w.id, "map") as any, pin = (w: World, k: string) => map(w).pins.find((p: any) => p.key === k), dir = new URL("../public/karte/", import.meta.url);
/** Alles erfunden, die Orte gibt es. */
function family(home = "Bremen und Oldenburg") {
  const w = setup(); w.run("career.settings", { home });
  const add = (name: string, role: string, bio: string) => { w.run("person.save", { name, role, bio }); return w.one("SELECT id FROM person WHERE career_id=? AND name=?", name)!.id as string; };
  return { w, dad: add("Olaf Muster", "family", "Vater"), pal: add("Kim Probe", "friend", "Kumpel"), love: add("Mika Beispiel", "family", "Freundin") };
}
describe("Kartendaten", () => {
  it("jedes Reiseziel und jeder Verein ist verortet, jede Datei gehört zu einem Ausschnitt", () => {
    expect(DESTS.filter((d) => !REGIONS[d.id]).map((d) => d.id)).toEqual([]);
    const clubs = LEAGUES.flatMap((l) => l.clubs.trim().split("\n").map((x) => x.split("|")[0]!.trim())); expect(clubs.filter((c) => !GROUNDS.some((g) => g[0] === c))).toEqual([]);
    for (const id of Object.keys(REGIONS)) expect(existsSync(new URL(`${id}.json`, dir)), id).toBe(true);
    expect(readdirSync(dir).filter((f) => f !== "welt.json" && !REGIONS[f.replace(".json", "")])).toEqual([]);
    for (const [club, , region, lat, lon] of GROUNDS) if (region) { const r = REGIONS[region]!; expect(km({ lat, lon }, { lat: r[1], lon: r[2] }), club).toBeLessThan(60); }
  });
  it("Reiseziele liegen beim Flughafen des Ziels und nicht auf einem anderen Kontinent", () => { for (const d of DESTS) { const r = REGIONS[d.id]!; expect(km(d, { lat: r[1], lon: r[2] }), d.id).toBeLessThan(330); } });
  it("Linien lassen sich wieder entpacken und Kacheln umrechnen", () => {
    expect(decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 1e-5, 0, 0).map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)])).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
    expect(toLat(my(52.4))).toBeCloseTo(52.4, 6); expect(toLon(mx(13.27))).toBeCloseTo(13.27, 6);
  });
  it("findet Orte auch mit Zusatz und nimmt bei gleichen Namen den nächsten", () => {
    expect(townOf("Zimmer in Bremen")?.name).toBe("Bremen"); expect(townOf("Hintertupfingen am Nirgendwo")).toBeNull(); expect(TOWNS.split("\n").length).toBeGreaterThan(5000);
    expect(regionAt(48.8566, 2.3522)).toBe("paris"); expect(regionAt(0, -30)).toBe("");
  });
});
describe("Karte", () => {
  it("zeigt Stadion, Zuhause, Leute in ihrer Heimat und Lokale in der Stadt", () => {
    const { w, love } = family(), m = map(w), p = (k: string) => m.pins.find((x: any) => x.key === k);
    expect(p("stadion").name).toBe("Europa-Park Stadion"); expect(p("stadion").around).toBeUndefined(); expect(p("wohnung").name).toBe("Eure Wohnung"); expect(p("wohnung").region).toBe(p("stadion").region);
    expect(p("eltern")).toMatchObject({ name: "Bei deinen Eltern", note: expect.stringMatching(/^\S+ und Olaf in Bremen$/) }); expect(p(`arbeit:${love}`)).toMatchObject({ name: "Mikas Arbeit", region: p("stadion").region });
    expect(m.pins.filter((x: any) => x.outing).length).toBeGreaterThan(15); for (const x of m.pins) { expect(x.name.length).toBeGreaterThan(1); expect(Math.abs(x.lat)).toBeLessThan(85); }
    expect(new Set(m.pins.map((x: any) => x.key)).size).toBe(m.pins.length); expect(map(w)).toEqual(m);
  });
  it("liest aus den Notizen, wo die Familie der Freundin wohnt", () => { const { w, love } = family(); w.run("career.settings", { home: "Bremen", notes: "Die Familie von Mika wohnt in Oldenburg." }); expect(pin(w, `familie:${love}`)).toMatchObject({ name: "Mikas Familie", note: "In Oldenburg" }); });
  it("ohne bekannte Heimat und ohne Verein stürzt nichts ab", () => { const { w } = family("Hintertupfingen"); expect(pin(w, "eltern")).toBeUndefined(); const x = setup(); x.store.run("UPDATE career SET club_id=NULL WHERE id=?", x.id); expect(map(x).pins.some((p: any) => p.key === "stadion")).toBe(false); });
  it("Hotels stehen an jedem Ziel, eine Buchung taucht auf", () => {
    const w = setup(); const m = map(w); for (const d of m.dests) expect(d.stays.length, d.id).toBeGreaterThan(2); expect(m.trips).toEqual([]);
    const s = m.dests.find((d: any) => d.id === "mallorca").stays[0]; expect(s.night).toBeGreaterThan(0); w.run("travel.flight", { site: "hardjet", dest: "mallorca", start: "2026-07-05", end: "2026-07-08", cabin: "holz", extras: [], people: [] });
    const t = map(w).trips[0]; expect(t).toMatchObject({ dest: "mallorca", stay: null }); w.run("travel.stay", { trip: t.id, stay: s.id }); expect(map(w).trips[0].stay).toMatchObject({ id: s.id, name: s.name });
  });
  it("eigene Orte lassen sich eintragen, verschieben, umbenennen und löschen", () => {
    const w = setup(), { id } = w.run("place.save", { name: "Alter Bolzplatz", lat: 53.08, lon: 8.8 }).result as any; expect(pin(w, id)).toMatchObject({ name: "Alter Bolzplatz", kind: "eigen" });
    w.run("place.save", { key: id, name: "Bolzplatz", note: "Hier fing alles an", kind: "freunde" }); expect(pin(w, id)).toMatchObject({ name: "Bolzplatz", note: "Hier fing alles an", kind: "freunde", lat: 53.08 });
    w.run("place.save", { key: id, name: "Bolzplatz", lat: 53.1, lon: 8.9 }); expect(pin(w, id).lat).toBe(53.1); w.run("place.remove", { key: id }); expect(pin(w, id)).toBeUndefined();
    expect(() => w.run("place.save", { name: "Ohne Punkt" })).toThrow(/Tipp zuerst/); expect(() => w.run("place.save", { key: "own:gibtsnicht", name: "Weg", lat: 1, lon: 1 })).toThrow(/nicht mehr/); expect(() => w.run("place.save", { name: "Halb", lat: 5 })).toThrow(); expect(() => w.run("place.save", { name: "Zu weit", lat: 95, lon: 1 })).toThrow();
  });
  it("feste Orte: verschieben, umbenennen, ausblenden, zurückholen", () => {
    const { w } = family(); w.run("place.save", { key: "wohnung", name: "Unsere Bude", lat: 48, lon: 7.85 }); expect(pin(w, "wohnung")).toMatchObject({ name: "Unsere Bude", lat: 48, moved: true, kind: "wohnung" }); expect(pin(w, "wohnung").around).toBeUndefined();
    w.run("place.reset", { key: "wohnung" }); expect(pin(w, "wohnung").name).toBe("Eure Wohnung"); w.run("place.save", { key: "eltern", name: "Zuhause" }); expect(pin(w, "eltern")).toMatchObject({ name: "Zuhause" }); expect(pin(w, "eltern").around).toBeTruthy();
    w.run("place.remove", { key: "eltern" }); expect(pin(w, "eltern")).toBeUndefined(); expect(map(w).hidden).toBe(1); w.run("place.reset", {}); expect(pin(w, "eltern").name).toBe("Zuhause");
  });
  it("eigene Orte überstehen das Zurückgehen im Datum", () => { const w = setup(); w.run("time.to", { date: "2026-07-10" }); const { id } = w.run("place.save", { name: "Lieblingsbank", lat: 48, lon: 7.8 }).result as any; w.run("time.to", { date: "2026-07-12" }); goBack(w.store, w.id, "2026-07-05"); expect(pin(w, id)?.name).toBe("Lieblingsbank"); });
  it("ausgedachte Orte liegen an einer Straße im Umkreis und bleiben, wo sie sind", () => {
    const f = JSON.parse(readFileSync(new URL("berlin.json", dir), "utf8")), streets = f.roads.e.flatMap((l: string) => decode(l, f.q, f.b[0], f.b[1])), r = { f, streets, coast: [] } as unknown as Region, at = { lat: 52.4, lon: 13.4 };
    for (let s = 1; s < 40; s++) { const x = settle(r, at, [1, 4], s * 7919); expect(km(at, x)).toBeGreaterThan(0.99); expect(km(at, x)).toBeLessThan(4.01); expect(settle(r, at, [1, 4], s * 7919)).toEqual(x); }
  });
});
