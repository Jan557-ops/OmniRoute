import { gunzipSync, gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import type { Row, Store } from "./store.ts";
import { MIGRATIONS } from "./migrations.ts";
import { UserError } from "../engine/context.ts";

export const newKey = () => randomBytes(5).toString("hex");
export const DUMP_FORMAT = "career-universe-save";
export interface Dump { format: string; schema: number; key: string; exported: string; career: Row; tables: Record<string, Row[]> }

const raw = (s: Store, sql: string, ...p: any[]) => s.db.prepare(sql).all(...p) as Row[];
const rawInsert = (s: Store, t: string, row: Row) => {
  const cols = s.columns(t);
  const k = Object.keys(row).filter((c) => cols.has(c));
  s.db.prepare(`INSERT INTO ${t}(${k.join(",")}) VALUES(${k.map(() => "?").join(",")})`).run(...k.map((c) => row[c]));
};

export function dumpCareer(s: Store, careerId: string): Dump {
  const career = raw(s, "SELECT * FROM career WHERE id=?", careerId)[0];
  if (!career) throw new UserError("Karriere nicht gefunden");
  const tables: Record<string, Row[]> = {};
  for (const t of s.careerTables) tables[t] = raw(s, `SELECT * FROM ${t} WHERE career_id=? ORDER BY rowid`, careerId);
  return { format: DUMP_FORMAT, schema: MIGRATIONS.at(-1)!.version, key: career.key, exported: new Date().toISOString(), career, tables };
}

/** Ersetzt den aktuellen Stand einer Karriere vollständig durch den Dump. */
export function loadDump(s: Store, careerId: string, dump: Dump) {
  s.tx(() => {
    s.db.exec("PRAGMA defer_foreign_keys=ON; UPDATE log_ctx SET action_id=NULL");
    for (const t of [...s.careerTables].reverse()) s.db.prepare(`DELETE FROM ${t} WHERE career_id=?`).run(careerId);
    const { id: _id, ...rest } = dump.career;
    const cols = Object.keys(rest).filter((c) => s.columns("career").has(c));
    s.db.prepare(`UPDATE career SET ${cols.map((c) => c + "=?").join(",")} WHERE id=?`).run(...cols.map((c) => rest[c]), careerId);
    for (const t of s.careerTables) for (const row of dump.tables[t] ?? []) rawInsert(s, t, row);
  });
}

/** Setzt eine Karriere aus gespeicherten Tabellenteilen neu ein, einschließlich Änderungsprotokoll. Unbekannte Spalten älterer oder neuerer Stände werden ignoriert. */
export function loadParts(s: Store, careerId: string, parts: [string, Row[]][], checkpoints: Row[]) {
  const allowed = new Set(["career", ...s.careerTables, "action", "change_log"]);
  s.tx(() => {
    s.db.exec("PRAGMA defer_foreign_keys=ON; UPDATE log_ctx SET action_id=NULL");
    for (const t of ["change_log", "action", "checkpoint"]) s.db.prepare(`DELETE FROM ${t} WHERE career_id=?`).run(careerId);
    s.db.prepare("DELETE FROM career WHERE id=?").run(careerId);
    // Aktionsnummern gelten im ganzen Speicher. Nur wenn eine andere geladene Karriere sie schon nutzt, werden neue vergeben.
    const of = (t: string) => parts.filter((p) => p[0] === t).flatMap((p) => p[1]), clash = (t: string, rows: Row[]) => rows.length > 0 && !!s.one(`SELECT 1 x FROM ${t} WHERE id BETWEEN ? AND ? LIMIT 1`, rows[0]!.id, rows.at(-1)!.id);
    const actions = of("action"), log = of("change_log"), remap = new Map<number, number>();
    let next = clash("action", actions) ? (s.one("SELECT MAX(id) m FROM action")!.m as number) : 0; const freshLog = clash("change_log", log);
    for (const r of actions) { if (next) remap.set(r.id, ++next); rawInsert(s, "action", next ? { ...r, id: next } : r); }
    for (const [t, rows] of parts) if (allowed.has(t) && t !== "action" && t !== "change_log") for (const row of rows) rawInsert(s, t, row);
    for (const r of log) { const row: Row = { ...r, action_id: remap.get(r.action_id) ?? r.action_id }; if (freshLog) delete row.id; rawInsert(s, "change_log", row); }
    for (const c of checkpoints) s.db.prepare("INSERT INTO checkpoint VALUES(?,?,?,?,?,?,?,?)").run(c.id, careerId, c.name, c.kind, c.game_date, c.created_at, c.bytes, new Uint8Array(0));
  });
}

/** Importiert einen Spielstand als neue, unabhängige Karriere (IDs werden auf einen neuen Schlüssel umgeschrieben). */
export function importDump(s: Store, dump: Dump, name?: string): string {
  if (dump?.format !== DUMP_FORMAT || !dump.career || !dump.tables || !/^[0-9a-f]{10}$/.test(dump.key ?? "")) throw new UserError("Die Datei ist kein Career-Universe-Spielstand.");
  if (dump.schema > MIGRATIONS.at(-1)!.version) throw new UserError("Der Spielstand stammt aus einer neueren Programmversion.");
  const key = newKey();
  const d = JSON.parse(JSON.stringify(dump).replaceAll(dump.key, key)) as Dump;
  if (name) d.career.name = name;
  // Nur Datensätze der importierten Karriere selbst zulassen – eine manipulierte Datei darf andere Karrieren nicht berühren.
  if (d.career.key !== key || d.career.id !== `car-${key}` || s.careerTables.some((t) => !Array.isArray(d.tables[t] ?? []) || (d.tables[t] ?? []).some((r) => r?.career_id !== d.career.id))) throw new UserError("Der Spielstand ist beschädigt oder wurde verändert.");
  try {
    s.tx(() => {
      s.db.exec("PRAGMA defer_foreign_keys=ON; UPDATE log_ctx SET action_id=NULL");
      rawInsert(s, "career", d.career);
      for (const t of s.careerTables) for (const row of d.tables[t] ?? []) rawInsert(s, t, row);
    });
  } catch { throw new UserError("Der Spielstand ist unvollständig oder beschädigt und wurde nicht importiert."); }
  return d.career.id;
}

export function createCheckpoint(s: Store, careerId: string, name: string, kind: "manual" | "auto" | "safety"): string {
  const dump = dumpCareer(s, careerId);
  const data = gzipSync(JSON.stringify(dump));
  const id = `cp-${newKey()}`;
  s.db.prepare("INSERT INTO checkpoint VALUES(?,?,?,?,?,?,?,?)").run(id, careerId, name, kind, dump.career.game_date, new Date().toISOString(), data.length, data);
  const keep = kind === "manual" ? 200 : kind === "auto" ? 6 : 4;
  s.db.prepare("DELETE FROM checkpoint WHERE career_id=? AND kind=? AND id NOT IN (SELECT id FROM checkpoint WHERE career_id=? AND kind=? ORDER BY created_at DESC, rowid DESC LIMIT ?)").run(careerId, kind, careerId, kind, keep);
  return id;
}

export function restoreCheckpoint(s: Store, careerId: string, checkpointId: string) {
  const cp = s.db.prepare("SELECT name,data FROM checkpoint WHERE id=? AND career_id=?").get(checkpointId, careerId) as Row | undefined;
  if (!cp) throw new UserError("Checkpoint nicht gefunden");
  s.tx(() => {
    createCheckpoint(s, careerId, `Vor Wiederherstellung von „${cp.name}“`, "safety");
    loadDump(s, careerId, JSON.parse(gunzipSync(cp.data).toString()) as Dump);
    // Das Änderungsprotokoll beschreibt den verworfenen Zeitstrahl und wäre auf den geladenen Stand nicht anwendbar.
    s.db.prepare("DELETE FROM change_log WHERE career_id=?").run(careerId);
    s.db.prepare("DELETE FROM action WHERE career_id=?").run(careerId);
  });
}

/** Spult die Karriere auf den Zustand unmittelbar VOR der angegebenen Aktion zurück. */
export function rewindTo(s: Store, careerId: string, actionId: number, name?: string): number {
  const action = s.one("SELECT * FROM action WHERE id=? AND career_id=?", actionId, careerId);
  if (!action) throw new UserError("Aktion nicht gefunden");
  return s.tx(() => {
    createCheckpoint(s, careerId, name ?? `Vor Zurückspulen: ${action.label}`, "safety");
    s.db.exec("PRAGMA defer_foreign_keys=ON; UPDATE log_ctx SET action_id=NULL");
    const changes = raw(s, "SELECT * FROM change_log WHERE career_id=? AND action_id>=? ORDER BY id DESC", careerId, actionId);
    for (const c of changes) {
      if (c.op === "I") s.db.prepare(`DELETE FROM ${c.tbl} WHERE id=?`).run(c.row_id);
      else {
        const old = JSON.parse(c.old_json) as Row;
        if (c.op === "D") rawInsert(s, c.tbl, old);
        else {
          const k = Object.keys(old).filter((x) => x !== "id");
          s.db.prepare(`UPDATE ${c.tbl} SET ${k.map((x) => x + "=?").join(",")} WHERE id=?`).run(...k.map((x) => old[x]), c.row_id);
        }
      }
    }
    s.db.prepare("DELETE FROM change_log WHERE career_id=? AND action_id>=?").run(careerId, actionId);
    s.db.prepare("DELETE FROM action WHERE career_id=? AND id>=?").run(careerId, actionId);
    return changes.length;
  });
}

/** Hält das Änderungsprotokoll klein: Details älter als zwei Saisons werden verworfen (Checkpoints bleiben). */
export function pruneHistory(s: Store, careerId: string, keepSeasonIds: string[]) {
  const min = s.one(`SELECT MIN(id) m FROM action WHERE career_id=? AND season_id IN (${keepSeasonIds.map(() => "?").join(",")})`, careerId, ...keepSeasonIds)?.m;
  if (!min) return;
  s.run("DELETE FROM change_log WHERE career_id=? AND action_id<?", careerId, min);
  s.run("DELETE FROM action WHERE career_id=? AND id<?", careerId, min);
}
