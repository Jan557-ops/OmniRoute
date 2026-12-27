import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { chatTurn } from "../server/chat-voice.ts";
import { Ctx } from "../server/engine/context.ts";
import { goBack } from "../server/engine/goback.ts";
import { schedule } from "../server/engine/schedule.ts";
import { hurtNow, hurtOn } from "../server/engine/injury.ts";
import { eligible, storyFacts } from "../server/engine/story.ts";
import { VIEWS } from "../server/views.ts";
import { saysHurt } from "../src/injury.tsx";
import { coachInput, player, setup, type World } from "./helpers.ts";

const ctx = (w: World) => new Ctx(w.store, w.id), today = (w: World) => ctx(w).date, day = (w: World, n: number) => addDays(today(w), n);
const start = (seed = "verletzt") => {
  const w = setup({ ...player, seed }); w.run("time.to", { date: "2026-09-01" });
  for (const [name, role, bio] of [["Kim Muster", "family", "Freundin seit 2025"], ["Mara Muster", "family", "Mutter"], ["Tom Muster", "family", "Bruder"], ["Ole Beispiel", "friend", "Kumpel seit der Schule"]] as const) w.run("person.save", { name, role, bio });
  return w;
};
const plan = (w: World, date: string, opponent = "FC Augsburg", o = {}) => w.run("match.plan", { date, competition: "Bundesliga", opponent, venue: "H", ...o });
const save = (w: World, date: string, o: Record<string, unknown> = {}) => { const m = w.one("SELECT * FROM match WHERE career_id=? AND date=?", date); return w.run("match.save", { ...(m ? { id: m.id } : {}), date, competition: "Bundesliga", opponent: m?.opponent ?? "FC Augsburg", venue: "H", gf: 2, ga: 1, minutes: 90, started: true, ...o }); };
const said = (w: World, from: string) => w.all("SELECT m.text, m.options_json, m.date, p.name FROM message m LEFT JOIN person p ON p.id=m.person_id WHERE m.career_id=? AND m.direction='in' AND m.channel='chat' AND m.date>=? ORDER BY m.rowid", from);
/** Sätze, die nur jemand schreibt, der glaubt, dass du gespielt oder trainiert hast. */
const WRONG = /dusch|warmmachen|umgezogen|verschwitzt|auslaufen|abschlusstraining|gar nicht gespielt|auf die bank|auf der bank|bank\?|nicht gespielt|vergessen\?|ich brauche dich frisch|plan ein anderer|viel (glück|erfolg)|schuhe an|zwei einheiten|zweimal training|wie war training|im training|beim training|vom training|nach dem training|getunnelt|muskelkater|sprint|trikot an|treffpunkt|gut gespielt|blamier/i;

describe("Verletzung", () => {
  it("wird einmal eingetragen und gilt dann überall", () => {
    const w = start(), game = day(w, 4); plan(w, game);
    w.run("health.injury", { injury: "Verstauchter Knöchel", days: 10 });
    const h = hurtNow(ctx(w))!; expect(h).toMatchObject({ name: "Verstauchter Knöchel", until: day(w, 10) });
    const l = schedule(ctx(w), today(w), 12), g = l.find((d) => d.date === game)!;
    expect(l.slice(0, 10).every((d) => d.kind === "rehab")).toBe(true); expect(l[10]!.kind).not.toBe("rehab"); expect(g.missed).toBe(true); expect(g.opp).toBe("FC Augsburg");
    expect((VIEWS.shell!(ctx(w)) as any).injury).toMatchObject({ name: "Verstauchter Knöchel", days: 10 }); expect((VIEWS.matchday!(ctx(w)) as any).hurt).toEqual([expect.objectContaining({ from: today(w), until: day(w, 10) })]); w.store.close();
  });
  it("bleibt bestehen, wenn die Mannschaft ohne dich spielt, und bestraft dich nicht dafür", () => {
    const w = start(), game = day(w, 4); plan(w, game); w.run("health.injury", { injury: "Zerrung", days: 12 }); w.run("time.to", { date: game });
    const until = hurtNow(ctx(w))!.until, note = w.one("SELECT title, text FROM alert WHERE career_id=? AND kind='matchday' ORDER BY rowid DESC LIMIT 1")!; expect(note.title).toMatch(/ohne dich/); expect(note.text).toMatch(/verletzt/i);
    save(w, game, { minutes: undefined, started: undefined });
    expect(w.one("SELECT minutes FROM match WHERE career_id=? AND date=?", game)!.minutes).toBe(0); expect(hurtNow(ctx(w))!.until).toBe(until);
    expect(w.one("SELECT COUNT(*) n FROM effect_log WHERE career_id=? AND reason LIKE 'Ohne Einsatz%'")!.n).toBe(0); w.store.close();
  });
  it("aus einem Spiel gilt sie bis zum Ende, auch wenn spätere Spiele bearbeitet werden", () => {
    const w = start(), a = day(w, 3), b = addDays(a, 7); plan(w, a); plan(w, b, "RB Leipzig"); w.run("time.to", { date: a });
    save(w, a, { minutes: 60, injury: "Rippenprellung", injury_days: 14 }); expect(hurtNow(ctx(w))!.until).toBe(addDays(a, 14)); expect(hurtOn(ctx(w), a)).toBeUndefined();
    w.run("time.to", { date: b }); save(w, b, { minutes: 0, started: false }); save(w, b, { minutes: 0, started: false, gf: 3 }); expect(hurtNow(ctx(w))!.until).toBe(addDays(a, 14));
    save(w, a, { minutes: 90 }); expect(hurtNow(ctx(w))).toBeUndefined(); expect(w.one("SELECT injury FROM persona_state WHERE career_id=?")!.injury).toBeNull(); w.store.close();
  });
  it("endet, wenn du wieder spielst, von Hand auf fit stellst oder die Zeit um ist", () => {
    const w = start(), a = day(w, 5); plan(w, a); w.run("health.injury", { injury: "Zerrung", days: 20 }); w.run("time.to", { date: a }); save(w, a); expect(hurtNow(ctx(w))).toBeUndefined();
    w.run("health.injury", { injury: "Wadenprobleme", days: 9 }); expect(hurtNow(ctx(w))?.name).toBe("Wadenprobleme"); w.run("time.to", { date: day(w, 3) }); w.run("health.fit"); expect(hurtNow(ctx(w))).toBeUndefined(); expect(schedule(ctx(w), today(w), 1)[0]!.kind).not.toBe("rehab"); expect(() => w.run("health.fit")).toThrow(/nicht verletzt/);
    w.run("health.injury", { injury: "Zerrung", days: 5 }); w.run("time.to", { date: day(w, 5) }); expect(hurtNow(ctx(w))).toBeUndefined(); w.store.close();
  });
  it("lässt sich verkürzen und verlängern, ohne dass alle nochmal erschrecken", () => {
    const w = start(), from = today(w); w.run("health.injury", { injury: "Zerrung", days: 14 }); w.run("time.to", { date: day(w, 2) }); const n = said(w, from).length;
    w.run("health.injury", { injury: "Zerrung", days: 4 }); expect(hurtNow(ctx(w))).toMatchObject({ since: from, until: day(w, 4) }); expect(said(w, from).length).toBe(n); w.store.close();
  });
  it("aus einem alten Spielstand wird erkannt, auch wenn sie bei jedem Spiel neu eingetragen wurde", () => {
    const w = start(), a = day(w, 3), b = addDays(a, 7); w.run("time.to", { date: a }); save(w, a, { injury: "Knöchel", injury_days: 10 }); w.run("time.to", { date: b }); save(w, b, { minutes: 90, injury: "Knöchel", injury_days: 8 });
    expect(hurtNow(ctx(w))).toMatchObject({ since: a, until: addDays(b, 8) }); save(w, b, { minutes: 0, started: false }); expect(hurtNow(ctx(w))!.until).toBe(addDays(a, 10)); w.store.close();
  });
  it("niemand schreibt vom Duschen, vom Training oder fragt, warum du nicht gespielt hast", () => {
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const w = start(seed), first = day(w, 2); w.run("time.to", { date: first }); const before = said(w, first).length; save(w, first, { minutes: 40, injury: "Muskelfaserriss", injury_days: 45, goals: 1 });
      for (let i = 1; i <= 6; i++) { const d = addDays(first, i * 7); plan(w, d, ["RB Leipzig", "Hamburger SV", "1. FC Köln"][i % 3], { venue: i % 2 ? "A" : "H", round: i === 3 ? "Viertelfinale" : null }); }
      for (let i = 1; i <= 6; i++) { const d = addDays(first, i * 7); w.run("time.to", { date: d }); save(w, d, { venue: i % 2 ? "A" : "H", minutes: 0, started: false, gf: i % 3, ga: 1 }); }
      const l = said(w, first).slice(before), bad = l.flatMap((m) => [m.text, ...(m.options ?? []).flatMap((o: any) => [o.label, o.reply])].filter((t) => t && WRONG.test(t)).map((t) => `${m.date} ${m.name}: ${t}`));
      expect(bad).toEqual([]); expect(l.length).toBeGreaterThan(8);
      const texts = l.filter((m) => m.name === "Kim Muster" && m.options).map((m) => m.text); expect(new Set(texts).size).toBe(texts.length); w.store.close();
    }
  });
  it("nach einem Finale ohne dich freuen sich alle mit dir, aber keiner tut so, als hättest du gespielt", () => {
    const w = start(), a = day(w, 5); plan(w, a, "RB Leipzig", { competition: "DFB-Pokal", round: "Finale", venue: "N" }); w.run("health.injury", { injury: "Zerrung", days: 9 }); w.run("time.to", { date: a }); save(w, a, { competition: "DFB-Pokal", round: "Finale", venue: "N", minutes: 0, started: false, gf: 4 });
    const l = w.all("SELECT text, options_json FROM message WHERE career_id=? AND source_type='match' AND direction='in'"); expect(l.length).toBeGreaterThan(2); expect(JSON.stringify(l)).not.toMatch(WRONG); w.store.close();
  });
  it("Kontakte ohne Claude verstehen, dass du nicht trainierst", () => {
    const w = start(), p = w.one("SELECT id FROM person WHERE career_id=? AND name='Kim Muster'")!, coach = w.one("SELECT id FROM person WHERE career_id=? AND role='coach' AND active=1")!; plan(w, day(w, 3), "RB Leipzig"); w.run("health.injury", { injury: "Zerrung", days: 9 });
    const say = (text: string) => { w.run("chat.free", { person_id: p.id, text }); return w.one("SELECT text FROM message WHERE career_id=? AND person_id=? AND direction='in' ORDER BY rowid DESC LIMIT 1", p.id)!.text as string; };
    expect(say("Hab gleich Reha")).not.toMatch(WRONG); expect(say("wann spiele ich wieder?")).toMatch(/Leipzig.*ohne dich/); 
    const topics = (VIEWS.phone!(ctx(w)) as any).people.find((x: any) => x.id === coach.id).topics.map((t: any) => t.id); expect(topics).not.toContain("extra"); expect(topics).not.toContain("minutes"); expect(topics).toContain("back"); expect(() => w.run("chat.topic", { person_id: coach.id, topic: "extra" })).toThrow(/verletzt/); w.store.close();
  });
  it("Claude bekommt die Verletzung und das Spiel ohne dich gesagt", () => {
    const w = start(), p = w.one("SELECT * FROM person WHERE career_id=? AND name='Kim Muster'")!; plan(w, today(w), "RB Leipzig"); w.run("health.injury", { injury: "Verstauchter Knöchel", days: 9 });
    const u = chatTurn(ctx(w), p, "hey", "").user; expect(u).toMatch(/VERLETZT: Verstauchter Knöchel/); expect(u).toMatch(/ohne Test Spieler/); expect(u).not.toMatch(/Test Spieler spielt heute/); w.run("health.fit"); expect(chatTurn(ctx(w), p, "hey", "").user).not.toMatch(/VERLETZT/); w.store.close();
  });
  it("Ereignisse auf dem Trainingsplatz und Vorberichte pausieren", () => {
    const w = start(); w.run("health.injury", { injury: "Zerrung", days: 60 }); const facts = { ...storyFacts(ctx(w)), age: 25, apps: 9, goals: 5, matches: 9, morale: 60, form: 8, fitness: 40 }, l = eligible(ctx(w), facts).map((t) => t.id);
    for (const id of ["p_prank", "p_mentor", "p_penalty_dispute", "p_hot_streak"]) expect(l).not.toContain(id); expect(l).toContain("p_injury_doubt");
    for (let i = 1; i < 8; i++) plan(w, day(w, i * 7), "RB Leipzig"); w.run("time.to", { date: day(w, 50) }); expect(w.one("SELECT COUNT(*) n FROM interview WHERE career_id=? AND kind='preview'")!.n).toBe(0); w.store.close();
  });
  it("geht beim Zurückspulen mit zurück", () => {
    const w = start(); w.run("time.to", { date: day(w, 3) }); w.run("health.injury", { injury: "Zerrung", days: 30 }); w.run("time.to", { date: day(w, 3) }); const d = today(w); goBack(w.store, w.id, addDays(d, -1)); expect(hurtNow(ctx(w))?.name).toBe("Zerrung"); goBack(w.store, w.id, addDays(d, -5)); expect(hurtNow(ctx(w))).toBeUndefined(); w.store.close();
  });
  it("Reisen und Verabredungen gehen auch an Spieltagen, die du verpasst", () => {
    const w = start(), p = w.one("SELECT id FROM person WHERE career_id=? AND name='Kim Muster'")!; plan(w, day(w, 3), "RB Leipzig", { venue: "A" });
    const book = () => w.run("chat.outing", { person_id: p.id, outing: "film", date: day(w, 3) }); expect(book).toThrow(/spielst du auswärts/); w.run("health.injury", { injury: "Zerrung", days: 9 }); expect(book).not.toThrow(); w.run("time.day"); expect(w.one("SELECT status FROM appointment WHERE career_id=? AND plan='film'")!.status).toBe("planned"); w.store.close();
  });
  it("steht der Eintrag am Spieltag schon da und du hast doch gespielt, ist es in dem Spiel passiert", () => {
    const w = start(), a = day(w, 2); plan(w, a); w.run("time.to", { date: a }); w.run("health.injury", { injury: "Zerrung", days: 8 }); save(w, a, { minutes: 70 }); expect(hurtNow(ctx(w))).toMatchObject({ until: addDays(a, 8) }); w.run("health.fit"); expect(hurtNow(ctx(w))).toBeUndefined(); w.store.close();
  });
  it("gehört nur zur Spielerkarriere und wird im Chat erkannt, aber nie von allein gespeichert", () => {
    const c = setup(coachInput); expect(() => c.run("health.injury", { injury: "Zerrung", days: 8 })).toThrow(/Spielerkarriere/); c.store.close();
    for (const t of ["Ich hab mich verletzt, kann im Finale nicht dabei sein", "bin leider verletzt", "habe mir den Knöchel verstaucht"]) expect(saysHurt(t)).toBe(true); for (const t of ["bin nicht verletzt", "Mein Kumpel ist krank", "hab gleich Training"]) expect(saysHurt(t)).toBe(false);
    const w = start(), p = w.one("SELECT id FROM person WHERE career_id=? AND name='Kim Muster'")!; w.run("chat.free", { person_id: p.id, text: "bin leider verletzt" }); expect(hurtNow(ctx(w))).toBeUndefined(); w.store.close();
  });
});
