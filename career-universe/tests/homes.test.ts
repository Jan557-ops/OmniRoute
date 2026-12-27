import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { chatTurn } from "../server/chat-voice.ts";
import { contextMarkdown, roleContext } from "../server/context-export.ts";
import { COMING, FARTALK, fitsFar, NOTTODAY, VISIT } from "../server/data/far.ts";
import { MOMENTS } from "../server/data/moments.ts";
import { BIGTALK, PLANTALK } from "../server/data/plan.ts";
import { SMALLTALK } from "../server/data/smalltalk.ts";
import { Ctx } from "../server/engine/context.ts";
import { farFrom, homeOf, places, sameCity } from "../server/engine/homes.ts";
import { view } from "../server/views.ts";
import { setup, type World } from "./helpers.ts";

// Verein im Test: siehe helpers. Die Heimat liegt absichtlich weit weg davon.
const HOME = "Musterhude und Beispielstadt";
const add = (w: World, name: string, role: string, bio: string, o: any = {}) => (w.run("person.save", { name, role, bio, ...o }), w.one("SELECT id FROM person WHERE career_id=? AND name=?", name)!.id as string);
const cast = (w: World) => ({ love: add(w, "Mara Test", "family", "Freundin seit 2025"), mum: add(w, "Ute Test", "family", "Mutter"), bro: add(w, "Tim Test", "family", "Bruder"), pal: add(w, "Ole Probe", "friend", "Kumpel aus der Jugend") });
const ctx = (w: World) => new Ctx(w.store, w.id), who = (w: World, id: string): any => ({ ...ctx(w).get("person", id), ...ctx(w).relation(id), id });
const turn = (w: World, id: string, text = "na") => chatTurn(ctx(w), who(w, id), text, ""), phone = (w: World, id: string) => (view(w.store, w.id, "phone") as any).people.find((p: any) => p.id === id);
const last = (w: World, id: string) => w.all("SELECT * FROM message WHERE career_id=? AND person_id=? AND direction='in' ORDER BY rowid DESC LIMIT 1", id)[0]!;

describe("Orte", () => {
  it("mehrere Orte und Vereine ohne Stadt im Namen", () => {
    expect(places("Ulm, Kassel und Trier")).toEqual(["Ulm", "Kassel", "Trier"]); expect(places("Dortmund")).toEqual(["Dortmund"]);
    for (const [a, b] of [["München", "FC Bayern München"], ["Berlin", "Hertha BSC"], ["London", "Chelsea FC"], ["Paris und Lyon", "Paris Saint-Germain"], ["Frankfurt am Main", "Eintracht Frankfurt"], ["Mailand", "Inter"], ["Rom", "AS Roma"]] as const) expect(sameCity(a, b), `${a} ${b}`).toBe(true);
    for (const [a, b] of [["Berlin", "Paris Saint-Germain"], ["Rom", "FC Rostock"], ["Köln", "FC Bayern München"], ["Mainz", "Eintracht Frankfurt"], ["Berlin", undefined]] as const) expect(sameCity(a, b), `${a} ${b}`).toBe(false);
  });
  it("ohne Angabe bleibt alles wie bisher, mit Heimat wohnen Familie und Freunde dort", () => {
    const w = setup(), p = cast(w); for (const id of Object.values(p)) expect(farFrom(ctx(w), who(w, id))).toBe("");
    w.run("career.settings", { home: HOME }); expect(homeOf(ctx(w), who(w, p.mum))).toBe("Musterhude"); expect(homeOf(ctx(w), who(w, p.love))).toBe(""); expect(places(HOME)).toContain(farFrom(ctx(w), who(w, p.pal))); expect(farFrom(ctx(w), who(w, p.pal))).toBe(farFrom(ctx(w), who(w, p.pal)));
    expect(farFrom(ctx(w), who(w, p.love))).toBe(""); w.run("person.save", { id: p.love, name: "Mara Test", home: "Fernort" }); expect(farFrom(ctx(w), who(w, p.love))).toBe("Fernort");
    const club = ctx(w).club()!.name; w.run("person.save", { id: p.pal, name: "Ole Probe", home: club.split(" ").at(-1) }); expect(farFrom(ctx(w), who(w, p.pal))).toBe("");
    w.run("person.save", { id: p.pal, name: "Ole Probe", bio: "Kumpel" }); expect(who(w, p.pal).home, "anderes ändern lässt den Wohnort stehen").toBeTruthy(); w.run("person.save", { id: p.pal, name: "Ole Probe", home: null }); expect(farFrom(ctx(w), who(w, p.pal))).not.toBe("");
    w.run("career.settings", { accent: "#112233" }); expect(ctx(w).career.settings.home).toBe(HOME); w.run("career.settings", { home: null }); expect(farFrom(ctx(w), who(w, p.mum))).toBe(""); w.store.close();
  });
});

describe("Was Claude weiß", () => {
  it("Heimat, Wohnorte und eigene Notizen stehen in jedem privaten Chat, sonst nirgends", () => {
    const w = setup(), p = cast(w); expect(turn(w, p.pal).user).not.toMatch(/groß geworden/); w.run("career.settings", { home: HOME, notes: "Maras Familie wohnt auch in Musterhude.\nNiemand hat ein Motorrad." });
    const pal = turn(w, p.pal).user, love = turn(w, p.love).user; for (const t of [pal, love, turn(w, p.mum).user]) { expect(t).toContain(`groß geworden`); expect(t).toContain("Maras Familie wohnt auch in Musterhude. Niemand hat ein Motorrad."); }
    expect(pal).toMatch(/Du wohnst in (Musterhude|Beispielstadt), .* nicht\. Ihr seht euch nur/); expect(love).toMatch(/Ihr wohnt zusammen, nicht in Musterhude/); expect(love).toContain("Ute Test (Mutter, wohnt in Musterhude)");
    const coach = w.one("SELECT id FROM person WHERE career_id=? AND role='coach'")!.id; const c = chatTurn(ctx(w), who(w, coach), "na", JSON.stringify(roleContext(ctx(w), "coach"))); expect(c.user).not.toMatch(/Maras Familie/);
    expect(contextMarkdown(ctx(w))).toMatch(/Aufgewachsen in Musterhude/); expect(contextMarkdown(ctx(w))).toMatch(/Ute Test \(.*wohnt in Musterhude/); expect(turn(w, p.pal).system).toMatch(/keine Fahrzeuge/); w.store.close();
  });
  it("die alte Moped-Geschichte ist weg und kommt auch nicht aus dem Verlauf zurück", () => {
    expect(JSON.stringify([SMALLTALK, PLANTALK, BIGTALK, FARTALK, MOMENTS])).not.toMatch(/moped|yamaha/i);
    const w = setup(), p = cast(w), c = ctx(w); for (const [d, t, n] of [["in", "Alles klar bei dir?", -3], ["in", "Weißt du noch, das Moped", -2], ["out", "bitte nicht deine Yamaha", -1], ["in", "doch, genau die", -1], ["in", "Bin wieder da", 0]] as const) c.add("message", { channel: "chat", person_id: p.pal, direction: d, date: addDays(c.date, n), text: t });
    const t = turn(w, p.pal, "ja"); expect(t.user).not.toMatch(/moped|yamaha|genau die/i); expect(t.earlier).toEqual(["Alles klar bei dir?", "Bin wieder da"]); w.store.close();
  });
});

describe("Nachrichten", () => {
  it("aus der Ferne passt jeder Satz", () => {
    for (const [v, l] of Object.entries(FARTALK)) for (const t of l) { expect(fitsFar(t, v === "partner"), t.t).toBe(true); expect([...t.t.matchAll(/\{(\w+)\}/g)].every((m) => m[1] === "home")).toBe(true); }
    for (const t of ["Kommst du gleich vorbei?", "komm einfach heim", "ok, wann holst du mich ab"]) expect(fitsFar(t.replace("Kommst du", "Komm")), t).toBe(false); expect(fitsFar("Wann kommst du mal wieder vorbei?")).toBe(true);
    for (const l of [NOTTODAY, COMING, VISIT]) expect(Object.keys(l).sort()).toEqual(["near", "parent", "partner"]);
  });
  it("drei Monate: Wer weit weg wohnt, schlägt nichts vor, wofür man um die Ecke wohnen muss", () => {
    const w = setup(), p = cast(w); w.run("career.settings", { home: HOME }); const far = [p.mum, p.bro, p.pal], n0 = w.one("SELECT COUNT(*) n FROM message WHERE career_id=?")!.n as number;
    for (let i = 0; i < 90; i++) { w.run("time.day"); for (const m of w.all("SELECT id FROM message WHERE career_id=? AND answered IS NULL AND direction='in' AND options_json IS NOT NULL AND person_id IN (?,?,?)", ...far)) w.run("chat.answer", { id: m.id, option: "a" }); }
    const l = w.all("SELECT * FROM message WHERE career_id=? AND person_id IN (?,?,?) AND direction='in'", ...far); expect(l.length).toBeGreaterThan(20); expect(w.one("SELECT COUNT(*) n FROM message WHERE career_id=?")!.n).toBeGreaterThan(n0);
    for (const m of l) { expect(fitsFar(m.text), m.text).toBe(true); expect(m.text).not.toContain("{"); if (m.plan) expect(["trip", "zuhause"]).toContain(m.plan); }
    expect(l.some((m) => /Musterhude|Beispielstadt/.test(m.text))).toBe(true); for (const m of w.all("SELECT key, person_id FROM moment WHERE career_id=?")) if (far.includes(m.person_id)) expect(MOMENTS.find((x) => x.id === m.key)?.near).toBeFalsy(); w.store.close();
  }, 60_000);
});

describe("Verabreden", () => {
  it("heute kommt niemand mehr von weit her, morgen schon", () => {
    const w = setup(), p = cast(w); w.run("career.settings", { home: HOME }); const c = ctx(w), d = c.date;
    expect(phone(w, p.pal).far).toMatch(/Musterhude|Beispielstadt/); expect(phone(w, p.love).far).toBe("");
    w.run("chat.free", { person_id: p.pal, text: "Lass heute was essen gehen" }); expect(last(w, p.pal).text).toMatch(/Musterhude|Beispielstadt|bis ich da bin/); expect(last(w, p.pal).plan).toBe("essen");
    expect(() => w.run("chat.outing", { person_id: p.pal, outing: "pizza", date: d })).toThrow(/muss erst anreisen/); w.run("chat.outing", { person_id: p.pal, outing: "zocken", date: d }); w.run("chat.outing", { person_id: p.love, outing: "pizza", date: d });
    let day = addDays(d, 1); for (let i = 0; i < 8; i++, day = addDays(day, 1)) try { w.run("chat.outing", { person_id: p.pal, outing: "doener", date: day }); break; } catch { /* Spieltag */ } expect(fitsFar(last(w, p.pal).text)).toBe(true); w.store.close();
  });
  it("Besuch in der Heimat: gibt es nur, wenn man weg wohnt, und dort sind alle um die Ecke", () => {
    const w = setup(), p = cast(w); expect(phone(w, p.pal).outings).not.toContain("heimat"); w.run("career.settings", { home: HOME }); expect(phone(w, p.pal).outings).toContain("heimat"); expect(phone(w, p.love).outings).toContain("heimat");
    const d = ctx(w).date; w.run("chat.outing", { person_id: p.mum, outing: "heimat", date: d }); expect(farFrom(ctx(w), who(w, p.pal))).toBe(""); expect(turn(w, p.pal).user).toMatch(/zu Besuch in Musterhude/); expect(turn(w, p.pal).user).not.toMatch(/Ihr seht euch nur/);
    w.run("chat.outing", { person_id: p.pal, outing: "pizza", date: d }); w.run("time.to", { date: addDays(d, 2) }); expect(farFrom(ctx(w), who(w, p.pal))).not.toBe(""); w.store.close();
  });
});
