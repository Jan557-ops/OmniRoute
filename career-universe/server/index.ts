import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { z } from "zod";
import { Store, type Row } from "./db/store.ts";
import { createCheckpoint, dumpCareer, importDump, restoreCheckpoint, rewindTo, type Dump } from "./db/history.ts";
import { aiConfigSchema, ask, chatReply, proposeStories, testAi, type AiConfig } from "./ai.ts";
import { bookMarkdown, bookPdf } from "./book.ts";
import { execute } from "./commands.ts";
import { careerContext, contextMarkdown, STORY_FORMAT } from "./context-export.ts";
import { LEAGUES } from "./data/clubs.ts";
import { Ctx, UserError } from "./engine/context.ts";
import { createCareer } from "./engine/create.ts";
import { FIELDS, guessFromOcr, IMPORT_KINDS, IMPORT_LABEL, previewImport, type ImportKind } from "./import.ts";
import { recognize } from "./ocr.ts";
import { listCareers, publicAi, view } from "./views.ts";
import { templateSchema } from "./story/schema.ts";

z.config(z.locales.de());
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
class HttpError extends Error { status: number; constructor(status: number, m: string) { super(m); this.status = status; } }

export function readableError(e: unknown): { status: number; message: string } {
  if (e instanceof HttpError) return { status: e.status, message: e.message };
  if (e instanceof z.ZodError) return { status: 400, message: e.issues.slice(0, 4).map((i) => `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}`).join(" · ") };
  if (e instanceof UserError) return { status: 400, message: e.message };
  console.error(e);
  return { status: 500, message: "Unerwarteter Fehler. Es wurde nichts gespeichert. Details stehen im Fenster des Servers." };
}
const body = async (req: IncomingMessage, max = 40_000_000): Promise<Buffer> => {
  const parts: Buffer[] = []; let n = 0;
  for await (const p of req) { n += (p as Buffer).length; if (n > max) throw new HttpError(413, "Die Datei ist zu groß."); parts.push(p as Buffer); }
  return Buffer.concat(parts);
};
const json = async (req: IncomingMessage): Promise<any> => {
  if (!/^application\/json/.test(req.headers["content-type"] ?? "")) throw new HttpError(415, "Es werden JSON-Daten erwartet.");
  const b = await body(req);
  try { return b.length ? JSON.parse(b.toString("utf8")) : {}; } catch { throw new HttpError(400, "Die übermittelten Daten sind kein gültiges JSON."); }
};
const send = (req: IncomingMessage, res: ServerResponse, data: unknown, status = 200) => {
  let b: Buffer = Buffer.from(JSON.stringify(data ?? null)); const h: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (b.length > 4000 && /gzip/.test(String(req.headers["accept-encoding"] ?? ""))) { b = gzipSync(b, { level: 1 }); h["content-encoding"] = "gzip"; }
  res.writeHead(status, h).end(b);
};
const download = (res: ServerResponse, data: string | Buffer, type: string, name: string) => res.writeHead(200, { "content-type": type, "cache-control": "no-store", "content-disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}` }).end(data);

export function createApp(store: Store, dataDir: string) {
  const routes: [string, RegExp, (r: { req: IncomingMessage; res: ServerResponse; m: string[]; url: URL }) => unknown][] = [
    ["GET", /^\/api\/careers$/, () => listCareers(store)],
    ["POST", /^\/api\/careers$/, async ({ req }) => ({ id: createCareer(store, await json(req)) })],
    ["GET", /^\/api\/clubs$/, () => LEAGUES.map((l) => ({ name: l.name, country: l.country, tier: l.tier, clubs: l.clubs.split("\n").map((x) => { const [name, short, color1, color2, level] = x.split("|"); return { name, short, color1, color2, level: Number(level) }; }) }))],
    ["GET", /^\/api\/ai\/config$/, () => publicAi(store)],
    ["POST", /^\/api\/ai\/config$/, async ({ req }) => { const i = aiConfigSchema.parse(await json(req)), old = store.setting<AiConfig>("ai", { provider: "none" }); store.setSetting("ai", { ...i, key: i.key === undefined ? (old.url === i.url ? old.key : undefined) : i.key || undefined }); return publicAi(store); }],
    ["POST", /^\/api\/ai\/test$/, async () => ({ message: await testAi(store.setting<AiConfig>("ai", { provider: "none" })) })],
    ["POST", /^\/api\/import$/, async ({ req }) => { const i = await json(req); return { id: importDump(store, i.dump as Dump, i.name || undefined) }; }],
    ["GET", /^\/api\/templates\/(\w+)\.csv$/, ({ res, m }) => { const k = m[1] as ImportKind; if (!IMPORT_KINDS.includes(k)) throw new HttpError(404, "Vorlage nicht gefunden"); download(res, "\uFEFF" + FIELDS[k].map((f) => f[1]).join(";") + "\r\n", "text/csv; charset=utf-8", `vorlage-${k}.csv`); }],
    ["DELETE", /^\/api\/careers\/([\w-]+)$/, ({ m }) => { store.tx(() => { store.run("UPDATE log_ctx SET action_id=NULL WHERE id=1"); store.db.exec("PRAGMA defer_foreign_keys=ON"); if (!store.run("DELETE FROM career WHERE id=?", m[1]).changes) throw new UserError("Karriere nicht gefunden"); }); return { ok: true }; }],
    ["POST", /^\/api\/careers\/([\w-]+)\/duplicate$/, async ({ req, m }) => { const i = await json(req), d = dumpCareer(store, m[1]!); return { id: importDump(store, d, z.string().trim().min(1).max(80).parse(i.name ?? `${d.career.name} (Kopie)`)) }; }],
    ["GET", /^\/api\/careers\/([\w-]+)\/view\/(\w+)$/, ({ m }) => view(store, m[1]!, m[2]!)],
    ["POST", /^\/api\/careers\/([\w-]+)\/cmd\/([\w.]+)$/, async ({ req, m }) => execute(store, m[1]!, m[2]!, await json(req))],
    ["POST", /^\/api\/careers\/([\w-]+)\/checkpoints$/, async ({ req, m }) => { const i = z.object({ name: z.string().trim().min(1, "Bitte einen Namen vergeben").max(80) }).parse(await json(req)); return { id: createCheckpoint(store, m[1]!, i.name, "manual") }; }],
    ["DELETE", /^\/api\/careers\/([\w-]+)\/checkpoints\/([\w-]+)$/, ({ m }) => { store.run("DELETE FROM checkpoint WHERE career_id=? AND id=?", m[1], m[2]); return { ok: true }; }],
    ["POST", /^\/api\/careers\/([\w-]+)\/restore$/, async ({ req, m }) => { restoreCheckpoint(store, m[1]!, z.object({ id: z.string() }).parse(await json(req)).id); return { ok: true }; }],
    ["POST", /^\/api\/careers\/([\w-]+)\/rewind$/, async ({ req, m }) => ({ changes: rewindTo(store, m[1]!, z.object({ action: z.number().int() }).parse(await json(req)).action) })],
    ["GET", /^\/api\/careers\/([\w-]+)\/export\.json$/, ({ res, m }) => { const d = dumpCareer(store, m[1]!); download(res, JSON.stringify(d), "application/json", `${d.career.name}-${d.career.game_date}.cusave.json`); }],
    ["GET", /^\/api\/careers\/([\w-]+)\/context\.md$/, ({ res, m, url }) => { const c = new Ctx(store, m[1]!), t = contextMarkdown(c); if (url.searchParams.has("inline")) return { text: t }; download(res, t, "text/markdown; charset=utf-8", `kontext-${c.self().name}-${c.date}.md`); }],
    ["GET", /^\/api\/careers\/([\w-]+)\/context\.json$/, ({ res, m }) => { const c = new Ctx(store, m[1]!); download(res, JSON.stringify({ format: "career-universe-context", kontext: careerContext(c), storyline_format: STORY_FORMAT }, null, 2), "application/json", `kontext-${c.self().name}-${c.date}.json`); }],
    ["GET", /^\/api\/careers\/([\w-]+)\/book\.md$/, ({ res, m }) => { const c = new Ctx(store, m[1]!); download(res, bookMarkdown(c), "text/markdown; charset=utf-8", `karrierebuch-${c.self().name}.md`); }],
    ["GET", /^\/api\/careers\/([\w-]+)\/book\.pdf$/, async ({ res, m }) => { const c = new Ctx(store, m[1]!); download(res, await bookPdf(c), "application/pdf", `karrierebuch-${c.self().name}.pdf`); }],
    ["POST", /^\/api\/careers\/([\w-]+)\/import\/preview$/, async ({ req, m }) => { new Ctx(store, m[1]!); const i = z.object({ kind: z.enum(IMPORT_KINDS), text: z.string().min(2, "Bitte Daten einfügen oder eine Datei auswählen").max(5_000_000) }).parse(await json(req)); return { ...previewImport(i.kind, i.text), label: IMPORT_LABEL[i.kind] }; }],
    ["POST", /^\/api\/careers\/([\w-]+)\/story\/preview$/, async ({ req, m }) => {
      new Ctx(store, m[1]!); const { text } = z.object({ text: z.string().min(2).max(500_000) }).parse(await json(req)); let j: any;
      const raw = text.replace(/^[\s\S]*?```(?:json)?\s*/i, (x) => (text.includes("```") ? "" : x)).replace(/```[\s\S]*$/, "");
      try { j = JSON.parse(raw.trim()); } catch { throw new UserError("Der Text enthält kein gültiges JSON. Kopiere nur den JSON-Teil der KI-Antwort."); }
      const list = Array.isArray(j) ? j : (j.templates ?? j.storylines ?? [j]);
      if (!Array.isArray(list) || !list.length) throw new UserError("Es wurden keine Vorlagen gefunden.");
      return { items: list.slice(0, 40).map((t: unknown) => { const r = templateSchema.safeParse(t); return r.success ? { ok: true, template: r.data } : { ok: false, title: String((t as Row)?.title ?? (t as Row)?.id ?? "Ohne Titel"), errors: r.error.issues.slice(0, 5).map((x) => `${x.path.join(".")}: ${x.message}`) }; }) };
    }],
    ["POST", /^\/api\/careers\/([\w-]+)\/ocr$/, async ({ req, m }) => { const c = new Ctx(store, m[1]!), img = await body(req, 15_000_000), r = await recognize(img, dataDir); return { ...r, ...guessFromOcr(r.text, c.all("SELECT name FROM club WHERE career_id=?").map((x) => x.name), c.club()?.name ?? null) }; }],
    ["POST", /^\/api\/careers\/([\w-]+)\/ai\/ask$/, async ({ req, m }) => ask(store, m[1]!, z.object({ role: z.string(), question: z.string().max(2000).default(""), kind: z.enum(["answer", "article"]).default("answer") }).parse(await json(req)))],
    ["POST", /^\/api\/careers\/([\w-]+)\/ai\/chat$/, async ({ req, m }) => { const i = z.object({ person_id: z.string(), text: z.string().trim().min(1).max(1000) }).parse(await json(req)); return execute(store, m[1]!, "chat.free", { ...i, ai_reply: await chatReply(store, m[1]!, i.person_id, i.text) }); }],
    ["POST", /^\/api\/careers\/([\w-]+)\/ai\/stories$/, async ({ req, m }) => proposeStories(store, m[1]!, z.object({ wish: z.string().max(600).default("") }).parse(await json(req)).wish)],
  ];
  const dist = join(ROOT, "dist");
  const serve = (res: ServerResponse, path: string) => {
    const file = resolve(dist, "." + normalize(decodeURIComponent(path))), ok = file.startsWith(dist + sep) && existsSync(file) && statSync(file).isFile(), f = ok ? file : join(dist, "index.html");
    if (!existsSync(f)) { res.writeHead(503, { "content-type": "text/plain; charset=utf-8" }).end("Die Oberfläche wurde noch nicht gebaut. Bitte „npm start“ verwenden."); return; }
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream", "cache-control": ok && path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" }).end(readFileSync(f));
  };
  return createServer(async (req, res) => {
    try {
      res.setHeader("x-content-type-options", "nosniff"); res.setHeader("referrer-policy", "no-referrer"); res.setHeader("x-frame-options", "DENY");
      res.setHeader("content-security-policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
      // Schutz vor fremden Webseiten: nur Aufrufe über die lokale Adresse, Schreibzugriffe nur aus der eigenen Oberfläche.
      if (!LOOPBACK.test(req.headers.host ?? "")) throw new HttpError(403, "Zugriff nur über localhost möglich.");
      const origin = req.headers.origin;
      if (origin && !LOOPBACK.test(origin.replace(/^https?:\/\//, ""))) throw new HttpError(403, "Fremde Herkunft abgelehnt.");
      const url = new URL(req.url ?? "/", "http://localhost");
      if (!url.pathname.startsWith("/api/")) { if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Nicht erlaubt"); return serve(res, url.pathname); }
      for (const [method, re, run] of routes) {
        const m = req.method === method ? url.pathname.match(re) : null;
        if (!m) continue;
        const r = await run({ req, res, m, url });
        if (!res.headersSent) send(req, res, r);
        return;
      }
      throw new HttpError(404, "Nicht gefunden");
    } catch (e) { const { status, message } = readableError(e); if (!res.headersSent) send(req, res, { error: message }, status); else res.end(); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dataDir = resolve(process.env.CU_DATA_DIR ?? join(ROOT, "data")), port = Number(process.env.CU_PORT ?? 4270), path = join(dataDir, "career-universe.db"), existed = existsSync(path);
  const store = new Store(path);
  if (existed) store.backupFile(path, "start");
  const server = createApp(store, dataDir);
  server.on("error", (e: NodeJS.ErrnoException) => { console.error(e.code === "EADDRINUSE" ? `Port ${port} ist belegt. Läuft Career Universe bereits? Sonst mit CU_PORT einen anderen Port wählen.` : e); process.exit(1); });
  server.listen(port, "127.0.0.1", () => console.log(`Career Universe läuft: http://localhost:${port}\nDaten: ${path}\nBeenden mit Strg+C`));
  const stop = () => { server.close(); server.closeAllConnections(); store.close(); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);
}
