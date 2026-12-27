/** Startet die gebaute Seite mit nachgebauter Claude-Umgebung: Kontospeicher, Nutzer, Downloads und Claude selbst. */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";

export const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm" };
export async function serve(dist) {
  const s = createServer((q, r) => { const p = join(dist, normalize(decodeURIComponent(q.url.split("?")[0])).replace(/^\/$/, "index.html")); if (!p.startsWith(dist) || !existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); r.end(readFileSync(p)); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}
/** Gemeinsamer Kontospeicher: mehrere Browser-Kontexte verhalten sich wie mehrere Geräte. */
export class Account {
  docs = new Map(); files = new Map(); pages = new Set(); saved = []; log = []; asked = []; answer = () => '{"text":"Antwort von Claude"}';
  async attach(ctx) {
    await ctx.route("**/_blob/*", (r) => { const f = this.files.get(decodeURIComponent(new URL(r.request().url()).pathname.split("/").at(-1))); return f ? r.fulfill({ contentType: f.type, body: f.body }) : r.fulfill({ status: 404 }); });
    await ctx.exposeBinding("__claude", async ({ page }, op, a, b) => {
      this.pages.add(page);
      this.log.push(`${Date.now() % 1e6} ${page.where} ${op} ${String(a).slice(-60)} ${op === "set" && !/parts|cps/.test(a) ? JSON.stringify({ seq: JSON.parse(b).seq, d: JSON.parse(b).meta?.game_date }) : ""}`);
      if (op === "get") return this.docs.get(a) ?? null;
      if (op === "set") { if (b.length > 256 * 1024) throw new Error("resource_exhausted"); this.docs.set(a, b); this.tell(a); return; }
      if (op === "del") { this.docs.delete(a); this.tell(a); return; }
      if (op === "list") return [...this.docs].filter(([k]) => k.startsWith(`${a}/`) && !k.slice(a.length + 1).includes("/"));
      if (op === "save") { this.saved.push({ name: a, size: b.size, head: b.head }); return; }
      if (op === "upload") { const id = `asset-${this.files.size + 1}`; this.files.set(id, { type: a, body: Buffer.from(b, "base64") }); return id; }
      if (op === "unload") { this.files.delete(a); return; }
      if (op === "sample") { this.asked.push({ prompt: a, images: b }); return this.answer(a, b); }
    });
    await ctx.addInitScript(() => {
      const call = window.__claude, subs = new Map(), snap = (path, d) => ({ id: path.split("/").at(-1), exists: d != null, data: () => (d == null ? undefined : Object.freeze(JSON.parse(d))), metadata: { fromCache: false, hasPendingWrites: false } });
      window.__changed = (p, d) => subs.get(p)?.forEach((f) => f(snap(p, d)));
      const doc = (p) => ({ get: async () => snap(p, await call("get", p)), set: (d) => call("set", p, JSON.stringify(d)), delete: () => call("del", p), onSnapshot: (f) => { const s = subs.get(p) ?? new Set(); subs.set(p, s); s.add(f); call("get", p).then((d) => f(snap(p, d))); return () => s.delete(f); } });
      const col = (p) => ({ limit: () => col(p), get: async () => ({ docs: (await call("list", p)).map(([k, d]) => snap(k, d)) }) });
      const caps = { db: { doc, collection: col }, user: { id: async () => "nutzer1" }, assets: { upload: async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); const id = await call("upload", b.type, btoa(t)); return { id, url: `/_blob/${id}`, sizeBytes: u.length, contentType: b.type }; }, delete: (id) => call("unload", id) }, downloads: { save: async ({ filename, data }) => { const b = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data.buffer ?? data); await call("save", filename, { size: b.length, head: String.fromCharCode(...b.slice(0, 5)) }); return { status: "saved" }; } },
        sample: async (input, o) => ({ text: await call("sample", typeof input === "string" ? input : input.map((m) => m.content).join("\n"), o?.images?.length ?? 0) }) };
      window.claude = { use: async (n) => caps[n] ?? null };
    });
  }
  tell(p) { for (const g of this.pages) if (!g.isClosed()) g.evaluate(([k, d]) => window.__changed?.(k, d), [p, this.docs.get(p) ?? null]).catch(() => {}); }
}
/** Sammelt alles, was in der Konsole oder als Meldung auf einen Fehler hindeutet. */
export function watch(page, errors, where) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${where()}: Konsole: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => errors.push(`${where()}: ${String(e.stack ?? e).slice(0, 400)}`));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`${where()}: ${r.status()} ${r.url()}`); });
}
