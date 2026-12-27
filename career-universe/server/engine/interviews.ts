import { fresh } from "./voices.ts";
import type { Row } from "../db/store.ts";
import { fmtDate } from "../../shared/dates.ts";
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

type Opt = [tone: string, text: string, effects: string[]];
type Q = { kinds: string[]; mode?: "player" | "coach"; when?: (f: Row) => boolean; q: string; o: Opt[] };
const T = { h: "humble", c: "confident", k: "critical", e: "evasive", m: "emotional" };
/** Fragenbank. {…} wird aus dem tatsächlichen Karrierestand gefüllt; `when` verhindert unpassende Fragen. */
const BANK: Q[] = [
  { kinds: ["presentation"], q: "Willkommen bei {club}. Was hat den Ausschlag für diesen Schritt gegeben?", o: [[T.h, "Die Gespräche waren offen und ehrlich. Ich will hier lernen und arbeiten.", ["fans+2", "board+2"]], [T.c, "Ich bin gekommen, um diesen Verein auf das nächste Level zu bringen.", ["fans+3", "media+1", "board+1"]], [T.m, "Als der Anruf kam, musste ich keine Sekunde überlegen.", ["fans+4"]]] },
  { kinds: ["presentation"], q: "Welche Ziele setzen Sie sich für die erste Saison?", o: [[T.h, "Erst einmal ankommen und der Mannschaft helfen.", ["fans+1", "trust.coach+2"]], [T.c, "Titel. Dafür spielt man Fußball.", ["fans+2", "media+2", "board-1"]], [T.e, "Über Zahlen spreche ich intern.", ["media-1", "board+1"]]] },
  { kinds: ["presentation"], q: "Was dürfen die Fans von Ihnen erwarten?", o: [[T.h, "Volle Hingabe in jeder Minute.", ["fans+3"]], [T.c, "Spektakel. Und Ergebnisse.", ["fans+3", "morale+1"]], [T.k, "Geduld wäre ein guter Anfang.", ["fans-2", "media-1"]]] },
  { kinds: ["first_match"], q: "Zum ersten Mal für {club}, gleich gegen {opp}. Wie groß ist die Nervosität?", o: [[T.h, "Etwas Kribbeln gehört dazu, ich habe großen Respekt.", ["fans+1", "media+1"]], [T.c, "Nervös? Dafür habe ich mein ganzes Leben gearbeitet.", ["morale+2", "fans+1"]], [T.m, "Meine Familie sitzt auf der Tribüne. Das bedeutet mir alles.", ["fans+2", "sympathy.family+3"]]] },
  { kinds: ["first_match"], q: "Was ist gegen {opp} entscheidend?", o: [[T.h, "Dass wir als Einheit auftreten.", ["trust.coach+1", "sympathy.teammate+2"]], [T.c, "Dass wir unser Spiel durchziehen. Dann gewinnen wir.", ["morale+1", "media+1"]], [T.e, "Das verrate ich Ihnen nach dem Spiel.", ["media+0.5"]]] },
  { kinds: ["win"], q: "{s} gegen {opp}. Was war heute der Schlüssel?", o: [[T.h, "Die Mannschaft hat als Einheit funktioniert.", ["sympathy.teammate+2", "fans+1", "trust.coach+1"]], [T.c, "Wir waren besser, so einfach ist das.", ["morale+2", "media+0.5"]], [T.e, "Das analysieren wir in Ruhe.", ["media-0.5"]]] },
  { kinds: ["win"], mode: "player", when: (f) => f.goals > 0, q: "Sie haben {goalsText} erzielt. Wie bewerten Sie den eigenen Auftritt?", o: [[T.h, "Die Vorarbeit war überragend, ich musste nur vollenden.", ["sympathy.teammate+3", "trust.coach+1"]], [T.c, "Genau dafür bin ich da. Und es war nicht das letzte Mal.", ["fans+2", "sympathy.teammate-1", "reputation+0.3"]], [T.m, "Das widme ich meiner Familie.", ["sympathy.family+4", "fans+1"]]] },
  { kinds: ["win"], when: (f) => f.rank != null && f.rank <= 5, q: "Platz {rank} in der Tabelle. Darf man vom großen Ziel sprechen?", o: [[T.h, "Wir schauen von Woche zu Woche.", ["board+1", "media-0.3"]], [T.c, "Natürlich. Wer oben steht, will oben bleiben.", ["fans+2", "board-1", "morale+1"]], [T.e, "Fragen Sie mich im April noch einmal.", ["media+0.5"]]] },
  { kinds: ["win"], when: (f) => f.margin >= 3, q: "Ein Sieg mit {margin} Toren Unterschied. War {opp} heute zu schwach?", o: [[T.h, "{opp} hat Respekt verdient. Wir haben unsere Momente genutzt.", ["media+1", "fans+1"]], [T.c, "Wenn wir so auftreten, hat es jeder Gegner schwer.", ["morale+1", "fans+1"]], [T.k, "Ehrlich gesagt: ja.", ["media-2", "fans+1"]]] },
  { kinds: ["win", "loss"], mode: "coach", when: (f) => !!f.formation, q: "Sie haben heute auf ein {formation} gesetzt. Warum?", o: [[T.h, "Mein Trainerteam hat das hervorragend vorbereitet.", ["trust.staff+3"]], [T.c, "Weil es der beste Plan gegen {opp} war.", ["media+1", "reputation+0.2"]], [T.e, "Taktische Details bleiben intern.", ["media-0.5"]]] },
  { kinds: ["loss"], q: "{s} gegen {opp}. Woran lag es?", o: [[T.h, "Wir haben als Mannschaft nicht das gezeigt, was wir können. Da nehme ich mich nicht aus.", ["trust.coach+2", "fans+1", "sympathy.teammate+2", "board+1"]], [T.k, "Einige haben heute nicht die nötige Einstellung gezeigt.", ["sympathy.teammate-5", "trust.coach-3", "media+1"]], [T.e, "Das besprechen wir intern.", ["media-1"]]] },
  { kinds: ["loss"], q: "Die Fans waren nach dem Abpfiff hörbar unzufrieden. Verständlich?", o: [[T.h, "Absolut. Sie haben mehr verdient.", ["fans+3"]], [T.k, "Unterstützung zeigt sich gerade in schweren Momenten.", ["fans-4", "media-1"]], [T.m, "Das tut weh. Niemandem ist das egal.", ["fans+2", "morale-1"]]] },
  { kinds: ["loss"], mode: "player", when: (f) => f.rating != null && f.rating < 6, q: "Auch für Sie persönlich lief es heute nicht. Was fehlt?", o: [[T.h, "Ich muss mehr investieren. Das werde ich.", ["trust.coach+2", "fans+1"]], [T.c, "Ein schwaches Spiel macht mich nicht nervös.", ["morale+1", "media-0.5"]], [T.k, "Vielleicht sollten Sie über das Spielsystem sprechen.", ["trust.coach-5", "media+1"]]] },
  { kinds: ["loss"], mode: "coach", when: (f) => f.board < 45, q: "Der Vorstand soll unruhig werden. Spüren Sie noch volle Rückendeckung?", o: [[T.h, "Ich werde an Ergebnissen gemessen, das ist in Ordnung.", ["board+2", "media+1"]], [T.c, "Ich bin der Richtige für diese Aufgabe.", ["board+1", "morale+1"]], [T.k, "Unruhe entsteht nicht in der Kabine.", ["board-4", "media+1"]]] },
  { kinds: ["derby"], q: "Das Duell gegen {opp} elektrisiert die Region. Was bedeutet Ihnen dieses Spiel?", o: [[T.m, "Alles. Wer hier spielt, weiß, was das heißt.", ["fans+4"]], [T.h, "Es gibt drei Punkte, aber ich weiß, was die Fans fühlen.", ["fans+1", "media+0.5"]], [T.c, "Danach wissen alle, wem die Stadt gehört.", ["fans+3", "media-1", "morale+1"]]] },
  { kinds: ["derby"], q: "{opp} hat angekündigt, Ihnen das Leben schwer zu machen. Ihre Antwort?", o: [[T.c, "Die Antwort gibt es auf dem Platz.", ["morale+2", "fans+1"]], [T.h, "Ein Derby lebt vom Respekt.", ["media+2"]], [T.e, "Dazu sage ich nichts.", ["media-0.5"]]] },
  { kinds: ["rumor"], mode: "player", q: "{rumorClub} soll Sie beobachten. Was ist dran?", o: [[T.h, "Mein Fokus liegt komplett auf {club}.", ["fans+3", "trust.coach+2", "board+1"]], [T.e, "Dafür ist mein Berater zuständig.", ["fans-1"]], [T.c, "Gute Leistungen bleiben nicht verborgen.", ["fans-3", "trust.coach-2", "reputation+0.3"]]] },
  { kinds: ["rumor"], mode: "player", when: (f) => f.contractMonths != null && f.contractMonths <= 18, q: "Ihr Vertrag läuft am {contractEnd} aus. Verlängern Sie?", o: [[T.m, "Ich fühle mich hier zu Hause.", ["fans+4", "board+2"]], [T.e, "Zu gegebener Zeit werden wir sprechen.", ["fans-1", "media-0.5"]], [T.k, "Der Verein kennt meine Vorstellungen seit Monaten.", ["board-4", "fans-1"]]] },
  { kinds: ["rumor"], mode: "coach", q: "Ihr Name fällt bei {rumorClub}. Können Sie einen Abschied ausschließen?", o: [[T.h, "Ich habe hier einen Vertrag und eine Aufgabe.", ["board+3", "fans+2"]], [T.e, "Ich kommentiere keine Gerüchte.", ["board-1"]], [T.c, "Es ist schön, geschätzt zu werden.", ["board-3", "reputation+0.3"]]] },
  { kinds: ["record"], q: "{record} Was geht Ihnen durch den Kopf?", o: [[T.h, "Ohne meine Mitspieler und Trainer gäbe es diese Zahl nicht.", ["sympathy.teammate+3", "trust.coach+2", "fans+1"]], [T.m, "Als Kind habe ich davon geträumt.", ["fans+3", "followers+1%"]], [T.c, "Rekorde sind da, um übertroffen zu werden. Auch die eigenen.", ["reputation+0.4", "media+1"]]] },
  { kinds: ["record"], q: "Welche Marke nehmen Sie sich als Nächstes vor?", o: [[T.h, "Die nächste Trainingseinheit.", ["trust.coach+1"]], [T.c, "Ich habe eine Liste. Die bleibt aber geheim.", ["fans+2", "media+1"]], [T.e, "Darüber denke ich nicht nach.", []]] },
  { kinds: ["crisis"], q: "{lossRun} Spiele ohne Sieg. Ist das eine Krise?", o: [[T.h, "Die Lage ist ernst, und wir gehen damit ehrlich um.", ["fans+2", "board+1"]], [T.e, "Dieses Wort benutzen Sie.", ["media-2"]], [T.k, "Von außen wird vieles größer gemacht, als es ist.", ["media-3", "sympathy.teammate+2"]]] },
  { kinds: ["crisis"], q: "Wie ist die Stimmung in der Kabine?", o: [[T.h, "Selbstkritisch, aber geschlossen.", ["sympathy.teammate+3", "trust.coach+1", "morale+1"]], [T.k, "Es muss auch einmal knallen dürfen.", ["sympathy.teammate-2", "media+1"]], [T.m, "Alle leiden. Und alle wollen da raus.", ["fans+2"]]] },
  { kinds: ["crisis"], mode: "player", q: "Steht die Mannschaft noch hinter dem Trainer?", o: [[T.h, "Zu hundert Prozent.", ["trust.coach+5", "respect.coach+2"]], [T.e, "Das müssen andere beurteilen.", ["trust.coach-5", "media+1"]], [T.k, "Wir Spieler hätten uns andere Ansätze gewünscht.", ["trust.coach-10", "board-3", "media+2"]]] },
  { kinds: ["job"], mode: "coach", q: "Welche Spielidee würden Sie bei {offerClub} umsetzen?", o: [[T.h, "Zuerst analysiere ich, was der Kader kann, dann baue ich darauf auf.", ["flag.job_score=2"]], [T.c, "Mutiger Fußball mit klaren Prinzipien – ohne Kompromisse.", ["flag.job_score=2"]], [T.e, "Das hängt von vielen Faktoren ab.", ["flag.job_score=0"]]] },
  { kinds: ["job"], mode: "coach", q: "Wie gehen Sie mit einem begrenzten Transferbudget um?", o: [[T.h, "Entwicklung vor Einkauf. Die eigene Akademie ist Teil des Plans.", ["flag.job_score=3"]], [T.c, "Mit klaren Prioritäten: zwei Transfers, die sofort helfen.", ["flag.job_score=2"]], [T.k, "Ohne Verstärkungen wird es schwierig.", ["flag.job_score=0"]]] },
  { kinds: ["job"], mode: "coach", q: "Warum sollten wir gerade Ihnen {offerClub} anvertrauen?", o: [[T.h, "Weil ich Menschen und Mannschaften nachweislich besser mache.", ["flag.job_score=3"]], [T.c, "Weil ich gewinnen will und weiß, wie es geht.", ["flag.job_score=2"]], [T.m, "Weil dieser Verein mein Herz höherschlagen lässt.", ["flag.job_score=1"]]] },
];
const TITLES: Record<string, string> = { presentation: "Vorstellung bei {club}", first_match: "Vor dem ersten Spiel für {club}", win: "Nach dem Sieg gegen {opp}", loss: "Nach der Niederlage gegen {opp}", derby: "Vor dem Derby gegen {opp}", rumor: "Fragen zu Wechselgerüchten", record: "Nach dem Meilenstein", crisis: "Krisen-Pressekonferenz", job: "Bewerbungsgespräch bei {offerClub}" };

function facts(ctx: Ctx, extra: Row = {}): Row {
  const c = ctx.contract(), club = ctx.club();
  const run = ctx.all("SELECT gf,ga,table_rank FROM match WHERE career_id=? AND status='played' AND team='club' ORDER BY date DESC, rowid DESC LIMIT 12");
  const i = run.findIndex((m) => m.gf > m.ga);
  const top = ctx.one("SELECT cl.name FROM transfer_interest t JOIN club cl ON cl.id=t.club_id WHERE t.career_id=? AND t.stage NOT IN ('cold','watch') ORDER BY t.updated DESC, t.score DESC LIMIT 1");
  return { club: club?.name ?? "der Verein", rank: run.find((m) => m.table_rank)?.table_rank ?? null, lossRun: i < 0 ? run.length : i, form: formOf(ctx), board: ctx.state().board, rumorClub: top?.name ?? "Ein anderer Verein", contractEnd: c ? fmtDate(c.end_date) : null, contractMonths: c ? (Date.parse(c.end_date) - Date.parse(ctx.date)) / 2_629_800_000 : null, ...extra };
}
export function createInterview(ctx: Ctx, kind: string, o: { facts?: Row; src?: Source; offerId?: string } = {}): Row | null {
  if (kind !== "job" && ctx.one("SELECT id FROM interview WHERE career_id=? AND status='open' AND kind=?", kind)) return null;
  const f = facts(ctx, o.facts), rng = ctx.rng("interview", kind, ctx.date, o.src?.id ?? o.offerId ?? "");
  const pool = BANK.filter((q) => q.kinds.includes(kind) && (!q.mode || q.mode === ctx.career.mode) && (!q.when || q.when(f)));
  const asked = new Set(ctx.all("SELECT question FROM interview_question WHERE career_id=? ORDER BY rowid DESC LIMIT 4").map((x) => x.question));
  const fresh = pool.filter((q) => !asked.has(fill(q.q, f)));
  const qs = (fresh.length ? fresh : pool).slice(0, 1).concat(rng.sample((fresh.length ? fresh : pool).slice(1), 2));
  if (!qs.length) return null;
  const js = ctx.people("journalist"), host = kind === "job" ? undefined : js.length ? rng.pick(js) : undefined;
  const iv = ctx.add("interview", { kind, title: fill(TITLES[kind]!, f), date: ctx.date, status: "open", person_id: host?.id, context: kind === "job" ? "Vereinsinternes Gespräch" : ["win", "loss", "record"].includes(kind) ? "Mixed Zone" : "Pressekonferenz", offer_id: o.offerId, source_type: o.src?.type, source_id: o.src?.id });
  qs.forEach((q, i) => {
    const asker = kind === "job" ? "Auswahlgremium" : js.length ? (() => { const j = js[(i + rng.int(0, js.length - 1)) % js.length]!; return `${j.name} (${j.outlet})`; })() : "Journalist";
    ctx.add("interview_question", { interview_id: iv.id, ord: i, asker, question: fill(q.q, f), options: q.o.map(([tone, text, effects]) => ({ tone, text: fill(text, f), effects })) });
  });
  ctx.task(kind === "job" ? "Bewerbungsgespräch führen" : "Interviewanfrage beantworten", { detail: iv.title, link: "interviews", dedupe: `interview:${iv.id}`, src: o.src });
  ctx.note("interview", `Interviewanfrage: ${iv.title}`, "interviews");
  return iv;
}
export function matchInterview(ctx: Ctx, m: Row, recs: string[]) {
  if (m.team !== "club") return;
  if (ctx.isPlayer && !m.minutes) return;
  const rng = ctx.rng("pressroom", m.id, m.revision), src = { type: "match", id: m.id };
  const p = (ctx.cfg.interviewChancePct / 100) * (ctx.isPlayer ? 1 : 1.3);
  const f = { opp: m.opponent, s: `${m.gf}:${m.ga}`, goals: m.goals ?? 0, goalsText: m.goals === 1 ? "einen Treffer" : `${m.goals} Tore`, rating: m.rating, margin: m.gf - m.ga, formation: m.formation };
  const big = recs.find((r) => /\d{2,}\.|Dreierpack|Tore in einem Spiel|Erstes/.test(r));
  const run = facts(ctx).lossRun;
  if (big && rng.chance(0.7)) createInterview(ctx, "record", { facts: { ...f, record: big }, src });
  else if (run >= 4 && m.gf <= m.ga && rng.chance(p * 1.6)) createInterview(ctx, "crisis", { facts: f, src });
  else if (m.gf > m.ga && rng.chance(p * (f.goals >= 2 || m.motm || m.derby ? 1.8 : 0.8))) createInterview(ctx, "win", { facts: f, src });
  else if (m.gf < m.ga && rng.chance(p)) createInterview(ctx, "loss", { facts: f, src });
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
