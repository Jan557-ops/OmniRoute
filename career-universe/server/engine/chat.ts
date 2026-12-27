import type { Row } from "../db/store.ts";
import { fmtDate } from "../../shared/dates.ts";
import { Ctx, UserError, type Source } from "./context.ts";
import { fill } from "./fmt.ts";
import { analyzeTone, seasonsKnown } from "./media.ts";
import { formOf } from "./market.ts";
import { applyEffects } from "./effects.ts";

export interface Option { id: string; label: string; effects?: string[]; reply?: string; memory?: [string, number] }
export function deliver(ctx: Ctx, person: Row | undefined, text: string, o: { options?: Option[]; channel?: "chat" | "email"; subject?: string; src?: Source; link?: string; sender?: string } = {}): Row {
  return ctx.add("message", { channel: o.channel ?? "chat", person_id: person?.id, sender_name: o.sender ?? person?.name, direction: "in", date: ctx.date, subject: o.subject, text, options: o.options?.length ? o.options : null, link: o.link, source_type: o.src?.type, source_id: o.src?.id });
}
export const email = (ctx: Ctx, sender: string, subject: string, text: string, o: { src?: Source; link?: string; options?: Option[]; person?: Row } = {}) => deliver(ctx, o.person, text, { ...o, channel: "email", subject, sender });

/* ───────── Reaktionen nach Spielen ───────── */
export function matchMessages(ctx: Ctx, m: Row) {
  const rng = ctx.rng("chat", m.id, m.revision), src = { type: "match", id: m.id };
  const first = ctx.self().name.split(" ")[0];
  if (ctx.isPlayer) {
    if (m.team === "national") return;
    const coach = ctx.person("coach"), r = m.rating ?? 6.5;
    if (coach && rng.chance(r >= 8.2 || r < 5.8 ? 0.65 : 0.12)) {
      if (!m.minutes) deliver(ctx, coach, `${first}, heute ohne Einsatz – ich weiß, dass dich das ärgert. Zeig mir im Training, dass ich falsch lag.`, { src, options: [{ id: "work", label: "Verstanden, ich gebe Gas.", effects: ["trust.p+2", "respect.p+1"], reply: "Genau das wollte ich hören." }, { id: "why", label: "Woran liegt es?", effects: ["trust.p+1"], reply: "Am Rhythmus. Komm morgen vor dem Training kurz zu mir." }, { id: "angry", label: "Das kann ich nicht nachvollziehen.", effects: ["trust.p-3", "morale-1"], reply: "Dann beweise es auf dem Platz, nicht per Nachricht.", memory: ["hat eine Nichtberücksichtigung offen kritisiert", -1] }] });
      else if (r >= 8.2) deliver(ctx, coach, rng.pick([`Klasse Leistung gegen ${m.opponent}, ${first}. Bleib dran.`, `Das war stark heute, ${first}. Genau das verlange ich – jede Woche.`]), { src, options: [{ id: "team", label: "Danke, die Mannschaft hat mich getragen.", effects: ["trust.p+2", "sympathy.p+1"], reply: "Gute Einstellung." }, { id: "more", label: "Da geht noch mehr.", effects: ["respect.p+2"], reply: "Das glaube ich dir. Beweis es am nächsten Spieltag." }] });
      else if (r < 5.8) deliver(ctx, coach, rng.pick([`Das war heute zu wenig, ${first}. Wir schauen uns die Szenen gemeinsam an.`, `Ich weiß, was du kannst. Gegen ${m.opponent} habe ich es nicht gesehen.`]), { src, options: [{ id: "own", label: "Mein Fehler, kommt nicht wieder vor.", effects: ["trust.p+2", "respect.p+1"], reply: "Haken dran. Morgen 9:30 Uhr Videoanalyse." }, { id: "team", label: "Wir waren alle nicht gut.", effects: ["trust.p-1"], reply: "Ich rede gerade mit dir, nicht mit allen." }, { id: "defend", label: "Ich sehe das anders.", effects: ["trust.p-3"], reply: "Dann sieh dir das Video an.", memory: ["hat Kritik nach einem schwachen Spiel zurückgewiesen", -1] }] });
    }
    const mates = ctx.people("teammate");
    if (mates.length && m.minutes && rng.chance(m.assists || m.goals ? 0.3 : 0.08)) {
      const t = rng.pick(mates);
      deliver(ctx, t, m.assists ? "Was für ein Zuspiel heute! Ich schulde dir ein Essen." : m.goals ? "Geile Bude heute! Das feiern wir." : "Mund abputzen, weiter geht’s.", { src, options: [{ id: "a", label: "Immer gerne, wir ergänzen uns gut.", effects: ["sympathy.p+3", "trust.p+1"], reply: "Auf jeden. Bis morgen!" }, { id: "b", label: "Essen geht auf dich.", effects: ["sympathy.p+2"], reply: "Haha, abgemacht." }] });
    }
    if (rng.chance(m.goals >= 2 || m.derby ? 0.5 : 0.06)) {
      const fam = ctx.people("family", "friend");
      if (fam.length) deliver(ctx, rng.pick(fam), m.gf >= m.ga ? "Wir haben alle zusammen geschaut. So stolz auf dich!" : "Schade ums Ergebnis. Meld dich, wenn du reden willst.", { src, options: [{ id: "a", label: "Danke, das bedeutet mir viel.", effects: ["sympathy.p+3", "morale+1"], reply: "Immer. Pass auf dich auf." }, { id: "b", label: "Ich rufe morgen an.", effects: ["sympathy.p+1"], reply: "Mach das!" }] });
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
type Topic = { id: string; label: string; roles: string[]; mode?: string; effects: string[]; reply: (c: Ctx, p: Row) => string; memory?: [string, number]; good?: (c: Ctx, p: Row) => boolean; bad?: { effects: string[]; reply: string } };
const TOPICS: Topic[] = [
  { id: "minutes", label: "Ich möchte mehr Einsatzzeit.", roles: ["coach"], mode: "player", effects: ["trust.p+2", "respect.p+2"], good: (c, p) => (formOf(c) ?? 6) >= 7.1 && p.trust > 40, reply: () => "Deine Leistungen sprechen für dich. Ich plane fest mit dir.", bad: { effects: ["trust.p-2"], reply: "Dafür musst du mir auf dem Platz mehr anbieten. Einsatzzeit verschenke ich nicht." }, memory: ["wollte mehr Einsatzzeit", 0] },
  { id: "role", label: "Wie siehst du meine Rolle?", roles: ["coach", "national_coach"], mode: "player", effects: ["trust.p+1"], reply: (_c, p) => (p.trust > 70 ? "Du bist für mich ein zentraler Baustein. Daran wird sich so schnell nichts ändern." : p.trust > 45 ? "Du hast deine Chance. Konstanz ist das, was ich jetzt sehen will." : "Ehrlich? Du musst dir mein Vertrauen erst noch erarbeiten.") },
  { id: "extra", label: "Ich möchte Extraschichten einlegen.", roles: ["coach"], mode: "player", effects: ["respect.p+2", "fitness-1", "trust.p+1"], reply: () => "Vorbildlich. Aber übertreib es nicht, ich brauche dich frisch." },
  { id: "market", label: "Wie ist die Lage auf dem Markt?", roles: ["agent"], effects: ["trust.p+1"], reply: (c) => { const i = c.all("SELECT cl.name, t.stage FROM transfer_interest t JOIN club cl ON cl.id=t.club_id WHERE t.career_id=? AND t.stage<>'cold' ORDER BY t.score DESC LIMIT 3"); return i.length ? `Ich höre aktuell etwas von ${i.map((x) => x.name).join(", ")}. Nichts davon ist unterschrieben, also bleib ruhig.` : "Momentan ist es ruhig. Das ist keine schlechte Nachricht – es gibt keinen Grund für Hektik."; } },
  { id: "renew", label: "Sprich bitte mit dem Verein über meinen Vertrag.", roles: ["agent"], effects: ["trust.p+1", "flag.renewal_wish=1"], reply: () => "Mache ich. Du kannst die Gespräche im Transferzentrum unter „Vertrag“ anstoßen, ich sitze dann mit am Tisch." },
  { id: "thanks", label: "Danke für deine Unterstützung.", roles: ["agent", "coach", "teammate", "family", "friend", "staff", "board", "national_coach", "director", "squad"], effects: ["sympathy.p+2"], reply: (c, p) => (seasonsKnown(c, p) >= 2 ? `Nach ${seasonsKnown(c, p)} Jahren musst du mir das nicht mehr sagen. Aber es tut gut.` : "Gern. Dafür sind wir da.") },
  { id: "advice", label: "Ich brauche deinen Rat.", roles: ["agent", "family", "friend", "teammate", "staff"], effects: ["trust.p+2"], reply: (c) => { const f = formOf(c); return f == null ? "Fang erst mal an zu spielen, der Rest kommt." : f >= 7.4 ? "Genieß die Phase und ändere nichts. Schwierig wird es, wenn man anfängt nachzudenken." : f < 6.5 ? "Mach einen Schritt zurück. Ein freier Tag, Kopf leer, dann einfache Dinge gut machen." : "Du bist auf einem guten Weg. Überstürze nichts."; } },
  { id: "meet", label: "Lass uns etwas unternehmen.", roles: ["family", "friend", "teammate"], effects: ["sympathy.p+4", "morale+1"], reply: () => "Sehr gern! Ich habe diese Woche Zeit." },
  { id: "feedback", label: "Was kann ich besser machen?", roles: ["teammate", "staff", "director"], effects: ["respect.p+2"], reply: (c) => (c.isPlayer ? "Sprich auf dem Platz mehr. Man merkt, wenn du vorangehst." : "Erklär deine Entscheidungen früher. Dann ziehen alle mit.") },
  { id: "budget", label: "Ich benötige mehr Mittel für den Kader.", roles: ["board"], mode: "coach", effects: ["board-1", "trust.p-1"], reply: () => "Bringen Sie mir einen konkreten Vorschlag. Im Modul „Vorstand“ können Sie eine Budgetverhandlung beantragen." },
  { id: "vision", label: "Wie zufrieden sind Sie mit der Entwicklung?", roles: ["board"], effects: ["trust.p+1"], reply: (c) => { const b = c.state().board; return b > 70 ? "Sehr zufrieden. Sie genießen unser volles Vertrauen." : b > 45 ? "Die Richtung stimmt, die Ergebnisse müssen folgen." : "Ich will offen sein: Der Druck wächst."; } },
  { id: "story", label: "Ich hätte eine Geschichte für dich.", roles: ["journalist"], effects: ["trust.p+3", "media+1"], reply: () => "Exklusiv? Dann bin ich ganz Ohr. Ich behandle das fair, versprochen." },
  { id: "distance", label: "Bitte halte dich an die Fakten.", roles: ["journalist"], effects: ["respect.p+2", "sympathy.p-2"], reply: () => "Ich schreibe, was ich belegen kann. Aber ich habe es notiert." },
  { id: "praise", label: "Ich bin sehr zufrieden mit dir.", roles: ["squad"], mode: "coach", effects: ["trust.p+2", "sympathy.p+2", "playerMorale.p+4"], reply: () => "Danke, Trainer. Das gibt mir Rückenwind." },
  { id: "demand", label: "Ich erwarte mehr von dir.", roles: ["squad"], mode: "coach", effects: ["respect.p+2", "playerMorale.p-2"], good: (_c, p) => p.professionalism >= 50, reply: () => "Verstanden. Ich werde liefern.", bad: { effects: ["trust.p-3", "playerMorale.p-5"], reply: "Vielleicht sollten Sie erst mal auf die anderen schauen." } },
  { id: "partner", label: "Wie läuft die Zusammenarbeit aus Ihrer Sicht?", roles: ["sponsor"], effects: ["trust.p+2"], reply: () => "Professionell. Wir freuen uns, wenn die vereinbarten Beiträge pünktlich kommen." },
];
export const topicsFor = (ctx: Ctx, p: Row) => TOPICS.filter((t) => t.roles.includes(p.role) && (!t.mode || t.mode === ctx.career.mode)).map((t) => ({ id: t.id, label: t.label }));

function recall(ctx: Ctx, p: Row): string {
  const mem = ctx.all("SELECT * FROM memory WHERE career_id=? AND person_id=? AND date<? ORDER BY ABS(sentiment) DESC, date DESC LIMIT 3", p.id, ctx.date);
  const rng = ctx.rng("recall", ctx.date, p.id, mem.length);
  if (!mem.length || !rng.chance(0.55)) return "";
  const m = rng.pick(mem);
  return m.sentiment > 0 ? ` Ich habe nicht vergessen, dass du am ${fmtDate(m.date)} ${toYou(m.text)}.` : m.sentiment < 0 ? ` Und ganz ehrlich: Dass du am ${fmtDate(m.date)} ${toYou(m.text)}, hängt mir noch nach.` : "";
}
/** Erinnerungen sind in der dritten Person gespeichert („hat …“) und werden für die direkte Anrede umgestellt. */
const toYou = (t: string) => {
  const m = t.match(/^(hat|ist|wollte|war) (.+)$/);
  return m ? `${m[2]} ${{ hat: "hast", ist: "bist", wollte: "wolltest", war: "warst" }[m[1]!]}` : `„${t}“`;
};
const FREE: Record<string, { effects: string[]; tiers: [string, string, string] }> = {
  humble: { effects: ["sympathy.p+2", "trust.p+1"], tiers: ["Das nehme ich zur Kenntnis. Danke.", "Danke, das höre ich gern.", "So kenne ich dich. Danke dir."] },
  confident: { effects: ["respect.p+2"], tiers: ["Große Worte. Ich warte auf Taten.", "Gefällt mir. Jetzt musst du es zeigen.", "Daran habe ich nie gezweifelt."] },
  critical: { effects: ["sympathy.p-2", "trust.p-1"], tiers: ["Diesen Ton verbitte ich mir.", "Ich verstehe deinen Ärger, aber lass uns sachlich bleiben.", "Du darfst mir so etwas sagen. Lass uns in Ruhe darüber reden."] },
  emotional: { effects: ["sympathy.p+3"], tiers: ["Verstehe.", "Schön, dass du das mit mir teilst.", "Das berührt mich. Wirklich."] },
  evasive: { effects: [], tiers: ["Gut, dann warte ich ab.", "Kein Problem, melde dich, wenn du so weit bist.", "Ich kenne dich. Wir reden, wenn du bereit bist."] },
  neutral: { effects: ["sympathy.p+1"], tiers: ["In Ordnung.", "Alles klar, danke für die Info.", "Alles klar! Meld dich jederzeit."] },
};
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
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: t.label, is_read: 1 });
  const last = ctx.one("SELECT date FROM decision WHERE career_id=? AND area='Gespräch' AND ref_id=? AND title=? ORDER BY date DESC LIMIT 1", p.id, t.label)?.date;
  const repeated = last && Date.parse(ctx.date) - Date.parse(last) < 21 * 86400000;
  const ok = !t.good || t.good(ctx, p);
  const branch = repeated ? { effects: [], reply: "Darüber haben wir doch gerade erst gesprochen. An meiner Haltung hat sich nichts geändert." } : ok ? { effects: t.effects, reply: t.reply(ctx, p) + recall(ctx, p) } : t.bad!;
  applyEffects(ctx, branch.effects, { cast: { p: p.id }, reason: `Gespräch mit ${p.name}: „${t.label}“` });
  if (t.memory && !repeated) ctx.remember(p.id, ...t.memory);
  if (!repeated) ctx.decide("Gespräch", t.label, p.name, branch.reply, { type: "person", id: p.id });
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text: branch.reply, is_read: 1 });
  return branch.reply;
}
export function freeText(ctx: Ctx, personId: string, text: string, aiReply?: string): string {
  const p = ctx.get("person", personId, "Person"), r = ctx.relation(personId);
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text, is_read: 1 });
  const tone = analyzeTone(text), bank = FREE[tone]!;
  const today = ctx.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=? AND direction='out' AND date=?", p.id, ctx.date)!.n;
  if (today <= 2) applyEffects(ctx, bank.effects, { cast: { p: p.id }, reason: `Freie Nachricht an ${p.name} (${tone})` });
  if (tone === "critical") ctx.remember(p.id, "hat mir in einer Nachricht deutliche Kritik geschrieben", -1);
  const tier = (r?.trust ?? 50) > 68 ? 2 : (r?.trust ?? 50) > 38 ? 1 : 0;
  const question = /\?\s*$/.test(text.trim());
  const reply = aiReply ?? (question && tone === "neutral" ? questionReply(ctx, { ...p, ...r, id: p.id }, text) : bank.tiers[tier]! + recall(ctx, p));
  ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text: reply, is_read: 1, ai: aiReply ? 1 : 0 });
  return reply;
}
function questionReply(ctx: Ctx, p: Row, text: string): string {
  const by = (re: RegExp, id: string) => (re.test(text) ? TOPICS.find((t) => t.id === id && t.roles.includes(p.role)) : undefined);
  const t = by(/einsatz|spielzeit|startelf|bank/i, "role") ?? by(/wechsel|transfer|angebot|markt|verein/i, "market") ?? by(/zufrieden|entwicklung|stehe/i, "vision") ?? by(/rat|soll ich|meinst du/i, "advice") ?? by(/besser|verbessern|fehlt/i, "feedback");
  if (t) return t.reply(ctx, p);
  const next = ctx.one("SELECT opponent,date FROM match WHERE career_id=? AND status='planned' AND date>=? ORDER BY date LIMIT 1", ctx.date);
  if (/nächst|gegner|spiel/i.test(text) && next) return fill("Als Nächstes geht es am {d} gegen {o}. Konzentrier dich darauf.", { d: fmtDate(next.date), o: next.opponent });
  return "Das kann ich dir heute nicht seriös beantworten. Lass uns darüber sprechen, wenn wir mehr wissen.";
}
