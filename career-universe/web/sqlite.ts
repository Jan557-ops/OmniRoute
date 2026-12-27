/** node:sqlite-Schnittstelle auf SQLite als WebAssembly. */
import type { Database, SqlJsStatic, Statement } from "sql.js";

let SQL: SqlJsStatic | null = null;
export async function loadSqlite() {
  if (SQL) return;
  try { SQL = await (await import("sql.js/dist/sql-wasm-inline.js")).default(); }
  catch (e) { console.warn("WebAssembly nicht verfügbar, nutze die langsamere Variante.", e); SQL = await (await import("sql.js/dist/sql-asm.js")).default(); }
}
export class StatementSync {
  private db: Database; private s: Statement;
  constructor(db: Database, s: Statement) { this.db = db; this.s = s; }
  all(...p: any[]) { const out: Record<string, unknown>[] = []; try { this.s.bind(p); while (this.s.step()) out.push(this.s.getAsObject()); } finally { this.s.reset(); } return out; }
  get(...p: any[]) { try { this.s.bind(p); return this.s.step() ? this.s.getAsObject() : undefined; } finally { this.s.reset(); } }
  run(...p: any[]) { try { this.s.bind(p); this.s.step(); return { changes: this.db.getRowsModified(), lastInsertRowid: this.db.exec("SELECT last_insert_rowid()")[0]!.values[0]![0] as number }; } finally { this.s.reset(); } }
}
export class DatabaseSync {
  private db: Database;
  constructor(_path: string) { if (!SQL) throw new Error("SQLite ist noch nicht geladen"); this.db = new SQL.Database(); }
  exec(sql: string) { this.db.exec(sql); }
  prepare(sql: string) { return new StatementSync(this.db, this.db.prepare(sql)); }
  close() { this.db.close(); }
}
