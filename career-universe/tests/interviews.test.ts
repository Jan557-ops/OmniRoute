import { describe, expect, it } from "vitest";
import { FOLLOW_UPS, QUESTIONS } from "../server/data/questions.ts";
import { Ctx } from "../server/engine/context.ts";
import { isEffect } from "../server/engine/effects.ts";
import { createInterview } from "../server/engine/interviews.ts";
import { addDays } from "../shared/dates.ts";
import { answerAll, setup, type World } from "./helpers.ts";

const today = (w: World) => w.one("SELECT game_date d FROM career WHERE id=?")!.d as string;
const always = (w: World, pct = 100) => w.run("career.settings", { overrides: { interviewChancePct: pct } });
const questions = (w: World, sql = "", ...a: unknown[]) => w.all(`SELECT q.*, i.kind, i.title FROM interview_question q JOIN interview i ON i.id=q.interview_id WHERE q.career_id=? ${sql} ORDER BY q.rowid`, ...(a as string[]));
const open = (w: World) => w.all("SELECT * FROM interview WHERE career_id=? AND status='open'");
const OPP = ["FC Augsburg", "RB Leipzig", "1. FC Union Berlin", "VfB Stuttgart", "Werder Bremen", "Borussia Dortmund"];
const play = (w: World, k: number, x: object) => { const d = addDays(today(w), 7); w.run("match.save", { date: d, competition: "Bundesliga", opponent: OPP[k % OPP.length], venue: k % 2 ? "A" : "H", gf: 3, ga: 1, minutes: 90, started: true, goals: 0, assists: 0, rating: 7, ...x }); if (today(w) < d) w.run("time.to", { date: d }); };

describe("Interviews", () => {
  it("der Katalog ist groß, vollständig und ohne Dopplungen", () => {
    expect(QUESTIONS.length).toBeGreaterThan(190); expect(new Set(QUESTIONS.map((q) => q.kinds.join() + q.mode + q.q)).size).toBe(QUESTIONS.length);
    for (const q of [...QUESTIONS, ...FOLLOW_UPS]) { expect(q.o, q.q).toHaveLength(3); expect(new Set(q.o.map((o) => o[0])).size, q.q).toBe(3); for (const [t, x, fx] of q.o) { expect(t && x).toBeTruthy(); expect(x).not.toMatch(/ [–—] /); for (const e of fx) expect(isEffect(e), `${q.q}: ${e}`).toBe(true); } }
    for (const k of ["win", "draw", "loss", "hattrick", "record", "preview", "derby", "rumor", "crisis", "portrait", "presentation"]) expect(QUESTIONS.filter((q) => q.kinds.includes(k) && q.topic === "open" && !q.when).length, k).toBeGreaterThan(0);
  });
  it("zwölf Dreierpacks: keine Frage kommt zweimal, alles ist ausgefüllt", () => {
    const w = setup(); always(w); for (let k = 0; k < 12; k++) { play(w, k, { goals: 3, rating: 9.5 }); for (const i of open(w)) answerAll(w, i.id); }
    const l = questions(w, "AND i.source_type='match'"), hat = l.filter((q) => q.kind === "hattrick"); expect(new Set(hat.map((q) => q.interview_id)).size).toBeGreaterThan(5);
    const core = l.map((q) => QUESTIONS.findIndex((x) => new RegExp(`^${x.q.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`).test(q.question))).filter((i) => i >= 0); expect(core.length).toBeGreaterThan(30);
    const seen = new Map<number, number>(); core.forEach((q) => seen.set(q, (seen.get(q) ?? 0) + 1)); expect([...seen].filter(([, n]) => n > 1).map(([q]) => QUESTIONS[q]!.q)).toEqual([]);
    for (const q of questions(w)) { expect(q.question + q.options.map((o: any) => o.text).join()).not.toMatch(/\{|undefined|null/); } w.store.close();
  });
  it("Fragen passen zum Spiel", () => {
    const w = setup(); always(w); play(w, 0, { gf: 0, ga: 1 }); play(w, 1, { gf: 2, ga: 2, goals: 1 }); play(w, 0, { gf: 4, ga: 0, goals: 1, assists: 1 }); play(w, 2, { gf: 1, ga: 1, started: false, minutes: 20 });
    const by = (k: string) => questions(w, "AND i.kind=?", k).map((q) => q.question).join(" | "); for (const k of ["loss", "draw"]) if (by(k)) expect(by(k)).not.toMatch(/Glückwunsch|Sieg gegen|gefeiert/);
    expect(by("win")).not.toMatch(/Woran lag|verdauen/); const all = questions(w).map((q) => q.question).join(" | "); expect(all).toMatch(/0:1|2:2|1:1|4:0/); for (const q of questions(w).filter((x) => /letzte Duell/.test(x.question))) expect(q.question).toMatch(/0:1/); w.store.close();
  });
  it("bei ausweichenden Antworten wird manchmal nachgehakt, höchstens einmal und direkt danach", () => {
    const w = setup(); let nach = 0; const isNach = (t: string) => FOLLOW_UPS.some((x) => new RegExp(`^${x.q.split("{a}").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`).test(t));
    for (let k = 0; k < 10; k++) { const c = new Ctx(w.store, w.id), iv = createInterview(c, "portrait")!; c.commit(); answerAll(w, iv.id, (q) => Math.max(0, q.options.findIndex((o: any) => o.tone === "evasive"))); const l = w.all("SELECT * FROM interview_question WHERE career_id=? AND interview_id=? ORDER BY ord", iv.id), n = l.filter((q) => isNach(q.question)); expect(n.length).toBeLessThanOrEqual(1); expect(l.map((q) => q.ord)).toEqual(l.map((_, i) => i)); if (n.length) { nach++; expect(n[0]!.ord).toBeGreaterThan(0); } expect(w.one("SELECT status FROM interview WHERE career_id=? AND id=?", iv.id)!.status).toBe("done"); w.run("time.day"); }
    expect(nach).toBeGreaterThan(3); w.store.close();
  });
  it("meldet sich auch ohne Spiel, aber nie mehrfach, und alte Anfragen verfallen", () => {
    const w = setup(); w.run("match.plan", { date: addDays(today(w), 9), competition: "Bundesliga", opponent: "FC Augsburg", venue: "A" }); always(w); let portrait = 0;
    for (let i = 0; i < 90; i++) { w.run("time.day"); const l = open(w); expect(l.length).toBeLessThanOrEqual(1); for (const x of l) if (x.kind === "portrait") { portrait++; answerAll(w, x.id); } }
    expect(portrait).toBeGreaterThan(1); expect(portrait).toBeLessThan(6); const c = new Ctx(w.store, w.id), iv = createInterview(c, "rumor")!; c.commit(); expect(questions(w, "AND i.id=?", iv.id).map((q) => q.question).join()).not.toMatch(/Ein anderer Verein/);
    w.run("time.to", { date: addDays(today(w), 16) }); expect(w.one("SELECT status FROM interview WHERE career_id=? AND id=?", iv.id)!.status).toBe("expired"); expect(w.one("SELECT COUNT(*) n FROM task WHERE career_id=? AND status='open' AND dedupe=?", `interview:${iv.id}`)!.n).toBe(0); w.store.close();
  });
});
