import { addDays, addMonths, ageAt, diffDays, fmtDate, isMonthEnd, weekday } from "../../shared/dates.ts";
import { clamp, Ctx, UserError } from "./context.ts";
import { dailyCoach } from "./coach.ts";
import { deliver } from "./chat.ts";
import { hasInsurance, monthEndFinance, refreshMarkets } from "./finance.ts";
import { createInterview, dailyInterviews, previewInterview } from "./interviews.ts";
import { cancelTrip, dailyTrips } from "./web.ts";
import { monthlyMarketDrift } from "./market.ts";
import { hurtOn, hurtSpans } from "./injury.ts";
import { backInTeam, matchdayNote, resultTask } from "./matches.ts";
import { fanPost, publish } from "./media.ts";
import { dailyHonours, nextFinal } from "./honours.ts";
import { birthday, fresh } from "./voices.ts";
import { dailyNational } from "./national.ts";
import { dailyFamous, discuss } from "./social.ts";
import { dailyWorld } from "./world.ts";
import { clearClashes, dailyNear, enjoy, letDown } from "./outings.ts";
import { dailySponsors, monthlySponsorReview, weeklySponsors } from "./sponsors.ts";
import { dailyMoment } from "./moments.ts";
import { dailyStory } from "./story.ts";
import { dailyContracts, weeklyTransfers } from "./transfers.ts";

/** Verarbeitet genau einen Kalendertag. Die Reihenfolge ist fest, damit jeder Lauf mit gleichem Seed identisch ist. */
export function processDay(ctx: Ctx) {
  ctx.setCareer({ game_date: addDays(ctx.date, 1) });
  const d = ctx.date, s = ctx.state();
  dailyContracts(ctx);
  if (s.injury_until && s.injury_until <= d) {
    const since = ctx.isPlayer ? hurtSpans(ctx).findLast((x) => x.until === s.injury_until)?.since : undefined;
    ctx.save("persona_state", s.id, { injury: null, injury_until: null, fitness: clamp(s.fitness + (hasInsurance(ctx, "health") ? 8 : 0), 0, 100) });
    backInTeam(ctx, { since: since ?? d });
  }
  if (s.fitness < 96) ctx.save("persona_state", s.id, { fitness: clamp(s.fitness + 1.35, 0, 96) });
  clearClashes(ctx);
  dailyAppointments(ctx);
  if (weekday(d) === 1) weekly(ctx);
  dailyTrips(ctx);
  dailyHonours(ctx);
  dailyNear(ctx);
  dailyNational(ctx);
  dailyWorld(ctx);
  dailyFamous(ctx);
  if (isMonthEnd(d)) { monthlySponsorReview(ctx); monthlyMarketDrift(ctx); monthEndFinance(ctx); }
  dailySponsors(ctx);
  if (d.endsWith("-01") || !ctx.flag("web_market2")) refreshMarkets(ctx);
  if (!ctx.isPlayer) dailyCoach(ctx);
  dailyMatches(ctx);
  dailyInterviews(ctx);
  dailyStory(ctx);
  dailyMoment(ctx);
}
function weekly(ctx: Ctx) {
  const s = ctx.state(), rng = ctx.rng("weekly", ctx.date);
  ctx.adjust("followers", s.followers * ctx.cfg.followerGrowth * (0.0004 + (s.media - 45) / 60_000 + rng.range(-0.0005, 0.0008)), "Wöchentliche Entwicklung");
  // Extreme Werte pendeln sich langsam ein – Popularität ist nie dauerhaft geschenkt.
  for (const [k, base] of [["media", 50], ["fans", 52], ["morale", 60]] as const) if (Math.abs(s[k] - base) > 12) ctx.adjust(k, (base - s[k]) * 0.035, "Gewöhnungseffekt");
  // Ansehen braucht sportliche Substanz: Es strebt zum Niveau, das Leistung, Verein und jüngste Titel tragen.
  const p = ctx.profile(), club = ctx.club(), titles = ctx.one("SELECT COUNT(*) n FROM award WHERE career_id=? AND date>?", addDays(ctx.date, -1095))!.n;
  const level = clamp((ctx.isPlayer ? ((p?.overall ?? (club?.level ?? 68) - 6) - 52) * 1.75 + (club?.prestige ?? 30) * 0.12 : (club?.prestige ?? 30) * 0.72 + (s.board - 50) * 0.15) + Math.min(24, titles * 4), 4, 96);
  if (Math.abs(s.reputation - level) > 5) ctx.adjust("reputation", (level - s.reputation) * 0.012, "Gewöhnungseffekt");
  for (const p of ctx.people("family", "friend", "agent")) {
    const r = ctx.relation(p.id)!;
    if (diffDays(r.last_contact ?? p.met_date, ctx.date) > 60 && r.sympathy > 40) ctx.relate(p.id, "sympathy", -0.6, "Lange nichts voneinander gehört");
  }
  weeklyTransfers(ctx);
  weeklySponsors(ctx);
  if (rng.chance(0.3) && ctx.club()) discuss(ctx, fanPost(ctx, fresh(ctx, "fans", [`Wer fährt nächste Woche mit? ${ctx.club()!.name} auswärts!`, "Unpopuläre Meinung: Unsere Bank ist besser als ihr Ruf.", "Suche noch ein Ticket fürs nächste Heimspiel.", `${ctx.self().name}: top oder überschätzt? Diskussion ist eröffnet.`, "Montag. Noch fünf Tage bis Fußball.", "Mein Chef weiß jetzt auch, für wen ich bin.", "Bratwurst im Stadion schon wieder teurer. Kauf ich trotzdem.", "Hat jemand den Spielplan bis Saisonende schon durchgerechnet? Frage für mich.", "Heute drei Leute mit unserem Schal in der Bahn gesehen. Wir haben uns nur zugenickt.", "Mein Kind hat „Einwurf“ gesagt, bevor es „Papa“ gesagt hat.", "Dauerkarte verlängert. Urlaub gestrichen. Prioritäten.", "Wer hat eigentlich die Hymne auf der Hochzeit seines Bruders gespielt? Ich. Lief super.", "Kurze Umfrage: Stehplatz oder Sitzplatz?", "Hab das Trikot von 2009 gefunden. Passt. Fast. Nein.", "Kann mir jemand erklären, warum ich bei Einwürfen aufstehe?", "Der Mann am Bierstand kennt meinen Namen. Ist das gut oder schlecht?", "Heute kein Fußball. Hab mit meiner Familie geredet. Nette Leute.", `Meine Oma fragt nach ${ctx.self().name}. Ich hab ihr ein Poster versprochen.`, "Auswärtsfahrt gebucht. Neun Stunden Bus. Vorfreude: riesig. Rücken: nicht.", "Welche Bank im Stadion ist die beste? Falsche Antworten gibt es.", "Kollegin hat „Ist doch nur Fußball“ gesagt. Wir reden jetzt per Mail.", "Mein Hund bellt nur bei Gegentoren. Sehr sensibles Tier.", "Neuer Schal ist da. Der alte bleibt natürlich auch."], rng), "fan", rng).id);
}
function dailyAppointments(ctx: Ctx) {
  const d = ctx.date, me = ctx.self();
  for (const a of ctx.all("SELECT * FROM appointment WHERE career_id=? AND status='planned' AND date<=?", d)) {
    if (a.kind === "sponsor" || a.kind === "privat" || a.kind === "berater") {
      if (diffDays(a.date, d) === 0) ctx.task(a.title, { detail: a.detail ?? "Nimm den Termin im Kalender wahr oder sage ab.", due: addDays(a.date, 3), link: "smartphone", dedupe: `app:${a.id}` });
      else if (diffDays(a.date, d) > 3) { ctx.save("appointment", a.id, { status: "missed" }); ctx.closeTasks(`app:${a.id}`); missed(ctx, a); }
    } else if (a.date < d) ctx.save("appointment", a.id, { status: "done" });
  }
  if (me.birth_date?.slice(5) === d.slice(5)) {
    for (const p of ctx.people("family", "friend")) deliver(ctx, p, birthday(ctx, p, ageAt(me.birth_date, d), ctx.rng("bday", p.id, d)), { options: [{ id: "a", label: "Danke dir!", effects: ["sympathy.p+2", "morale+1"], reply: "🎂" }] });
    ctx.note("birthday", `Du wirst heute ${ageAt(me.birth_date, d)}`, "smartphone");
  }
  // Verpasste Geburtstage und abgelaufene Fristen verschwinden von selbst aus der Aufgabenliste.
  for (const t of ctx.all("SELECT id FROM task WHERE career_id=? AND status='open' AND dedupe LIKE 'bday:%' AND due<?", addDays(d, -4))) ctx.save("task", t.id, { status: "expired" });
  for (const p of ctx.all("SELECT * FROM person WHERE career_id=? AND active=1 AND role IN ('family','friend','teammate','coach','agent') AND substr(birth_date,6)=?", d.slice(5))) ctx.task(`${p.name} hat Geburtstag`, { detail: "Schreib eine kurze Nachricht.", due: addDays(d, 1), link: `smartphone?p=${p.id}`, dedupe: `bday:${p.id}:${d.slice(0, 4)}` });
  // Vierteljährliches Beratergespräch
  const agent = ctx.person("agent");
  if (agent && d.slice(8) === "05" && ["02", "05", "08", "11"].includes(d.slice(5, 7))) ctx.appointment(addDays(d, 6), `Beratergespräch mit ${agent.name}`, "berater", { detail: "Lage, Ziele und Marktwert besprechen.", ref_type: "person", ref_id: agent.id, dedupe: `agent:${d.slice(0, 7)}` });
}
function missed(ctx: Ctx, a: Record<string, any>) {
  if (a.kind === "sponsor") { const d = ctx.one("SELECT * FROM sponsor_deal WHERE career_id=? AND id=?", a.ref_id); if (d?.status === "active") ctx.save("sponsor_deal", d.id, { satisfaction: clamp(d.satisfaction - 14, 0, 100), log: [...d.log, { date: ctx.date, text: `Termin verpasst: ${a.title}` }] }); }
  else if (a.ref_type === "person") { ctx.relate(a.ref_id, "trust", -3, `Termin verpasst: ${a.title}`); if (a.plan) letDown(ctx, a, true); }
}
export function attend(ctx: Ctx, id: string, yes: boolean): string {
  const a = ctx.get("appointment", id, "Termin");
  if (a.status !== "planned") throw new UserError("Der Termin ist bereits abgeschlossen.");
  if (yes && a.date > ctx.date) throw new UserError(`Der Termin findet erst am ${fmtDate(a.date)} statt.`);
  if (a.kind === "reise") { if (yes) throw new UserError("Der Flug geht von allein. Du musst nur den Tag weiterklicken."); return cancelTrip(ctx, a.ref_id); }
  if (yes && a.plan) return enjoy(ctx, a);
  ctx.save("appointment", id, { status: yes ? "done" : "cancelled" });
  ctx.closeTasks(`app:${id}`);
  if (!yes) { if (a.kind === "sponsor") { const d = ctx.get("sponsor_deal", a.ref_id); ctx.save("sponsor_deal", d.id, { satisfaction: clamp(d.satisfaction - 6, 0, 100) }); return "Du hast den Termin abgesagt. Der Sponsor ist nicht begeistert."; } if (a.ref_type === "person") { ctx.relate(a.ref_id, "trust", -1, `Termin abgesagt: ${a.title}`); if (a.plan) letDown(ctx, a, false); } return "Termin abgesagt."; }
  if (a.kind === "sponsor") { const d = ctx.get("sponsor_deal", a.ref_id); ctx.save("sponsor_deal", d.id, { satisfaction: clamp(d.satisfaction + 8, 0, 100), log: [...d.log, { date: ctx.date, text: a.title }] }); ctx.adjust("followers", ctx.state().followers * 0.002, a.title); return "Das Shooting lief professionell. Der Sponsor ist zufrieden."; }
  if (a.kind === "berater") { ctx.relate(a.ref_id, "trust", 4, a.title); ctx.relate(a.ref_id, "respect", 2, a.title); return "Ihr habt Lage, Ziele und nächste Schritte abgestimmt."; }
  if (a.ref_type === "person") ctx.relate(a.ref_id, "sympathy", 4, a.title);
  ctx.adjust("morale", 2, a.title);
  return "Ein guter Termin, der den Kopf frei macht.";
}
function dailyMatches(ctx: Ctx) {
  const next = ctx.one("SELECT * FROM match WHERE career_id=? AND status='planned' AND team='club' AND date>? ORDER BY date LIMIT 1", ctx.date);
  if (next && diffDays(ctx.date, next.date) === 2 && !hurtOn(ctx, next.date)) { // Verletzt gibt es keinen Vorbericht mit dir.
    const first = ctx.flag("first_match_pending"), last = nextFinal(ctx, 2);
    if (last && last.id === next.id) createInterview(ctx, "final", { facts: { opp: next.opponent, comp: last.comp, cup: true }, src: { type: "fixture", id: next.id } });
    else if (first && first === ctx.career.club_id) { createInterview(ctx, "first_match", { facts: { opp: next.opponent, home: next.venue === "H", away: next.venue === "A" } }); ctx.setFlag("first_match_pending", null); }
    else if (next.derby) createInterview(ctx, "derby", { facts: { opp: next.opponent, home: next.venue === "H", away: next.venue === "A", derby: true } });
    else previewInterview(ctx, next);
    if (next.derby) publish(ctx, { category: "Spieltag", info: "planned", importance: 2, headline: `Derbyfieber: ${ctx.club()?.name} trifft auf ${next.opponent}`, body: `In zwei Tagen steht das Derby gegen ${next.opponent} an. In der Stadt gibt es kaum noch ein anderes Thema.` });
  }
  for (const m of ctx.all("SELECT m.* FROM match m WHERE m.career_id=? AND m.status='planned' AND m.date=?", ctx.date)) { resultTask(ctx, m); matchdayNote(ctx, m); }
}
export function advanceTo(ctx: Ctx, target: string): number {
  if (target <= ctx.date) throw new UserError("Das Zieldatum muss in der Zukunft liegen. Zurück geht es über das Kalendersymbol neben dem Datum.");
  if (ctx.date >= ctx.season.end_date) throw new UserError("Die Saison ist zu Ende. Führe zuerst den Saisonwechsel durch.");
  if (target > addMonths(ctx.date, 13)) throw new UserError("Es können höchstens 13 Monate auf einmal übersprungen werden.");
  const end = target > ctx.season.end_date ? ctx.season.end_date : target, start = ctx.date;
  while (ctx.date < end) processDay(ctx);
  if (ctx.date === ctx.season.end_date) { ctx.task("Saisonwechsel durchführen", { detail: "Trage Endplatzierung, Titel und Auszeichnungen ein und starte die neue Saison.", link: "saison", dedupe: `season:${ctx.season.id}` }); ctx.note("season", `Saison ${ctx.season.label} ist beendet`, "saison"); }
  return diffDays(start, ctx.date);
}
export function nextMatchday(ctx: Ctx): string {
  const m = ctx.one("SELECT date FROM match WHERE career_id=? AND status='planned' AND date>? ORDER BY date LIMIT 1", ctx.date);
  if (!m) throw new UserError("Es ist kein kommendes Spiel eingetragen. Plane zuerst eine Begegnung im Matchday Center.");
  return m.date;
}
