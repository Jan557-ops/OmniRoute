import { describe, expect, it } from "vitest";
import { NATIONS } from "../shared/constants.ts";
import { parseRoster } from "../shared/roster.ts";
import { chatTurn } from "../server/chat-voice.ts";
import { LEAGUES } from "../server/data/clubs.ts";
import { KITS } from "../server/data/kits.ts";
import { aggregate } from "../shared/stats.ts";
import { SCHEDULES } from "../server/data/schedules.ts";
import { SMALLTALK } from "../server/data/smalltalk.ts";
import { Ctx } from "../server/engine/context.ts";
import { freeText } from "../server/engine/chat.ts";
import { sideOf } from "../server/engine/jerseys.ts";
import { closeMates } from "../server/engine/team.ts";
import { JOKE, JOKED } from "../server/engine/voices.ts";
import { view } from "../server/views.ts";
import { player, setup, type World } from "./helpers.ts";

const V = (w: World, n: string): any => view(w.store, w.id, n), ctx = (w: World) => new Ctx(w.store, w.id);
const union = () => setup({ ...player, club: { name: "1. FC Union Berlin", league: "Bundesliga" } } as any);
const next = (w: World) => w.run("season.close", { final_rank: 9, titles: [], awards: [], next_start: "2027-07-01" });

describe("Heim- und Auswärtstrikots", () => {
  it("jeder Verein und jede Nation hat zwei unterscheidbare Trikots", () => {
    for (const n of [...LEAGUES.flatMap((l) => l.clubs.trim().split("\n").map((c) => c.split("|")[0]!.trim())), ...NATIONS.map((n) => `#${n}`)]) { const k = KITS.get(n); expect(k, n).toBeTruthy(); expect(JSON.stringify(k!.home), n).not.toBe(JSON.stringify(k!.away)); for (const s of [k!.home, k!.away]) for (const c of [s.color1, s.color2, s.sleeve, s.trim]) expect(c, n).toMatch(/^#[0-9a-f]{6}$/i); }
  });
  it("wer zu Hause spielt, trägt Heim", () => { expect(sideOf("H", "own")).toBe("home"); expect(sideOf("H", "swap")).toBe("away"); expect(sideOf("A", "swap")).toBe("home"); expect(sideOf("A", "own")).toBe("away"); });
  it("die Wahl wird gespeichert, lässt sich ändern und ändert den Preis nicht", () => {
    const w = setup(); w.run("time.to", { date: "2026-09-10" }); w.run("match.save", { date: "2026-09-05", competition: "Bundesliga", opponent: "Borussia Dortmund", venue: "H", gf: 1, ga: 0, minutes: 90, goals: 1, assists: 0 });
    const m = V(w, "cabinet").open[0]; expect(m.kits.swap.guess).toBe("away"); w.run("jersey.take", { match_id: m.id, kind: "swap", kit: "home" }); let j = V(w, "cabinet").jerseys[0]; expect(j.kit).toBe("home"); expect(j).toMatchObject(KITS.get("Borussia Dortmund")!.home);
    w.run("jersey.label", { id: j.id, who: "Wer Anders", number: 8, kit: "away" }); j = V(w, "cabinet").jerseys[0]; expect(j).toMatchObject({ kit: "away", who: "Wer Anders", number: 8 }); expect(j.price).toBe(m.swap); w.store.close();
  });
});

describe("Echter Spielplan und frühere Saisons", () => {
  it("der Spielplan ist vollständig: 34 Ligaspiele, 17 daheim, jeder Gegner zweimal", () => {
    for (const s of SCHEDULES) { const l = s.games.filter((g) => g.competition === "Bundesliga"); expect(l).toHaveLength(34); expect(l.filter((g) => g.venue === "H")).toHaveLength(17); const opp = new Map<string, string[]>(); for (const g of l) opp.set(g.opponent, [...(opp.get(g.opponent) ?? []), g.venue]); expect(opp.size).toBe(17); for (const [n, v] of opp) { expect([...v].sort(), n).toEqual(["A", "H"]); expect(KITS.has(n), n).toBe(true); } expect(new Set(s.games.map((g) => g.date)).size).toBe(s.games.length); }
  });
  it("lädt in eine alte Saison ohne Nebenwirkung, genau einmal, und erlaubt Trikottausch ohne Ergebnis", () => {
    const w = union(); w.run("time.to", { date: "2027-06-20" }); next(w); const s = V(w, "matchday").seasons.find((x: any) => !x.now); expect(s.club).toBe("1. FC Union Berlin"); expect(s.plan.games).toBe(36);
    const count = (t: string) => w.one(`SELECT COUNT(*) n FROM ${t} WHERE career_id=?`)!.n;
    w.run("schedule.load", { season_id: s.id }); const after = V(w, "matchday"), a = after.seasons.find((x: any) => x.id === s.id); expect(a.matches).toHaveLength(36); expect(a.plan).toBeNull(); expect(after.matches).toHaveLength(0); expect(V(w, "dashboard").overdue).toHaveLength(0);
    expect(w.one("SELECT COUNT(*) n FROM match WHERE career_id=? AND gf IS NOT NULL")!.n, "keine erfundenen Ergebnisse").toBe(0); try { w.run("schedule.load", { season_id: s.id }); } catch { /* schon da */ } expect(count("match")).toBe(36);
    const open = V(w, "cabinet").open.find((x: any) => x.opponent === "FC Bayern München"); expect(open.gf).toBeNull(); w.run("jersey.take", { match_id: open.id, kind: "swap", kit: "away" }); const j = V(w, "cabinet").jerseys[0]; expect(j.game.gf).toBeNull(); expect(j.kit).toBe("away");
    w.run("match.save", { id: open.id, date: open.date, competition: "Bundesliga", opponent: open.opponent, venue: open.venue, gf: 2, ga: 2, minutes: 90, goals: 1, assists: 0 });
    expect(V(w, "cabinet").jerseys[0].game).toMatchObject({ gf: 2, ga: 2 }); w.store.close();
  });
  it("Nachträge in alten Saisons bringen weder Nachrichten noch Geld noch Aufgaben", () => {
    const w = union(); w.run("time.to", { date: "2027-06-20" }); next(w); const s = V(w, "matchday").seasons.find((x: any) => !x.now), n = () => ["news", "txn", "message", "task", "social_post"].map((t) => w.one(`SELECT COUNT(*) n FROM ${t} WHERE career_id=?`)!.n), b = n();
    w.run("schedule.load", { season_id: s.id }); expect(n()).toEqual(b); const m = V(w, "matchday").seasons.find((x: any) => x.id === s.id).matches[0]; w.run("match.save", { id: m.id, date: m.date, competition: m.comp, opponent: m.opponent, venue: m.venue, gf: 3, ga: 0, minutes: 90, goals: 3, assists: 0 }); expect(n()).toEqual(b);
    w.store.close();
  });
  it("ausgedachte Ergebnisse zählen nirgends, bis sie jemand bestätigt", () => {
    const w = union(); w.run("baseline.save", { rows: [{ season_label: "2026/27", club_name: "1. FC Union Berlin", competition: "Alle Pflichtspiele", apps: 30, goals: 12, assists: 3, wins: 12, draws: 8, losses: 10 }] }); w.run("time.to", { date: "2027-06-20" }); next(w);
    const s = V(w, "matchday").seasons.find((x: any) => !x.now), row = { competition: "Bundesliga", venue: "H", minutes: 90, assists: 0 }, stat = () => { const d = V(w, "statistics"); return aggregate(d.matches, "player", d.baseline); }, was = stat(), news = () => w.one("SELECT COUNT(*) n FROM news WHERE career_id=?")!.n, n = news();
    w.run("import.commit", { kind: "matches", rows: [{ ...row, date: "2026-08-29", opponent: "Eintracht Frankfurt", gf: 9, ga: 0, goals: 5, made_up: true }, { ...row, date: "2026-09-11", opponent: "FC Schalke 04", gf: 2, ga: 1, goals: 1 }] });
    const l = V(w, "matchday").seasons.find((x: any) => x.id === s.id).matches, fake = l.find((m: any) => m.gf === 9); expect(l.map((m: any) => m.info_class).sort()).toEqual(["confirmed", "simulated"]); expect(news()).toBe(n);
    expect(stat()).toMatchObject({ apps: was.apps, goals: was.goals, wins: was.wins }); expect(V(w, "statistics").matches).toHaveLength(1); expect(JSON.stringify(V(w, "chronicle").records)).not.toContain("9:0"); expect(V(w, "cabinet").open.find((m: any) => m.id === fake.id).made).toBe(true);
    w.run("match.save", { ...row, id: fake.id, date: fake.date, opponent: fake.opponent, gf: 3, ga: 0, goals: 2 }); expect(V(w, "statistics").matches).toHaveLength(2); expect(stat()).toMatchObject({ apps: was.apps, goals: was.goals });
    expect(() => w.run("match.save", { ...row, date: V(w, "matchday").date, opponent: "SC Freiburg", gf: 1, ga: 0, made_up: true })).toThrow(/frühere/); w.store.close();
  });
  it("lehnt Spiele außerhalb jeder Saison ab", () => {
    const w = union();
    expect(() => w.run("match.save", { date: "2019-01-01", competition: "Bundesliga", opponent: "SC Freiburg", venue: "H", gf: 1, ga: 0 })).toThrow(/Saison/); w.store.close();
  });
});

const LIST = "Startelf\nMax Beispiel TW 84\nTom Muster, IV, 82, #5\n- Ali Probe ZM 80\nBank: Leo Test ST 79 #19\nJan-Ole d’Exempel RV 75\nReserve\nKarl Übung GK 66";
describe("Mannschaft", () => {
  it("liest getippte Listen", () => {
    const l = parseRoster(LIST); expect(l).toHaveLength(6); expect(l[0]).toEqual({ name: "Max Beispiel", position: "TW", overall: 84, lineup: "start" }); expect(l[1]).toEqual({ name: "Tom Muster", position: "IV", overall: 82, shirt_number: 5, lineup: "start" }); expect(l[3]).toMatchObject({ name: "Leo Test", lineup: "bench", shirt_number: 19 }); expect(l[4]!.name).toBe("Jan-Ole d’Exempel"); expect(l[5]).toMatchObject({ position: "TW", lineup: "reserve" });
    expect(parseRoster("Bank: Max Eins 80, Tim Zwei 78").map((r) => r.name)).toEqual(["Max Eins", "Tim Zwei"]); expect(parseRoster("Startelf:\n\n")).toEqual([]); expect(parseRoster("Marco Bankowski IV 70")[0]).toMatchObject({ name: "Marco Bankowski", position: "IV" });
  });
  it("aktualisiert statt zu verdoppeln, erfindet nichts und behält die Beziehung", () => {
    const w = setup(), n0 = V(w, "team").players.length; expect(w.run("team.add", { rows: parseRoster(LIST) })).toMatchObject({ result: { added: 6, updated: 0 } }); const tom = V(w, "team").players.find((p: any) => p.name === "Tom Muster"); expect(tom).toMatchObject({ position: "IV", overall: 82, shirt_number: 5, lineup: "start", age: null, nationality: null, trust: expect.any(Number) });
    w.run("team.add", { rows: [{ name: "T. Muster", overall: 83 }, { name: "Muster", lineup: "bench" }] }); const l = V(w, "team").players; expect(l).toHaveLength(n0 + 6); expect(l.find((p: any) => p.id === tom.id)).toMatchObject({ name: "Tom Muster", overall: 83, position: "IV", shirt_number: 5, lineup: "bench" });
    w.run("team.add", { rows: [{ name: "Ben Muster" }] }); expect(V(w, "team").players).toHaveLength(n0 + 7); expect(() => w.run("team.save", { id: tom.id, name: "Ben Muster" })).toThrow(/schon/); expect(w.one("SELECT COUNT(*) n FROM person WHERE career_id=? AND role='squad'")!.n).toBe(0); w.store.close();
  });
  it("Startelf hat höchstens elf, Einteilen nach Rating passt, Abgang räumt auf", () => {
    const w = setup(), pos = ["TW", "TW", "IV", "IV", "LV", "RV", "IV", "ZM", "ZM", "ZDM", "ZOM", "LF", "RF", "ST", "ST", "IV", "ZM", "RV", "LV", "ZM", "ST", "TW", "IV", "ZM"]; expect(() => w.run("team.sort")).toThrow(/elf/);
    w.run("team.add", { rows: pos.map((position, i) => ({ name: `Spieler ${String.fromCharCode(65 + i)}test`, position, overall: 90 - i })) }); w.run("team.sort"); const l = V(w, "team").players, at = (k: string) => l.filter((p: any) => p.lineup === k); expect(at("start")).toHaveLength(11); expect(at("start").filter((p: any) => p.position === "TW")).toHaveLength(1); expect(at("bench")).toHaveLength(9); expect(at("bench").some((p: any) => p.position === "TW")).toBe(true); expect(at("reserve").length).toBeGreaterThan(3);
    const r = at("reserve")[0]; expect(() => w.run("team.place", { id: r.id, lineup: "start" })).toThrow(/elf/); w.run("team.place", { id: at("start")[3].id, lineup: null }); w.run("team.place", { id: r.id, lineup: "start" }); w.run("team.leave", { id: r.id }); expect(V(w, "team").players.some((p: any) => p.id === r.id)).toBe(false); expect(w.one("SELECT * FROM person WHERE career_id=? AND id=?", r.id)).toMatchObject({ role: "former", lineup: null, active: 1 });
    expect(closeMates(ctx(w)).size).toBe(6); const ids = new Set(l.filter((p: any) => !p.me).map((p: any) => p.id)); let max = 0; for (let i = 0; i < 25; i++) { w.run("time.day"); max = Math.max(max, w.all("SELECT person_id FROM message WHERE career_id=? AND direction='in' AND date=?", ctx(w).date).filter((m) => ids.has(m.person_id)).length); } expect(max, "keine Flut im Handy").toBeLessThan(5); w.store.close();
  });
  it("Import mit Platz landet in der Mannschaft", () => {
    const w = setup(); w.run("import.commit", { kind: "squad", rows: [{ name: "Foto Eins", position: "TW", overall: 80, lineup: "Ersatzbank" }, { name: "Foto Zwei", position: "ST", overall: 81, lineup: "Startelf" }] }); const l = V(w, "team").players; expect(l.find((p: any) => p.name === "Foto Eins")).toMatchObject({ lineup: "bench", overall: 80 }); expect(l.find((p: any) => p.name === "Foto Zwei").lineup).toBe("start"); w.store.close();
  });
});

describe("Wortwitze", () => {
  it("Muster treffen Witze, keine normalen Sätze", () => {
    for (const t of ["Treffen sich zwei Pilze", "kennst du den schon", "ich bin gut in form sagt der Kuchen", "Was macht ein Clown im Büro? Faxen", "Flachwitz incoming"]) expect(JOKE.test(t), t).toBe(true);
    for (const t of ["Was macht die Schulter?", "Hab heute Training", "Was ist das für ein Lied?", "Bin gleich da", "Was sagt der Trainer?"]) expect(JOKE.test(t), t).toBe(false);
  });
  it("die Freundin kontert, bleibt aber jugendfrei", () => {
    const w = setup(); w.run("person.save", { name: "Mara Test", role: "family", bio: "Freundin seit 2025" }); const c = ctx(w), id = w.one("SELECT id FROM person WHERE career_id=? AND name='Mara Test'")!.id, p = { ...c.get("person", id), ...c.relation(id), id } as any, t = chatTurn(c, p, "na", ""); expect(t.system).toMatch(/Wortspiel/); expect(t.system).toMatch(/frech/); expect(t.system).toMatch(/nichts Sexuelles, keine Anspielungen, auch nicht auf Nachfrage/); expect(t.system.indexOf("Bleib immer jugendfrei")).toBeGreaterThan(t.system.indexOf("Wortspiel"));
    const a = freeText(c, id, "Treffen sich zwei Pilze"), b = freeText(c, id, "Noch ein Flachwitz: Was macht ein Clown im Büro? Faxen"); expect(JOKED.near).toContain(a); expect(JOKED.near).toContain(b); expect(a).not.toBe(b); expect(JSON.stringify(SMALLTALK)).not.toMatch(/\bsex|nackt|\bgv\b/i); w.store.close();
  });
});
