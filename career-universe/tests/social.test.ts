import { describe, expect, it } from "vitest";
import { dumpCareer, importDump, rewindTo } from "../server/db/history.ts";
import { addDays } from "../shared/dates.ts";
import { coachInput, setup } from "./helpers.ts";

const match = (o: object = {}) => ({ date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf: 2, ga: 0, minutes: 90, started: true, goals: 1, rating: 8, ...o });
const pic = (n: number) => ({ id: `pic-${n}`, w: 1200, h: 900 });
const posts = (w: ReturnType<typeof setup>, where = "1=1") => w.all(`SELECT * FROM social_post WHERE career_id=? AND ${where} ORDER BY rowid`);

describe("Bilder auf Social Media", () => {
  it("postet Bilder mit und ohne Text und lehnt Unfug ab", () => {
    const w = setup(); w.run("social.post", { text: "", pictures: [pic(1), pic(2)] }); w.run("social.post", { text: "Schöner Abend", pictures: [pic(3)] });
    const own = posts(w, "own_post=1"); expect(own.map((p) => p.pictures)).toEqual([[pic(1), pic(2)], [pic(3)]]);
    const under = posts(w, `parent_id='${own[0]!.id}'`); expect(under.length).toBeGreaterThan(1); expect(new Set(under.map((x) => x.text)).size).toBe(under.length);
    expect(() => w.run("social.post", { text: "" })).toThrow(); expect(() => w.run("social.post", { text: "x", pictures: [] })).toThrow();
    expect(() => w.run("social.post", { text: "", pictures: [1, 2, 3, 4, 5].map(pic) })).toThrow(/vier Bilder/);
    for (const id of ["https://example.org/a.jpg", "../x", "\"><img>", ""]) expect(() => w.run("social.post", { text: "hallo", pictures: [{ id, w: 1, h: 1 }] })).toThrow();
    w.store.close();
  });
  it("löscht nur eigene Beiträge samt Kommentaren, lässt sich zurückspulen und zahlt nicht doppelt aus", () => {
    const w = setup(); w.run("match.save", match()); const foreign = posts(w, "own_post=0")[0]!; expect(() => w.run("social.delete", { id: foreign.id })).toThrow(/nur eigene/);
    const others = posts(w).length; w.run("social.post", { text: "Weg damit", pictures: [pic(9)] }); const p = posts(w, "own_post=1")[0]!;
    const r = w.run("social.delete", { id: p.id }); expect(r.result).toEqual({ pictures: ["pic-9"] }); expect(posts(w)).toHaveLength(others);
    rewindTo(w.store, w.id, w.one("SELECT MAX(id) n FROM action WHERE career_id=?")!.n); expect(posts(w, "own_post=1")[0]!.pictures).toEqual([pic(9)]);
    const gains = () => w.one("SELECT COUNT(*) n FROM effect_log WHERE career_id=? AND reason='Reichweite eigener Beitrag'")!.n;
    for (let i = 0; i < 8; i++) { w.run("social.post", { text: `Beitrag Nummer ${i}` }); w.run("social.delete", { id: posts(w, "own_post=1 AND pictures_json IS NULL").at(-1)!.id }); } expect(gains()).toBeLessThanOrEqual(3);
    w.store.close();
  });
  it("Bilder und Grafiken überstehen Export und Import", () => {
    const w = setup(); w.run("match.save", match()); w.run("social.post", { text: "", pictures: [pic(4)] });
    const id = importDump(w.store, JSON.parse(JSON.stringify(dumpCareer(w.store, w.id))), "Kopie"), of = (c: string) => w.store.all("SELECT text, pictures_json, card_json FROM social_post WHERE career_id=? ORDER BY rowid", c); expect(of(id)).toEqual(of(w.id)); w.store.close();
  });
});

describe("Internationale Beiträge", () => {
  it("Vereine und große Seiten reagieren auf ein starkes Spiel mit den echten Zahlen", () => {
    const w = setup(); w.run("match.save", match({ goals: 3, gf: 4, ga: 1, rating: 9.5 }));
    const club = posts(w, "kind='club'"), media = posts(w, "kind='media'"); expect(club.length).toBeGreaterThan(0); expect(media.some((p) => p.handle === "433")).toBe(true);
    const result = club.find((p) => p.card?.t === "result")!.card; expect([result.x, result.y].sort()).toEqual([1, 4]); expect(media.find((p) => p.card?.t === "player")!.card.big).toBe("3");
    for (const p of posts(w)) expect(`${p.text}${JSON.stringify(p.card ?? "")}`).not.toMatch(/\{\w+\}|undefined|null|NaN/);
    const m = w.one("SELECT id FROM match WHERE career_id=?")!; w.run("match.reset", { id: m.id }); expect(posts(w, "source_type='match' AND kind IN ('club','media','comment')")).toHaveLength(0); w.store.close();
  });
  it("spricht nach Pokalspielen nicht von Punkten", () => { const w = setup(); for (let i = 0; i < 8; i++) w.run("match.save", match({ date: addDays("2026-08-22", i * 5), competition: "DFB-Pokal", opponent: i % 2 ? "RB Leipzig" : "FC Augsburg", gf: i % 3, ga: 1, goals: 0 })); for (const p of posts(w, "source_type='match'")) expect(p.text).not.toMatch(/punkt|points/i); w.store.close(); });
  it("füllt den Alltag, ohne Ergebnisse anderer Vereine zu behaupten oder sich zu wiederholen", () => {
    for (const input of [undefined, coachInput]) {
      const w = input ? setup(input) : setup(); for (let i = 0; i < 12; i++) w.run("time.week"); const l = posts(w, "kind IN ('club','media')"); expect(l.length).toBeGreaterThan(12); expect(new Set(l.map((p) => p.author)).size).toBeGreaterThan(6);
      for (const p of l) { expect(p.text).not.toMatch(/\d\s?[:–-]\s?\d|\{\w+\}/); expect(p.source_id).toBeNull(); }
      const t = l.map((p) => p.text); for (let i = 6; i < t.length; i++) expect(t.slice(i - 6, i)).not.toContain(t[i]); w.store.close();
    }
  });
  it("Saisonzahlen großer Seiten stimmen mit der Statistik samt Vorgeschichte überein", () => {
    const w = setup(); w.run("baseline.save", { rows: [{ season_label: w.one("SELECT label FROM season WHERE career_id=?")!.label, club_name: "SC Freiburg", competition: "Bundesliga", apps: 4, goals: 6 }] }); let goals = 6, seen = 0;
    for (let i = 0; i < 10; i++) { goals += 2; w.run("match.save", match({ date: addDays("2026-08-22", i * 7), goals: 2, gf: 3, ga: 1, opponent: i % 2 ? "RB Leipzig" : "FC Augsburg" })); const s = posts(w, "card_json LIKE '%GOALS%games%'").at(-1); if (s && s.date === addDays("2026-08-22", i * 7)) { seen++; expect(s.card).toMatchObject({ big: String(goals) }); expect(s.card.sub).toContain(`${5 + i} games`); } }
    expect(seen).toBeGreaterThan(1); w.store.close();
  });
  it("alte nachgetragene Spiele fluten den Feed nicht", () => { const w = setup(); w.run("time.week"); w.run("time.week"); w.run("time.week"); const n = posts(w, "source_type='match' AND kind IN ('club','media')").length; w.run("match.save", match({ date: w.one("SELECT date(game_date,'-15 day') d FROM career WHERE id=?")!.d })); expect(posts(w, "source_type='match' AND kind IN ('club','media')")).toHaveLength(n); w.store.close(); });
});
