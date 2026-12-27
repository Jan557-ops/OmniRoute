/**
 * Dauerhafte Speicherung. Ein Spielstand besteht aus vielen kleinen, nach ihrem Inhalt benannten Teilen und einem Verzeichnis.
 * Es wird immer zuerst alles Neue geschrieben und zuletzt das Verzeichnis: Bricht die Verbindung ab, bleibt der alte Stand vollständig.
 */
export interface Drive {
  kind: "account" | "device";
  get(path: string): Promise<any | null>;
  set(path: string, data: object): Promise<void>;
  del(path: string): Promise<void>;
  /** Alle Dokumente einer Sammlung als [id, Inhalt]. */
  list(path: string): Promise<[string, any][]>;
  watch(path: string, cb: (data: any | null) => void): () => void;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function retry<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) try { return await f(); } catch (e) { const c = (e as any)?.code; if (i >= 4 || !["unavailable", "resource_exhausted"].includes(c)) throw e; await wait(400 * 2 ** i + Math.random() * 300); }
}
export function accountDrive(db: any, uid: string): Drive {
  const root = `data/users/${uid}`, at = (p: string) => (p ? `${root}/${p}` : root);
  return {
    kind: "account",
    get: (p) => retry(async () => { const s = await db.doc(at(p)).get(); return s.exists ? structuredClone(s.data()) : null; }),
    set: (p, d) => retry(() => db.doc(at(p)).set(d)),
    del: (p) => retry(() => db.doc(at(p)).delete()),
    list: (p) => retry(async () => (await db.collection(at(p)).limit(1000).get()).docs.map((s: any) => [s.id, s.data()])),
    watch: (p, cb) => db.doc(at(p)).onSnapshot((s: any) => { if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) cb(s.exists ? s.data() : null); }, (e: any) => console.warn("Live-Abgleich beendet", e?.code)),
  };
}
/** Ohne Claude-Konto (z. B. lokale Vorschau) bleibt alles im Browser dieses Geräts. */
export async function deviceDrive(): Promise<Drive> {
  const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open("career-universe", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => { const t = db.transaction("docs", mode), r = f(t.objectStore("docs")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
  const chan = new BroadcastChannel("career-universe-drive");
  return {
    kind: "device",
    get: async (p) => (await tx("readonly", (s) => s.get(p))) ?? null,
    set: async (p, d) => { await tx("readwrite", (s) => s.put(d, p)); chan.postMessage(p); },
    del: async (p) => { await tx("readwrite", (s) => s.delete(p)); },
    list: async (p) => {
      const pre = p ? `${p}/` : "", range = pre ? IDBKeyRange.bound(pre, `${pre}\uffff`) : undefined, keys = (await tx("readonly", (s) => s.getAllKeys(range))) as string[], vals = await tx("readonly", (s) => s.getAll(range));
      return keys.map((k, i) => [k.slice(pre.length), vals[i]] as [string, any]).filter(([k]) => !k.includes("/"));
    },
    watch: (p, cb) => { const f = async (e: MessageEvent) => { if (e.data === p) cb(await tx("readonly", (s) => s.get(p)) ?? null); }; chan.addEventListener("message", f); return () => chan.removeEventListener("message", f); },
  };
}
