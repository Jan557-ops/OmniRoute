import { describe, expect, it } from "vitest";
import { dumpCareer, importDump, rewindTo } from "../server/db/history.ts";
import { addDays } from "../shared/dates.ts";
import { FAMOUS, famousBy, FORMER } from "../server/data/cast.ts";
import { STAR_UNDER, STARS } from "../server/data/stars.ts";
import { FOLK, folkBy } from "../server/data/comments.ts";
import { missing, under } from "../server/data/under.ts";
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

describe("Kommentare, Stars und Creator", () => {
  const all = (p: any): any[] => (p.thread ?? []).flatMap((c: any) => [c, ...(c.r ?? [])]);
  it("die Besetzung ist eindeutig und zu jedem Beitrag gibt es passende Kommentare", () => {
    expect(new Set([...FAMOUS, ...FOLK].map((f) => f.h)).size).toBe(FAMOUS.length + FOLK.length); expect(missing()).toEqual([]);
    const t = [...FAMOUS.filter((f) => f.kind === "creator").flatMap((f) => f.posts), ...STAR_UNDER.keys()]; expect(new Set(t).size).toBe(t.length); for (const x of t) expect(under(x).length, x).toBeGreaterThan(0);
  });
  it("Stars sind echte Fußballer mit erfundenen Kontonamen und genug eigenen Beiträgen", () => {
    expect(STARS.length).toBeGreaterThan(200); for (const s of STARS) { expect(s.h).toMatch(/^[a-z0-9]+\.cu$/); expect(s.posts.length, s.n).toBeGreaterThan(2); expect(s.what).not.toContain("undefined"); for (const t of s.posts) expect(t).not.toMatch(/::|\|/); }
    // Über andere echte Leute, Vereine oder Ergebnisse behaupten sie nichts.
    const names = STARS.map((s) => s.n.split(" ").at(-1)!).filter((n) => n.length > 4); for (const t of STAR_UNDER.keys()) { expect(names.filter((n) => t.includes(n)), t).toEqual([]); expect(t).not.toMatch(/\d+\s?:\s?\d+/); }
  });
  it("in alten Spielständen machen erfundene Sportler Platz, Gelikes bleibt", () => {
    const w = setup(); w.run("time.week"); const l = posts(w, "kind='star' AND parent_id IS NULL"), [a, b] = [FORMER[0]!, FORMER[1]!]; expect(l.length).toBeGreaterThan(3); expect(l.every((p) => p.handle.endsWith(".cu"))).toBe(true);
    const put = (p: any, f: any, liked: number) => w.store.run("UPDATE social_post SET handle=?, author=?, text=?, liked=? WHERE id=?", f.h, f.n, f.posts[0], liked, p.id); put(l[0], a, 0); put(l[1], b, 1);
    const c = posts(w, "kind='creator' AND thread_json IS NOT NULL")[0]!; w.store.run("UPDATE social_post SET thread_json=? WHERE id=?", JSON.stringify([{ h: a.h, t: "alt", l: 3 }, ...c.thread]), c.id); w.store.run("DELETE FROM story_flag WHERE career_id=? AND name='stars_v1'", w.id); w.run("time.day");
    expect(posts(w, `handle='${a.h}'`)).toHaveLength(0); expect(posts(w, `handle='${b.h}'`)).toHaveLength(1); expect(posts(w, `id='${c.id}'`)[0]!.thread.map((x: any) => x.h)).not.toContain(a.h); w.store.close();
  });
  it("Mitspieler aus deiner Mannschaft kommentieren als Mitspieler", () => {
    const w = setup(), s = STARS.find((x) => x.lang === "es")!; w.run("team.add", { rows: [{ name: s.n }] }); let hit = 0; for (let i = 0; i < 25; i++) { w.run("social.post", { text: `Weiter geht’s, Teil ${i}` }); w.run("time.day"); } for (const p of posts(w, "own_post=1 AND parent_id IS NULL")) hit += all(p).filter((c) => c.h === s.h).length; expect(hit).toBeGreaterThan(1); w.store.close();
  });
  it("unter Beiträgen ist viel los: jede Person einmal, nichts doppelt, keine offenen Platzhalter", () => {
    const w = setup(); for (let i = 0; i < 5; i++) { w.run("match.save", match({ date: addDays("2026-08-22", i * 7), goals: i % 4, gf: i % 4 + (i % 2), ga: i % 3, venue: i % 2 ? "A" : "H" })); w.run("social.post", { text: `Weiter geht’s, Teil ${i}`, ...(i % 2 ? { pictures: [pic(i)] } : {}) }); w.run("time.to", { date: addDays("2026-08-22", i * 7 + 6) }); }
    const l = posts(w, "parent_id IS NULL"), n = (k: string) => l.filter((p) => p.kind === k); expect(n("star").length).toBeGreaterThan(8); expect(n("creator").length).toBeGreaterThan(8);
    for (const p of l) { const c = all(p); if (p.kind !== "fan") expect(c.length, p.text).toBeGreaterThan(5); expect(new Set(c.map((x) => x.h)).size).toBe(c.length); expect(new Set((p.thread ?? []).map((x: any) => x.t)).size).toBe((p.thread ?? []).length); for (const x of c) { expect(x.t).not.toMatch(/\{\w+\}|>>|undefined|null|NaN/); expect(famousBy.has(x.h) || folkBy.has(x.h) || !!x.a, x.h).toBe(true); } }
    // Aufeinanderfolgende eigene Beiträge bekommen verschiedene Kommentare.
    const own = l.filter((p) => p.own_post); for (let i = 1; i < own.length; i++) { const a = new Set(all(own[i - 1]).map((x) => x.t)); expect(all(own[i]).filter((x) => a.has(x.t)).length).toBeLessThan(3); } w.store.close();
  });
  it("bekannte Leute nennen nur eingetragene Zahlen und verschwinden mit dem gelöschten Ergebnis", () => {
    const w = setup(); for (let i = 0; i < 6; i++) w.run("match.save", match({ date: addDays("2026-08-22", i * 7), goals: 3, gf: 4, ga: 1, rating: 9.7 })); const l = posts(w, "kind IN ('star','creator') AND source_type='match'"); expect(l.length).toBeGreaterThan(5);
    for (const p of l) for (const [, a, b] of p.text.matchAll(/(\d+)\s?:\s?(\d+)/g)) expect([a, b]).toEqual(["4", "1"]);
    for (const m of w.all("SELECT id FROM match WHERE career_id=?")) w.run("match.reset", { id: m.id }); expect(posts(w, "kind IN ('star','creator') AND source_type='match'")).toHaveLength(0); w.store.close();
  });
  it("wer angesprochen wird, antwortet selbst, und wiederholt sich dabei nicht", () => {
    const w = setup(); w.run("time.week"); const p = posts(w, "kind IN ('star','creator')").at(-1)!, to = all(p)[0].h; const seen: string[] = []; for (let i = 0; i < 6; i++) w.run("social.reply", { id: p.id, text: `Hallo ${i}`, to });
    const k = posts(w, `parent_id='${p.id}'`), back = k.filter((x) => x.handle === to); expect(back.length).toBeGreaterThan(2); for (const x of back) { expect(seen).not.toContain(x.text); seen.push(x.text); } expect(k.find((x) => x.own_post)!.text).toBe(`@${to} Hallo 0`);
    w.run("social.like", { id: back[0]!.id }); expect(posts(w, `id='${back[0]!.id}'`)[0]!.liked).toBe(1); w.store.close();
  });
  it("ältere Spielstände bekommen Kommentare nachgereicht, der Feed wächst nicht ohne Ende", () => {
    const w = setup(); w.run("time.week"); w.store.run("UPDATE social_post SET thread_json=NULL WHERE career_id=?", w.id); w.store.run("DELETE FROM story_flag WHERE career_id=? AND name='talk_v1'", w.id); w.run("time.day"); expect(posts(w, "thread_json IS NOT NULL").length).toBeGreaterThan(5);
    const old = posts(w, "kind IN ('star','creator')")[0]!; w.run("social.like", { id: old.id }); for (let i = 0; i < 10; i++) w.run("time.to", { date: addDays(w.store.one("SELECT game_date d FROM career WHERE id=?", w.id)!.d, 30) }); expect(posts(w, `id='${old.id}'`)).toHaveLength(1); expect(posts(w, "kind IN ('star','creator') AND liked=0 AND date<'2026-08-01'")).toHaveLength(0); w.store.close();
  }, 30_000);
});
