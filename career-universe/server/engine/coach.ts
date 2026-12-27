import type { Row } from "../db/store.ts";
import { addDays, addMonths, addYears, ageAt, diffDays, fmtDate, isMonthEnd, monthOf, weekday } from "../../shared/dates.ts";
import { POSITIONS, POSITION_GROUP, SQUAD_ROLES, STAFF_LABEL } from "../../shared/constants.ts";
import { aggregate, groupBy } from "../../shared/stats.ts";
import { clamp, Ctx, nice, UserError } from "./context.ts";
import { book, settleSalary, income } from "./finance.ts";
import { fairValue, fairWage } from "./market.ts";
import { addPerson, addStaff, leaveClubPeople, STAFF_SPEC } from "./people.ts";
import { deliver, email } from "./chat.ts";
import { publish } from "./media.ts";
import { money, plural } from "./fmt.ts";

/* ───────── Aufbau ───────── */
const VISIONS = ["Mit eigenen Talenten dauerhaft konkurrenzfähig werden", "In drei Jahren zur festen Größe im oberen Tabellendrittel reifen", "Attraktiven Offensivfußball etablieren", "Wirtschaftlich gesund wachsen", "Um Titel mitspielen und international überzeugen"];
export function setupClubForCoach(ctx: Ctx, club: Row, o: { transfer_budget?: number; wage_budget?: number } = {}) {
  const rng = ctx.rng("clubstate", club.id);
  if (!ctx.one("SELECT id FROM club_state WHERE career_id=? AND club_id=?", club.id)) {
    const lv = clamp(Math.round(club.finance / 22), 1, 5);
    ctx.add("club_state", { club_id: club.id, transfer_budget: o.transfer_budget ?? nice(600_000 + 90_000_000 * (club.finance / 100) ** 3), wage_budget: o.wage_budget ?? nice(fairWage(club.level, club.finance) * 26), vision: club.level >= 82 ? VISIONS[4]! : rng.pick(VISIONS.slice(0, 4)), image: clamp(club.prestige + rng.int(-6, 6), 10, 95), stadium: lv, training: clamp(lv + rng.int(-1, 1), 1, 5), academy: clamp(lv + rng.int(-1, 1), 1, 5), scouting: clamp(lv + rng.int(-1, 1), 1, 5), capacity: nice(6000 + (club.prestige / 100) ** 2.2 * 72_000) });
    // Das Vereinskonto gehört zur Station: Beim Wechsel wird es auf den Startwert des neuen Vereins gesetzt.
    book(ctx, { account: "club", amount: nice(4_000_000 + 140_000_000 * (club.finance / 100) ** 3) - ctx.balance("club"), category: "start", text: `Finanzstatus ${club.name} bei Amtsantritt (Schätzwert)`, key: `clubstart:${club.id}:${ctx.date}` });
  }
  for (const r of Object.keys(STAFF_SPEC)) if (!ctx.one("SELECT id FROM person WHERE career_id=? AND role='staff' AND staff_role=? AND active=1", r)) addStaff(ctx, r, club.id);
  seasonObjectives(ctx, club);
  if (!ctx.one("SELECT id FROM tactic WHERE career_id=?")) ctx.add("tactic", { name: "Grundordnung", formation: "4-2-3-1", philosophy: club.philosophy, pressing: 55, line: 55, width: 50, tempo: 55, notes: "", familiarity: 45, main: 1, created: ctx.date });
}
export function seasonObjectives(ctx: Ctx, club: Row) {
  if (ctx.one("SELECT id FROM objective WHERE career_id=? AND season_id=?", ctx.season.id)) return;
  const league = club.league_id ? ctx.all("SELECT level FROM club WHERE career_id=? AND league_id=?", club.league_id).map((c) => c.level).sort((a, b) => b - a) : [];
  const n = Math.max(league.length, 10), pos = league.length ? league.filter((l) => l > club.level).length + 1 : Math.ceil(n / 2);
  const target = pos <= 1 ? 1 : pos <= 4 ? pos + 1 : pos <= n * 0.6 ? pos + 2 : Math.min(n - 3, pos + 1);
  const add = (title: string, metric: string, t: number, weight: number) => ctx.add("objective", { season_id: ctx.season.id, title, metric, target: t, weight });
  add(target === 1 ? "Meisterschaft gewinnen" : target >= n - 4 ? `Klasse halten (mindestens Platz ${target})` : `Mindestens Platz ${target} erreichen`, "rank", target, 3);
  add(`Mindestens ${pos <= 4 ? 55 : pos <= n / 2 ? 42 : 30} % der Pflichtspiele gewinnen`, "winrate", pos <= 4 ? 55 : pos <= n / 2 ? 42 : 30, 2);
  add("Drei Spieler unter 22 Jahren regelmäßig einsetzen (je 450 Minuten)", "youth", 3, 1);
  add("Vereinskonto im Plus halten", "finance", 0, 1);
}
export function objectiveProgress(ctx: Ctx, o: Row): { value: number; ok: boolean; text: string } {
  const ms = ctx.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' ORDER BY date", o.season_id);
  if (o.metric === "rank") { const r = ctx.one("SELECT final_rank FROM season WHERE career_id=? AND id=?", o.season_id)?.final_rank ?? currentRank(ctx, o.season_id); return { value: r ?? 0, ok: r != null && r <= o.target, text: r ? `Aktuell Platz ${r}` : "Noch kein Tabellenplatz eingetragen" }; }
  if (o.metric === "winrate") { const t = aggregate(ms as any, "coach"); return { value: t.winRate, ok: t.apps > 0 && t.winRate >= o.target, text: `${t.winRate.toLocaleString("de-DE")} % aus ${plural(t.apps, "Spiel", "Spielen")}` }; }
  if (o.metric === "youth") { const n = ctx.all("SELECT mp.person_id, SUM(mp.minutes) m, p.birth_date FROM match_player mp JOIN match x ON x.id=mp.match_id JOIN person p ON p.id=mp.person_id WHERE mp.career_id=? AND x.season_id=? GROUP BY mp.person_id", o.season_id).filter((r) => r.m >= 450 && r.birth_date && ageAt(r.birth_date, ctx.date) < 22).length; return { value: n, ok: n >= o.target, text: `${n} von ${o.target} Talenten` }; }
  if (o.metric === "finance") { const b = ctx.balance("club"); return { value: b, ok: b >= 0, text: `Kontostand ${money(b)}` }; }
  return { value: 0, ok: o.status === "done", text: "Wird manuell bewertet" };
}
export const currentRank = (ctx: Ctx, seasonId = ctx.season.id): number | null => {
  const own = ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", ctx.career.club_id)?.name;
  const st = ctx.one("SELECT s.rank, s.updated FROM standing s JOIN competition c ON c.id=s.competition_id WHERE s.career_id=? AND s.season_id=? AND c.type='league' AND s.team=? COLLATE NOCASE", seasonId, own ?? "");
  const m = ctx.one("SELECT table_rank, date FROM match WHERE career_id=? AND season_id=? AND table_rank IS NOT NULL ORDER BY date DESC, rowid DESC LIMIT 1", seasonId);
  return st && (!m || st.updated >= m.date) ? st.rank : (m?.table_rank ?? null);
};

/* ───────── Kader ───────── */
export const squad = (ctx: Ctx) => ctx.all("SELECT p.id, p.name, p.birth_date, p.nationality, p.professionalism, p.ambition, p.temperament, p.fictional, p.met_date, pp.*, pp.id AS profile_id, p.id AS id, r.trust, r.sympathy, r.respect, r.loyalty FROM person p JOIN player_profile pp ON pp.person_id=p.id LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.role='squad' AND p.active=1 ORDER BY pp.overall DESC, p.name");
export function addSquadPlayer(ctx: Ctx, i: Row, fictional = false): Row {
  if (!fictional && ctx.one("SELECT id FROM person WHERE career_id=? AND role='squad' AND active=1 AND name=? COLLATE NOCASE", i.name.trim())) throw new UserError(`${i.name} ist bereits im Kader.`);
  const p = addPerson(ctx, "squad", { name: fictional ? undefined : i.name, club_id: ctx.career.club_id, mix: true, rel: 52, birth_date: i.birth_date ?? (i.age ? addDays(addYears(ctx.date, -i.age), -120) : undefined), age: [19, 32], nationality: i.nationality, fictional });
  const club = ctx.club(), age = p.birth_date ? ageAt(p.birth_date, ctx.date) : 25, ov = i.overall ?? null, lead = ov ? ov - (club?.level ?? 70) : -3;
  ctx.add("player_profile", {
    person_id: p.id, position: i.position ?? "ZM", shirt_number: i.shirt_number, overall: ov, potential: i.potential, market_value: i.market_value ?? (ov ? fairValue({ overall: ov, age, position: i.position }) : null), mv_source: i.market_value ? "ingame" : "estimate",
    wage: i.wage ?? (ov && club ? fairWage(ov, club.finance) : null), contract_until: i.contract_until ?? `${+ctx.date.slice(0, 4) + ctx.rng("cu", p.id).int(1, 4)}-06-30`, squad_role: i.squad_role ?? (lead >= 2 ? SQUAD_ROLES[0] : lead >= -1 ? SQUAD_ROLES[1] : lead >= -5 ? SQUAD_ROLES[2] : age <= 21 ? SQUAD_ROLES[4] : SQUAD_ROLES[3]),
    hierarchy: clamp(Math.round(25 + (age - 18) * 3 + lead * 2), 5, 95), info_class: fictional ? "simulated" : "confirmed",
  });
  return p;
}
export function generateSquad(ctx: Ctx) {
  const club = ctx.club();
  if (!club) throw new UserError("Kein Verein hinterlegt.");
  if (squad(ctx).length) throw new UserError("Der Kader enthält bereits Spieler.");
  const rng = ctx.rng("squad", club.id);
  const plan = ["TW", "TW", "LV", "LV", "IV", "IV", "IV", "IV", "RV", "RV", "ZDM", "ZDM", "ZM", "ZM", "ZM", "ZOM", "LM", "RM", "LF", "RF", "ST", "ST", "ST"];
  plan.forEach((position, i) => {
    const age = rng.int(18, 33), overall = clamp(club.level + (i % 2 ? -5 : 0) + rng.int(-3, 3) - (age < 21 ? 5 : 0), 50, 94);
    addSquadPlayer(ctx, { name: "", position, overall, age, potential: clamp(overall + Math.max(0, 25 - age) + rng.int(0, 3), overall, 95), shirt_number: i + 1 }, true);
  });
  const lead = squad(ctx).sort((a, b) => b.hierarchy - a.hierarchy).slice(0, 4);
  lead.forEach((p, i) => ctx.save("player_profile", p.profile_id, { council: 1, captain: i === 0 ? 1 : 0 }));
}
export function squadUsage(ctx: Ctx, seasonId = ctx.season.id) {
  const total = ctx.one("SELECT COUNT(*) n FROM match m WHERE career_id=? AND season_id=? AND status='played' AND team='club' AND EXISTS(SELECT 1 FROM match_player x WHERE x.match_id=m.id)", seasonId)!.n * 90;
  const rows = ctx.all("SELECT mp.person_id, COUNT(*) apps, SUM(mp.started) starts, SUM(mp.minutes) minutes, SUM(mp.goals) goals, SUM(mp.assists) assists, AVG(mp.rating) rating FROM match_player mp JOIN match m ON m.id=mp.match_id WHERE mp.career_id=? AND m.season_id=? GROUP BY mp.person_id", seasonId);
  return { total, by: new Map(rows.map((r) => [r.person_id as string, { ...r, share: total ? r.minutes / total : 0 } as Row])) };
}
const EXPECT = [0.75, 0.6, 0.35, 0.12, 0.15];
export function makePromise(ctx: Ctx, personId: string, share: number, days: number) {
  const p = ctx.get("person", personId, "Spieler");
  if (ctx.one("SELECT id FROM promise WHERE career_id=? AND person_id=? AND status='open'", personId)) throw new UserError("Es gibt bereits ein offenes Versprechen an diesen Spieler.");
  const due = addDays(ctx.date, days);
  ctx.add("promise", { person_id: personId, kind: "minutes", target: share, start_date: ctx.date, due, text: `Mindestens ${Math.round(share * 100)} % der Einsatzzeit bis ${fmtDate(due)}` });
  ctx.playerMorale(personId, 8, "Einsatzzeit versprochen"); ctx.relate(personId, "trust", 4, "Einsatzzeit versprochen");
  ctx.appointment(due, `Versprechen an ${p.name} fällig`, "frist", { detail: "Einsatzzeitversprechen" });
}
export const promiseShare = (ctx: Ctx, p: Row) => {
  const n = ctx.one("SELECT COUNT(*) n FROM match m WHERE career_id=? AND status='played' AND team='club' AND date>? AND date<=? AND EXISTS(SELECT 1 FROM match_player x WHERE x.match_id=m.id)", p.start_date, p.due)!.n;
  const m = ctx.one("SELECT COALESCE(SUM(mp.minutes),0) s FROM match_player mp JOIN match m ON m.id=mp.match_id WHERE mp.career_id=? AND mp.person_id=? AND m.date>? AND m.date<=?", p.person_id, p.start_date, p.due)!.s;
  return { games: n, share: n ? m / (n * 90) : 0 };
};
export function checkPromises(ctx: Ctx) {
  for (const p of ctx.all("SELECT pr.*, x.name FROM promise pr JOIN person x ON x.id=pr.person_id WHERE pr.career_id=? AND pr.status='open' AND pr.due<=?", ctx.date)) {
    const { games, share } = promiseShare(ctx, p);
    const kept = !games || share >= p.target;
    ctx.save("promise", p.id, { status: !games ? "void" : kept ? "kept" : "broken" });
    if (!games) continue;
    const why = kept ? "Einsatzzeitversprechen gehalten" : "Einsatzzeitversprechen gebrochen";
    ctx.relate(p.person_id, "trust", kept ? 10 : -20, why); ctx.playerMorale(p.person_id, kept ? 6 : -22, why);
    ctx.remember(p.person_id, kept ? "hat mir Einsatzzeit versprochen und Wort gehalten" : "hat mir Einsatzzeit versprochen und das Versprechen gebrochen", kept ? 2 : -3);
    if (!kept) { for (const c of squad(ctx).filter((x) => x.council && x.id !== p.person_id)) ctx.relate(c.id, "trust", -3, `Gebrochenes Versprechen an ${p.name}`); deliver(ctx, ctx.get("person", p.person_id), "Trainer, Sie haben mir Einsatzzeit versprochen. Davon ist nichts übrig geblieben.", { options: [{ id: "sorry", label: "Du hast recht. Das war mein Fehler.", effects: ["trust.p+4", "playerMorale.p+4"], reply: "Ich nehme die Entschuldigung an. Aber ich merke mir das." }, { id: "perf", label: "Die Leistung hat nicht gereicht.", effects: ["respect.p-3", "playerMorale.p-5"], reply: "Dann hätten Sie es nicht versprechen dürfen." }] }); }
    ctx.note("squad", `${p.name}: ${why}`, "kader");
  }
}
export function talkTo(ctx: Ctx, personId: string, kind: string): string {
  const p = squad(ctx).find((x) => x.id === personId);
  if (!p) throw new UserError("Spieler nicht im Kader");
  const last = ctx.one("SELECT MAX(date) d FROM decision WHERE career_id=? AND area='Spielergespräch' AND ref_id=?", personId)?.d;
  if (last && diffDays(last, ctx.date) < 10) throw new UserError(`Das letzte Einzelgespräch mit ${p.name} ist keine zehn Tage her.`);
  const rng = ctx.rng("talk", personId, ctx.date), prof = p.professionalism;
  const R: Record<string, () => [number, number, string]> = {
    praise: () => (p.morale > 85 ? [1, 0.5, `${p.name} bedankt sich, wirkt aber ohnehin bestens gelaunt.`] : [6, 3, `${p.name} verlässt das Büro mit einem Lächeln.`]),
    criticize: () => (rng.chance(prof / 100) ? [-3, 2, `${p.name} nimmt die Kritik an und will im Training antworten.`] : [-10, -5, `${p.name} fühlt sich ungerecht behandelt.`]),
    motivate: () => (rng.chance(0.4 + p.trust / 200) ? [8, 2, `${p.name} ist sichtlich motiviert.`] : [1, 0, "Die Worte verhallen weitgehend."]),
    role: () => (p.morale < 45 ? [4, 4, `${p.name} schätzt die Klarheit über die eigene Rolle.`] : [2, 2, `${p.name} weiß nun genau, was erwartet wird.`]),
    private: () => [4, 4, `${p.name} öffnet sich im privaten Gespräch.`],
  };
  const f = R[kind];
  if (!f) throw new UserError("Unbekannte Gesprächsart");
  const [mo, tr, text] = f(), label = { praise: "Lob", criticize: "Kritik", motivate: "Motivation", role: "Rollengespräch", private: "Persönliches Gespräch" }[kind]!;
  ctx.playerMorale(personId, mo, `Einzelgespräch: ${label}`); ctx.relate(personId, "trust", tr, `Einzelgespräch: ${label}`);
  ctx.decide("Spielergespräch", p.name, label, text, { type: "person", id: personId });
  return text;
}
function weeklySquad(ctx: Ctx) {
  const list = squad(ctx);
  if (!list.length) return;
  const use = squadUsage(ctx), rng = ctx.rng("squadweek", ctx.date);
  for (const p of list) {
    if (p.injury_until && p.injury_until <= ctx.date) ctx.save("player_profile", p.profile_id, { injury_until: null });
    const exp = EXPECT[SQUAD_ROLES.indexOf(p.squad_role)] ?? 0.3, u = use.by.get(p.id)?.share ?? 0;
    if (use.total >= 360 && !p.injury_until) { const gap = u - exp * 0.7; if (gap < 0) ctx.playerMorale(p.id, clamp(gap * 6 * (0.6 + p.ambition / 125), -4, 0), "Zu wenig Einsatzzeit für die vereinbarte Rolle"); }
    if (p.morale < 55 && !(use.total >= 360 && u < exp * 0.7)) ctx.playerMorale(p.id, 1.2, "Beruhigung im Alltag");
    else if (p.morale > 80) ctx.playerMorale(p.id, -1, "Normalisierung");
  }
  const angry = list.filter((p) => p.morale < 28 && !ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND date>?", p.id, addDays(ctx.date, -45)));
  if (angry.length && rng.chance(0.5)) {
    const p = rng.pick(angry);
    deliver(ctx, p, "Trainer, so habe ich mir das hier nicht vorgestellt. Ich brauche eine Perspektive.", { options: [{ id: "promise", label: "Du bekommst deine Chance. Versprochen.", effects: ["trust.p+4", "playerMorale.p+10", "flag.promise_request=1"], reply: "Dann nehme ich Sie beim Wort." }, { id: "work", label: "Biete dich im Training an.", effects: ["respect.p+1", "playerMorale.p+2"], reply: "Das tue ich seit Wochen." }, { id: "go", label: "Du darfst dich nach einem neuen Verein umsehen.", effects: ["trust.p-5", "playerMorale.p-4"], reply: "Dann ist das wenigstens klar." }] });
    ctx.note("squad", `${p.name} ist unzufrieden`, "kader");
  }
  const council = list.filter((p) => p.council), avg = council.length ? council.reduce((a, p) => a + (p.trust ?? 50), 0) / council.length : null;
  if (avg != null) ctx.adjust("morale", clamp((avg - 50) / 40, -1, 1), "Stimmung im Mannschaftsrat");
}

/* ───────── Vorstand ───────── */
export function boardRisk(ctx: Ctx): { level: "stabil" | "unter Beobachtung" | "gefährdet" | "akut"; pct: number } {
  const b = ctx.state().board, pct = clamp(Math.round((55 - b) * 2.1), 0, 95);
  return { pct, level: b >= 52 ? "stabil" : b >= 38 ? "unter Beobachtung" : b >= 24 ? "gefährdet" : "akut" };
}
function monthlyBoard(ctx: Ctx) {
  const open = ctx.all("SELECT * FROM objective WHERE career_id=? AND season_id=? AND status='open'", ctx.season.id), n = ctx.one("SELECT COUNT(*) n FROM match WHERE career_id=? AND season_id=? AND status='played'", ctx.season.id)!.n;
  if (n >= 5) { let d = 0; for (const o of open) d += (objectiveProgress(ctx, o).ok ? 0.8 : -0.8 / ctx.cfg.boardPatience) * o.weight; ctx.adjust("board", clamp(d, -4, 4), "Monatliche Bewertung der Saisonziele"); }
  const r = boardRisk(ctx), board = ctx.person("board");
  if (r.level === "akut" && ctx.club() && ctx.contract() && !ctx.flag("ultimatum")) {
    ctx.setFlag("ultimatum", ctx.date);
    email(ctx, board?.name ?? "Vorstand", "Ernste Lage (simuliert)", "Der Vorstand hat über Ihre Zukunft beraten. Ohne deutliche Verbesserung der Ergebnisse werden wir die Zusammenarbeit beenden müssen.\n\nHinweis: Diese Entwicklung ist simuliert. Eine Entlassung wird nur übernommen, wenn du sie im Modul „Vorstand“ als in EA FC geschehen bestätigst.", { link: "vorstand" });
    publish(ctx, { category: "Trainer", info: "rumor", importance: 2, headline: `Wackelt ${ctx.self().name}?`, body: `Bei ${ctx.club()!.name} wird offenbar über die Zukunft von ${ctx.self().name} beraten. Eine Bestätigung des Vereins gibt es nicht.`, persons: [ctx.self().name] });
    ctx.note("board", "Der Vorstand stellt ein Ultimatum", "vorstand");
  } else if (r.level === "stabil" && ctx.flag("ultimatum")) { ctx.setFlag("ultimatum", null); if (board) deliver(ctx, board, "Die Entwicklung der letzten Wochen hat uns überzeugt. Das Thema ist vom Tisch."); }
}
export function requestBudget(ctx: Ctx, kind: "transfer" | "wage", amount: number, argument: string): string {
  const cs = clubState(ctx), b = ctx.state().board, bal = ctx.balance("club");
  if (cs.last_talk && diffDays(cs.last_talk, ctx.date) < 60) throw new UserError(`Die nächste Budgetrunde ist frühestens am ${fmtDate(addDays(cs.last_talk, 60))} möglich.`);
  const base = kind === "transfer" ? Math.max(cs.transfer_budget, 1_000_000) : Math.max(cs.wage_budget, 10_000);
  const arg = { results: b > 60 ? 0.18 : -0.08, youth: cs.academy >= 3 ? 0.1 : 0.03, sales: ctx.one("SELECT COUNT(*) n FROM squad_transfer WHERE career_id=? AND direction='out' AND status='completed' AND date>?", addDays(ctx.date, -200))!.n ? 0.2 : -0.1, vision: 0.08 }[argument] ?? 0;
  const p = clamp(0.35 + (b - 50) / 90 + arg - (amount / base) * 0.45 + (kind === "transfer" && amount > bal ? -0.5 : 0), 0.02, 0.95), roll = ctx.rng("budget", ctx.date, kind).next();
  ctx.save("club_state", cs.id, { last_talk: ctx.date });
  const grant = roll < p ? amount : roll < p + 0.3 ? nice(amount * 0.45) : 0;
  if (grant) ctx.save("club_state", cs.id, kind === "transfer" ? { transfer_budget: cs.transfer_budget + grant } : { wage_budget: cs.wage_budget + grant });
  else ctx.adjust("board", -2, "Budgetforderung abgelehnt");
  const text = grant === amount ? `Der Vorstand bewilligt ${money(grant)}.` : grant ? `Der Vorstand kommt dir mit ${money(grant)} entgegen.` : "Der Vorstand lehnt ab: Die wirtschaftliche Lage lässt das nicht zu.";
  ctx.decide("Vorstand", kind === "transfer" ? "Transferbudget verhandelt" : "Gehaltsbudget verhandelt", money(amount), text);
  return text;
}
export const clubState = (ctx: Ctx): Row => {
  const s = ctx.one("SELECT * FROM club_state WHERE career_id=? AND club_id=?", ctx.career.club_id);
  if (!s) throw new UserError("Für den aktuellen Verein gibt es keine Vereinsdaten.");
  return s;
};
export function dismissed(ctx: Ctx, reason: string) {
  const club = ctx.club(), c = ctx.contract();
  if (!club) throw new UserError("Du bist aktuell bei keinem Verein.");
  if (c) {
    settleSalary(ctx, c, ctx.date);
    const months = Math.min(c.severance_months, Math.max(0, Math.round(diffDays(ctx.date, c.end_date) / 30)));
    if (reason === "sacked" && months) income(ctx, { amount: c.wage * 4.33 * months, category: "severance", text: `Abfindung ${club.name} (${months} Monatsgehälter)`, key: `severance:${c.id}`, ref: { type: "contract", id: c.id } });
    ctx.save("contract", c.id, { status: "terminated", ended_date: ctx.date });
  }
  leaveClubPeople(ctx, club.id);
  ctx.setCareer({ club_id: null });
  ctx.save("person", ctx.career.person_id, { club_id: null });
  ctx.setFlag("ultimatum", null);
  const me = ctx.self().name, sacked = reason === "sacked";
  ctx.chronicle("transfer", sacked ? `Entlassung bei ${club.name}` : `Abschied von ${club.name}`, sacked ? "Die Zusammenarbeit wurde durch den Verein beendet." : "Die Zusammenarbeit wurde beendet.", { importance: 3 });
  publish(ctx, { category: "Trainer", info: "confirmed", importance: 3, headline: sacked ? `${club.name} trennt sich von ${me}` : `${me} verlässt ${club.name}`, body: `${club.name} und ${me} gehen getrennte Wege.`, persons: [me] });
  if (sacked) { ctx.adjust("reputation", -4, "Entlassung"); ctx.adjust("morale", -12, "Entlassung"); }
}

/* ───────── Transfers des Vereins ───────── */
export function requestSquadTransfer(ctx: Ctx, i: Row): Row {
  const cs = clubState(ctx), b = ctx.state().board, player = i.person_id ? squad(ctx).find((p) => p.id === i.person_id) : undefined;
  if (i.direction === "out" && !player) throw new UserError("Wähle einen Spieler aus deinem Kader.");
  let status = "approved", note = "Vom Vorstand freigegeben.";
  if (i.direction === "in") {
    if (i.fee > cs.transfer_budget) { status = "rejected"; note = `Das Transferbudget (${money(cs.transfer_budget)}) reicht nicht aus.`; }
    else if (i.wage > cs.wage_budget * 0.35) { status = "rejected"; note = "Das Gehalt würde die Gehaltsstruktur sprengen."; }
    else if (i.fee > cs.transfer_budget * 0.7 && b < 45) { status = "rejected"; note = "Bei der aktuellen Lage genehmigt der Vorstand keinen Transfer dieser Größe."; }
  } else if (player!.market_value && i.fee < player!.market_value * 0.6 && !(player!.contract_until && diffDays(ctx.date, player!.contract_until) < 240)) { status = "rejected"; note = `Der Vorstand hält ${money(i.fee)} für zu wenig (Marktwert ${money(player!.market_value)}).`; }
  return ctx.add("squad_transfer", { direction: i.direction, person_id: player?.id, name: player?.name ?? i.name, position: player?.position ?? i.position, overall: player?.overall ?? i.overall, birth_date: player?.birth_date ?? (i.age ? addDays(addYears(ctx.date, -i.age), -120) : null), other_club: i.other_club, fee: i.fee ?? 0, wage: i.wage ?? 0, years: i.years ?? 3, status, date: ctx.date, note });
}
export function completeSquadTransfer(ctx: Ctx, id: string) {
  const t = ctx.get("squad_transfer", id, "Transfer"), cs = clubState(ctx);
  if (t.status !== "approved") throw new UserError("Nur freigegebene Transfers können vollzogen werden.");
  if (t.direction === "in") {
    if (t.fee > cs.transfer_budget) throw new UserError("Das Transferbudget reicht inzwischen nicht mehr aus.");
    const p = addSquadPlayer(ctx, { name: t.name, position: t.position, overall: t.overall, birth_date: t.birth_date, wage: t.wage || undefined, market_value: t.fee || undefined, contract_until: `${+ctx.date.slice(0, 4) + t.years}-06-30` });
    ctx.save("squad_transfer", id, { person_id: p.id });
    ctx.save("club_state", cs.id, { transfer_budget: cs.transfer_budget - t.fee, wage_budget: Math.max(0, cs.wage_budget - t.wage) });
    book(ctx, { account: "club", amount: -t.fee, category: "transfer_in", text: `Verpflichtung ${t.name}`, key: `squadin:${id}`, info: "confirmed" });
  } else {
    ctx.save("person", t.person_id, { role: "former", former_role: "squad", active: 1, left_date: ctx.date, club_id: null });
    ctx.save("club_state", cs.id, { transfer_budget: cs.transfer_budget + Math.round(t.fee * 0.7), wage_budget: cs.wage_budget + (ctx.one("SELECT wage FROM player_profile WHERE career_id=? AND person_id=?", t.person_id)?.wage ?? 0) });
    book(ctx, { account: "club", amount: t.fee, category: "transfer_out", text: `Verkauf ${t.name}`, key: `squadout:${id}`, info: "confirmed" });
  }
  ctx.save("squad_transfer", id, { status: "completed", info_class: "confirmed", date: ctx.date });
  const club = ctx.club()!;
  publish(ctx, { category: "Transfer", info: "confirmed", importance: 2, headline: t.direction === "in" ? `${club.name} verpflichtet ${t.name}` : `${t.name} verlässt ${club.name}`, body: t.direction === "in" ? `${t.name} kommt von ${t.other_club}.${t.fee ? ` Ablöse: ${money(t.fee)}.` : " Der Wechsel ist ablösefrei."}` : `${t.name} schließt sich ${t.other_club} an.${t.fee ? ` Ablöse: ${money(t.fee)}.` : ""}`, persons: [t.name] });
}

/* ───────── Verein ───────── */
export const PROJECTS: Record<string, { label: string; base: number; months: number; effect: string }> = {
  stadium: { label: "Stadion", base: 18_000_000, months: 14, effect: "+12 % Kapazität und höhere Spieltagserlöse" }, training: { label: "Trainingszentrum", base: 6_000_000, months: 8, effect: "Schnellere taktische Eingewöhnung und bessere Stimmung" },
  academy: { label: "Nachwuchsakademie", base: 4_000_000, months: 9, effect: "Mehr und bessere simulierte Nachwuchsspieler" }, scouting: { label: "Scoutingnetzwerk", base: 1_500_000, months: 4, effect: "Genauere Gegneranalysen und Transfervorschläge" },
};
export const projectCost = (kind: string, level: number) => nice(PROJECTS[kind]!.base * 1.75 ** (level - 1));
export function startProject(ctx: Ctx, kind: string) {
  const def = PROJECTS[kind], cs = clubState(ctx);
  if (!def) throw new UserError("Unbekanntes Projekt");
  if (cs[kind] >= 10) throw new UserError("Die höchste Ausbaustufe ist erreicht.");
  if (ctx.one("SELECT id FROM project WHERE career_id=? AND club_id=? AND status='running' AND kind=?", cs.club_id, kind)) throw new UserError("Dieses Projekt läuft bereits.");
  const cost = projectCost(kind, cs[kind]), b = ctx.state().board;
  if (ctx.balance("club") < cost) throw new UserError(`Das Vereinskonto deckt die Kosten von ${money(cost)} nicht.`);
  if (b < 40) throw new UserError("Der Vorstand vertraut dir aktuell zu wenig, um das Projekt zu genehmigen.");
  book(ctx, { account: "club", amount: -cost, category: "project", text: `${def.label}: Ausbau auf Stufe ${cs[kind] + 1}` });
  ctx.add("project", { club_id: cs.club_id, kind, level: cs[kind] + 1, cost, start_date: ctx.date, end_date: addMonths(ctx.date, def.months), status: "running" });
  ctx.decide("Vereinsentwicklung", def.label, `Ausbau auf Stufe ${cs[kind] + 1}`, money(-cost));
}
function dailyProjects(ctx: Ctx) {
  for (const p of ctx.all("SELECT * FROM project WHERE career_id=? AND status='running' AND end_date<=?", ctx.date)) {
    ctx.save("project", p.id, { status: "done" });
    const cs = ctx.one("SELECT * FROM club_state WHERE career_id=? AND club_id=?", p.club_id);
    if (!cs) continue;
    ctx.save("club_state", cs.id, { [p.kind]: p.level, ...(p.kind === "stadium" ? { capacity: nice(cs.capacity * 1.12) } : {}), image: clamp(cs.image + 3, 0, 100) });
    if (p.club_id !== ctx.career.club_id) continue;
    ctx.chronicle("club", `${PROJECTS[p.kind]!.label} ausgebaut`, `Ausbaustufe ${p.level} ist fertiggestellt.`, { info: "simulated" });
    publish(ctx, { category: "Verein", info: "simulated", headline: `${ctx.club()!.name}: ${PROJECTS[p.kind]!.label} eingeweiht`, body: `Nach ${PROJECTS[p.kind]!.months} Monaten Bauzeit ist die Ausbaustufe ${p.level} fertig.` });
    ctx.note("club", `${PROJECTS[p.kind]!.label}: Stufe ${p.level} fertig`, "verein");
  }
}
function monthlyClub(ctx: Ctx) {
  const club = ctx.club(), cs = ctx.one("SELECT * FROM club_state WHERE career_id=? AND club_id=?", ctx.career.club_id);
  if (!club || !cs) return;
  const m = monthOf(ctx.date), o = { account: "club" };
  const list = squad(ctx), staffW = ctx.one("SELECT COALESCE(SUM(s.wage),0) w FROM staff_profile s JOIN person p ON p.id=s.person_id WHERE s.career_id=? AND s.status='active' AND p.active=1", )!.w, wages = (list.reduce((a, p) => a + (p.wage ?? 0), 0) || fairWage(club.level, club.finance) * 24) + staffW + (ctx.contract()?.wage ?? 0);
  // TV-Gelder decken je nach Finanzkraft den Großteil der Personalkosten; der Rest muss erwirtschaftet werden.
  book(ctx, { ...o, amount: fairWage(club.level, club.finance) * 24 * 4.33 * 0.78, category: "tv", text: "TV- und Verbandsgelder", key: `tv:${m}:${club.id}` });
  book(ctx, { ...o, amount: fairWage(club.level, club.finance) * 24 * 4.33 * (0.12 + cs.image / 400), category: "club_sponsor", text: "Vereinssponsoren", key: `clubsponsor:${m}:${club.id}` });
  book(ctx, { ...o, amount: -wages * 4.33, category: "wages", text: `Gehälter Kader und Trainerteam`, key: `wages:${m}:${club.id}` });
  book(ctx, { ...o, amount: -wages * 4.33 * 0.6, category: "wages", text: "Spielbetrieb, Reisen und Verwaltung", key: `ops:${m}:${club.id}` });
  book(ctx, { ...o, amount: -(cs.stadium + cs.training + cs.academy + cs.scouting) * 28_000 * (0.3 + club.finance / 100), category: "upkeep", text: "Betrieb der Infrastruktur", key: `infra:${m}:${club.id}` });
  ctx.metric("club_cash", ctx.balance("club"));
  ctx.metric("club_image", cs.image);
  if (["06", "12"].includes(m.slice(5)) && ctx.rng("youth", m).chance(0.35 + cs.academy * 0.08)) {
    const r = ctx.rng("youthplayer", m), ov = clamp(club.level - 16 + cs.academy + r.int(-3, 4), 48, 78);
    ctx.setFlag("academy_prospect", "1");
    const p = addPerson(ctx, "former", { club_id: null, age: [17, 18], bio: "Akademietalent" });
    ctx.save("person", p.id, { active: 0 });
    ctx.add("squad_transfer", { direction: "in", name: p.name, position: r.pick(POSITIONS), overall: ov, birth_date: p.birth_date, other_club: "Eigene Akademie", fee: 0, wage: nice(fairWage(ov, club.finance) * 0.5), years: 3, status: "approved", date: ctx.date, note: "Vorschlag der Akademie (simuliert). Nur übernehmen, wenn du ihn in EA FC tatsächlich im Kader hast oder rein virtuell führen möchtest.", info_class: "simulated" });
    ctx.note("club", `Akademie schlägt ${p.name} vor (simuliert)`, "kader");
  }
}
export function dailyCoach(ctx: Ctx) {
  if (!ctx.career.club_id) return;
  dailyProjects(ctx); checkPromises(ctx);
  if (weekday(ctx.date) === 1) weeklySquad(ctx);
  if (isMonthEnd(ctx.date)) { monthlyClub(ctx); monthlyBoard(ctx); }
}

/* ───────── Analysen & Empfehlungen (regelbasiert aus echten Daten) ───────── */
export function weaknesses(ctx: Ctx) {
  const ms = ctx.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' ORDER BY date", ctx.season.id), out: { area: string; text: string; severity: number }[] = [];
  if (ms.length < 3) return { matches: ms.length, items: out };
  const avg = (f: (m: Row) => number | null) => { const v = ms.map(f).filter((x): x is number => x != null); return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const ga = avg((m) => m.ga)!, gf = avg((m) => m.gf)!, pos = avg((m) => m.possession), sh = avg((m) => m.shots), osh = avg((m) => m.opp_shots), n1 = (x: number) => x.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  if (ga >= 1.6) out.push({ area: "Defensive", text: `${n1(ga)} Gegentore pro Spiel. Restverteidigung und Strafraumverhalten prüfen.`, severity: ga >= 2.2 ? 3 : 2 });
  if (gf <= 1.1) out.push({ area: "Offensive", text: `Nur ${n1(gf)} Tore pro Spiel. Mehr Besetzung im Strafraum nötig.`, severity: gf <= 0.8 ? 3 : 2 });
  if (sh != null && sh > 0 && gf / sh < 0.09) out.push({ area: "Abschluss", text: `${n1(sh)} Schüsse pro Spiel, aber nur ${n1((gf / sh) * 100)} % führen zum Tor.`, severity: 2 });
  if (osh != null && osh >= 14) out.push({ area: "Gegnerische Chancen", text: `${n1(osh)} zugelassene Schüsse pro Spiel.`, severity: 2 });
  if (pos != null && pos < 45) out.push({ area: "Ballkontrolle", text: `${n1(pos)} % Ballbesitz im Schnitt.`, severity: 1 });
  const h = aggregate(ms.filter((m) => m.venue === "H") as any, "coach"), a = aggregate(ms.filter((m) => m.venue === "A") as any, "coach");
  if (h.apps >= 3 && a.apps >= 3 && h.pointsPerGame - a.pointsPerGame > 1) out.push({ area: "Auswärtsschwäche", text: `${n1(a.pointsPerGame)} Punkte pro Auswärtsspiel gegenüber ${n1(h.pointsPerGame)} zu Hause.`, severity: 2 });
  const last = aggregate(ms.slice(-5) as any, "coach");
  if (ms.length >= 5 && last.pointsPerGame < 1) out.push({ area: "Form", text: `${n1(last.pointsPerGame)} Punkte im Schnitt der letzten fünf Spiele.`, severity: 3 });
  const forms = [...groupBy(ms.filter((m) => m.formation) as any, (m: any) => m.formation)].map(([f, l]) => ({ formation: f, ...aggregate(l as any, "coach") }));
  return { matches: ms.length, items: out.sort((x, y) => y.severity - x.severity), formations: forms.sort((x, y) => y.pointsPerGame - x.pointsPerGame) };
}
export function opponentReport(ctx: Ctx, name: string) {
  const o = ctx.one("SELECT * FROM club WHERE career_id=? AND name=? COLLATE NOCASE", name), own = ctx.club(), cs = ctx.one("SELECT scouting FROM club_state WHERE career_id=? AND club_id=?", ctx.career.club_id);
  const prev = ctx.all("SELECT * FROM match WHERE career_id=? AND status='played' AND opponent=? COLLATE NOCASE ORDER BY date DESC LIMIT 6", name), t = aggregate(prev as any, "coach");
  const diff = o && own ? own.level - o.level : null;
  const counter: Record<string, [string, string]> = {
    Ballbesitz: ["Umschaltspiel", "Mittelfeld verdichten, nach Ballgewinn sofort tief spielen."], Gegenpressing: ["Direktes Spiel", "Erste Pressinglinie mit langen Bällen überspielen, zweite Bälle sichern."], Umschaltspiel: ["Ballbesitz", "Restverteidigung mit drei Spielern absichern, Ballverluste im Zentrum vermeiden."],
    "Tiefer Block": ["Flügelspiel", "Breite schaffen, Geduld zeigen, Standards nutzen."], Flügelspiel: ["Tiefer Block", "Flügel doppeln, Flanken zulassen, Zentrum verteidigen."], "Direktes Spiel": ["Ballbesitz", "Kopfballstarke Innenverteidiger, eigene Ballkontrolle entzieht dem Gegner den Rhythmus."],
  };
  const c = o ? counter[o.philosophy] : undefined;
  return { club: o ?? null, history: prev, record: t, precision: clamp(35 + (cs?.scouting ?? 1) * 8 + prev.length * 5, 0, 97), rating: diff == null ? "Keine Vereinsdaten hinterlegt" : diff >= 5 ? "Klarer Favorit" : diff >= 2 ? "Leichter Favorit" : diff > -2 ? "Duell auf Augenhöhe" : diff > -5 ? "Leichter Außenseiter" : "Klarer Außenseiter", approach: c?.[0] ?? null, advice: c?.[1] ?? "Trage den Gegner unter „Einstellungen → Welt“ ein, um eine Analyse zu erhalten." };
}
export function staffAdvice(ctx: Ctx) {
  const list = squad(ctx), use = squadUsage(ctx), w = weaknesses(ctx), out: { person: Row; text: string; area: string }[] = [];
  const staff = ctx.all("SELECT p.*, s.ability, s.specialty FROM person p JOIN staff_profile s ON s.person_id=p.id WHERE p.career_id=? AND p.role='staff' AND p.active=1"), by = (r: string) => staff.find((s) => s.staff_role === r);
  const say = (r: string, text: string) => { const p = by(r); if (p) out.push({ person: p, text, area: STAFF_LABEL[r]! }); };
  const hot = list.filter((p) => (use.by.get(p.id)?.rating ?? 0) >= 7.2 && (use.by.get(p.id)?.share ?? 1) < 0.45)[0];
  if (hot) say("assistant", `${hot.name} überzeugt mit Note ${use.by.get(hot.id)!.rating.toLocaleString("de-DE", { maximumFractionDigits: 1 })}, spielt aber selten. Ich würde mehr Einsatzzeit geben.`);
  const best = (w as any).formations?.find((f: Row) => f.apps >= 3);
  if (best && !hot) say("assistant", `Im ${best.formation} holen wir ${best.pointsPerGame.toLocaleString("de-DE")} Punkte pro Spiel. Dabei sollten wir bleiben.`);
  const tired = list.filter((p) => use.total >= 450 && (use.by.get(p.id)?.share ?? 0) > 0.92)[0];
  if (tired) say("fitness", `${tired.name} steht bei ${Math.round(use.by.get(tired.id)!.share * 100)} % der möglichen Minuten. Eine Pause senkt das Verletzungsrisiko.`);
  const exp = list.filter((p) => p.contract_until && diffDays(ctx.date, p.contract_until) < 300 && diffDays(ctx.date, p.contract_until) > 0).sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))[0];
  if (exp) say("director", `Der Vertrag von ${exp.name} endet am ${fmtDate(exp.contract_until)}. Wir sollten verlängern oder verkaufen.`);
  const groups = groupBy(list, (p) => POSITION_GROUP[p.position] ?? "MID"), need = ({ GK: 2, DEF: 7, MID: 7, ATT: 4 } as Record<string, number>), short = Object.entries(need).find(([g, n]) => (groups.get(g)?.length ?? 0) < n);
  if (short && list.length) say("scout", `Im Bereich ${{ GK: "Tor", DEF: "Abwehr", MID: "Mittelfeld", ATT: "Angriff" }[short[0]]} haben wir nur ${plural(groups.get(short[0])?.length ?? 0, "Spieler", "Spieler")}. Dort sollten wir den Markt sondieren.`);
  if (w.items[0]) say("analyst", `${w.items[0].area}: ${w.items[0].text}`);
  const gk = list.filter((p) => p.position === "TW").sort((a, b) => (a.birth_date < b.birth_date ? 1 : -1))[0];
  if (gk && ageAt(gk.birth_date, ctx.date) <= 23) say("goalkeeping", `${gk.name} (${ageAt(gk.birth_date, ctx.date)}) entwickelt sich gut. Ein Pokaleinsatz würde helfen.`);
  return out;
}
