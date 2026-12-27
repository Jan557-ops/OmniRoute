import type { Row } from "../db/store.ts";
import { addDays, diffDays, fmtDate } from "../../shared/dates.ts";
import { type Out, outOn } from "../../shared/schedule.ts";
import { hasInsurance, income } from "./finance.ts";
import { type Ctx, type Source, UserError } from "./context.ts";

/**
 * Deine eigene Verletzung. Sie steht an genau einer Stelle fest und gilt überall: Terminplan, Spieltag, Nachrichten, Claude.
 * Quellen sind Spiele, in denen du dich verletzt hast, und Einträge von Hand (Merker „injury_log“). Alles andere wird daraus berechnet,
 * deshalb bleibt es richtig, wenn ein Spiel nachträglich geändert oder gelöscht wird.
 */
export interface Hurt extends Out { name: string; /** Tag, an dem es passiert ist. from ist der erste Tag, an dem du fehlst. */ since: string }
interface Entry extends Out { name: string; since: string }
const LOG = "injury_log", BACK = 560, PLAY = 0, HAND = 2;
const log = (ctx: Ctx): Entry[] => { const v = ctx.flag(LOG); return v ? (JSON.parse(v) as Entry[]) : []; };

/** Alle Ausfälle der letzten Zeit, der Reihe nach. Ein neuer Eintrag löst den alten ab, ein Einsatz beendet ihn. */
export function hurtSpans(ctx: Ctx, without?: string): Hurt[] {
  if (!ctx.isPlayer) return [];
  const min = addDays(ctx.date, -BACK), own = log(ctx), where = "FROM match WHERE career_id=? AND status='played' AND date>=? AND id<>?";
  if (!own.length && !ctx.one(`SELECT 1 x ${where} AND injury_days>0 LIMIT 1`, min, without ?? "")) return [];
  const steps: (Entry & { order: number })[] = own.map((e) => ({ ...e, order: HAND }));
  for (const m of ctx.all(`SELECT date, minutes, injury, injury_days ${where} AND (injury_days>0 OR minutes>0)`, min, without ?? "")) {
    const from = m.minutes > 0 ? addDays(m.date, 1) : m.date;
    if (m.minutes > 0) {
      steps.push({ from: m.date, until: m.date, name: "", since: m.date, order: PLAY });
      // Am selben Tag eingetragen und doch gespielt: Dann ist es in dem Spiel passiert.
      for (const s of steps) if (s.order === HAND && s.from === m.date) s.from = from;
    }
    if (m.injury && m.injury_days) steps.push({ from, until: addDays(m.date, m.injury_days), name: m.injury, since: m.date, order: 1 });
  }
  steps.sort((a, b) => a.from.localeCompare(b.from) || a.order - b.order);
  const out: Hurt[] = [];
  for (const { order: _, ...s } of steps) {
    const last = out.at(-1), open = last && last.until >= s.since ? last : undefined;
    if (last && last.until > s.from) last.until = s.from;
    if (s.until <= s.from) continue;
    // Geht es nahtlos weiter, ist es dieselbe Pause. Der Beginn bleibt, nur Art und Ende ändern sich.
    out.push({ ...s, since: open && s.name.toLowerCase() === open.name.toLowerCase() ? open.since : s.since });
  }
  return out.filter((x) => x.until > x.from);
}
/** Fehlst du an diesem Tag? Am Tag, an dem du dich im Spiel verletzt, noch nicht. */
export const hurtOn = (ctx: Ctx, date: string, without?: string): Hurt | undefined => outOn(hurtSpans(ctx, without), date);
/** Bist du gerade verletzt? Zählt ab dem Moment, in dem es passiert. */
export const hurtNow = (ctx: Ctx, without?: string): Hurt | undefined => hurtSpans(ctx, without).findLast((x) => x.since <= ctx.date && x.from <= addDays(ctx.date, 1) && ctx.date < x.until);

const weeks = (days: number) => (days >= 28 ? Math.floor(days / 7) : 0);
/** Überträgt den berechneten Stand in die Karriere. */
export function syncInjury(ctx: Ctx) {
  if (!ctx.isPlayer) return;
  const h = hurtNow(ctx), s = ctx.state();
  if ((s.injury ?? null) !== (h?.name ?? null) || (s.injury_until ?? null) !== (h?.until ?? null)) ctx.save("persona_state", s.id, { injury: h?.name ?? null, injury_until: h?.until ?? null });
}
/** Folgen einer Verletzung. Eine neue Prognose für dieselbe Pause wirkt nur mit dem, was dazukommt. */
export function hurtEffects(ctx: Ctx, before: Hurt | undefined, i: { name: string; date: string; days: number; src: Source; key: string; after?: string }) {
  const until = addDays(i.date, i.days), total = diffDays(before?.since ?? i.date, until), known = before ? diffDays(before.since, before.until) : 0, back = fmtDate(until);
  if (!before) ctx.adjust("morale", -Math.min(8, 2 + i.days / 15), `Verletzung: ${i.name}`, i.src);
  if (until > ctx.date) ctx.note("health", before ? `${i.name}: neue Prognose, zurück am ${back}` : `${i.name}: Du fällst bis zum ${back} aus`, "dashboard", { level: !before && i.days >= 28 ? 3 : 2, detail: before ? undefined : "Alle wissen Bescheid. Bis dahin hast du Reha statt Training, und Spiele laufen ohne dich. Du musst nichts nochmal eintragen.", src: i.src });
  if (weeks(total) <= weeks(known)) return;
  if (!weeks(known)) ctx.chronicle("injury", `Verletzung: ${i.name}`, `Ausfall etwa ${total} Tage${i.after ? ` nach dem ${i.after}` : ""}.`, { importance: 2, date: i.date, src: i.src });
  const c = ctx.contract();
  if (c && hasInsurance(ctx, "disability")) income(ctx, { amount: c.wage * 4.33 * 0.1 * (weeks(total) - weeks(known)), category: "insurance_payout", text: `Versicherungsleistung (${i.name})`, key: `insurance:${i.key}`, src: i.src });
}
const write = (ctx: Ctx, e: Entry) => { ctx.setFlag(LOG, JSON.stringify([...log(ctx).filter((x) => x.until > addDays(ctx.date, -BACK) && x.from < e.from), e].slice(-12))); syncInjury(ctx); };
/** Trägt das Spiel selbst eine Verletzung ein, gilt die und nicht der Handeintrag vom selben Tag. */
export const forgetEntry = (ctx: Ctx, date: string) => { const l = log(ctx), rest = l.filter((x) => x.from !== date && x.from !== addDays(date, 1)); if (rest.length !== l.length) ctx.setFlag(LOG, rest.length ? JSON.stringify(rest) : null); };
/** Heute schon gespielt? Dann fehlst du erst ab morgen. */
const firstDay = (ctx: Ctx) => (ctx.one("SELECT 1 x FROM match WHERE career_id=? AND status='played' AND date=? AND minutes>0", ctx.date) ? addDays(ctx.date, 1) : ctx.date);
/** Von Hand eintragen oder die Prognose ändern. Gibt zurück, ob es eine neue Verletzung ist. */
export function setInjury(ctx: Ctx, name: string, days: number): boolean {
  if (!ctx.isPlayer) throw new UserError("Das gehört zur Spielerkarriere.");
  const before = hurtNow(ctx), from = firstDay(ctx), until = addDays(ctx.date, days); if (until <= from) throw new UserError("Wenn du morgen schon wieder kannst, musst du nichts eintragen.");
  // Dieselbe Pause behält ihren Beginn, auch wenn du die Art genauer angibst.
  write(ctx, { from, until, since: ctx.date, name: before && before.name.toLowerCase() === name.toLowerCase() ? before.name : name });
  hurtEffects(ctx, before, { name, date: ctx.date, days, src: { type: "injury", id: `${ctx.id}:${ctx.date}` }, key: `${ctx.id}:${ctx.date}:${until}` });
  return !before;
}
export function setFit(ctx: Ctx) {
  if (!hurtNow(ctx)) throw new UserError("Du bist gerade nicht verletzt.");
  const from = firstDay(ctx); write(ctx, { from, until: from, since: ctx.date, name: "" });
}
export const daysLeft = (ctx: Ctx, h: Out) => diffDays(ctx.date, h.until);
/** Nur Spiele, bei denen du nicht verletzt fehlst. */
export const fitFor = (ctx: Ctx, l: Row[]): Row[] => { const s = hurtSpans(ctx); return s.length ? l.filter((m) => !outOn(s, m.date)) : l; };
