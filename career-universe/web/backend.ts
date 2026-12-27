import { Store } from "../server/db/store.ts";
import { setModel } from "../server/ai.ts";
import { handle, readableError, type FileResult } from "../server/routes.ts";
import type { PdfKit } from "../server/book.ts";
import { accountDrive, deviceDrive, type Drive } from "./cloud.ts";
import { claudeModel, insideClaude, offerFile, use } from "./claude.ts";
import { Saves } from "./saves.ts";
import { loadSqlite } from "./sqlite.ts";
import regularUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import boldUrl from "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url";

let store: Store, saves: Saves, drive: Drive;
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
  void claudeModel().then((m) => { setModel(m); listeners.forEach((f) => f()); });
  saves.onRemote = (id) => remote(id); saves.onState = () => listeners.forEach((f) => f());
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void saves.flush(); });
  addEventListener("pagehide", () => void saves.flush());
})().catch((e) => { started = null; throw e; }));

const listeners = new Set<() => void>();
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
    if (method === "DELETE" && path === `/careers/${id}`) { await saves.remove(id!); return { ok: true }; }
    if (id) { await saves.ensure(id); if (path.endsWith("/restore")) await saves.checkpoint(id, (body as { id: string }).id); }
    const r = await handle(store, env, path, body, method);
    if (path === "/ai/config" && method === "POST") await drive.set("app-settings", { ai: body as object });
    const made = method === "POST" && typeof r?.id === "string" && r.id.startsWith("car-") ? r.id : null;
    if (made) saves.touch(made); else if (id && method !== "GET" && !/\/(preview|photo|ask|stories)$/.test(path)) saves.touch(id);
    return r;
  } catch (e) { throw new Error(readableError(e)); }
}
export async function download(path: string): Promise<boolean> { const r = (await request(path)) as FileResult; return offerFile(r.file.name, r.file.data); }
