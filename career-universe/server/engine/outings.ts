import { z } from "zod";
import { closeMates } from "./team.ts";
import { addDays, ageAt, diffDays, fmtDate, isIsoDate, weekday } from "../../shared/dates.ts";
import { OUTINGS, type Outing, type PlanKind } from "../data/outings.ts";
import { ACTIVE_TALK, AFTER_OUTING, SILENCE, SMALLTALK, type Moment, type Talk } from "../data/smalltalk.ts";
import { ASKTRAINING, BIGTALK, CLASH, DAYFITS, DAYFULL, HEARD, PLANTALK, UNDERSTANDING } from "../data/plan.ts";
import { HURT_DAILY, HURT_HEARD, HURT_WATCH } from "../data/hurt.ts";
import { COMING, FARTALK, fitsFar, NOTTODAY, VISIT } from "../data/far.ts";
import { destOf } from "../data/web.ts";
import { blockedBy, type Day, dayMeant, dayText, works } from "../../shared/schedule.ts";
import type { Row } from "../db/store.ts";
import { deliver } from "./chat.ts";
import { type Ctx, UserError } from "./context.ts";
import { book } from "./finance.ts";
import { fill, money } from "./fmt.ts";
import { hurtVars } from "./hurt-talk.ts";
import { fitFor, hurtNow, hurtOn } from "./injury.ts";
import { abroad, farFrom, places } from "./homes.ts";
import { crowded, dayName, dayWord, moodOf, nextFit, nextFree, planLine, schedule, skipTraining } from "./schedule.ts";
import { fresh, isPrivate, pattern, voiceOf } from "./voices.ts";

const AHEAD = 60;
/** Mit wem man was unternehmen kann: privates Umfeld und Mitspieler alles, der Berater geht nur mit essen. Unter 18 weder Bar noch Reisen zu zweit. */
export function outingsFor(p: Row, date: string | null, today = date, home = ""): Outing[] {
  const v = voiceOf(p); if (!isPrivate(v) && v !== "mate" && v !== "agent") return [];
  const m = date && Number(date.slice(5, 7)), tag = v === "agent" ? "work" : v;
  const young = !!p.birth_date && ageAt(p.birth_date, date ?? today!) < 18;
  return OUTINGS.filter((o) => (o.id !== "heimat" || (home && isPrivate(v))) && !(young && (o.id === "bar" || (o.days && !["parent", "sibling", "family"].includes(v)))) && (v !== "agent" || (o.kind === "essen" && o.id !== "kochen")) && !o.not?.includes(tag) && (!o.only || o.only.includes(v)) && (!m || !o.months || o.months.includes(m)));
}

/** Zocken geht online, nach Hause fährst du selbst. Für alles andere muss anreisen, wer woanders wohnt. */
export const remote = (id: string) => id === "zocken" || id === "heimat";

/* ───────── Vorschlag im Text erkennen ───────── */
const NOT = /\bkeine?n? (lust|bock|zeit|hunger)\b|gegessen|\bgestern\b|kann (heute |leider )?nicht|geht (heute |leider )?nicht|schaff.{0,12} nicht|was gibt/i;
const CUE = /\b(lass|la(ß|ss)t uns|wollen wir|woll?n wa|gehen wir|gehn wir|sollen wir|machen wir|fahren wir|lust|bock|hunger|komm|kommst|wie w(ä|ae)r|hast du zeit|lade? dich|ich lad|treffen|k(ö|oe)nnten|m(ü|ue)ssen wir|wir (zwei|beide)|heute abend|gehen|unternehmen)(?![a-zäöüß])|\?\s*$/i;
const KINDS: [PlanKind, RegExp][] = [
  ["trip", /urlaub|wegfahren|wegfliegen|verreisen|\btrip\b|ausflug|ans meer|an den see|skifahren|wellness|wochenende weg|malediven/i],
  ["shoppen", /shoppen|shopping|bummeln|klamotten|sneaker|schuhe kaufen/i],
  ["essen", /\bessen\b|\bhunger\b|restaurant|italiener|sushi|pizza|burger|d(ö|oe)ner|steak|fr(ü|ue)hst(ü|ue)ck|brunch|dinner|\bkochen\b|kaffee trinken|\bcaf(é|e)\b/i],
  ["zuhause", /netflix|serie (schauen|gucken)|film(abend)? .{0,20}(couch|zu ?hause)|\bcouch\b|zocken|spieleabend|was bestellen/i],
  ["ausgehen", /\bkino\b|\bfilm\b|\bbar\b|drink|was trinken|feiern gehen|konzert|theater|bowling|\bkart|therme|spazier|rausgehen|\braus\b|ausgehen|freizeitpark|weihnachtsmarkt|was (zusammen )?(zu )?(unternehmen|machen)|uns (mal )?(wieder )?treffen|treffen wir uns/i],
];
export function planIn(text: string): PlanKind | null { return NOT.test(text) || !CUE.test(text) ? null : KINDS.find(([, re]) => re.test(text))?.[0] ?? null; }
/** Wer dich gerade nicht leiden kann, sagt ab. */
export const inMood = (r?: Row) => (r?.sympathy ?? 50) >= 25;

const taste = (ctx: Ctx, p: Row, o: Outing) => { const l = ctx.rng("taste", p.id).sample(OUTINGS.filter((x) => x.price < 700), 9).map((x) => x.id), i = l.indexOf(o.id); return i < 0 ? 0 : i < 6 ? 1 : -1; };
export const near = (p: Row): "partner" | "parent" | "near" | "work" => { const v = voiceOf(p); return v === "partner" || v === "parent" ? v : v === "agent" ? "work" : "near"; };
const YES: Record<string, Record<"love" | "ok" | "meh" | "free", string[]>> = {
  partner: { love: ["JA. Endlich", "Du kennst mich zu gut", "Genau das wollt ich hören"], ok: ["Ok, bin dabei", "Gut. Ich zieh mir nur noch was anderes an", "Deal. Aber pünktlich, ja?", "Passt. Ich freu mich schon"], meh: ["Hm. Na gut, weil du's bist", "Ok, aber nächstes Mal such ich aus"], free: ["Klingt gemütlich", "Genau mein Tempo heute"] },
  parent: { love: ["Ach, wie schön! Das hatten wir ewig nicht."], ok: ["Sehr gerne. Ich ziehe die gute Jacke an.", "Da sage ich nicht nein."], meh: ["Wenn du meinst. Hauptsache, wir sehen uns."], free: ["Das reicht mir völlig.", "Schön. Ich bringe Kuchen mit."] },
  near: { love: ["ALTER JA", "da fragst du noch", "beste Idee seit Wochen"], ok: ["bin dabei", "ok, wann holst du mich ab", "passt mir gut", "safe"], meh: ["naja. ok", "hätt was anderes gewählt aber gut"], free: ["easy, bin dabei", "perfekt, bin eh pleite 😂"] },
  work: { love: ["Sehr gern. Da wollte ich eh mal wieder hin."], ok: ["Passt. Dann reden wir in Ruhe.", "Gut, trag ich mir ein."], meh: ["Können wir machen."], free: ["Können wir machen."] },
};
const FULL: Record<string, string[]> = { partner: ["Heute ist irgendwie nicht so meins", "Ich brauch gerade ein bisschen Abstand"], parent: ["Im Moment lieber nicht."], near: ["nee, lass mal", "grad nicht so die Laune dafür"], work: ["Gerade schlecht."] };
export const sayNo = (ctx: Ctx, p: Row) => fresh(ctx, p, FULL[near(p)]!, ctx.rng("no", p.id, ctx.date));
const WHERE: Record<string, string[]> = { partner: ["Ja bitte. Such du aus", "Bin sofort dabei. Wohin?", "Ja! Entscheid du, ich kann mich eh nicht entscheiden", "Gerne. Was schwebt dir vor?"], parent: ["Oh ja, gerne. Was machen wir?", "Da freue ich mich. Entscheide du."], near: ["bin dabei, was machen wir", "klar, such du aus", "ja safe. wohin?", "immer. sag wo"], work: ["Gern. Such du was aus."] };
export const sayWhere = (ctx: Ctx, p: Row) => fresh(ctx, p, WHERE[near(p)]!, ctx.rng("where", p.id, ctx.date, ctx.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=?", p.id)!.n));

/* ───────── Der Terminplan spricht mit ───────── */
const talks = (p: Row) => { const v = voiceOf(p); return isPrivate(v) || v === "mate" || v === "agent"; };
/** Vorschlag für einen Tag, der schon voll ist: Die Person erinnert dich daran und nennt den nächsten passenden Tag. */
export function dayFull(ctx: Ctx, p: Row, kind: PlanKind, text: string): { text: string; why: string; when: string } | null {
  if (kind === "trip") return null;
  const far = kind === "zuhause" ? "" : farFrom(ctx, p);
  const date = dayMeant(text, ctx.date), days = schedule(ctx, ctx.date, 24), day = days.find((d) => d.date === date), thing = { id: "", kind }, why = blockedBy(day, thing);
  // Am Abend vor dem Spiel gehen die Leute, die dich kennen, nicht mehr mit dir aus. Essen und Couch sind in Ordnung.
  const eve = !why && day?.kind === "final" && kind === "ausgehen"; if (!day || (!why && !eve && !(far && date === ctx.date))) return null;
  if (far && date === ctx.date) { const n = nextFit(days, date, thing), when = n ? dayWord(ctx.date, n.date) : "wenn der Spielplan Luft hat"; return { text: tidyStart(fill(fresh(ctx, p, NOTTODAY[near(p)]!, ctx.rng("nottoday", p.id, ctx.date, text)), { home: far, when })), why: `Du wohnst in ${far} und schaffst es heute nicht mehr`, when }; }
  const next = nextFit(days, date, thing), when = next ? dayWord(ctx.date, next.date) : "wenn der Spielplan Luft hat", key = eve ? "final" : day.kind === "travel" ? "travel" : day.kind === "match" ? (day.away ? "away" : "match") : "work";
  if (day.kind === "trip") return null;
  return { text: tidyStart(fill(fresh(ctx, p, DAYFULL[near(p)]![key], ctx.rng("full", p.id, ctx.date, text)), { opp: day.opp, when })), why: why || `Morgen ist Spiel gegen ${day.opp}`, when };
}
const tidyStart = (t: string) => t.replace(/(^|[.!?] )([a-zäöü])/g, (m, a, b, i) => (i === 0 || /^[a-zäöü]/.test(t) ? m : a + b.toUpperCase()));
const SAID = /\b(hab|habe|muss|geh|gehe|fahr|fahre|bin|komme|komm)\b.{0,24}\b(training|trainieren|einheit|reha|physio)\b|^(gleich|jetzt) training/i, GAME = /\b(gleich|heute|jetzt|nachher|muss)\b.{0,18}\b(spiel|anpfiff|warmmachen|stadion)\b/i, HOTEL = /\b(im|ins) (hotel|bus|flieger)\b/i;
/** „Hab gleich Training“ wird verstanden, solange es stimmt. */
export function heard(ctx: Ctx, p: Row, text: string): string | null {
  if (!talks(p) || /\?\s*$/.test(text.trim())) return null;
  const [day] = schedule(ctx, ctx.date, 1), k = SAID.test(text) ? "training" : GAME.test(text) ? "match" : HOTEL.test(text) ? "hotel" : null;
  if (!day || !k || (k === "match" && (day.kind !== "match" || day.played)) || (k === "hotel" && !["travel", "match"].includes(day.kind)) || (k === "training" && !works(day.kind))) return null;
  if (k === "training" && day.kind === "rehab") return fresh(ctx, p, HURT_HEARD[near(p)]!, ctx.rng("heard", p.id, ctx.date, text));
  return fresh(ctx, p, HEARD[near(p)]![k], ctx.rng("heard", p.id, ctx.date, text));
}
/** „Hab ich morgen frei?“ */
export function askedPlan(ctx: Ctx, p: Row, text: string): string | null {
  const next = /\bwann\b.{0,24}\b(spiel(e|en|t)?|match)\b|\bnächste[sn]? spiel\b/i.test(text) && !/\bgewonnen|verloren|gewinn/i.test(text);
  if (!talks(p) || !next && !/\bhab(e|en)? (ich|wir)\b.{0,24}\b(training|frei|spiel|was vor|termin)|\bwas (steht|hab ich).{0,16}\b(an|heute|morgen|vor)\b/i.test(text)) return null;
  const days = schedule(ctx, ctx.date, 21), day = next ? days.find((d) => (d.kind === "match" || d.missed) && !d.played) : days.find((d) => d.date === dayMeant(text, ctx.date)); if (!day) return null; const date = day.date;
  const w = dayWord(ctx.date, date), plan = next && day.missed ? `${w[0]!.toUpperCase()}${w.slice(1)} spielt ihr ${day.vs}, aber ohne dich. Du bist bis zum ${fmtDate(hurtOn(ctx, date)!.until).slice(0, 6)} raus` : `${w[0]!.toUpperCase()}${w.slice(1)} ${day.kind === "free" ? "hast du frei" : day.kind === "vacation" ? "hast du Urlaub" : day.kind === "match" ? `spielst du ${day.label.replace("Spiel ", "")}${day.big ? `, ${day.round}` : ""}` : day.kind === "trip" ? `bist du in ${day.dest}` : `hast du ${dayText(day)}`}`;
  return fill(fresh(ctx, p, ASKTRAINING[near(p)]![works(day.kind) || day.kind === "match" ? "yes" : "no"], ctx.rng("asked", p.id, date)), { plan });
}
const suits = (ctx: Ctx, p: Row, date: string): string[] => { const d = schedule(ctx, date, 1)[0]!, k = d.kind === "match" ? (d.played ? null : "match") : d.kind === "training" || d.kind === "recovery" ? "training" : d.kind === "free" || d.kind === "vacation" ? "free" : null; return k ? DAYFITS[near(p)]![k] : []; };
/** Ein Spiel ist in eine Verabredung gerutscht: Die andere Seite sieht es und verschiebt, ohne sauer zu sein. */
export function clearClashes(ctx: Ctx) {
  for (const a of ctx.all("SELECT * FROM appointment WHERE career_id=? AND plan IS NOT NULL AND status='planned' AND date>=? AND date<=?", ctx.date, addDays(ctx.date, 3))) {
    const o = OUTINGS.find((x) => x.id === a.plan), p = ctx.one("SELECT * FROM person WHERE career_id=? AND id=?", a.ref_id); if (!o || !p) continue;
    const day = schedule(ctx, a.date, 1)[0]!, m = (o.days ?? 1) > 1 ? free(ctx, a.date, o.days!) : undefined, why = m ? `Spiel gegen ${m.opponent}` : ["match", "travel", "final"].includes(day.kind) && blockedBy(day, o) ? (day.kind === "match" ? `Spiel gegen ${day.opp}` : day.kind === "travel" ? "Abreise zum Spiel" : "am nächsten Tag Spiel") : ""; if (!why) continue;
    ctx.save("appointment", a.id, { status: "cancelled" }); ctx.closeTasks(`app:${a.id}`);
    if (p.active) { const row = deliver(ctx, p, `${o.name} ${dayWord(ctx.date, a.date)}: ${fill(fresh(ctx, p, CLASH[near(p)]!, ctx.rng("clash", a.id)), { why })}`, { options: [{ id: "a", label: "Ja, holen wir nach", effects: ["sympathy.p+1"], reply: near(p) === "partner" ? "Hab ich mir schon aufgeschrieben ❤️" : near(p) === "parent" ? "Ich freue mich drauf." : "passt" }] }); if (inMood(ctx.relation(p.id))) ctx.save("message", row.id, { plan: o.kind }); }
  }
}

/* ───────── Verabreden, hingehen, absagen ───────── */
const free = (ctx: Ctx, date: string, days: number) => fitFor(ctx, ctx.all("SELECT date, opponent FROM match WHERE career_id=? AND status='planned' AND date>=? AND date<? ORDER BY date", date, addDays(date, days)))[0];
/** Reise, die an diesem Tag läuft oder gebucht ist. */
export const awayOn = (ctx: Ctx, date: string) => ctx.one("SELECT * FROM trip WHERE career_id=? AND status IN ('booked','away') AND start_date<=? AND end_date>=? LIMIT 1", date, date);
export const whenText = (ctx: Ctx, date: string) => { const n = diffDays(ctx.date, date); return n === 0 ? "heute" : n === 1 ? "morgen" : `am ${fmtDate(date).slice(0, 6)}`; };
export const outingSchema = z.object({ person_id: z.string().min(3).max(60), outing: z.string().max(30), date: z.string().refine(isIsoDate, "Ungültiges Datum"), ai_reply: z.string().max(2000).optional() });
/** Prüft eine Auswahl, ohne etwas zu verändern. */
export function checkOuting(ctx: Ctx, personId: string, outingId: string, date: string) {
  const p = { ...ctx.get("person", personId, "Person"), ...ctx.relation(personId), id: personId } as Row, o = outingsFor(p, date, date, abroad(ctx)).find((x) => x.id === outingId);
  if (!p.active) throw new UserError("Dieser Kontakt ist nicht mehr Teil deines Umfelds."); if (!o) throw new UserError("Das passt gerade nicht."); if (!inMood(p)) throw new UserError(`${p.name} hat im Moment keine Lust, was mit dir zu machen.`);
  if (date < ctx.date || diffDays(ctx.date, date) > AHEAD) throw new UserError(`Verabreden geht ab heute und höchstens ${AHEAD} Tage im Voraus.`);
  if (ctx.one("SELECT id FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND date=? AND status IN ('planned','done')", p.id, date)) throw new UserError(`Für den Tag seid ihr schon verabredet.`);
  const far = remote(o.id) ? "" : farFrom(ctx, p); if (far && date === ctx.date) throw new UserError(`${p.name} wohnt in ${far} und muss erst anreisen. Ab morgen geht das.`);
  const t = awayOn(ctx, date); if (t) throw new UserError(`Da bist du in ${destOf(t.dest)?.name}.`);
  const m = (o.days ?? 1) > 1 ? free(ctx, date, o.days!) : undefined; if (m) throw new UserError(`Das geht nicht, am ${fmtDate(m.date)} spielst du gegen ${m.opponent}.`);
  const why = blockedBy(schedule(ctx, date, 1)[0], o); if (why) throw new UserError(`Das geht nicht. ${why}.`);
  if (o.price > ctx.balance()) throw new UserError(`Dafür reicht dein Konto nicht. Es kostet ${money(o.price)}.`);
  return { p, o };
}
export function bookOuting(ctx: Ctx, i: { person_id: string; outing: string; date: string; ai_reply?: string }) {
  const { p, o } = checkOuting(ctx, i.person_id, i.outing, i.date), t = taste(ctx, p, o), pool = YES[near(p)]![t > 0 ? "love" : t < 0 ? "meh" : o.price < 30 ? "free" : "ok"];
  const far = remote(o.id) ? "" : farFrom(ctx, p), visit = o.id === "heimat" ? places(abroad(ctx))[0]! : "";
  ctx.store.run("UPDATE message SET answered='plan', is_read=1 WHERE career_id=? AND person_id=? AND channel='chat' AND direction='in' AND answered IS NULL AND plan IS NOT NULL", ctx.id, p.id);
  const w = whenText(ctx, i.date); ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: `${o.ask}, ${w}?`, is_read: 1 });
  for (const text of (i.ai_reply ?? fresh(ctx, p, visit ? VISIT[near(p)]! : far && ctx.rng("coming", p.id, i.date).chance(0.7) ? COMING[near(p)]! : far ? pool.filter((t) => fitsFar(t)) : (o.days ?? 1) === 1 && ctx.rng("plan", p.id, i.date).chance(0.6) && suits(ctx, p, i.date).length ? suits(ctx, p, i.date) : pool, ctx.rng("yes", p.id, o.id, i.date))).replaceAll("{home}", visit).split("\n").map((x) => x.trim()).filter(Boolean)) ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text, is_read: 1, ai: i.ai_reply ? 1 : 0 });
  const a = ctx.add("appointment", { date: i.date, title: `${o.name} mit ${p.name}`, kind: "privat", detail: `${o.hint}. ${o.price ? `Kostet ${money(o.price)}, bezahlt wird am selben Tag.` : "Kostet nichts."}`, ref_type: "person", ref_id: p.id, plan: o.id });
  return i.date === ctx.date ? enjoy(ctx, a) : `${o.name} ${w} steht im Kalender.`;
}
/** Findet statt: Geld geht runter, ihr seid euch näher. Sehr häufige Treffen bringen immer weniger. */
export function enjoy(ctx: Ctx, a: Row): string {
  const o = OUTINGS.find((x) => x.id === a.plan)!, p = ctx.get("person", a.ref_id), src = { type: "outing", id: a.id };
  if (o.price > ctx.balance()) throw new UserError(`Dafür reicht dein Konto gerade nicht. Es kostet ${money(o.price)}.`);
  const recent = ctx.one("SELECT COUNT(*) n FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status='done' AND id<>? AND date>=? AND date<=?", p.id, a.id, addDays(ctx.date, -7), ctx.date)!.n, all = ctx.one("SELECT COUNT(*) n FROM appointment WHERE career_id=? AND plan IS NOT NULL AND status='done' AND id<>? AND date>=? AND date<=?", a.id, addDays(ctx.date, -7), ctx.date)!.n;
  ctx.save("appointment", a.id, { status: "done", date: ctx.date }); ctx.closeTasks(`app:${a.id}`);
  book(ctx, { amount: -o.price, category: "outing", text: a.title, key: `outing:${a.id}`, src });
  const joy = (o.joy + taste(ctx, p, o) * 1.5) / (1 + recent);
  ctx.relate(p.id, "sympathy", joy, a.title, src); ctx.relate(p.id, "trust", joy / 3, a.title, src);
  if (all < 3) ctx.adjust("morale", Math.min(4, o.joy / 2), a.title, src); if (o.tired) ctx.adjust("fitness", -1.5, a.title, src);
  if ((o.days ?? 1) > 1) skipTraining(ctx, ctx.date, addDays(ctx.date, o.days! - 1), src);
  if ((o.days ?? 1) > 1) ctx.remember(p.id, `war mit mir unterwegs (${o.name})`, 1, src);
  return o.price ? `${a.title}: ${money(o.price)} bezahlt.` : `${a.title}. Schön war's.`;
}
const LATE: Record<string, string[]> = { partner: ["Ich saß da jetzt eine Stunde. Alleine.", "Du hast es vergessen, oder"], parent: ["Ich habe auf dich gewartet.", "Wir waren doch verabredet?"], near: ["wo warst du??", "danke fürs Versetzen"], work: ["Wir waren verabredet. Schade."] };
const OFF: Record<string, string[]> = { partner: ["Schade. Ich hatte mich schon gefreut", "Ok. Dann holen wir das nach, ja?"], parent: ["Ach schade. Dann ein andermal."], near: ["schade, nächstes Mal dann", "ok kein ding"], work: ["Kein Problem."] };
export const letDown = (ctx: Ctx, a: Row, late: boolean) => { const p = ctx.get("person", a.ref_id); if (p.active) deliver(ctx, p, fresh(ctx, p, (late ? LATE : OFF)[near(p)]!, ctx.rng("off", a.id)), late ? { options: [{ id: "a", label: "Tut mir echt leid", effects: ["trust.p+1"], reply: "Ok. Aber mach das nicht nochmal" }, { id: "b", label: "Hatte zu viel um die Ohren", reply: "Eine Nachricht hätte gereicht" }] } : {}); };

/* ───────── Von sich aus schreiben ───────── */
const RATE: Record<string, number> = { partner: 0.85, parent: 0.17, sibling: 0.2, friend: 0.2, family: 0.1, mate: 0.015 }, PATIENCE: Record<string, number> = { partner: 4, mate: 1 };
/** Wie oft sich eine Nachricht um deinen Tag dreht statt um den Alltag der anderen. */
const ABOUT: Partial<Record<Day["kind"], number>> = { match: 1, travel: 0.8, final: 0.65, training: 0.32, double: 0.55, recovery: 0.45, free: 0.5, vacation: 0.3, rehab: 0.5 };
const ON_PITCH = /schuh|\btor\b|trikot|tunnel|beine|getroffen|schwitz|pudding|einheit|zweimal|laufen|rennen/i;
/** Texte zum Tagesplan, die diese Person seit vier Monaten nicht benutzt hat. */
function dayTalk(ctx: Ctx, p: Row, v: string, mood: string | undefined, vars: Record<string, string | undefined>, big?: "day" | "eve"): Talk[] {
  const k = v as keyof typeof PLANTALK, l = ((big ? BIGTALK[k]?.[big] : mood === "watch" ? HURT_WATCH[k] : mood === "rehab" ? [...(PLANTALK[k]?.rehab ?? []), ...(HURT_DAILY[k] ?? [])] : mood && PLANTALK[k]?.[mood as "home"]) || []).filter((t) => !vars.home || fitsFar(t, v === "partner")); if (!l.length) return [];
  const said = ctx.all("SELECT text t FROM message WHERE career_id=? AND person_id=? AND direction='in' AND date>=?", p.id, addDays(ctx.date, -120)).map((x) => x.t as string);
  return l.filter((t) => { const all = [t.t, ...t.a, ...t.b].join(" "); return !(all.match(/\{(\w+)\}/g) ?? []).some((k) => !vars[k.slice(1, -1)]) && (ctx.isPlayer || !ON_PITCH.test(all)) && !said.some((x) => pattern(t.t).test(x)); });
}
/** Je enger, desto öfter. Wer keine Antwort bekommt, hört nach ein paar Nachrichten auf und fragt erst viel später noch einmal nach. */
export function dailyNear(ctx: Ctx) {
  const days = schedule(ctx, ctx.date, 9), today = days[0]!, hurt = hurtNow(ctx), next = fitFor(ctx, ctx.all("SELECT date, opponent, venue FROM match WHERE career_id=? AND status='planned' AND date=? LIMIT 1", addDays(ctx.date, 1)))[0], rest = nextFree(days, ctx.date), rush = crowded(ctx), mood = moodOf(today), gone = today.kind === "travel" || today.kind === "trip" || (today.kind === "match" && !!today.away);
  const m: Moment = { month: Number(ctx.date.slice(5, 7)), weekday: weekday(ctx.date), match: !!next, away: next?.venue === "A", gone, today: today.kind === "match", work: works(days[1]!.kind), duty: works(today.kind), clear: !days.slice(0, 5).some((d) => d.kind === "match"), hurt: !!hurt };
  const trip = awayOn(ctx, ctx.date), base = { opp: today.opp ?? next?.opponent, time: today.time, day: rest && dayName(rest.date), round: today.round, ...(hurt ? hurtVars(ctx, hurt) : {}) }, big = today.big && !today.played ? (today.kind === "match" ? "day" : "eve") as "day" | "eve" : undefined;
  const mates = closeMates(ctx);
  for (const p of ctx.people("family", "friend", "teammate")) {
    if (p.role === "teammate" && !mates.has(p.id)) continue;
    if (trip?.people.includes(p.id)) continue; // Wer neben dir sitzt, schreibt dir nicht.
    const v = voiceOf(p), pool = SMALLTALK[v as keyof typeof SMALLTALK]; if (!pool) continue;
    const rng = ctx.rng("near", p.id, ctx.date), roll = rng.next(), went = ctx.one("SELECT id FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status='done' AND date=?", p.id, addDays(ctx.date, -1));
    if (went ? roll > 0.6 : roll > RATE[v]! * (0.4 + (p.sympathy ?? 50) / 100)) continue;
    const l = ctx.all("SELECT direction, date FROM message WHERE career_id=? AND person_id=? AND channel='chat' ORDER BY date DESC, rowid DESC LIMIT 8", p.id); if (l[0]?.date === ctx.date) continue;
    const open = l.findIndex((x) => x.direction === "out"), waiting = open < 0 ? l.length : open, limit = PATIENCE[v] ?? 2, key = near(p);
    if (went) { deliver(ctx, p, fresh(ctx, p, AFTER_OUTING[key]!, rng), { options: [{ id: "a", label: "Fand ich auch", effects: ["sympathy.p+1"], reply: v === "partner" ? "❤️" : v === "parent" ? "Bis ganz bald." : "👊" }] }); continue; }
    if (waiting >= limit) { if (waiting < limit + 2 && diffDays(l[0]!.date, ctx.date) >= 14) deliver(ctx, p, fresh(ctx, p, rush ? UNDERSTANDING[key] ?? SILENCE[key]! : SILENCE[key]!, rng), { options: [{ id: "a", label: "Sorry, war viel los", effects: ["sympathy.p+1"], reply: v === "parent" ? "Schon gut. Schön, dass du schreibst." : "Schon ok. Schön, dass du noch lebst" }] }); continue; }
    // Zuerst zählt, was heute bei dir ansteht. Nur wenn dazu alles gesagt ist oder der Tag nichts hergibt, geht es um den Alltag.
    const far = farFrom(ctx, p), vars = { ...base, home: far || undefined };
    const grand = big && rng.chance(0.85) ? dayTalk(ctx, p, v, mood, vars, big) : [];
    const about = grand.length ? grand : rng.chance(today.missed ? 0.8 : ABOUT[today.kind] ?? 0) || (rush && rng.chance(0.2)) ? dayTalk(ctx, p, v, rush && today.kind !== "match" && rng.chance(0.35) ? "busy" : mood, vars) : [];
    // Wer woanders wohnt, erzählt von dort und schlägt nichts vor, wofür man um die Ecke wohnen müsste.
    const own = far ? FARTALK[v as keyof typeof FARTALK] ?? [] : [], news = own.length && rng.chance(0.4) ? own.filter((t) => !ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND direction='in' AND text=?", p.id, fill(t.t, { home: far }))) : [];
    const fits = about.length ? about : news.length ? news : [...pool.filter((t) => !far || fitsFar(t, v === "partner")), ...own].filter((t) => (!t.when || t.when(m)) && !(m.hurt && ACTIVE_TALK.test([t.t, ...t.a, ...t.b].join(" "))) && !(t.plan && t.plan !== "trip" && blockedBy(today, { id: "", kind: t.plan })));
    const text = fresh(ctx, p, fits.map((t) => t.t), rng), t = fits.find((x) => x.t === text)!, ask = t.plan && inMood(p) ? t.plan : undefined, say = (x: string) => fill(x, vars);
    const said = ctx.one("SELECT MAX(date) d FROM message WHERE career_id=? AND person_id=? AND direction='in' AND text=?", p.id, say(t.t))?.d; if (said && diffDays(said, ctx.date) < 300) continue; // Lieber still als zweimal dasselbe.
    const row = deliver(ctx, p, say(t.t), { options: [{ id: "a", label: say(t.a[0]), effects: ["sympathy.p+1"], reply: say(t.a[1]) }, { id: "b", label: say(t.b[0]), effects: ["sympathy.p+1"], reply: say(t.b[1]) }] });
    if (ask) ctx.save("message", row.id, { plan: ask });
  }
}
/** Für Claude: was ihr gerade vorhabt und zuletzt zusammen gemacht habt. */
export function together(ctx: Ctx, p: Row): string {
  const l = ctx.all("SELECT date, plan, status FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status IN ('planned','done') ORDER BY date DESC LIMIT 4", p.id), name = (a: Row) => OUTINGS.find((o) => o.id === a.plan)?.name ?? "";
  const plan = l.filter((a) => a.status === "planned").map((a) => `${name(a)} ${whenText(ctx, a.date)}`), done = l.filter((a) => a.status === "done").slice(0, 2).map((a) => `${name(a)} (${fmtDate(a.date)})`);
  const trips = ctx.all("SELECT dest, start_date, end_date, status, people_json FROM trip WHERE career_id=? AND status IN ('booked','away','done') ORDER BY start_date DESC LIMIT 6").filter((t) => t.people.includes(p.id) || t.status === "away");
  for (const t of trips.slice(0, 3)) { const text = `${t.people.includes(p.id) ? "gemeinsame Reise nach" : "ich bin gerade ohne dich in"} ${destOf(t.dest)?.name} (${fmtDate(t.start_date)} bis ${fmtDate(t.end_date)})`; (t.status === "done" ? done : plan).push(text); }
  return `${planLine(ctx, ctx.self().name)} ${plan.length ? `Fest verabredet: ${plan.join(", ")}. ` : ""}${done.length ? `Zuletzt zusammen gemacht: ${done.join(", ")}.` : ""}`.trim();
}
