import { z } from "zod";
import type { Row, Store } from "./db/store.ts";
import { isIsoDate } from "../shared/dates.ts";
import { goBack } from "./engine/goback.ts";
import { createCheckpoint, dumpCareer, importDump, restoreCheckpoint, rewindTo, type Dump } from "./db/history.ts";
import { farFrom } from "./engine/homes.ts";
import { checkOuting, outingSchema, remote, whenText } from "./engine/outings.ts";
import { aiConfigSchema, aiState, ask, chatReply, proposeStories, readPhotos } from "./ai.ts";
import { bookMarkdown, bookPdf, type PdfKit } from "./book.ts";
import { execute } from "./commands.ts";
import { careerContext, contextMarkdown, STORY_FORMAT } from "./context-export.ts";
import { LEAGUES } from "./data/clubs.ts";
import { Ctx, UserError } from "./engine/context.ts";
import { createCareer } from "./engine/create.ts";
import { FIELDS, IMPORT_KINDS, IMPORT_LABEL, previewImport, type ImportKind } from "./import.ts";
import { listCareers, view } from "./views.ts";
import { templateSchema } from "./story/schema.ts";

z.config(z.locales.de());
export interface Env { pdf: () => Promise<PdfKit> }
interface Request { store: Store; m: string[]; body: any; query: URLSearchParams; env: Env }
export interface FileResult { file: { name: string; data: string | Uint8Array } }
const file = (data: string | Uint8Array, name: string): FileResult => ({ file: { name: name.replace(/[\\/:*?"<>|]+/g, "-"), data } });

export function readableError(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues.slice(0, 4).map((i) => `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}`).join(" · ");
  if (e instanceof UserError) return e.message;
  console.error(e);
  return "Unerwarteter Fehler. Diese Aktion wurde nicht gespeichert.";
}

/** Alle Funktionen der Anwendung als Routen: Die Oberfläche kennt nur diese Schnittstelle. */
export const routes: [string, RegExp, (r: Request) => unknown][] = [
  ["GET", /^\/ai\/config$/, ({ store }) => aiState(store)],
  ["POST", /^\/ai\/config$/, ({ store, body }) => { store.setSetting("ai", aiConfigSchema.parse(body)); return aiState(store); }],
  ["POST", /^\/careers\/([\w-]+)\/photo$/, ({ store, body, m }) => readPhotos(store, m[1]!, z.object({ images: z.array(z.instanceof(Blob)).min(1, "Bitte ein Foto auswählen").max(6, "Höchstens sechs Fotos auf einmal"), kind: z.enum(["auto", ...IMPORT_KINDS]).default("auto") }).parse(body))],
  ["GET", /^\/careers$/, ({ store }) => listCareers(store)],
  ["POST", /^\/careers$/, async ({ store, body }) => ({ id: createCareer(store, body) })],
  ["GET", /^\/clubs$/, () => LEAGUES.map((l) => ({ name: l.name, country: l.country, tier: l.tier, clubs: l.clubs.split("\n").map((x) => { const [name, short, color1, color2, level] = x.split("|"); return { name, short, color1, color2, level: Number(level) }; }) }))],
  ["POST", /^\/import$/, async ({ store, body }) => { const i = body; return { id: importDump(store, i.dump as Dump, i.name || undefined) }; }],
  ["GET", /^\/templates\/(\w+)\.csv$/, ({ store, m }) => { const k = m[1] as ImportKind; if (!IMPORT_KINDS.includes(k)) throw new UserError("Vorlage nicht gefunden"); return file("\uFEFF" + FIELDS[k].map((f) => f[1]).join(";") + "\r\n", `vorlage-${k}.csv`); }],
  ["DELETE", /^\/careers\/([\w-]+)$/, ({ store, m }) => { store.tx(() => { store.run("UPDATE log_ctx SET action_id=NULL WHERE id=1"); store.db.exec("PRAGMA defer_foreign_keys=ON"); if (!store.run("DELETE FROM career WHERE id=?", m[1]).changes) throw new UserError("Karriere nicht gefunden"); }); return { ok: true }; }],
  ["POST", /^\/careers\/([\w-]+)\/duplicate$/, async ({ store, body, m }) => { const i = body, d = dumpCareer(store, m[1]!); return { id: importDump(store, d, z.string().trim().min(1).max(80).parse(i.name ?? `${d.career.name} (Kopie)`)) }; }],
  ["GET", /^\/careers\/([\w-]+)\/view\/(\w+)$/, ({ store, m }) => view(store, m[1]!, m[2]!)],
  ["POST", /^\/careers\/([\w-]+)\/cmd\/([\w.]+)$/, async ({ store, body, m }) => execute(store, m[1]!, m[2]!, body)],
  ["POST", /^\/careers\/([\w-]+)\/checkpoints$/, async ({ store, body, m }) => { const i = z.object({ name: z.string().trim().min(1, "Bitte einen Namen vergeben").max(80) }).parse(body); return { id: createCheckpoint(store, m[1]!, i.name, "manual") }; }],
  ["DELETE", /^\/careers\/([\w-]+)\/checkpoints\/([\w-]+)$/, ({ store, m }) => { store.run("DELETE FROM checkpoint WHERE career_id=? AND id=?", m[1], m[2]); return { ok: true }; }],
  ["POST", /^\/careers\/([\w-]+)\/restore$/, async ({ store, body, m }) => { restoreCheckpoint(store, m[1]!, z.object({ id: z.string() }).parse(body).id); return { ok: true }; }],
  ["POST", /^\/careers\/([\w-]+)\/rewind$/, async ({ store, body, m }) => ({ changes: rewindTo(store, m[1]!, z.object({ action: z.number().int() }).parse(body).action) })],
  ["POST", /^\/careers\/([\w-]+)\/back$/, async ({ store, body, m }) => goBack(store, m[1]!, z.object({ date: z.string().refine(isIsoDate, "Ungültiges Datum") }).parse(body).date)],
  ["GET", /^\/careers\/([\w-]+)\/export\.json$/, ({ store, m }) => { const d = dumpCareer(store, m[1]!); return file(JSON.stringify(d), `${d.career.name}-${d.career.game_date}.cusave.json`); }],
  ["GET", /^\/careers\/([\w-]+)\/context\.md$/, ({ store, m, query }) => { const c = new Ctx(store, m[1]!), t = contextMarkdown(c); if (query.has("inline")) return { text: t }; return file(t, `kontext-${c.self().name}-${c.date}.md`); }],
  ["GET", /^\/careers\/([\w-]+)\/context\.json$/, ({ store, m }) => { const c = new Ctx(store, m[1]!); return file(JSON.stringify({ format: "career-universe-context", kontext: careerContext(c), storyline_format: STORY_FORMAT }, null, 2), `kontext-${c.self().name}-${c.date}.json`); }],
  ["GET", /^\/careers\/([\w-]+)\/book\.md$/, ({ store, m }) => { const c = new Ctx(store, m[1]!); return file(bookMarkdown(c), `karrierebuch-${c.self().name}.md`); }],
  ["GET", /^\/careers\/([\w-]+)\/book\.pdf$/, async ({ store, m, env }) => { const c = new Ctx(store, m[1]!); return file(await bookPdf(c, await env.pdf()), `karrierebuch-${c.self().name}.pdf`); }],
  ["POST", /^\/careers\/([\w-]+)\/import\/preview$/, async ({ store, body, m }) => { new Ctx(store, m[1]!); const i = z.object({ kind: z.enum(IMPORT_KINDS), text: z.string().min(2, "Bitte Daten einfügen oder eine Datei auswählen").max(5_000_000) }).parse(body); return { ...previewImport(i.kind, i.text), label: IMPORT_LABEL[i.kind] }; }],
  ["POST", /^\/careers\/([\w-]+)\/story\/preview$/, async ({ store, body, m }) => {
    new Ctx(store, m[1]!); const { text } = z.object({ text: z.string().min(2).max(500_000) }).parse(body); let j: any;
    const raw = text.replace(/^[\s\S]*?```(?:json)?\s*/i, (x) => (text.includes("```") ? "" : x)).replace(/```[\s\S]*$/, "");
    try { j = JSON.parse(raw.trim()); } catch { throw new UserError("Der Text enthält kein gültiges JSON. Kopiere nur den JSON-Teil der KI-Antwort."); }
    const list = Array.isArray(j) ? j : (j.templates ?? j.storylines ?? [j]);
    if (!Array.isArray(list) || !list.length) throw new UserError("Es wurden keine Vorlagen gefunden.");
    return { items: list.slice(0, 40).map((t: unknown) => { const r = templateSchema.safeParse(t); return r.success ? { ok: true, template: r.data } : { ok: false, title: String((t as Row)?.title ?? (t as Row)?.id ?? "Ohne Titel"), errors: r.error.issues.slice(0, 5).map((x) => `${x.path.join(".")}: ${x.message}`) }; }) };
  }],
  ["POST", /^\/careers\/([\w-]+)\/ai\/ask$/, async ({ store, body, m }) => ask(store, m[1]!, z.object({ role: z.string(), question: z.string().max(2000).default(""), kind: z.enum(["answer", "article"]).default("answer") }).parse(body))],
  ["POST", /^\/careers\/([\w-]+)\/ai\/chat$/, async ({ store, body, m }) => { const i = z.object({ person_id: z.string(), text: z.string().trim().min(1).max(1000) }).parse(body); const r = await chatReply(store, m[1]!, i.person_id, i.text); return execute(store, m[1]!, "chat.free", { ...i, ai_reply: r?.text, ai_plan: r?.plan }); }],
  ["POST", /^\/careers\/([\w-]+)\/ai\/outing$/, async ({ store, body, m }) => {
    const i = outingSchema.parse(body), c = new Ctx(store, m[1]!), { o } = checkOuting(c, i.person_id, i.outing, i.date), w = whenText(c, i.date);
    const r = await chatReply(store, m[1]!, i.person_id, `${o.ask}, ${w}?`, `Ihr macht gerade fest aus: ${o.name}, ${w}. Du bist dabei. Sag nur kurz etwas dazu, ohne Uhrzeit und Preis, und schlag nichts anderes vor.${remote(o.id) ? (o.id === "heimat" ? " Du bekommst also Besuch, dein Gegenüber kommt in die Heimat." : "") : farFrom(c, c.get("person", i.person_id)) ? " Du reist dafür an." : ""}`);
    return execute(store, m[1]!, "chat.outing", { ...i, ai_reply: r?.text });
  }],
  ["POST", /^\/careers\/([\w-]+)\/ai\/stories$/, async ({ store, body, m }) => proposeStories(store, m[1]!, z.object({ wish: z.string().max(600).default("") }).parse(body).wish)],
];

export async function handle(store: Store, env: Env, path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<any> {
  const [p = "", q = ""] = path.split("?");
  for (const [verb, re, run] of routes) { const m = verb === method ? p.match(re) : null; if (m) return (await run({ store, m: [...m], body, query: new URLSearchParams(q), env })) ?? null; }
  throw new UserError("Diese Funktion gibt es nicht.");
}
