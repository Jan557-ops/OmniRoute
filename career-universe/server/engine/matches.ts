import type { Row } from "../db/store.ts";
import { fmtDate } from "../../shared/dates.ts";
import { isFinal, normRound, split, typeOf, weight } from "../../shared/rounds.ts";
import { aggregate, outcome } from "../../shared/stats.ts";
import { SQUAD_ROLES } from "../../shared/constants.ts";
import { clamp, Ctx, revertSource, UserError } from "./context.ts";
import { activeDeals, book, income, recordMetrics } from "./finance.ts";
import { compLevel, marketValueDelta } from "./market.ts";
import { matchNews, matchSocial } from "./media.ts";
import { worldAfterMatch } from "./world.ts";
import { matchMessages } from "./chat.ts";
import { fixtureNews, stageOf } from "./fixtures.ts";
import { dropJerseys } from "./jerseys.ts";
import { matchMoment } from "./moments.ts";
import { addAward, sameTitle } from "./season.ts";
import { matchInterview } from "./interviews.ts";
import { type Hurt, forgetEntry, hurtEffects, hurtNow, hurtOn, setFit, setInjury, syncInjury } from "./injury.ts";
import { fitAgain, hurtNews } from "./hurt-talk.ts";
import { money } from "./fmt.ts";
import { placeFor } from "./travel.ts";
import { type Schedule, SCHEDULES } from "../data/schedules.ts";

export const STAT = ["minutes", "started", "goals", "assists", "rating", "yellow", "red", "captain", "motm", "injury", "injury_days", "special", "table_rank", "formation", "tactic", "possession", "shots", "shots_on", "opp_shots", "xg", "opp_xg", "passes", "corners", "fouls", "attendance", "pens"] as const;

export function competitionId(ctx: Ctx, name: string, type?: string): string {
  // „Champions League“ und „UEFA Champions League“ meinen denselben Wettbewerb; der europäische Eintrag gewinnt.
  const bare = (n: string) => n.trim().toLowerCase().replace(/^uefa\s+/, ""), l = ctx.all("SELECT id, name, type FROM competition WHERE career_id=?").filter((x) => bare(x.name) === bare(name)), exact = l.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  const c = l.find((x) => x.type === "continental") ?? exact ?? l[0];
  return c?.id ?? ctx.add("competition", { name: name.trim(), type: type ?? typeOf(name) ?? "cup" }).id;
}
const baseRow = (ctx: Ctx, i: Row) => ({ date: i.date, competition_id: competitionId(ctx, i.competition, i.competition_type), opponent: i.opponent.trim(), venue: i.venue, venue_open: 0, team: i.team ?? "club", round: normRound(i.round), derby: i.derby ? 1 : 0, ...(i.city !== undefined ? { place: i.city && i.venue === "N" ? placeFor(i.city) : null } : {}) });

/** Die Saison, in der ein Spiel liegt. Frühere Saisons der Karriere gehören dazu, künftige gibt es noch nicht. */
function seasonFor(ctx: Ctx, date: string, m?: Row): Row {
  const s = m ? ctx.get("season", m.season_id, "Saison") : date >= ctx.season.start_date ? ctx.season : ctx.one("SELECT * FROM season WHERE career_id=? AND start_date<=? AND end_date>=?", date, date);
  if (!s || date < s.start_date || date > s.end_date) throw new UserError(m && s && s.id !== ctx.season.id ? `Das Datum liegt außerhalb der Saison ${s.label}.` : "Das Datum liegt außerhalb der laufenden Saison. Nutze den Saisonwechsel oder korrigiere das Datum.");
  return s;
}
const clubIn = (ctx: Ctx, s: Row) => (s.id === ctx.season.id ? ctx.career.club_id : (s.club_id ?? ctx.career.club_id));
export function planMatch(ctx: Ctx, i: Row): Row {
  const s = seasonFor(ctx, i.date);
  if (ctx.one("SELECT id FROM match WHERE career_id=? AND date=? AND team=? AND opponent=? COLLATE NOCASE", i.date, i.team ?? "club", i.opponent.trim())) throw new UserError(`Die Begegnung gegen ${i.opponent} am selben Tag ist bereits eingetragen.`);
  return ctx.add("match", { ...baseRow(ctx, i), season_id: s.id, club_id: clubIn(ctx, s), status: "planned" });
}
/** Lädt einen echten Spielplan in die passende Saison. Ohne Ergebnisse, und was schon eingetragen ist, bleibt unverändert. */
export function loadSchedule(ctx: Ctx, seasonId: string): { added: number; loose: number } {
  const s = ctx.get("season", seasonId, "Saison"), plan = scheduleOf(ctx, s); if (!plan) throw new UserError("Für diese Saison gibt es keinen echten Spielplan.");
  const l = openGames(ctx, s, plan);
  for (const g of l) planMatch(ctx, { ...g, team: "club", derby: false });
  if (s.id === ctx.season.id) ctx.closeTasks("first-fixture");
  return { added: l.length, loose: l.filter((g) => g.loose).length };
}
export const scheduleOf = (ctx: Ctx, s: Row): Schedule | undefined => { const club = ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", clubIn(ctx, s))?.name; return SCHEDULES.find((x) => x.club === club && x.season === s.label); };
/** Was vom echten Spielplan noch fehlt. Gleiche Paarung, gleicher Ort und Wettbewerb gilt als eingetragen, auch an einem anderen Tag. */
export function openGames(ctx: Ctx, s: Row, plan: Schedule) {
  const have = ctx.all("SELECT m.date, m.opponent, m.venue, k.name comp FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.season_id=? AND m.team='club'", s.id);
  return plan.games.filter((g) => g.date >= s.start_date && g.date <= s.end_date && (s.id !== ctx.season.id || g.date >= ctx.date) && !have.some((m) => m.date === g.date || (m.comp === g.competition && m.venue === g.venue && m.opponent.toLowerCase() === g.opponent.toLowerCase())));
}
/** Ändert eine geplante Begegnung. Nachrichten zum alten Termin verschwinden, die Neuigkeit geht frisch raus. */
export function updateFixture(ctx: Ctx, i: Row): Row {
  const m = ctx.get("match", i.id, "Begegnung");
  if (m.status !== "planned") throw new UserError("Das Spiel ist schon gespielt. Ändere es über das Ergebnis.");
  const now = seasonFor(ctx, i.date, m).id === ctx.season.id;
  if (ctx.one("SELECT id FROM match WHERE career_id=? AND date=? AND team=? AND id<>?", i.date, i.team ?? "club", m.id)) throw new UserError("An diesem Tag ist schon ein anderes Spiel eingetragen.");
  const moved = i.date !== m.date || i.opponent.trim() !== m.opponent || i.venue !== m.venue;
  ctx.save("match", m.id, baseRow(ctx, i));
  if (moved && now) { revertSource(ctx, "fixture", m.id); ctx.closeTasks(`match:${m.id}`); fixtureNews(ctx, [m.id]); if (i.date <= ctx.date) resultTask(ctx, ctx.get("match", m.id)); }
  return m;
}
export const resultTask = (ctx: Ctx, m: Row) => ctx.task(`Ergebnis eintragen: ${m.opponent}`, { detail: hurtOn(ctx, m.date) ? "Du fehlst verletzt. Simuliere das Spiel in EA FC und trag nur das Ergebnis ein." : "Spiele die Begegnung in EA FC und übernimm das Ergebnis.", due: m.date, link: `matchday?id=${m.id}`, dedupe: `match:${m.id}` });
/** Morgens am Spieltag. Bei großen Spielen geht dafür ein Fenster auf. */
export function matchdayNote(ctx: Ctx, m: Row) {
  const c = ctx.get("competition", m.competition_id), big = weight(c.name, c.type, m.round), stage = split(m.round).name, h = hurtOn(ctx, m.date), vs = `${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}`;
  if (h) { ctx.note("matchday", `${big >= 2 && stage ? stage : "Spieltag"} ohne dich: ${vs}`, `matchday?id=${m.id}`, { level: 2, detail: `${stageOf({ comp: c.name, round: m.round })}. Du bist noch bis zum ${fmtDate(h.until)} verletzt (${h.name}). Simuliere das Spiel in EA FC und trag nur das Ergebnis ein.`, src: { type: "fixture", id: m.id } }); return; }
  ctx.note("matchday", big >= 2 && stage ? `${stage === "Finale" ? "Heute ist das Finale" : `Heute ist ${stage}`} ${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}` : `Heute ist Spieltag: ${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}`, `matchday?id=${m.id}`, { level: big >= 2 ? 3 : 2, detail: `${stageOf({ comp: c.name, round: m.round })}. Spiel es in EA FC und trag danach das Ergebnis ein.`, src: { type: "fixture", id: m.id } });
}
/** Verletzung von Hand eintragen, die Prognose ändern oder dich wieder fit melden. Das heutige Spiel stellt sich sofort darauf ein. */
export function reportInjury(ctx: Ctx, i: { injury: string; days: number }) {
  const isNew = setInjury(ctx, i.injury, i.days); refreshToday(ctx);
  if (isNew) { for (const x of ctx.all("SELECT id FROM interview WHERE career_id=? AND status='open' AND kind IN ('preview','derby','final')")) ctx.save("interview", x.id, { status: "expired", summary: "Der Termin wurde wegen deiner Verletzung abgesagt." }); hurtNews(ctx, hurtNow(ctx)!); }
}
export function reportFit(ctx: Ctx) { const h = hurtNow(ctx); setFit(ctx); refreshToday(ctx); backInTeam(ctx, h!); }
export function backInTeam(ctx: Ctx, h: Pick<Hurt, "since">) { ctx.note("health", "Du bist wieder fit", "dashboard", { level: 2, detail: "Ab jetzt trainierst und spielst du wieder normal mit." }); fitAgain(ctx, h.since); }
function refreshToday(ctx: Ctx) {
  for (const m of ctx.all("SELECT * FROM match WHERE career_id=? AND status='planned' AND date=?", ctx.date)) { ctx.closeTasks(`match:${m.id}`); ctx.store.run("DELETE FROM alert WHERE career_id=? AND source_type='fixture' AND source_id=?", ctx.id, m.id); resultTask(ctx, m); matchdayNote(ctx, m); }
}
/** Verletzt und keine Minuten angegeben (Foto, Import, Formular): Dann warst du nicht dabei. */
const absent = (ctx: Ctx, i: Row): Row => (ctx.isPlayer && i.minutes == null && !i.goals && !i.assists && !i.rating && hurtOn(ctx, i.date, i.id) ? { ...i, minutes: 0, started: false } : i);
function validate(ctx: Ctx, i: Row, m?: Row): Row {
  const s = seasonFor(ctx, i.date, m);
  if (ctx.isPlayer) {
    if ((i.goals ?? 0) > i.gf) throw new UserError("Du kannst nicht mehr Tore erzielt haben als deine Mannschaft.");
    if ((i.goals ?? 0) + (i.assists ?? 0) > i.gf) throw new UserError("Tore und Vorlagen zusammen übersteigen die Tore deiner Mannschaft.");
    if (!i.minutes && ((i.goals ?? 0) || (i.assists ?? 0) || i.rating)) throw new UserError("Ohne Einsatzzeit kann es keine Tore, Vorlagen oder Bewertung geben.");
  }
  const l = i.lineup as Row[] | undefined;
  if (l?.length) {
    if (l.reduce((a, x) => a + (x.goals ?? 0), 0) > i.gf) throw new UserError("Die Tore der Spieler übersteigen das Endergebnis.");
    if (l.filter((x) => x.started).length > 11) throw new UserError("Es können höchstens elf Spieler beginnen.");
    if (new Set(l.map((x) => x.person_id)).size !== l.length) throw new UserError("Ein Spieler ist doppelt aufgestellt.");
  }
  return s;
}
export function saveMatch(ctx: Ctx, input: Row): Row {
  const i = absent(ctx, input);
  const existing = i.id ? ctx.get("match", i.id, "Begegnung") : undefined, s = validate(ctx, i, existing);
  if (i.made_up && s.id === ctx.season.id) throw new UserError("Ausgedachte Ergebnisse gibt es nur für frühere Saisons.");
  if (s.id !== ctx.season.id) coverSeason(ctx, s);
  if (existing?.status === "played") return editMatch(ctx, existing, i);
  if (!existing && ctx.one("SELECT id FROM match WHERE career_id=? AND date=? AND team=? AND status='played'", i.date, i.team ?? "club")) throw new UserError("Für diesen Tag ist bereits ein Spiel gespeichert. Bearbeite die vorhandene Begegnung.");
  const row: Row = { ...baseRow(ctx, i), ...pick(i), gf: i.gf, ga: i.ga, status: "played", info_class: infoOf(i) };
  let id: string;
  if (existing) { id = existing.id; ctx.save("match", id, row); }
  else id = ctx.add("match", { ...row, season_id: s.id, club_id: clubIn(ctx, s) }).id;
  setLineup(ctx, id, i.lineup);
  ctx.closeTasks(`match:${id}`);
  ctx.store.run("DELETE FROM alert WHERE career_id=? AND source_type='fixture' AND source_id=?", ctx.id, id);
  ctx.feed = ctx.feed.filter((f) => f.kind !== "matchday");
  const m = ctx.get("match", id);
  if (ctx.isPlayer && m.injury && m.injury_days) forgetEntry(ctx, m.date);
  syncInjury(ctx);
  if (s.id === ctx.season.id) applyMatch(ctx, m); // Nachträge aus früheren Saisons zählen nur für Statistik und Vitrine, heute bewegt das niemanden mehr.
  return m;
}
const infoOf = (i: Row) => (i.made_up ? "simulated" : "confirmed");
/** Steht die alte Saison schon als Summe da, stecken nachgetragene Spiele darin und dürfen nicht noch einmal zählen. */
function coverSeason(ctx: Ctx, s: Row) {
  if (ctx.one(`SELECT id FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' AND info_class<>'simulated'`, s.id)) return;
  for (const b of ctx.all("SELECT id FROM baseline_stat WHERE career_id=? AND season_label=? AND until IS NULL", s.label)) ctx.save("baseline_stat", b.id, { until: s.end_date });
}
const pick = (i: Row) => Object.fromEntries(STAT.map((k) => [k, i[k] === "" ? null : (i[k] ?? (["captain", "motm"].includes(k) ? 0 : null))]));
function setLineup(ctx: Ctx, matchId: string, lineup?: Row[]) {
  ctx.store.run("DELETE FROM match_player WHERE career_id=? AND match_id=?", ctx.id, matchId);
  for (const l of lineup ?? []) if (l.started || l.minutes > 0) ctx.add("match_player", { match_id: matchId, person_id: l.person_id, started: l.started ? 1 : 0, minutes: l.minutes ?? 0, goals: l.goals ?? 0, assists: l.assists ?? 0, rating: l.rating ?? null, slot: l.slot ?? null });
}
function editMatch(ctx: Ctx, m: Row, i: Row): Row {
  const live = m.season_id === ctx.season.id || !!ctx.one("SELECT id FROM effect_log WHERE career_id=? AND source_type='match' AND source_id=?", m.id);
  undoMatchEffects(ctx, m);
  ctx.save("match", m.id, { ...baseRow(ctx, i), ...pick(i), gf: i.gf, ga: i.ga, info_class: infoOf(i), revision: m.revision + 1 });
  setLineup(ctx, m.id, i.lineup);
  const next = ctx.get("match", m.id);
  if (ctx.isPlayer && next.injury && next.injury_days) forgetEntry(ctx, next.date);
  syncInjury(ctx);
  if (live) applyMatch(ctx, next);
  return next;
}
const undoMatchEffects = (ctx: Ctx, m: Row) => revertSource(ctx, "match", m.id);
/** Setzt einen Spieltag zurück: Ergebnis und alle Folgen verschwinden, die Begegnung bleibt optional als Termin bestehen. */
export function resetMatch(ctx: Ctx, id: string, keepFixture: boolean) {
  const m = ctx.get("match", id, "Begegnung");
  if (m.status === "played") {
    undoMatchEffects(ctx, m);
    for (const x of ctx.all("SELECT id FROM moment WHERE career_id=? AND source_type='match' AND source_id=?", id)) { revertSource(ctx, "moment", x.id); ctx.store.run("DELETE FROM moment WHERE id=?", x.id); }
  }
  if (!keepFixture || m.season_id === ctx.season.id) dropJerseys(ctx, id); // In einer früheren Saison bleibt das Trikot, auch wenn nur das Ergebnis verschwindet.
  if (keepFixture) {
    ctx.store.run("DELETE FROM match_player WHERE match_id=?", id);
    ctx.save("match", id, { ...Object.fromEntries(STAT.map((k) => [k, ["captain", "motm"].includes(k) ? 0 : null])), gf: null, ga: null, status: "planned", info_class: "confirmed", revision: m.revision + 1 });
  } else {
    ctx.closeTasks(`match:${id}`);
    revertSource(ctx, "fixture", id);
    ctx.store.run("DELETE FROM match WHERE id=?", id);
  }
  syncInjury(ctx);
  recordMetrics(ctx);
}

/** Meilensteine aus den bis dahin gespeicherten Spielen. */
function milestones(ctx: Ctx, m: Row): string[] {
  const cups = new Set(ctx.all("SELECT id FROM competition WHERE career_id=? AND type='friendly'").map((x) => x.id)), friendly = (x: Row) => cups.has(x.competition_id);
  const before = ctx.all("SELECT * FROM match WHERE career_id=? AND status='played' AND id<>? AND date<=? AND team=? AND info_class<>'simulated'", m.id, m.date, m.team).filter((x) => !friendly(x));
  const base = m.team === "club" ? ctx.all("SELECT * FROM baseline_stat WHERE career_id=?") : [];
  const mode = ctx.career.mode;
  const b = aggregate(before as any, mode, base as any), out: string[] = [];
  const src = { type: "match", id: m.id }, me = ctx.self().name;
  const natl = m.team === "national", label = natl ? "Länderspiel" : ctx.isPlayer ? "Pflichtspiel" : "Spiel als Cheftrainer";
  const nat = natl ? ctx.one("SELECT caps_before, goals_before FROM national_status WHERE career_id=?") : undefined;
  const apps = b.apps + (nat?.caps_before ?? 0), goals = b.goals + (nat?.goals_before ?? 0);
  const res = `${m.gf}:${m.ga} gegen ${m.opponent}`;
  const mark = (title: string, body: string, imp: number) => { ctx.chronicle("milestone", title, body, { importance: imp, date: m.date, src }); out.push(`${title}.`); };
  const played = !ctx.isPlayer || m.minutes > 0;
  if (!played) return out;
  const known = base.length > 0 || apps > 0 || ctx.career.settings?.careerStarted;
  if (apps === 0 && !known) mark(natl ? "Länderspieldebüt" : ctx.isPlayer ? "Erstes dokumentiertes Pflichtspiel" : "Erstes Spiel als Cheftrainer", `${res}.`, 3);
  if (ctx.isPlayer && m.goals) {
    if (goals === 0 && !(known && apps === 0)) mark(natl ? "Erstes Länderspieltor" : "Erstes dokumentiertes Pflichtspieltor", `Beim ${res}.`, 3);
    if (m.goals >= 3) mark(m.goals === 3 ? "Dreierpack" : `${m.goals} Tore in einem Spiel`, `Beim ${res}.`, 3);
    for (const n of [10, 25, 50, 100, 150, 200, 250, 300, 400, 500]) if (goals < n && goals + m.goals >= n) mark(`${n}. ${natl ? "Länderspieltor" : "Karrieretor"}`, `Beim ${res}.`, n >= 50 ? 3 : 2);
    const best = Math.max(0, ...before.map((x) => x.goals ?? 0));
    if (m.goals > best && m.goals === 2) mark("Erster Doppelpack", `Beim ${res}.`, 1);
  }
  for (const n of [25, 50, 100, 150, 200, 250, 300, 400, 500, 600]) if (apps === n - 1) mark(`${n}. ${label}`, `${me} erreicht die Marke beim ${res}.`, n >= 100 ? 3 : 2);
  return out;
}

export function opponentLevel(ctx: Ctx, m: Row): number {
  const c = ctx.one("SELECT level FROM club WHERE career_id=? AND name=? COLLATE NOCASE", m.opponent);
  if (c) return c.level;
  return ctx.one("SELECT AVG(level) l FROM club WHERE career_id=? AND league_id=?", ctx.season.league_id)?.l ?? 72;
}
function applyMatch(ctx: Ctx, m: Row) {
  // Nachgetragene Einzelwerte aus der übernommenen Vorgeschichte: Marktwert und Ansehen enthalten diese Spiele bereits.
  if (m.team === "club" && ctx.one("SELECT 1 x FROM baseline_stat WHERE career_id=? AND until>=?", m.date)) return;
  const src = { type: "match", id: m.id };
  const comp = ctx.get("competition", m.competition_id), club = m.club_id ? ctx.get("club", m.club_id) : undefined;
  const level = compLevel(ctx, m), w = 0.35 + level / 130, friendly = comp.type === "friendly";
  const res = Math.sign(m.gf - m.ga), derby = m.derby ? 1.8 : 1, why = `${m.gf}:${m.ga} gegen ${m.opponent}`;
  const rng = ctx.rng("match", m.id, m.revision);
  const s = ctx.state();
  let recs: string[] = [];
  if (!friendly) recs = milestones(ctx, m);
  if (ctx.isPlayer) {
    const r = m.rating ?? 6.6, contrib = (m.goals ?? 0) + (m.assists ?? 0) * 0.7;
    if (m.minutes > 0 && !friendly) {
      const perf = clamp((r - 6.8) * 0.9 + contrib * 0.5 - (m.red ? 1.5 : 0), -3, 3);
      const coach = m.team === "national" ? ctx.person("national_coach") : ctx.person("coach");
      if (coach) { ctx.relate(coach.id, "trust", perf * 1.1 + (m.minutes >= 60 ? 0.3 : 0), `Leistung beim ${why}`, src); ctx.relate(coach.id, "respect", perf * 0.5, `Leistung beim ${why}`, src); }
      ctx.adjust("fans", clamp((perf * 0.6 + res * 0.35) * derby * w, -3, 3), `Auftritt beim ${why}`, src);
      ctx.adjust("reputation", clamp(perf * 0.28 * w * (perf > 0 ? 1.15 - s.reputation / 130 : 0.7), -0.8, 0.9), `Leistung beim ${why}`, src);
      ctx.adjust("media", clamp(perf * 0.4 * w, -1.5, 1.5), `Berichterstattung zum ${why}`, src);
      ctx.adjust("board", clamp(perf * 0.25, -1, 1), `Leistung beim ${why}`, src);
      ctx.adjust("morale", clamp(perf * 1.2 + res * 1.3, -5, 5), why, src);
      ctx.adjust("followers", s.followers * clamp(0.0012 + contrib * 0.003 + Math.max(0, r - 7.5) * 0.002, 0, 0.02) * w * ctx.cfg.followerGrowth * (derby > 1 ? 1.3 : 1), `Aufmerksamkeit nach ${why}`, src);
      if (m.assists || res > 0) for (const t of rng.sample(ctx.people("teammate"), 2)) ctx.relate(t.id, "sympathy", 0.6 + (m.assists ?? 0) * 0.5, `Gemeinsames Spiel: ${why}`, src);
      const mv = marketValueDelta(ctx, m);
      ctx.adjust("marketValue", mv, `Leistung beim ${why}`, src);
      if (Math.abs(mv) > 0) ctx.note("market", `Marktwert ${mv > 0 ? "+" : "−"}${money(Math.abs(mv))}`, "statistik");
      bonuses(ctx, m, res);
    } else if (!friendly && !hurtOn(ctx, m.date)) ctx.adjust("morale", -1.5, `Ohne Einsatz beim ${why}`, src);
    ctx.adjust("fitness", -(m.minutes ?? 0) / 14, `Belastung ${m.minutes ?? 0} Minuten`, src);
  } else if (!friendly) {
    const expect = clamp(((club?.level ?? 72) + (m.venue === "H" ? 2 : m.venue === "A" ? -2 : 0) - opponentLevel(ctx, m)) / 12, -1, 1);
    const surprise = res - expect * 0.7, margin = clamp((m.gf - m.ga) * 0.3, -1.2, 1.2);
    let b = (surprise * 1.5 + margin) * w * derby;
    if (b < 0) b /= ctx.cfg.boardPatience;
    ctx.adjust("board", clamp(b, -5, 4), `${why} (Erwartung ${expect > 0.3 ? "Sieg" : expect < -0.3 ? "Außenseiter" : "offen"})`, src);
    ctx.adjust("fans", clamp((surprise + margin) * derby * w, -4, 4), why, src);
    ctx.adjust("reputation", clamp(surprise * 0.35 * w, -0.7, 0.7), why, src);
    ctx.adjust("media", clamp(surprise * 0.7 * w, -1.8, 1.8), why, src);
    ctx.adjust("morale", clamp(res * 1.8 + margin, -4, 4), why, src);
    ctx.adjust("followers", s.followers * clamp(0.0015 + surprise * 0.002, 0, 0.012) * ctx.cfg.followerGrowth, why, src);
    squadAfterMatch(ctx, m, res, src);
    const cs = ctx.one("SELECT * FROM club_state WHERE career_id=? AND club_id=?", m.club_id);
    if (cs && m.venue === "H") {
      const seats = m.attendance ?? Math.round(cs.capacity * clamp(0.55 + ctx.state().fans / 220 + (m.derby ? 0.1 : 0), 0.4, 1));
      book(ctx, { account: "club", amount: Math.min(seats, 120_000) * (10 + (club?.prestige ?? 50) * 0.2), category: "tickets", text: `Heimspiel gegen ${m.opponent} (${seats.toLocaleString("de-DE")} Zuschauer)`, key: `tickets:${m.id}`, src });
    }
    bonuses(ctx, m, res);
  }
  if (m.formation) for (const t of ctx.all("SELECT id,familiarity FROM tactic WHERE career_id=? AND formation=?", m.formation)) ctx.save("tactic", t.id, { familiarity: clamp(t.familiarity + 2.5 * (1 - t.familiarity / 110), 0, 100) });
  if (ctx.isPlayer && m.injury && m.injury_days) hurtEffects(ctx, hurtOn(ctx, m.date, m.id) ?? hurtNow(ctx, m.id), { name: m.injury, date: m.date, days: m.injury_days, src, key: m.id, after: why });
  matchNews(ctx, m, { comp: comp.name, club: club?.name ?? "Mannschaft", records: recs });
  if (!friendly) { matchSocial(ctx, m, club?.name ?? "Mannschaft"); worldAfterMatch(ctx, m); finale(ctx, m, comp, club?.name); matchMessages(ctx, m); matchInterview(ctx, m, recs); }
  for (const r of recs) ctx.note("milestone", r, "chronik", { src, detail: why, level: /^(Länderspieldebüt|Erste)|^\d{3}\./.test(r) && !m.revision ? 3 : 2 });
  recordMetrics(ctx);
  matchMoment(ctx, m, comp);
}
/** Endspiel gewonnen: Der Titel steht damit fest und kommt von allein in die Vitrine. */
function finale(ctx: Ctx, m: Row, comp: Row, club?: string) {
  if (!isFinal(comp.name, comp.type, m.round) || split(m.round).leg || outcome(m as any) <= 0) return;
  if (!ctx.one("SELECT id FROM season WHERE career_id=? AND id=?", m.season_id) || sameTitle(ctx, comp.name, m.season_id)) return;
  addAward(ctx, { kind: "title", name: comp.name, date: m.date, season_id: m.season_id, note: `Finale: ${m.gf}:${m.ga}${m.pens ? ` (i. E. ${m.pens})` : ""} gegen ${m.opponent}`, team: m.team === "national" ? ctx.self().nationality : club, src: { type: "match", id: m.id }, quiet: m.revision > 0 });
}
function bonuses(ctx: Ctx, m: Row, res: number) {
  const src = { type: "match", id: m.id };
  if (m.team === "club") {
    const c = ctx.one("SELECT * FROM contract WHERE career_id=? AND club_id=? AND kind IN ('player','coach','loan') AND start_date<=? AND COALESCE(ended_date,end_date)>=? ORDER BY start_date DESC LIMIT 1", m.club_id, m.date, m.date);
    if (c) {
      const o = { ref: { type: "contract", id: c.id }, src };
      if (m.goals && c.goal_bonus) income(ctx, { ...o, amount: c.goal_bonus * m.goals, category: "goal_bonus", text: `Torprämie gegen ${m.opponent} (${m.goals}×)`, key: `goalbonus:${m.id}` });
      if (m.assists && c.assist_bonus) income(ctx, { ...o, amount: c.assist_bonus * m.assists, category: "assist_bonus", text: `Vorlagenprämie gegen ${m.opponent} (${m.assists}×)`, key: `assistbonus:${m.id}` });
      if (res > 0 && c.win_bonus) income(ctx, { ...o, amount: c.win_bonus, category: "win_bonus", text: `Siegprämie gegen ${m.opponent}`, key: `winbonus:${m.id}` });
    }
  }
  if (m.goals) for (const d of activeDeals(ctx)) if (d.goal_bonus && d.start_date <= m.date) income(ctx, { amount: d.goal_bonus * m.goals, category: "sponsor", text: `${d.name}: Bonus für ${m.goals} ${m.goals === 1 ? "Tor" : "Tore"}`, key: `sponsorgoal:${d.id}:${m.id}`, ref: { type: "sponsor_deal", id: d.id }, src, agentCut: true });
}
function squadAfterMatch(ctx: Ctx, m: Row, res: number, src: { type: string; id: string }) {
  const played = new Map(ctx.all("SELECT * FROM match_player WHERE career_id=? AND match_id=?", m.id).map((x) => [x.person_id, x]));
  if (!played.size) return;
  for (const p of ctx.all("SELECT p.id, pp.squad_role, pp.injury_until FROM person p JOIN player_profile pp ON pp.person_id=p.id WHERE p.career_id=? AND p.role='squad' AND p.active=1")) {
    const x = played.get(p.id), rank = SQUAD_ROLES.indexOf(p.squad_role);
    if (x && x.minutes > 0) {
      ctx.playerMorale(p.id, clamp(((x.rating ?? 6.7) - 6.6) * 1.5 + res * 1.2 + x.goals, -4, 5), `Einsatz gegen ${m.opponent}`, src);
      if (x.started) ctx.relate(p.id, "trust", 0.4, `Startelf gegen ${m.opponent}`, src);
    } else if (!(p.injury_until && p.injury_until > m.date)) ctx.playerMorale(p.id, rank === 0 ? -4 : rank === 1 ? -2 : rank === 2 ? -0.6 : 0, `Ohne Einsatz gegen ${m.opponent}`, src);
  }
}
