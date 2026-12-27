import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { ownRow } from "../shared/table.ts";
import { chatTurn } from "../server/chat-voice.ts";
import { AWARDED, CHAMPION, COUNTDOWN, CUPWIN, FINALDAY, FINALEVE, FINALHEARD, FINALNEWS, PRAISED } from "../server/data/honours.ts";
import { fitsFar } from "../server/data/far.ts";
import { Ctx } from "../server/engine/context.ts";
import { claimIn } from "../server/engine/honours.ts";
import { voiceOf } from "../server/engine/voices.ts";
import { VIEWS } from "../server/views.ts";
import { player, setup, type World } from "./helpers.ts";

const ctx = (w: World) => new Ctx(w.store, w.id), today = (w: World) => ctx(w).date, day = (w: World, n: number) => addDays(today(w), n);
const start = (seed = "meister", date = "2027-05-18") => {
  const w = setup({ ...player, seed, game_date: "2027-05-08" });
  for (const [name, role, bio] of [["Kim Muster", "family", "Freundin seit 2025"], ["Mara Muster", "family", "Mutter"], ["Tom Muster", "family", "Bruder"], ["Ole Beispiel", "friend", "Kumpel seit der Schule"], ["Ida Beispiel", "friend", "Freundin aus der Jugend"], ["Max Mitspieler", "teammate", null], ["Leo Mitspieler", "teammate", null]] as const) w.run("person.save", { name, role, bio });
  if (date > today(w)) w.run("time.to", { date }); return w;
};
const row = (team: string, rank: number, points: number, played = 34) => ({ team, rank, played, points });
const table = (w: World, rows: ReturnType<typeof row>[]) => w.run("standing.save", { competition_id: ctx(w).season.league_id, rows });
const DONE = [row("SC Freiburg", 1, 78), row("FC Bayern München", 2, 72), row("Borussia Dortmund", 3, 66)];
const said = (w: World, from: string) => w.all("SELECT m.text, m.date, m.person_id, m.source_type, m.source_id, m.options_json, p.name, p.role FROM message m JOIN person p ON p.id=m.person_id WHERE m.career_id=? AND m.direction='in' AND m.channel='chat' AND m.date>=? ORDER BY m.rowid", from);
const titles = (w: World) => w.all("SELECT * FROM award WHERE career_id=? AND kind='title'").map((x) => x.name);
const claims = (w: World) => (VIEWS.shell!(ctx(w)) as any).claims as any[];
const person = (w: World, name: string) => w.one("SELECT * FROM person WHERE career_id=? AND name=?", name)!;
const free = (w: World, name: string, text: string) => w.run("chat.free", { person_id: person(w, name).id, text });
const plan = (w: World, n: number, o = {}) => w.run("match.plan", { date: day(w, n), competition: "UEFA Champions League", competition_type: "continental", opponent: "Sporting CP", venue: "H", venue_open: true, round: "Finale", ...o });

describe("Meister", () => {
  it("erkennt die Meisterschaft aus der eingetragenen Tabelle", () => { const w = start(); table(w, DONE); expect(titles(w)).toEqual(["Bundesliga"]); });
  it("findet den eigenen Verein auch unter seiner Kurzform", () => {
    expect(ownRow([row("Monaco", 2, 72), row("PSG", 1, 78)], { name: "Paris Saint-Germain", short: "PSG" })?.rank).toBe(1);
    expect(ownRow([row("Freiburg", 1, 78), row("Bayern", 2, 72)], { name: "SC Freiburg", short: "SCF" })?.rank).toBe(1);
    expect(ownRow([row("Manchester City", 1, 78), row("Man Utd", 2, 72)], { name: "Manchester United", short: "MUN" })).toBeUndefined();
  });
  it("wartet, solange es noch schiefgehen kann", () => {
    const w = start(); table(w, [row("SC Freiburg", 1, 74, 33), row("FC Bayern München", 2, 71, 33)]); expect(titles(w)).toEqual([]);
    table(w, [row("SC Freiburg", 1, 75, 33), row("FC Bayern München", 2, 71, 33)]); expect(titles(w)).toEqual(["Bundesliga"]);
  });
  it("trägt nichts ein, wenn du Zweiter bist oder die Tabelle leer ist", () => {
    const w = start(); table(w, [row("FC Bayern München", 1, 78), row("SC Freiburg", 2, 72)]); expect(titles(w)).toEqual([]); table(w, []); w.run("time.day"); expect(titles(w)).toEqual([]);
  });
  it("nimmt den Titel zurück, wenn du die Tabelle berichtigst, und trägt ihn nie doppelt ein", () => {
    const w = start(); table(w, DONE); table(w, DONE); w.run("time.day"); expect(titles(w)).toHaveLength(1);
    table(w, [row("FC Bayern München", 1, 80), row("SC Freiburg", 2, 78)]); expect(titles(w)).toEqual([]);
    expect(w.all("SELECT id FROM message WHERE career_id=? AND source_type='award'")).toEqual([]);
  });
  it("lässt einen von Hand entfernten Titel weg", () => { const w = start(); table(w, DONE); w.run("award.remove", { id: w.one("SELECT id FROM award WHERE career_id=? AND kind='title'")!.id }); w.run("time.day"); expect(titles(w)).toEqual([]); });
  it("holt es am nächsten Tag nach, wenn die Tabelle schon vorher da war", () => {
    const w = start(), c = ctx(w); for (const r of DONE) c.add("standing", { ...r, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, season_id: c.season.id, competition_id: c.season.league_id, updated: c.date });
    expect(claims(w)[0]).toMatchObject({ kind: "title", name: "Bundesliga" }); w.run("time.day"); expect(titles(w)).toEqual(["Bundesliga"]); expect(claims(w)).toEqual([]);
  });
});

describe("Was du erzählst", () => {
  it("versteht, was gemeint ist, und fällt nicht auf Fragen und Wünsche rein", () => {
    const kind = (t: string) => claimIn(t)?.key ?? null;
    for (const t of ["Wir sind Meister !!!!", "CAMPEONES!!!", "MEISTER!!! 🏆", "Bin deutscher Meister"]) expect(kind(t), t).toBe("league");
    for (const t of ["PLAYER OF THE SAISON ! Glad to be :)", "Ich bin Spieler der Saison", "Player of the season 🙏"]) expect(kind(t), t).toBe("season");
    expect(kind("Bin Torschützenkönig geworden")).toBe("scorer");
    for (const t of ["Werden wir Meister?", "Ich will Meister werden", "Noch nicht Meister", "Wenn wir Meister sind, feiern wir", "Wer wird Spieler der Saison?", "Morgen Champions League", "Du bist mein Spieler der Saison", "Fast Meister", "Hoffentlich Spieler der Saison", "Wir sind nicht Meister geworden", "Bayern ist Meister", "Meisterhaft gekocht"]) expect(kind(t), t).toBeNull();
  });
  it("fragt nach einem Beitrag einmal nach und speichert nichts von allein", () => {
    const w = start(); w.run("social.post", { text: "PLAYER OF THE SAISON ! Glad to be :)", kind: "personal" });
    expect(claims(w)).toMatchObject([{ kind: "personal", name: "Spieler der Saison" }]); expect(w.all("SELECT * FROM award WHERE career_id=?")).toEqual([]);
    w.run("award.add", { kind: "personal", name: "Spieler der Saison", date: claims(w)[0].date }); expect(claims(w)).toEqual([]);
  });
  it("glaubt dir, wenn die Tabelle alt ist, aber nicht gegen eine fertige", () => {
    const w = start(), rest = (played: number) => Array.from({ length: 16 }, (_x, i) => row(`Verein ${i + 3}`, i + 3, 40 - i, played)); free(w, "Ole Beispiel", "Wir sind Meister");
    table(w, [row("FC Bayern München", 1, 45, 19), row("SC Freiburg", 2, 43, 19), ...rest(19)]); expect(claims(w)).toHaveLength(1);
    table(w, [row("FC Bayern München", 1, 80), row("SC Freiburg", 2, 78), ...rest(34)]); expect(claims(w)).toEqual([]);
  });
  it("lässt sich wegklicken", () => { const w = start(); free(w, "Ole Beispiel", "Wir sind Meister"); const [c] = claims(w); expect(c).toMatchObject({ kind: "title", name: "Bundesliga" }); w.run("claim.drop", { key: c.key }); expect(claims(w)).toEqual([]); });
  it("antwortet auch ohne Claude passend auf den Titel", () => { const w = start(); free(w, "Ole Beispiel", "Wir sind Meister!!!"); const all = Object.values(PRAISED).flat(); expect(all).toContain(said(w, today(w)).at(-1)!.text); });
});

describe("Alle gratulieren", () => {
  const cheers = (w: World, name: string) => { const a = w.one("SELECT id FROM award WHERE career_id=? AND name=?", name)!; return w.all("SELECT m.text, m.date, m.person_id, p.name, p.role FROM message m JOIN person p ON p.id=m.person_id WHERE m.career_id=? AND m.direction='in' AND m.source_type='award' AND m.source_id=? ORDER BY m.rowid", a.id); };
  it("schreibt sofort und in den Tagen danach, jede Person nur einmal", () => {
    const w = start(); table(w, DONE); const now = cheers(w, "Bundesliga"); expect(now.length).toBeGreaterThanOrEqual(3); expect(now.some((m) => m.role === "coach")).toBe(true);
    for (let i = 0; i < 9; i++) w.run("time.day"); const l = cheers(w, "Bundesliga"); expect(l.length).toBeGreaterThanOrEqual(7); expect(new Set(l.map((m) => m.person_id)).size).toBe(l.length); expect(new Set(l.map((m) => m.text)).size).toBe(l.length);
    for (const d of new Set(l.map((m) => m.date))) expect(l.filter((m) => m.date === d).length).toBeLessThanOrEqual(5);
  });
  it("meldet sich auch zum Spieler der Saison, mit Verein und Netz", () => {
    const w = start(); w.run("award.add", { kind: "personal", name: "Spieler der Saison" }); expect(cheers(w, "Spieler der Saison").length).toBeGreaterThanOrEqual(3);
    const posts = w.all("SELECT kind, text, thread_json FROM social_post WHERE career_id=? AND source_type='award'"); expect(posts.map((p) => p.kind)).toEqual(expect.arrayContaining(["club", "media", "fan"])); expect(posts.every((p) => !/\{\w+\}/.test(p.text + JSON.stringify(p.thread)))).toBe(true);
  });
  it("lässt aus, wer es schon von dir weiß", () => {
    const w = start(); free(w, "Kim Muster", "Wir sind Meister !!!!"); table(w, DONE); for (let i = 0; i < 9; i++) w.run("time.day");
    expect(cheers(w, "Bundesliga").map((m) => m.name)).not.toContain("Kim Muster");
  });
  it("macht um kleine und alte Auszeichnungen keinen Wirbel", () => {
    const w = start(); w.run("award.add", { kind: "personal", name: "Team der Woche" }); expect(cheers(w, "Team der Woche").length).toBeLessThanOrEqual(1);
    w.run("award.add", { kind: "title", name: "DFB-Pokal", date: day(w, -90) }); w.run("time.day"); expect(cheers(w, "DFB-Pokal")).toEqual([]);
  });
  it("nach einem gewonnenen Finale kommt nicht alles doppelt", () => {
    const w = start(); plan(w, 1); w.run("time.day"); const m = w.one("SELECT * FROM match WHERE career_id=? AND round='Finale'")!;
    w.run("match.save", { id: m.id, date: m.date, competition: "UEFA Champions League", competition_type: "continental", opponent: "Sporting CP", venue: "H", round: "Finale", gf: 2, ga: 1, minutes: 90, started: true });
    const d = today(w), l = said(w, d).filter((x) => x.source_type === "match" || x.source_type === "award"); expect(new Set(l.map((x) => x.person_id)).size).toBe(l.length);
    for (let i = 0; i < 6; i++) w.run("time.day"); const all = said(w, d).filter((x) => x.source_type === "match" || x.source_type === "award"); expect(new Set(all.map((x) => x.person_id)).size).toBe(all.length);
  });
});

describe("Vor dem Finale", () => {
  const about = (w: World, from: string) => said(w, from).filter((m) => m.source_type === "fixture");
  it("reden die Leute schon Tage vorher darüber", () => {
    const w = start(), d = today(w); plan(w, 7); const now = about(w, d); expect(now.length).toBeGreaterThanOrEqual(3); expect(now.some((m) => m.role === "coach")).toBe(true);
    for (let i = 0; i < 5; i++) { const t = day(w, 1); w.run("time.day"); expect(about(w, t).length, t).toBeGreaterThanOrEqual(1); }
    const l = about(w, d); expect(new Set(l.map((m) => m.text)).size).toBe(l.length); for (const x of l) expect(x.text + x.options_json).not.toMatch(/\{\w+\}/);
    for (const p of new Set(l.map((m) => m.person_id))) for (const t of new Set(l.map((m) => m.date))) expect(l.filter((m) => m.person_id === p && m.date === t).length).toBeLessThanOrEqual(1);
    expect(w.all("SELECT id FROM news WHERE career_id=? AND source_type='fixture'").length).toBeGreaterThanOrEqual(1); expect(w.all("SELECT id FROM social_post WHERE career_id=? AND source_type='fixture'").length).toBeGreaterThanOrEqual(2);
    expect(w.all("SELECT id FROM interview WHERE career_id=? AND kind='final'")).toHaveLength(1);
  });
  it("sind am Abend davor und am Finaltag alle Engen da", () => {
    const w = start(); plan(w, 4); for (let i = 0; i < 2; i++) w.run("time.day");
    for (let i = 0; i < 2; i++) { w.run("time.day"); const l = about(w, today(w)); expect(l.length).toBeGreaterThanOrEqual(5); expect(l.map((m) => m.name)).toContain("Kim Muster"); expect(l.some((m) => m.role === "coach")).toBe(true); expect(new Set(l.map((m) => m.person_id)).size).toBe(l.length); }
  });
  it("holt es nach, wenn das Finale schon eingetragen war", () => { const w = start(), c = ctx(w), id = (plan(w, 8).result as any).id; c.store.run("DELETE FROM message WHERE career_id=? AND source_type='fixture'", c.id); c.setFlag("final_buzz", null); const t = day(w, 1); w.run("time.day"); expect(about(w, t).length).toBeGreaterThanOrEqual(3); expect(id).toBeTruthy(); });
  it("bleibt bei normalen Spielen still", () => { const w = start(), d = today(w); w.run("match.plan", { date: day(w, 7), competition: "Bundesliga", opponent: "FC Augsburg", venue: "H" }); for (let i = 0; i < 5; i++) w.run("time.day"); expect(about(w, d)).toEqual([]); });
  it("feuert niemanden an, der verletzt fehlt", () => { const w = start(), d = today(w); w.run("health.injury", { injury: "Muskelfaserriss", days: 30 }); plan(w, 7); for (let i = 0; i < 5; i++) w.run("time.day"); expect(about(w, d)).toEqual([]); });
  it("verschwindet mit dem Termin", () => { const w = start(), d = today(w), id = (plan(w, 7).result as any).id; w.run("match.reset", { id, keep: false }); expect(about(w, d)).toEqual([]); });
});

describe("Claude weiß Bescheid", () => {
  it("kennt Titel, Auszeichnungen und das kommende Finale", () => {
    const w = start(); table(w, DONE); w.run("award.add", { kind: "personal", name: "Spieler der Saison" }); plan(w, 6);
    for (const n of ["Kim Muster", "Max Mitspieler", "Ole Beispiel"]) { const t = chatTurn(ctx(w), person(w, n), "na", "").user; expect(t).toMatch(/ERFOLGE[^\n]*Meister der Bundesliga/); expect(t).toMatch(/ERFOLGE[^\n]*Spieler der Saison/); expect(t).toMatch(/GROSSES FINALE[^\n]*6 Tagen/); }
  });
  it("behauptet ohne Eintrag keinen Titel", () => { const w = start(); expect(chatTurn(ctx(w), person(w, "Kim Muster"), "na", "").user).not.toMatch(/ERFOLGE|GROSSES FINALE/); });
});

describe("Wer ist wer", () => {
  it("hält eine Freundin aus der Jugend nicht für die feste Freundin", () => { const w = start(); expect(voiceOf(person(w, "Kim Muster"))).toBe("partner"); expect(voiceOf(person(w, "Ida Beispiel"))).toBe("friend"); });
});

describe("Texte", () => {
  const all = [CHAMPION, CUPWIN, AWARDED, FINALNEWS, COUNTDOWN, FINALEVE, FINALDAY].flatMap((p) => Object.entries(p).flatMap(([v, l]) => l.map((t) => ({ v, t }))));
  it("klingen nicht nach Maschine und kommen nirgends doppelt vor", () => {
    for (const { t } of all) for (const x of [t.t, ...t.a, ...t.b]) { expect(x, x).not.toMatch(/[–—]|stolz auf dich|hast du dir verdient|herzlichen glückwunsch|dusch/i); expect(x.length, x).toBeLessThan(130); }
    expect(new Set(all.map((x) => x.t.t)).size).toBe(all.length);
  });
  it("passen auch, wenn jemand weit weg wohnt", () => { for (const { v, t } of all.filter((x) => ["partner", "parent", "sibling", "friend", "family"].includes(x.v))) expect(fitsFar(t, v === "partner"), t.t).toBe(true); expect(Object.values(FINALHEARD).flat().length).toBeGreaterThan(5); });
});
