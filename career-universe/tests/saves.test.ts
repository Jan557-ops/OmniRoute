import { beforeEach, describe, expect, it } from "vitest";
import { Store } from "../server/db/store.ts";
import { dumpCareer, restoreCheckpoint, rewindTo } from "../server/db/history.ts";
import { handle } from "../server/routes.ts";
import type { Drive } from "../web/cloud.ts";
import { digest, Saves, split } from "../web/saves.ts";
import { coachInput, player } from "./helpers.ts";

/** Nachbau der Kontospeicherung: gemeinsame Dokumente, mehrere „Geräte“, Größengrenze und Ausfälle. */
class Memory { docs = new Map<string, string>(); subs = new Map<string, Set<(d: any) => void>>(); writes = 0; failAfter = Infinity;
  drive(): Drive { return { kind: "account",
    get: async (p) => { const d = this.docs.get(p); return d ? JSON.parse(d) : null; },
    set: async (p, d) => { if (this.writes++ >= this.failAfter) throw Object.assign(new Error("weg"), { code: "unavailable" }); const s = JSON.stringify(d); if (s.length > 256 * 1024) throw new Error(`zu groß: ${p} ${s.length}`); this.docs.set(p, s); this.subs.get(p)?.forEach((f) => queueMicrotask(() => f(JSON.parse(s)))); },
    del: async (p) => { this.docs.delete(p); },
    list: async (p) => [...this.docs].filter(([k]) => (p ? k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes("/") : !k.includes("/"))).map(([k, v]) => [k.slice(p ? p.length + 1 : 0), JSON.parse(v)]),
    watch: (p, cb) => { const s = this.subs.get(p) ?? new Set(); s.add(cb); this.subs.set(p, s); return () => s.delete(cb); } }; } }
const env = { pdf: async () => { throw new Error("nicht nötig"); } };
const device = async (m: Memory) => { const store = new Store(), saves = new Saves(store, m.drive()); await saves.index(); return { store, saves, cmd: async (id: string, c: string, i: object = {}) => { await saves.ensure(id); const r = await handle(store, env, `/careers/${id}/cmd/${c}`, i); saves.touch(id); return r; } }; };
const state = (s: Store, id: string) => { const d = dumpCareer(s, id) as any; return digest(JSON.stringify({ ...d, exported: 0 })); };
const orphans = (m: Memory) => { const used = new Set<string>(); for (const [k, v] of m.docs) if (!k.includes("/")) { const d = JSON.parse(v); d.parts.forEach((h: string) => used.add(`${k}/parts/${h}`)); d.cps.forEach((c: any) => { for (let i = 0; i < c.n; i++) used.add(`${k}/cps/${c.id}-${i}`); }); } return [...m.docs.keys()].filter((k) => k.includes("/") && !used.has(k)); };

describe("Speicherung im Konto", () => {
  let m: Memory, a: Awaited<ReturnType<typeof device>>, id = "";
  beforeEach(async () => { m = new Memory(); a = await device(m); id = (await handle(a.store, env, "/careers", player)).id; a.saves.touch(id); await a.saves.flush(); });
  it("lädt auf einem zweiten Gerät denselben Stand samt Zeitmaschine und Checkpoints", async () => {
    const before = state(a.store, id), first = a.store.one("SELECT MAX(id) n FROM action")!.n;
    await a.cmd(id, "time.week"); await a.cmd(id, "match.save", { date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf: 2, ga: 0, minutes: 90, goals: 1, rating: 8 }); await handle(a.store, env, `/careers/${id}/checkpoints`, { name: "Vor dem Derby" }); a.saves.touch(id); await a.saves.flush();
    const b = await device(m); expect(b.saves.list()).toMatchObject([{ id, person: player.name }]); await b.saves.ensure(id); expect(state(b.store, id)).toBe(state(a.store, id));
    const cp = b.store.one("SELECT id FROM checkpoint WHERE name='Vor dem Derby'")!.id, saved = state(b.store, id); await b.cmd(id, "time.week"); await b.saves.checkpoint(id, cp); restoreCheckpoint(b.store, id, cp); expect(state(b.store, id)).not.toBe(before);
    expect(b.store.one("SELECT game_date FROM career WHERE id=?", id)!.game_date).toBe(a.store.one("SELECT game_date FROM career WHERE id=?", id)!.game_date); expect(saved).toBeTruthy();
    const c = await device(m); await c.saves.ensure(id); const act = c.store.one("SELECT MIN(id) n FROM action WHERE id>? AND career_id=?", first, id)?.n; if (act) { rewindTo(c.store, id, act); expect(state(c.store, id)).toBe(before); }
  });
  it("schreibt nach einer Aktion nur Geändertes und hinterlässt keine Reste", async () => {
    for (let i = 0; i < 8; i++) { await a.cmd(id, "time.week"); await a.saves.flush(); }
    const total = split(a.store, id).length; m.writes = 0; await a.cmd(id, "time.day"); await a.saves.flush(); expect(m.writes).toBeLessThan(total + 4); expect(orphans(m)).toEqual([]); expect(Math.max(...[...m.docs.values()].map((v) => v.length))).toBeLessThan(256 * 1024);
  });
  it("behält bei einem Abbruch den alten Stand und holt das Speichern nach", async () => {
    const old = state(a.store, id); await a.cmd(id, "time.week"); m.writes = 0; m.failAfter = 0; await a.saves.flush(); expect(a.saves.state).toBe("error");
    const b = await device(m); await b.saves.ensure(id); expect(state(b.store, id)).toBe(old);
    m.failAfter = Infinity; await a.saves.flush(); expect(a.saves.state).toBe("saved"); const c = await device(m); await c.saves.ensure(id); expect(state(c.store, id)).toBe(state(a.store, id));
  });
  it("bleibt während des ersten Speicherns bedienbar", async () => {
    const two = (await handle(a.store, env, "/careers", coachInput)).id; a.saves.touch(two); const f = a.saves.flush(); await a.cmd(two, "time.day"); await f; await a.saves.flush();
    const b = await device(m); await b.saves.ensure(two); expect(state(b.store, two)).toBe(state(a.store, two));
  });
  it("übernimmt den Stand eines anderen Geräts und überschreibt ihn nie", async () => {
    const b = await device(m); await b.saves.ensure(id); let news = 0; a.saves.onRemote = () => news++;
    await b.cmd(id, "time.week"); await b.saves.flush(); await new Promise((r) => setTimeout(r, 5)); expect(news).toBe(1); await a.saves.ensure(id); expect(state(a.store, id)).toBe(state(b.store, id));
    m.subs.clear(); await b.cmd(id, "time.week"); await b.saves.flush(); const good = state(b.store, id); await a.cmd(id, "time.day"); await a.saves.flush(); expect(news).toBe(2); await a.saves.ensure(id); expect(state(a.store, id)).toBe(good); expect(orphans(m)).toEqual([]);
  });
  it("hält mehrere Karrieren auseinander und löscht vollständig", async () => {
    const two = (await handle(a.store, env, "/careers", coachInput)).id; a.saves.touch(two); await a.cmd(id, "time.week"); await a.cmd(two, "time.week"); await a.saves.flush();
    const b = await device(m); await b.saves.ensure(two); await b.cmd(two, "time.day"); await b.saves.ensure(id); expect(state(b.store, id)).toBe(state(a.store, id)); await b.saves.flush();
    await b.saves.remove(two); expect(b.saves.list().map((x) => x.id)).toEqual([id]); expect([...m.docs.keys()].some((k) => k.startsWith(two))).toBe(false); await expect((await device(m)).saves.ensure(two)).rejects.toThrow(/nicht gefunden/);
  });
});
