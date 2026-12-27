import { describe, expect, it } from "vitest";
import { parseRoster } from "../shared/roster.ts";
import { restoreCheckpoint } from "../server/db/history.ts";
import { previewImport } from "../server/import.ts";
import { goBack } from "../server/engine/goback.ts";
import { view } from "../server/views.ts";
import { setup, snapshot, type World } from "./helpers.ts";

const V = (w: World, n: string): any => view(w.store, w.id, n), date = (w: World) => w.one("SELECT game_date d FROM career WHERE id=?")!.d;
const integrity = (w: World) => expect(w.store.db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
const game = (d: string, opponent: string, o = {}) => ({ date: d, competition: "Bundesliga", opponent, venue: "H", gf: 2, ga: 1, minutes: 90, goals: 1, assists: 0, rating: 8, ...o });
const names = (w: World, status: string) => V(w, "matchday").matches.filter((m: any) => m.status === status).map((m: any) => m.opponent).sort();

describe("Im Datum zurückgehen", () => {
  it("trifft genau den Tag, auch mitten in einem Sprung, und entspricht dem Stand von damals", () => {
    const a = setup(), b = setup(); for (const w of [a, b]) w.run("time.to", { date: "2026-08-20" });
    a.run("time.to", { date: "2026-09-20" }); goBack(a.store, a.id, "2026-08-20"); expect(date(a)).toBe("2026-08-20"); expect(V(a, "finance").balance).toEqual(V(b, "finance").balance); expect(a.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND date>'2026-08-20'")!.n).toBe(0); integrity(a);
    a.run("time.to", { date: "2026-10-01" }); goBack(a.store, a.id, "2026-09-03"); expect(date(a)).toBe("2026-09-03"); integrity(a); a.run("time.week"); expect(date(a)).toBe("2026-09-10"); integrity(a); a.store.close(); b.store.close();
  });
  it("Ergebnisse danach werden wieder offen, frühere und alle geplanten Spiele bleiben", () => {
    const w = setup(); w.run("time.to", { date: "2026-08-15" }); w.run("match.save", game("2026-08-15", "SC Freiburg")); w.run("match.save", game("2026-08-22", "FC Augsburg")); w.run("match.save", game("2026-08-29", "Hamburger SV"));
    w.run("match.plan", { date: "2026-10-03", competition: "Bundesliga", opponent: "VfB Stuttgart", venue: "A" });
    expect(V(w, "back").games.map((g: any) => g.opponent)).toEqual(expect.arrayContaining(["FC Augsburg", "Hamburger SV"]));
    expect(goBack(w.store, w.id, "2026-08-24")).toEqual({ reopened: 1 }); expect(names(w, "played")).toEqual(["FC Augsburg", "SC Freiburg"]); expect(names(w, "planned")).toEqual(["Hamburger SV", "VfB Stuttgart"]);
    expect(V(w, "matchday").matches.find((m: any) => m.opponent === "Hamburger SV").gf).toBeNull(); integrity(w);
    const m = V(w, "matchday").matches.find((x: any) => x.opponent === "Hamburger SV"); w.run("match.save", { id: m.id, ...game("2026-08-29", "Hamburger SV", { gf: 0, ga: 0, goals: 0 }) }); expect(names(w, "played")).toHaveLength(3); integrity(w); w.store.close();
  });
  it("ein später nachgetragenes Ergebnis von früher bleibt und zählt", () => {
    const w = setup(); w.run("time.to", { date: "2026-09-20" }); w.run("match.save", game("2026-08-22", "FC Augsburg")); goBack(w.store, w.id, "2026-09-01");
    expect(date(w)).toBe("2026-09-01"); expect(V(w, "matchday").matches[0]).toMatchObject({ opponent: "FC Augsburg", status: "played", gf: 2, ga: 1, goals: 1 }); integrity(w); w.store.close();
  });
  it("Mannschaft, Personen und Einstellungen bleiben, auch beim zweiten Mal", () => {
    const w = setup(); w.run("time.to", { date: "2026-09-20" }); w.run("team.add", { rows: parseRoster("Startelf\nTom Muster IV 82\nBank\nLeo Test ST 79") }); w.run("career.settings", { notes: "Fahre Fahrrad" }); w.run("person.save", { role: "friend", name: "Kim Probe" });
    for (const d of ["2026-09-10", "2026-08-25"]) { goBack(w.store, w.id, d); const t = V(w, "team").players; expect(t.find((p: any) => p.name === "Tom Muster"), d).toMatchObject({ position: "IV", overall: 82, lineup: "start" }); expect(t.find((p: any) => p.name === "Leo Test")).toMatchObject({ lineup: "bench" }); expect(w.one("SELECT COUNT(*) n FROM person WHERE career_id=? AND name='Kim Probe'")!.n).toBe(1); expect(w.one("SELECT settings_json s FROM career WHERE id=?")!.s).toContain("Fahre Fahrrad"); integrity(w); }
    w.store.close();
  });
  it("der verlassene Stand liegt als Checkpoint bereit", () => {
    const w = setup(); w.run("time.to", { date: "2026-08-22" }); w.run("match.save", game("2026-08-22", "FC Augsburg")); const s = snapshot(w); goBack(w.store, w.id, "2026-08-12");
    restoreCheckpoint(w.store, w.id, V(w, "saves").checkpoints[0].id); expect(date(w)).toBe("2026-08-22"); expect(snapshot(w)).toEqual(s); w.store.close();
  });
  it("lehnt heute, die Zukunft und zu frühe Tage ab, ohne etwas zu ändern", () => {
    const w = setup(), first = date(w); w.run("time.week"); const s = snapshot(w); expect(V(w, "back").min).toBe(first);
    for (const d of [date(w), "2027-01-01", "2020-01-01"]) expect(() => goBack(w.store, w.id, d)).toThrow(); expect(snapshot(w)).toEqual(s); expect(date(w)).not.toBe(first); goBack(w.store, w.id, first); expect(date(w)).toBe(first); w.store.close();
  });
  it("geht auch nach dem Saisonende", () => {
    const w = setup(); w.run("time.to", { date: "2027-06-30" }); expect(V(w, "shell").season.over).toBe(true); goBack(w.store, w.id, "2027-05-01"); expect(V(w, "shell").season.over).toBe(false); expect(date(w)).toBe("2027-05-01"); integrity(w); w.store.close();
  });
});

describe("Spiele ohne Ergebnis", () => {
  it("Import ohne Tore plant das Spiel nur und lässt die Zeit stehen", () => {
    const w = setup(), d = date(w), p = previewImport("matches", "Datum;Wettbewerb;Gegner;Ort\n22.08.2026;Bundesliga;FC Augsburg;H"); expect(p.rows[0]!.errors).toEqual([]);
    w.run("import.commit", { kind: "matches", rows: p.rows.map((r) => r.values) }); expect(date(w)).toBe(d); expect(V(w, "matchday").matches[0]).toMatchObject({ opponent: "FC Augsburg", status: "planned", gf: null, ga: null }); w.store.close();
  });
  it("ein halbes Ergebnis fällt in der Prüfung auf", () => { expect(previewImport("matches", "Datum;Wettbewerb;Gegner;Ort;Eigene Tore\n22.08.2026;Bundesliga;FC Augsburg;H;2").rows[0]!.errors.join()).toMatch(/Gegentore fehlen/); });
});
