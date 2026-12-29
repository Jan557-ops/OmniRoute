import { describe, expect, it } from "vitest";
import { contrast, KINDS, kindOf, LOOKS, lookFor, luminance, SURFACES, surfaces, weekGame } from "../shared/looks.ts";
import { FAR_CLUBS, FINALS, HOSTS } from "../server/data/grounds.ts";
import { goBack } from "../server/engine/goback.ts";
import { cityPlace, clubPlace } from "../server/engine/travel.ts";
import { matchLine } from "../server/engine/fixtures.ts";
import { Ctx } from "../server/engine/context.ts";
import { view } from "../server/views.ts";
import { setup, type World } from "./helpers.ts";

const travel = (w: World) => view(w.store, w.id, "travel") as any, shell = (w: World) => view(w.store, w.id, "shell") as any, day = (w: World) => shell(w).date as string;
const plan = (w: World, date: string, opponent: string, venue: string, x: object = {}) => w.run("match.plan", { date, competition: "Bundesliga", opponent, venue, ...x }).result as { id: string };
const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const stop = (w: World, city: string) => travel(w).stops.find((s: any) => s.city === city);

describe("Orte der Spiele", () => {
  it("kennt Vereine auch in anderer Schreibweise und rät nicht, wenn es mehrere sein könnten", () => {
    for (const [a, b] of [["Atletico Madrid", "Atlético Madrid"], ["Tottenham Hotspurs", "Tottenham Hotspur"], ["Athletic Bilbao", "Athletic Club"], ["Paris Fc", "Paris FC"], ["ES Troyes", "ESTAC Troyes"], ["Bodö/Glimt", "FK Bodø/Glimt"], ["Olympique Lyonnais", null], ["Manchester", null], ["Irgendwer 04", null]] as const) expect(clubPlace(a), a).toEqual(b && clubPlace(b));
    expect(clubPlace("Paris FC")).not.toEqual(clubPlace("Paris Saint-Germain")); expect(clubPlace("AS Monaco")!.land).toBe("Monaco");
  });
  it("jede Stadt und jeder Verein in den Listen liegt auf der Erde und jede Endspielstadt ist bekannt", () => {
    for (const [n, , land, lat, lon] of [...FAR_CLUBS, ...HOSTS]) { expect(land, n).toBeTruthy(); expect(Math.abs(lat) < 72 && Math.abs(lon) <= 180 && Number.isFinite(lat + lon), n).toBe(true); }
    for (const [, city] of FINALS) expect(cityPlace(city), city).toBeTruthy(); expect(cityPlace("Tokio")!.stadium).toBe("Nationalstadion"); expect(cityPlace("Quatschhausen")).toBeNull();
  });
});
describe("Reisen", () => {
  it("rechnet hin und zurück und zählt nur, wo man wirklich war", () => {
    const w = setup(), d = day(w), home = travel(w).home; expect(home.city).toBeTruthy();
    const a = plan(w, d, "FC Bayern München", home.club === "FC Bayern München" ? "H" : "A"), t = travel(w); expect(t.total.km).toBe(0); expect(t.legs.every((l: any) => !l.been)).toBe(true);
    w.run("match.save", { id: a.id, date: d, competition: "Bundesliga", opponent: "FC Bayern München", venue: "A", gf: 1, ga: 0, minutes: 90, goals: 1 });
    const u = travel(w), s = stop(w, "München"); expect(s.games[0]).toMatchObject({ been: true, status: "played", gf: 1 }); expect(u.total.km).toBeGreaterThan(2 * s.km - 3); expect(u.total.km).toBeLessThan(2 * s.km + 3); expect(u.total.far.city).toBe("München");
    w.run("match.save", { id: a.id, date: d, competition: "Bundesliga", opponent: "FC Bayern München", venue: "A", gf: 1, ga: 0, minutes: 0 }); expect(travel(w).total).toMatchObject({ km: 0, away: 0 });
  });
  it("Testspiele weit weg sind eine Tour und nicht drei Flüge nach Hause", () => {
    const w = setup(), d = day(w), f = { competition: "Freundschaftsspiel" };
    plan(w, add(d, 4), "Crystal Palace", "N", { ...f, city: "Tokio" }); const one = travel(w).seasons[0].ahead; plan(w, add(d, 7), "Arsenal FC", "N", { ...f, city: "Seoul" });
    const two = travel(w); expect(two.seasons[0].ahead).toBeLessThan(one + 2500); expect(two.legs).toHaveLength(3); expect(stop(w, "Tokio").land).toBe("Japan");
    expect(matchLine(new Ctx(w.store, w.id))).toContain("gegen Crystal Palace in Tokio");
  });
  it("ein unbekannter Ort bleibt offen, bis ihn jemand einträgt", () => {
    const w = setup(), d = day(w), x = plan(w, add(d, 3), "Irgendwer 04", "N", { competition: "Testcup", competition_type: "cup" }); expect(travel(w).open.map((o: any) => o.id)).toEqual([x.id]);
    expect(() => w.run("match.place", { id: x.id, city: "Quatschhausen" })).toThrow(/kenne ich nicht/); w.run("match.place", { id: x.id, city: "Doha", guess: true }); expect(travel(w).open).toEqual([]); expect(stop(w, "Doha").games[0].guess).toBe(true);
    // Wer nur das Datum ändert, behält den Ort. Wer den Platz ändert, nicht.
    const base = { id: x.id, date: add(d, 5), competition: "Testcup", opponent: "Irgendwer 04", round: null, derby: false, team: "club" }; w.run("match.update", { ...base, venue: "N" }); expect(stop(w, "Doha")).toBeTruthy(); w.run("match.update", { ...base, venue: "H", city: null }); expect(stop(w, "Doha")).toBeUndefined();
  });
  it("Pokalendspiele und vergebene Finals liegen von allein richtig", () => {
    const w = setup(), d = day(w), y = +d.slice(0, 4) + 1; plan(w, `${y}-05-20`, "RB Leipzig", "N", { competition: "DFB-Pokal", round: "Finale" }); expect(stop(w, "Berlin")).toBeTruthy();
  });
  it("offenes Heimrecht klärt das andere Ligaspiel", () => {
    const w = setup(), d = day(w), a = plan(w, add(d, 3), "FC St. Pauli", "N"), b = plan(w, add(d, 90), "FC St. Pauli", "H"); w.store.run("UPDATE match SET venue_open=1 WHERE id=?", a.id);
    expect(stop(w, "Hamburg").games[0]).toMatchObject({ venue: "A", deduced: true }); w.run("match.place", { id: a.id, venue: "A" }); expect(stop(w, "Hamburg").games[0]).toMatchObject({ venue: "A", deduced: false }); expect(b.id).toBeTruthy();
  });
  it("der Ort überlebt das Zurückgehen im Datum", () => {
    const w = setup(), d = day(w), x = plan(w, add(d, 12), "Arsenal FC", "N", { competition: "Freundschaftsspiel" }); w.run("time.to", { date: add(d, 4) }); w.run("match.place", { id: x.id, city: "Seoul" });
    goBack(w.store, w.id, add(d, 2)); expect(stop(w, "Seoul")).toBeTruthy();
  });
});
describe("Hintergründe", () => {
  it("jede Farbe bleibt so dunkel wie das Original, damit die Schrift lesbar ist", () => {
    for (const v of [...LOOKS.map((l) => l.id), "#ffffff", "#000000", "#ffe600", "#0000ff", "#ff00aa"]) { const s = surfaces(v); for (const k of Object.keys(SURFACES) as (keyof typeof SURFACES)[]) expect(luminance(s[k]), `${v} ${k}`).toBeLessThan(luminance(SURFACES[k]) * 1.12 + 0.001); expect(contrast("#8c9ba9", s.raised), v).toBeGreaterThan(4.5); expect(contrast("#b4c0cb", s.panel), v).toBeGreaterThan(7); }
    const [r, , b] = [1, 3, 5].map((i) => parseInt(surfaces("blau").panel.slice(i, i + 2), 16)) as [number, number, number]; expect(b).toBeGreaterThan(r + 30); expect(parseInt(surfaces("schwarz").pitch.slice(1, 3), 16)).toBeLessThan(14);
  });
  it("Wettbewerbe landen im richtigen Topf", () => { for (const [c, t, k] of [["Ligue 1", "league", "liga"], ["UEFA Champions League", "continental", "cl"], ["Champions League", "cup", "cl"], ["UEFA Supercup", "continental", "cl"], ["UEFA Europa League", "continental", "europa"], ["Coupe de France", "cup", "pokal"], ["Freundschaftsspiel", "friendly", "test"], ["Nations League", "international", "land"]] as const) expect(kindOf(c, t), c).toBe(k); });
  it("die Woche richtet sich nach dem nächsten Spiel", () => { const g = [{ date: "2030-01-09" }, { date: "2030-01-05" }]; expect(weekGame("2030-01-04", g)!.date).toBe("2030-01-05"); expect(weekGame("2030-01-06", g)!.date).toBe("2030-01-09"); expect(weekGame("2030-01-10", g)).toBeUndefined(); expect(weekGame("2029-12-20", g)).toBeUndefined(); });
  it("wechselt im Spielstand mit und lässt sich ändern", () => {
    const w = setup(), d = day(w); plan(w, add(d, 9), "FC St. Pauli", "H"); expect(shell(w).look).toEqual({ kind: "frei", value: "standard" }); plan(w, add(d, 2), "RB Leipzig", "N", { competition: "DFB-Pokal" }); expect(shell(w).look).toEqual({ kind: "pokal", value: "schwarz" });
    w.run("career.settings", { looks: { by: { pokal: "#331144" } } }); w.run("career.settings", { looks: { by: { liga: "rot" } } }); expect(shell(w).look.value).toBe("#331144"); expect((view(w.store, w.id, "settings") as any).career.looks.by).toEqual({ pokal: "#331144", liga: "rot" });
    w.run("career.settings", { looks: { mode: "fest", fest: "gruen" } }); expect(shell(w).look.value).toBe("gruen"); expect(() => w.run("career.settings", { looks: { fest: "lila" } })).toThrow(); expect(KINDS.map((k) => lookFor(null, k)).every((v) => LOOKS.some((l) => l.id === v))).toBe(true);
  });
});
describe("Auslosung", () => {
  const cl = (w: World, items: object[], x: object = {}) => w.run("draw.add", { competition: "UEFA Champions League", round: "Ligaphase", items, ...x }).result as { id: string };
  it("plant Spiele mit Datum, zeigt die Ziehung einmal von allein und redet erst danach darüber", () => {
    const w = setup(), d = day(w); w.run("person.save", { name: "Kim Probe", role: "friend", bio: "Kumpel" }); const news = () => w.one("SELECT COUNT(*) n FROM news WHERE career_id=? AND source_type='draw'")!.n;
    const { id } = cl(w, [{ opponent: "Real Madrid", venue: "H", date: add(d, 20) }, { opponent: "Celtic", venue: "A" }]), s = shell(w).draw; expect(s).toMatchObject({ id, look: "koenigsklasse", competition: "UEFA Champions League" }); expect(s.items.map((x: any) => [x.opponent, x.status])).toEqual([["Real Madrid", "planned"], ["Celtic", null]]); expect(news()).toBe(0);
    w.run("draw.seen", { id }); expect(shell(w).draw).toBeNull(); expect(news()).toBe(1); w.run("draw.seen", { id }); expect(news()).toBe(1); expect(w.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND source_type='draw'")!.n).toBe(1);
    // Auch Vereine aus kleineren Ligen haben in der Ziehung ihre Farben.
    const x = setup(); cl(x, [{ opponent: "SK Slavia Prag", venue: "H" }, { opponent: "Viking FK", venue: "H" }]); expect(shell(x).draw.items.map((i: any) => i.opp)).toMatchObject([{ short: "SLA", color1: expect.stringMatching(/^#[0-9a-f]{6}$/) }, { short: "VIK" }]);
    w.run("draw.date", { id, index: 1, date: add(d, 34) }); const m = view(w.store, w.id, "matchday") as any; expect(m.matches.filter((x: any) => x.comp === "UEFA Champions League").map((x: any) => [x.opponent, x.venue, x.round])).toEqual([["Celtic", "A", "Ligaphase"], ["Real Madrid", "H", "Ligaphase"]]);
    expect(() => w.run("draw.date", { id, index: 1, date: add(d, 35) })).toThrow(/steht schon/); w.run("time.day"); goBack(w.store, w.id, d); expect((view(w.store, w.id, "matchday") as any).draws).toHaveLength(1);
  });
  it("doppelte Gegner fallen auf, ein schon geplantes Spiel wird nicht doppelt angelegt, Löschen geht mit und ohne Spiele", () => {
    const w = setup(), d = day(w), n = () => w.one("SELECT COUNT(*) n FROM match WHERE career_id=?")!.n; expect(() => cl(w, [{ opponent: "Real Madrid", venue: "H" }, { opponent: "real madrid", venue: "H" }])).toThrow(/doppelt/);
    plan(w, add(d, 9), "Real Madrid", "H", { competition: "UEFA Champions League" }); const a = cl(w, [{ opponent: "Real Madrid", venue: "H", date: add(d, 9) }]); expect(n()).toBe(1); w.run("draw.remove", { id: a.id }); expect(n()).toBe(1);
    const b = cl(w, [{ opponent: "Celtic", venue: "H", date: add(d, 12), round: "Achtelfinale, Hinspiel" }, { opponent: "Celtic", venue: "A", date: add(d, 19), round: "Achtelfinale, Rückspiel" }], { round: "Achtelfinale" }); expect(n()).toBe(3); w.run("draw.remove", { id: b.id, games: true }); expect(n()).toBe(1); expect((view(w.store, w.id, "matchday") as any).draws).toEqual([]);
  });
});
