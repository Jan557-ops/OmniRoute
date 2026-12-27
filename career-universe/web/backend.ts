import { Store } from "../server/db/store.ts";
import { setModel } from "../server/ai.ts";
import { handle, readableError, type FileResult } from "../server/routes.ts";
import type { PdfKit } from "../server/book.ts";
import { accountDrive, deviceDrive, type Drive } from "./cloud.ts";
import { claudeModel, insideClaude, offerFile, use } from "./claude.ts";
import { Saves } from "./saves.ts";
import { loadSqlite } from "./sqlite.ts";
import { findPictures, type Pictures } from "./pictures.ts";
import regularUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import boldUrl from "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url";

let store: Store, saves: Saves, drive: Drive;
export let pictures: Pictures | null = null;
const bytes = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error("Schrift fehlt"); return new Uint8Array(await r.arrayBuffer()); };
const env = { pdf: async (): Promise<PdfKit> => { const [m, regular, bold] = await Promise.all([import("pdfkit-browser"), bytes(regularUrl), bytes(boldUrl)]); return { Document: m.default, regular, bold }; } };

async function findDrive(): Promise<Drive> {
  if (!insideClaude) return deviceDrive();
  const [db, user] = await Promise.all([use("db"), use("user")]), id = db && user ? await user.id() : null;
  return db && id ? accountDrive(db, id) : deviceDrive();
}
let started: Promise<void> | null = null;
export const start = () => (started ??= (async () => {
  const [d] = await Promise.all([findDrive(), loadSqlite()]);
  drive = d; store = new Store(); saves = new Saves(store, drive);
  await saves.index();
  const cfg = await drive.get("app-settings"); if (cfg?.ai) store.setSetting("ai", cfg.ai);
  void findPictures(drive).then((p) => { pictures = p; listeners.forEach((f) => f()); });
  void claudeModel().then((m) => { setModel(m); listeners.forEach((f) => f()); });
  saves.onRemote = (id) => remote(id); saves.onState = () => listeners.forEach((f) => f());
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void saves.flush(); });
  addEventListener("pagehide", () => void saves.flush());
})().catch((e) => { started = null; throw e; }));

const listeners = new Set<() => void>();
const pictureIds = (id?: string) => store.all(`SELECT pictures_json FROM social_post WHERE pictures_json IS NOT NULL${id ? " AND career_id=?" : ""}`, ...(id ? [id] : [])).flatMap((r) => (r.pictures as { id: string }[]).map((x) => x.id));
/** Entfernt Bilddateien endgültig, sofern sie in keiner anderen Karriere (z. B. einer Kopie) vorkommen. */
async function dropPictures(ids: string[]) {
  if (!ids.length || !pictures) return;
  try { for (const c of saves.list()) await saves.ensure(c.id); } catch { return; } // Im Zweifel bleibt das Bild erhalten.
  const used = new Set(pictureIds());
  for (const x of new Set(ids)) if (!used.has(x)) await pictures.remove(x).catch(() => {});
}
export const status = { subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, get: () => (saves ? `${saves.state}|${drive.kind}|${saves.error}` : "saved|account|") };
let remote: (id: string) => void = () => {};
export const onRemote = (f: (id: string) => void) => { remote = f; };
export const saveNow = () => saves.flush();

/** Gleiche Aufrufe wie bei einem Server – nur dass alles in diesem Browserfenster geschieht. */
export async function request(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<any> {
  await start();
  try {
    if (method === "GET" && path === "/careers") return saves.list();
    const id = path.match(/^\/careers\/(car-[\w-]+)/)?.[1];
    if (method === "DELETE" && path === `/careers/${id}`) { const ids = await saves.ensure(id!).then(() => pictureIds(id), () => []); await saves.remove(id!); void dropPictures(ids); return { ok: true }; }
    if (id) { await saves.ensure(id); if (path.endsWith("/restore")) await saves.checkpoint(id, (body as { id: string }).id); }
    const r = await handle(store, env, path, body, method);
    if (path === "/ai/config" && method === "POST") await drive.set("app-settings", { ai: body as object });
    if (path.endsWith("/cmd/social.delete")) void dropPictures(r.result.pictures);
    const made = method === "POST" && typeof r?.id === "string" && r.id.startsWith("car-") ? r.id : null;
    if (made) saves.touch(made); else if (id && method !== "GET" && !/\/(preview|photo|ask|stories)$/.test(path)) saves.touch(id);
    return r;
  } catch (e) { throw new Error(readableError(e)); }
}
export async function download(path: string): Promise<boolean> { const r = (await request(path)) as FileResult; return offerFile(r.file.name, r.file.data); }
