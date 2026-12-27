import { z } from "zod";
import { addDays, ageAt, diffDays, fmtDate, isIsoDate, weekday } from "../../shared/dates.ts";
import { OUTINGS, type Outing, type PlanKind } from "../data/outings.ts";
import { AFTER_OUTING, SILENCE, SMALLTALK, type Moment } from "../data/smalltalk.ts";
import { destOf } from "../data/web.ts";
import type { Row } from "../db/store.ts";
import { deliver } from "./chat.ts";
import { type Ctx, UserError } from "./context.ts";
import { book } from "./finance.ts";
import { fill, money } from "./fmt.ts";
import { fresh, isPrivate, voiceOf } from "./voices.ts";

const AHEAD = 60;
/** Mit wem man was unternehmen kann: privates Umfeld und Mitspieler alles, der Berater geht nur mit essen. Unter 18 weder Bar noch Reisen zu zweit. */
export function outingsFor(p: Row, date: string | null, today = date): Outing[] {
  const v = voiceOf(p); if (!isPrivate(v) && v !== "mate" && v !== "agent") return [];
  const m = date && Number(date.slice(5, 7)), tag = v === "agent" ? "work" : v;
  const young = !!p.birth_date && ageAt(p.birth_date, date ?? today!) < 18;
  return OUTINGS.filter((o) => !(young && (o.id === "bar" || (o.days && !["parent", "sibling", "family"].includes(v)))) && (v !== "agent" || (o.kind === "essen" && o.id !== "kochen")) && !o.not?.includes(tag) && (!o.only || o.only.includes(v)) && (!m || !o.months || o.months.includes(m)));
}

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

/* ───────── Verabreden, hingehen, absagen ───────── */
const free = (ctx: Ctx, date: string, days: number) => ctx.one("SELECT date, opponent FROM match WHERE career_id=? AND status='planned' AND date>=? AND date<? ORDER BY date LIMIT 1", date, addDays(date, days));
/** Reise, die an diesem Tag läuft oder gebucht ist. */
export const awayOn = (ctx: Ctx, date: string) => ctx.one("SELECT * FROM trip WHERE career_id=? AND status IN ('booked','away') AND start_date<=? AND end_date>=? LIMIT 1", date, date);
export const whenText = (ctx: Ctx, date: string) => { const n = diffDays(ctx.date, date); return n === 0 ? "heute" : n === 1 ? "morgen" : `am ${fmtDate(date).slice(0, 6)}`; };
export const outingSchema = z.object({ person_id: z.string().min(3).max(60), outing: z.string().max(30), date: z.string().refine(isIsoDate, "Ungültiges Datum"), ai_reply: z.string().max(2000).optional() });
/** Prüft eine Auswahl, ohne etwas zu verändern. */
export function checkOuting(ctx: Ctx, personId: string, outingId: string, date: string) {
  const p = { ...ctx.get("person", personId, "Person"), ...ctx.relation(personId), id: personId } as Row, o = outingsFor(p, date).find((x) => x.id === outingId);
  if (!p.active) throw new UserError("Dieser Kontakt ist nicht mehr Teil deines Umfelds."); if (!o) throw new UserError("Das passt gerade nicht."); if (!inMood(p)) throw new UserError(`${p.name} hat im Moment keine Lust, was mit dir zu machen.`);
  if (date < ctx.date || diffDays(ctx.date, date) > AHEAD) throw new UserError(`Verabreden geht ab heute und höchstens ${AHEAD} Tage im Voraus.`);
  if (ctx.one("SELECT id FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND date=? AND status IN ('planned','done')", p.id, date)) throw new UserError(`Für den Tag seid ihr schon verabredet.`);
  const t = awayOn(ctx, date); if (t) throw new UserError(`Da bist du in ${destOf(t.dest)?.name}.`);
  const m = (o.days ?? 1) > 1 ? free(ctx, date, o.days!) : undefined; if (m) throw new UserError(`Das geht nicht, am ${fmtDate(m.date)} spielst du gegen ${m.opponent}.`);
  if (o.price > ctx.balance()) throw new UserError(`Dafür reicht dein Konto nicht. Es kostet ${money(o.price)}.`);
  return { p, o };
}
export function bookOuting(ctx: Ctx, i: { person_id: string; outing: string; date: string; ai_reply?: string }) {
  const { p, o } = checkOuting(ctx, i.person_id, i.outing, i.date), t = taste(ctx, p, o), pool = YES[near(p)]![t > 0 ? "love" : t < 0 ? "meh" : o.price < 30 ? "free" : "ok"];
  ctx.store.run("UPDATE message SET answered='plan', is_read=1 WHERE career_id=? AND person_id=? AND channel='chat' AND direction='in' AND answered IS NULL AND plan IS NOT NULL", ctx.id, p.id);
  const w = whenText(ctx, i.date); ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: `${o.ask}, ${w}?`, is_read: 1 });
  for (const text of (i.ai_reply ?? fresh(ctx, p, pool, ctx.rng("yes", p.id, o.id, i.date))).split("\n").map((x) => x.trim()).filter(Boolean)) ctx.add("message", { channel: "chat", person_id: p.id, direction: "in", date: ctx.date, text, is_read: 1, ai: i.ai_reply ? 1 : 0 });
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
  if ((o.days ?? 1) > 1) ctx.remember(p.id, `war mit mir unterwegs (${o.name})`, 1, src);
  return o.price ? `${a.title}: ${money(o.price)} bezahlt.` : `${a.title}. Schön war's.`;
}
const LATE: Record<string, string[]> = { partner: ["Ich saß da jetzt eine Stunde. Alleine.", "Du hast es vergessen, oder"], parent: ["Ich habe auf dich gewartet.", "Wir waren doch verabredet?"], near: ["wo warst du??", "danke fürs Versetzen"], work: ["Wir waren verabredet. Schade."] };
const OFF: Record<string, string[]> = { partner: ["Schade. Ich hatte mich schon gefreut", "Ok. Dann holen wir das nach, ja?"], parent: ["Ach schade. Dann ein andermal."], near: ["schade, nächstes Mal dann", "ok kein ding"], work: ["Kein Problem."] };
export const letDown = (ctx: Ctx, a: Row, late: boolean) => { const p = ctx.get("person", a.ref_id); if (p.active) deliver(ctx, p, fresh(ctx, p, (late ? LATE : OFF)[near(p)]!, ctx.rng("off", a.id)), late ? { options: [{ id: "a", label: "Tut mir echt leid", effects: ["trust.p+1"], reply: "Ok. Aber mach das nicht nochmal" }, { id: "b", label: "Hatte zu viel um die Ohren", reply: "Eine Nachricht hätte gereicht" }] } : {}); };

/* ───────── Von sich aus schreiben ───────── */
const RATE: Record<string, number> = { partner: 0.85, parent: 0.17, sibling: 0.2, friend: 0.2, family: 0.1, mate: 0.015 }, PATIENCE: Record<string, number> = { partner: 4, mate: 1 };
/** Je enger, desto öfter. Wer keine Antwort bekommt, hört nach ein paar Nachrichten auf und fragt erst viel später noch einmal nach. */
export function dailyNear(ctx: Ctx) {
  const next = ctx.one("SELECT opponent, venue FROM match WHERE career_id=? AND status='planned' AND date=? LIMIT 1", addDays(ctx.date, 1)), m: Moment = { month: Number(ctx.date.slice(5, 7)), weekday: weekday(ctx.date), match: !!next, away: next?.venue === "A" };
  const trip = awayOn(ctx, ctx.date);
  for (const p of ctx.people("family", "friend", "teammate")) {
    if (trip?.people.includes(p.id)) continue; // Wer neben dir sitzt, schreibt dir nicht.
    const v = voiceOf(p), pool = SMALLTALK[v as keyof typeof SMALLTALK]; if (!pool) continue;
    const rng = ctx.rng("near", p.id, ctx.date), roll = rng.next(), went = ctx.one("SELECT id FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status='done' AND date=?", p.id, addDays(ctx.date, -1));
    if (went ? roll > 0.6 : roll > RATE[v]! * (0.4 + (p.sympathy ?? 50) / 100)) continue;
    const l = ctx.all("SELECT direction, date FROM message WHERE career_id=? AND person_id=? AND channel='chat' ORDER BY date DESC, rowid DESC LIMIT 8", p.id); if (l[0]?.date === ctx.date) continue;
    const open = l.findIndex((x) => x.direction === "out"), waiting = open < 0 ? l.length : open, limit = PATIENCE[v] ?? 2, key = near(p);
    if (went) { deliver(ctx, p, fresh(ctx, p, AFTER_OUTING[key]!, rng), { options: [{ id: "a", label: "Fand ich auch", effects: ["sympathy.p+1"], reply: v === "partner" ? "❤️" : v === "parent" ? "Bis ganz bald." : "👊" }] }); continue; }
    if (waiting >= limit) { if (waiting < limit + 2 && diffDays(l[0]!.date, ctx.date) >= 14) deliver(ctx, p, fresh(ctx, p, SILENCE[key]!, rng), { options: [{ id: "a", label: "Sorry, war viel los", effects: ["sympathy.p+1"], reply: v === "parent" ? "Schon gut. Schön, dass du schreibst." : "Schon ok. Schön, dass du noch lebst" }] }); continue; }
    const fits = pool.filter((t) => !t.when || t.when(m)), text = fresh(ctx, p, fits.map((t) => t.t), rng), t = fits.find((x) => x.t === text)!, ask = t.plan && inMood(p) ? t.plan : undefined;
    const said = ctx.one("SELECT MAX(date) d FROM message WHERE career_id=? AND person_id=? AND direction='in' AND text=?", p.id, fill(t.t, { opp: next?.opponent }))?.d; if (said && diffDays(said, ctx.date) < 300) continue; // Lieber still als zweimal dasselbe.
    const row = deliver(ctx, p, fill(t.t, { opp: next?.opponent }), { options: [{ id: "a", label: t.a[0], effects: ["sympathy.p+1"], reply: t.a[1] }, { id: "b", label: t.b[0], effects: ["sympathy.p+1"], reply: t.b[1] }] });
    if (ask) ctx.save("message", row.id, { plan: ask });
  }
}
/** Für Claude: was ihr gerade vorhabt und zuletzt zusammen gemacht habt. */
export function together(ctx: Ctx, p: Row): string {
  const l = ctx.all("SELECT date, plan, status FROM appointment WHERE career_id=? AND ref_id=? AND plan IS NOT NULL AND status IN ('planned','done') ORDER BY date DESC LIMIT 4", p.id), name = (a: Row) => OUTINGS.find((o) => o.id === a.plan)?.name ?? "";
  const plan = l.filter((a) => a.status === "planned").map((a) => `${name(a)} ${whenText(ctx, a.date)}`), done = l.filter((a) => a.status === "done").slice(0, 2).map((a) => `${name(a)} (${fmtDate(a.date)})`);
  const trips = ctx.all("SELECT dest, start_date, end_date, status, people_json FROM trip WHERE career_id=? AND status IN ('booked','away','done') ORDER BY start_date DESC LIMIT 6").filter((t) => t.people.includes(p.id) || t.status === "away");
  for (const t of trips.slice(0, 3)) { const text = `${t.people.includes(p.id) ? "gemeinsame Reise nach" : "ich bin gerade ohne dich in"} ${destOf(t.dest)?.name} (${fmtDate(t.start_date)} bis ${fmtDate(t.end_date)})`; (t.status === "done" ? done : plan).push(text); }
  return `${plan.length ? `Fest verabredet: ${plan.join(", ")}. ` : ""}${done.length ? `Zuletzt zusammen gemacht: ${done.join(", ")}.` : ""}`.trim();
}
