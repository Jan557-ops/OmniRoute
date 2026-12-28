import { FOLLOW_UPS, QUESTIONS, type Question } from "../data/questions.ts";
import { aggregate, outcome } from "../../shared/stats.ts";
import type { Rng } from "./rng.ts";
import { fresh, pattern } from "./voices.ts";
import type { Row } from "../db/store.ts";
import { diffDays, fmtDate, weekday } from "../../shared/dates.ts";
import { Ctx, UserError, type Source } from "./context.ts";
import { applyEffects } from "./effects.ts";
import { fill } from "./fmt.ts";
import { formOf } from "./market.ts";
import { analyzeTone, publish } from "./media.ts";
const REACTIONS: Record<string, string[]> = {
  humble: ["Die Runde nickt anerkennend.", "Ein paar Reporter lächeln.", "„Sympathisch“, murmelt jemand in der zweiten Reihe.", "Der Pressesprecher sieht zufrieden aus.", "Kurzes Nicken, nächste Frage."],
  confident: ["Die Kameras klicken – das wird eine Schlagzeile.", "Jemand pfeift leise durch die Zähne.", "Ein paar Handys gehen hoch.", "Ein Reporter grinst: „Das nehmen wir.“"],
  critical: ["Kurze Stille im Raum. Mehrere Stifte bewegen sich.", "Der Pressesprecher räuspert sich.", "Alle tippen gleichzeitig los."],
  evasive: ["Ein leises Raunen, die nächste Frage kommt prompt.", "Der Reporter hakt nicht nach. Noch nicht.", "Jemand verdreht die Augen."],
  emotional: ["Für einen Moment ist es ganz ruhig.", "Keiner fragt sofort weiter.", "Selbst der Kameramann schaut hoch."],
  neutral: ["Die Antwort wird notiert.", "Ein Reporter schaut schon auf den nächsten Zettel.", "Gut, weiter."],
};

/** Titel und Fragenvorrat je Anlass. Der erste Vorrat liefert die Einstiegsfrage. */
const KINDS: Record<string, { titles: string[]; pools: string[]; n: [number, number]; at: string; days?: number }> = {
  presentation: { titles: ["Vorstellung bei {club}"], pools: ["presentation"], n: [3, 4], at: "Pressekonferenz" },
  first_match: { titles: ["Vor dem ersten Spiel für {club}"], pools: ["first_match", "preview"], n: [3, 4], at: "Pressekonferenz", days: 3 },
  preview: { titles: ["Vor dem Spiel gegen {opp}", "Kurz nachgefragt vor {opp}", "Zwei Tage bis {opp}"], pools: ["preview"], n: [3, 3], at: "Pressekonferenz", days: 3 },
  derby: { titles: ["Vor dem Derby gegen {opp}"], pools: ["derby", "preview"], n: [3, 4], at: "Pressekonferenz", days: 3 },
  win: { titles: ["Nach dem Sieg gegen {opp}", "Im Gespräch nach dem {s} gegen {opp}"], pools: ["win", "any"], n: [3, 4], at: "Mixed Zone" },
  draw: { titles: ["Nach dem {s} gegen {opp}", "Nach dem Unentschieden gegen {opp}"], pools: ["draw", "any"], n: [3, 4], at: "Mixed Zone" },
  loss: { titles: ["Nach der Niederlage gegen {opp}", "Nach dem {s} gegen {opp}"], pools: ["loss", "any"], n: [3, 4], at: "Mixed Zone" },
  hattrick: { titles: ["{hat} gegen {opp}", "Der Mann mit dem Ball: {hat} gegen {opp}", "Nach dem großen Abend gegen {opp}"], pools: ["hattrick", "any"], n: [4, 5], at: "Mixed Zone" },
  final: { titles: ["Vor dem Finale gegen {opp}", "Zwei Tage bis zum Finale"], pools: ["final"], n: [4, 5], at: "Pressekonferenz", days: 3 },
  champion: { titles: ["Nach dem Titel: {title}", "Mit Medaille um den Hals: {title}"], pools: ["champion"], n: [3, 4], at: "Interviewtermin", days: 7 },
  award: { titles: ["{title}: {me} im Gespräch", "Ausgezeichnet: {title}"], pools: ["award"], n: [3, 4], at: "Interviewtermin", days: 7 },
  record: { titles: ["Nach dem Meilenstein"], pools: ["record", "any"], n: [3, 4], at: "Mixed Zone" },
  rumor: { titles: ["Fragen zu Wechselgerüchten", "Die Zukunftsfrage"], pools: ["rumor"], n: [3, 3], at: "Pressekonferenz" },
  crisis: { titles: ["Krisen-Pressekonferenz"], pools: ["crisis", "any"], n: [3, 4], at: "Pressekonferenz" },
  portrait: { titles: ["Im Porträt: {me}", "Ein Kaffee mit {me}", "Mal nicht über Fußball", "Zehn Minuten mit {me}"], pools: ["portrait"], n: [4, 5], at: "Interviewtermin" },
  job: { titles: ["Bewerbungsgespräch bei {offerClub}"], pools: ["job"], n: [3, 4], at: "Vereinsinternes Gespräch" },
};
const WORD = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"], word = (n: number) => WORD[n] ?? String(n), cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** Alles, worauf sich Fragen stützen dürfen: nur eingetragene Daten. */
function facts(ctx: Ctx, extra: Row = {}): Row {
  const c = ctx.contract(), club = ctx.club(), me = ctx.self();
  const all = ctx.all("SELECT m.*, k.type FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.status='played' AND m.info_class<>'simulated' AND m.team='club' AND k.type<>'friendly' ORDER BY m.date DESC, m.rowid DESC"), run = all.slice(0, 40);
  const until = (l: Row[], stop: (m: Row) => boolean) => { const i = l.findIndex(stop); return i < 0 ? l.length : i; }, mine = run.filter((m) => m.minutes > 0), lost = run[0] && run[0].gf < run[0].ga ? run.slice(1) : run;
  const season = aggregate(all.filter((m) => m.season_id === ctx.season.id) as any, ctx.career.mode, ctx.all("SELECT * FROM baseline_stat WHERE career_id=? AND season_label=?", ctx.season.label) as any);
  const prev = extra.opp ? all.find((m) => m.opponent.toLowerCase() === extra.opp.toLowerCase() && m.id !== extra.matchId) : undefined, next = ctx.one("SELECT opponent FROM match WHERE career_id=? AND status='planned' AND team='club' AND date>? ORDER BY date LIMIT 1", ctx.date);
  const top = ctx.one("SELECT cl.name FROM transfer_interest t JOIN club cl ON cl.id=t.club_id WHERE t.career_id=? AND t.stage NOT IN ('cold','watch') ORDER BY t.updated DESC, t.score DESC LIMIT 1"), natl = ctx.one("SELECT caps_before, status FROM national_status WHERE career_id=?");
  const capped = !!natl && (natl.caps_before > 0 || !!ctx.one("SELECT id FROM match WHERE career_id=? AND team='national' AND status='played' AND minutes>0 LIMIT 1"));
  const ex = extra.opp && ctx.one("SELECT ct.id FROM contract ct JOIN club cl ON cl.id=ct.club_id WHERE ct.career_id=? AND ct.status='ended' AND cl.name=? COLLATE NOCASE AND cl.id<>? LIMIT 1", extra.opp, ctx.career.club_id ?? "");
  return {
    me: me.name, club: club?.name ?? "der Verein", age: ctx.age(), coach: ctx.isPlayer ? ctx.person("coach")?.name : null, followers: ctx.state().followers, followersText: Math.round(ctx.state().followers).toLocaleString("de-DE"),
    rank: run.find((m) => m.table_rank)?.table_rank ?? null, lossRun: until(run, (m) => m.gf > m.ga), winRun: until(run, (m) => m.gf <= m.ga), unbeaten: until(lost, (m) => m.gf < m.ga), scoreRun: until(mine, (m) => !m.goals), scorer: season.goals >= 5,
    seasonGoals: season.goals, seasonAssists: season.assists, seasonApps: season.apps, hats: all.filter((m) => m.season_id === ctx.season.id && m.goals >= 3).length,
    form: formOf(ctx), board: ctx.state().board, rumorClub: top?.name ?? null, contractEnd: c ? fmtDate(c.end_date) : null, contractMonths: c ? (Date.parse(c.end_date) - Date.parse(ctx.date)) / 2_629_800_000 : null,
    prevS: prev ? `${prev.gf}:${prev.ga}` : null, nextOpp: next?.opponent ?? null, exClub: !!ex, natl: natl ? (capped ? "in" : "out") : null, ...extra,
  };
}
/** Was am längsten nicht gefragt wurde, kommt zuerst; noch nie Gefragtes immer vor allem anderen. Fragen mit Bezug zu den Daten sind doppelt so wahrscheinlich. */
function choose(pool: Question[], asked: string[], rng: Rng): Question | undefined {
  const age = pool.map((q) => { const r = pattern(q.q), i = asked.findIndex((t) => r.test(t)); return i < 0 ? Infinity : i; }), max = Math.max(...age);
  return rng.weighted(pool.filter((_, i) => age[i] === max), (q) => (q.when ? 2 : 1));
}
const isNew = (l: Question[], asked: string[]) => l.some((q) => { const r = pattern(q.q); return !asked.some((t) => r.test(t)); });
const history = (ctx: Ctx) => ctx.all("SELECT question FROM interview_question WHERE career_id=? ORDER BY rowid DESC LIMIT 800").map((x) => x.question as string);
const fits = (ctx: Ctx, f: Row) => (q: Question) => (!q.mode || q.mode === ctx.career.mode) && (!q.when || q.when(f));
const options = (q: Question, f: Row, rng: Rng) => rng.sample(q.o, q.o.length).map(([tone, text, effects]) => ({ tone, text: fill(text, f), effects }));

export function createInterview(ctx: Ctx, kind: string, o: { facts?: Row; src?: Source; offerId?: string } = {}): Row | null {
  if (kind !== "job" && ctx.one("SELECT id FROM interview WHERE career_id=? AND status='open' AND kind=?", kind)) return null;
  const K = KINDS[kind]!, f = facts(ctx, o.facts), rng = ctx.rng("interview", kind, ctx.date, o.src?.id ?? o.offerId ?? ""), asked = history(ctx), pools = [...K.pools, ...(f.result && K.pools.includes("any") ? [f.result] : [])];
  const usable = QUESTIONS.filter(fits(ctx, f)), pool = usable.filter((q) => q.kinds.some((k) => pools.includes(k))), personal = K.pools.includes("any") ? usable.filter((q) => q.kinds.includes("portrait") && q.topic !== "open") : [], qs: Question[] = [], n = rng.int(...K.n), topics = new Set<string>();
  const first = pool.filter((q) => q.topic === "open" && q.kinds.includes(kind)), take = (l: Question[]) => { const q = l.length ? choose(l, asked, rng) : undefined; if (q) { qs.push(q); topics.add(q.topic); } return !!q; };
  take(first); topics.add("open");
  // Sind alle Fragen zum Spiel schon gestellt worden, wird es persönlich, statt sich zu wiederholen.
  const next = () => { const l = pool.filter((q) => !topics.has(q.topic)); return isNew(l, asked) ? l : [...l, ...personal.filter((q) => !topics.has(q.topic))]; };
  while (qs.length < n && take(next()));
  if (!qs.length) return null;
  const js = ctx.people("journalist"), host = kind === "job" ? undefined : js.length ? rng.pick(js) : undefined, shift = rng.int(0, 50);
  const iv = ctx.add("interview", { kind, title: fill(rng.pick(K.titles), f), date: ctx.date, status: "open", person_id: host?.id, context: K.at, offer_id: o.offerId, source_type: o.src?.type, source_id: o.src?.id });
  qs.forEach((q, i) => {
    // Im Porträt sitzt dir nur eine Person gegenüber, sonst fragt die Runde reihum.
    const j = js.length ? (kind === "portrait" ? host! : js[(i + shift) % js.length]!) : null, asker = kind === "job" ? "Auswahlgremium" : j ? `${j.name} (${j.outlet})` : "Journalist";
    ctx.add("interview_question", { interview_id: iv.id, ord: i, asker, question: fill(q.q, f), options: options(q, f, rng) });
  });
  ctx.task(kind === "job" ? "Bewerbungsgespräch führen" : "Interviewanfrage beantworten", { detail: iv.title, link: "interviews", dedupe: `interview:${iv.id}`, src: o.src });
  ctx.note("interview", `Interviewanfrage: ${iv.title}`, "interviews");
  return iv;
}
export function matchInterview(ctx: Ctx, m: Row, recs: string[]) {
  if (m.team !== "club") return;
  if (ctx.isPlayer && (!m.minutes || (m.injury && m.injury_days))) return; // Wer sich gerade verletzt hat, steht nicht vor der Kamera.
  const rng = ctx.rng("pressroom", m.id, m.revision), src = { type: "match", id: m.id }, comp = ctx.one("SELECT name, type FROM competition WHERE career_id=? AND id=?", m.competition_id);
  const p = (ctx.cfg.interviewChancePct / 100) * (ctx.isPlayer ? 1 : 1.3), goals = m.goals ?? 0, result = (["loss", "draw", "win"] as const)[outcome(m as any) + 1]!; // Elfmeterschießen zählt mit
  const f = { matchId: m.id, result, opp: m.opponent, s: `${m.gf}:${m.ga}`, gf: m.gf, ga: m.ga, goals, assists: m.assists ?? 0, goalsText: goals === 1 ? "einen Treffer" : `${word(goals)} Tore`, goalsWord: word(goals), goalsWordCap: cap(word(goals)), hat: goals === 3 ? "Dreierpack" : `${cap(word(goals))} Tore`, rating: m.rating, margin: m.gf - m.ga, minutes: m.minutes, started: m.started, motm: !!m.motm, yellow: m.yellow ?? 0, red: m.red ?? 0, captain: !!m.captain, derby: !!m.derby, home: m.venue === "H", away: m.venue === "A", comp: comp?.name, league: comp?.type === "league", cup: comp?.type !== "league", formation: m.formation };
  const big = recs.find((r) => /\d{2,}\.|Erstes/.test(r)), run = facts(ctx).lossRun, go = (kind: string, extra: Row = {}) => createInterview(ctx, kind, { facts: { ...f, ...extra }, src });
  if (big && rng.chance(0.7)) go("record", { record: big });
  else if (ctx.isPlayer && goals >= 3 && rng.chance(0.85)) go("hattrick");
  else if (run >= 4 && result !== "win" && rng.chance(p * 1.6)) go("crisis");
  else if (rng.chance(p * (result === "win" ? (goals >= 2 || m.motm || m.derby ? 2.2 : 1.3) : result === "loss" ? 1.3 : 1.1))) go(result);
}
/** Gespräche ohne Spielergebnis: ab und zu vor einem Spiel und alle paar Wochen ein Porträt. Nie, solange noch eine Anfrage wartet. */
const idle = (ctx: Ctx) => !ctx.one("SELECT id FROM interview WHERE career_id=? AND status='open' LIMIT 1");
export function previewInterview(ctx: Ctx, next: Row) {
  if (!idle(ctx) || !ctx.rng("preview", next.id).chance(ctx.cfg.interviewChancePct / 100 * 0.8)) return;
  const comp = ctx.one("SELECT name, type FROM competition WHERE career_id=? AND id=?", next.competition_id); if (comp?.type === "friendly") return;
  createInterview(ctx, "preview", { facts: { opp: next.opponent, home: next.venue === "H", away: next.venue === "A", comp: comp?.name, league: comp?.type === "league", cup: comp?.type !== "league" } });
}
export function dailyInterviews(ctx: Ctx) {
  for (const i of ctx.all("SELECT id, kind, date FROM interview WHERE career_id=? AND status='open' AND kind<>'job'")) if (diffDays(i.date, ctx.date) > (KINDS[i.kind]?.days ?? 14)) { ctx.save("interview", i.id, { status: "expired", summary: "Die Anfrage ist verfallen." }); ctx.closeTasks(`interview:${i.id}`); }
  if (weekday(ctx.date) !== 3 || !ctx.career.club_id || !idle(ctx)) return;
  const last = ctx.one("SELECT MAX(date) d FROM interview WHERE career_id=? AND kind='portrait'")?.d;
  if ((!last || diffDays(last, ctx.date) >= 20) && ctx.rng("portrait", ctx.date).chance(ctx.cfg.interviewChancePct / 100 * 1.4)) createInterview(ctx, "portrait");
}
/** Manchmal hakt jemand nach. Höchstens einmal pro Gespräch, bei ausweichenden und scharfen Antworten öfter. */
function followUp(ctx: Ctx, iv: Row, q: Row, tone: string, text: string) {
  const pool = FOLLOW_UPS.filter((x) => x.kinds.includes(tone)), rng = ctx.rng("followup", q.id); if (iv.kind === "job" || !pool.length || !rng.chance(tone === "evasive" || tone === "critical" ? 0.5 : 0.2)) return;
  const all = ctx.all("SELECT id, ord, question FROM interview_question WHERE career_id=? AND interview_id=?", iv.id), nach = FOLLOW_UPS.map((x) => pattern(x.q)); if (all.some((x) => nach.some((r) => r.test(x.question)))) return;
  const f = { a: text.length > 80 ? `${text.slice(0, 77).trimEnd()} …` : text }, x = choose(pool, history(ctx), rng)!;
  for (const y of all) if (y.ord > q.ord) ctx.save("interview_question", y.id, { ord: y.ord + 1 });
  ctx.add("interview_question", { interview_id: iv.id, ord: q.ord + 1, asker: q.asker, question: fill(x.q, f), options: options(x, f, rng) });
}
export function answerQuestion(ctx: Ctx, questionId: string, a: { option?: number; text?: string }): string {
  const q = ctx.get("interview_question", questionId, "Frage"), iv = ctx.get("interview", q.interview_id);
  if (q.answer) throw new UserError("Diese Frage ist bereits beantwortet.");
  if (iv.status !== "open") throw new UserError("Dieses Interview ist abgeschlossen.");
  if (ctx.one("SELECT id FROM interview_question WHERE career_id=? AND interview_id=? AND ord<? AND answer IS NULL", iv.id, q.ord)) throw new UserError("Bitte beantworte die Fragen der Reihe nach.");
  let tone: string, text: string, effects: string[];
  if (a.text) {
    text = a.text;
    tone = analyzeTone(a.text);
    const near = (q.options as Row[]).find((o) => o.tone === tone);
    effects = near ? near.effects : tone === "critical" ? ["media-1", "fans-1"] : tone === "evasive" ? ["media-0.5"] : ["media+0.5"];
  } else {
    const o = (q.options as Row[])[a.option ?? -1];
    if (!o) throw new UserError("Bitte wähle eine Antwort.");
    ({ tone, text, effects } = o as any);
  }
  const src = { type: "interview", id: iv.id };
  const cast: Record<string, string> = {};
  for (const [k, role] of [["coach", "coach"], ["teammate", "teammate"], ["family", "family"], ["staff", "staff"]] as const) { const l = ctx.people(role); if (l.length) cast[k] = ctx.rng("ivcast", iv.id, k).pick(l).id; }
  if (iv.kind === "job") {
    const add = Number(effects.find((e) => e.startsWith("flag.job_score="))?.split("=")[1] ?? 1);
    ctx.save("interview", iv.id, { score: (iv.score ?? 0) + add });
  } else applyEffects(ctx, effects, { cast, reason: `Interview „${iv.title}“: ${text}`, src });
  const reaction = fresh(ctx, "press", REACTIONS[tone] ?? REACTIONS.neutral!, ctx.rng("reaction", q.id));
  ctx.save("interview_question", q.id, { answer: text, tone, reaction });
  followUp(ctx, iv, q, tone, text);
  const c = cast.coach;
  if (tone === "critical" && c && iv.kind !== "job" && effects.some((e) => /trust\.coach-/.test(e))) ctx.remember(c, "hat mich öffentlich in einem Interview kritisiert", -2, src);
  if (effects.includes("trust.coach+5") && c) ctx.remember(c, "hat sich öffentlich hinter mich gestellt", 2, src);
  const all = ctx.all("SELECT * FROM interview_question WHERE career_id=? AND interview_id=? ORDER BY ord", iv.id);
  if (all.every((x) => x.answer)) finish(ctx, ctx.get("interview", iv.id), all);
  return reaction;
}
function finish(ctx: Ctx, iv: Row, qs: Row[]) {
  const tones = qs.map((q) => q.tone as string), src = { type: "interview", id: iv.id };
  const dom = tones.sort((a, b) => tones.filter((t) => t === b).length - tones.filter((t) => t === a).length)[0]!;
  const label = { humble: "demütig", confident: "selbstbewusst", critical: "kritisch", evasive: "ausweichend", emotional: "emotional", neutral: "sachlich" }[dom] ?? "sachlich";
  ctx.save("interview", iv.id, { status: "done", summary: `Grundton: ${label}. ${qs.length} Fragen beantwortet.` });
  ctx.closeTasks(`interview:${iv.id}`);
  if (iv.kind === "job") return;
  const quote = qs.find((q) => q.tone === dom)!, name = ctx.self().name;
  publish(ctx, { category: "Interview", headline: dom === "critical" ? `Klartext von ${name}` : dom === "evasive" ? `${name} hält sich bedeckt` : `${name}: „${quote.answer.length > 70 ? quote.answer.slice(0, 67) + "…" : quote.answer}“`, body: `${iv.title}: ${name} gab sich ${label}. Auf die Frage „${quote.question}“ lautete die Antwort: „${quote.answer}“`, info: "simulated", persons: [name], importance: dom === "critical" ? 2 : 1, src });
  if (dom === "critical" && ctx.rng("scandal", iv.id).chance(0.5)) ctx.setFlag("controversial_interview", ctx.date);
}
export function declineInterview(ctx: Ctx, id: string) {
  const iv = ctx.get("interview", id, "Interview");
  if (iv.status !== "open") throw new UserError("Dieses Interview ist bereits abgeschlossen.");
  ctx.save("interview", id, { status: "declined", summary: "Anfrage abgelehnt." });
  ctx.closeTasks(`interview:${id}`);
  if (iv.kind !== "job") ctx.adjust("media", -1, `Interview abgelehnt: ${iv.title}`, { type: "interview", id });
  else ctx.save("transfer_offer", iv.offer_id, { status: "rejected", closed_date: ctx.date });
}
