import type { Row } from "../db/store.ts";
import { addDays, diffDays } from "../../shared/dates.ts";
import { weight } from "../../shared/rounds.ts";
import { outcome } from "../../shared/stats.ts";
import { MOMENTS, SWAP, type Moment, type Pick, type Tag } from "../data/moments.ts";
import { clamp, type Ctx, type Source, UserError } from "./context.ts";
import { applyEffects, describeEffect } from "./effects.ts";
import { book } from "./finance.ts";
import { fill, money } from "./fmt.ts";
import { farFrom } from "./homes.ts";
import { hasJersey, jerseyPrice, takeJersey } from "./jerseys.ts";
import { fanPost } from "./media.ts";
import { schedule } from "./schedule.ts";
import { discuss } from "./social.ts";
import { voiceOf } from "./voices.ts";

/** So lange kommt dieselbe Situation auf keinen Fall wieder. Danach zuerst das, was am längsten her ist. */
const REST = 75, KEEP = 400;
const byId = new Map(MOMENTS.map((m) => [m.id, m]));
const share = (ctx: Ctx) => clamp((ctx.cfg.momentsPerWeek / 7) * ctx.frequency, 0, 0.9);
const castFor = (ctx: Ctx, m: Moment): Row[] => cast(ctx, m).filter((p) => !m.near || !farFrom(ctx, p));
function cast(ctx: Ctx, m: Moment): Row[] {
  if (!m.who) return [];
  return m.who === "partner" ? ctx.people("family", "friend").filter((p) => voiceOf(p) === "partner") : m.who === "family" || m.who === "friend" ? ctx.people(m.who).filter((p) => voiceOf(p) !== "partner") : ctx.people(m.who);
}
const close = (ctx: Ctx) => ctx.store.run("UPDATE moment SET status='gone' WHERE career_id=? AND status IN ('open','later')", ctx.id);
/** Wählt eine Situation, die zum Tag passt und lange nicht dran war. */
function spawn(ctx: Ctx, tags: Tag[], vars: Row, src?: Source): Row | undefined {
  const last = new Map(ctx.all("SELECT key, MAX(date) d FROM moment WHERE career_id=? GROUP BY key").map((x) => [x.key, x.d as string])), used = (k: string) => (last.get(k) ?? "") > addDays(ctx.date, -REST), rng = ctx.rng("momentpick", ctx.date, tags.join());
  const pool = MOMENTS.filter((m) => m.on.some((t) => tags.includes(t)) && (!m.mode || (m.mode === "p") === ctx.isPlayer) && !used(m.id) && (!m.who || castFor(ctx, m).length));
  if (!pool.length) return;
  const unseen = pool.filter((m) => !last.has(m.id)), old = [...pool].sort((a, b) => last.get(a.id)?.localeCompare(last.get(b.id) ?? "") || 0).slice(0, 4), m = rng.pick(unseen.length ? unseen : old), p = m.who ? rng.pick(castFor(ctx, m)) : undefined;
  close(ctx);
  return ctx.add("moment", { date: ctx.date, key: m.id, vars, person_id: p?.id, status: "open", source_type: src?.type, source_id: src?.id });
}
export function dailyMoment(ctx: Ctx) {
  close(ctx); // Wer gestern nicht geantwortet hat, hat die Gelegenheit verpasst. Ohne Folgen.
  if (ctx.date.endsWith("-01")) {
    ctx.store.run("DELETE FROM moment WHERE career_id=? AND date<?", ctx.id, addDays(ctx.date, -KEEP));
    ctx.store.run("DELETE FROM alert WHERE career_id=? AND date<?", ctx.id, addDays(ctx.date, -75));
  }
  if (!ctx.rng("moment", ctx.date).chance(share(ctx))) return;
  const d = schedule(ctx, ctx.date, 1)[0]!;
  if (d.kind === "trip" || d.played) return;
  spawn(ctx, [d.kind === "match" ? (d.away ? "away" : "home") : ctx.career.club_id ? d.kind : "free"], { opp: d.opp });
}
/** Direkt nach dem Abpfiff: Tauschangebot bei besonderen Spielen, sonst manchmal eine Szene am Rand. */
export function matchMoment(ctx: Ctx, m: Row, comp: Row) {
  if (m.date !== ctx.date || m.revision || comp.type === "friendly" || (ctx.isPlayer && (!m.minutes || (m.injury && m.injury_days))) || !ctx.cfg.momentsPerWeek) return;
  const src = { type: "match", id: m.id }, rng = ctx.rng("aftermatch", m.id), big = weight(comp.name, comp.type, m.round), price = jerseyPrice(ctx, m, "swap");
  if (ctx.isPlayer && m.team === "club") {
    const last = ctx.one("SELECT MAX(date) d FROM moment WHERE career_id=? AND key='trikot'")?.d, rival = ctx.one("SELECT prestige FROM club WHERE career_id=? AND name=? COLLATE NOCASE", m.opponent)?.prestige ?? 0;
    const known = ctx.one("SELECT j.id FROM jersey j JOIN match x ON x.id=j.match_id WHERE j.career_id=? AND j.kind='swap' AND x.opponent=? COLLATE NOCASE", m.opponent);
    if ((big || m.derby || m.goals >= 3 || rival >= 78) && !known && (big >= 2 || !last || diffDays(last, m.date) >= 9) && ctx.balance() >= price && rng.chance(big >= 2 ? 1 : 0.75)) { close(ctx); ctx.add("moment", { date: ctx.date, key: "trikot", vars: { opp: m.opponent, match: m.id, v: rng.int(0, SWAP.text.length - 1) }, status: "open", source_type: "match", source_id: m.id }); return; }
  }
  if (!rng.chance(Math.min(0.75, share(ctx) * 1.2))) return;
  const o = outcome(m as any), tags: Tag[] = [o > 0 ? "win" : o < 0 ? "loss" : "draw"]; if (m.goals) tags.push("goal");
  spawn(ctx, tags, { opp: m.opponent }, src);
}
const cost = (p: Pick) => (p.bad ? 0 : Math.max(0, -Number(p.e.find((e) => e.startsWith("money-"))?.slice(5) ?? 0)));
/** So sieht eine Situation in der App aus. */
export function momentCard(ctx: Ctx, r: Row): Row | null {
  const p = r.person_id ? ctx.one("SELECT id, name, role FROM person WHERE career_id=? AND id=?", r.person_id) : null;
  if (r.key === "trikot") {
    const m = ctx.one("SELECT * FROM match WHERE career_id=? AND id=?", r.vars.match); if (!m) return null;
    const price = jerseyPrice(ctx, m, "swap");
    return { id: r.id, date: r.date, status: r.status, choice: r.choice, title: SWAP.title, text: fill(SWAP.text[r.vars.v ?? 0]!, { opp: m.opponent, price: money(price) }), match: m.id, picks: [{ label: "Heimtrikot tauschen", cost: price }, { label: "Auswärtstrikot tauschen", cost: price }, { label: "Nein, behalten", cost: 0 }] };
  }
  const m = byId.get(r.key); if (!m) return null;
  const say = (t: string) => fill(t, { ...r.vars, p: p?.name });
  return { id: r.id, date: r.date, status: r.status, choice: r.choice, title: say(m.title), text: say(m.text), person: p ?? null, picks: m.picks.map((x) => ({ label: say(x.l), cost: cost(x) })) };
}
export function answerMoment(ctx: Ctx, id: string, i: number): { text: string; effects: string[]; jersey?: string } {
  const r = ctx.get("moment", id, "Situation"); if (!["open", "later"].includes(r.status)) throw new UserError("Das ist schon vorbei.");
  const src = { type: "moment", id };
  if (r.key === "trikot") {
    const yes = i < 2, rng = ctx.rng("swap", id), text = rng.pick(yes ? SWAP.yes : SWAP.no), j = yes ? takeJersey(ctx, { match_id: r.vars.match, kind: "swap", kit: i ? "away" : "home" }) : undefined;
    ctx.save("moment", id, { status: "done", choice: yes ? "Getauscht" : "Behalten" });
    return { text, effects: j ? [`Konto −${money(j.price)}`] : [], jersey: j?.id };
  }
  const m = byId.get(r.key), p = m?.picks[i]; if (!m || !p) throw new UserError("Auswahl nicht verfügbar");
  const who = r.person_id ? ctx.one("SELECT name FROM person WHERE career_id=? AND id=?", r.person_id)?.name : undefined, coach = ctx.person("coach"), say = (t: string) => fill(t, { ...r.vars, p: who });
  if (cost(p) > ctx.balance()) throw new UserError(`Dafür reicht dein Konto nicht. Es kostet ${money(cost(p))}.`);
  const rng = ctx.rng("momentdo", id, i), out = p.bad && rng.chance(p.bad.p) ? p.bad : p, title = say(m.title), cast: Record<string, string> = { ...(r.person_id ? { p: r.person_id } : {}), ...(coach ? { coach: coach.id } : {}) };
  // Kleine Beträge laufen bar über den Tisch, also ohne Steuer und Provision.
  const cash = out.e.filter((e) => e.startsWith("money")).reduce((s, e) => s + Number(e.slice(5)), 0), rest = out.e.filter((e) => !e.startsWith("money"));
  if (cash) book(ctx, { amount: Math.max(cash, -Math.max(0, ctx.balance())), category: "event", text: title, key: `moment:${id}`, src });
  applyEffects(ctx, rest, { cast, reason: title, src });
  if (p.post && out === p && !ctx.one("SELECT id FROM social_post WHERE career_id=? AND text=?", p.post)) discuss(ctx, fanPost(ctx, p.post, "fan", rng, src).id);
  ctx.save("moment", id, { status: "done", choice: say(p.l) });
  const names = { p: who ?? "", coach: coach?.name ?? "Trainer" };
  return { text: say(out.t), effects: out.e.map((e) => describeEffect(e, names)).filter((x): x is string => !!x) };
}
