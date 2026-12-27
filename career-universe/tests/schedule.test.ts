import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { blockedBy, dayMeant, missedTraining, planDays } from "../shared/schedule.ts";
import { Ctx } from "../server/engine/context.ts";
import { schedule } from "../server/engine/schedule.ts";
import { askedPlan, clearClashes, dayFull, heard, together } from "../server/engine/outings.ts";
import { VIEWS } from "../server/views.ts";
import { setup, type World } from "./helpers.ts";

const today = (w: World) => w.one("SELECT game_date d FROM career WHERE id=?")!.d as string, ctx = (w: World) => new Ctx(w.store, w.id), day = (w: World, n: number) => addDays(today(w), n);
const partner = (w: World) => { w.run("person.save", { name: "Kim Muster", role: "family", bio: "Freundin seit 2025" }); return w.one("SELECT * FROM person WHERE career_id=? AND name='Kim Muster'")!; };
const plan = (w: World, date: string, venue = "H", opponent = "FC Augsburg") => w.run("match.plan", { date, competition: "Bundesliga", opponent, venue });
const season = () => { const w = setup(); w.run("time.to", { date: "2026-09-01" }); return w; };

describe("Terminplan", () => {
  it("leitet Training, Reise und freie Tage aus den Spielen ab", () => {
    const l = planDays("2026-09-07", 14, { club: true, matches: [{ date: "2026-09-12", opponent: "A", venue: "A" }, { date: "2026-09-19", opponent: "B", venue: "H" }] }), kind = (d: string) => l.find((x) => x.date === d)!.kind;
    expect(kind("2026-09-08")).toBe("double"); expect(kind("2026-09-11")).toBe("travel"); expect(kind("2026-09-12")).toBe("match"); expect(kind("2026-09-13")).toBe("recovery"); expect(kind("2026-09-14")).toBe("free"); expect(kind("2026-09-18")).toBe("final"); expect(missedTraining(l.slice(0, 5))).toBe(6);
    const hurt = planDays("2026-09-07", 3, { club: true, matches: [], hurt: [{ from: "2026-09-07", until: "2026-09-09" }] }); expect(hurt.map((x) => x.kind)).toEqual(["rehab", "rehab", "training"]);
  });
  it("versteht, welcher Tag gemeint ist", () => { const t = "2026-09-09"; /* Mittwoch */ expect(dayMeant("morgen kino?", t)).toBe("2026-09-10"); expect(dayMeant("guten morgen", t)).toBe(t); expect(dayMeant("übermorgen essen", t)).toBe("2026-09-11"); expect(dayMeant("am freitag was machen", t)).toBe("2026-09-11"); expect(dayMeant("am wochenende", t)).toBe("2026-09-12"); });
  it("sperrt Unternehmungen an Spiel- und Reisetagen", () => {
    const w = season(), p = partner(w), at = day(w, 5); plan(w, at, "A"); const book = (date: string, outing = "kino") => () => w.run("chat.outing", { person_id: p.id, outing, date }); expect(book(at)).toThrow(/auswärts gegen FC Augsburg/); expect(book(addDays(at, -1))).toThrow(/reist/); expect(book(addDays(at, 2))).not.toThrow();
    const l = schedule(ctx(w), today(w), 10); expect(blockedBy(l[5], { id: "kino", kind: "kino" })).toBeTruthy(); expect((VIEWS.phone!(ctx(w)) as any).plan.length).toBeGreaterThan(30); w.store.close();
  });
  it("Kontakte kennen den Plan: lehnen am Spieltag ab, nennen einen anderen Tag, antworten auf Fragen danach", () => {
    const w = season(), p = partner(w); plan(w, day(w, 1), "A", "SV Werder Bremen"); const c = ctx(w), no = dayFull(c, p, "essen", "lass morgen was essen gehen"); expect(no).toBeTruthy(); expect(no!.why).toMatch(/Bremen/); expect(no!.text).not.toMatch(/\{/);
    w.run("chat.free", { person_id: p.id, text: "lass morgen was essen gehen" }); const m = w.one("SELECT text FROM message WHERE career_id=? AND person_id=? AND direction='in' ORDER BY rowid DESC LIMIT 1", p.id)!; expect(m.text).not.toMatch(/\{/); expect(heard(ctx(w), p, "hab gerade training")).toBeTruthy(); expect(JSON.stringify(askedPlan(ctx(w), p, "weißt du wann ich spiele?"))).toMatch(/Bremen/); expect(together(ctx(w), p)).toMatch(/Terminplan.*SV Werder Bremen/s); w.store.close();
  });
  it("ein neues Spiel am selben Tag sagt die Verabredung ab, ohne dass jemand sauer ist", () => {
    const w = season(), p = partner(w), at = day(w, 6); w.run("chat.outing", { person_id: p.id, outing: "kino", date: at }); const s = w.one("SELECT sympathy s FROM relationship WHERE career_id=? AND person_id=?", p.id)!.s; plan(w, at, "A"); w.run("time.to", { date: addDays(at, 1) }); expect(w.one("SELECT status FROM appointment WHERE career_id=? AND ref_id=? AND date=?", p.id, at)!.status).toBe("cancelled"); expect(w.one("SELECT sympathy s FROM relationship WHERE career_id=? AND person_id=?", p.id)!.s).toBeGreaterThanOrEqual(s - 1); clearClashes(ctx(w)); w.store.close();
  });
  it("der Trainer meldet sich, wenn für eine Reise Training ausfällt", () => {
    const w = season(); w.run("finance.manual", { amount: 100_000, category: "other", text: "Testgeld" }); const coach = w.one("SELECT id FROM person WHERE career_id=? AND role='coach' AND active=1"); expect(coach).toBeTruthy(); w.run("travel.flight", { site: "lifthansa", dest: "rom", start: day(w, 6), end: day(w, 10), cabin: "eg", extras: [], people: [] }); expect(w.one("SELECT text FROM message WHERE career_id=? AND person_id=? AND source_type='trip'", coach!.id)?.text).toMatch(/Einheiten|Training/); w.store.close();
  });
});
