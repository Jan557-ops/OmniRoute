import { DatabaseSync, type StatementSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { MIGRATIONS } from "./migrations.ts";

export type Row = Record<string, any>;
const GLOBAL_TABLES = new Set(["career", "action", "change_log", "log_ctx", "checkpoint", "app_setting", "schema_migration"]);

export class Store {
  db: DatabaseSync;
  /** Alle Tabellen mit career_id, die Teil eines Spielstands sind (in Migrationsreihenfolge). */
  careerTables: string[] = [];
  private cols = new Map<string, Set<string>>();
  private stmts = new Map<string, StatementSync>();
  private depth = 0;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    const existed = path !== ":memory:" && existsSync(path);
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA cache_size=-16000; PRAGMA busy_timeout=4000;");
    this.migrate(existed ? path : null);
    this.installTriggers();
  }

  private migrate(path: string | null) {
    this.db.exec("CREATE TABLE IF NOT EXISTS schema_migration(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)");
    const have = new Set(this.all("SELECT version FROM schema_migration").map((r) => r.version));
    const open = MIGRATIONS.filter((m) => !have.has(m.version));
    if (open.length && path && have.size) this.backupFile(path, "vor-migration");
    for (const m of open)
      this.tx(() => {
        this.db.exec(m.sql);
        this.db.prepare("INSERT INTO schema_migration VALUES(?,?,?)").run(m.version, m.name, new Date().toISOString());
      });
  }

  /** Dateikopie des gesamten Datenbestands; behält die letzten zehn je Anlass. */
  backupFile(path: string, tag: string): string {
    const dir = join(dirname(path), "backups");
    mkdirSync(dir, { recursive: true });
    const target = join(dir, `${tag}-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    this.db.prepare("VACUUM INTO ?").run(target);
    const old = readdirSync(dir).filter((f) => f.startsWith(tag)).sort().slice(0, -10);
    for (const f of old) rmSync(join(dir, f));
    return target;
  }

  /** Protokolliert jede Zeilenänderung innerhalb einer Aktion, damit sie exakt rückgängig gemacht werden kann. */
  private installTriggers() {
    const tables = this.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map((r) => r.name as string);
    for (const t of tables) this.cols.set(t, new Set(this.all(`PRAGMA table_info(${t})`).map((r) => r.name)));
    this.careerTables = tables.filter((t) => !GLOBAL_TABLES.has(t));
    this.tx(() => {
      for (const t of ["career", ...this.careerTables]) {
        const cid = t === "career" ? "id" : "career_id";
        const old = `json_object(${[...this.cols.get(t)!].map((c) => `'${c}',OLD.${c}`).join(",")})`;
        const on = "WHEN (SELECT action_id FROM log_ctx WHERE id=1) IS NOT NULL";
        const log = (row: "NEW" | "OLD", op: string, body: string) =>
          `BEGIN INSERT INTO change_log(career_id,action_id,tbl,row_id,op,old_json) SELECT ${row}.${cid},action_id,'${t}',${row}.id,'${op}',${body} FROM log_ctx WHERE id=1; END`;
        this.db.exec(`DROP TRIGGER IF EXISTS log_${t}_i; DROP TRIGGER IF EXISTS log_${t}_u; DROP TRIGGER IF EXISTS log_${t}_d;
          CREATE TRIGGER log_${t}_i AFTER INSERT ON ${t} ${on} ${log("NEW", "I", "NULL")};
          CREATE TRIGGER log_${t}_u AFTER UPDATE ON ${t} ${on} ${log("OLD", "U", old)};
          CREATE TRIGGER log_${t}_d AFTER DELETE ON ${t} ${on} ${log("OLD", "D", old)};`);
      }
    });
  }

  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    this.depth++;
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    } finally {
      this.depth--;
    }
  }

  private stmt(sql: string): StatementSync {
    let s = this.stmts.get(sql);
    if (!s) this.stmts.set(sql, (s = this.db.prepare(sql)));
    return s;
  }
  columns(t: string): Set<string> {
    const c = this.cols.get(t);
    if (!c) throw new Error(`Unbekannte Tabelle ${t}`);
    return c;
  }
  private encode(t: string, row: Row): [string[], any[]] {
    const cols = this.columns(t);
    const names: string[] = [];
    const vals: any[] = [];
    for (const [k, v] of Object.entries(row)) {
      if (v === undefined) continue;
      if (cols.has(k)) {
        names.push(k);
        vals.push(typeof v === "boolean" ? +v : v);
      } else if (cols.has(k + "_json")) {
        names.push(k + "_json");
        vals.push(v === null ? null : JSON.stringify(v));
      } else throw new Error(`Unbekannte Spalte ${t}.${k}`);
    }
    return [names, vals];
  }
  private decode(r: any): Row {
    const o: Row = {};
    for (const k in r) {
      if (k.endsWith("_json")) o[k.slice(0, -5)] = r[k] === null ? null : JSON.parse(r[k]);
      else o[k] = r[k];
    }
    return o;
  }
  insert(t: string, row: Row): Row {
    const [n, v] = this.encode(t, row);
    this.stmt(`INSERT INTO ${t}(${n.join(",")}) VALUES(${n.map(() => "?").join(",")})`).run(...v);
    return row;
  }
  update(t: string, id: string, patch: Row) {
    const [n, v] = this.encode(t, patch);
    if (n.length) this.stmt(`UPDATE ${t} SET ${n.map((c) => c + "=?").join(",")} WHERE id=?`).run(...v, id);
  }
  all(sql: string, ...p: any[]): Row[] {
    return this.stmt(sql).all(...p).map((r) => this.decode(r));
  }
  one(sql: string, ...p: any[]): Row | undefined {
    const r = this.stmt(sql).get(...p);
    return r ? this.decode(r) : undefined;
  }
  run(sql: string, ...p: any[]) {
    return this.stmt(sql).run(...p);
  }
  setting<T>(name: string, fallback: T): T {
    const r = this.one("SELECT value_json FROM app_setting WHERE name=?", name);
    return r ? (r.value as T) : fallback;
  }
  setSetting(name: string, value: unknown) {
    this.run("INSERT INTO app_setting VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value_json=excluded.value_json", name, JSON.stringify(value));
  }
  close() {
    this.db.close();
  }
}
