import { afterEach, describe, expect, it } from "vitest";
import { setModel } from "../server/ai.ts";
import { OUTINGS, PLAN_KINDS } from "../server/data/outings.ts";
import { SMALLTALK } from "../server/data/smalltalk.ts";
import { Ctx } from "../server/engine/context.ts";
import { isEffect } from "../server/engine/effects.ts";
import { planIn } from "../server/engine/outings.ts";
import { handle } from "../server/routes.ts";
import { view } from "../server/views.ts";
import { addDays } from "../shared/dates.ts";
import { setup, type World } from "./helpers.ts";

const add = (w: World, role: string, name: string, bio: string, sympathy = 60) => { const c = new Ctx(w.store, w.id), p = c.add("person", { role, name, bio, met_date: c.date, professionalism: 50, ambition: 50, temperament: 50, loyalty_trait: 50 }); c.add("relationship", { person_id: p.id, trust: 60, sympathy, respect: 60, loyalty: 60 }); c.commit(); return p.id as string; };
const mila = (w: World, s?: number) => add(w, "family", "Mila Test", "Freundin seit 2025", s);
const today = (w: World) => w.one("SELECT game_date d FROM career WHERE id=?")!.d as string;
const msgs = (w: World, p: string, dir = "in") => w.all("SELECT * FROM message WHERE career_id=? AND person_id=? AND direction=? ORDER BY rowid", p, dir);
const money = (w: World) => new Ctx(w.store, w.id).balance();
const phone = (w: World, p: string) => { const v = view(w.store, w.id, "phone") as any; return { ...v, p: v.people.find((x: any) => x.id === p) }; };

describe("Verabredungen im Chat", () => {
  afterEach(() => setModel(null));
  it("versteht Vorschläge, aber keine Erzählungen", () => {
    const yes: [string, string][] = [["lass was essen gehen", "essen"], ["Lass ma heute sushi", "essen"], ["hunger?", "essen"], ["Wollen wir ins Kino?", "ausgehen"], ["bock was zu unternehmen", "ausgehen"], ["hast du lust auf Urlaub", "trip"], ["lass wegfahren am Wochenende", "trip"], ["wollen wir shoppen gehen", "shoppen"], ["lass zocken", "zuhause"], ["Lass uns mal wieder treffen", "ausgehen"], ["Ich lad dich zum Essen ein", "essen"]];
    for (const [t, k] of yes) expect(planIn(t), t).toBe(k);
    for (const t of ["Hab schon gegessen", "ich hab keine Lust auf Kino", "Was gibts zu essen?", "Wie war dein Tag?", "Gestern Pizza gegessen, war gut", "Der Trainer ist sauer", "Kann heute nicht essen gehen", "❤️"]) expect(planIn(t), t).toBeNull();
  });
  it("„lass was essen gehen“ öffnet die Auswahl, kostet aber erst beim Ausmachen", () => {
    const w = setup(), p = mila(w), start = money(w); w.run("chat.free", { person_id: p, text: "lass was essen gehen" });
    expect(msgs(w, p).at(-1)).toMatchObject({ plan: "essen", answered: null }); expect(money(w)).toBe(start);
    const v = phone(w, p); expect(v.p.outings).toContain("sushi"); expect(v.outings.find((o: any) => o.id === "sushi")).toMatchObject({ price: 96, kind: "essen" }); expect(v.p).not.toHaveProperty("bio");
    const before = v.p.sympathy; w.run("chat.outing", { person_id: p, outing: "sushi", date: today(w) });
    expect(money(w)).toBe(start - 96); expect(w.one("SELECT category, description FROM txn WHERE career_id=? ORDER BY rowid DESC LIMIT 1")).toEqual({ category: "outing", description: "Sushi-Bar mit Mila Test" });
    expect(phone(w, p).p.sympathy).toBeGreaterThan(before); expect(msgs(w, p, "out").at(-1)!.text).toBe("Sushi, heute?"); expect(msgs(w, p).filter((m) => m.plan && !m.answered)).toHaveLength(0);
    expect(() => w.run("chat.outing", { person_id: p, outing: "kino", date: today(w) })).toThrow(/schon verabredet/); w.store.close();
  });
  it("später ausgemacht: bezahlt wird am Tag, Absagen und Versetzen enttäuschen", () => {
    const w = setup(), p = mila(w), start = money(w), d = addDays(today(w), 2); w.run("chat.outing", { person_id: p, outing: "steak", date: d }); expect(money(w)).toBe(start);
    const a = phone(w, p).p.dates[0]; expect(a).toMatchObject({ date: d, plan: "steak" }); expect(() => w.run("calendar.attend", { id: a.id, yes: true })).toThrow(/erst am/);
    w.run("time.to", { date: d }); const m = money(w); w.run("calendar.attend", { id: a.id, yes: true }); expect(money(w)).toBe(m - 165); expect(phone(w, p).p.dates).toHaveLength(0);
    w.run("chat.outing", { person_id: p, outing: "kino", date: addDays(d, 1) }); const n = msgs(w, p).length; w.run("calendar.attend", { id: phone(w, p).p.dates[0].id, yes: false }); expect(msgs(w, p)).toHaveLength(n + 1);
    w.run("chat.outing", { person_id: p, outing: "kino", date: addDays(d, 2) }); const cash = w.one("SELECT COUNT(*) n FROM txn WHERE career_id=? AND category='outing'")!.n; w.run("time.to", { date: addDays(d, 7) });
    expect(w.one("SELECT status FROM appointment WHERE career_id=? AND plan='kino' ORDER BY rowid DESC LIMIT 1")!.status).toBe("missed"); expect(w.one("SELECT COUNT(*) n FROM txn WHERE career_id=? AND category='outing'")!.n).toBe(cash); expect(msgs(w, p).some((x) => /Stunde|vergessen/.test(x.text) && x.options)).toBe(true); w.store.close();
  });
  it("lehnt ab, was nicht geht: zu teuer, Spiel im Weg, falsche Person, schlechte Stimmung", () => {
    const w = setup(), p = mila(w), d = today(w), coach = w.one("SELECT id FROM person WHERE career_id=? AND role='coach'")!.id;
    w.run("finance.manual", { amount: -(money(w) - 50), category: "other", text: "Leer" }); expect(() => w.run("chat.outing", { person_id: p, outing: "sushi", date: d })).toThrow(/reicht dein Konto nicht/); w.run("chat.outing", { person_id: p, outing: "spazieren", date: d }); expect(money(w)).toBe(50);
    w.run("finance.manual", { amount: 90_000, category: "other", text: "Voll" }); w.run("match.plan", { date: addDays(d, 5), competition: "Bundesliga", opponent: "FC Augsburg", venue: "H" });
    expect(() => w.run("chat.outing", { person_id: p, outing: "meer", date: addDays(d, 1) })).toThrow(/FC Augsburg/); expect(() => w.run("chat.outing", { person_id: coach, outing: "kino", date: d })).toThrow(); expect(phone(w, coach).p.outings).toEqual([]); expect(() => w.run("chat.outing", { person_id: p, outing: "kino", date: addDays(d, -1) })).toThrow();
    const cold = add(w, "friend", "Ben Test", "Freund", 10); w.run("chat.free", { person_id: cold, text: "lass was essen gehen" }); expect(msgs(w, cold).at(-1)!.plan).toBeNull(); expect(phone(w, cold).p.outings).toEqual([]); expect(() => w.run("chat.outing", { person_id: cold, outing: "pizza", date: d })).toThrow(/keine Lust/); w.store.close();
  });
  it("unter 18 gibt es weder Bar noch Reise zu zweit", () => {
    const w = setup(), p = mila(w), d = today(w), born = (y: number) => w.store.run("UPDATE person SET birth_date=? WHERE id=?", `${+d.slice(0, 4) - y}-01-01`, p); born(17); expect(phone(w, p).p.outings).toContain("kino"); for (const x of ["bar", "stadt", "wellness", "malediven"]) { expect(phone(w, p).p.outings).not.toContain(x); expect(() => w.run("chat.outing", { person_id: p, outing: x, date: d })).toThrow(/passt gerade nicht/); }
    born(20); expect(phone(w, p).p.outings).toContain("bar"); w.store.close();
  });
  it("Dauertreffen bringen immer weniger", () => {
    const w = setup(), p = mila(w, 30), gain: number[] = []; for (let i = 0; i < 4; i++) { const s = phone(w, p).p.sympathy; w.run("chat.outing", { person_id: p, outing: "burger", date: today(w) }); gain.push(phone(w, p).p.sympathy - s); w.run("time.day"); } expect(gain[3]!).toBeLessThan(gain[0]! / 2); w.store.close();
  });
  it("Claude sagt zu, die Auswahl bleibt beim Nutzer; unbekannte Pläne werden ignoriert", async () => {
    const w = setup(), p = mila(w), start = money(w), seen: string[] = [], ask = (path: string, b: object) => handle(w.store, {} as any, `/careers/${w.id}/ai/${path}`, b, "POST"); let out = '{"messages":["ja bitte"]}'; setModel({ label: "Claude", chat: async (_s, u) => { seen.push(u); return out; } });
    await ask("chat", { person_id: p, text: "lass was essen gehen" }); expect(seen[0]).toMatch(/nenn keinen Ort/); expect(msgs(w, p).at(-1)).toMatchObject({ text: "ja bitte", plan: "essen" });
    out = '{"messages":["oh ja"],"plan":"ausgehen"}'; await ask("chat", { person_id: p, text: "Ich will heute noch was erleben mit dir" }); expect(msgs(w, p).at(-1)!.plan).toBe("ausgehen");
    out = '{"messages":["hm"],"plan":"heiraten"}'; await ask("chat", { person_id: p, text: "Na du" }); expect(msgs(w, p).at(-1)).toMatchObject({ text: "hm", plan: null }); expect(money(w)).toBe(start);
    out = '{"messages":["sushi geht immer"]}'; await ask("outing", { person_id: p, outing: "sushi", date: today(w) }); expect(money(w)).toBe(start - 96); expect(msgs(w, p).at(-1)).toMatchObject({ text: "sushi geht immer", ai: 1 });
    const n = seen.length; await expect(ask("outing", { person_id: p, outing: "sushi", date: today(w) })).rejects.toThrow(/schon verabredet/); expect(seen).toHaveLength(n); await ask("chat", { person_id: p, text: "War schön" }); expect(seen.at(-1)).toMatch(/Zuletzt zusammen gemacht: Sushi-Bar/); w.store.close();
  });
});

describe("Enge Kontakte melden sich von selbst", () => {
  const life = (w: World, days: number, answer: boolean, ids: string[]) => { for (let i = 0; i < days; i++) { w.run("time.day"); if (answer) for (const p of ids) { const m = msgs(w, p).at(-1); if (m?.options && !m.answered) w.run("chat.answer", { id: m.id, option: i % 2 ? "a" : m.options[0].id }); } } };
  it("die Freundin schreibt oft, Freunde seltener, und niemand wiederholt sich", () => {
    const w = setup(), a = mila(w), b = add(w, "friend", "Ben Test", "Freund"); life(w, 150, true, [a, b]);
    const own = (p: string) => msgs(w, p).filter((m) => m.options), x = own(a).map((m) => m.text), y = own(b); expect(x.length).toBeGreaterThan(80); expect(y.length).toBeGreaterThan(8); expect(x.length).toBeGreaterThan(y.length * 1.8); expect(new Set(x).size).toBe(x.length);
    expect(own(a).some((m) => m.plan)).toBe(true); for (const t of x) expect(t).not.toMatch(/\{|undefined/); w.store.close();
  });
  it("ohne Antwort hört es nach ein paar Nachrichten auf", () => { const w = setup(), a = mila(w), b = add(w, "friend", "Ben Test", "Freund"); w.run("time.to", { date: addDays(today(w), 120) }); const n = msgs(w, a).length; expect(n).toBeGreaterThan(3); expect(n).toBeLessThanOrEqual(6); expect(msgs(w, b).length).toBeLessThanOrEqual(4); w.store.close(); });
  it("alle Texte und Unternehmungen sind vollständig", () => {
    for (const l of Object.values(SMALLTALK)) { expect(new Set(l.map((t) => t.t)).size).toBe(l.length); for (const t of l) for (const x of [t.t, ...t.a, ...t.b]) expect(x.length).toBeGreaterThan(0); }
    expect(new Set(OUTINGS.map((o) => o.id)).size).toBe(OUTINGS.length); for (const k of PLAN_KINDS) expect(OUTINGS.filter((o) => o.kind === k && !o.months).length).toBeGreaterThan(2); expect(isEffect("sympathy.p+1")).toBe(true);
  });
});
