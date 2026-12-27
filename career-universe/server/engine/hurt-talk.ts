import type { Row } from "../db/store.ts";
import { addDays, diffDays, fmtDate } from "../../shared/dates.ts";
import { fitsFar } from "../data/far.ts";
import { FIT_AGAIN, HURT_AFTER, HURT_BACK, HURT_FINALE, HURT_NEWS, type HurtVoice } from "../data/hurt.ts";
import type { Talk } from "../data/smalltalk.ts";
import { outcome } from "../../shared/stats.ts";
import { deliver } from "./chat.ts";
import type { Ctx, Source } from "./context.ts";
import { fill } from "./fmt.ts";
import { farFrom } from "./homes.ts";
import { daysLeft, type Hurt } from "./injury.ts";
import type { Rng } from "./rng.ts";
import { closeMates } from "./team.ts";
import { fresh, pattern, voiceOf } from "./voices.ts";

type Vars = Record<string, string | undefined>;
export function hurtVars(ctx: Ctx, h: Hurt): Vars {
  const n = daysLeft(ctx, h); return { what: h.name, days: n > 1 ? String(n) : undefined, back: fmtDate(h.until).slice(0, 6), first: ctx.self().name.split(" ")[0] };
}
/** Schickt einen Text, den diese Person lange nicht benutzt hat. Ist alles gesagt, bleibt es still. */
function tell(ctx: Ctx, p: Row, pool: Talk[] | undefined, rng: Rng, vars: Vars, src?: Source) {
  const said = ctx.all("SELECT text t FROM message WHERE career_id=? AND person_id=? AND direction='in' AND date>=?", p.id, addDays(ctx.date, -240)).map((x) => x.t as string), far = farFrom(ctx, p), partner = voiceOf(p) === "partner";
  const l = (pool ?? []).filter((t) => !([t.t, ...t.a, ...t.b].join(" ").match(/\{(\w+)\}/g) ?? []).some((k) => !vars[k.slice(1, -1)]) && (!far || fitsFar(t, partner)) && !said.some((x) => pattern(t.t).test(x)));
  if (!l.length) return;
  const text = fresh(ctx, p, l.map((t) => t.t), rng), t = l.find((x) => x.t === text)!, say = (x: string) => fill(x, vars);
  deliver(ctx, p, say(t.t), { src, options: [{ id: "a", label: say(t.a[0]), effects: ["sympathy.p+2", "morale+1"], reply: say(t.a[1]) }, { id: "b", label: say(t.b[0]), effects: ["sympathy.p+1"], reply: say(t.b[1]) }] });
}
const circle = (ctx: Ctx) => { const l = ctx.people("family", "friend").filter((p) => (p.sympathy ?? 50) >= 25), close = closeMates(ctx); return { love: l.filter((p) => voiceOf(p) === "partner"), rest: l.filter((p) => voiceOf(p) !== "partner"), mates: ctx.people("teammate").filter((p) => close.has(p.id)) }; };
const by = <T>(pool: Record<HurtVoice, T>, p: Row) => pool[voiceOf(p) as HurtVoice];
/** Es hat sich herumgesprochen: einmal, von den Leuten, die es angeht. */
export function hurtNews(ctx: Ctx, h: Hurt, src?: Source) {
  const rng = ctx.rng("hurt", h.since, h.name), v = hurtVars(ctx, h), c = circle(ctx), coach = ctx.person("coach");
  for (const p of [...c.love, ...(c.rest.length ? rng.sample(c.rest, 2) : []), ...(c.mates.length && rng.chance(0.7) ? [rng.pick(c.mates)] : [])]) tell(ctx, p, by(HURT_NEWS, p), rng, v, src);
  if (coach) tell(ctx, coach, HURT_NEWS.coach, rng, v, src);
}
/** Nach einem Spiel, bei dem du verletzt gefehlt hast. */
export function hurtAfterMatch(ctx: Ctx, m: Row, h: Hurt, rng: Rng, src: Source) {
  const o = outcome(m as any), pool = HURT_AFTER[o > 0 ? "win" : o < 0 ? "loss" : "draw"], v = { ...hurtVars(ctx, h), opp: m.opponent, s: `${m.gf}:${m.ga}` }, c = circle(ctx), coach = ctx.person("coach");
  for (const p of [...(rng.chance(0.55) ? c.love : []), ...(c.rest.length && rng.chance(0.25) ? [rng.pick(c.rest)] : []), ...(c.mates.length && rng.chance(0.3) ? [rng.pick(c.mates)] : [])]) tell(ctx, p, by(pool, p), rng, v, src);
  if (coach && m.team === "club" && rng.chance(0.2)) tell(ctx, coach, pool.coach, rng, v, src);
}
/** Endspiel, und du warst verletzt: Alle denken an dich, keiner fragt nach deinem Spiel. */
export function hurtFinale(ctx: Ctx, h: Hurt, won: boolean, rng: Rng, src: Source) {
  const pool = HURT_FINALE[won ? "won" : "lost"], v = hurtVars(ctx, h), c = circle(ctx), parents = c.rest.filter((p) => voiceOf(p) === "parent"), near = c.rest.filter((p) => voiceOf(p) !== "parent"), mates = ctx.people("teammate"), coach = ctx.person("coach");
  for (const p of c.love) tell(ctx, p, pool.partner, rng, v, src);
  if (parents.length) tell(ctx, rng.pick(parents), pool.parent, rng, v, src);
  if (near.length) tell(ctx, rng.pick(near), pool.near, rng, v, src);
  if (mates.length) tell(ctx, rng.pick(mates), pool.mate, rng, v, src);
  if (coach) tell(ctx, coach, pool.coach, rng, v, src);
}
/** Wieder fit nach mindestens einer Woche: Wer dich vermisst hat, sagt was. */
export function fitAgain(ctx: Ctx, since: string) {
  if (diffDays(since, ctx.date) < 7) return;
  const rng = ctx.rng("fit", ctx.date), v = { first: ctx.self().name.split(" ")[0] }, coach = ctx.person("coach");
  for (const p of circle(ctx).love) tell(ctx, p, FIT_AGAIN.partner, rng, v);
  if (coach) tell(ctx, coach, FIT_AGAIN.coach, rng, v);
}
export const backText = (ctx: Ctx, p: Row, h: Hurt) => { const v = hurtVars(ctx, h); return fill(fresh(ctx, p, HURT_BACK.filter((t) => v.days || !t.includes("{days}")), ctx.rng("back", p.id, ctx.date)), v); };
