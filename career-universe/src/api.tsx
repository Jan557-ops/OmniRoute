import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { download, onRemote, request } from "../web/backend.ts";

export type Any = any;
export const api = <T = Any,>(path: string, body?: unknown, method?: string): Promise<T> => request(path, body, method);
export interface Feed { kind: string; text: string; link?: string; level?: number }
interface Toast { id: number; tone: "ok" | "bad" | "info"; text: string; link?: string }
export interface Game {
  id: string; shell: Any; version: number; player: boolean; date: string; busy: boolean;
  run: (cmd: string, input?: unknown, o?: { ok?: string; quiet?: boolean; path?: string }) => Promise<Any | undefined>;
  refresh: () => void; go: (to: string) => void; digest: Feed[] | null; closeDigest: () => void;
}
const GameCtx = createContext<Game | null>(null);
const ToastCtx = createContext<(tone: Toast["tone"], text: string, link?: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export const useGame = () => useContext(GameCtx)!;

/* Navigation: Ein Artefakt darf nur schlichte Anker (#seite-3) in der Adresse führen. Die vollständige Ansicht merkt sich die Seite selbst. */
const KEY = "cu-route", routes = new Map<string, string>(); let seq = 0;
const stored = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
const current = (): string => { const h = location.hash.slice(1); return routes.get(h) ?? (h && h !== "start" ? stored() : ""); };
const parse = () => { const [p = "", q = ""] = current().replace(/^\//, "").split("?"), s = p.split("/"); return { career: s[0] === "c" ? s[1] : undefined, page: s[0] === "c" ? s[2] || "dashboard" : s[0] || "", query: new URLSearchParams(q) }; };
export function useRoute() {
  const [r, set] = useState(parse);
  useEffect(() => { const f = () => { set(parse()); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return r;
}
export const nav = (to: string) => {
  if (current() === to) return;
  const page = to.split("?")[0]!.split("/").filter(Boolean).at(-1) ?? "", name = to.length > 1 ? `${page === "einstellungen" ? "optionen" : page.replace(/[^a-z]/g, "") || "seite"}-${++seq}-${Date.now().toString(36)}` : "start";
  routes.set(name, name === "start" ? "" : to);
  try { localStorage.setItem(KEY, name === "start" ? "" : to); } catch { /* ohne Speicher startet die Seite in der Übersicht */ }
  location.hash = name;
};

export function ToastHost({ children }: { children: ReactNode }) {
  const [list, set] = useState<Toast[]>([]), n = useRef(0), route = useRoute();
  const push = useCallback((tone: Toast["tone"], text: string, link?: string) => {
    const id = ++n.current;
    set((l) => [...l.slice(-3), { id, tone, text, link }]);
    setTimeout(() => set((l) => l.filter((t) => t.id !== id)), tone === "bad" ? 9000 : 5200);
  }, []);
  return (
    <ToastCtx value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[70] flex flex-col items-end gap-2 sm:left-auto sm:w-96" role="status" aria-live="polite">
        {list.map((t) => (
          <button key={t.id} onClick={() => { set((l) => l.filter((x) => x.id !== t.id)); if (t.link && route.career) nav(`/c/${route.career}/${t.link}`); }} className={`toast-in pointer-events-auto w-full rounded-lg border bg-raised px-4 py-3 text-left shadow-xl shadow-black/40 ${t.tone === "bad" ? "border-bad/60" : t.tone === "ok" ? "border-good/50" : "border-line"}`}>
            <span className={`mr-2 font-semibold ${t.tone === "bad" ? "text-bad" : t.tone === "ok" ? "text-good" : "text-lamp"}`}>{t.tone === "bad" ? "Nicht möglich" : t.tone === "ok" ? "Gespeichert" : "Neu"}</span>{t.text}
          </button>
        ))}
      </div>
    </ToastCtx>
  );
}
export function GameProvider({ id, children, onMissing }: { id: string; children: ReactNode; onMissing: () => void }) {
  const [shell, setShell] = useState<Any>(null), [version, setVersion] = useState(0), [busy, setBusy] = useState(false), [digest, setDigest] = useState<Feed[] | null>(null), toast = useToast(), lock = useRef(false);
  useEffect(() => { let live = true; api(`/careers/${id}/view/shell`).then((s) => live && setShell(s)).catch((e) => { if (live) { toast("bad", e.message); if (/nicht gefunden/.test(e.message)) onMissing(); } }); return () => { live = false; }; }, [id, version]);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  // Andere Fenster und Geräte: Der dort gespeicherte Stand wird sofort übernommen.
  useEffect(() => { onRemote((x) => { if (x === id) { toast("info", "Auf einem anderen Gerät wurde weitergespielt. Der neue Stand ist geladen."); setVersion((v) => v + 1); } }); return () => onRemote(() => {}); }, [id, toast]);
  const go = useCallback((to: string) => nav(`/c/${id}/${to}`), [id]);
  const run: Game["run"] = useCallback(async (cmd, input = {}, o = {}) => {
    if (lock.current) return undefined; // Doppelklicks lösen keine zweite Buchung aus.
    lock.current = true; setBusy(true);
    try {
      const r = await api(o.path ?? `/careers/${id}/cmd/${cmd}`, input);
      refresh();
      if (!o.quiet) {
        const feed: Feed[] = (r.feed ?? []).filter((f: Feed) => f.level !== 3); // Wichtiges geht als eigenes Fenster auf.
        if (o.ok) toast("ok", o.ok);
        if (feed.length > 3) setDigest(feed); else for (const f of feed) toast("info", f.text, f.link);
        if (!o.ok && !feed.length && typeof r.result === "string") toast("info", r.result);
      }
      return r.result ?? true;
    } catch (e) { toast("bad", (e as Error).message); return undefined; }
    finally { lock.current = false; setBusy(false); }
  }, [id, refresh, toast]);
  const value = useMemo<Game | null>(() => shell && { id, shell, version, player: shell.mode === "player", date: shell.date, busy, run, refresh, go, digest, closeDigest: () => setDigest(null) }, [id, shell, version, busy, run, refresh, go, digest]);
  if (!value) return <div className="grid min-h-dvh place-items-center text-mute">Karriere wird geladen …</div>;
  return <GameCtx value={value}>{children}</GameCtx>;
}
export function useView<T = Any>(name: string): T | null {
  const { id, version } = useGame(), [d, set] = useState<{ n: string; v: T } | null>(null), toast = useToast();
  useEffect(() => { let live = true; api(`/careers/${id}/view/${name}`).then((v) => live && set({ n: name, v })).catch((e) => live && toast("bad", e.message)); return () => { live = false; }; }, [id, name, version]);
  return d?.n === name ? d.v : null;
}
export const fileText = (f: File) => f.text();

/** Datei erzeugen und zum Speichern anbieten. */
export function useDownload() {
  const toast = useToast(), [busy, setBusy] = useState(false);
  return { busy, save: async (path: string) => { setBusy(true); try { if (await download(path)) toast("ok", "Datei übergeben."); } catch (e) { toast("bad", (e as Error).message); } finally { setBusy(false); } } };
}
