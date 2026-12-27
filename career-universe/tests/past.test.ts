import { describe, expect, it } from "vitest";
import { Ctx } from "../server/engine/context.ts";
import { careerContext, contextMarkdown } from "../server/context-export.ts";
import { bookMarkdown } from "../server/book.ts";
import { handle } from "../server/routes.ts";
import { listCareers } from "../server/views.ts";
import { aggregate, outcome } from "../shared/stats.ts";
import type { CreateInput } from "../server/engine/create.ts";
import { player, setup } from "./helpers.ts";

/** Frei erfundene Laufbahn: zwei abgeschlossene Saisons und eine laufende mit Ergebnissen ohne eigene Werte. */
const base = { competition: "Alle Pflichtspiele", minutes: 0 };
const veteran: CreateInput = {
  ...player, game_date: "2028-10-20", contract_until: "2030-06-30", overall: 80, market_value: 60_000_000, start_money: 0,
  baseline: [
    { ...base, season_label: "2026/27", club_name: "Holstein Kiel", apps: 20, goals: 8, assists: 3, rating: 7.1, wins: 9, draws: 5, losses: 6, motm: 2 },
    { ...base, season_label: "2027/28", club_name: "FC Beispielstadt", apps: 40, goals: 21, assists: 6, rating: 7.4, wins: 22, draws: 8, losses: 10, motm: 6 },
    { ...base, season_label: "2028/29", club_name: "SC Freiburg", apps: 3, goals: 2, assists: 1, rating: 7.5, wins: 2, draws: 0, losses: 1, motm: 1, until: "2028-10-20" },
  ],
  past: {
    clubs: [{ name: "FC Beispielstadt", league: "2. Bundesliga" }],
    seasons: [{ start: "2026-07-01", end: "2027-06-30", club: "Holstein Kiel", league: "2. Bundesliga" }, { start: "2027-07-01", end: "2028-06-30", club: "FC Beispielstadt", league: "2. Bundesliga", final_rank: 2, notes: ["Der Aufstieg gelang am letzten Spieltag."] }],
    contracts: [{ club: "Holstein Kiel", start: "2026-07-01", end: "2027-06-30", wage: 5_000 }, { club: "FC Beispielstadt", start: "2027-07-01", end: "2029-06-30", ended: "2028-06-30", wage: 12_000 }],
    current_contract_start: "2028-07-01",
    values: [{ date: "2027-06-30", market_value: 4_000_000, overall: 70 }, { date: "2028-06-30", market_value: 15_000_000, overall: 76 }],
    awards: [{ kind: "title", name: "Testpokal", season: "2027/28" }, { kind: "personal", name: "Torschützenkönig", season: "2027/28", note: "21 Tore" }],
    results: [
      { date: "2028-08-01", competition: "Freundschaftsspiel", opponent: "Testgegner", gf: 0, ga: 4 },
      { date: "2028-08-20", competition: "DFB-Pokal", opponent: "Pokalgegner", gf: 1, ga: 1, pens: "4:3" },
      { date: "2028-09-02", competition: "Bundesliga", opponent: "RB Leipzig", venue: "A", gf: 2, ga: 1 }, { date: "2028-09-09", competition: "Bundesliga", opponent: "1. FC Köln", gf: 0, ga: 1 },
    ],
    fixtures: [{ date: "2028-10-25", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H" }, { date: "2028-11-02", competition: "DFB-Pokal", opponent: "FC St. Pauli" }],
    chronicle: [{ date: "2026-07-01", kind: "transfer", title: "Aus der Jugend zu den Profis", importance: 4 }],
    decisions: [{ date: "2028-06-30", area: "Transfer", title: "Verlängerung", choice: "Abgelehnt" }], people: [{ role: "teammate", name: "Konkurrent Eins" }],
    tasks: [{ title: "Kontostand eintragen", link: "finanzen" }],
    national: { coach: "Trainer Beispiel", callups: [{ window: "2028-06", date: "2028-06-01", result: "omitted", tournament: "Europameisterschaft" }] },
  },
};
const view = (w: ReturnType<typeof setup>, name: string) => handle(w.store, { pdf: async () => new Uint8Array() } as any, `/careers/${w.id}/view/${name}`) as Promise<any>;
const totals = (w: ReturnType<typeof setup>) => new Ctx(w.store, w.id) && careerContext(new Ctx(w.store, w.id)).karrierebilanz;

describe("Vorgeschichte übernehmen", () => {
  it("zählt Vorab-Werte und einzelne Ergebnisse nicht doppelt", () => {
    const w = setup(veteran), x = careerContext(new Ctx(w.store, w.id));
    expect(x.karrierebilanz).toMatchObject({ apps: 63, goals: 31, assists: 10, wins: 33, draws: 13, losses: 17, motm: 9, minutesKnown: false, goalsPer90: 0, minutesPerGoal: null });
    expect(x.saisonbilanz).toMatchObject({ apps: 3, wins: 2, draws: 0, losses: 1, gf: 3, ga: 3 }); expect(listCareers(w.store)[0]!.matches).toBe(63); // Testspiel zählt nicht mit
  });
  it("löst durch Vergangenes weder Meldungen noch Geldflüsse aus", () => {
    const w = setup(veteran), plain = setup({ ...veteran, past: undefined, baseline: [] });
    for (const t of ["news", "message", "txn", "transfer_interest"]) expect(w.one(`SELECT COUNT(*) n FROM ${t} WHERE career_id=?`)!.n, t).toBe(plain.one(`SELECT COUNT(*) n FROM ${t} WHERE career_id=?`)!.n);
    expect(w.one("SELECT market_value v FROM player_profile WHERE career_id=?")!.v).toBe(60_000_000);
    expect(w.all("SELECT status,approx FROM contract WHERE career_id=? ORDER BY start_date")).toEqual([{ status: "ended", approx: 1 }, { status: "ended", approx: 1 }, { status: "active", approx: 1 }].map((x) => expect.objectContaining(x)));
    expect(w.one("SELECT name, fictional FROM person WHERE career_id=? AND role='national_coach'")).toMatchObject({ name: "Trainer Beispiel", fictional: 0 });
  });
  it("lässt Unbekanntes offen statt es als Null oder neutral auszugeben", async () => {
    const w = setup(veteran), md = await view(w, "matchday"), cup = md.matches.find((m: any) => m.opponent === "Pokalgegner");
    expect(cup).toMatchObject({ venue: null, minutes: null, goals: null, rating: null }); expect(md.matches.find((m: any) => m.opponent === "FC St. Pauli").venue).toBeNull(); expect(md.matches.find((m: any) => m.opponent === "RB Leipzig").venue).toBe("A");
    expect(aggregate([cup], "player")).toMatchObject({ apps: 0, open: 1 }); expect(outcome({ gf: 1, ga: 1, pens: "4:3" })).toBe(1); expect(outcome({ gf: 1, ga: 1 })).toBe(0);
    expect((await view(w, "dashboard")).form).toBe(7.5); expect((await view(w, "transfers")).window.open).toBe(false);
    const s = await view(w, "season"); expect(s.preview.totals.apps).toBe(3);
    const ch = await view(w, "chronicle"); expect(ch.seasons.filter((x: any) => x.review)).toHaveLength(2); expect(ch.seasons.find((x: any) => x.label === "2027/28").review).toMatchObject({ rank: 2, earned: null, club: "FC Beispielstadt" });
    const text = bookMarkdown(new Ctx(w.store, w.id)) + contextMarkdown(new Ctx(w.store, w.id)); expect(text).toContain("Der Aufstieg gelang"); expect(text).not.toMatch(/undefined|NaN|null/);
  });
  it("nachgetragene Werte alter Spiele bewegen Marktwert und Summen nicht, neue Spiele schon", () => {
    const w = setup(veteran), m = w.one("SELECT * FROM match WHERE career_id=? AND opponent='RB Leipzig'")!, mv = () => w.one("SELECT market_value v FROM player_profile WHERE career_id=?")!.v;
    w.run("match.save", { id: m.id, date: m.date, competition: "Bundesliga", opponent: m.opponent, venue: "A", gf: 2, ga: 1, minutes: 90, goals: 2, rating: 9 });
    expect(mv()).toBe(60_000_000); expect(totals(w)).toMatchObject({ apps: 63, goals: 31 });
    w.run("time.to", { date: "2028-10-25" }); const n = w.one("SELECT * FROM match WHERE career_id=? AND opponent='FC Augsburg'")!, before = mv();
    w.run("match.save", { id: n.id, date: n.date, competition: "Bundesliga", opponent: n.opponent, venue: "H", gf: 3, ga: 0, minutes: 90, goals: 2, rating: 9 });
    expect(totals(w)).toMatchObject({ apps: 64, goals: 33, wins: 34 }); expect(mv()).toBeGreaterThan(before);
  });
  it("führt die Saison normal zu Ende und weist Widersprüche zurück", () => {
    const w = setup(veteran); w.run("time.to", { date: "2029-06-30" }); w.run("season.close", { final_rank: 5, titles: [], awards: [], next_start: "2029-07-01" });
    expect(w.all("SELECT label FROM season WHERE career_id=? ORDER BY start_date").map((x) => x.label)).toEqual(["2026/27", "2027/28", "2028/29", "2029/30"]);
    expect(() => setup({ ...veteran, past: { ...veteran.past, results: [{ date: "2028-12-01", competition: "Bundesliga", opponent: "Zukunft", gf: 1, ga: 0 }] } })).toThrow(/gespielten Teil/);
    expect(() => setup({ ...veteran, past: { ...veteran.past, awards: [{ kind: "title", name: "Pokal", season: "2020/21" }] } })).toThrow(/2020\/21/);
  });
});
