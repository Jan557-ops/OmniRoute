import type { Row, Store } from "../db/store.ts";
import { FREQUENCY_FACTOR, REALISM, type RealismConfig } from "../../shared/realism.ts";
import type { InfoClass, RealismLevel } from "../../shared/constants.ts";
import { addDays, ageAt, diffDays } from "../../shared/dates.ts";
import { Rng } from "./rng.ts";

export class UserError extends Error {}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const round = (v: number, step = 1) => Math.round(v / step) * step;
/** Auf zwei bis drei signifikante Stellen – wirkt wie ein echter Marktpreis statt wie eine Rechenausgabe. */
export const nice = (v: number) => {
  if (v < 100) return Math.round(v);
  const mag = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / (mag / 2)) * (mag / 2);
};
export type Source = { type: string; id: string } | undefined;
export const STATE_METRICS = ["reputation", "media", "fans", "morale", "fitness", "board"] as const;
export const REL_METRICS = ["trust", "sympathy", "respect", "loyalty"] as const;
export type RelMetric = (typeof REL_METRICS)[number];

/** 0 nur kurz einblenden, 1 Randnotiz, 2 normal, 3 wichtig. */
export type Level = 0 | 1 | 2 | 3;
const LEVEL: Record<string, Level> = { market: 0, travel: 1, finance: 3, season: 3, birthday: 3, contract: 3, board: 3 };

export class Ctx {
  store: Store;
  career: Row;
  season: Row;
  cfg: RealismConfig;
  /** Kurzmeldungen, die nach einer Aktion als „Das ist passiert“ angezeigt werden. */
  feed: { kind: string; text: string; link?: string; level?: number }[] = [];
  private seq: number;

  constructor(store: Store, careerId: string) {
    this.store = store;
    const c = store.one("SELECT * FROM career WHERE id=?", careerId);
    if (!c) throw new UserError("Karriere nicht gefunden");
    this.career = c;
    this.seq = c.seq;
    this.season = store.one("SELECT * FROM season WHERE id=?", c.season_id) ?? {};
    this.cfg = { ...REALISM[c.realism as RealismLevel], ...(c.settings?.realism ?? {}) };
  }
  get id() { return this.career.id as string; }
  get date() { return this.career.game_date as string; }
  get isPlayer() { return this.career.mode === "player"; }
  get frequency() { return FREQUENCY_FACTOR[this.career.event_frequency] ?? 1; }

  /** IDs enthalten den Karriereschlüssel; er wird entfernt, damit Kopien und Importe denselben Zufallsverlauf haben. */
  rng(...keys: (string | number)[]) { return new Rng([this.career.seed, ...keys].join("|").replaceAll(this.career.key, "")); }
  nid(prefix: string) { return `${prefix}-${this.career.key}-${(++this.seq).toString(36)}`; }
  add(table: string, row: Row): Row {
    const full = { id: this.nid(table.slice(0, 3)), career_id: this.id, ...row };
    this.store.insert(table, full);
    return full;
  }
  save(table: string, id: string, patch: Row) { this.store.update(table, id, patch); }
  get(table: string, id: string, label = "Datensatz"): Row {
    const r = this.store.one(`SELECT * FROM ${table} WHERE id=? AND career_id=?`, id, this.id);
    if (!r) throw new UserError(`${label} nicht gefunden`);
    return r;
  }
  /** SQL-Kurzform: :c steht für die Karriere-ID und muss der erste Parameter sein. */
  all(sql: string, ...p: any[]) { return this.store.all(sql, this.id, ...p); }
  one(sql: string, ...p: any[]) { return this.store.one(sql, this.id, ...p); }
  setCareer(patch: Row) {
    Object.assign(this.career, patch);
    this.store.update("career", this.id, patch);
  }
  commit() { this.store.update("career", this.id, { seq: this.seq, updated_at: new Date().toISOString() }); this.career.seq = this.seq; }

  state(): Row { return this.one("SELECT * FROM persona_state WHERE career_id=?")!; }
  self(): Row { return this.one("SELECT * FROM person WHERE career_id=? AND id=?", this.career.person_id)!; }
  profile(): Row | undefined { return this.one("SELECT * FROM player_profile WHERE career_id=? AND person_id=?", this.career.person_id); }
  club(): Row | undefined { return this.career.club_id ? this.one("SELECT * FROM club WHERE career_id=? AND id=?", this.career.club_id) : undefined; }
  age(date = this.date): number { const b = this.self().birth_date; return b ? ageAt(b, date) : 24; }
  contract(): Row | undefined { return this.one("SELECT * FROM contract WHERE career_id=? AND status='active' AND kind IN ('player','coach','loan') ORDER BY kind='loan' DESC, start_date DESC LIMIT 1"); }
  person(role: string): Row | undefined { return this.one("SELECT * FROM person WHERE career_id=? AND role=? AND active=1 ORDER BY met_date DESC, rowid DESC LIMIT 1", role); }
  people(...roles: string[]): Row[] { return this.all(`SELECT p.*, r.trust, r.sympathy, r.respect, r.loyalty FROM person p LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.active=1 AND p.role IN (${roles.map(() => "?").join(",")}) ORDER BY p.rowid`, ...roles); }
  relation(personId: string): Row | undefined { return this.one("SELECT * FROM relationship WHERE career_id=? AND person_id=?", personId); }
  flag(name: string): string | undefined { return this.one("SELECT value FROM story_flag WHERE career_id=? AND name=?", name)?.value; }
  setFlag(name: string, value: string | null) {
    const f = this.one("SELECT id FROM story_flag WHERE career_id=? AND name=?", name);
    if (value === null) { if (f) this.store.run("DELETE FROM story_flag WHERE id=?", f.id); }
    else if (f) this.save("story_flag", f.id, { value, date: this.date });
    else this.add("story_flag", { name, value, date: this.date });
  }
  balance(account = "personal"): number { return this.one("SELECT COALESCE(SUM(amount),0) s FROM txn WHERE career_id=? AND account=?", account)!.s; }

  /** Ändert eine Karrieregröße und protokolliert die tatsächlich wirksame Änderung samt Grund. */
  adjust(target: string, delta: number, reason: string, src?: Source): number {
    if (!delta) return 0;
    let applied = delta;
    if (target === "marketValue") {
      const p = this.profile();
      if (!p?.market_value) return 0;
      const next = Math.max(10_000, Math.round(p.market_value + delta));
      applied = next - p.market_value;
      this.save("player_profile", p.id, { market_value: next });
    } else if (target === "followers") {
      const s = this.state();
      const next = Math.max(0, Math.round(s.followers + delta));
      applied = next - s.followers;
      this.save("persona_state", s.id, { followers: next });
    } else {
      const s = this.state();
      if (!(STATE_METRICS as readonly string[]).includes(target)) throw new Error(`Unbekannte Größe ${target}`);
      const next = clamp(s[target] + delta, 0, 100);
      applied = next - s[target];
      this.save("persona_state", s.id, { [target]: next });
    }
    if (applied) this.add("effect_log", { date: this.date, target, delta: applied, reason, source_type: src?.type, source_id: src?.id });
    return applied;
  }

  /**
   * Beziehungsänderung. Gewachsene Beziehungen verzeihen mehr: Je länger man sich kennt und je loyaler die Person,
   * desto schwächer wirken negative Ereignisse. Neue Bekanntschaften reagieren unmittelbarer.
   */
  relate(personId: string, metric: RelMetric, delta: number, reason: string, src?: Source): number {
    const r = this.relation(personId);
    const p = this.one("SELECT met_date, loyalty_trait, temperament, active FROM person WHERE career_id=? AND id=?", personId);
    if (!r || !p || !delta) return 0;
    const years = Math.max(0, diffDays(p.met_date, this.date) / 365);
    let d = delta * this.cfg.relationVolatility;
    if (d < 0) d *= (1 / (1 + years * 0.3)) * (1.25 - p.loyalty_trait / 200) * (0.8 + p.temperament / 250);
    else d *= r[metric] > 80 ? 0.5 : 1;
    const next = clamp(r[metric] + d, 0, 100);
    const applied = Math.round((next - r[metric]) * 100) / 100;
    if (!applied) return 0;
    this.save("relationship", r.id, { [metric]: r[metric] + applied, last_contact: this.date });
    this.add("effect_log", { date: this.date, target: metric, person_id: personId, delta: applied, reason, source_type: src?.type, source_id: src?.id });
    return applied;
  }
  playerMorale(personId: string, delta: number, reason: string, src?: Source) {
    const p = this.one("SELECT id, morale FROM player_profile WHERE career_id=? AND person_id=?", personId);
    if (!p) return;
    const applied = Math.round(clamp(p.morale + delta, 0, 100)) - p.morale;
    if (!applied) return;
    this.save("player_profile", p.id, { morale: p.morale + applied });
    this.add("effect_log", { date: this.date, target: "playerMorale", person_id: personId, delta: applied, reason, source_type: src?.type, source_id: src?.id });
  }
  remember(personId: string, text: string, sentiment: number, src?: Source) {
    this.add("memory", { person_id: personId, date: this.date, text, sentiment, source_type: src?.type, source_id: src?.id });
  }
  metric(name: string, value: number, date = this.date) {
    const m = this.one("SELECT id FROM metric WHERE career_id=? AND name=? AND date=?", name, date);
    if (m) this.save("metric", m.id, { value });
    else this.add("metric", { name, value, date });
  }
  /** Meldet etwas: als kurze Einblendung und in der Hinweisliste. Stufe 3 springt als Fenster auf, 0 wird nicht aufgehoben. */
  note(kind: string, text: string, link?: string, o: { level?: Level; detail?: string; src?: Source } = {}) {
    const level = o.level ?? LEVEL[kind] ?? 2;
    this.feed.push({ kind, text, link, level });
    if (level) this.add("alert", { date: this.date, level, kind, title: text, text: o.detail, link, source_type: o.src?.type, source_id: o.src?.id });
  }
  task(title: string, o: { detail?: string; due?: string; link?: string; dedupe?: string; src?: Source } = {}) {
    if (o.dedupe && this.one("SELECT id FROM task WHERE career_id=? AND dedupe=? AND status='open'", o.dedupe)) return;
    this.add("task", { title, detail: o.detail, due: o.due, link: o.link, dedupe: o.dedupe, created: this.date, source_type: o.src?.type, source_id: o.src?.id });
  }
  closeTasks(dedupe: string) { this.store.run("UPDATE task SET status='done' WHERE career_id=? AND dedupe=? AND status='open'", this.id, dedupe); }
  appointment(date: string, title: string, kind: string, o: { detail?: string; ref_type?: string; ref_id?: string; dedupe?: string } = {}) {
    if (o.dedupe && this.one("SELECT id FROM appointment WHERE career_id=? AND dedupe=?", o.dedupe)) return;
    this.add("appointment", { date, title, kind, ...o });
  }
  schedule(days: number, kind: string, payload: unknown, src?: Source) {
    this.add("scheduled", { due: addDays(this.date, Math.max(1, days)), kind, payload, source_type: src?.type, source_id: src?.id });
  }
  chronicle(kind: string, title: string, body: string, o: { importance?: number; info?: InfoClass; date?: string; src?: Source; season_id?: string } = {}) {
    this.add("chronicle", { date: o.date ?? this.date, season_id: o.season_id ?? this.career.season_id, kind, title, body, importance: o.importance ?? 1, info_class: o.info ?? "confirmed", source_type: o.src?.type, source_id: o.src?.id });
  }
  decide(area: string, title: string, choice: string, consequence?: string, ref?: Source) {
    this.add("decision", { date: this.date, area, title, choice, consequence, ref_type: ref?.type, ref_id: ref?.id });
  }
}

/** Entfernt alles, was aus einer Quelle abgeleitet wurde, und macht deren Wirkungen rückgängig. */
export function revertSource(ctx: Ctx, type: string, id: string) {
  for (const e of ctx.all("SELECT * FROM effect_log WHERE career_id=? AND source_type=? AND source_id=? ORDER BY rowid DESC", type, id)) {
    if (e.target === "playerMorale") {
      const p = ctx.one("SELECT id, morale FROM player_profile WHERE career_id=? AND person_id=?", e.person_id);
      if (p) ctx.save("player_profile", p.id, { morale: clamp(p.morale - e.delta, 0, 100) });
    } else if (e.person_id) {
      const r = ctx.relation(e.person_id);
      if (r) ctx.save("relationship", r.id, { [e.target]: clamp(r[e.target] - e.delta, 0, 100) });
    } else if (e.target === "marketValue") {
      const p = ctx.profile();
      if (p?.market_value) ctx.save("player_profile", p.id, { market_value: Math.max(10_000, Math.round(p.market_value - e.delta)) });
    } else {
      const s = ctx.state();
      ctx.save("persona_state", s.id, { [e.target]: e.target === "followers" ? Math.max(0, Math.round(s.followers - e.delta)) : clamp(s[e.target] - e.delta, 0, 100) });
    }
  }
  for (const a of ctx.all("SELECT id FROM award WHERE career_id=? AND source_type=? AND source_id=?", type, id)) revertSource(ctx, "award", a.id);
  for (const t of ["alert", "effect_log", "news", "social_post", "message", "chronicle", "memory", "task", "scheduled", "award"]) ctx.store.run(`DELETE FROM ${t} WHERE career_id=? AND source_type=? AND source_id=?`, ctx.id, type, id);
  // Ausgelöste Ereignisse samt ihrer eigenen Folgen zurücknehmen – aufgehobene Ursachen dürfen nicht weiterwirken.
  for (const e of ctx.all("SELECT id FROM event_instance WHERE career_id=? AND source_type=? AND source_id=?", type, id)) {
    revertSource(ctx, "event", e.id);
    ctx.store.run("DELETE FROM decision WHERE career_id=? AND ref_type='event' AND ref_id=?", ctx.id, e.id);
    ctx.store.run("DELETE FROM event_instance WHERE id=?", e.id);
  }
  for (const i of ctx.all("SELECT id FROM interview WHERE career_id=? AND source_type=? AND source_id=?", type, id)) {
    revertSource(ctx, "interview", i.id);
    ctx.store.run("DELETE FROM interview WHERE id=?", i.id);
  }
  for (const t of ctx.all("SELECT * FROM txn WHERE career_id=? AND source_type=? AND source_id=? AND reversed=0", type, id)) {
    ctx.save("txn", t.id, { reversed: 1, period_key: t.period_key ? `${t.period_key}#storno-${t.id}` : null });
    ctx.add("txn", { account: t.account, date: ctx.date, amount: -t.amount, category: "storno", description: `Storno: ${t.description}`, ref_type: "txn", ref_id: t.id, reversed: 1, info_class: t.info_class });
  }
}
