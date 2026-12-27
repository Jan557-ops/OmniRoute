import { addDays, diffDays } from "../../shared/dates.ts";
import { ABOUT_YOU, CREATOR_SAYS, CREATORS, type Famous, famousBy, FORMER } from "../data/cast.ts";
import { plain, STAR_ABOUT, STAR_SAYS, STAR_TO_YOU, STARS, type Star, type StarTongue } from "../data/stars.ts";
import { ANSWERS, ANYWHERE, BY_TAG, FOLK, type Folk, folkBy, type Line, TALK, TO_YOU, type Tongue } from "../data/comments.ts";
import { under } from "../data/under.ts";
import type { Row } from "../db/store.ts";
import type { Ctx } from "./context.ts";
import { claimIn } from "./honours.ts";
import { fill } from "./fmt.ts";
import { analyzeTone, handleOf } from "./media.ts";
import type { Rng } from "./rng.ts";
import { fresh } from "./voices.ts";
import { byComp } from "./world.ts";

/** Ein Kommentar im Verlauf unter einem Beitrag: Handle, Text, Likes, Antworten. a und c nur, wenn der Name nicht zum festen Personal gehört (Vereine). */
export interface Said { h: string; t: string; l: number; a?: string; c?: string; r?: Said[] }
const SELF = ["Er antwortet wirklich selbst!", "Hätte ich nicht gedacht.", "Seht ihr, er liest mit", "Ok jetzt will ich auch eine Antwort", "Bei mir hat er nie geantwortet 😭", "Sympathisch, Punkt"];
const CLUB_SAYS = ["Einer von uns.", "Wer hat dir das Handy zurückgegeben? 😄", "Morgen pünktlich sein, bitte", "Unser Mann.", "Das hängen wir in die Kabine", "Gefällt uns. Sehr sogar", "Wir sagen nichts dazu. Wir grinsen nur", "Stark. Und jetzt Handy weg, Physio wartet"];

/* Was zuletzt kommentiert wurde. Je Aktion nur einmal gelesen, damit lange Zeitsprünge schnell bleiben. */
const memory = new WeakMap<Ctx, Map<string, number>>(); let clock = 0;
function heardBefore(ctx: Ctx): Map<string, number> {
  let m = memory.get(ctx); if (m) return m;
  m = new Map(); const l = ctx.all("SELECT thread_json FROM social_post WHERE career_id=? AND thread_json IS NOT NULL ORDER BY date DESC, rowid DESC LIMIT 70").reverse();
  for (const p of l) { clock++; for (const c of p.thread as Said[]) m.set(c.t, clock); }
  memory.set(ctx, m); return m;
}
/** Wer gerade mitreden kann. Heißt ein Star wie du, bleibt er weg. */
const starsFor = (ctx: Ctx) => { const me = plain(ctx.self().name); return STARS.filter((x) => plain(x.n) !== me); };
const someone = (stars: Famous[], creators: Famous[], rng: Rng): Famous => rng.pick(creators.length && (!stars.length || rng.chance(0.35)) ? creators : stars);
/** Kleine Schreibfehler im Vornamen stören nicht: Nachname und die ersten drei Buchstaben müssen passen. */
const nameKey = (n: string) => { const w = n.trim().split(/\s+/); return w.length < 2 ? plain(n) : `${plain(w[0]!).slice(0, 3)} ${plain(w.slice(1).join(" "))}`; };
/** Stars, die in deiner eingetragenen Mannschaft stehen. */
const matesOf = (ctx: Ctx, stars: Star[]) => { const l = new Set(ctx.people("teammate").map((p) => nameKey(p.name))); return stars.filter((x) => l.has(nameKey(x.n))); };
const isGerman = (f: Famous) => /[äöüß]|\b(ich|der|die|das|und|nicht|heute|mein)\b/i.test(f.posts.join(" "));
const lastName = (me: string) => me.split(" ").slice(1).join(" ") || me;
const speaker = (line: Line, used: Set<string>, rng: Rng, text = line.t): Folk | undefined => {
  const only = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) ? ["yuki_football"] : /[\u0600-\u06ff]/.test(text) ? ["omar.kora", "nour_nour"] : /[\uac00-\ud7af]/.test(text) ? ["minho.kicks"] : line.lang === "xx" ? ["putri.bola", "minho.kicks", "nour_nour"] : null;
  const l = FOLK.filter((f) => !used.has(f.h) && (only ? only.includes(f.h) : f.lang === line.lang)); return l.length ? rng.pick(l) : undefined;
};
const SIGNS: [Tongue, RegExp][] = [["xx", /[\u3040-\u30ff\u4e00-\u9fff\u0600-\u06ff\uac00-\ud7af]/], ["tr", /[ğşı]|\babi\b/], ["pt", /[ãõ]|\b(não|uma?|em|minha|acordam|gaivotas|certa)\b/i], ["es", /[¿¡ñ]|\b(el|los|las|con|qué|yo|siempre|soy|corre)\b/i], ["fr", /[œ]|\b(les|est|une|ta|moi|l’inverse|chez|copie|exemple|alors|vent)\b/i], ["nl", /\b(geen|dat|een|telt|lekker|keer)\b/i], ["de", /[äöüß]|\b(der|die|das|nicht|ich|und|nix|aber|wegen|kein|keine|halb|bett|rechts|den|dem|einmal|jemand|fisch|geisterspiele|ist|bei|mir|mein|meine|meiner|mit|bitte|hab|wie|wer|wo|sind|auch|auf|zu|noch|ein|eine|im|dann|nur|wir|von|hier|danke|sich|mal|gegen|immer|gibt|bin|nach|nie)\b/i]];
const guess = (t: string): Tongue => SIGNS.find(([, r]) => r.test(t))?.[0] ?? "en";
const split = (l: string[], as?: Tongue): Line[] => l.map((x) => { const [t, ...r] = x.split(">>").map((y) => y.trim()); return { lang: as ?? guess(t!), t: t!, r }; });
const answers = (text: string): Line[] => { const a = ANSWERS.find(([k]) => text.startsWith(k))?.[1]; return a ? split(a.split("|")) : []; };
const GOALY = /\btor(e|es)?\b|treffer|abschluss|jubel|jubeln|keeper|\bgol\b|\bbut\b|finish|goal|scoreboard/i;

/** Worum es unter einem Beitrag geht, liest sich aus dem Beitrag selbst ab. So bekommen auch ältere Beiträge passende Kommentare. */
function subject(ctx: Ctx, p: Row): { first?: Line[]; main: Line[]; side: Line[]; vars: Row; n: [number, number]; famous: keyof typeof CREATOR_SAYS; chance: number; german: number } {
  const me = ctx.self().name, vars: Row = { me, last: lastName(me), club: ctx.club()?.name ?? "Team", who: p.author }, f = famousBy.get(p.handle);
  const m = p.source_type === "match" && p.source_id ? ctx.one("SELECT m.*, k.type comp_type FROM match m LEFT JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.id=?", p.source_id) : undefined;
  const big = p.source_type === "award" ? (ctx.one("SELECT kind FROM award WHERE career_id=? AND id=?", p.source_id)?.kind === "title" ? TALK.title : TALK.award) : p.source_type === "fixture" ? TALK.final : undefined, says = p.own_post && !p.deal_id ? claimIn(p.text ?? "") : null;
  if (p.own_post) {
    const s = ctx.state(), size = Math.log10(Math.max(100, s.followers)) * 3, n: [number, number] = [Math.round(size), Math.round(size) + 5], base = { vars, n, famous: (p.pictures?.length ? "photo" : "post") as "photo", chance: Math.min(0.95, s.reputation / 60), german: 0.55 };
    if (says) return { ...base, main: says.kind === "title" ? TALK.title : TALK.award, side: p.pictures?.length ? TALK.photo : TALK.title };
    return p.deal_id ? { ...base, main: TALK.ad, side: TALK.neutral } : p.pictures?.length ? { ...base, main: TALK.photo, side: p.text ? TALK[analyzeTone(p.text) as "neutral"] ?? TALK.neutral : TALK.neutral } : { ...base, main: TALK[analyzeTone(p.text ?? "") as "neutral"] ?? TALK.neutral, side: TALK.neutral };
  }
  if (m) {
    const rival = p.kind === "club" && p.club_id && p.club_id !== m.club_id, gf = rival ? m.ga : m.gf, ga = rival ? m.gf : m.ga, res = gf > ga ? "win" : gf < ga ? "loss" : "draw", played = ctx.isPlayer && m.minutes > 0 && !rival;
    const v = { ...vars, s: `${gf}:${ga}`, opp: rival ? vars.club : m.opponent, n: m.goals, r: m.rating }, only = (l: Line[]) => { const ok = new Set(byComp(l.map((x) => x.t), m.comp_type)); return l.filter((x) => ok.has(x.t)); };
    const hero = played && (m.goals || m.assists >= 2 || m.rating >= 8), star = (m.goals ? TALK.hero : TALK.hero.filter((x) => !GOALY.test([x.t, ...x.r].join(" "))));
    const main = hero ? (m.goals >= 3 ? [...TALK.three, ...star] : star) : played && m.rating != null && m.rating < 6 && p.kind !== "club" ? [...TALK.poor, ...only(TALK[res])] : only(TALK[res]);
    return { main, side: p.kind === "fan" ? TALK.fan : only(TALK[res]), vars: v, n: p.kind === "fan" ? [3, 7] : p.kind === "media" ? [13, 19] : f ? [10, 16] : [10, 15], famous: res === "loss" ? "loss" : "match", chance: p.kind === "fan" ? 0.08 : hero ? 0.75 : 0.25, german: p.kind === "media" ? 0.35 : f ? 0.75 : 0.5 };
  }
  if (big) return { main: big, side: big, vars: { ...vars, opp: p.source_type === "fixture" ? ctx.one("SELECT opponent FROM match WHERE career_id=? AND id=?", p.source_id)?.opponent ?? "" : "" }, n: p.kind === "fan" ? [3, 6] : [10, 16], famous: "match", chance: p.kind === "fan" ? 0.08 : 0.8, german: p.kind === "media" ? 0.35 : 0.55 };
  if (f) return { first: split(under(p.text), f.lang as Tongue | undefined), main: [...BY_TAG[f.tag], ...ANYWHERE], side: ANYWHERE, vars, n: [8, 13], famous: "friends", chance: 0.6, german: /[äöüß]|\b(ich|der|die|das|und|nicht|heute|mein)\b/i.test(p.text) ? 0.85 : 0.3 };
  if (p.kind === "club") { const next = p.card?.t === "next", own = p.club_id === ctx.career.club_id; return { main: next ? TALK.next : TALK.club, side: TALK.club, vars: { ...vars, opp: next ? [p.card.a, p.card.b].find((x: Row) => x.name !== p.author)?.name : "" }, n: [8, 14], famous: "post", chance: next || own ? 0.2 : 0.1, german: 0.5 }; }
  if (p.kind === "media") { const a = answers(p.text), known = p.text.includes(vars.last); return { first: known ? [] : a, main: known ? TALK.known : TALK.page, side: TALK.page, vars, n: [11, 17], famous: known ? "match" : "friends", chance: 0.45, german: 0.3 }; }
  return { main: TALK.fan, side: TALK.fan, vars, n: [3, 6], famous: "friends", chance: 0.05, german: 0.9 };
}
/** Schreibt die Kommentare unter einen Beitrag. Zuletzt Gelesenes kommt nicht noch einmal, jede Person meldet sich höchstens einmal. */
export function discuss(ctx: Ctx, id: string) {
  const p = ctx.get("social_post", id), rng = ctx.rng("talk", id), k = subject(ctx, p), before = heardBefore(ctx), out: Said[] = [], reach = Math.max(12, p.likes);
  const used = new Set<string>([p.handle, ...ctx.all("SELECT handle FROM social_post WHERE career_id=? AND parent_id=?", id).map((x) => x.handle as string)]), taken = new Set<string>(); clock++;
  const text = (t: string) => fill(t, k.vars), age = (t: string) => before.get(text(t)) ?? 0, usable = (l: Line) => !taken.has(l.t) && !/\{(opp|s|n)\}/.test(k.vars.opp ? "" : l.t);
  const oldest = (l: Line[]) => { const min = Math.min(...l.map((x) => age(x.t))); return rng.pick(l.filter((x) => age(x.t) === min)); };
  const say = (h: string, t: string, l: number, o: Partial<Said> = {}): Said => { const x = text(t); before.set(x, clock); return { h, t: x, l: Math.max(0, Math.round(l)), ...o }; };
  const chain = (line: Line, likes: number) => { const r: Said[] = []; for (const t of line.r) { const w = speaker({ lang: line.lang === "xx" ? "en" : line.lang, t, r: [] }, used, rng, t); if (!w) break; used.add(w.h); r.push({ h: w.h, t: text(t), l: Math.round(likes * rng.range(0.1, 0.7)) }); } return r; };
  for (let i = rng.int(...k.n), tries = 60; i > 0 && tries-- > 0; ) {
    // Zuerst, was genau zu diesem Beitrag passt, dann das Allgemeine.
    const exact = (k.first ?? []).filter(usable); if (exact.length) { const line = exact[0]!, who = speaker(line, used, rng); taken.add(line.t); if (who) { used.add(who.h); i--; out.push(say(who.h, line.t, reach * rng.range(0.008, 0.05), line.r.length ? { r: chain(line, reach * 0.01) } : {})); } continue; }
    const pool = (out.length < k.n[1] * 0.75 ? k.main : [...k.main, ...k.side]).filter(usable), de = rng.chance(k.german), l = pool.filter((x) => (x.lang === "de") === de), from = l.length ? l : pool.length ? pool : k.side.filter(usable); if (!from.length) break;
    const line = oldest(from), who = speaker(line, used, rng); taken.add(line.t); if (!who) continue; used.add(who.h); i--;
    const likes = reach * 0.03 * rng.next() ** 3, r = line.r.length && rng.chance(0.8) ? chain(line, likes) : [];
    out.push(say(who.h, line.t, likes, r.length ? { r } : {}));
  }
  const stars = starsFor(ctx), mates = matesOf(ctx, stars).filter((x) => !used.has(x.h));
  // Bekannte Leute schreiben mit und landen oben, weil alle sie liken.
  for (let c = k.chance, first = true; rng.chance(c); c *= 0.55, first = false) {
    const mate = first && ((p.own_post && !p.deal_id) || k.famous === "match") && mates.length && rng.chance(0.5) ? rng.pick(mates) : undefined, f = mate ?? someone(stars.filter((x) => !used.has(x.h)), CREATORS.filter((x) => !used.has(x.h)), rng);
    const l = (f.kind === "creator" ? CREATOR_SAYS[k.famous] : STAR_SAYS[mate ? "mate" : k.famous][f.lang as StarTongue]).filter((t) => !taken.has(t)); if (!l.length) break;
    const t = oldest(l.map((x) => ({ lang: "de", t: x, r: [] }))).t; taken.add(t); used.add(f.h); out.push(say(f.h, t, reach * rng.range(0.03, first ? 0.12 : 0.07)));
  }
  const club = ctx.club();
  if (p.own_post && club && !p.deal_id && rng.chance(0.4)) { const l = CLUB_SAYS.map((t): Line => ({ lang: "de", t, r: [] })); out.push(say(handleOf(club.name).replace(/_/g, ""), oldest(l).t, reach * rng.range(0.05, 0.15), { a: club.name, c: club.id })); }
  ctx.store.update("social_post", id, { thread: out.sort((a, b) => b.l - a.l) });
}

/* ───────── Beiträge der Bekannten ───────── */
const famousPost = (ctx: Ctx, h: string, text: string, rng: Rng, src?: { type: string; id: string }, date = ctx.date) => { const f = famousBy.get(h)!; const p = ctx.add("social_post", { date, author: f.n, handle: f.h, kind: f.kind, text, likes: Math.round(f.reach * rng.range(0.15, 0.9)), source_type: src?.type, source_id: src?.id }); discuss(ctx, p.id); return p; };
const quiet = (ctx: Ctx, n: number) => { const l = new Set(ctx.all("SELECT handle FROM social_post WHERE career_id=? AND kind IN ('star','creator') ORDER BY date DESC, rowid DESC LIMIT ?", n).map((x) => x.handle)); return { stars: starsFor(ctx).filter((f) => !l.has(f.h)), creators: CREATORS.filter((f) => !l.has(f.h)) }; };
export function dailyFamous(ctx: Ctx) {
  const rng = ctx.rng("famous", ctx.date);
  if (!ctx.flag("talk_v1")) { ctx.setFlag("talk_v1", ctx.date); for (const p of ctx.all("SELECT id FROM social_post WHERE career_id=? AND parent_id IS NULL AND thread_json IS NULL ORDER BY date DESC, rowid DESC LIMIT 30")) discuss(ctx, p.id); }
  const post = (date = ctx.date, only?: "star") => { const q = quiet(ctx, 14), some = rng.sample<Famous>(only || rng.chance(0.68) ? q.stars : q.creators, 8), t = fresh(ctx, "fans", [...new Set(some.flatMap((f) => f.posts))], rng); famousPost(ctx, rng.pick(some.filter((f) => f.posts.includes(t))).h, t, rng, undefined, date); };
  if (!ctx.flag("stars_v1")) { ctx.setFlag("stars_v1", ctx.date); if (dropFormer(ctx)) for (let i = 6; i > 0; i--) post(addDays(ctx.date, -Math.ceil(i / 1.6)), "star"); }
  // Beim ersten Mal steht schon etwas aus den letzten Tagen da, sonst wäre der Bereich leer.
  if (!ctx.one("SELECT id FROM social_post WHERE career_id=? AND kind IN ('star','creator') LIMIT 1")) for (let i = 8; i > 0; i--) post(addDays(ctx.date, -Math.ceil(i / 1.6)));
  for (let i = rng.chance(0.25) ? 3 : rng.chance(0.55) ? 2 : 1; i > 0; i--) post();
  if (ctx.date.endsWith("-02")) tidyFeed(ctx);
}
/** Ältere Spielstände: Die erfundenen Sportler machen Platz für echte Fußballer. Was dir gefällt oder wo du mitgeschrieben hast, bleibt stehen. */
function dropFormer(ctx: Ctx): number {
  const old = new Set(FORMER.map((f) => f.h)), keep = new Set(ctx.all("SELECT parent_id FROM social_post WHERE career_id=? AND own_post=1 AND parent_id IS NOT NULL").map((x) => x.parent_id)); let n = 0;
  for (const p of ctx.all("SELECT id, handle, liked, thread_json FROM social_post WHERE career_id=? AND parent_id IS NULL")) {
    if (old.has(p.handle)) { n++; if (!p.liked && !keep.has(p.id)) ctx.store.run("DELETE FROM social_post WHERE id=?", p.id); continue; }
    const t = p.thread as Said[] | null; if (!keep.has(p.id) && t?.some((c) => old.has(c.h))) ctx.save("social_post", p.id, { thread: t.filter((c) => !old.has(c.h)) });
  }
  return n;
}
/** Alte Alltagsbeiträge und alte Kommentare fremder Beiträge fliegen nach acht Monaten raus, damit der Spielstand schlank bleibt. Eigenes und alles, was dir gefällt, bleibt. */
function tidyFeed(ctx: Ctx) {
  const old = addDays(ctx.date, -240), mine = "SELECT parent_id FROM social_post WHERE career_id=?1 AND own_post=1 AND parent_id IS NOT NULL";
  ctx.store.run(`DELETE FROM social_post WHERE career_id=?1 AND kind IN ('star','creator') AND parent_id IS NULL AND liked=0 AND source_id IS NULL AND date<?2 AND id NOT IN (${mine})`, ctx.id, old);
  ctx.store.run("UPDATE social_post SET thread_json=NULL WHERE career_id=? AND own_post=0 AND thread_json IS NOT NULL AND date<?", ctx.id, old);
}
/** Nach guten Spielen reden Stars und Creator über dich. */
export function famousAfterMatch(ctx: Ctx, m: Row) {
  if (diffDays(m.date, ctx.date) > 7) return;
  const rng = ctx.rng("famousmatch", m.id, m.revision), played = ctx.isPlayer && m.minutes > 0, win = m.gf > m.ga, src = { type: "match", id: m.id }, me = ctx.self().name, club = m.team === "national" ? "Das Nationalteam" : ctx.club()?.name ?? "Das Team";
  const key: keyof typeof ABOUT_YOU | null = !ctx.isPlayer ? (win ? "coach" : null) : played && m.goals >= 3 ? "three" : played && m.goals ? "goal" : played && m.rating >= 8 ? "good" : win ? "win" : null; if (!key) return;
  const fame = ctx.state().reputation / 100, top = key === "three" ? 3 : m.goals === 2 ? 2 : 1;
  for (let i = 0; i < top; i++) if (rng.chance(0.25 + fame * 0.6 + (key === "three" ? 0.3 : 0))) {
    const q = quiet(ctx, 6), f = someone(q.stars, q.creators, rng), star = f.kind === "star", de = star ? f.lang === "de" : isGerman(f), pool = star ? STAR_ABOUT[key][f.lang as StarTongue] : ABOUT_YOU[key][de ? "de" : "en"];
    famousPost(ctx, f.h, fill(fresh(ctx, "fans", pool, rng), { last: lastName(me), me, opp: m.opponent, s: `${m.gf}:${m.ga}`, n: m.goals, r: String(m.rating ?? "").replace(".", star ? (f.lang === "en" ? "." : ",") : de ? "," : "."), club }), rng, src);
  }
}
/** Dein Kommentar: Die angesprochene Person antwortet, andere mischen sich ein. */
export function replyTo(ctx: Ctx, id: string, text: string, to?: string) {
  const p = ctx.get("social_post", id, "Beitrag"), root = p.parent_id ? ctx.get("social_post", p.parent_id) : p, me = ctx.self().name, count = ctx.one("SELECT COUNT(*) n FROM social_post WHERE career_id=? AND parent_id=?", root.id)!.n, rng = ctx.rng("reply", ctx.date, text, count);
  const thread = ((root.thread ?? []) as Said[]).flatMap((x) => [x, ...(x.r ?? [])]), rows = ctx.all("SELECT handle h, text t, author a, club_id c FROM social_post WHERE career_id=? AND parent_id=? AND own_post=0", root.id) as Row[];
  const target = to ? ([...thread, ...rows] as Row[]).find((x) => x.h === to) : undefined, tag = target && !text.startsWith("@") ? `@${to} ` : "";
  const add = (h: string, author: string, t: string, likes: number, club?: string) => ctx.add("social_post", { date: ctx.date, author, handle: h, kind: "comment", text: t, likes: Math.round(likes), parent_id: root.id, club_id: club });
  ctx.add("social_post", { date: ctx.date, author: me, handle: "du", own_post: 1, kind: "comment", text: `${tag}${text}`, likes: rng.int(5, 400), parent_id: root.id });
  // Fremde Beiträge: Es antwortet, wen du ansprichst, sonst wer den Beitrag geschrieben hat. Unter eigenen Beiträgen meldet sich jemand aus den Kommentaren.
  const h: string | undefined = target?.h ?? (!root.own_post && famousBy.has(root.handle) ? root.handle : undefined), f = h ? famousBy.get(h) : undefined, folk = h ? folkBy.get(h) : undefined;
  if (h && rng.chance(0.85)) {
    const lang = f ? (isGerman(f) ? "de" : "en") : folk && folk.lang !== "de" ? "en" : "de", kind = f ? "creator" : /overrated|handbremse|war nix|ohne plan|beweise es/i.test(target?.t ?? "") ? "critic" : "folk";
    add(h, f?.n ?? folk?.n ?? target?.a ?? h, target?.c ? fresh(ctx, "fans", CLUB_SAYS, rng) : fresh(ctx, "fans", f?.kind === "star" ? STAR_TO_YOU[(f.lang ?? "en") as StarTongue] : TO_YOU[kind][lang], rng), f ? f.reach * 0.02 * rng.range(0.5, 2) : rng.int(2, 240), target?.c);
  }
  const others = FOLK.filter((x) => x.lang === "de" && x.h !== h && !thread.some((y) => y.h === x.h) && !rows.some((y) => y.h === x.h));
  for (let i = h ? (rng.chance(0.45) ? 1 : 0) : rng.int(1, 2); i > 0 && others.length; i--) { const w = others.splice(rng.int(0, others.length - 1), 1)[0]!; add(w.h, w.n, fresh(ctx, "fans", h ? SELF : [...SELF, ...TO_YOU.folk.de], rng), rng.int(0, 90)); }
}
