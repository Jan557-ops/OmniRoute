import type { Row } from "../db/store.ts";
import { addDays, ageAt, diffDays, monthsBetween } from "../../shared/dates.ts";
import { allTemplates, findTemplate } from "../story/index.ts";
import { describeCondition, evalCondition, type Choice, type Template } from "../story/schema.ts";
import { Ctx, UserError, type Source } from "./context.ts";
import { applyEffects, describeEffect } from "./effects.ts";
import { activeDeals, assets } from "./finance.ts";
import { fill } from "./fmt.ts";
import { formOf } from "./market.ts";
import { publish } from "./media.ts";
import { transferWindow } from "./transfers.ts";
import { currentRank, squad } from "./coach.ts";

export function storyFacts(ctx: Ctx): Record<string, number | null> {
  const s = ctx.state(), p = ctx.profile(), c = ctx.contract(), coach = ctx.person("coach"), agent = ctx.person("agent");
  const ms = ctx.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' ORDER BY date DESC, rowid DESC", ctx.season.id);
  const apps = ms.filter((m) => m.minutes > 0), last6 = ms.slice(0, 6), sum = (l: Row[], k: string) => l.reduce((a, m) => a + (m[k] ?? 0), 0);
  const w = ms.findIndex((m) => m.gf > m.ga), nw = ms.findIndex((m) => m.gf <= m.ga), within = (d: number) => ms.filter((m) => diffDays(m.date, ctx.date) <= d);
  const cnt = (sql: string, ...a: any[]) => ctx.one(sql, ...a)!.n as number;
  const joined = ctx.one("SELECT MIN(start_date) d FROM contract WHERE career_id=? AND club_id=? AND status='active'", ctx.career.club_id)?.d ?? ctx.career.start_date;
  const cs = ctx.isPlayer ? undefined : ctx.one("SELECT * FROM club_state WHERE career_id=? AND club_id=?", ctx.career.club_id), list = ctx.isPlayer ? [] : squad(ctx), a = assets(ctx);
  return {
    age: ctx.age(), form: ms.length >= 3 ? formOf(ctx) : null, apps: ctx.isPlayer ? apps.length : ms.length, goals: sum(apps, "goals"), assists: sum(apps, "assists"), goals5: apps.length >= 5 ? sum(apps.slice(0, 5), "goals") : null, matches: ms.length,
    noWin: w < 0 ? ms.length : w, winRun: nw < 0 ? ms.length : nw, minutesShare: last6.length >= 4 && ctx.isPlayer && last6.every((m) => m.minutes != null) ? (sum(last6, "minutes") / (last6.length * 90)) * 100 : null, contractMonths: c ? monthsBetween(ctx.date, c.end_date) : null,
    marketValue: p?.market_value ?? null, wage: c?.wage ?? null, reputation: s.reputation, media: s.media, fans: s.fans, morale: s.morale, fitness: s.fitness, board: s.board, followers: s.followers, balance: a.cash, netWorth: a.total,
    trustCoach: coach ? (ctx.relation(coach.id)?.trust ?? null) : null, trustAgent: agent ? (ctx.relation(agent.id)?.trust ?? null) : null, rank: ctx.career.club_id ? currentRank(ctx) : null, monthsAtClub: monthsBetween(joined, ctx.date), month: +ctx.date.slice(5, 7), windowOpen: +transferWindow(ctx.date).open, injured: +(!!s.injury_until && s.injury_until > ctx.date),
    sponsors: activeDeals(ctx).length, interest: cnt("SELECT COUNT(*) n FROM transfer_interest WHERE career_id=? AND stage<>'cold'"), rejected: cnt("SELECT COUNT(*) n FROM transfer_offer WHERE career_id=? AND status='rejected' AND kind='transfer' AND closed_date>?", addDays(ctx.date, -180)),
    nominated: +(ctx.one("SELECT status FROM national_status WHERE career_id=?")?.status === "squad"), formerClubs: cnt("SELECT COUNT(DISTINCT club_id) n FROM contract WHERE career_id=? AND club_id<>? AND status IN ('ended','expired','terminated')", ctx.career.club_id ?? ""),
    owned: cnt("SELECT COUNT(*) n FROM property WHERE career_id=? AND status='owned'"), cars: cnt("SELECT COUNT(*) n FROM vehicle WHERE career_id=? AND status IN ('owned','rented')"), businesses: cnt("SELECT COUNT(*) n FROM business WHERE career_id=? AND status='owned'"),
    squadSize: list.length, unhappy: list.filter((x) => x.morale < 35).length, careerMonths: monthsBetween(ctx.career.start_date, ctx.date), clubCash: cs ? ctx.balance("club") : null, image: cs?.image ?? null, academy: cs?.academy ?? null,
    posts: cnt("SELECT COUNT(*) n FROM social_post WHERE career_id=? AND own_post=1 AND date>?", addDays(ctx.date, -30)), interviews: cnt("SELECT COUNT(*) n FROM interview WHERE career_id=? AND status='done' AND date>?", addDays(ctx.date, -60)),
    derbyWin: +within(14).some((m) => m.derby && m.gf > m.ga), redCard: +within(14).some((m) => m.red), hattrick: +within(14).some((m) => m.goals >= 3), bigLoss: +within(10).some((m) => m.ga - m.gf >= 3),
  };
}

/** Besetzt eine Rolle mit einer vorhandenen Person. `preset` hält Personen aus der Vorgeschichte einer Ereigniskette fest. */
function castRole(ctx: Ctx, spec: string, used: Set<string>, key: string): Row | undefined {
  const [role, q] = spec.split(".") as [string, string?];
  let pool: Row[];
  if (role === "squad") {
    pool = squad(ctx);
    const age = (p: Row) => (p.birth_date ? ageAt(p.birth_date, ctx.date) : 25);
    if (q === "unhappy") pool = pool.filter((p) => p.morale < 50); else if (q === "young") pool = pool.filter((p) => age(p) <= 21); else if (q === "old") pool = pool.filter((p) => age(p) >= 31);
    else if (q === "captain") pool = pool.filter((p) => p.captain); else if (q === "council") pool = pool.filter((p) => p.council); else if (q === "star") pool = pool.slice(0, 2); else if (q === "bench") pool = pool.filter((p) => ["Rotationsspieler", "Ergänzungsspieler"].includes(p.squad_role));
  } else if (role === "staff") pool = ctx.people("staff").filter((p) => p.staff_role === q);
  else if (role === "former") pool = ctx.people("former").filter((p) => p.club_id && p.club_id !== ctx.career.club_id && (q ? p.former_role === q : ["coach", "teammate", "squad", "board"].includes(p.former_role)));
  else {
    pool = ctx.people(role);
    const age = (p: Row) => ageAt(p.birth_date, ctx.date);
    if (q === "young") pool = pool.filter((p) => age(p) <= 21); else if (q === "old") pool = pool.filter((p) => age(p) >= 30); else if (q === "rival") pool = pool.filter((p) => /Konkurrent/.test(p.bio ?? ""));
    else if (q === "friend") pool = [...pool].sort((a, b) => b.sympathy - a.sympathy).slice(0, 2); else if (q === "cold") pool = [...pool].sort((a, b) => a.sympathy - b.sympathy).slice(0, 2);
  }
  pool = pool.filter((p) => !used.has(p.id));
  return pool.length ? ctx.rng("cast", ctx.date, key, spec).pick(pool) : undefined;
}
export function cast(ctx: Ctx, t: Template, preset: Record<string, string> = {}): Record<string, string> | null {
  const out: Record<string, string> = {}, used = new Set<string>();
  for (const [k, spec] of Object.entries(t.cast)) {
    const fixed = preset[k] ? ctx.one("SELECT * FROM person WHERE career_id=? AND id=?", preset[k]) : undefined;
    const p = fixed ?? castRole(ctx, spec, used, `${t.id}:${k}`);
    if (!p) return null;
    out[k] = p.id; used.add(p.id);
  }
  for (const r of ["coach", "agent"]) if (!out[r]) { const p = ctx.person(r); if (p) out[r] = p.id; }
  return out;
}
function vars(ctx: Ctx, c: Record<string, string>): Record<string, string> {
  const v: Record<string, string> = { me: ctx.self().name, club: ctx.club()?.name ?? "dein Verein", coach: "der Trainer", agent: "dein Berater", sponsor: activeDeals(ctx)[0]?.name ?? "ein Sponsor", formerClub: "" };
  let fc: string | undefined;
  for (const [k, id] of Object.entries(c)) { const p = ctx.one("SELECT name, role, club_id FROM person WHERE career_id=? AND id=?", id); if (p) { v[k] = p.name; if (p.role === "former" && p.club_id) fc = p.club_id; } }
  const f = fc ?? ctx.one("SELECT club_id FROM contract WHERE career_id=? AND club_id<>? AND status IN ('ended','expired') ORDER BY end_date DESC LIMIT 1", ctx.career.club_id ?? "")?.club_id;
  v.formerClub = f ? (ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", f)?.name ?? "dein alter Verein") : "dein alter Verein";
  return v;
}

export const monthlyEventChance = (ctx: Ctx) => ctx.cfg.eventsPerMonth * ctx.frequency;
/** Ereignisse auf dem Platz, im Training oder um deine Form. Die pausieren, solange du verletzt bist. */
const PITCH = new Set(["p_neglected_mate", "p_mentor", "p_rival_rises", "p_captain_vote", "p_prank", "p_penalty_dispute", "p_tactic_change", "p_coach_talk", "p_burnout", "p_scoring_drought", "p_hot_streak", "p_derby_hero", "p_nat_snub", "p_nat_first", "p_two_nations", "p_sponsor_renegotiate"]);
export function eligible(ctx: Ctx, facts = storyFacts(ctx)): Template[] {
  const last = new Map(ctx.all("SELECT template_id, MAX(date) d FROM event_instance WHERE career_id=? GROUP BY template_id").map((r) => [r.template_id, r.d as string]));
  const planned = new Set(ctx.all("SELECT payload_json FROM scheduled WHERE career_id=? AND status='open' AND kind='event'").map((r) => r.payload.template));
  return allTemplates(ctx).filter((t) => !t.chainOnly && !(facts.injured && PITCH.has(t.id)) && (t.mode === "both" || t.mode === ctx.career.mode) && !planned.has(t.id) && !(last.has(t.id) && diffDays(last.get(t.id)!, ctx.date) < t.cooldownDays) && t.conditions.every((c) => evalCondition(c, facts, (n) => ctx.flag(n))));
}
/** Tageswurf der Story-Engine: seltene, gewichtete Auswahl mit Mindestabstand – kein Dauerdrama. */
export function rollStory(ctx: Ctx) {
  const last = ctx.one("SELECT MAX(date) d FROM event_instance WHERE career_id=? AND parent_id IS NULL")?.d;
  if (last && diffDays(last, ctx.date) < ctx.cfg.minDaysBetweenEvents) return;
  if (ctx.one("SELECT COUNT(*) n FROM event_instance WHERE career_id=? AND status='open'")!.n >= 3) return;
  const rng = ctx.rng("story", ctx.date), p = monthlyEventChance(ctx) / Math.max(4, 30.4 - ctx.cfg.minDaysBetweenEvents * monthlyEventChance(ctx));
  if (!rng.chance(Math.min(p, 0.6))) return;
  const pool = eligible(ctx), weight = (t: Template) => t.weight * (t.rare ? 0.35 * ctx.cfg.rareFactor : 1) * (1 + t.conditions.length * 0.12);
  const total = pool.reduce((a, t) => a + weight(t), 0);
  const recent = new Set(ctx.all("SELECT category FROM event_instance WHERE career_id=? ORDER BY date DESC LIMIT 2").map((r) => r.category));
  for (let i = 0; i < 6 && pool.length; i++) {
    const t = rng.weighted(pool, (x) => weight(x) * (recent.has(x.category) ? 0.45 : 1));
    if (!t) return;
    const c = cast(ctx, t);
    if (c) { spawnEvent(ctx, t, c, { probability: total ? weight(t) / total : 1 }); return; }
    pool.splice(pool.indexOf(t), 1);
  }
}
export function spawnEvent(ctx: Ctx, t: Template, c: Record<string, string>, o: { probability?: number; parent?: Row; src?: Source } = {}): Row {
  const v = vars(ctx, c), f = (s: string) => fill(s, v);
  const trigger = o.parent ? `Folge von „${o.parent.title}“ (${o.parent.choice})` : t.conditions.length ? t.conditions.map(describeCondition).join(" · ") : "Kann jederzeit eintreten";
  const choices = t.choices.map((x) => ({ ...x, label: f(x.label), outcome: f(x.outcome), later: x.later.map((l) => ({ ...l, text: f(l.text) })) }));
  const e = ctx.add("event_instance", { template_id: t.id, title: f(t.title), category: t.category, date: ctx.date, due: addDays(ctx.date, t.days), status: "open", text: f(t.text), background: f(t.background), trigger_text: trigger, probability: Math.round((o.probability ?? 1) * 1000) / 1000, cast: c, choices, chain_id: o.parent?.chain_id ?? "", parent_id: o.parent?.id, source_type: o.src?.type, source_id: o.src?.id });
  if (!o.parent) ctx.save("event_instance", e.id, { chain_id: e.id });
  ctx.task(`Entscheidung: ${f(t.title)}`, { due: e.due, link: "story", dedupe: `event:${e.id}`, src: o.src });
  ctx.note("story", f(t.title), `story?e=${e.id}`, { level: 3, detail: f(t.text), src: { type: "event", id: e.id } });
  return e;
}
const seen = (ctx: Ctx, id: string) => ctx.store.run("UPDATE alert SET seen=1 WHERE career_id=? AND source_type='event' AND source_id=?", ctx.id, id);
export function decideEvent(ctx: Ctx, id: string, index: number): { outcome: string; effects: string[] } {
  const e = ctx.get("event_instance", id, "Ereignis");
  if (e.status !== "open") throw new UserError("Dieses Ereignis ist bereits entschieden.");
  const c = (e.choices as Choice[])[index];
  if (!c) throw new UserError("Entscheidung nicht verfügbar");
  const src = { type: "event", id }, names: Record<string, string> = {};
  for (const [k, pid] of Object.entries(e.cast as Record<string, string>)) names[k] = ctx.one("SELECT name FROM person WHERE career_id=? AND id=?", pid)?.name ?? k;
  applyEffects(ctx, c.effects, { cast: e.cast, reason: `${e.title}: ${c.label}${/Privatschaden/.test(c.outcome) ? " (Privatschaden)" : ""}`, src });
  if (c.memory && e.cast[c.memory.who]) ctx.remember(e.cast[c.memory.who], c.memory.text, c.memory.sentiment, src);
  for (const l of c.later) ctx.schedule(l.days, "effects", { effects: l.effects, text: l.text, cast: e.cast, title: e.title }, src);
  const rng = ctx.rng("follow", id, index);
  for (const n of c.next) if (rng.chance(n.chance)) { ctx.schedule(rng.int(...n.days), "event", { template: n.id, cast: e.cast, parent: id }, src); break; }
  ctx.save("event_instance", id, { status: "done", choice: c.label, outcome: c.outcome, resolved: ctx.date });
  ctx.closeTasks(`event:${id}`); seen(ctx, id);
  const list = c.effects.map((x) => describeEffect(x, names)).filter((x): x is string => !!x);
  ctx.decide("Story", e.title, c.label, `${c.outcome}${list.length ? ` (${list.join(", ")})` : ""}`, src);
  const t = findTemplate(ctx, e.template_id);
  if (e.parent_id || t?.rare) ctx.chronicle("story", e.title, `${c.label}. ${c.outcome}`, { info: "simulated", importance: t?.rare ? 2 : 1, src });
  if (c.effects.some((x) => /^(media|fans)[+-]([4-9]|1\d)/.test(x))) publish(ctx, { category: e.category === "Vorstand" || e.category === "Verein" ? "Verein" : "Gesellschaft", info: "simulated", headline: e.title, body: `${e.background} ${c.outcome}`.trim(), persons: [ctx.self().name], src });
  return { outcome: c.outcome, effects: list };
}
export function dailyStory(ctx: Ctx) {
  for (const s of ctx.all("SELECT * FROM scheduled WHERE career_id=? AND status='open' AND due<=? ORDER BY due", ctx.date)) {
    ctx.save("scheduled", s.id, { status: "done" });
    const src = { type: "event", id: s.source_id as string };
    if (s.kind === "effects") {
      applyEffects(ctx, s.payload.effects, { cast: s.payload.cast, reason: `Spätfolge von „${s.payload.title}“`, src });
      if (s.payload.text) { ctx.note("story", s.payload.text, "story"); ctx.chronicle("story", `Spätfolge: ${s.payload.title}`, s.payload.text, { info: "simulated", src }); }
    } else if (s.kind === "event") {
      const t = findTemplate(ctx, s.payload.template), parent = ctx.one("SELECT * FROM event_instance WHERE career_id=? AND id=?", s.payload.parent);
      if (!t || !parent) continue;
      // Personen der Vorgeschichte bleiben besetzt; hat sich ihre Rolle durch Wechsel aufgelöst, entfällt die Fortsetzung.
      const keep: Record<string, string> = {};
      let broken = false;
      for (const [k, spec] of Object.entries(t.cast)) {
        const prev = parent.cast[k] as string | undefined, p = prev ? ctx.one("SELECT * FROM person WHERE career_id=? AND id=?", prev) : undefined;
        if (!p) continue;
        const role = spec.split(".")[0]!, parentSpec = findTemplate(ctx, parent.template_id)?.cast[k];
        if (p.active && (p.role === role || (role === "former" && p.role !== "self"))) keep[k] = p.id;
        else if (parentSpec?.split(".")[0] === role) broken = true;
      }
      const c = broken ? null : cast(ctx, t, keep);
      if (c) spawnEvent(ctx, t, c, { parent, src: undefined });
    }
  }
  for (const e of ctx.all("SELECT id,title,cast_json FROM event_instance WHERE career_id=? AND status='open' AND due<?", ctx.date)) {
    ctx.save("event_instance", e.id, { status: "expired", outcome: ctx.rng("expired", e.id).pick(["Du hast dich nicht gemeldet. Irgendwann hat keiner mehr gefragt.", "Du hast es liegen lassen, die anderen haben es ohne dich geregelt.", "Keine Antwort ist auch eine. So wurde es jedenfalls verstanden.", "Das Thema hat sich ohne dich erledigt."]), resolved: ctx.date });
    ctx.closeTasks(`event:${e.id}`); seen(ctx, e.id);
    const first = Object.keys(e.cast).find((k) => !["coach", "agent"].includes(k)) ?? Object.keys(e.cast)[0];
    if (first) ctx.relate(e.cast[first], "trust", -2, `Keine Reaktion auf „${e.title}“`, { type: "event", id: e.id });
  }
  rollStory(ctx);
}
