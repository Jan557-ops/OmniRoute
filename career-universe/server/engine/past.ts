import { z } from "zod";
import { isIsoDate } from "../../shared/dates.ts";
import { COMPETITION_TYPES } from "../../shared/constants.ts";
import { Ctx, UserError } from "./context.ts";
import { competitionId, planMatch } from "./matches.ts";
import { national } from "./national.ts";
import { addPerson } from "./people.ts";
import { seasonReview } from "./season.ts";
import type { Row } from "../db/store.ts";

const date = z.string().refine(isIsoDate, "Ungültiges Datum"), text = (n: number) => z.string().trim().min(2).max(n), score = z.number().int().min(0).max(40);
const club = z.object({ name: text(80), league: text(80), country: z.string().max(60).optional(), color1: z.string().optional(), color2: z.string().optional(), level: z.number().int().min(40).max(95).optional() });
const fixture = z.object({ date, competition: text(80), competition_type: z.enum(COMPETITION_TYPES).optional(), opponent: text(80), venue: z.enum(["H", "A", "N"]).nullish(), round: z.string().max(60).nullish(), derby: z.boolean().default(false) });
/** Vorgeschichte einer laufenden Karriere. Alles hier ist vom Nutzer bestätigt; Unbekanntes bleibt leer. */
export const pastSchema = z.object({
  clubs: z.array(club).max(40).default([]),
  seasons: z.array(z.object({ start: date, end: date, club: text(80), league: text(80), final_rank: z.number().int().min(1).max(40).nullish(), notes: z.array(z.string().max(900)).max(10).default([]) })).max(30).default([]),
  contracts: z.array(z.object({ club: text(80), start: date, end: date, wage: z.number().int().min(0).max(2e9), ended: date.nullish() })).max(30).default([]),
  current_contract_start: date.nullish(),
  values: z.array(z.object({ date, market_value: z.number().int().min(0).nullish(), overall: z.number().int().min(30).max(99).nullish(), wage: z.number().int().min(0).nullish() })).max(200).default([]),
  awards: z.array(z.object({ kind: z.enum(["title", "personal"]), name: text(80), season: z.string().regex(/^\d{4}\/\d{2}$/), date: date.nullish(), note: z.string().max(300).nullish() })).max(200).default([]),
  results: z.array(fixture.extend({ gf: score, ga: score, pens: z.string().max(10).nullish() })).max(200).default([]),
  fixtures: z.array(fixture).max(120).default([]),
  chronicle: z.array(z.object({ date, kind: z.string().max(20).default("note"), title: text(120), body: z.string().max(2000).default(""), importance: z.number().int().min(1).max(4).default(2) })).max(100).default([]),
  decisions: z.array(z.object({ date, area: text(40), title: text(160), choice: text(200), consequence: z.string().max(400).nullish() })).max(60).default([]),
  people: z.array(z.object({ role: z.enum(["teammate", "friend", "family"]), name: text(80), bio: z.string().max(400).nullish() })).max(20).default([]),
  tasks: z.array(z.object({ title: text(120), detail: z.string().max(400).nullish(), link: z.string().max(60).nullish() })).max(20).default([]),
  national: z.object({ coach: z.string().max(80).nullish(), callups: z.array(z.object({ window: z.string().regex(/^\d{4}-\d{2}$/), date, result: z.enum(["nominated", "omitted"]), tournament: z.string().max(80).nullish(), note: z.string().max(200).nullish() })).max(20).default([]) }).nullish(),
});
export type Past = z.output<typeof pastSchema>;

export function importPast(ctx: Ctx, h: Past, makeClub: (c: Past["clubs"][number]) => Row) {
  for (const c of h.clubs) if (!ctx.one("SELECT id FROM club WHERE career_id=? AND name=? COLLATE NOCASE", c.name)) makeClub(c);
  const clubOf = (n: string) => { const c = ctx.one("SELECT * FROM club WHERE career_id=? AND name=? COLLATE NOCASE", n); if (!c) throw new UserError(`Der Verein ${n} ist nicht angelegt.`); return c; };
  const seasonAt = (d: string) => ctx.one("SELECT * FROM season WHERE career_id=? AND start_date<=? AND end_date>=?", d, d);
  const note = (e: { date: string; kind: string; title: string; body: string; importance: number }) => ctx.add("chronicle", { ...e, season_id: seasonAt(e.date)?.id, info_class: "confirmed" });
  for (const v of h.values) for (const k of ["market_value", "overall", "wage"] as const) if (v[k] != null) ctx.add("metric", { date: v.date, name: k, value: v[k] });
  for (const s of h.seasons) {
    if (s.end >= ctx.season.start_date || s.start >= s.end) throw new UserError("Frühere Saisons müssen vor der laufenden Saison enden.");
    ctx.add("season", { label: `${s.start.slice(0, 4)}/${s.end.slice(2, 4)}`, start_date: s.start, end_date: s.end, status: "closed", club_id: clubOf(s.club).id, league_id: competitionId(ctx, s.league, "league"), final_rank: s.final_rank });
  }
  // Vertragstage sind bei Übernahmen selten genau bekannt: als ungefähr gekennzeichnet.
  for (const c of h.contracts) ctx.add("contract", { kind: ctx.career.mode, club_id: clubOf(c.club).id, status: "ended", start_date: c.start, end_date: c.end, ended_date: c.ended ?? c.end, wage: c.wage, signed_date: c.start, paid_until: c.ended ?? c.end, approx: 1 });
  const now = ctx.contract();
  if (now && h.current_contract_start) ctx.save("contract", now.id, { start_date: h.current_contract_start, signed_date: h.current_contract_start, approx: 1 });
  for (const a of h.awards) {
    const s = ctx.one("SELECT * FROM season WHERE career_id=? AND label=?", a.season);
    if (!s) throw new UserError(`Die Saison ${a.season} fehlt.`);
    ctx.add("award", { season_id: s.id, kind: a.kind, name: a.name, date: a.date ?? (s.end_date < ctx.date ? s.end_date : ctx.date), note: a.note });
  }
  const venue = (v?: string | null) => (v ? { venue: v } : { venue: "N", venue_open: 1 });
  for (const m of h.results) {
    if (m.date < ctx.season.start_date || m.date > ctx.date) throw new UserError(`Das Ergebnis gegen ${m.opponent} liegt nicht im gespielten Teil der laufenden Saison.`);
    // Eigene Werte je Spiel sind unbekannt und bleiben leer. Ergebnisse von früher lösen keine Folgen mehr aus.
    ctx.add("match", { season_id: ctx.season.id, club_id: ctx.career.club_id, competition_id: competitionId(ctx, m.competition, m.competition_type), date: m.date, status: "played", opponent: m.opponent, ...venue(m.venue), round: m.round, derby: m.derby ? 1 : 0, gf: m.gf, ga: m.ga, pens: m.pens });
  }
  for (const m of h.fixtures) { const x = planMatch(ctx, { ...m, venue: m.venue ?? "N" }); if (!m.venue) ctx.save("match", x.id, { venue_open: 1 }); }
  if (h.fixtures.length) ctx.closeTasks("first-fixture");
  for (const e of h.chronicle) note(e);
  for (const d of h.decisions) ctx.add("decision", d);
  for (const p of h.people) addPerson(ctx, p.role, { name: p.name, bio: p.bio ?? undefined, club_id: p.role === "teammate" ? ctx.career.club_id : null });
  h.tasks.forEach((t, n) => ctx.task(t.title, { detail: t.detail ?? undefined, link: t.link ?? undefined, dedupe: `past:${n}` }));
  const n = national(ctx);
  if (n && h.national) {
    if (h.national.coach) ctx.save("person", n.coach_person_id, { name: h.national.coach, fictional: 0, bio: `Nationaltrainer ${n.country}` });
    for (const c of h.national.callups) ctx.add("callup", { ...c, origin: "ingame" });
  }
  for (const s of h.seasons) {
    const row = ctx.one("SELECT * FROM season WHERE career_id=? AND start_date=?", s.start)!, r = seasonReview(ctx, row), pay = h.contracts.find((c) => c.start <= s.end && (c.ended ?? c.end) >= s.start);
    if (pay) r.text.push(`Der Vertrag brachte ${pay.wage.toLocaleString("de-DE")} € pro Woche.`);
    ctx.save("season", row.id, { review: { ...r, earned: null, text: [...r.text, ...s.notes] } });
  }
}
