import type { Row } from "../db/store.ts";
import { addDays, addYears, ageAt, fmtDate, seasonLabelFor } from "../../shared/dates.ts";
import { aggregate, groupBy, records } from "../../shared/stats.ts";
import { clamp, Ctx, type Source, UserError } from "./context.ts";
import { clubState, currentRank, objectiveProgress, seasonObjectives } from "./coach.ts";
import { income } from "./finance.ts";
import { list, money, plural } from "./fmt.ts";
import { honour } from "./honours.ts";
import { publish } from "./media.ts";
import { clubPeople } from "./people.ts";
import { processDay } from "./time.ts";

export function seasonReview(ctx: Ctx, s: Row): Row {
  const ms = ctx.all("SELECT m.*, c.name comp FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.season_id=? AND m.status='played' AND m.info_class<>'simulated' AND m.team='club' AND c.type<>'friendly' ORDER BY m.date", s.id);
  const base = ctx.all("SELECT * FROM baseline_stat WHERE career_id=? AND season_label=?", s.label), mode = ctx.career.mode, t = aggregate(ms as any, mode, base as any);
  const natl = aggregate(ctx.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='national'", s.id) as any, "player");
  const comps = [...groupBy(ms as any[], (m) => m.comp)].map(([name, l]) => ({ name, ...aggregate(l, mode) }));
  const aw = ctx.all("SELECT * FROM award WHERE career_id=? AND season_id=? ORDER BY date", s.id);
  const metric = (n: string) => { const r = ctx.all("SELECT value FROM metric WHERE career_id=? AND name=? AND date>=? AND date<=? ORDER BY date", n, s.start_date, s.end_date); return r.length ? { from: r[0]!.value, to: r.at(-1)!.value } : null; };
  const earned = ctx.one("SELECT COALESCE(SUM(amount),0) s FROM txn WHERE career_id=? AND account='personal' AND amount>0 AND category NOT IN ('start','property','vehicle','business_buy','storno','travel') AND reversed=0 AND date BETWEEN ? AND ?", s.start_date, s.end_date)!.s;
  const best = ms.length && !(ctx.isPlayer && ms.every((m) => m.minutes == null)) ? (ctx.isPlayer ? [...ms].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0] : [...ms].sort((a, b) => b.gf - b.ga - (a.gf - a.ga))[0]) : null;
  const events = ctx.all("SELECT title, choice, outcome FROM event_instance WHERE career_id=? AND status='done' AND date BETWEEN ? AND ? ORDER BY date", s.start_date, s.end_date);
  const club = s.club_id ? ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", s.club_id)?.name : null, me = ctx.self().name;
  const paras: string[] = [];
  paras.push(`Die Saison ${s.label} ${club ? `bei ${club} ` : ""}${s.status === "closed" || s.end_date <= ctx.date ? "ist Geschichte" : "läuft noch"}. ${s.final_rank ? s.status === "closed" || s.end_date <= ctx.date ? `In der Liga stand am Ende Platz ${s.final_rank}. ` : `In der Liga steht aktuell Platz ${s.final_rank}. ` : ""}${t.apps ? `${ctx.isPlayer ? `${me} kam auf ${plural(t.apps, "Einsatz", "Einsätze")} mit ${plural(t.goals, "Tor", "Toren")} und ${plural(t.assists, "Vorlage", "Vorlagen")}${t.rating ? ` bei einer Durchschnittsnote von ${t.rating.toLocaleString("de-DE")}` : ""}` : `${me} stand in ${plural(t.apps, "Spiel", "Spielen")} an der Seitenlinie`}. Bilanz: ${plural(t.wins, "Sieg", "Siege")}, ${t.draws} Unentschieden, ${plural(t.losses, "Niederlage", "Niederlagen")}.` : "Es wurden keine Spiele dokumentiert."}`);
  const titles = aw.filter((a) => a.kind === "title").map((a) => a.name), pers = aw.filter((a) => a.kind === "personal").map((a) => a.name);
  if (titles.length || pers.length) paras.push(`${titles.length ? `Gewonnene Titel: ${list(titles)}. ` : ""}${pers.length ? `Persönliche Auszeichnungen: ${list(pers)}.` : ""}`.trim());
  if (best) paras.push(`Das Spiel der Saison war das ${best.gf}:${best.ga} gegen ${best.opponent} am ${fmtDate(best.date)}${ctx.isPlayer && best.rating ? ` (Note ${best.rating.toLocaleString("de-DE")})` : ""}.`);
  const mv = metric("market_value");
  if (mv && mv.from !== mv.to) paras.push(`Der Marktwert entwickelte sich von ${money(mv.from)} auf ${money(mv.to)}.`);
  if (natl.apps) paras.push(`Für die Nationalmannschaft kamen ${plural(natl.apps, "Einsatz", "Einsätze")} und ${plural(natl.goals, "Tor", "Tore")} hinzu.`);
  if (events.length) paras.push(`Abseits des Platzes prägten ${plural(events.length, "Entscheidung", "Entscheidungen")} die Saison, darunter ${list(events.slice(0, 3).map((e) => `„${e.title}“`))}.`);
  return { totals: t, national: natl, competitions: comps, awards: aw.map((a) => ({ kind: a.kind, name: a.name })), records: records(ms as any, mode), earned, marketValue: mv, best: best ? { date: best.date, opponent: best.opponent, gf: best.gf, ga: best.ga, rating: best.rating } : null, events, club, rank: s.final_rank, text: paras };
}

const bareTitle = (n: string) => n.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^uefa\s+/, "");
/** Derselbe Titel kann in einer Saison nur einmal gewonnen werden. */
export const sameTitle = (ctx: Ctx, name: string, season: string) => ctx.all("SELECT name FROM award WHERE career_id=? AND season_id=? AND kind='title'", season).some((x) => bareTitle(x.name) === bareTitle(name));
export function addAward(ctx: Ctx, a: { kind: "title" | "personal"; name: string; date?: string; note?: string; season_id?: string; team?: string; src?: Source; quiet?: boolean }): Row {
  if (a.kind === "title" && sameTitle(ctx, a.name, a.season_id ?? ctx.season.id)) throw new UserError(`„${a.name.trim()}“ steht für diese Saison schon in deiner Vitrine.`);
  const row = ctx.add("award", { season_id: a.season_id ?? ctx.season.id, kind: a.kind, name: a.name.trim(), date: a.date ?? ctx.date, note: a.note, source_type: a.src?.type, source_id: a.src?.id });
  const src = { type: "award", id: row.id }, title = a.kind === "title", me = ctx.self().name, team = a.team ?? ctx.club()?.name;
  const league = title && ctx.season.league_id && ctx.one("SELECT id FROM competition WHERE career_id=? AND id=? AND name=? COLLATE NOCASE", ctx.season.league_id, a.name.trim());
  ctx.note("title", title ? `${team ?? me} ${league ? "ist Meister" : "gewinnt"}: ${a.name}` : `Ausgezeichnet: ${a.name}`, `vitrine?a=${row.id}`, { level: a.src && !a.quiet ? 3 : 2, detail: a.note ? `${a.note}. Steht jetzt in deiner Vitrine.` : "Steht jetzt in deiner Vitrine.", src });
  ctx.chronicle(title ? "title" : "award", title ? `Titelgewinn: ${a.name}` : `Auszeichnung: ${a.name}`, a.note ?? `Saison ${row.season_id === ctx.season.id ? ctx.season.label : ctx.get("season", row.season_id).label}`, { importance: 4, date: a.date, src, season_id: row.season_id });
  publish(ctx, { category: title ? "Titel" : "Auszeichnung", info: "confirmed", importance: 3, headline: title ? `${team ?? me} ${league ? "ist Meister" : "gewinnt"}: ${a.name}` : `${me} erhält Auszeichnung: ${a.name}`, body: title ? `Der Titel „${a.name}“ geht an ${team ?? me}. ${me} hat daran entscheidenden Anteil.` : `${me} wurde mit „${a.name}“ geehrt.`, persons: [me], src });
  ctx.adjust("reputation", title ? 3 : 2, a.name, src); ctx.adjust("fans", title ? 5 : 2, a.name, src); ctx.adjust("morale", 5, a.name, src);
  if (title && !ctx.isPlayer) ctx.adjust("board", 8, a.name, src);
  ctx.adjust("followers", ctx.state().followers * (title ? 0.05 : 0.03) * ctx.cfg.followerGrowth, a.name, src);
  const c = ctx.contract();
  if (title && c?.title_bonus) income(ctx, { amount: c.title_bonus, category: "title_bonus", text: `Titelprämie: ${a.name}`, key: `title:${row.id}`, ref: { type: "contract", id: c.id }, src });
  if (!a.quiet) honour(ctx, row, !!a.team && a.team !== ctx.club()?.name);
  return row;
}

export function closeSeason(ctx: Ctx, i: { final_rank?: number | null; titles: string[]; awards: string[]; next_start: string; next_league_id?: string | null }): Row {
  const s = ctx.season;
  if (i.next_start <= ctx.date) throw new UserError("Der Start der neuen Saison muss nach dem aktuellen Datum liegen.");
  if (i.next_start > addDays(s.end_date, 120)) throw new UserError("Der Start der neuen Saison liegt zu weit in der Zukunft.");
  ctx.store.run("DELETE FROM task WHERE career_id=? AND dedupe IN (SELECT 'match:'||id FROM match WHERE career_id=? AND season_id=? AND status='planned')", ctx.id, ctx.id, s.id);
  ctx.store.run("DELETE FROM match WHERE career_id=? AND season_id=? AND status='planned'", ctx.id, s.id);
  while (ctx.date < s.end_date && ctx.date < addDays(i.next_start, -1)) processDay(ctx);
  const rank = i.final_rank ?? (ctx.career.club_id ? currentRank(ctx) : null);
  ctx.save("season", s.id, { final_rank: rank });
  s.final_rank = rank;
  for (const t of i.titles) if (t && !sameTitle(ctx, t, s.id)) addAward(ctx, { kind: "title", name: t });
  for (const t of i.awards.filter(Boolean)) addAward(ctx, { kind: "personal", name: t });
  if (!ctx.isPlayer && ctx.career.club_id) {
    let score = 0;
    for (const o of ctx.all("SELECT * FROM objective WHERE career_id=? AND season_id=? AND status='open'", s.id)) { const p = objectiveProgress(ctx, o); ctx.save("objective", o.id, { status: p.ok ? "done" : "failed" }); score += (p.ok ? 3 : -4 / ctx.cfg.boardPatience) * o.weight; }
    ctx.adjust("board", clamp(score, -18, 18), `Saisonbilanz ${s.label}`);
  }
  const review = seasonReview(ctx, s);
  ctx.save("season", s.id, { status: "closed", review });
  ctx.chronicle("season", `Saison ${s.label} abgeschlossen`, review.text[0], { importance: 3 });
  publish(ctx, { category: "Saison", info: "simulated", importance: 2, style: "seriös", headline: `Saisonbilanz ${s.label}: ${ctx.self().name}`, body: review.text.join(" "), persons: [ctx.self().name] });
  ctx.closeTasks(`season:${s.id}`);
  // Sommerpause verarbeiten: Zahlungen, Verträge und Ereignisse laufen regulär weiter.
  while (ctx.date < addDays(i.next_start, -1)) processDay(ctx);
  const label = seasonLabelFor(i.next_start, 6);
  if (ctx.one("SELECT id FROM season WHERE career_id=? AND label=?", label)) throw new UserError(`Die Saison ${label} existiert bereits. Prüfe das Startdatum.`);
  const club = ctx.club();
  if (club && i.next_league_id && i.next_league_id !== club.league_id) {
    const from = ctx.get("competition", club.league_id), to = ctx.get("competition", i.next_league_id);
    ctx.save("club", club.id, { league_id: to.id, level: clamp(club.level + (to.tier < from.tier ? 2 : to.tier > from.tier ? -2 : 0), 40, 95) });
    club.league_id = to.id;
    ctx.chronicle("club", to.tier < from.tier ? `Aufstieg: ${to.name}` : to.tier > from.tier ? `Abstieg: ${to.name}` : `Neue Liga: ${to.name}`, `${club.name} spielt in der Saison ${label} in der ${to.name}.`, { importance: 3 });
  }
  const next = ctx.add("season", { label, start_date: i.next_start, end_date: addDays(addYears(i.next_start, 1), -1), club_id: ctx.career.club_id, league_id: club?.league_id });
  ctx.setCareer({ season_id: next.id });
  ctx.season = ctx.store.one("SELECT * FROM season WHERE id=?", next.id)!;
  processDay(ctx);
  yearlyPeople(ctx);
  if (!ctx.isPlayer && club) {
    seasonObjectives(ctx, club);
    const cs = clubState(ctx), fresh = Math.max(0, Math.round((ctx.balance("club") * 0.22) / 100_000) * 100_000);
    ctx.save("club_state", cs.id, { transfer_budget: Math.max(cs.transfer_budget, fresh), last_talk: null });
  }
  ctx.note("season", `Willkommen in der Saison ${label}`, "saison");
  return review;
}
/** Jährliche Fluktuation unter den fiktiven Mitspielern; reale (vom Nutzer benannte) Personen bleiben unangetastet. */
function yearlyPeople(ctx: Ctx) {
  const rng = ctx.rng("yearly", ctx.season.label);
  if (ctx.isPlayer && ctx.career.club_id) {
    for (const p of ctx.people("teammate").filter((x) => x.fictional)) {
      const age = ageAt(p.birth_date, ctx.date);
      if (age >= 35 || (age >= 33 && rng.chance(0.4))) { ctx.save("person", p.id, { role: "former", former_role: "teammate", left_date: ctx.date, club_id: ctx.career.club_id, bio: "Karriere beendet" }); ctx.chronicle("people", `${p.name} beendet die Karriere`, `Nach ${plural(Math.max(1, Math.round((Date.parse(ctx.date) - Date.parse(p.met_date)) / 31_557_600_000)), "gemeinsamen Jahr", "gemeinsamen Jahren")}.`, { info: "simulated" }); }
      else if (rng.chance(0.14)) { const c = rng.pick(ctx.all("SELECT id,name FROM club WHERE career_id=? AND id<>?", ctx.career.club_id)); ctx.save("person", p.id, { role: "former", former_role: "teammate", left_date: ctx.date, club_id: c.id }); ctx.chronicle("people", `${p.name} wechselt zu ${c.name}`, "Ein Weggefährte verlässt den Verein (simuliert).", { info: "simulated" }); }
    }
    clubPeople(ctx, ctx.career.club_id);
  }

}
