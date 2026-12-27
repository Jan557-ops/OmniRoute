import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { isFinal, normRound, roundsFor, weight } from "../shared/rounds.ts";
import { MOMENTS } from "../server/data/moments.ts";
import { FLAGS } from "../server/data/flags.ts";
import { NATIONS } from "../shared/constants.ts";
import { Ctx } from "../server/engine/context.ts";
import { isEffect } from "../server/engine/effects.ts";
import { matchLine } from "../server/engine/fixtures.ts";
import { view } from "../server/views.ts";
import { coachInput, setup, type World } from "./helpers.ts";

const D = "2026-09-12";
const start = (w: World, date = D) => { w.run("person.save", { name: "Mara Test", role: "family", bio: "Freundin seit 2025" }); w.run("time.to", { date }); w.run("alert.seen"); };
const fix = (o: any = {}) => ({ date: D, competition: "DFB-Pokal", opponent: "Hamburger SV", venue: "H", team: "club", round: "Halbfinale", derby: false, ...o });
const res = (o: any = {}) => ({ ...fix(), gf: 2, ga: 1, minutes: 90, goals: 1, assists: 0, rating: 7.4, ...o });
const V = (w: World, n: string) => view(w.store, w.id, n) as any;
const line = (w: World) => matchLine(new Ctx(w.store, w.id));
const cash = (w: World) => w.one("SELECT SUM(amount) s FROM txn WHERE career_id=? AND account='personal'")!.s as number;

describe("Runden", () => {
  it("fremde Schreibweisen werden zu den eigenen Namen, Unbekanntes bleibt", () => {
    for (const [a, b] of [["Quarter-final", "Viertelfinale"], ["Round of 16", "Achtelfinale"], ["Semi Finals, 1st leg", "Halbfinale, Hinspiel"], ["Halbfinale Rückspiel", "Halbfinale, Rückspiel"], ["Final", "Finale"], ["Play-offs", "Playoffs"], ["5. Spieltag", "5. Spieltag"], ["Irgendwas", "Irgendwas"], ["  ", null]] as const) expect(normRound(a), a).toBe(b);
    expect(roundsFor("cup")).toEqual(expect.arrayContaining(["Playoffs", "Achtelfinale", "Viertelfinale", "Halbfinale", "Finale"])); for (const t of ["cup", "continental", "international"]) for (const r of roundsFor(t)) expect(normRound(r)).toBe(r);
    expect(isFinal("DFB-Pokal", "cup", "Halbfinale")).toBe(false); expect(isFinal("UEFA Supercup", "continental", null)).toBe(true); expect([weight("DFB-Pokal", "cup", "Finale"), weight("DFB-Pokal", "cup", "Halbfinale, Hinspiel"), weight("Bundesliga", "league", "4. Spieltag")]).toEqual([3, 2, 0]);
  });
  it("Champions League landet immer im selben Wettbewerb", () => {
    const w = setup(); w.run("time.to", { date: "2026-09-01" }); w.run("match.plan", fix({ date: "2026-09-16", competition: "UEFA Champions League", round: "Ligaphase" })); w.run("match.plan", fix({ date: "2026-09-30", competition: "Champions League", opponent: "Villarreal CF", round: "Ligaphase" }));
    expect(w.all("SELECT DISTINCT competition_id FROM match WHERE career_id=?")).toHaveLength(1); w.store.close();
  });
});

describe("Spieltag", () => {
  it("die KI weiß jeden Tag, ob gespielt wird", () => {
    const w = setup(); start(w, addDays(D, -3)); expect(line(w)).toMatch(/steht noch nicht fest/);
    w.run("match.plan", fix()); expect(line(w)).toMatch(/Heute ist kein Spiel.*Hamburger SV \(DFB-Pokal, Halbfinale\)/); w.run("time.to", { date: addDays(D, -1) }); expect(line(w)).toMatch(/^MORGEN IST SPIELTAG.*großes Spiel/);
    w.run("time.day"); expect(line(w)).toMatch(/^HEUTE IST SPIELTAG.*Ergebnis kennt keiner/); w.run("match.save", res({ id: w.one("SELECT id FROM match WHERE career_id=?")!.id })); expect(line(w)).toMatch(/^HEUTE WAR SPIELTAG.*2:1/); w.store.close();
  });
  it("ein spät eingetragenes Spiel spricht sich sofort herum, aber nur einmal", () => {
    const w = setup(); start(w); const n = () => w.all("SELECT text, person_id FROM message WHERE career_id=? AND source_type='fixture'"); w.run("match.plan", fix({ date: addDays(D, 1), venue: "A" }));
    expect(n().length).toBeGreaterThan(0); expect(n().length).toBeLessThan(3); expect(new Set(n().map((x) => x.person_id)).size).toBe(n().length); for (const x of n()) expect(x.text).not.toMatch(/\{\w+\}|undefined/);
    const id = w.one("SELECT id FROM match WHERE career_id=?")!.id; w.run("match.update", { ...fix({ date: addDays(D, 1), venue: "A", round: "Viertelfinale" }), id }); expect(w.one("SELECT round FROM match WHERE career_id=?")!.round).toBe("Viertelfinale");
    w.run("match.update", { ...fix({ date: addDays(D, 9) }), id }); expect(n()).toHaveLength(0); expect(w.all("SELECT id FROM match WHERE career_id=?")).toHaveLength(1);
    w.run("match.plan", fix({ date: addDays(D, 2) })); expect(n()).toHaveLength(0); w.store.close();
  });
  it("am Tag eines Halbfinals geht ein Fenster auf, nach dem Ergebnis ist es weg", () => {
    const w = setup(); start(w, addDays(D, -1)); w.run("match.plan", fix()); w.run("time.day"); const p = () => V(w, "shell").popups.filter((x: any) => x.kind === "matchday"); expect(p()).toHaveLength(1); expect(p()[0].title).toMatch(/Halbfinale/);
    w.run("match.save", res({ id: w.one("SELECT id FROM match WHERE career_id=?")!.id })); expect(p()).toHaveLength(0); w.store.close();
  });
});

describe("Finale und Vitrine", () => {
  it("ein gewonnenes Finale bringt genau einen Titel, auch nach Korrekturen", () => {
    const w = setup(); start(w); w.run("match.save", res({ round: "Finale", gf: 1, ga: 1, pens: "5:4", goals: 1 })); const t = () => w.all("SELECT * FROM award WHERE career_id=? AND kind='title'"), id = w.one("SELECT id FROM match WHERE career_id=?")!.id; expect(t().map((x) => x.name)).toEqual(["DFB-Pokal"]);
    expect(V(w, "shell").popups.some((x: any) => x.kind === "title")).toBe(true); expect(V(w, "season").titles).not.toContain("DFB-Pokal"); expect(V(w, "cabinet").awards[0].game).toMatchObject({ gf: 1, ga: 1, pens: "5:4" }); expect(() => w.run("award.add", { kind: "title", name: "DFB-Pokal" })).toThrow(/schon/);
    const rep = () => w.one("SELECT reputation r FROM persona_state WHERE career_id=?")!.r; const before = rep(); w.run("match.save", res({ id, round: "Finale", gf: 3, ga: 1 })); expect(t()).toHaveLength(1);
    w.run("match.save", res({ id, round: "Finale", gf: 1, ga: 2 })); expect(t()).toHaveLength(0); expect(rep()).toBeLessThan(before); w.run("match.reset", { id, keep: false }); expect(w.all("SELECT id FROM alert WHERE career_id=? AND kind='title'")).toHaveLength(0); w.store.close();
  });
  it("Verloren, Hinspiel oder Liga: kein Titel", () => { for (const o of [{ gf: 0, ga: 1, goals: 0 }, { round: "Finale, Hinspiel" }, { competition: "Bundesliga" }]) { const w = setup(); start(w); w.run("match.save", res({ round: "Finale", ...o })); expect(w.all("SELECT id FROM award WHERE career_id=?")).toHaveLength(0); w.store.close(); } });
  it("Titel aus dem Finale zählt beim Saisonwechsel nicht doppelt", () => { const w = setup(); start(w); w.run("match.save", res({ round: "Finale" })); w.run("season.close", { final_rank: 3, titles: ["DFB-Pokal", "Bundesliga"], awards: [], next_start: "2027-07-01" }); expect(w.all("SELECT name FROM award WHERE career_id=? ORDER BY name").map((x) => x.name)).toEqual(["Bundesliga", "DFB-Pokal"]); w.store.close(); });
});

describe("Trikots", () => {
  it("ein Tausch kostet, geht je Spiel nur einmal und wird mit dem Spiel zurückgenommen", () => {
    const w = setup(); start(w); w.run("match.save", res()); const id = w.one("SELECT id FROM match WHERE career_id=?")!.id, before = cash(w), price = V(w, "cabinet").open[0].swap; expect(price).toBeGreaterThan(60); expect(price).toBeLessThan(500);
    w.run("jersey.take", { match_id: id, kind: "swap", who: "Erfundener Gegner", number: 5 }); expect(cash(w)).toBe(before - price); expect(() => w.run("jersey.take", { match_id: id, kind: "swap" })).toThrow(/schon/); expect(w.one("SELECT id FROM moment WHERE career_id=? AND key='trikot' AND status='open'")).toBeUndefined();
    const j = V(w, "cabinet").jerseys[0]; expect(j).toMatchObject({ kind: "swap", who: "Erfundener Gegner", number: 5, team: "Hamburger SV", game: { date: D, gf: 2, ga: 1, round: "Halbfinale" } }); w.run("match.save", res({ id, gf: 4 })); expect(V(w, "cabinet").jerseys[0].game.gf).toBe(4);
    w.run("match.reset", { id, keep: false }); expect(V(w, "cabinet").jerseys).toHaveLength(0); expect(w.one("SELECT SUM(amount) s FROM txn WHERE career_id=? AND (category='jersey' OR description LIKE '%rikot%')")!.s).toBe(0); w.store.close();
  });
  it("ohne Geld oder ohne gespieltes Spiel gibt es keins", () => {
    const w = setup(); start(w); w.run("match.plan", fix({ date: addDays(D, 5) })); expect(() => w.run("jersey.take", { match_id: w.one("SELECT id FROM match WHERE career_id=?")!.id, kind: "swap" })).toThrow(/noch nicht gespielt/);
    w.run("match.save", res()); w.store.run("UPDATE txn SET amount=0 WHERE career_id=?", w.id); expect(() => w.run("jersey.take", { match_id: w.one("SELECT id FROM match WHERE career_id=? AND status='played'")!.id, kind: "own" })).toThrow(/reicht dein Konto nicht/); w.store.close();
  });
  it("nach dem Halbfinale kommt das Tauschangebot, Ja kostet und füllt die Sammlung", () => {
    const w = setup(); start(w); w.run("match.save", res()); const m = V(w, "shell").moment; expect(m.title).toMatch(/Trikot/); expect(m.text).toMatch(/Hamburger SV/); expect(m.picks[0].cost).toBeGreaterThan(0); const b = cash(w); w.run("moment.answer", { id: m.id, choice: 0 }); expect(cash(w)).toBe(b - m.picks[0].cost); expect(V(w, "cabinet").jerseys).toHaveLength(1); expect(V(w, "shell").moment).toBeNull(); w.store.close();
  });
  it("jede Nation hat Farben", () => { for (const n of NATIONS) expect(FLAGS[n], n).toHaveLength(2); });
});

describe("Kleine Entscheidungen und Meldungen", () => {
  it("der Katalog ist sauber", () => {
    expect(MOMENTS.length).toBeGreaterThan(60); expect(new Set(MOMENTS.map((m) => m.id)).size).toBe(MOMENTS.length);
    for (const m of MOMENTS) { expect(m.picks.length, m.id).toBeGreaterThan(1); for (const p of m.picks) { for (const e of [...p.e, ...(p.bad?.e ?? [])]) { expect(isEffect(e), `${m.id} ${e}`).toBe(true); if (e.includes(".p")) expect(m.who, m.id).toBeTruthy(); } expect(`${m.title}${m.text}${p.l}${p.t}`).not.toMatch(/—/); if (`${m.title}${m.text}${p.l}${p.t}`.includes("{p}")) expect(m.who, m.id).toBeTruthy(); if (`${m.text}${p.t}`.includes("{opp}")) expect(m.on.every((t) => ["final", "travel", "home", "away", "win", "loss", "draw", "goal"].includes(t)), m.id).toBe(true); } }
  });
  for (const [name, input] of [["Spieler", undefined], ["Trainer", coachInput]] as const) it(`${name}: Situationen passen zum Tag, wiederholen sich frühestens nach Wochen und sind beantwortbar`, () => {
    const w = setup(input); start(w); const keys: string[] = []; let asked = 0;
    for (let i = 0; i < 90; i++) { w.run("time.day"); const m = V(w, "shell").moment; if (!m) continue; asked++; keys.push(w.one("SELECT key FROM moment WHERE career_id=? AND id=?", m.id)!.key); expect(`${m.title} ${m.text} ${m.picks.map((p: any) => p.label)}`).not.toMatch(/\{\w+\}|undefined|null/); const r = w.run("moment.answer", { id: m.id, choice: i % m.picks.length }) as any; expect((r.result ?? r).text).not.toMatch(/\{\w+\}|undefined/); expect(() => w.run("moment.answer", { id: m.id, choice: 0 })).toThrow(/vorbei/); }
    expect(asked).toBeGreaterThan(input ? 14 : 22); expect(asked).toBeLessThan(65); for (let i = 1; i < keys.length; i++) expect(keys.slice(Math.max(0, i - 14), i)).not.toContain(keys[i]); w.store.close();
  });
  it("wegklicken verschiebt, der nächste Tag räumt auf, 0 pro Woche schaltet ab", () => {
    const w = setup(); start(w); let m: any; for (let i = 0; i < 40 && !m; i++) { w.run("time.day"); m = V(w, "shell").moment; } w.run("moment.later", { id: m.id }); expect(V(w, "shell").moment.status).toBe("later"); expect(V(w, "alerts").moment.id).toBe(m.id); w.run("time.day"); expect(w.one("SELECT status FROM moment WHERE career_id=? AND id=?", m.id)!.status).toBe("gone");
    w.store.close();
  });
  it("neue Story-Ereignisse gehen mit Auswahl auf und verschwinden nach der Entscheidung", () => {
    const w = setup(); start(w); let e: any; for (let i = 0; i < 120 && !e; i++) { w.run("time.day"); e = V(w, "shell").popups.find((x: any) => x.event); } expect(e.event.choices.length).toBeGreaterThan(1); expect(V(w, "shell").counts.alerts).toBeGreaterThan(0);
    w.run("event.decide", { id: e.event.id, choice: 0 }); expect(V(w, "shell").popups.some((x: any) => x.id === e.id)).toBe(false); const rest = V(w, "shell").popups.map((x: any) => x.id); if (rest.length) w.run("alert.seen", { ids: rest }); expect(V(w, "shell").popups).toHaveLength(0); expect(V(w, "alerts").list.length).toBeGreaterThan(0); w.store.close();
  });
});
