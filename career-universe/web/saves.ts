import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import type { Row, Store } from "../server/db/store.ts";
import { loadParts } from "../server/db/history.ts";
import { MIGRATIONS } from "../server/db/migrations.ts";
import { UserError } from "../server/engine/context.ts";
import { listCareers } from "../server/views.ts";
import type { Drive } from "./cloud.ts";

type Part = [table: string, rows: Row[]][];
interface Manifest { v: 1; schema: number; rev: string; seq: number; meta: Row; parts: string[]; cps: (Row & { n: number })[] }
const SLICE = 170_000; // Zeichen je Dokument, sicher unter der Grenze von 256 KiB
const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** 106-Bit-Prüfsumme (cyrb53, zwei Startwerte): benennt Teile nach ihrem Inhalt. */
export function digest(s: string): string {
  const h = (seed: number) => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  return `${h(1)}-${h(7)}`;
}
/** Zerlegt eine Karriere so, dass gewachsene Tabellen nur ihren letzten Teil verändern. */
export function split(s: Store, id: string): string[] {
  const out: string[] = []; let mix: string[] = [], mixed = 0; const flush = () => { if (mix.length) out.push(`[${mix.join(",")}]`); mix = []; mixed = 0; };
  for (const t of ["career", ...s.careerTables, "action", "change_log"]) {
    const rows = s.db.prepare(t === "career" ? "SELECT * FROM career WHERE id=?" : `SELECT * FROM ${t} WHERE career_id=? ORDER BY rowid`).all(id) as Row[]; let cur: string[] = [], size = 0; const chunks: string[] = [];
    for (const r of rows) { const j = JSON.stringify(r); if (cur.length && (cur.length >= 400 || size + j.length > 300_000)) { chunks.push(`[["${t}",[${cur.join(",")}]]]`); cur = []; size = 0; } cur.push(j); size += j.length; }
    const rest = `["${t}",[${cur.join(",")}]]`;
    if (chunks.length || size >= 50_000) { out.push(...chunks, `[${rest}]`); continue; }
    if (mixed + rest.length > 300_000) flush();
    if (rows.length) { mix.push(rest); mixed += rest.length; }
  }
  flush();
  return out;
}
/** Verpackt einen Teil für ein Dokument. */
export const pack = (t: string) => b64(gzipSync(strToU8(t), { level: 6 }));
async function pool<T>(items: T[], n: number, f: (x: T) => Promise<unknown>) { const q = [...items]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { for (let x = q.shift(); x !== undefined; x = q.shift()) await f(x); })); }

export type SaveState = "saved" | "saving" | "error";
export class Saves {
  private store: Store; private drive: Drive; private open = new Map<string, Manifest>(); private dirty = new Set<string>(); private saving = ""; private timer: ReturnType<typeof setTimeout> | null = null; private running: Promise<void> | null = null; private watching = new Map<string, () => void>(); private loading = new Map<string, Promise<void>>();
  metas = new Map<string, Row>(); state: SaveState = "saved"; error = ""; onState: () => void = () => {}; onRemote: (id: string) => void = () => {};
  constructor(store: Store, drive: Drive) { this.store = store; this.drive = drive; }

  async index() { for (const [id, d] of await this.drive.list("")) if (id.startsWith("car-") && d?.meta) this.metas.set(id, d.meta); }
  list() { for (const c of listCareers(this.store)) this.metas.set(c.id, c); return [...this.metas.values()].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))); }

  ensure(id: string): Promise<void> {
    if (this.open.has(id) || this.dirty.has(id) || this.saving === id) return Promise.resolve();
    let p = this.loading.get(id);
    if (!p) this.loading.set(id, (p = this.load(id).finally(() => this.loading.delete(id))));
    return p;
  }
  private async load(id: string) {
    for (let i = 0; ; i++) {
      const m = (await this.drive.get(id)) as Manifest | null;
      if (!m) throw new UserError("Karriere nicht gefunden");
      if (m.schema > MIGRATIONS.at(-1)!.version) throw new UserError("Dieser Spielstand wurde mit einer neueren Version gespeichert. Bitte lade die Seite neu.");
      const have = new Map(await this.drive.list(`${id}/parts`)), miss = m.parts.filter((h) => !have.has(h));
      await pool(miss, 4, async (h) => { const d = await this.drive.get(`${id}/parts/${h}`); if (d) have.set(h, d); });
      if (m.parts.some((h) => !have.has(h))) { if (i < 3) { await new Promise((r) => setTimeout(r, 700)); continue; } throw new UserError("Der Spielstand konnte nicht vollständig geladen werden. Bitte lade die Seite neu."); }
      const parts = m.parts.map((h) => { const t = strFromU8(gunzipSync(unb64(have.get(h).g))); if (digest(t) !== h) throw new UserError("Ein Teil des Spielstands ist beschädigt."); return JSON.parse(t) as Part; });
      loadParts(this.store, id, parts.flat(), m.cps);
      this.open.set(id, m); this.watch(id);
      return;
    }
  }
  private watch(id: string) {
    if (this.watching.has(id)) return;
    this.watching.set(id, this.drive.watch(id, (m: Manifest | null) => {
      const mine = this.open.get(id);
      if (!mine || this.running || this.dirty.has(id) || (m && (m.rev === mine.rev || m.seq <= mine.seq))) return;
      this.open.delete(id); if (!m) { this.metas.delete(id); this.unload(id); } this.onRemote(id);
    }));
  }
  /** Checkpoints werden erst geladen, wenn sie gebraucht werden. */
  async checkpoint(id: string, cp: string) {
    const c = this.open.get(id)?.cps.find((x) => x.id === cp), have = this.store.db.prepare("SELECT length(data) n FROM checkpoint WHERE id=?").get(cp) as Row | undefined;
    if (!c || !have || have.n > 0) return;
    let s = ""; for (let i = 0; i < c.n; i++) { const d = await this.drive.get(`${id}/cps/${cp}-${i}`); if (!d) throw new UserError("Dieser Checkpoint konnte nicht geladen werden."); s += d.g; }
    this.store.db.prepare("UPDATE checkpoint SET data=? WHERE id=?").run(unb64(s), cp);
  }
  private unload(id: string) { this.store.tx(() => { this.store.db.exec("PRAGMA defer_foreign_keys=ON; UPDATE log_ctx SET action_id=NULL"); this.store.db.prepare("DELETE FROM career WHERE id=?").run(id); }); }

  touch(id: string) { this.dirty.add(id); this.set("saving"); if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), 500); }
  private set(s: SaveState, e = "") { this.state = s; this.error = e; this.onState(); }
  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.running) { await this.running; if (this.dirty.size) return this.flush(); return; }
    if (!this.dirty.size) return;
    this.running = (async () => {
      this.set("saving");
      for (const id of [...this.dirty]) {
        this.dirty.delete(id); this.saving = id;
        try { await this.save(id); }
        catch (e) { console.error(e); this.dirty.add(id); this.set("error", (e as any)?.code === "quota_exceeded" ? "Der Speicher des Artefakts ist voll. Lösche alte Checkpoints oder Karrieren." : "Speichern nicht möglich. Es wird erneut versucht, sobald du weiterspielst."); return; }
        finally { this.saving = ""; }
      }
      if (!this.dirty.size) this.set("saved");
    })();
    try { await this.running; } finally { this.running = null; }
    if (this.dirty.size && this.state !== "error") return this.flush();
  }
  private async save(id: string) {
    const old = this.open.get(id), meta = listCareers(this.store).find((c) => c.id === id);
    if (!meta) return;
    const text = new Map(split(this.store, id).map((t) => [digest(t), t])), parts = [...text.keys()], known = new Set(old?.parts ?? []);
    const cps: Manifest["cps"] = [], fresh: [string, string][] = [];
    for (const c of this.store.db.prepare("SELECT id,name,kind,game_date,created_at,bytes,data FROM checkpoint WHERE career_id=? ORDER BY rowid").all(id) as Row[]) {
      const { data, ...m } = c, was = old?.cps.find((x) => x.id === c.id);
      if (was) { cps.push(was); continue; }
      const s = b64(data), n = Math.ceil(s.length / SLICE); for (let i = 0; i < n; i++) fresh.push([`${id}/cps/${c.id}-${i}`, s.slice(i * SLICE, (i + 1) * SLICE)]);
      cps.push({ ...m, n });
    }
    const add = parts.filter((h) => !known.has(h));
    if (old && !add.length && !fresh.length && parts.length === old.parts.length && cps.length === old.cps.length) return;
    await pool([...add.map((h) => [`${id}/parts/${h}`, pack(text.get(h)!)] as [string, string]), ...fresh], 4, ([p, g]) => this.drive.set(p, { g }));
    const now = (await this.drive.get(id)) as Manifest | null;
    if (old && now && now.rev !== old.rev) { // Ein anderes Gerät war schneller: dessen Stand gilt.
      await pool(add.filter((h) => !now.parts.includes(h)), 4, (h) => this.drive.del(`${id}/parts/${h}`));
      this.open.delete(id); this.dirty.delete(id); this.onRemote(id); return;
    }
    const next: Manifest = { v: 1, schema: MIGRATIONS.at(-1)!.version, rev: crypto.randomUUID(), seq: (old?.seq ?? 0) + 1, meta: { ...meta }, parts, cps };
    this.open.set(id, next); this.metas.set(id, meta);
    try { await this.drive.set(id, next); } catch (e) { if (old) this.open.set(id, old); else this.open.delete(id); throw e; }
    this.watch(id);
    const gone = [...known].filter((h) => !text.has(h)).map((h) => `${id}/parts/${h}`), dead = (old?.cps ?? []).filter((c) => !cps.some((x) => x.id === c.id)).flatMap((c) => Array.from({ length: c.n }, (_x, i) => `${id}/cps/${c.id}-${i}`));
    await pool([...gone, ...dead], 4, (p) => this.drive.del(p).catch(() => {}));
  }
  async remove(id: string) {
    this.watching.get(id)?.(); this.watching.delete(id); this.dirty.delete(id); await this.running;
    const m = this.open.get(id) ?? ((await this.drive.get(id)) as Manifest | null);
    await this.drive.del(id); this.open.delete(id); this.metas.delete(id);
    if (this.store.one("SELECT id FROM career WHERE id=?", id)) this.unload(id);
    if (m) await pool([...m.parts.map((h) => `${id}/parts/${h}`), ...m.cps.flatMap((c) => Array.from({ length: c.n }, (_x, i) => `${id}/cps/${c.id}-${i}`))], 4, (p) => this.drive.del(p).catch(() => {}));
  }
}
