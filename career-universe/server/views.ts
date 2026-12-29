import { ownRow } from "../shared/table.ts";
import { claims, nextFinal } from "./engine/honours.ts";
import { schedule } from "./engine/schedule.ts";
import { daysLeft, hurtNow, hurtOn, hurtSpans } from "./engine/injury.ts";
import { openGames, scheduleOf } from "./engine/matches.ts";
import { backView } from "./engine/goback.ts";
import { teamView } from "./engine/team.ts";
import { OUTINGS } from "./data/outings.ts";
import { inMood, outingsFor, remote } from "./engine/outings.ts";
import { abroad, farFrom, homeOf, origin } from "./engine/homes.ts";
import { webView } from "./engine/web.ts";
import { aiState } from "./ai.ts";
import { KITS } from "./data/kits.ts";
import type { Row, Store } from "./db/store.ts";
import { AI_ROLES, INFO_CLASS_LABEL } from "../shared/constants.ts";
import { addDays, addMonths, ageAt, diffDays, monthOf, monthsBetween } from "../shared/dates.ts";
import { REALISM, type RealismConfig } from "../shared/realism.ts";
import { weight } from "../shared/rounds.ts";
import { aggregate, records } from "../shared/stats.ts";
import type { RealismLevel } from "../shared/constants.ts";
import { Ctx, UserError } from "./engine/context.ts";
import * as coach from "./engine/coach.ts";
import { topicsFor } from "./engine/chat.ts";
import { activeAgent, activeDeals, assets, INSURANCES } from "./engine/finance.ts";
import { fairValue, formOf } from "./engine/market.ts";
import { national, nationalScore, windowKey, WINDOWS } from "./engine/national.ts";
import { mapView } from "./engine/places.ts";
import { cityNames, cityOf, travelView } from "./engine/travel.ts";
import { type DrawItem, drawsOf } from "./engine/draws.ts";
import { kindOf, lookFor, type LookSettings, weekGame } from "../shared/looks.ts";
import { cabinet } from "./engine/jerseys.ts";
import { momentCard } from "./engine/moments.ts";
import { sameTitle, seasonReview } from "./engine/season.ts";
import { marketability } from "./engine/sponsors.ts";
import { eligible, monthlyEventChance, storyFacts } from "./engine/story.ts";
import { interestScore, STAGES, transferWindow } from "./engine/transfers.ts";
import { describeEffect } from "./engine/effects.ts";
import { describeCondition, FACTS } from "./story/schema.ts";
import { allTemplates } from "./story/index.ts";

const MATCH = "SELECT m.*, CASE WHEN m.venue_open THEN NULL ELSE m.venue END venue, c.name comp, c.type comp_type, cl.name club_name, cl.short club_short, s.label season FROM match m JOIN competition c ON c.id=m.competition_id JOIN season s ON s.id=m.season_id LEFT JOIN club cl ON cl.id=m.club_id WHERE m.career_id=?";
const clubMini = (c?: Row) => c && { id: c.id, name: c.name, short: c.short, color1: c.color1, color2: c.color2, level: c.level, prestige: c.prestige, finance: c.finance, wage_level: c.wage_level, philosophy: c.philosophy, strategy: c.strategy, needs: c.needs, league_id: c.league_id };
const count = (c: Ctx, sql: string, ...p: any[]) => c.one(sql, ...p)!.n as number;
/** Vereine ohne eigenen Eintrag, etwa Europapokalgegner aus kleineren Ligen, bekommen ihr Wappen aus den Trikotfarben. */
const GUESTS = Object.fromEntries([...KITS].filter(([n]) => n[0] !== "#").map(([n, k]) => [n.toLowerCase(), { short: ((n.split(" ").find((w) => w.length > 3) ?? n).replace(/[^A-Za-zÀ-ž]/g, "").slice(0, 3)).toUpperCase(), color1: k.home.color1, color2: k.home.color2 === k.home.color1 ? k.home.trim : k.home.color2 }]));
const oppClubs = (c: Ctx): Row => ({ ...GUESTS, ...Object.fromEntries(c.all("SELECT name, short, color1, color2 FROM club WHERE career_id=?").map((x) => [x.name.toLowerCase(), { short: x.short, color1: x.color1, color2: x.color2 }])) });
const withClub = (map: Row, l: Row[]): Row[] => l.map((m) => ({ ...m, opp: map[m.opponent.toLowerCase()] ?? null }));

export function listCareers(store: Store): Row[] {
  return store.all("SELECT c.id, c.name, c.mode, c.game_date, c.status, c.updated_at, p.name person, cl.name club, cl.color1, cl.color2, s.label season FROM career c LEFT JOIN person p ON p.id=c.person_id LEFT JOIN club cl ON cl.id=c.club_id LEFT JOIN season s ON s.id=c.season_id ORDER BY c.updated_at DESC")
    .map((c) => ({ ...c, matches: store.one("SELECT (SELECT COALESCE(SUM(apps),0) FROM baseline_stat WHERE career_id=?1) + (SELECT COUNT(*) FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=?1 AND m.status='played' AND m.info_class<>'simulated' AND k.type<>'friendly' AND NOT (m.team='club' AND m.date<=COALESCE((SELECT MAX(until) FROM baseline_stat WHERE career_id=?1),''))) n", c.id)!.n, seasons: store.one("SELECT COUNT(*) n FROM season WHERE career_id=?", c.id)!.n }));
}
/** Kopfzeile, Navigation und Zähler – wird nach jeder Aktion neu geladen. */
/** Ereignis mit Beteiligten und sichtbaren Folgen, gleich für Story-Seite und Fenster. */
const people = (c: Ctx) => Object.fromEntries(c.all("SELECT id,name,role FROM person WHERE career_id=?").map((p) => [p.id, { name: p.name, role: p.role }]));
const eventCard = (e: Row, who: Record<string, Row>): Row => { const cast = Object.entries(e.cast as Record<string, string>), names = Object.fromEntries(cast.map(([k, id]) => [k, who[id]?.name ?? k])); return { ...e, people: cast.map(([k, id]) => ({ key: k, id, ...who[id] })), choices: (e.choices as Row[]).map((x) => ({ label: x.label, ...(e.status === "open" ? { short: (x.effects as string[]).map((s) => describeEffect(s, names)).filter(Boolean), long: x.later.length > 0 || x.next.length > 0 } : {}) })) }; };
const openMoment = (c: Ctx) => { const r = c.one("SELECT * FROM moment WHERE career_id=? AND status IN ('open','later') ORDER BY rowid DESC LIMIT 1"); return r ? momentCard(c, r) : null; };
/** Was sofort als Fenster aufgeht: ungesehene wichtige Meldungen, älteste zuerst. */
function popups(c: Ctx): Row[] {
  const l = c.all("SELECT * FROM alert WHERE career_id=? AND seen=0 AND level=3 ORDER BY date, rowid LIMIT 12"), who = l.some((a) => a.source_type === "event") ? people(c) : {};
  return l.flatMap((a): Row[] => { if (a.source_type !== "event") return [a]; const e = c.one("SELECT * FROM event_instance WHERE career_id=? AND id=?", a.source_id); return e?.status === "open" ? [{ ...a, event: eventCard(e, who) }] : e ? [] : [a]; });
}
function alerts(c: Ctx) {
  return { date: c.date, moment: openMoment(c), list: c.all("SELECT * FROM alert WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 200"), answered: c.all("SELECT * FROM moment WHERE career_id=? AND status='done' ORDER BY date DESC, rowid DESC LIMIT 30").flatMap((r) => { const m = momentCard(c, r); return m ? [{ id: m.id, date: m.date, title: m.title, choice: m.choice }] : []; }) };
}
function nextGame(c: Ctx, id?: string) {
  const m = c.one(`SELECT m.id, m.opponent, m.date, m.venue, m.venue_open, m.round, m.team, m.derby, k.name comp, k.type FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.status='planned' AND m.date>=? ${id ? "AND m.id=?" : ""} ORDER BY m.date LIMIT 1`, c.date, ...(id ? [id] : []));
  return m ? { ...m, missed: !!hurtOn(c, m.date), big: weight(m.comp, m.type, m.round), days: diffDays(c.date, m.date) } : null;
}
/** Auslosungen mit Wappen. Der Hintergrund der Ziehung gehört zum Wettbewerb. */
function draws(c: Ctx, only?: "open") {
  const map = oppClubs(c), type = (n: string) => c.one("SELECT type FROM competition WHERE career_id=? AND name=?", n)?.type ?? "cup", s = c.career.settings?.looks as LookSettings | undefined;
  return drawsOf(c, only).map((d) => ({ id: d.id, competition: d.competition, type: type(d.competition), round: d.round, date: d.date, seen: !!d.seen, look: lookFor({ ...s, mode: "auto" }, kindOf(d.competition, type(d.competition))), items: (d.items as DrawItem[]).map((x) => { const m = x.match_id ? c.one("SELECT id, date, status, gf, ga FROM match WHERE career_id=? AND id=?", x.match_id) : undefined; return { ...x, match_id: m?.id ?? null, date: m?.date ?? null, status: m?.status ?? null, gf: m?.gf ?? null, ga: m?.ga ?? null, opp: map[x.opponent.toLowerCase()] ?? null }; }) }));
}
/** Welcher Hintergrund diese Woche dran ist. */
function look(c: Ctx) {
  const l = c.all("SELECT m.date, m.team, k.name comp, k.type FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.date BETWEEN ? AND ? AND (m.status='planned' OR m.date=?)", c.date, addDays(c.date, 6), c.date), m = weekGame(c.date, l as unknown as { date: string; team: string; comp: string; type: string }[]), kind = m ? kindOf(m.comp, m.type, m.team) : "frei";
  return { kind, value: lookFor(c.career.settings?.looks, kind) };
}
function shell(c: Ctx) {
  const club = c.club(), me = c.self(), h = hurtNow(c);
  return {
    id: c.id, name: c.career.name, mode: c.career.mode, date: c.date, person: { id: me.id, name: me.name }, club: clubMini(club) ?? null, accent: c.career.settings?.accent ?? club?.color1 ?? null, season: { id: c.season.id, label: c.season.label, end: c.season.end_date, over: c.date >= c.season.end_date },
    look: look(c), draw: draws(c, "open").at(-1) ?? null, next: nextGame(c), played: c.one("SELECT id, opponent, gf, ga, pens FROM match WHERE career_id=? AND status='played' AND date=? LIMIT 1", c.date) ?? null, pause: ["vacation", "trip"].includes(schedule(c, c.date, 1)[0]!.kind), popups: popups(c), moment: openMoment(c), claims: claims(c), final: ((f) => (f ? nextGame(c, f.id) : null))(nextFinal(c)), injury: h ? { name: h.name, since: h.since, until: h.until, days: daysLeft(c, h) } : null,
    counts: {
      alerts: count(c, "SELECT COUNT(*) n FROM alert WHERE career_id=? AND seen=0"),
      story: count(c, "SELECT COUNT(*) n FROM event_instance WHERE career_id=? AND status='open'"), news: count(c, "SELECT COUNT(*) n FROM news WHERE career_id=? AND is_read=0"), messages: count(c, "SELECT COUNT(*) n FROM message WHERE career_id=? AND direction='in' AND is_read=0"),
      interviews: count(c, "SELECT COUNT(*) n FROM interview WHERE career_id=? AND status='open'"), offers: count(c, "SELECT COUNT(*) n FROM transfer_offer WHERE career_id=? AND status IN ('open','negotiating','interview','agreed')"), sponsors: count(c, "SELECT COUNT(*) n FROM sponsor_deal WHERE career_id=? AND status='offered'"), tasks: count(c, "SELECT COUNT(*) n FROM task WHERE career_id=? AND status='open'"),
    },
  };
}
function dashboard(c: Ctx) {
  const map = oppClubs(c), p = c.profile(), st = c.state(), contract = c.contract(), a = assets(c), mode = c.career.mode;
  const played = c.all(`${MATCH} AND m.status='played' ORDER BY m.date DESC, m.rowid DESC LIMIT 12`), season = c.all(`${MATCH} AND m.status='played' AND m.season_id=? AND m.team='club' AND c.type<>'friendly' ORDER BY m.date`, c.season.id);
  const base = c.all("SELECT * FROM baseline_stat WHERE career_id=? AND season_label=?", c.season.label), standing = c.all("SELECT s.* FROM standing s WHERE s.career_id=? AND s.season_id=? AND s.competition_id=? ORDER BY s.rank", c.season.id, c.season.league_id);
  const own = standing.indexOf(ownRow(standing as any[], c.club() as any) as any);
  const mvs = c.all("SELECT date, value FROM metric WHERE career_id=? AND name='market_value' ORDER BY date DESC LIMIT 24").reverse();
  return {
    profile: p ? { ...p, age: c.age() } : null, age: c.age(), state: st, contract: contract ? { ...contract, club: c.one("SELECT name FROM club WHERE career_id=? AND id=?", contract.club_id)?.name, months: monthsBetween(c.date, contract.end_date) } : null,
    next: withClub(map, c.all(`${MATCH} AND m.status='planned' AND m.date>=? ORDER BY m.date LIMIT 4`, c.date)).map((m) => ({ ...m, city: cityOf(m) })), overdue: c.all(`${MATCH} AND m.status='planned' AND m.season_id=? AND m.date<? ORDER BY m.date`, c.season.id, c.date), last: withClub(map, played.slice(0, 5)), form: formOf(c),
    formCurve: played.filter((m) => m.rating != null || mode === "coach").slice(0, 12).reverse().map((m) => ({ date: m.date, opponent: m.opponent, rating: m.rating, gf: m.gf, ga: m.ga, points: m.gf > m.ga ? 3 : m.gf === m.ga ? 1 : 0 })),
    totals: aggregate(season as any, mode, base as any), rank: coach.currentRank(c), standing: (own < 0 ? standing.slice(0, 5) : standing.slice(Math.max(0, own - 2), Math.max(5, own + 3))).map((s) => ({ ...s, own: s === standing[own] })), leagueName: c.one("SELECT name FROM competition WHERE career_id=? AND id=?", c.season.league_id)?.name ?? null,
    marketValue: mvs, assets: a, goals: c.career.goals, tasks: c.all("SELECT * FROM task WHERE career_id=? AND status='open' ORDER BY due IS NULL, due, rowid LIMIT 12"), news: c.all("SELECT * FROM news WHERE career_id=? ORDER BY date DESC, importance DESC, rowid DESC LIMIT 6"),
    messages: c.all("SELECT m.id, m.channel, m.text, m.subject, m.date, m.person_id, COALESCE(p.name,m.sender_name) sender FROM message m LEFT JOIN person p ON p.id=m.person_id WHERE m.career_id=? AND m.direction='in' AND m.is_read=0 ORDER BY m.date DESC, m.rowid DESC LIMIT 5"),
    events: c.all("SELECT id,title,category,due,text FROM event_instance WHERE career_id=? AND status='open' ORDER BY due"), appointments: c.all("SELECT * FROM appointment WHERE career_id=? AND status='planned' AND date>=? ORDER BY date LIMIT 6", addDays(c.date, -3)),
    coach: mode === "coach" && c.career.club_id ? coachSummary(c) : null,
  };
}
const coachSummary = (c: Ctx) => { const cs = coach.clubState(c), l = coach.squad(c); return { state: cs, cash: c.balance("club"), risk: coach.boardRisk(c), squad: l.length, morale: l.length ? Math.round(l.reduce((s, p) => s + p.morale, 0) / l.length) : null, unhappy: l.filter((p) => p.morale < 35).length, injured: l.filter((p) => p.injury_until && p.injury_until > c.date).length, objectives: c.all("SELECT * FROM objective WHERE career_id=? AND season_id=? ORDER BY weight DESC", c.season.id).map((o) => ({ ...o, progress: coach.objectiveProgress(c, o) })), advice: coach.staffAdvice(c).slice(0, 3).map((a) => ({ area: a.area, text: a.text, name: a.person.name })) }; };

function matchday(c: Ctx) {
  const map = oppClubs(c), ms = withClub(map, c.all(`${MATCH} AND m.season_id=? ORDER BY m.date DESC, m.rowid DESC`, c.season.id));
  const lineups = c.all("SELECT mp.*, p.name, m.id mid FROM match_player mp JOIN match m ON m.id=mp.match_id JOIN person p ON p.id=mp.person_id WHERE mp.career_id=? AND m.season_id=?", c.season.id);
  const last = c.one("SELECT m.id FROM match m WHERE m.career_id=? AND m.status='played' AND EXISTS(SELECT 1 FROM match_player x WHERE x.match_id=m.id) ORDER BY m.date DESC LIMIT 1");
  const effects = c.all("SELECT e.source_id, e.target, e.delta, e.reason, p.name FROM effect_log e LEFT JOIN person p ON p.id=e.person_id WHERE e.career_id=? AND e.source_type='match'");
  const money = c.all("SELECT source_id, amount, description FROM txn WHERE career_id=? AND source_type='match' AND reversed=0 AND account='personal'");
  return {
    matches: ms.map((m) => ({ ...m, lineup: lineups.filter((l) => l.mid === m.id), effects: effects.filter((e) => e.source_id === m.id && e.target !== "playerMorale"), money: money.filter((t) => t.source_id === m.id) })),
    // Frühere Saisons: ansehen, Ergebnisse nachtragen, Trikots dazuholen. plan ist der echte Spielplan, soweit einer hinterlegt ist.
    seasons: c.all("SELECT s.*, cl.name club FROM season s LEFT JOIN club cl ON cl.id=s.club_id WHERE s.career_id=? ORDER BY s.start_date DESC").map((s) => { const now = s.id === c.season.id, plan = scheduleOf(c, s), open = plan ? openGames(c, s, plan) : []; return { id: s.id, label: s.label, start: s.start_date, end: s.end_date, club: now ? (c.club()?.name ?? null) : s.club, now, plan: open.length ? { games: open.length, loose: open.filter((g) => g.loose).length } : null, matches: now ? [] : withClub(map, c.all(`${MATCH} AND m.season_id=? ORDER BY m.date DESC, m.rowid DESC`, s.id)).map((m) => ({ ...m, lineup: [], effects: [], money: [] })) }; }),
    competitions: c.all("SELECT id,name,type FROM competition WHERE career_id=? ORDER BY type='league' DESC, name"), league: c.one("SELECT id,name FROM competition WHERE career_id=? AND id=?", c.season.league_id) ?? null,
    clubs: c.all("SELECT name, league_id FROM club WHERE career_id=? ORDER BY name"), standing: c.all("SELECT * FROM standing WHERE career_id=? AND season_id=? AND competition_id=? ORDER BY rank", c.season.id, c.season.league_id), season: { label: c.season.label, start: c.season.start_date, end: c.season.end_date }, date: c.date,
    squad: c.isPlayer ? [] : coach.squad(c).map((p) => ({ id: p.id, name: p.name, position: p.position, overall: p.overall, injury_until: p.injury_until })), lastLineup: last ? c.all("SELECT person_id, started, minutes, slot FROM match_player WHERE career_id=? AND match_id=?", last.id) : [],
    tactics: c.isPlayer ? [] : c.all("SELECT id,name,formation,main FROM tactic WHERE career_id=? ORDER BY main DESC"), national: national(c)?.country ?? null, contract: c.contract() ?? null, hurt: hurtSpans(c), draws: draws(c), cities: cityNames,
  };
}
function statistics(c: Ctx) {
  const ms = c.all(`${MATCH} AND m.status='played' AND m.info_class<>'simulated' ORDER BY m.date`);
  return {
    matches: ms.map((m) => ({ id: m.id, date: m.date, status: m.status, team: m.team, opponent: m.opponent, venue: m.venue, gf: m.gf, ga: m.ga, pens: m.pens, minutes: m.minutes, goals: m.goals, assists: m.assists, rating: m.rating, yellow: m.yellow, red: m.red, motm: m.motm, comp: m.comp, comp_type: m.comp_type, club: m.club_name, season: m.season, possession: m.possession, shots: m.shots, opp_shots: m.opp_shots, xg: m.xg, opp_xg: m.opp_xg, table_rank: m.table_rank, formation: m.formation })),
    baseline: c.all("SELECT * FROM baseline_stat WHERE career_id=? ORDER BY season_label"), seasons: c.all("SELECT s.*, cl.name club FROM season s LEFT JOIN club cl ON cl.id=s.club_id WHERE s.career_id=? ORDER BY s.start_date").map(({ review: _r, ...s }) => s), awards: c.all("SELECT a.*, s.label season FROM award a LEFT JOIN season s ON s.id=a.season_id WHERE a.career_id=? ORDER BY a.date DESC"),
    metrics: Object.fromEntries(["market_value", "wage", "overall", "followers", "reputation", "fans", "net_worth", "board", "club_cash", "club_image"].map((n) => [n, c.all("SELECT date, value FROM metric WHERE career_id=? AND name=? ORDER BY date", n)])),
    earnings: c.all("SELECT substr(date,1,4) year, category, SUM(amount) amount FROM txn WHERE career_id=? AND account='personal' AND amount>0 AND reversed=0 AND category NOT IN ('start','property','vehicle','business_buy','storno','travel') GROUP BY 1,2 ORDER BY 1"),
    records: records(ms as any, c.career.mode), squad: c.isPlayer ? [] : squadRows(c), current: c.season.label, national: national(c) ?? null,
  };
}
function transfers(c: Ctx) {
  const pre = { form: formOf(c, 8), own: c.club(), contract: c.contract(), profile: c.profile(), rep: c.state().reputation }, agent = activeAgent(c);
  const offers = c.all("SELECT * FROM transfer_offer WHERE career_id=? ORDER BY CASE WHEN status IN ('open','negotiating','interview','agreed') THEN 0 ELSE 1 END, date DESC, rowid DESC LIMIT 60");
  const cand = c.all("SELECT p.id person_id, p.name, p.bio, a.*, r.trust, r.loyalty rel_loyalty, r.respect FROM agent_profile a JOIN person p ON p.id=a.person_id LEFT JOIN relationship r ON r.person_id=p.id WHERE a.career_id=? ORDER BY a.status='active' DESC, a.rowid");
  const p = c.profile();
  return {
    window: transferWindow(c.date), date: c.date, stages: Object.fromEntries(Object.entries(STAGES).map(([k, v]) => [k, v.label])),
    interest: c.all("SELECT t.*, cl.name, cl.short, cl.color1, cl.color2, cl.level, cl.prestige, cl.finance, cl.strategy, cl.philosophy, l.name league FROM transfer_interest t JOIN club cl ON cl.id=t.club_id LEFT JOIN competition l ON l.id=cl.league_id WHERE t.career_id=? ORDER BY t.stage='cold', t.score DESC"),
    offers: offers.map(({ limit: _l, ...o }) => ({ ...o, club: clubMini(c.one("SELECT * FROM club WHERE career_id=? AND id=?", o.club_id)), rounds: c.all("SELECT * FROM negotiation_round WHERE career_id=? AND offer_id=? ORDER BY rowid", o.id), feedback: c.one("SELECT choice FROM decision WHERE career_id=? AND area='Berater' AND ref_id=?", o.id)?.choice ?? null, interview: c.one("SELECT id,status FROM interview WHERE career_id=? AND offer_id=?", o.id) ?? null })),
    clubs: c.all("SELECT cl.*, l.name league FROM club cl LEFT JOIN competition l ON l.id=cl.league_id WHERE cl.career_id=? ORDER BY cl.prestige DESC").map((x) => ({ ...clubMini(x), league: x.league, ...(x.id === c.career.club_id ? { score: null, reasons: [] } : interestScore(c, x, pre)) })),
    agent: agent ? { ...agent, ...c.relation(agent.id) } : null, agents: cand, contract: pre.contract ?? null, contracts: c.all("SELECT k.*, cl.name club FROM contract k LEFT JOIN club cl ON cl.id=k.club_id WHERE k.career_id=? ORDER BY k.start_date DESC, k.rowid DESC"),
    fair: p?.overall ? fairValue({ overall: p.overall, age: c.age(), position: p.position }) : null, profile: p ?? null, parent: c.career.parent_club_id ?? null, club: clubMini(c.club()) ?? null,
  };
}
function storyView(c: Ctx) {
  const who = people(c), ev = c.all("SELECT * FROM event_instance WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 300").map((e) => eventCard(e, who));
  const facts = storyFacts(c), tpl = allTemplates(c), can = new Set(eligible(c, facts).map((t) => t.id));
  return {
    open: ev.filter((e) => e.status === "open"), history: ev.filter((e) => e.status !== "open"), decisions: c.all("SELECT * FROM decision WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 200"),
    planned: c.all("SELECT due, kind FROM scheduled WHERE career_id=? AND status='open' ORDER BY due").length, chance: monthlyEventChance(c), eligible: can.size,
    templates: tpl.filter((t) => t.mode === "both" || t.mode === c.career.mode).map((t) => ({ id: t.id, title: t.title.replace(/\{\w+\}/g, "…"), category: t.category, conditions: t.conditions.map(describeCondition), chainOnly: t.chainOnly, rare: t.rare, possible: can.has(t.id), choices: t.choices.length, follow: t.choices.some((x) => x.next.length > 0) })), total: tpl.length,
    custom: c.all("SELECT * FROM custom_template WHERE career_id=? ORDER BY rowid DESC").map((t) => ({ id: t.id, template_id: t.template_id, active: t.active, title: t.data.title, category: t.data.category })), facts, factLabels: FACTS,
  };
}
const newsView = (c: Ctx) => ({ news: c.all("SELECT * FROM news WHERE career_id=? ORDER BY date DESC, importance DESC, rowid DESC LIMIT 400") });
/** Die neuesten Beiträge und dazu alle eigenen samt Kommentaren, egal wie alt. */
function feedPosts(c: Ctx) {
  const l = c.all("SELECT rowid n, * FROM social_post WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 900"), have = new Set(l.map((p) => p.id)), clubs = new Map(c.all("SELECT id, short, color1, color2 FROM club WHERE career_id=?").map(({ id, ...k }) => [id, k]));
  if (l.length === 900) l.push(...c.all("WITH own AS MATERIALIZED (SELECT id FROM social_post WHERE career_id=?1 AND own_post=1 AND parent_id IS NULL) SELECT rowid n, * FROM social_post WHERE career_id=?1 AND (id IN own OR parent_id IN own) ORDER BY date DESC, rowid DESC").filter((p) => !have.has(p.id)));
  return l.map(({ n: _n, ...p }) => ({ ...p, ...(p.club_id ? clubs.get(p.club_id) : null) }));
}
function phone(c: Ctx) {
  const people = c.all("SELECT p.id, p.name, p.role, p.staff_role, p.bio, p.home, p.birth_date, p.active, p.club_id, r.trust, r.sympathy FROM person p LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.role<>'self' AND (p.active=1 OR EXISTS(SELECT 1 FROM message m WHERE m.person_id=p.id))");
  const msgs = c.all("SELECT * FROM message WHERE career_id=? ORDER BY date, rowid");
  const own = c.self(), back = abroad(c);
  return {
    me: { name: own.name }, date: c.date, outings: OUTINGS.map(({ joy: _j, ask: _a, only: _o, not: _n, tired: _t, ...o }) => ({ ...o, remote: remote(o.id) })), people: people.map(({ bio, birth_date, home, ...p }) => { const who = { ...p, bio, birth_date, home }, can = p.active && inMood(p) ? outingsFor(who, null, c.date, back).map((o) => o.id) : []; return { ...p, topics: p.active && p.role !== "rival" ? topicsFor(c, p) : [], outings: can, far: farFrom(c, who), dates: c.all("SELECT id, date, title, plan FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status='planned' ORDER BY date", p.id) }; }), chats: msgs.filter((m) => m.channel === "chat").slice(-1500), emails: msgs.filter((m) => m.channel === "email").slice(-200).reverse(),
    plan: schedule(c, c.date, 80), posts: feedPosts(c), followers: c.state().followers, followersHistory: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='followers' ORDER BY date"), deals: activeDeals(c),
    appointments: c.all("SELECT * FROM appointment WHERE career_id=? ORDER BY date"), matches: c.all(`${MATCH} AND m.season_id=? ORDER BY m.date`, c.season.id).map((m) => ({ id: m.id, date: m.date, opponent: m.opponent, venue: m.venue, status: m.status, gf: m.gf, ga: m.ga, comp: m.comp })), tasks: c.all("SELECT * FROM task WHERE career_id=? ORDER BY status='open' DESC, due IS NULL, due, rowid DESC LIMIT 60"),
    bank: { balance: c.balance(), txns: c.all("SELECT * FROM txn WHERE career_id=? AND account='personal' ORDER BY date DESC, rowid DESC LIMIT 60"), history: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='cash' ORDER BY date"), monthly: obligations(c) },
  };
}
function interviews(c: Ctx) {
  return { interviews: c.all("SELECT i.*, p.name host, p.outlet FROM interview i LEFT JOIN person p ON p.id=i.person_id WHERE i.career_id=? ORDER BY i.status='open' DESC, i.date DESC, i.rowid DESC LIMIT 150").map((i) => ({ ...i, questions: c.all("SELECT * FROM interview_question WHERE career_id=? AND interview_id=? ORDER BY ord", i.id).map((q) => ({ ...q, options: q.options.map((o: Row) => ({ tone: o.tone, text: o.text })) })), effects: c.all("SELECT e.target, e.delta, p.name FROM effect_log e LEFT JOIN person p ON p.id=e.person_id WHERE e.career_id=? AND e.source_type='interview' AND e.source_id=?", i.id) })) };
}
function obligations(c: Ctx) {
  const out: Row[] = [];
  const k = c.contract(), ag = activeAgent(c), gross = k ? Math.round(k.wage * 4.33) : 0;
  if (gross) out.push({ name: "Gehalt (brutto, Ø Monat)", amount: gross, category: "salary" }, { name: `Steuern (${c.cfg.taxRatePct} %)`, amount: -Math.round((gross * c.cfg.taxRatePct) / 100), category: "tax" });
  if (gross && ag) out.push({ name: `Beraterprovision ${ag.name}`, amount: -Math.round((gross * ag.commission) / 100), category: "agent_fee" });
  for (const d of activeDeals(c)) out.push({ name: `Sponsoring ${d.name}`, amount: d.monthly, category: "sponsor", until: d.end_date });
  for (const p of c.all("SELECT * FROM property WHERE career_id=? AND status IN ('owned','rented')")) out.push({ name: p.status === "rented" ? `Miete ${p.name}` : `Unterhalt ${p.name}`, amount: -(p.status === "rented" ? p.rent : p.upkeep), category: p.status === "rented" ? "rent" : "upkeep" });
  for (const v of c.all("SELECT * FROM vehicle WHERE career_id=? AND status IN ('owned','rented')")) out.push({ name: `${v.status === "rented" ? "Leasing & Unterhalt" : "Unterhalt"} ${v.name}`, amount: -(v.upkeep + (v.status === "rented" ? v.rent : 0)), category: "vehicle" });
  for (const o of c.all("SELECT * FROM obligation WHERE career_id=? AND active=1")) out.push({ name: o.name, amount: -o.amount, category: o.category, until: o.end_date });
  return out;
}
function finance(c: Ctx) {
  return {
    assets: assets(c), obligations: obligations(c), txns: c.all("SELECT * FROM txn WHERE career_id=? AND account='personal' ORDER BY date DESC, rowid DESC LIMIT 1500"),
    monthly: c.all("SELECT substr(date,1,7) month, SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) income, SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END) expense FROM txn WHERE career_id=? AND account='personal' AND category NOT IN ('start') GROUP BY 1 ORDER BY 1"),
    byCategory: c.all("SELECT substr(date,1,4) year, category, SUM(amount) amount FROM txn WHERE career_id=? AND account='personal' GROUP BY 1,2 ORDER BY 1,3 DESC"), netWorth: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='net_worth' ORDER BY date"), cash: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='cash' ORDER BY date"),
    insurances: Object.entries(INSURANCES).map(([kind, d]) => ({ kind, name: d.name, text: d.text, amount: d.amount(c.contract()?.wage ?? 0), active: !!c.one("SELECT id FROM obligation WHERE career_id=? AND ref_type='insurance' AND ref_id=? AND active=1", kind) })), businesses: c.all("SELECT * FROM business WHERE career_id=? ORDER BY status='owned' DESC, price"), tax: c.cfg.taxRatePct, contract: c.contract() ?? null,
  };
}
const lifestyle = (c: Ctx) => ({ balance: c.balance(), costPct: c.cfg.purchaseCostPct, properties: c.all("SELECT * FROM property WHERE career_id=? AND status IN ('market','owned','rented') ORDER BY price"), vehicles: c.all("SELECT * FROM vehicle WHERE career_id=? AND status IN ('market','owned','rented') ORDER BY price"), history: c.all("SELECT * FROM decision WHERE career_id=? AND area='Lifestyle' ORDER BY date DESC, rowid DESC LIMIT 30") });
function sponsors(c: Ctx) {
  const l = c.all("SELECT d.*, s.name, s.industry, s.tier, s.values_text FROM sponsor_deal d JOIN sponsor s ON s.id=d.sponsor_id WHERE d.career_id=? ORDER BY d.offered DESC, d.rowid DESC").map(({ limit_monthly: _l, ...d }) => ({ ...d, posts: d.status === "active" ? count(c, "SELECT COUNT(*) n FROM social_post WHERE career_id=? AND deal_id=? AND substr(date,1,7)=?", d.id, monthOf(c.date)) : 0 }));
  return { deals: l, marketability: Math.round(marketability(c)), wageMonth: Math.round((c.contract()?.wage ?? 0) * 4.33), capPct: c.cfg.sponsorMaxWageSharePct, industries: c.all("SELECT name,industry,tier,values_text FROM sponsor WHERE career_id=? ORDER BY tier DESC, name"), earned: c.one("SELECT COALESCE(SUM(amount),0) s FROM txn WHERE career_id=? AND category='sponsor' AND amount>0 AND account='personal'")!.s };
}
function relationships(c: Ctx) {
  const people = c.all("SELECT p.*, r.trust, r.sympathy, r.respect, r.loyalty, r.last_contact, cl.name club FROM person p LEFT JOIN relationship r ON r.person_id=p.id LEFT JOIN club cl ON cl.id=p.club_id WHERE p.career_id=? AND p.role<>'self' AND p.id NOT IN (SELECT person_id FROM agent_profile WHERE career_id=p.career_id AND status='candidate') AND NOT (p.role='former' AND p.bio='Akademietalent') ORDER BY p.active DESC, p.role, p.name");
  const mem = c.all("SELECT * FROM memory WHERE career_id=? ORDER BY date DESC, rowid DESC"), eff = c.all("SELECT person_id, date, target, delta, reason FROM effect_log WHERE career_id=? AND person_id IS NOT NULL ORDER BY date DESC, rowid DESC LIMIT 2500");
  return { state: c.state(), log: c.all("SELECT date,target,delta,reason FROM effect_log WHERE career_id=? AND person_id IS NULL AND reason<>'Gewöhnungseffekt' AND reason<>'Wöchentliche Entwicklung' ORDER BY date DESC, rowid DESC LIMIT 120"), people: people.map((p) => ({ ...p, lives: homeOf(c, p), age: p.birth_date ? ageAt(p.birth_date, c.date) : null, years: Math.floor(diffDays(p.met_date, c.date) / 36.5) / 10, memories: mem.filter((m) => m.person_id === p.id).slice(0, 12), effects: eff.filter((e) => e.person_id === p.id).slice(0, 15) })), date: c.date };
}
function nationalView(c: Ctx) {
  const n = national(c);
  if (!n) return { country: null };
  const ms = c.all(`${MATCH} AND m.team='national' ORDER BY m.date DESC`), t = aggregate(ms as any, "player");
  return { ...n, coach: c.one("SELECT p.id,p.name,r.trust,r.respect,r.sympathy FROM person p LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.id=?", n.coach_person_id), score: nationalScore(c), totals: { ...t, caps: t.apps + n.caps_before, allGoals: t.goals + n.goals_before }, matches: ms, callups: c.all("SELECT * FROM callup WHERE career_id=? ORDER BY window DESC"), tournaments: c.all("SELECT * FROM tournament WHERE career_id=? ORDER BY year DESC"), window: windowKey(c.date), windows: WINDOWS, date: c.date };
}
function chronicle(c: Ctx) {
  const ms = c.all(`${MATCH} AND m.status='played' AND m.info_class<>'simulated' ORDER BY m.date`), base = c.all("SELECT * FROM baseline_stat WHERE career_id=?");
  return { entries: c.all("SELECT k.*, s.label season FROM chronicle k LEFT JOIN season s ON s.id=k.season_id WHERE k.career_id=? ORDER BY k.date DESC, k.rowid DESC"), awards: c.all("SELECT a.*, s.label season FROM award a LEFT JOIN season s ON s.id=a.season_id WHERE a.career_id=? ORDER BY a.date DESC"), seasons: c.all("SELECT s.*, cl.name club, cl.color1 FROM season s LEFT JOIN club cl ON cl.id=s.club_id WHERE s.career_id=? ORDER BY s.start_date DESC"), records: records(ms as any, c.career.mode), totals: aggregate(ms.filter((m) => m.team === "club" && m.comp_type !== "friendly") as any, c.career.mode, base as any), hall: hall(c) };
}
/** Hall of Fame: nur belegbare Meilensteine, jeder mit nachvollziehbarer Bedingung. */
function hall(c: Ctx) {
  const t = aggregate(c.all("SELECT * FROM match WHERE career_id=? AND status='played' AND info_class<>'simulated' AND team='club' AND competition_id NOT IN (SELECT id FROM competition WHERE type='friendly')") as any, c.career.mode, c.all("SELECT * FROM baseline_stat WHERE career_id=?") as any), n = national(c), titles = count(c, "SELECT COUNT(*) n FROM award WHERE career_id=? AND kind='title'"), pers = count(c, "SELECT COUNT(*) n FROM award WHERE career_id=? AND kind='personal'"), caps = (n?.caps_before ?? 0) + count(c, "SELECT COUNT(*) n FROM match WHERE career_id=? AND status='played' AND team='national' AND minutes>0"), seasons = count(c, "SELECT COUNT(*) n FROM season WHERE career_id=? AND status='closed'"), a = assets(c);
  const rows: [string, string, number, number][] = [["Erster Titel", "Gewinne einen Titel", titles, 1], ["Titelsammler", "Gewinne fünf Titel", titles, 5], ["Ausgezeichnet", "Drei persönliche Auszeichnungen", pers, 3], ["Jahrzehnt", "Schließe zehn Saisons ab", seasons, 10], ["Konstant", "Schließe drei Saisons ab", seasons, 3], ["Finanzielle Freiheit", "Gesamtvermögen von 10 Mio. €", a.total, 10_000_000]];
  if (c.isPlayer) rows.push(["Hunderter-Klub", "100 Pflichtspiele", t.apps, 100], ["Torjäger", "100 Karrieretore", t.goals, 100], ["Vorbereiter", "50 Vorlagen", t.assists, 50], ["Nationalspieler", "Ein Länderspiel", caps, 1], ["Säule des Landes", "50 Länderspiele", caps, 50]);
  else rows.push(["Seitenlinien-Hunderter", "100 Spiele als Cheftrainer", t.apps, 100], ["Gewinnertyp", "100 Siege", t.wins, 100], ["Vereinsbauer", "Fünf abgeschlossene Vereinsprojekte", count(c, "SELECT COUNT(*) n FROM project WHERE career_id=? AND status='done'"), 5]);
  return rows.map(([title, text, value, target]) => ({ title, text, value: Math.max(0, value), target, done: value >= target }));
}
function seasonView(c: Ctx) {
  const lg = c.season.league_id && c.one("SELECT * FROM competition WHERE career_id=? AND id=?", c.season.league_id);
  return { season: c.season, preview: seasonReview(c, { ...c.season, final_rank: c.season.final_rank ?? coach.currentRank(c) }), rank: coach.currentRank(c), over: c.date >= c.season.end_date, date: c.date, league: lg || null, nextStart: addDays(c.season.end_date, 1), leagues: c.all("SELECT id,name,tier,country FROM competition WHERE career_id=? AND type='league' ORDER BY country, tier, name"), open: count(c, "SELECT COUNT(*) n FROM match WHERE career_id=? AND season_id=? AND status='planned'", c.season.id), titles: c.all("SELECT name FROM competition WHERE career_id=? AND type IN ('league','cup','continental') AND (country IS NULL OR country='' OR country=? OR type='continental') ORDER BY type='league' DESC, type, name", (lg && lg.country) || '').map((x) => x.name).filter((n) => !sameTitle(c, n, c.season.id)), awards: c.all("SELECT * FROM award WHERE career_id=? AND season_id=?", c.season.id), past: c.all("SELECT s.*, cl.name club FROM season s LEFT JOIN club cl ON cl.id=s.club_id WHERE s.career_id=? AND s.status='closed' ORDER BY s.start_date DESC") };
}
const squadRows = (c: Ctx): Row[] => { const u = coach.squadUsage(c); return coach.squad(c).map((p) => ({ ...p, age: p.birth_date ? ageAt(p.birth_date, c.date) : null, usage: u.by.get(p.id) ?? null })); };
function squadView(c: Ctx) {
  if (c.isPlayer || !c.career.club_id) return { squad: [], none: true };
  const rows = squadRows(c), eff = c.all("SELECT person_id,date,delta,reason,target FROM effect_log WHERE career_id=? AND person_id IS NOT NULL ORDER BY date DESC, rowid DESC LIMIT 1500"), mem = c.all("SELECT * FROM memory WHERE career_id=? ORDER BY date DESC");
  return { squad: rows.map((p) => ({ ...p, log: eff.filter((e) => e.person_id === p.id).slice(0, 10), memories: mem.filter((m) => m.person_id === p.id).slice(0, 6) })), promises: c.all("SELECT pr.*, p.name FROM promise pr JOIN person p ON p.id=pr.person_id WHERE pr.career_id=? ORDER BY pr.status='open' DESC, pr.due DESC LIMIT 60").map((p) => ({ ...p, now: coach.promiseShare(c, p) })), transfers: c.all("SELECT * FROM squad_transfer WHERE career_id=? ORDER BY status='approved' DESC, date DESC, rowid DESC LIMIT 60"), state: coach.clubState(c), wages: rows.reduce((s, p) => s + (p.wage ?? 0), 0), date: c.date, conflicts: rows.filter((p) => p.morale < 35 || (p.trust ?? 50) < 30).map((p) => ({ id: p.id, name: p.name, morale: p.morale, trust: p.trust, reason: eff.find((e) => e.person_id === p.id && e.delta < 0)?.reason ?? "Allgemeine Unzufriedenheit" })), expiring: rows.filter((p) => p.contract_until && p.contract_until < addMonths(c.date, 12)).map((p) => ({ id: p.id, name: p.name, until: p.contract_until })) };
}
function board(c: Ctx) {
  if (c.isPlayer || !c.career.club_id) return { none: true };
  return { ...coachSummary(c), board: c.state().board, person: c.person("board") ?? null, director: c.one("SELECT * FROM person WHERE career_id=? AND role='staff' AND staff_role='director' AND active=1") ?? null, history: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='board' ORDER BY date"), log: c.all("SELECT date,delta,reason FROM effect_log WHERE career_id=? AND target='board' ORDER BY date DESC, rowid DESC LIMIT 25"), contract: c.contract() ?? null, ultimatum: c.flag("ultimatum") ?? null, talks: c.all("SELECT * FROM decision WHERE career_id=? AND area='Vorstand' ORDER BY date DESC, rowid DESC LIMIT 15"), date: c.date };
}
function clubView(c: Ctx) {
  if (c.isPlayer || !c.career.club_id) return { none: true };
  const cs = coach.clubState(c);
  return { state: cs, club: clubMini(c.club()), cash: c.balance("club"), projects: c.all("SELECT * FROM project WHERE career_id=? AND club_id=? ORDER BY start_date DESC", c.career.club_id), options: Object.entries(coach.PROJECTS).map(([kind, p]) => ({ kind, ...p, level: cs[kind], cost: coach.projectCost(kind, cs[kind]) })), cashHistory: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='club_cash' ORDER BY date"), imageHistory: c.all("SELECT date,value FROM metric WHERE career_id=? AND name='club_image' ORDER BY date"), txns: c.all("SELECT * FROM txn WHERE career_id=? AND account='club' ORDER BY date DESC, rowid DESC LIMIT 120"), staff: c.all("SELECT p.*, s.ability, s.teaching, s.analysis, s.motivation, s.wage, s.specialty, r.trust, r.respect FROM person p JOIN staff_profile s ON s.person_id=p.id LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.role='staff' AND p.active=1 ORDER BY p.rowid"), advice: coach.staffAdvice(c).map((a) => ({ area: a.area, text: a.text, name: a.person.name, staff_id: a.person.id })) };
}
function tactics(c: Ctx) {
  if (c.isPlayer) return { none: true };
  const next = c.all(`${MATCH} AND m.status='planned' AND m.date>=? ORDER BY m.date LIMIT 5`, c.date);
  const l = coach.squad(c);
  return { tactics: c.all("SELECT * FROM tactic WHERE career_id=? ORDER BY main DESC, rowid"), weaknesses: coach.weaknesses(c), next: next.map((m) => ({ ...m, report: coach.opponentReport(c, m.opponent), plan: c.one("SELECT * FROM match_plan WHERE career_id=? AND match_id=?", m.id) ?? null })), squad: l.map((p) => ({ id: p.id, name: p.name, position: p.position, overall: p.overall, injury_until: p.injury_until })), clubs: c.all("SELECT name FROM club WHERE career_id=? ORDER BY name").map((x) => x.name), advice: coach.staffAdvice(c).filter((a) => ["assistant", "analyst"].includes(a.person.staff_role)).map((a) => ({ area: a.area, text: a.text, name: a.person.name })), development: c.all("SELECT s.label season, m.formation, COUNT(*) n, SUM(m.gf>m.ga) w, SUM(m.gf=m.ga) d, SUM(m.gf) gf, SUM(m.ga) ga FROM match m JOIN season s ON s.id=m.season_id WHERE m.career_id=? AND m.status='played' AND m.formation IS NOT NULL GROUP BY 1,2 ORDER BY 1 DESC, 3 DESC") };
}
function saves(c: Ctx) {
  return { checkpoints: c.store.all("SELECT id,name,kind,game_date,created_at,bytes FROM checkpoint WHERE career_id=? ORDER BY created_at DESC, rowid DESC", c.id), actions: c.store.all("SELECT id,created_at,date_before,date_after,command,label,(SELECT COUNT(*) FROM change_log l WHERE l.career_id=a.career_id AND l.action_id=a.id) changes FROM action a WHERE career_id=? AND command<>'time.keep' ORDER BY id DESC LIMIT 250", c.id), date: c.date };
}
const settings = (c: Ctx) => ({ career: { name: c.career.name, difficulty: c.career.difficulty, realism: c.career.realism, event_frequency: c.career.event_frequency, goals: c.career.goals, accent: c.career.settings?.accent ?? null, home: origin(c), notes: c.career.settings?.notes ?? "", overrides: c.career.settings?.realism ?? {}, looks: c.career.settings?.looks ?? {} }, defaults: REALISM[c.career.realism as RealismLevel] as RealismConfig, effective: c.cfg, person: c.self(), profile: c.profile() ?? null, contract: c.contract() ?? null, clubs: c.all("SELECT cl.*, l.name league FROM club cl LEFT JOIN competition l ON l.id=cl.league_id WHERE cl.career_id=? ORDER BY cl.name"), competitions: c.all("SELECT * FROM competition WHERE career_id=? ORDER BY type, name"), club: clubMini(c.club()) ?? null, baseline: c.all("SELECT * FROM baseline_stat WHERE career_id=? ORDER BY season_label"), people: c.people("coach", "teammate", "agent", "family", "friend", "journalist", "board", "national_coach", "staff"), date: c.date, infoLabels: INFO_CLASS_LABEL });
const ai = (c: Ctx) => ({ roles: AI_ROLES, suggestions: c.all("SELECT * FROM ai_suggestion WHERE career_id=? ORDER BY status='open' DESC, date DESC, rowid DESC LIMIT 60"), config: aiState(c.store) });

export const VIEWS: Record<string, (c: Ctx) => unknown> = { shell, alerts, cabinet, dashboard, matchday, statistics, transfers, story: storyView, news: newsView, phone, interviews, finance, lifestyle, web: webView, sponsors, relationships, national: nationalView, chronicle, season: seasonView, squad: squadView, team: teamView, back: backView, map: mapView, travel: travelView, board, club: clubView, tactics, saves, settings, ai };
export function view(store: Store, careerId: string, name: string) {
  if (!Object.hasOwn(VIEWS, name)) throw new UserError("Unbekannte Ansicht");
  return VIEWS[name]!(new Ctx(store, careerId));
}
