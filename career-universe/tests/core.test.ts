import { describe, expect, it } from "vitest";
import { aggregate, records } from "../shared/stats.ts";
import { addDays, addMonths } from "../shared/dates.ts";
import { createCheckpoint, dumpCareer, importDump, restoreCheckpoint, rewindTo } from "../server/db/history.ts";
import { createCareer } from "../server/engine/create.ts";
import { Ctx } from "../server/engine/context.ts";
import { eligible } from "../server/engine/story.ts";
import { TEMPLATES } from "../server/story/index.ts";
import { templateSchema } from "../server/story/schema.ts";
import { listCareers, VIEWS, view } from "../server/views.ts";
import { execute } from "../server/commands.ts";
import { coachInput, player, setup, snapshot, type World } from "./helpers.ts";

const match = (o: object = {}) => ({ date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf: 3, ga: 1, minutes: 90, started: true, goals: 2, assists: 1, rating: 8.7, ...o });
const sum = (w: World, where = "") => w.one(`SELECT COALESCE(SUM(amount),0) s FROM txn WHERE career_id=? AND account='personal' ${where}`)!.s as number;
const integrity = (w: World) => { expect(w.store.db.prepare("PRAGMA foreign_key_check").all()).toEqual([]); expect((w.store.db.prepare("PRAGMA integrity_check").get() as any).integrity_check).toBe("ok"); };

describe("Statistik", () => {
  it("zählt nur eigene Einsätze und berechnet Quoten korrekt", () => {
    const t = aggregate([{ date: "1", gf: 2, ga: 0, minutes: 90, goals: 1, assists: 1, rating: 8 }, { date: "2", gf: 0, ga: 1, minutes: 45, goals: 0, assists: 0, rating: 6 }, { date: "3", gf: 1, ga: 1, minutes: 0 }]);
    expect(t).toMatchObject({ matches: 3, apps: 2, goals: 1, assists: 1, minutes: 135, rating: 7, wins: 1, draws: 0, losses: 1, winRate: 50, pointsPerGame: 1.5, goalsPer90: 0.67, minutesPerGoal: 135, cleanSheets: 1 });
  });
  it("verrechnet übernommene Vorsaisons gewichtet", () => {
    const t = aggregate([{ date: "1", gf: 1, ga: 0, minutes: 90, goals: 1, rating: 9 }], "player", [{ apps: 3, goals: 2, assists: 0, minutes: 270, rating: 7, wins: 1, draws: 1, losses: 1, yellow: 0, red: 0 }]);
    expect(t).toMatchObject({ apps: 4, goals: 3, rating: 7.5, wins: 2 });
  });
  it("Trainer zählt jedes Spiel", () => expect(aggregate([{ date: "1", gf: 0, ga: 0 }], "coach").apps).toBe(1));
  it("liefert bei leeren Daten keine NaN-Werte", () => expect(Object.values(aggregate([])).some((v) => Number.isNaN(v))).toBe(false));
  it("erkennt Serien und Rekorde", () => {
    const m = [1, 2, 3, 4].map((i) => ({ date: `2026-01-0${i}`, status: "played", opponent: "X", minutes: 90, goals: i === 3 ? 0 : i, assists: 0, gf: 4, ga: 0, rating: 7 }));
    const r = Object.fromEntries(records(m, "player").map((x) => [x.key, x.value]));
    expect(r).toMatchObject({ goals: "4", scoring: "2 Spiele", wins: "4 Spiele" });
  });
});

describe("Spieltage", () => {
  it("aktualisiert Statistik, Medien, Beziehungen und Marktwert", () => {
    const w = setup(), before = w.one("SELECT market_value v FROM player_profile WHERE career_id=? AND market_value IS NOT NULL")!.v;
    w.run("match.save", match());
    const d = view(w.store, w.id, "dashboard") as any;
    expect(d.totals).toMatchObject({ apps: 1, goals: 2, assists: 1, rating: 8.7 });
    expect(d.last[0]).toMatchObject({ opponent: "FC Augsburg", gf: 3 });
    expect(w.one("SELECT COUNT(*) n FROM news WHERE career_id=? AND source_type='match'")!.n).toBeGreaterThan(0);
    expect(w.one("SELECT COUNT(*) n FROM effect_log WHERE career_id=? AND source_type='match' AND person_id IS NOT NULL")!.n).toBeGreaterThan(0);
    const after = w.one("SELECT market_value v FROM player_profile WHERE career_id=? AND market_value IS NOT NULL")!.v;
    expect(after).toBeGreaterThan(before); expect(after / before).toBeLessThan(1.06);
    integrity(w);
  });
  it("Zurücksetzen entfernt jede Folge, auch Meilensteine und Prämien", () => {
    const w = setup(); w.run("contract.set", { wage: 25000, end_date: "2029-06-30", goal_bonus: 5000 }); w.run("time.to", { date: "2026-08-22" });
    const keep = ["news", "chronicle", "social_post", "memory", "effect_log", "interview", "award"], count = () => Object.fromEntries(keep.map((t) => [t, w.one(`SELECT COUNT(*) n FROM ${t} WHERE career_id=?`)!.n]));
    const c0 = count(), s0 = w.one("SELECT * FROM persona_state WHERE career_id=?")!, m0 = sum(w), rel0 = w.all("SELECT id,trust,respect FROM relationship WHERE career_id=? ORDER BY id");
    w.run("match.save", match({ goals: 3, assists: 0 })); expect(sum(w)).toBeGreaterThan(m0);
    const id = w.one("SELECT id FROM match WHERE career_id=?")!.id; w.run("match.reset", { id, keep: false });
    expect(count()).toEqual(c0); expect(sum(w)).toBe(m0);
    const s1 = w.one("SELECT * FROM persona_state WHERE career_id=?")!; for (const k of ["reputation", "media", "fans", "morale"]) expect(s1[k]).toBeCloseTo(s0[k], 5);
    w.all("SELECT id,trust,respect FROM relationship WHERE career_id=? ORDER BY id").forEach((r, i) => { expect(r.trust).toBeCloseTo(rel0[i]!.trust, 1); expect(r.respect).toBeCloseTo(rel0[i]!.respect, 1); });
  });
  it("Bearbeiten ersetzt die alten Folgen statt sie zu addieren", () => {
    const w = setup(); w.run("contract.set", { wage: 25000, end_date: "2029-06-30", goal_bonus: 5000 }); w.run("match.save", match());
    const id = w.one("SELECT id FROM match WHERE career_id=?")!.id; w.run("match.save", match({ id, gf: 1, goals: 1, assists: 0, rating: 7 }));
    expect(sum(w, "AND category='goal_bonus'") + sum(w, "AND category='storno' AND description LIKE 'Storno: Tor%'")).toBe(5000);
    expect((view(w.store, w.id, "dashboard") as any).totals).toMatchObject({ apps: 1, goals: 1, assists: 0 });
  });
  it("lehnt widersprüchliche Eingaben ab, ohne etwas zu speichern", () => {
    const w = setup(), s = snapshot(w);
    for (const bad of [{ goals: 4 }, { goals: 3, assists: 1 }, { minutes: 0 }, { gf: -1 }, { rating: 11 }, { date: "2026-13-01" }, { date: "2024-08-01" }]) expect(() => w.run("match.save", match(bad))).toThrow();
    expect(snapshot(w)).toEqual(s);
  });
});

describe("Finanzen und Verträge", () => {
  it("bucht Gehalt exakt einmal, unabhängig von der Schrittweite", () => {
    const a = setup(), b = setup(); a.run("time.to", { date: "2026-10-15" }); for (let i = 0; i < 106; i++) b.run("time.day");
    const g = (w: World) => w.all("SELECT date,amount FROM txn WHERE career_id=? AND category='salary' ORDER BY date");
    expect(g(a)).toEqual(g(b)); expect(g(a)).toHaveLength(3);
    const days = 31 + 31 + 30; expect(g(a).reduce((s, x) => s + x.amount, 0)).toBeCloseTo((25_000 / 7) * days, -2);
  });
  it("jeder Beitrag erklärt den Kontostand vollständig", () => { const w = setup(); w.run("time.to", { date: "2027-01-31" }); const f = view(w.store, w.id, "finance") as any; expect(f.txns.reduce((s: number, t: any) => s + t.amount, 0)).toBe(f.assets.cash); });
  it("kauft und verkauft Immobilien nur bei Deckung", () => {
    const w = setup({ ...player, start_money: 3_000_000 }), p = w.one("SELECT * FROM property WHERE career_id=? AND status='market' AND price<2000000 ORDER BY price DESC")!, before = sum(w);
    w.run("asset.buy", { table: "property", id: p.id }); expect(sum(w)).toBe(before - p.price - Math.round(p.price * 0.08));
    expect(() => w.run("asset.buy", { table: "property", id: p.id })).toThrow(/nicht mehr verfügbar/);
    w.run("asset.sell", { table: "property", id: p.id }); expect(sum(w)).toBeLessThan(before);
    const poor = setup(); expect(() => poor.run("asset.buy", { table: "property", id: poor.one("SELECT id FROM property WHERE career_id=? ORDER BY price DESC")!.id })).toThrow(/Guthaben/);
  });
  it("beendet Verträge am Stichtag und zahlt danach nichts mehr", () => {
    const w = setup({ ...player, contract_until: "2026-09-30" }); w.run("time.to", { date: "2026-12-15" });
    expect(w.one("SELECT status, ended_date FROM contract WHERE career_id=?")).toMatchObject({ status: "expired", ended_date: "2026-09-30" });
    expect(w.one("SELECT MAX(date) d FROM txn WHERE career_id=? AND category='salary'")!.d <= "2026-10-01").toBe(true);
    expect(w.one("SELECT COUNT(*) n FROM task WHERE career_id=? AND dedupe='contract-expiry' AND status='open'")!.n).toBe(1);
  });
  it("Ingame-Angebot wird erst nach Bestätigung zum Wechsel", () => {
    const w = setup(), club = w.one("SELECT id FROM club WHERE career_id=? AND name='RB Leipzig'")!.id, own = () => w.store.one("SELECT club_id c FROM career WHERE id=?", w.id)!.c;
    const o = (w.run("offer.ingame", { club_id: club, kind: "transfer", fee: 20e6, terms: { wage: 60000, years: 4, signing_bonus: 100000 } }).result as any).id;
    expect(own()).not.toBe(club); w.run("offer.confirm", { id: o }); expect(own()).toBe(club);
    expect(w.all("SELECT wage,status FROM contract WHERE career_id=? ORDER BY rowid").map((c) => [c.wage, c.status])).toEqual([[25000, "ended"], [60000, "active"]]);
    w.run("time.to", { date: "2026-08-31" }); expect(w.all("SELECT amount FROM txn WHERE career_id=? AND category='salary' AND amount>200000")).toHaveLength(2); integrity(w);
  });
  it("simulierte Angebote verändern die Karriere nicht von selbst", () => {
    const w = setup(), ctx = new Ctx(w.store, w.id); w.run("time.to", { date: "2027-06-30" });
    expect(w.store.one("SELECT club_id c FROM career WHERE id=?", w.id)!.c).toBe(ctx.career.club_id); expect(w.one("SELECT COUNT(*) n FROM contract WHERE career_id=?")!.n).toBe(1);
  });
  it("Leihe pausiert den Stammvertrag und kehrt zurück", () => {
    const w = setup(), own = w.store.one("SELECT club_id c FROM career WHERE id=?", w.id)!.c, club = w.one("SELECT id FROM club WHERE career_id=? AND name='Holstein Kiel'")!.id;
    const o = (w.run("offer.ingame", { club_id: club, kind: "loan", terms: { wage: 25000, years: 1 } }).result as any).id; w.run("offer.confirm", { id: o });
    expect(w.one("SELECT COUNT(*) n FROM contract WHERE career_id=? AND status='paused'")!.n).toBe(1);
    w.run("loan.end"); expect(w.store.one("SELECT club_id c FROM career WHERE id=?", w.id)!.c).toBe(own); expect(w.all("SELECT status FROM contract WHERE career_id=? AND kind='player'").map((x) => x.status)).toEqual(["active"]);
  });
});

describe("Zeit", () => {
  it("ist reproduzierbar: gleicher Seed, gleiche Entscheidungen, gleicher Verlauf", () => {
    const norm = (w: World) => JSON.stringify(snapshot(w)).replaceAll(w.store.one("SELECT key FROM career WHERE id=?", w.id)!.key, "K").replace(/"(created_at|updated_at)":"[^"]*"/g, "");
    const a = setup(), b = setup(); for (const w of [a, b]) { w.run("match.save", match()); w.run("time.to", { date: "2026-12-01" }); }
    expect(norm(a)).toBe(norm(b));
  });
  it("springt nie zurück und nie über das Saisonende", () => { const w = setup(); expect(() => w.run("time.to", { date: "2026-06-01" })).toThrow(); w.run("time.to", { date: "2027-07-20" }); expect(w.store.one("SELECT game_date d FROM career WHERE id=?", w.id)!.d).toBe("2027-06-30"); expect(() => w.run("time.day")).toThrow(/Saisonwechsel/); });
  it("ist unabhängig von der Systemzeit", () => { const w = setup(); w.run("time.day"); expect(w.store.one("SELECT game_date d FROM career WHERE id=?", w.id)!.d).toBe("2026-07-02"); });
});

describe("Story-Engine", () => {
  it("liefert mindestens 100 gültige Vorlagen mit erreichbaren Folgeereignissen", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(100); const ids = new Set(TEMPLATES.map((t) => t.id)); expect(ids.size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) { expect(templateSchema.safeParse(t).success, t.id).toBe(true); for (const c of t.choices) for (const n of c.next) expect(ids.has(n.id), `${t.id} → ${n.id}`).toBe(true); }
    const linked = new Set(TEMPLATES.flatMap((t) => t.choices.flatMap((c) => c.next.map((n) => n.id)))); for (const t of TEMPLATES.filter((x) => x.chainOnly)) expect(linked.has(t.id), t.id).toBe(true);
  });
  it("hält Mindestabstand und Abklingzeit ein", () => {
    const w = setup(); w.run("time.to", { date: "2027-06-30" }); const e = w.all("SELECT template_id,date FROM event_instance WHERE career_id=? AND parent_id IS NULL AND source_id IS NULL ORDER BY date");
    expect(e.length).toBeGreaterThan(5); expect(e.length).toBeLessThan(45); for (let i = 1; i < e.length; i++) expect(Date.parse(e[i]!.date) - Date.parse(e[i - 1]!.date)).toBeGreaterThanOrEqual(7 * 86400000);
    const last = new Map<string, string>(); for (const x of e) { const t = TEMPLATES.find((y) => y.id === x.template_id)!, p = last.get(x.template_id); if (p) expect(Date.parse(x.date) - Date.parse(p)).toBeGreaterThanOrEqual(t.cooldownDays * 86400000); last.set(x.template_id, x.date); }
  });
  it("Entscheidungen wirken sofort, werden protokolliert und lösen Spätfolgen aus", () => {
    const w = setup(), tpl = { id: "eigene_story", title: "Probe", category: "Test", text: "Eine Situation mit {p}, die eine Antwort verlangt.", cast: { p: "agent" }, choices: [{ label: "Ja", outcome: "Gut.", effects: ["trust.p+5", "money-100"], later: [{ days: 10, effects: ["reputation+2"], text: "Spätfolge" }] }] };
    const ev = (w.run("story.import", { templates: [tpl], start: "eigene_story" }).result as any).event, m = sum(w); w.run("event.decide", { id: ev, choice: 0 });
    expect(sum(w)).toBe(m - 100); expect(w.one("SELECT COUNT(*) n FROM decision WHERE career_id=? AND ref_id=?", ev)!.n).toBe(1); expect(() => w.run("event.decide", { id: ev, choice: 0 })).toThrow();
    w.run("time.to", { date: addDays("2026-07-01", 11) }); expect(w.one("SELECT COUNT(*) n FROM effect_log WHERE career_id=? AND source_id=? AND target='reputation'", ev)!.n).toBe(1);
  });
  it("lehnt fehlerhafte oder schädliche Importe ab", () => {
    const w = setup(), base = { id: "abc_def", title: "Test", category: "X1", text: "Lang genug für einen Text", choices: [{ label: "Ok", outcome: "Ok" }] };
    for (const bad of [{ ...base, choices: [{ label: "Ok", outcome: "Ok", effects: ["DROP TABLE"] }] }, { ...base, conditions: ["1==1; delete"] }, { ...base, id: TEMPLATES[0]!.id }, { ...base, choices: [{ label: "Ok", outcome: "Ok", next: [{ id: "gibt_es_nicht", days: [1, 2], chance: 1 }] }] }]) expect(() => w.run("story.import", { templates: [bad] })).toThrow();
  });
  it("hat zu Saisonbeginn für beide Modi passende Ereignisse", () => { for (const i of [player, coachInput]) { const w = setup(i); expect(eligible(new Ctx(w.store, w.id)).length).toBeGreaterThan(5); } });
});

describe("Spielstände", () => {
  it("Zurückspulen stellt den exakten Zustand her", () => {
    const w = setup(); w.run("match.save", match()); const s = snapshot(w);
    w.run("time.week"); const id = w.store.one("SELECT MAX(id) i FROM action WHERE career_id=?", w.id)!.i; w.run("match.save", match({ date: "2026-08-31", opponent: "RB Leipzig" })); w.run("time.to", { date: "2026-12-24" });
    rewindTo(w.store, w.id, id); expect(snapshot(w)).toEqual(s); w.run("time.week"); integrity(w);
  });
  it("Checkpoint stellt den exakten Zustand her und bleibt nutzbar", () => { const w = setup(coachInput), s = snapshot(w), cp = createCheckpoint(w.store, w.id, "Test", "manual"); w.run("time.to", { date: "2026-11-01" }); restoreCheckpoint(w.store, w.id, cp); expect(snapshot(w)).toEqual(s); w.run("time.week"); integrity(w); });
  it("Export und Import ergeben eine unabhängige Karriere", () => {
    const w = setup(); w.run("match.save", match()); const id = importDump(w.store, JSON.parse(JSON.stringify(dumpCareer(w.store, w.id))), "Kopie"), s = snapshot(w);
    expect(listCareers(w.store)).toHaveLength(2); execute(w.store, id, "time.to", { date: "2026-10-01" }); expect(snapshot(w)).toEqual(s); integrity(w);
    const evil = JSON.parse(JSON.stringify(dumpCareer(w.store, id))); evil.tables.txn[0].career_id = w.id; expect(() => importDump(w.store, evil)).toThrow(/beschädigt/); expect(() => importDump(w.store, { format: "x" } as any)).toThrow();
  });
  it("Karrieren beeinflussen sich nicht", () => { const w = setup(), other = createCareer(w.store, coachInput), s = snapshot(w); execute(w.store, other, "time.to", { date: "2026-12-01" }); expect(snapshot(w)).toEqual(s); expect(() => execute(w.store, other, "match.reset", { id: "mat-fremd-1" })).toThrow(); });
  it("ein Fehler mitten im Befehl hinterlässt keine Spuren", () => { const w = setup(), s = snapshot(w); expect(() => w.run("import.commit", { kind: "fixtures", rows: [{ date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H" }, { date: "2026-08-29", competition: "Bundesliga", opponent: "X", venue: "H" }] })).toThrow(/Zeile 2/); expect(snapshot(w)).toEqual(s); });
});

describe("Ansichten", () => {
  for (const [n, i] of [["Spieler", player], ["Trainer", coachInput], ["ohne Angaben", { ...player, overall: undefined, market_value: undefined, wage: undefined, contract_until: undefined, potential: undefined }]] as const)
    it(`alle Ansichten funktionieren: ${n}`, () => { const w = setup(i as any); for (const v of Object.keys(VIEWS)) expect(() => JSON.stringify(view(w.store, w.id, v)), v).not.toThrow(); w.run("time.to", { date: addMonths("2026-07-01", 3) }); for (const v of Object.keys(VIEWS)) expect(JSON.stringify(view(w.store, w.id, v)), v).not.toMatch(/NaN|undefined/); });
});
