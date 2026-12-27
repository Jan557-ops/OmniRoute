import type { Row } from "../db/store.ts";
import { addDays, monthsBetween } from "../../shared/dates.ts";
import { POSITION_GROUP } from "../../shared/constants.ts";
import { clamp, Ctx, nice, type Source } from "./context.ts";

/** Schätzmodell: Marktwert aus Gesamtbewertung, Alter, Position und Restvertrag. Alle Faktoren sind bewusst einfach und erklärbar. */
export function fairValue(o: { overall: number; age: number; position?: string | null; months?: number | null }): number {
  const base = 42_000_000 * Math.exp((o.overall - 82) * 0.19);
  const age = o.age <= 23 ? 1.35 - (23 - Math.max(o.age, 16)) * 0.03 : o.age <= 27 ? 1.2 : o.age <= 29 ? 1 : clamp(1 - (o.age - 29) * 0.14, 0.08, 1);
  const g = POSITION_GROUP[o.position ?? "ZM"];
  const pos = g === "ATT" ? 1.12 : g === "GK" ? 0.68 : g === "DEF" ? 0.88 : 1;
  const con = o.months == null ? 1 : o.months < 6 ? 0.6 : o.months < 12 ? 0.75 : o.months < 24 ? 0.92 : 1.05;
  return nice(Math.max(25_000, base * age * pos * con));
}
/** Plausibles Wochengehalt für ein Leistungsniveau bei einem Verein mit gegebener Finanzkraft. */
export function fairWage(overall: number, finance: number, wageLevel = finance): number {
  const base = 52_000 * Math.exp((overall - 80) * 0.165);
  return nice(Math.max(250, base * (0.35 + ((finance + wageLevel) / 2 / 100) * 1.15)));
}
export const coachWage = (finance: number, reputation: number) => nice(1_800 * Math.exp(finance * 0.036) * (0.6 + reputation / 125));

export function formOf(ctx: Ctx, n = 5): number | null {
  const col = ctx.isPlayer ? "rating" : "CASE WHEN gf>ga THEN 8.2 WHEN gf=ga THEN 6.6 ELSE 5.2 END";
  const r = ctx.all(`SELECT ${col} v FROM match WHERE career_id=? AND status='played' AND team='club' AND ${ctx.isPlayer ? "rating IS NOT NULL AND minutes>0" : "1=1"} ORDER BY date DESC, rowid DESC LIMIT ?`, n);
  if (r.length) return r.reduce((a, x) => a + x.v, 0) / r.length;
  // Ohne bewertete Einzelspiele hilft der übernommene Notenschnitt der laufenden Saison.
  return ctx.isPlayer ? (ctx.one("SELECT rating FROM baseline_stat WHERE career_id=? AND season_label=? AND rating IS NOT NULL ORDER BY apps DESC LIMIT 1", ctx.season.label)?.rating ?? null) : null;
}
/** Marktwertänderung nach einem Spiel, gedeckelt pro Spiel und relativ zum Wert vor zwölf Monaten. */
export function marketValueDelta(ctx: Ctx, m: Row): number {
  const p = ctx.profile();
  if (!p?.market_value || !m.minutes) return 0;
  const g = POSITION_GROUP[p.position ?? "ZM"];
  const goalW = g === "ATT" ? 0.55 : g === "MID" ? 0.75 : 1;
  const weight = m.team === "national" ? 1.2 : 0.6 + (compLevel(ctx, m) / 100) * 0.7;
  let pct = ((m.rating ?? 6.7) - 6.8) * 0.95 + (m.goals ?? 0) * goalW + (m.assists ?? 0) * 0.35 - (m.red ? 0.6 : 0);
  pct *= weight * clamp(m.minutes / 75, 0.25, 1);
  const age = ctx.age();
  if (pct > 0) pct *= age <= 21 ? 1.35 : age <= 25 ? 1.1 : age <= 29 ? 0.9 : 0.45;
  else pct *= age >= 30 ? 1.3 : 0.9;
  pct = clamp(pct, -ctx.cfg.mvMatchCapPct, ctx.cfg.mvMatchCapPct);
  return capByYear(ctx, p.market_value, p.market_value * (1 + pct / 100)) - p.market_value;
}
export function capByYear(ctx: Ctx, current: number, next: number): number {
  const ref = ctx.one("SELECT value FROM metric WHERE career_id=? AND name='market_value' AND date>=? ORDER BY date LIMIT 1", ((d) => (d > ctx.career.start_date ? d : ctx.career.start_date))(addDays(ctx.date, -365)))?.value ?? current;
  // Der Deckel bremst nur die Engine; ein vom Nutzer gesetzter höherer/niedrigerer Wert bleibt unangetastet.
  const hi = Math.max(current, ref * (1 + ctx.cfg.mvYearUpPct / 100)), lo = Math.min(current, ref * (1 - ctx.cfg.mvYearDownPct / 100));
  return Math.round(clamp(next, lo, hi));
}
export const compLevel = (ctx: Ctx, m: Row): number => {
  const c = ctx.one("SELECT type, tier FROM competition WHERE career_id=? AND id=?", m.competition_id);
  if (!c) return 60;
  return c.type === "continental" ? 100 : c.type === "international" ? 90 : c.type === "friendly" ? 0 : c.type === "cup" ? 65 : 90 - (c.tier - 1) * 25;
};
/** Monatliche Annäherung an den Modellwert (Alter, Vertrag, neue Gesamtbewertung). */
export function monthlyMarketDrift(ctx: Ctx, src?: Source) {
  const p = ctx.profile();
  if (!p?.market_value || !p.overall) return;
  const c = ctx.contract();
  const fair = fairValue({ overall: p.overall, age: ctx.age(), position: p.position, months: c ? monthsBetween(ctx.date, c.end_date) : null }) * (p.mv_anchor ?? 1);
  const next = capByYear(ctx, p.market_value, p.market_value + clamp((fair - p.market_value) * 0.06, -p.market_value * 0.04, p.market_value * 0.03));
  ctx.adjust("marketValue", Math.round(next / 1000) * 1000 - p.market_value, "Monatliche Anpassung an Alter, Vertrag und Gesamtbewertung", src);
}
export function anchorFor(ctx: Ctx, p: Row, mv: number): number {
  if (!p.overall) return 1;
  const c = ctx.contract();
  return clamp(mv / fairValue({ overall: p.overall, age: ctx.age(), position: p.position, months: c ? monthsBetween(ctx.date, c.end_date) : null }), 0.25, 4);
}
