import { afterEach, describe, expect, it } from "vitest";
import { setModel } from "../server/ai.ts";
import { tidy } from "../server/chat-voice.ts";
import { Ctx } from "../server/engine/context.ts";
import { fresh, repeats, voiceOf } from "../server/engine/voices.ts";
import { handle } from "../server/routes.ts";
import { addDays } from "../shared/dates.ts";
import { setup, type World } from "./helpers.ts";

const add = (w: World, role: string, name: string, bio: string) => { const c = new Ctx(w.store, w.id), p = c.add("person", { role, name, bio, met_date: c.date, professionalism: 50, ambition: 50, temperament: 50, loyalty_trait: 50 }); c.add("relationship", { person_id: p.id, trust: 60, sympathy: 60, respect: 60, loyalty: 60 }); c.commit(); return p; };
const chat = (w: World, person_id: string, text: string) => handle(w.store, {} as any, `/careers/${w.id}/ai/chat`, { person_id, text }, "POST") as Promise<any>;
const inbox = (w: World, id: string) => w.all("SELECT text FROM message WHERE career_id=? AND person_id=? AND direction='in' ORDER BY rowid", id).map((x) => x.text as string);

describe("Chats klingen nach Menschen", () => {
  afterEach(() => setModel(null));
  it("erkennt, wer schreibt", () => {
    expect(["Freundin seit 2025", "Mutter (fiktiv)", "Bruder (fiktiv)", "Tante"].map((bio) => voiceOf({ role: "family", bio }))).toEqual(["partner", "parent", "sibling", "family"]);
    expect(voiceOf({ role: "friend", bio: "Freund aus Jugendzeiten (fiktiv)" })).toBe("friend"); expect(voiceOf({ role: "board" })).toBe("formal");
  });
  it("merkt, wenn dasselbe Lob ein zweites Mal kommt", () => {
    const e = ["Nach deinem Dreierpack heute hast du dir ein gutes Essen echt verdient."];
    expect(repeats("Dein Dreierpack heute war wirklich der Wahnsinn, ich bin stolz auf dich!", e, "<3")).toBe(true);
    expect(repeats("Italiener um acht?", e, "<3")).toBe(false); expect(repeats("Das dritte Tor war das schönste Tor", e, "Welches Tor war am besten?")).toBe(false);
    expect(tidy(["❤️ Bis gleich! Dein Dreierpack war der Wahnsinn.", "Ich bin da – beeil dich"], e, "<3")).toEqual({ text: "❤️ Bis gleich!\nIch bin da, beeil dich", repeated: ["Dein Dreierpack war der Wahnsinn."] });
  });
  it("Freundin lobt nicht doppelt, kennt ihre Rolle und schreibt in einzelnen kurzen Nachrichten", async () => {
    const w = setup(), p = add(w, "family", "Mila Test", "Freundin seit 2025"), seen: [string, string][] = [];
    const say = ["Drei Tore, du spinnst doch", "Dein Dreierpack war der Wahnsinn!", "❤️"];
    setModel({ label: "Claude", chat: async (s, u) => { seen.push([s, u]); return JSON.stringify({ messages: seen.length === 1 ? [say[0], "wann bist du da"] : [say[seen.length - 1]] }); } });
    await chat(w, p.id, "Hey"); expect(inbox(w, p.id)).toEqual(["Drei Tore, du spinnst doch", "wann bist du da"]);
    await chat(w, p.id, "<3"); expect(seen).toHaveLength(3); expect(seen[2]![1]).toContain("Dreierpack war der Wahnsinn"); expect(inbox(w, p.id)).toEqual(["Drei Tore, du spinnst doch", "wann bist du da", "❤️"]);
    expect(seen[0]![0]).toMatch(/Ihr seid ein Paar/); expect(seen[0]![0]).toMatch(/Erfinde keine/); expect(seen[0]![1]).not.toMatch(/marktwert|reputation/i); w.store.close();
  });
  it("wiederholt das Lob auch dann nicht, wenn Claude darauf besteht", async () => {
    const w = setup(), p = add(w, "family", "Mila Test", "Freundin seit 2025"); let n = 0;
    setModel({ label: "Claude", chat: async () => (n++ ? '{"messages":["Dein Dreierpack war überragend."]}' : '{"messages":["Glückwunsch zum Dreierpack"]}') });
    await chat(w, p.id, "Bin raus"); await chat(w, p.id, "<3"); expect(inbox(w, p.id)).toEqual(["Glückwunsch zum Dreierpack", "❤️"]); w.store.close();
  });
  it("ohne Claude: niemand schickt über viele Spiele denselben Satz zweimal, solange noch andere da sind", () => {
    const w = setup(); add(w, "family", "Mila Test", "Freundin seit 2025"); let d = "2026-08-01";
    for (let i = 0; i < 14; i++) { d = addDays(d, 7); w.run("match.save", { date: d, competition: "Bundesliga", opponent: `Gegner ${i}`, venue: "H", gf: 4, ga: 0, minutes: 90, started: true, goals: i % 2 ? 3 : 2, assists: 0, rating: 9.4 }); }
    const all = w.all("SELECT person_id p, text t, source_id s FROM message WHERE career_id=? AND direction='in' AND channel='chat' AND source_type='match'"); expect(all.length).toBeGreaterThan(10);
    const by = new Map<string, string[]>(); for (const x of all) by.set(x.p, [...(by.get(x.p) ?? []), x.t]);
    for (const l of by.values()) for (let i = 1; i < l.length; i++) expect(l[i]).not.toBe(l[i - 1]);
    const fam = w.all("SELECT m.text t, m.person_id p FROM message m JOIN person p ON p.id=m.person_id WHERE m.career_id=? AND p.role IN ('family','friend')").map((x) => x.p + x.t); expect(new Set(fam).size).toBe(fam.length);
    const fans = w.all("SELECT text t FROM social_post WHERE career_id=? AND kind='fan'").map((x) => x.t as string); for (let i = 5; i < fans.length; i++) expect(fans.slice(i - 5, i)).not.toContain(fans[i]); w.store.close();
  });
  it("nimmt erst wieder den ältesten Satz, wenn alle verbraucht sind", () => {
    const w = setup(), p = add(w, "friend", "Ben Test", "Freund"), c = new Ctx(w.store, w.id), pool = ["Eins gegen {o}", "Zwei", "Drei"], got: string[] = [];
    for (let i = 0; i < 6; i++) { const t = fresh(c, p, pool, c.rng("t", i)); got.push(t); c.add("message", { channel: "chat", person_id: p.id, direction: "in", date: c.date, text: t.replace("{o}", `Gegner ${i}`) }); }
    expect(new Set(got.slice(0, 3)).size).toBe(3); expect(got.slice(3)).toEqual(got.slice(0, 3)); w.store.close();
  });
});
