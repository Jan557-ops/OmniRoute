import { describe, expect, it } from "vitest";
import { aggregate, byCompetition } from "../shared/stats.ts";
import { view } from "../server/views.ts";
import { setup, type World } from "./helpers.ts";

const totals = { apps: 10, goals: 9, assists: 2, wins: 7, draws: 2, losses: 1, yellow: 1, motm: 4, rating: 8.1, parts: [{ competition: "Bundesliga", apps: 6, goals: 5, top: true }, { competition: "DFB-Pokal", apps: 3, goals: 3, top: true }] };
function played(): World { const w = setup(); w.run("time.to", { date: "2026-08-20" }); for (const [d, gf] of [["2026-08-08", 2], ["2026-08-15", 1]] as const) w.run("match.save", { date: d, competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf, ga: 0, minutes: 90, goals: gf, rating: 7 }); return w; }
const now = (w: World) => { const d = view(w.store, w.id, "statistics") as any, ms = d.matches.filter((m: any) => m.season === d.current); return { d, t: aggregate(ms, "player", d.baseline.filter((b: any) => b.season_label === d.current)) }; };

describe("Zahlen aus EA FC", () => {
  it("gelten statt der Summe, spätere Spiele kommen wieder dazu", () => {
    const w = played(); expect(now(w).t).toMatchObject({ apps: 2, goals: 3 }); w.run("season.numbers", totals); expect(now(w).t).toMatchObject({ apps: 10, goals: 9, assists: 2, wins: 7, draws: 2, losses: 1, rating: 8.1, motm: 4, partial: false });
    w.run("time.to", { date: "2026-08-22" }); w.run("match.save", { date: "2026-08-22", competition: "Bundesliga", opponent: "RB Leipzig", venue: "A", gf: 1, ga: 1, minutes: 90, goals: 1, rating: 8 }); expect(now(w).t).toMatchObject({ apps: 11, goals: 10, draws: 3 });
  });
  it("noch einmal eintragen ersetzt, nichts steht doppelt", () => {
    const w = played(); w.run("season.numbers", { ...totals, totw: 4 }); w.run("season.numbers", { ...totals, apps: 11, wins: 8, goals: 10, totw: 6, potm: 1 }); const { d, t } = now(w); expect(d.baseline.length).toBe(1); expect(t).toMatchObject({ apps: 11, goals: 10 });
    expect(d.awards.map((a: any) => a.name).sort()).toEqual(["Spieler des Monats", "Team of the Week (6×)", "Torschützenkönig Bundesliga", "Torschützenkönig DFB-Pokal"]); expect(d.awards.find((a: any) => a.name === "Torschützenkönig Bundesliga").note).toBe("5 Tore in 6 Einsätzen");
  });
  it("teilt nach Wettbewerben auf, der Rest bleibt sichtbar", () => {
    const w = played(); w.run("season.numbers", totals); const l = now(w).d.baseline.flatMap(byCompetition); expect(l.map((x: any) => [x.competition, x.apps, x.goals])).toEqual([["Bundesliga", 6, 5], ["DFB-Pokal", 3, 3], ["Weitere Pflichtspiele", 1, 1]]); expect(aggregate([], "player", [l[0]]).partial).toBe(true);
  });
  it("übernimmt Marktwert und Stärke, lehnt Unstimmiges ab", () => {
    const w = played(); w.run("season.numbers", { ...totals, market_value: 41_000_000, overall: 78 }); expect(w.one("SELECT market_value, overall, mv_source FROM player_profile WHERE career_id=?")).toMatchObject({ market_value: 41_000_000, overall: 78, mv_source: "ingame" });
    expect(() => w.run("season.numbers", { ...totals, wins: 9 })).toThrow(/ergeben zusammen 12/); expect(() => w.run("season.numbers", { ...totals, goals: 7 })).toThrow(/mehr Einsätze oder Tore/); expect(() => w.run("season.numbers", { ...totals, parts: [totals.parts[0]!, totals.parts[0]!].map((x) => ({ ...x, apps: 1, goals: 1 })) })).toThrow(/doppelt/);
  });
  it("geht auch für eine abgeschlossene Saison", () => {
    const w = played(); w.run("time.to", { date: "2027-07-01" }); w.run("season.close", { final_rank: 3, titles: ["Coupé de Test", "Coupe de Test"], awards: [], next_start: "2027-07-01" }); const { d } = now(w), old = d.seasons.find((s: any) => s.label !== d.current).label; w.run("season.numbers", { ...totals, season: old, totw: 2 });
    const x = now(w), t = aggregate(x.d.matches.filter((m: any) => m.season === old), "player", x.d.baseline.filter((b: any) => b.season_label === old)); expect(t).toMatchObject({ apps: 10, goals: 9 }); expect(x.t.apps).toBe(0); expect(x.d.awards.filter((a: any) => a.kind === "personal" && a.season === old).length).toBe(3);
    expect(d.awards.filter((a: any) => a.kind === "title").length).toBe(1); expect(() => w.run("season.numbers", { ...totals, season: "1999/00" })).toThrow(/gibt es hier nicht/);
  });
  it("mehrere Kanonen am selben Tag geben nur eine große Meldung", () => { const w = played(); w.run("season.numbers", totals); expect(w.store.all("SELECT text FROM alert WHERE career_id=? AND level=3 AND text LIKE '%Torschützenkönig%'", w.id).length).toBeLessThan(2); });
});
