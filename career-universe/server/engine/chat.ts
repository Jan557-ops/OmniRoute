import type { Row } from "../db/store.ts";
import { fmtDate } from "../../shared/dates.ts";
import { isFinal, split } from "../../shared/rounds.ts";
import { outcome } from "../../shared/stats.ts";
import { HURT_ADVICE } from "../data/hurt.ts";
import { FINALE } from "../data/plan.ts";
import { Ctx, UserError, type Source } from "./context.ts";
import { honourHeard } from "./honours.ts";
import { fill } from "./fmt.ts";
import { analyzeTone } from "./media.ts";
import { formOf } from "./market.ts";
import { applyEffects } from "./effects.ts";
import { askedPlan, dayFull, heard, inMood, outingsFor, planIn, sayNo, sayWhere } from "./outings.ts";
import type { PlanKind } from "../data/outings.ts";
import { abroad } from "./homes.ts";
import { backText, hurtAfterMatch, hurtFinale, hurtNews } from "./hurt-talk.ts";
import { hurtNow, hurtOn } from "./injury.ts";
import { ADVICE, AGAIN, COACH, DUNNO, fresh, group, HEART, isPrivate, JOKE, JOKED, MATE, MEET, pickFor, privateAfterMatch, REPLIES, THANKS, voiceOf } from "./voices.ts";

export interface Option { id: string; label: string; effects?: string[]; reply?: string; memory?: [string, number] }
export function deliver(ctx: Ctx, person: Row | undefined, text: string, o: { options?: Option[]; channel?: "chat" | "email"; subject?: string; src?: Source; link?: string; sender?: string } = {}): Row {
  return ctx.add("message", { channel: o.channel ?? "chat", person_id: person?.id, sender_name: o.sender ?? person?.name, direction: "in", date: ctx.date, subject: o.subject, text, options: o.options?.length ? o.options : null, link: o.link, source_type: o.src?.type, source_id: o.src?.id });
}
export const email = (ctx: Ctx, sender: string, subject: string, text: string, o: { src?: Source; link?: string; options?: Option[]; person?: Row } = {}) => deliver(ctx, o.person, text, { ...o, channel: "email", subject, sender });

/* ───────── Reaktionen nach Spielen ───────── */
/** Nach einem Endspiel schreiben alle, die nah dran sind, und zwar nur darüber. */
function finaleMessages(ctx: Ctx, m: Row, won: boolean) {
  const rng = ctx.rng("finale", m.id, m.revision), src = { type: "match", id: m.id }, fam = ctx.people("family", "friend").filter((p) => (p.sympathy ?? 50) >= 25), pick = (l: Row[]) => (l.length ? [rng.pick(l)] : []);
  const kind = (p: Row) => { const v = voiceOf(p); return v === "partner" || v === "parent" ? v : "near"; }, coach = ctx.isPlayer ? ctx.person(m.team === "national" ? "national_coach" : "coach") : undefined;
  const say: [Row, keyof (typeof FINALE)["won"]][] = [...fam.filter((p) => kind(p) === "partner").map((p) => [p, "partner"] as [Row, "partner"]), ...pick(fam.filter((p) => kind(p) === "parent")).map((p) => [p, "parent"] as [Row, "parent"]), ...pick(fam.filter((p) => kind(p) === "near")).map((p) => [p, "near"] as [Row, "near"]), ...(ctx.isPlayer && m.team === "club" ? pick(ctx.people("teammate")).map((p) => [p, "mate"] as [Row, "mate"]) : []), ...(coach ? [[coach, "coach"] as [Row, "coach"]] : [])];
  for (const [p, k] of say) {
    const pool = FINALE[won ? "won" : "lost"][k], t = fresh(ctx, p, pool.map((x) => x.t), rng), x = pool.find((y) => y.t === t)!;
    deliver(ctx, p, x.t, { src, options: [{ id: "a", label: x.a[0], effects: ["sympathy.p+3", "morale+1"], reply: x.a[1] }, { id: "b", label: x.b[0], effects: ["sympathy.p+2"], reply: x.b[1] }] });
  }
}
export function matchMessages(ctx: Ctx, m: Row) {
  const rng = ctx.rng("chat", m.id, m.revision), src = { type: "match", id: m.id };
  const first = ctx.self().name.split(" ")[0], comp = ctx.get("competition", m.competition_id);
  // Verletzt gefehlt oder gerade verletzt: Dann geht es um dich und nicht um deine Leistung.
  const out = ctx.isPlayer && !m.minutes ? hurtOn(ctx, m.date) : undefined, fell = ctx.isPlayer && m.minutes && m.injury && m.injury_days ? hurtNow(ctx) : undefined, final = isFinal(comp.name, comp.type, m.round) && !split(m.round).leg;
  if (final && (out ?? fell)) return hurtFinale(ctx, (out ?? fell)!, outcome(m as any) > 0, rng, src);
  if (fell) return hurtNews(ctx, fell, src);
  if (out) return hurtAfterMatch(ctx, m, out, rng, src);
  if (final) return finaleMessages(ctx, m, outcome(m as any) > 0);
  if (ctx.isPlayer) {
    if (m.team === "national") return;
    const coach = ctx.person("coach"), r = m.rating ?? 6.5;
    if (coach && rng.chance(r >= 8.2 || r < 5.8 ? 0.65 : 0.12)) {
      const say = (pool: string[]) => fill(fresh(ctx, coach, pool, rng), { first });
      if (!m.minutes) deliver(ctx, coach, say(COACH.bench), { src, options: [{ id: "work", label: "Ok, ich geb im Training Gas", effects: ["trust.p+2", "respect.p+1"], reply: "Das will ich sehen." }, { id: "why", label: "Woran liegt's?", effects: ["trust.p+1"], reply: "Am Rhythmus. Komm morgen vor dem Training kurz rein." }, { id: "angry", label: "Versteh ich ehrlich gesagt nicht", effects: ["trust.p-3", "morale-1"], reply: "Dann zeig es mir auf dem Platz und nicht am Handy.", memory: ["hat eine Nichtberücksichtigung offen kritisiert", -1] }] });
      else if (r >= 8.2) { const t = fresh(ctx, coach, COACH.thanks, rng), x = fresh(ctx, coach, COACH.more, rng); deliver(ctx, coach, say(m.goals >= 3 ? COACH.three : COACH.good), { src, options: [{ id: "team", label: t[0], effects: ["trust.p+2", "sympathy.p+1"], reply: t[1] }, { id: "more", label: x[0], effects: ["respect.p+2"], reply: x[1] }] }); }
      else if (r < 5.8) deliver(ctx, coach, say(COACH.bad), { src, options: [{ id: "own", label: "Geht auf mich", effects: ["trust.p+2", "respect.p+1"], reply: "Gut, dass du das selbst siehst. Haken dran." }, { id: "team", label: "Wir waren alle nicht gut", effects: ["trust.p-1"], reply: "Ich rede gerade mit dir." }, { id: "defend", label: "Seh ich anders", effects: ["trust.p-3"], reply: "Dann schau dir das Video an.", memory: ["hat Kritik nach einem schwachen Spiel zurückgewiesen", -1] }] });
    }
    const mates = ctx.people("teammate");
    if (mates.length && m.minutes && rng.chance(m.assists || m.goals ? 0.3 : 0.08)) {
      const t = rng.pick(mates), x = fresh(ctx, t, MATE.a, rng), y = fresh(ctx, t, MATE.b, rng);
      deliver(ctx, t, fresh(ctx, t, m.assists ? MATE.assist : m.goals ? MATE.goal : MATE.none, rng), { src, options: [{ id: "a", label: x[0], effects: ["sympathy.p+3", "trust.p+1"], reply: x[1] }, { id: "b", label: y[0], effects: ["sympathy.p+2"], reply: y[1] }] });
    }
    const big = m.goals >= 2 || m.derby, fam = ctx.people("family", "friend"), love = fam.filter((p) => voiceOf(p) === "partner"), rest = fam.filter((p) => voiceOf(p) !== "partner");
    for (const p of [...(rng.chance(big ? 0.75 : 0.4) ? love : []), ...(rest.length && rng.chance(big ? 0.5 : 0.12) ? [rng.pick(rest)] : [])]) {
      const x = privateAfterMatch(ctx, p, m, rng); deliver(ctx, p, x.text, { src, options: x.options });
    }
  } else {
    const bad = m.ga - m.gf >= 3, great = m.gf - m.ga >= 3;
    const board = ctx.person("board");
    if (board && (bad || great) && rng.chance(0.5)) deliver(ctx, board, bad ? `${first}, das ${m.gf}:${m.ga} gegen ${m.opponent} hat hier alle beschäftigt. Wie ordnen Sie das ein?` : `Glückwunsch zum ${m.gf}:${m.ga}. So stellen wir uns das vor.`, { src, options: bad ? [{ id: "resp", label: "Ich übernehme die Verantwortung.", effects: ["board+2", "respect.p+2"], reply: "Das schätze ich. Wir erwarten eine Reaktion." }, { id: "plan", label: "Wir haben die Fehler analysiert, der Plan steht.", effects: ["board+1", "trust.p+2"], reply: "Gut. Halten Sie mich auf dem Laufenden." }, { id: "squad", label: "Der Kader gibt aktuell nicht mehr her.", effects: ["board-3", "trust.p-3"], reply: "Das höre ich ungern. Sie haben ihn mit zusammengestellt.", memory: ["hat die Kaderqualität für eine Niederlage verantwortlich gemacht", -1] }] : [{ id: "thx", label: "Danke, das gehört der Mannschaft.", effects: ["sympathy.p+2"], reply: "Weiter so." }] });
    const asst = ctx.one("SELECT * FROM person WHERE career_id=? AND role='staff' AND staff_role='assistant' AND active=1");
    if (asst && rng.chance(0.12)) deliver(ctx, asst, m.possession != null && m.possession < 42 ? "Mir ist aufgefallen, dass wir zu wenig vom Ball hatten. Sollen wir den Spielaufbau diese Woche üben?" : "Ich habe die Szenen vom Spiel geschnitten. Schauen wir morgen gemeinsam drauf?", { src, options: [{ id: "y", label: "Ja, bereite das vor.", effects: ["trust.p+2", "respect.p+1"], reply: "Mache ich." }, { id: "n", label: "Diesmal nicht, Regeneration geht vor.", effects: ["respect.p+1"], reply: "Alles klar." }] });
  }
}

/* ───────── Vom Nutzer begonnene Gespräche ───────── */
type Topic = { id: string; label: string; roles: string[]; mode?: string; /** Nur gesund oder nur verletzt sinnvoll. */ when?: "fit" | "hurt"; effects: string[]; reply: (c: Ctx, p: Row) => string; memory?: [string, number]; good?: (c: Ctx, p: Row) => boolean; bad?: { effects: string[]; reply: string } };
const say = (c: Ctx, p: Row, pool: string[], k: string) => fresh(c, p, pool, c.rng("say", k, p.id, c.date, c.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=?", p.id)!.n));
const TOPICS: Topic[] = [
  { id: "minutes", label: "Ich will mehr spielen.", roles: ["coach"], mode: "player", when: "fit", effects: ["trust.p+2", "respect.p+2"], good: (c, p) => (formOf(c) ?? 6) >= 7.1 && p.trust > 40, reply: () => "Hast du dir verdient. Ich plan mit dir.", bad: { effects: ["trust.p-2"], reply: "Dann musst du mir mehr anbieten. Verschenken tu ich nichts." }, memory: ["wollte mehr Einsatzzeit", 0] },
  { id: "role", label: "Wie siehst du meine Rolle?", roles: ["coach", "national_coach"], mode: "player", effects: ["trust.p+1"], reply: (_c, p) => (p.trust > 70 ? "Du bist gesetzt. Mach dir da keinen Kopf." : p.trust > 45 ? "Du bist nah dran. Ich will das jetzt über Wochen sehen, nicht nur ein Spiel." : "Ehrlich? Im Moment bist du bei mir nicht vorne dran.") },
  { id: "extra", label: "Kann ich extra trainieren?", roles: ["coach"], mode: "player", when: "fit", effects: ["respect.p+2", "fitness-1", "trust.p+1"], reply: () => "Zwanzig Minuten nach dem Training, mehr nicht. Ich brauch dich am Wochenende." },
  { id: "back", label: "Wann bin ich wieder dabei?", roles: ["coach"], mode: "player", when: "hurt", effects: ["trust.p+1"], reply: (c, p) => backText(c, p, hurtNow(c)!) },
  { id: "market", label: "Tut sich was auf dem Markt?", roles: ["agent"], effects: ["trust.p+1"], reply: (c) => { const i = c.all("SELECT cl.name, t.stage FROM transfer_interest t JOIN club cl ON cl.id=t.club_id WHERE t.career_id=? AND t.stage<>'cold' ORDER BY t.score DESC LIMIT 3"); return i.length ? `${i.map((x) => x.name).join(", ")}. Mehr als Gerede ist das aber noch nicht.` : "Gerade nichts. Stört mich auch nicht, wir haben keine Eile."; } },
  { id: "renew", label: "Redest du mal mit dem Verein wegen meinem Vertrag?", roles: ["agent"], effects: ["trust.p+1", "flag.renewal_wish=1"], reply: () => "Mach ich. Stoß es im Transferzentrum unter „Vertrag“ an, ich sitz dann mit am Tisch." },
  { id: "thanks", label: "Danke dir für alles.", roles: ["agent", "coach", "teammate", "family", "friend", "staff", "board", "national_coach", "director", "squad"], effects: ["sympathy.p+2"], reply: (c, p) => say(c, p, pickFor(THANKS, voiceOf(p)), "thanks") },
  { id: "advice", label: "Was würdest du an meiner Stelle machen?", roles: ["agent", "family", "friend", "teammate", "staff"], effects: ["trust.p+2"], reply: (c, p) => { const f = formOf(c); return say(c, p, hurtNow(c) ? HURT_ADVICE[group(voiceOf(p)) === "near" ? "near" : "work"] : ADVICE[f == null ? "new" : f >= 7.4 ? "hot" : f < 6.5 ? "cold" : "mid"][group(voiceOf(p)) === "near" ? "near" : "work"], "advice"); } },
  { id: "meet", label: "Lust, was zu machen?", roles: ["family", "friend", "teammate"], effects: ["sympathy.p+4", "morale+1"], reply: (c, p) => dayFull(c, p, "ausgehen", "heute")?.text ?? say(c, p, pickFor(MEET, voiceOf(p)), "meet") },
  { id: "feedback", label: "Was kann ich besser machen?", roles: ["teammate", "staff", "director"], effects: ["respect.p+2"], reply: (c) => (c.isPlayer ? "Red mehr auf dem Platz. Wenn du laut bist, ziehen die anderen mit." : "Sag früher, warum du was entscheidest. Dann meckert auch keiner.") },
  { id: "budget", label: "Ich benötige mehr Mittel für den Kader.", roles: ["board"], mode: "coach", effects: ["board-1", "trust.p-1"], reply: () => "Bringen Sie mir einen konkreten Vorschlag. Im Modul „Vorstand“ können Sie eine Budgetverhandlung beantragen." },
  { id: "vision", label: "Wie zufrieden sind Sie mit der Entwicklung?", roles: ["board"], effects: ["trust.p+1"], reply: (c) => { const b = c.state().board; return b > 70 ? "Sehr zufrieden. Sie genießen unser volles Vertrauen." : b > 45 ? "Die Richtung stimmt, die Ergebnisse müssen folgen." : "Ich will offen sein: Der Druck wächst."; } },
  { id: "story", label: "Ich hätte eine Geschichte für dich.", roles: ["journalist"], effects: ["trust.p+3", "media+1"], reply: () => "Exklusiv? Dann ruf mich an." },
  { id: "distance", label: "Bitte halte dich an die Fakten.", roles: ["journalist"], effects: ["respect.p+2", "sympathy.p-2"], reply: () => "Ich schreib, was ich belegen kann. War nie anders." },
  { id: "praise", label: "Ich bin sehr zufrieden mit dir.", roles: ["squad"], mode: "coach", effects: ["trust.p+2", "sympathy.p+2", "playerMorale.p+4"], reply: () => "Danke, Trainer. Tut gut zu hören." },
  { id: "demand", label: "Ich erwarte mehr von dir.", roles: ["squad"], mode: "coach", effects: ["respect.p+2", "playerMorale.p-2"], good: (_c, p) => p.professionalism >= 50, reply: () => "Ok. Kommt nicht wieder vor.", bad: { effects: ["trust.p-3", "playerMorale.p-5"], reply: "Vielleicht sollten Sie erst mal auf die anderen schauen." } },
  { id: "partner", label: "Wie läuft die Zusammenarbeit aus Ihrer Sicht?", roles: ["sponsor"], effects: ["trust.p+2"], reply: () => "Professionell. Wir freuen uns, wenn die vereinbarten Beiträge pünktlich kommen." },
];
const fitting = (t: Topic, hurt: boolean) => !t.when || (t.when === "hurt") === hurt;
export const topicsFor = (ctx: Ctx, p: Row, hurt = !!hurtNow(ctx)) => TOPICS.filter((t) => t.roles.includes(p.role) && (!t.mode || t.mode === ctx.career.mode) && fitting(t, hurt)).map((t) => ({ id: t.id, label: t.label }));

function recall(ctx: Ctx, p: Row): string {
  if (group(voiceOf(p)) === "formal") return "";
  const told = ctx.all("SELECT text FROM message WHERE career_id=? AND person_id=? AND direction='in'", p.id).map((x) => x.text as string);
  const mem = ctx.all("SELECT * FROM memory WHERE career_id=? AND person_id=? AND date<? AND sentiment<>0 ORDER BY ABS(sentiment) DESC, date DESC LIMIT 5", p.id, ctx.date).map((m) => ({ m, you: toYou(m.text) })).filter((x) => x.you && !told.some((t) => t.includes(x.you!)));
  const rng = ctx.rng("recall", ctx.date, p.id, mem.length);
  if (!mem.length || !rng.chance(0.4)) return "";
  const { m, you } = rng.pick(mem);
  return m.sentiment > 0 ? ` Dass du ${you}, weiß ich übrigens noch.` : ` Dass du ${you}, hat mich schon geärgert.`;
}
/** Erinnerungen sind in der dritten Person gespeichert („hat …“) und werden für die direkte Anrede umgestellt. */
const toYou = (t: string): string | null => {
  const m = t.match(/^(hat|ist|wollte|war) ([^,]+)(,.+)?$/);
  return m ? `${m[2]!.trim()} ${{ hat: "hast", ist: "bist", wollte: "wolltest", war: "warst" }[m[1]!]}${m[3] ?? ""}` : null;
};
const FREE: Record<string, string[]> = { humble: ["sympathy.p+2", "trust.p+1"], confident: ["respect.p+2"], critical: ["sympathy.p-2", "trust.p-1"], emotional: ["sympathy.p+3"], evasive: [], neutral: ["sympathy.p+1"] };
export function answerMessage(ctx: Ctx, messageId: string, optionId: string) {
  const m = ctx.get("message", messageId, "Nachricht");
  if (m.answered) throw new UserError("Diese Nachricht wurde bereits beantwortet.");
  const o = (m.options as Option[] | null)?.find((x) => x.id === optionId);
  if (!o) throw new UserError("Antwort nicht verfügbar");
  ctx.save("message", m.id, { answered: optionId, is_read: 1 });
  const src = m.source_type === "match" ? { type: "match", id: m.source_id } : { type: "message", id: m.id };
  ctx.add("message", { channel: m.channel, person_id: m.person_id, direction: "out", date: ctx.date, subject: m.subject ? `Re: ${m.subject}` : null, text: o.label, is_read: 1, source_type: src.type === "match" ? "match" : null, source_id: src.type === "match" ? src.id : null });
  const p = m.person_id ? ctx.get("person", m.person_id) : undefined;
  applyEffects(ctx, o.effects ?? [], { cast: p ? { p: p.id } : {}, reason: `Antwort an ${p?.name ?? m.sender_name}: „${o.label}“`, src });
  if (p && o.memory) ctx.remember(p.id, o.memory[0], o.memory[1], src);
  if (o.reply) ctx.save("message", ctx.add("message", { channel: m.channel, person_id: m.person_id, sender_name: m.sender_name, direction: "in", date: ctx.date, subject: m.subject ? `Re: ${m.subject}` : null, text: o.reply, source_type: src.type === "match" ? "match" : null, source_id: src.type === "match" ? src.id : null }).id, { is_read: 1 });
}
export function startTopic(ctx: Ctx, personId: string, topicId: string): string {
  const p = { ...ctx.get("person", personId, "Person"), ...ctx.relation(personId), id: personId } as Row;
  const t = TOPICS.find((x) => x.id === topicId && x.roles.includes(p.role));
  if (!t) throw new UserError("Dieses Gesprächsthema passt nicht zu der Person.");
  if (!fitting(t, !!hurtNow(ctx))) throw new UserError(t.when === "fit" ? "Du bist gerade verletzt. Das geht erst, wenn du wieder fit bist." : "Du bist gar nicht verletzt.");
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: t.label, is_read: 1 });
  const last = ctx.one("SELECT date FROM decision WHERE career_id=? AND area='Gespräch' AND ref_id=? AND title=? ORDER BY date DESC LIMIT 1", p.id, t.label)?.date;
  const repeated = last && Date.parse(ctx.date) - Date.parse(last) < 21 * 86400000;
  const ok = !t.good || t.good(ctx, p);
  const branch = repeated ? { effects: [], reply: say(ctx, p, AGAIN[group(voiceOf(p))], "again") } : ok ? { effects: t.effects, reply: t.reply(ctx, p) + recall(ctx, p) } : t.bad!;
  applyEffects(ctx, branch.effects, { cast: { p: p.id }, reason: `Gespräch mit ${p.name}: „${t.label}“` });
  if (t.memory && !repeated) ctx.remember(p.id, ...t.memory);
  if (!repeated) ctx.decide("Gespräch", t.label, p.name, branch.reply, { type: "person", id: p.id });
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text: branch.reply, is_read: 1, plan: t.id === "meet" && !repeated ? "ausgehen" : null });
  return branch.reply;
}
export function freeText(ctx: Ctx, personId: string, text: string, aiReply?: string, aiPlan?: PlanKind): string {
  const p = ctx.get("person", personId, "Person"), r = ctx.relation(personId);
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text, is_read: 1 });
  const tone = analyzeTone(text), effects = FREE[tone]!, v = voiceOf(p);
  const today = ctx.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=? AND direction='out' AND date=?", p.id, ctx.date)!.n;
  if (today <= 2) applyEffects(ctx, effects, { cast: { p: p.id }, reason: `Freie Nachricht an ${p.name} (${tone})` });
  if (tone === "critical") ctx.remember(p.id, "hat mir in einer Nachricht deutliche Kritik geschrieben", -1);
  const tier = (r?.trust ?? 50) > 68 ? 2 : (r?.trust ?? 50) > 38 ? 1 : 0;
  const question = /\?\s*$/.test(text.trim());
  // Vorschlag wie „lass was essen gehen“: Unter dem Chat erscheint die Auswahl. Gebucht wird erst, was du dort bestätigst.
  const kind = planIn(text) ?? aiPlan, plan = kind && outingsFor({ ...p, id: p.id }, ctx.date, ctx.date, abroad(ctx)).some((o) => o.kind === kind) ? kind : null, yes = plan && inMood(r);
  const me = { ...p, id: p.id } as Row, plain = aiReply ? null : JOKE.test(text) && !kind && group(v) !== "formal" ? say(ctx, p, JOKED[group(v) as "near" | "work"], "joke") : honourHeard(ctx, me, text) ?? askedPlan(ctx, me, text) ?? heard(ctx, me, text);
  const reply = aiReply ?? (plan ? (yes ? (dayFull(ctx, me, plan, text)?.text ?? sayWhere(ctx, p)) : sayNo(ctx, p)) : plain ? plain : question && tone === "neutral" ? questionReply(ctx, { ...p, ...r, id: p.id }, text) : HEART.test(text) && isPrivate(v) ? "❤️" : say(ctx, p, REPLIES[tone]![group(v)][tier]!, tone) + (tone === "neutral" ? "" : recall(ctx, p)));
  // Mehrere kurze Nachrichten kommen einzeln an, wie im echten Chat.
  const lines = aiReply ? reply.split("\n").map((x) => x.trim()).filter(Boolean) : [reply];
  for (const [i, t] of lines.entries()) ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text: t, is_read: 1, ai: aiReply ? 1 : 0, plan: yes && i === lines.length - 1 ? plan : null });
  return reply;
}
function questionReply(ctx: Ctx, p: Row, text: string): string {
  const h = hurtNow(ctx); if (h && p.role === "coach" && /\bwann\b|einsatz|spielzeit|startelf|bank|wieder (dabei|fit|spielen)/i.test(text)) return backText(ctx, p, h);
  const by = (re: RegExp, id: string) => (re.test(text) ? TOPICS.find((t) => t.id === id && t.roles.includes(p.role)) : undefined);
  const t = by(/einsatz|spielzeit|startelf|bank/i, "role") ?? by(/wechsel|transfer|angebot|markt|verein/i, "market") ?? by(/zufrieden|entwicklung|stehe/i, "vision") ?? by(/rat|soll ich|meinst du/i, "advice") ?? by(/besser|verbessern|fehlt/i, "feedback");
  if (t) return t.reply(ctx, p);
  const next = ctx.one("SELECT opponent,date FROM match WHERE career_id=? AND status='planned' AND date>=? ORDER BY date LIMIT 1", ctx.date);
  if (/nächst|gegner|spiel/i.test(text) && next) return fill(hurtOn(ctx, next.date) ? "{o}, am {d}. Aber ohne dich, du bist noch verletzt." : "{o}, am {d}.", { d: fmtDate(next.date), o: next.opponent });
  return say(ctx, p, DUNNO[group(voiceOf(p))], "dunno");
}
