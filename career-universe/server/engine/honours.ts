import { addDays, diffDays, weekday } from "../../shared/dates.ts";
import { weight } from "../../shared/rounds.ts";
import { isChampion, ownRow } from "../../shared/table.ts";
import { fitsFar } from "../data/far.ts";
import { AWARDED, CHAMPION, type Cheer, CLUB_AWARD, CLUB_FINAL, CLUB_TITLE, COUNTDOWN, CUPWIN, FAN_AWARD, FAN_FINAL, FAN_TITLE, FINALDAY, FINALEVE, FINALHEARD, FINALNEWS, PAGE_AWARD, PAGE_FINAL, PAGE_TITLE, PRAISED } from "../data/honours.ts";
import type { Talk } from "../data/smalltalk.ts";
import type { Row } from "../db/store.ts";
import { deliver } from "./chat.ts";
import { type Ctx, revertSource, type Source } from "./context.ts";
import { fill, list } from "./fmt.ts";
import { farFrom } from "./homes.ts";
import { hurtOn } from "./injury.ts";
import { createInterview } from "./interviews.ts";
import { fanPost, publish } from "./media.ts";
import { inMood } from "./outings.ts";
import type { Rng } from "./rng.ts";
import { dayName } from "./schedule.ts";
import { addAward, sameTitle } from "./season.ts";
import { discuss } from "./social.ts";
import { closeMates } from "./team.ts";
import { fresh, group, pattern, voiceOf } from "./voices.ts";
import { clubSays, pageSays } from "./world.ts";

/** Meisterschaft, Auszeichnungen und Endspiele: erkennen, weitersagen, feiern. Grundlage ist nur, was eingetragen oder bestätigt wurde. */

/* ───────── Was du erzählst ───────── */
interface Claim { key: string; kind: "title" | "personal"; name: string }
const NOT = /\b(nicht|nie|kein\w*|noch|wenn|falls|will|wollen|möcht\w*|werden?|wird|wäre\w*|würd\w*|ob|fast|bald|hoffentlich|vielleicht|kann|können|könnt\w*|müss\w*|soll\w*|ziel|traum|gegen|letzte\w*|als)\b/i;
const YOU = /\b(du|bist|ihr|seid|er|sie)\b/i, ME = /\b(ich|wir|bin|sind|mein\w*|unser\w*|we|we're|i|i'm|am)\b/i;
const PERSONAL: [string, RegExp, string][] = [
  ["season", /\b(spieler|player|trainer|coach|manager|mvp)\s+(der|of\s+the|of)\s+(saiso?n|sasion|season|seasson)\b/i, "Spieler der Saison"],
  ["year", /\b(spieler|player|trainer|coach|manager)\s+(des|of\s+the|of)\s+(jahre?s|year)\b|\bweltfu(ß|ss)baller\b/i, "Spieler des Jahres"],
  ["month", /\b(spieler|player|trainer|coach|manager)\s+(des|of\s+the|of)\s+(monate?s|month)\b/i, "Spieler des Monats"],
  ["scorer", /torsch(ü|ue)tzenk(ö|oe)nig|\bgolden(er|en)?\s+(schuh|boot)\b|\btop\s?scorer\b/i, "Torschützenkönig"],
  ["ballon", /\bballon\s?d.?\s?or\b/i, "Ballon d’Or"],
  ["boy", /\bgolden\s?boy\b/i, "Golden Boy"],
];
const LEAGUE = /(?<![\p{L}-])(meister|campeones|campioni|champions(?!\s*league)|champion)(?![\p{L}-])/iu;
/** Nur wer die Meisterschaft ausruft, ohne „wir“ oder „ich“, sagt auch nichts anderes. „Morgen, Meister“ ist ein Gruß. */
const SHOUT = /^(?:[^\p{L}]|endlich|yes+|ja+|jaa+|deutscher|französischer|englischer|spanischer|italienischer|facher|fach|the)*(meister|campeones|campioni|champions|champion)(?:[^\p{L}]|meister|campeones|baby|leute)*$/iu;
/** Erkennt in einem Satz von dir einen Titel oder eine Auszeichnung. Fragen, Wünsche und andere Leute zählen nicht. */
export function claimIn(text: string): Claim | null {
  for (const s of text.match(/[^.!?\n]+[.!?]*/g) ?? []) {
    if (s.includes("?")) continue;
    for (const part of s.split(/[,;:]/)) {
      if (NOT.test(part) || YOU.test(part)) continue;
      const p = PERSONAL.find(([, re]) => re.test(part)), me = ME.test(part);
      if (p && (me || (!/\b(ist|war|wurde)\b/i.test(part) && part.trim().split(/\s+/).length <= 7))) return { key: p[0], kind: "personal", name: p[2] };
      if (LEAGUE.test(part) && (me ? !/\b(ist|gewinnt|war|wurde)\b/i.test(part) : SHOUT.test(part))) return { key: "league", kind: "title", name: "" };
    }
  }
  return null;
}
const leagueOf = (ctx: Ctx) => ctx.one("SELECT * FROM competition WHERE career_id=? AND id=?", ctx.season.league_id);
const tableOf = (ctx: Ctx) => ctx.all("SELECT * FROM standing WHERE career_id=? AND season_id=? AND competition_id=? ORDER BY rank", ctx.season.id, ctx.season.league_id) as any[];
const isLeague = (ctx: Ctx, a: Row) => a.kind === "title" && (/meister(?!schaftspokal)/i.test(a.name) && !/welt|europa/i.test(a.name) || !!ctx.one("SELECT id FROM competition WHERE career_id=? AND type='league' AND name=? COLLATE NOCASE", a.name));
const hasLeagueTitle = (ctx: Ctx) => ctx.all("SELECT * FROM award WHERE career_id=? AND season_id=? AND kind='title'", ctx.season.id).some((a) => isLeague(ctx, a));
const lastLeagueDay = (ctx: Ctx): string => ctx.one("SELECT MAX(date) d FROM match WHERE career_id=? AND season_id=? AND competition_id=? AND status='played' AND team='club' AND date<=?", ctx.season.id, ctx.season.league_id, ctx.date)?.d ?? ctx.date;
const champion = (ctx: Ctx) => { const l = leagueOf(ctx), rows = tableOf(ctx); return !!l && isChampion(l.name, rows, ctx.club() as any); };
/** Die Tabelle beweist es: Dann gehört der Titel in die Vitrine, ohne dass du ihn noch einmal eintippst. Berichtigst du die Tabelle, geht er wieder. */
export function crown(ctx: Ctx) {
  const id = ctx.season.id, auto = ctx.one("SELECT id FROM award WHERE career_id=? AND source_type='standing' AND source_id=?", id), l = leagueOf(ctx), yes = champion(ctx);
  if (auto && !yes) return revertSource(ctx, "standing", id);
  if (auto || !yes || !l || hasLeagueTitle(ctx) || sameTitle(ctx, l.name, id) || ctx.flag(`no_title:${id}`)) return;
  const own = ownRow(tableOf(ctx), ctx.club() as any)!;
  addAward(ctx, { kind: "title", name: l.name, date: lastLeagueDay(ctx), note: `Meister mit ${own.points} Punkten`, src: { type: "standing", id } });
}
export interface Ask extends Claim { date: string; text: string }
/** Was du erzählt oder eingetragen hast, aber noch nicht in der Vitrine steht. Gespeichert wird es erst mit deinem Ja. */
export function claims(ctx: Ctx): Ask[] {
  const s = ctx.season, from = [addDays(ctx.date, -21), s.start_date].sort().at(-1)!, out: Ask[] = [], club = ctx.club(), league = leagueOf(ctx)?.name as string | undefined, off = (k: string) => !!ctx.flag(`claim_off:${s.id}:${k}`);
  const add = (c: Claim, date: string, table = false) => {
    const key = c.key === "month" ? `month-${date.slice(0, 7)}` : c.key; if (out.some((x) => x.key === key) || off(key)) return;
    if (c.key === "league") {
      if (!club || !league || hasLeagueTitle(ctx) || sameTitle(ctx, league, s.id)) return;
      out.push({ ...c, key, name: league, date, text: table ? `Laut deiner Tabelle seid ihr Meister (${league}).` : `Ihr seid Meister (${league})?` }); return;
    }
    const name = ctx.isPlayer ? c.name : c.name.replace("Spieler", "Trainer");
    if (ctx.all("SELECT name, date FROM award WHERE career_id=? AND season_id=? AND kind='personal'", s.id).some((a) => (claimIn(a.name)?.key ?? "") === c.key && (c.key !== "month" || Math.abs(diffDays(a.date, date)) < 25))) return;
    out.push({ ...c, key, name, date, text: name === "Ballon d’Or" ? "Du hast den Ballon d’Or gewonnen?" : `Du bist ${name}?` });
  };
  if (champion(ctx)) add({ key: "league", kind: "title", name: "" }, lastLeagueDay(ctx), true);
  const table = tableOf(ctx), own = ownRow(table, club as any) as Row | undefined, lost = !!own && own.rank > 1 && table.length > 9 && own.played >= 2 * (table.length - 1); // Nur eine fertige Tabelle kann widersprechen, eine alte nicht.
  for (const x of ctx.all("SELECT text, date FROM message WHERE career_id=?1 AND direction='out' AND channel='chat' AND date>=?2 AND date<=?3 UNION ALL SELECT text, date FROM social_post WHERE career_id=?1 AND own_post=1 AND parent_id IS NULL AND date>=?2 AND date<=?3 ORDER BY date DESC", from, ctx.date)) {
    const c = claimIn(x.text ?? ""); if (!c) continue;
    if (c.key === "league" && !/meister/i.test(x.text) && ctx.one("SELECT id FROM award WHERE career_id=? AND kind='title' AND date BETWEEN ? AND ?", addDays(x.date, -5), x.date)) continue; // „Campeones“ galt dem Pokal.
    if (c.key === "league" && lost) continue;
    add(c, x.date);
  }
  return out.slice(0, 3);
}

/* ───────── Alle gratulieren ───────── */
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const PITCH = /rasen|trikot|verschwitzt|triffst|training|beine|ohne dich nix/i, VOTE = /wahl\b|gewählt|abgestimmt|nachgefragt|platz zwei|choice/i;
const ORDER: Cheer[] = ["partner", "coach", "parent", "friend", "mate", "sibling", "agent", "family", "work", "formal"];
/** Ein Dank für ein Paket zählt nicht: Darüber hinaus darf die Person heute noch vom Finale reden. */
const wrote = (ctx: Ctx, p: Row) => !!ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND direction='in' AND channel='chat' AND COALESCE(source_type,'')<>'purchase' AND date=?", p.id, ctx.date);
const loud = (ctx: Ctx) => ctx.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND direction='in' AND channel='chat' AND source_type IN ('award','fixture') AND date=?", ctx.date)!.n as number;
/** Alle, die sich bei großen Dingen melden. Von jeder Sorte zuerst eine Person, dann die nächsten. */
function circle(ctx: Ctx, rng: Rng, national = false): Row[] {
  const mates = closeMates(ctx, 4), coach = ctx.isPlayer ? ctx.person(national ? "national_coach" : "coach") : undefined, boss = ctx.isPlayer ? undefined : ctx.person("board"), aide = ctx.isPlayer ? undefined : ctx.one("SELECT * FROM person WHERE career_id=? AND role='staff' AND staff_role='assistant' AND active=1");
  const l = [...ctx.people("family", "friend", "agent"), ...(ctx.isPlayer ? ctx.people("teammate").filter((p) => mates.has(p.id)) : []), ...[coach, boss, aide].filter((p): p is Row => !!p)].filter((p) => inMood(ctx.relation(p.id)));
  const by = new Map<string, number>(), rank = new Map(rng.sample(l, l.length).map((p) => { const v = voiceOf(p), n = by.get(v) ?? 0; by.set(v, n + 1); return [p.id, n * 20 + Math.max(0, ORDER.indexOf(v as Cheer))]; }));
  return l.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
}
/** Ein Satz, den in letzter Zeit niemand benutzt hat und der zur Person passt. Ist alles gesagt, bleibt es still. */
function line(ctx: Ctx, p: Row, pool: Talk[] | undefined, vars: Row, rng: Rng, skip?: RegExp): Talk | null {
  if (!pool?.length) return null;
  const said = ctx.all("SELECT text t FROM message WHERE career_id=? AND direction='in' AND source_type IN ('award','fixture') AND date>=?", addDays(ctx.date, -300)).map((x) => x.t as string), far = farFrom(ctx, p);
  const l = pool.filter((t) => { const all = [t.t, ...t.a, ...t.b].join(" "); return !(all.match(/\{(\w+)\}/g) ?? []).some((k) => vars[k.slice(1, -1)] == null) && (ctx.isPlayer || !PITCH.test(all)) && !skip?.test(all) && (!far || fitsFar(t, voiceOf(p) === "partner")) && !said.some((x) => pattern(t.t).test(x)); });
  return l.length ? rng.pick(l) : null;
}
function send(ctx: Ctx, p: Row, t: Talk, vars: Row, src: Source) {
  const say = (x: string) => fill(x, vars);
  deliver(ctx, p, say(t.t), { src, options: [{ id: "a", label: say(t.a[0]), effects: ["sympathy.p+2", "morale+0.5"], reply: say(t.a[1]) }, { id: "b", label: say(t.b[0]), effects: ["sympathy.p+2"], reply: say(t.b[1]) }] });
}
const names = (ctx: Ctx) => { const me = ctx.self().name as string; return { me, first: me.split(" ")[0], last: me.split(" ").slice(1).join(" ") || me, club: ctx.club()?.name ?? "Team" }; };
const small = (a: Row) => /woche|monat|spieltag|week|month|spiel des/i.test(a.name);
/** Wem hast du es schon selbst geschrieben? Der gratuliert nicht noch einmal. */
const told = (ctx: Ctx, p: Row, key: string) => ctx.all("SELECT text FROM message WHERE career_id=? AND person_id=? AND direction='out' AND date>=?", p.id, addDays(ctx.date, -21)).some((x) => claimIn(x.text)?.key === key);
const CAP = [5, 3, 2, 2, 1];
function cheer(ctx: Ctx, a: Row, n: number) {
  const league = isLeague(ctx, a), key = league ? "league" : (claimIn(a.name)?.key ?? `#${a.id}`), rng = ctx.rng("cheer", a.id, ctx.date), src = { type: "award", id: a.id }, minor = a.kind === "personal" && small(a);
  const vars = { ...names(ctx), name: league ? (leagueOf(ctx)?.name ?? a.name) : a.name.replace(/^UEFA (?!Super)/, "") }, pools = league ? CHAMPION : a.kind === "title" ? CUPWIN : AWARDED, skip = a.kind === "personal" && !/spieler|player|trainer|coach|ballon|fu(ß|ss)baller|boy|newcomer/i.test(a.name) ? VOTE : undefined;
  let left = Math.min(minor ? (n ? 0 : 1) : (CAP[n] ?? 0), 7 - loud(ctx));
  for (const p of circle(ctx, rng, a.source_type === "match" && !!ctx.one("SELECT id FROM match WHERE career_id=? AND id=? AND team='national'", a.source_id))) {
    if (left <= 0) return;
    if (wrote(ctx, p) || told(ctx, p, key) || ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND direction='in' AND ((source_type='award' AND source_id=?) OR (source_type='match' AND source_id=?))", p.id, a.id, a.source_type === "match" ? a.source_id : "")) continue;
    const t = line(ctx, p, pools[voiceOf(p) as Cheer], vars, rng, skip); if (!t) continue;
    send(ctx, p, t, vars, src); left--;
  }
}
/** Direkt nach dem Eintrag: Netz, Presse und die Ersten, die schreiben. Nachträge von früher bewegen niemanden mehr. */
export function honour(ctx: Ctx, a: Row, national = false) {
  if (diffDays(a.date, ctx.date) > 21 || a.season_id !== ctx.season.id) return;
  const rng = ctx.rng("honour", a.id), src = { type: "award", id: a.id }, v = { ...names(ctx), name: a.name }, title = a.kind === "title", league = isLeague(ctx, a), post = (pool: string[]) => fill(fresh(ctx, "fans", pool, rng), v), club = ctx.club();
  if (club && !national) clubSays(ctx, title ? CLUB_TITLE : CLUB_AWARD, v, rng, src);
  if (!small(a)) {
    pageSays(ctx, national ? PAGE_TITLE.map((t) => t.replaceAll("{club}", ctx.self().nationality ?? "{club}")) : title ? PAGE_TITLE : PAGE_AWARD, v, rng, src);
    if (league || !title) for (let i = 0; i < 2; i++) discuss(ctx, fanPost(ctx, post(league ? FAN_TITLE : FAN_AWARD), "fan", rng, src).id);
  }
  if (a.source_type !== "match") {
    if (!small(a)) createInterview(ctx, league || title ? "champion" : "award", { facts: { title: a.name, opp: "" }, src });
    cheer(ctx, a, 0);
  }
  if (!small(a)) ctx.setFlag(`cheer:${a.id}`, ctx.date);
}
/** An den Tagen danach melden sich die Übrigen. */
export function dailyHonours(ctx: Ctx) {
  crown(ctx);
  for (const f of ctx.all("SELECT name, value FROM story_flag WHERE career_id=? AND name LIKE 'cheer:%' ORDER BY rowid")) {
    const a = ctx.one("SELECT * FROM award WHERE career_id=? AND id=?", f.name.slice(6)), n = diffDays(f.value, ctx.date);
    if (!a || n >= CAP.length) ctx.setFlag(f.name, null); else if (n > 0) cheer(ctx, a, n);
  }
  finalBuzz(ctx);
}

/* ───────── Vor einem Endspiel ───────── */
const AHEAD = 10;
/** Das nächste eingetragene Endspiel, bei dem du dabei sein kannst. */
export function nextFinal(ctx: Ctx, within = AHEAD): (Row & { days: number }) | undefined {
  const m = ctx.all("SELECT m.*, c.name comp, c.type comp_type FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.status='planned' AND m.date>=? AND m.date<=? ORDER BY m.date", ctx.date, addDays(ctx.date, within)).find((x) => weight(x.comp, x.comp_type, x.round) === 3);
  return m && !hurtOn(ctx, m.date) ? { ...m, days: diffDays(ctx.date, m.date) } : undefined;
}
const inComp = (c: string) => (/pokal|cup\b|troph|shield|beker|turnier/i.test(c) && !/league|coupe|copa|coppa/i.test(c) ? `im ${c}` : `in der ${c}`);
/** In den Tagen vor dem Finale ist das Finale das Thema. Am Abend davor und am Spieltag übernehmen die eigenen Texte dafür. */
export function finalBuzz(ctx: Ctx, fresh1 = false) {
  const m = nextFinal(ctx); if (!m) return;
  if (m.days < 2) return fresh1 ? undefined : finalNow(ctx, m);
  const key = `${m.id}@${m.date}`, first = ctx.flag("final_buzz") !== key; if (fresh1 && !first) return;
  const n = m.days, src = { type: "fixture", id: m.id }, rng = ctx.rng("final", m.id, ctx.date), comp = m.comp.replace(/^UEFA (?!Super)/, ""), when = n < 7 ? dayName(m.date) : `${Number(m.date.slice(8))}. ${MONTHS[Number(m.date.slice(5, 7)) - 1]}`;
  const national = m.team === "national", v: Row = { ...names(ctx), opp: m.opponent, comp, incomp: inComp(comp), n, day: when }, post = (pool: string[]) => fill(fresh(ctx, "fans", pool, rng), v);
  let left = Math.min(first ? 5 : n <= 4 ? 2 : rng.int(1, 2), 7 - loud(ctx));
  if (first) {
    ctx.setFlag("final_buzz", key);
    publish(ctx, { category: "Spieltag", info: "planned", importance: 3, headline: `Finale! ${national ? ctx.self().nationality : v.club} gegen ${m.opponent}`, body: `Am ${dayName(m.date)}, dem ${Number(m.date.slice(8))}. ${MONTHS[Number(m.date.slice(5, 7)) - 1]}, geht es ${inComp(comp)} um den Titel. ${n} Tage bleiben bis zum Endspiel gegen ${m.opponent}, und rund um ${v.me} gibt es kaum noch ein anderes Thema.`, persons: [v.me], src });
    if (!national) clubSays(ctx, CLUB_FINAL, v, rng, src, m); if (!national) pageSays(ctx, PAGE_FINAL, v, rng, src, m);
  } else if (!national) {
    if ([7, 5, 3].includes(n)) clubSays(ctx, CLUB_FINAL, v, rng, src); else if (rng.chance(0.3)) pageSays(ctx, PAGE_FINAL, v, rng, src);
  }
  if (first || rng.chance(0.5)) discuss(ctx, fanPost(ctx, post(FAN_FINAL), "fan", rng, src).id);
  const l = circle(ctx, rng, national); if (!first) l.splice(0, l.length, ...rng.sample(l, l.length));
  for (const p of l) {
    if (left <= 0) return;
    const had = ctx.all("SELECT date FROM message WHERE career_id=? AND person_id=? AND direction='in' AND source_type='fixture' AND source_id=? ORDER BY date DESC", p.id, m.id);
    if (wrote(ctx, p) || had.length > 3 || (had[0] && diffDays(had[0].date, ctx.date) < 2)) continue;
    const open = first && !ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND direction='out' AND date>=? AND text LIKE '%final%'", p.id, addDays(ctx.date, -6)), voice = voiceOf(p) as Cheer;
    // Ab einer Woche vorher heißt der Tag nur noch „Samstag“. Früher wäre das nicht eindeutig.
    const t = line(ctx, p, open ? FINALNEWS[voice] : COUNTDOWN[voice], open || n < 7 ? v : { ...v, day: null }, rng) ?? (open ? line(ctx, p, COUNTDOWN[voice], n < 7 ? v : { ...v, day: null }, rng) : null); if (!t) continue;
    send(ctx, p, t, v, src); left--;
  }
}

/** Am Abend davor und am Finaltag meldet sich der engste Kreis auf jeden Fall. */
function finalNow(ctx: Ctx, m: Row & { days: number }) {
  const rng = ctx.rng("finalnow", m.id, ctx.date), v = { ...names(ctx), opp: m.opponent }, pools = m.days ? FINALEVE : FINALDAY, src = { type: "fixture", id: m.id }; let left = 6;
  for (const p of circle(ctx, rng, m.team === "national")) {
    if (left <= 0) return;
    const t = wrote(ctx, p) ? null : line(ctx, p, pools[voiceOf(p) as Cheer], v, rng); if (!t) continue;
    send(ctx, p, t, v, src); left--;
  }
}

/* ───────── Im Gespräch ───────── */
/** Ohne Claude: Du erzählst vom Titel oder vom Finale, und die Person geht darauf ein. */
export function honourHeard(ctx: Ctx, p: Row, text: string): string | null {
  const g = group(voiceOf(p)) as "near" | "work" | "formal", c = claimIn(text), rng = ctx.rng("praise", p.id, ctx.date, text);
  if (c) return fresh(ctx, p, PRAISED[g], rng);
  return !/\?\s*$/.test(text.trim()) && /\b(finale|final|endspiel)\b/i.test(text) && nextFinal(ctx, 21) ? fresh(ctx, p, FINALHEARD[g], rng) : null;
}
/** Für Claude: was schon gewonnen ist und welches Endspiel ansteht. Alle wissen das. */
export function honourLines(ctx: Ctx): string[] {
  const from = [ctx.season.start_date, addDays(ctx.date, -75)].sort()[0]!, l = ctx.all("SELECT * FROM award WHERE career_id=? AND (season_id=? OR date>=?) ORDER BY date DESC, rowid DESC", ctx.season.id, from).filter((a) => !small(a)).slice(0, 8), me = ctx.self().name, out: string[] = [];
  const text = (a: Row) => `${isLeague(ctx, a) ? `Meister der ${leagueOf(ctx)?.name ?? a.name}` : a.kind === "title" ? `Sieger: ${a.name}` : a.name} (${Number(a.date.slice(8))}. ${MONTHS[Number(a.date.slice(5, 7)) - 1]})`;
  if (l.length) out.push(`ERFOLGE von ${me} in dieser Saison: ${list(l.map(text))}. Das ist wahr, alle wissen es, du auch. ${l.some((a) => diffDays(a.date, ctx.date) <= 14) ? "Es ist noch ganz frisch und ein großes Ding." : ""} Kommt es zur Sprache, reagier wie jemand, der es miterlebt hat, und frag nicht, ob es stimmt.`.replace(/\s+/g, " "));
  const f = nextFinal(ctx, 21); if (f && f.days > 1) out.push(`GROSSES FINALE: In ${f.days} Tagen (${weekday(f.date) ? dayName(f.date) : ""}, ${Number(f.date.slice(8))}. ${MONTHS[Number(f.date.slice(5, 7)) - 1]}) spielt ${me} das Endspiel ${inComp(f.comp)} gegen ${f.opponent}. Das ist gerade DAS Thema, alle fiebern mit. Du darfst von dir aus darauf anspielen, aber nicht in jeder Nachricht. Wo und wann genau gespielt wird, weißt du nur, wenn es hier steht.`);
  return out;
}
