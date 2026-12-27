import { z } from "zod";
import { fitFor } from "./injury.ts";
import { addDays, diffDays, fmtDate, isIsoDate } from "../../shared/dates.ts";
import { airlineOf, DESTS, destOf, distance, type Dest, type Good, goodOf, MAX_AHEAD, MAX_NIGHTS, NO_BED, quote, RIDES, SELLER, siteOf, siteOfItem, type Stay, stayPrice, staysFor, type Who } from "../data/web.ts";
import type { Row } from "../db/store.ts";
import { deliver, email } from "./chat.ts";
import { clamp, type Ctx, UserError } from "./context.ts";
import { book, originOf } from "./finance.ts";
import { fill, list, money } from "./fmt.ts";
import { fanPost } from "./media.ts";
import { hash } from "./rng.ts";
import { inMood, near, outingsFor } from "./outings.ts";
import { skipTraining } from "./schedule.ts";
import { fresh, voiceOf } from "./voices.ts";

/* ───────── Grundlagen, die Anzeige und Buchung gemeinsam nutzen ───────── */
export const webSeed = (ctx: Ctx) => String(hash(`web|${ctx.career.seed}`));
/** Mitreisen können dieselben Menschen, mit denen auch ein Wochenende weg infrage kommt. */
export const canTravel = (ctx: Ctx, p: Row) => !!p.active && inMood(p) && outingsFor(p, null, ctx.date).some((o) => o.id === "stadt");
const person = (ctx: Ctx, id: string) => ({ ...ctx.get("person", id, "Person"), ...ctx.relation(id), id }) as Row;
const span = (t: Row) => `${fmtDate(t.start_date).slice(0, 6)} bis ${fmtDate(t.end_date)}`, nights = (t: Row) => diffDays(t.start_date, t.end_date), heads = (t: Row) => 1 + t.people.length;
const homeAt = (ctx: Ctx, dest: string) => ctx.one("SELECT id, name FROM property WHERE career_id=? AND dest=? AND status='owned' LIMIT 1", dest);
const need = (ctx: Ctx, n: number) => { if (n > ctx.balance()) throw new UserError(`Dafür reicht dein Konto nicht. Es kostet ${money(n)}.`); };
const open = (ctx: Ctx, id: string) => { const t = ctx.get("trip", id, "Reise"); if (t.status !== "booked") throw new UserError("Diese Reise lässt sich nicht mehr ändern."); return t; };

/* ───────── Flug ───────── */
export const flightSchema = z.object({ site: z.string().max(20), dest: z.string().max(20), start: z.string().refine(isIsoDate, "Ungültiges Datum"), end: z.string().refine(isIsoDate, "Ungültiges Datum"), cabin: z.string().max(20), extras: z.array(z.string().max(20)).max(6).default([]), people: z.array(z.string().min(3).max(60)).max(5).default([]) });
const PACK: Record<Who, string[]> = {
  partner: ["WARTE. {dest}?? Ich pack schon", "Du kannst mich doch nicht einfach so überraschen. Doch, kannst du", "{dest}. Ich hab grad kurz gequietscht", "Nur wir und {dest}. Ich zähl die Tage", "Ok ich brauch SOFORT einen neuen Koffer", "Dein Ernst? Ich freu mich so"],
  parent: ["Nach {dest}! Ich hole gleich den Koffer vom Schrank.", "Ach, das wäre doch nicht nötig gewesen. Wann geht es los?", "Da wollte ich immer mal hin. Danke, mein Schatz.", "Ich schreibe schon mal eine Packliste. Für dich auch."],
  near: ["{dest}?? ich bin so dabei", "hab grad alles andere abgesagt", "ok wer sitzt am fenster. ich.", "du zahlst? dann bin ich quasi schon da 😂", "{dest} wird sowas von gut", "tasche ist gepackt. seit eben"],
  work: ["Danke für die Einladung. Bin dabei."],
};
const HARD: Record<Who, string[]> = { partner: ["Aber HardJet? Mein Rücken weint jetzt schon"], parent: ["Ist HardJet nicht die mit den Holzsitzen?"], near: ["alter HardJet 😂 nehm mir ein kissen mit"], work: ["HardJet, mutig."] };
const JET: Record<Who, string[]> = { partner: ["Moment. PRIVATJET??"], parent: ["Ein eigenes Flugzeug? Kind, wer soll das bezahlen."], near: ["PRIVATJET. ich zieh ein hemd an"], work: ["Privatjet. Respekt."] };
export function bookFlight(ctx: Ctx, i: z.infer<typeof flightSchema>): string {
  const a = airlineOf(i.site), d = destOf(i.dest), s = siteOf(i.site); if (!a || !d || !s) throw new UserError("Diesen Flug gibt es nicht.");
  const n = diffDays(i.start, i.end); if (i.start <= ctx.date) throw new UserError("Der früheste Abflug ist morgen."); if (diffDays(ctx.date, i.start) > MAX_AHEAD) throw new UserError(`Flüge gibt es höchstens ${MAX_AHEAD} Tage im Voraus.`); if (n < 1 || n > MAX_NIGHTS) throw new UserError(`Möglich sind 1 bis ${MAX_NIGHTS} Nächte.`);
  const m = matchIn(ctx, i.start, i.end); if (m) throw new UserError(`Da kannst du nicht weg. Am ${fmtDate(m.date)} spielst du gegen ${m.opponent}.`);
  const t = ctx.one("SELECT * FROM trip WHERE career_id=? AND status IN ('booked','away') AND start_date<=? AND end_date>=?", i.end, i.start); if (t) throw new UserError(`In der Zeit bist du schon in ${destOf(t.dest)?.name}.`);
  const app = ctx.one("SELECT title, date FROM appointment WHERE career_id=? AND plan IS NOT NULL AND status='planned' AND date>=? AND date<=?", i.start, i.end); if (app) throw new UserError(`Am ${fmtDate(app.date)} hast du schon was vor: ${app.title}.`);
  const ids = [...new Set(i.people)], people = ids.map((id) => person(ctx, id)); for (const p of people) if (!canTravel(ctx, p)) throw new UserError(`${p.name} kann gerade nicht mitkommen.`);
  if (!a.cabins.some((c) => c.id === i.cabin)) throw new UserError("Diese Klasse gibt es nicht."); const extras = [...new Set(i.extras)].filter((e) => a.extras.some((x) => x.id === e));
  const q = quote(webSeed(ctx), a, d, originOf(ctx), { start: i.start, end: i.end, today: ctx.date, people: ids.length + 1, cabin: i.cabin, extras }); if (!q) throw new UserError(`${s.name} fliegt diese Strecke nicht oder hat nicht genug Plätze.`);
  need(ctx, q.price);
  const trip = ctx.add("trip", { dest: d.id, start_date: i.start, end_date: i.end, site: s.id, cabin: i.cabin, extras, people: ids, price: q.price, dep: q.dep, home: q.home, stay: null, ride: null, status: "booked", booked: ctx.date }), w = span(trip), src = { type: "trip", id: trip.id };
  book(ctx, { amount: -q.price, category: "travel", text: `${s.name}: Flug nach ${d.name}`, key: `trip:${trip.id}`, ref: src });
  ctx.appointment(i.start, `Abflug nach ${d.name}`, "reise", { detail: `${s.name}, ${q.dep} Uhr ab ${originOf(ctx).name}${people.length ? `, mit ${list(people.map((p) => p.name))}` : ""}`, ref_type: "trip", ref_id: trip.id }); ctx.appointment(i.end, `Rückflug aus ${d.name}`, "reise", { detail: `${s.name}, ${q.home} Uhr`, ref_type: "trip", ref_id: trip.id });
  email(ctx, s.name, `Deine Buchung: ${originOf(ctx).name} – ${d.name}`, fill(MAIL[s.id]!, { dest: d.name, dep: q.dep, home: q.home, w, price: money(q.price), n: ids.length + 1 }), { src });
  const own = homeAt(ctx, d.id); if (own) ctx.save("trip", trip.id, { stay: { id: "eigen", site: "casablank", name: own.name, text: "Dein eigenes Haus", night: 0, stars: 5, joy: 4, price: 0 } });
  else ctx.task(`Unterkunft für ${d.name} buchen`, { detail: `Vom ${w}. Zimmer gibt es auf Buchding, ganze Häuser auf Luftbude, Seltsames auf Trivialgo.`, due: i.start, link: `internet?s=buchding&t=${trip.id}`, dedupe: `bed:${trip.id}` });
  const rng = ctx.rng("pack", trip.id);
  for (const p of people) {
    const k = near(p), extra = ["hardjet", "ryanaeh"].includes(s.id) ? HARD[k] : s.id === "privatjetzt" ? JET[k] : [];
    ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: `Hab uns Flüge nach ${d.name} gebucht. ${w}`, is_read: 1 });
    const line = extra.length && rng.chance(0.6) ? [...extra, ...PACK[k]].slice(0, 1) : PACK[k]; deliver(ctx, p, fill(fresh(ctx, p, line, rng), { dest: d.name })); ctx.relate(p.id, "sympathy", 2, `Einladung nach ${d.name}`, src);
  }
  skipTraining(ctx, i.start, i.end, src);
  return `Gebucht: ${d.name}, ${w}. ${money(q.price)} bezahlt.`;
}
const MAIL: Record<string, string> = {
  hardjet: "Glückwunsch, du fliegst mit HardJet.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nBitte sei 3 Stunden vorher da. Wir sind es nicht. Handgepäck darf so groß sein wie deine Hand. Der Name sagt es ja.\n\nDiese Buchung kann nicht erstattet werden. Auch nicht, wenn du ganz lieb fragst.",
  ryanaeh: "Äh, hallo!\n\nDu hast es wirklich getan.\n\n{dest} (oder in der Nähe), {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nBitte Bordkarte ausdrucken, falten, bügeln und zweimal vorzeigen. Geld zurück gibt es, äh, nicht.\n\nRyanäh",
  eurowinzig: "Hallo,\n\nwir freuen uns ein kleines bisschen. Mehr passt hier nicht rein.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nDer Keks ist reserviert. Bei Storno erstatten wir 40 Prozent, ohne Keks.\n\nEurowinzig",
  condorsch: "Sonnige Grüße!\n\nDas Handtuch liegt schon.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nBitte schon im Flieger eincremen, das spart Zeit. Bei Storno gibt es 50 Prozent zurück und einen traurigen Smiley.\n\nCondorsch",
  singerpur: "Verehrter Fluggast,\n\nla la la, Ihre Buchung ist da.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nBitte teilen Sie uns Ihre Stimmlage mit. Bei Storno erstatten wir 70 Prozent. Die Strophe behalten Sie.\n\nSingerpur Airlines",
  lifthansa: "Guten Tag,\n\nvielen Dank, dass Sie mit uns nach oben fahren.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nBitte bleiben Sie von den Türen weg. Bei Storno vor Abflug erhalten Sie 80 Prozent zurück.\n\nIhre Lifthansa",
  emiratlos: "Verehrter Gast,\n\nwir sind selbst ein wenig sprachlos.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nEin heißes Tuch wartet bereits auf Sie. Bei Storno erstatten wir 60 Prozent und eine Dattel.\n\nEmiratlos",
  privatjetzt: "Hey,\n\nder Jet gehört euch.\n\n{dest}, {w}\nHin {dep} Uhr, zurück {home} Uhr\nPersonen: {n}\nBezahlt: {price}\n\nKommt, wann ihr wollt, wir fliegen eh erst los, wenn ihr da seid. Storno: 30 Prozent zurück, der Rest ist schon im Tank.\n\nPrivatJetzt",
};
const matchIn = (ctx: Ctx, from: string, to: string) => fitFor(ctx, ctx.all("SELECT date, opponent FROM match WHERE career_id=? AND status='planned' AND date>=? AND date<=? ORDER BY date", from, to))[0];

/* ───────── Unterkunft, Mietwagen, Storno ───────── */
export function bookStay(ctx: Ctx, i: { trip: string; stay: string }): string {
  const t = open(ctx, i.trip), d = destOf(t.dest)!, s = staysFor(webSeed(ctx), d).find((x) => x.id === i.stay); if (!s) throw new UserError("Diese Unterkunft gibt es nicht."); if (t.stay) throw new UserError("Für diese Reise ist schon eine Unterkunft gebucht.");
  const price = stayPrice(s, nights(t), heads(t)); need(ctx, price); ctx.save("trip", t.id, { stay: { ...s, price } }); ctx.closeTasks(`bed:${t.id}`);
  book(ctx, { amount: -price, category: "travel", text: `${siteOf(s.site)!.name}: ${s.name}, ${d.name}`, key: `stay:${t.id}`, ref: { type: "trip", id: t.id } });
  email(ctx, siteOf(s.site)!.name, `Bestätigt: ${s.name}`, `Alles klar für ${d.name}, ${span(t)}.\n\n${s.name}\n${s.text}\n${nights(t)} ${nights(t) === 1 ? "Nacht" : "Nächte"}, bezahlt: ${money(price)}\n\n${s.house ? "Der Schlüssel liegt dort, wo du zuerst suchen würdest. Bitte die Pflanzen grüßen." : "Check-in ab 15 Uhr, Handtuch auf die Liege ab 6 Uhr."}`, { src: { type: "trip", id: t.id } });
  return `${s.name} gebucht, ${money(price)} bezahlt.`;
}
export function bookRide(ctx: Ctx, i: { trip: string; ride: string }): string {
  const t = open(ctx, i.trip), r = RIDES.find((x) => x.id === i.ride); if (!r) throw new UserError("Dieses Auto ist schon weg."); if (t.ride) throw new UserError("Für diese Reise hast du schon einen Mietwagen."); if (ctx.age(t.start_date) < 18) throw new UserError("Einen Mietwagen gibt es erst ab 18.");
  const price = r.day * nights(t); need(ctx, price); ctx.save("trip", t.id, { ride: { id: r.id, name: r.name, joy: r.joy, price } }); book(ctx, { amount: -price, category: "travel", text: `${siteOf(r.site ?? "sechst")!.name}: ${r.name}, ${destOf(t.dest)!.name}`, key: `ride:${t.id}`, ref: { type: "trip", id: t.id } });
  return `${r.name} reserviert, ${money(price)} bezahlt.`;
}
/** Was bei einer Absage zurückkommt: Flug je nach Airline, Unterkunft bis sieben Tage vorher ganz, Mietwagen immer. */
export function refundOf(ctx: Ctx, t: Row) { const flight = Math.round((t.price * airlineOf(t.site)!.back) / 100), stay = Math.round((t.stay?.price ?? 0) * (diffDays(ctx.date, t.start_date) >= 7 ? 1 : 0.5)), ride = t.ride?.price ?? 0; return { flight, stay, ride, total: flight + stay + ride }; }
const SAD: Record<Who, string[]> = { partner: ["Oh. Ok. Schade, ich hatte schon gepackt", "Hm. Dann eben Balkon statt {dest}"], parent: ["Schade. Dann stelle ich den Koffer wieder weg."], near: ["neeein. {dest} wär so gut gewesen", "ok. koffer wieder auspacken dann"], work: ["Schade, dann ein andermal."] };
export function cancelTrip(ctx: Ctx, id: string, why?: string): string {
  const t = open(ctx, id), r = refundOf(ctx, t), d = destOf(t.dest)!; ctx.save("trip", t.id, { status: "cancelled" }); ctx.closeTasks(`bed:${t.id}`); ctx.store.run("UPDATE appointment SET status='cancelled' WHERE career_id=? AND ref_type='trip' AND ref_id=? AND status='planned'", ctx.id, t.id);
  book(ctx, { amount: r.total, category: "travel", text: `Erstattung: ${d.name}`, key: `trip-back:${t.id}`, ref: { type: "trip", id: t.id } });
  for (const pid of t.people) { const p = person(ctx, pid); if (!p.active) continue; ctx.add("message", { channel: "chat", person_id: p.id, direction: "out", date: ctx.date, text: `${d.name} wird leider nichts. ${why ?? "Ich musste absagen"}`, is_read: 1 }); deliver(ctx, p, fill(fresh(ctx, p, SAD[near(p)], ctx.rng("sad", t.id, pid)), { dest: d.name })); ctx.relate(p.id, "sympathy", why ? -1 : -3, `Reise nach ${d.name} abgesagt`); }
  return r.total ? `Storniert. ${money(r.total)} kommen zurück.` : "Storniert. Zurück gibt es leider nichts.";
}

/* ───────── Unterwegs ───────── */
const BACK: Record<Who, string[]> = {
  partner: ["Ich will zurück nach {dest}", "Zuhause ist so leise jetzt. War schön mit dir", "Hab grad 200 Fotos aussortiert. Auf 60 davon isst du", "Können wir {dest} nächstes Jahr nochmal machen?", "Der Koffer steht noch genau da, wo ich ihn hingestellt hab. Ich bin noch nicht bereit"],
  parent: ["Das waren so schöne Tage. Danke dir.", "Ich habe der Nachbarin alle Fotos gezeigt. Sie musste sich setzen.", "{dest} war wunderbar. Und du hast endlich mal geschlafen."],
  near: ["{dest} war legendär", "ich hab noch jetlag im kopf 😂", "nächstes mal bleiben wir länger", "bester trip. punkt."], work: ["Danke nochmal, das war richtig gut."],
};
const BED: Record<Who, string[]> = { partner: ["Dieses Klappbett vergess ich dir nie 😅"], parent: ["Nächstes Mal buche ich das Zimmer, ja?"], near: ["klappbett war hart. aber ehrlich"], work: ["Über das Klappbett reden wir noch."] };
const HOWIS: Record<string, [string, [string, string], [string, string]][]> = {
  partner: [["Und, wie ist {dest}? Ohne mich natürlich nur halb so gut, oder", ["Ohne dich fehlt was", "Gute Antwort. Ich nehm ein Mitbringsel"], ["Ganz ok 😄", "GANZ OK. Bring mir was mit, sonst"]], ["Schick mir ein Foto aus {dest}. Aber eins mit dir drauf", ["Kommt sofort", "Ok, Bräune steht dir"], ["Meine Haare sind gerade schwierig", "Die sind immer schwierig. Schick"]]],
  parent: [["Bist du gut in {dest} angekommen? Du hast dich nicht gemeldet.", ["Ja, alles gut hier", "Dann bin ich beruhigt. Creme dich ein."], ["Sorry, hab geschlafen", "Das ist die beste Ausrede. Schlaf weiter."]]],
  sibling: [["bring mir was aus {dest} mit. kein magnet", ["Du kriegst einen Magneten", "ich hasse dich 😂"], ["Was willst du denn", "überrasch mich. kein magnet"]]], friend: [["Wie ist {dest}? Lohnt sich das oder fährst du da nur zum Schlafen hin", ["Lohnt sich richtig", "Dann nächstes Mal mit mir"], ["Ich schlafe. Viel", "Respekt. Genau so geht Urlaub"]]], family: [["Viel Spaß in {dest}! Erhol dich gut.", ["Danke dir", "Und iss was Ordentliches!"], ["Mach ich", "Sehr gut."]]],
};
export function dailyTrips(ctx: Ctx) {
  for (const t of ctx.all("SELECT * FROM trip WHERE career_id=? AND status='booked' AND start_date<=? ORDER BY start_date", ctx.date)) {
    const m = matchIn(ctx, ctx.date, t.end_date), d = destOf(t.dest)!; if (m) { cancelTrip(ctx, t.id, `Wir spielen am ${fmtDate(m.date).slice(0, 6)}`); ctx.note("travel", `Reise nach ${d.name} storniert: Am ${fmtDate(m.date)} spielst du gegen ${m.opponent}`, "internet"); continue; }
    const own = !t.stay && homeAt(ctx, d.id), stay: Row = t.stay ?? (own ? { id: "eigen", site: "casablank", name: own.name, text: "", night: 0, stars: 5, joy: 4, price: 0 } : { ...NO_BED, price: 0 }), rng = ctx.rng("abflug", t.id), a = airlineOf(t.site)!, late = rng.chance(a.late);
    ctx.save("trip", t.id, { status: "away", stay, late: late ? 1 : 0 }); ctx.closeTasks(`bed:${t.id}`);
    if (late) { ctx.adjust("morale", -1, `${siteOf(t.site)!.name} hatte Verspätung`); email(ctx, siteOf(t.site)!.name, "Dein Flug hat Verspätung", rng.pick(["Der Pilot sucht noch den Schlüssel. Wir melden uns.", "Grund: Das Flugzeug ist noch woanders. Neue Abflugzeit: später.", "Ein Vogel sitzt auf der Startbahn und wirkt entschlossen.", "Technischer Defekt an der Kaffeemaschine. Ohne Kaffee fliegt hier niemand."]), { src: { type: "trip", id: t.id } }); }
    ctx.note("travel", `Ab nach ${d.name}! ${late ? "Mit etwas Verspätung, aber immerhin." : "Guten Flug."}`, "internet");
    if (t.site === "privatjetzt" && rng.chance(0.5)) { const last = ctx.self().name.split(" ").at(-1); fanPost(ctx, fill(rng.pick(["{last} fliegt jetzt privat. Und ich stehe seit 40 Minuten an der Bushaltestelle.", "Privatjet, {last}? Der Zug nach {dest} hätte auch WLAN gehabt. Manchmal.", "Hat jemand gesehen, in was für einen Flieger {last} gestiegen ist?"]), { last, dest: d.name }), "fan", rng); ctx.adjust("fans", -1, "Reise im Privatjet"); }
    const ask = ctx.people("family", "friend").filter((p) => !t.people.includes(p.id) && HOWIS[voiceOf(p)] && inMood(p)); if (ask.length && nights(t) >= 2) { const p = rng.pick(ask), q = rng.pick(HOWIS[voiceOf(p)]!); deliver(ctx, p, fill(q[0], { dest: d.name }), { options: q.slice(1).map((o, k) => ({ id: "ab"[k]!, label: o[0]!, effects: ["sympathy.p+1"], reply: o[1]! })) }); }
  }
  for (const t of ctx.all("SELECT * FROM trip WHERE career_id=? AND status='away' AND end_date<=?", ctx.date)) comeHome(ctx, t);
  for (const o of ctx.all("SELECT * FROM purchase WHERE career_id=? AND status='ordered' AND due<=?", ctx.date)) arrive(ctx, o);
}
function comeHome(ctx: Ctx, t: Row) {
  const d = destOf(t.dest)!, a = airlineOf(t.site)!, n = nights(t), src = { type: "trip", id: t.id }, title = `Reise nach ${d.name}`; ctx.save("trip", t.id, { status: "done" });
  const flight = (a.cabins.find((c) => c.id === t.cabin)?.joy ?? 0) + a.extras.filter((e) => t.extras.includes(e.id)).reduce((s, e) => s + (e.joy ?? 0), 0), bed = t.stay?.joy ?? 0, joy = clamp(1 + Math.min(4, n * 0.5) + flight * 0.6 + bed * 0.8 + (t.ride?.joy ?? 0) * 0.6 + (t.people.length ? 1 : 0), -2, 10);
  ctx.adjust("morale", joy, title, src); if (n >= 3) ctx.adjust("fitness", bed >= 2 ? 3 : bed < 0 ? -2 : 1, title, src);
  const recent = ctx.one("SELECT COUNT(*) n FROM trip WHERE career_id=? AND status='done' AND id<>? AND end_date>=?", t.id, addDays(ctx.date, -60))!.n;
  for (const pid of t.people) { const p = person(ctx, pid); if (!p.active) continue; ctx.relate(p.id, "sympathy", clamp(joy, 1, 9) / (1 + recent), title, src); ctx.relate(p.id, "trust", clamp(joy, 1, 9) / 3 / (1 + recent), title, src); ctx.remember(p.id, `war mit mir in ${d.name}`, 1, src); deliver(ctx, p, fill(fresh(ctx, p, bed < 0 ? BED[near(p)] : BACK[near(p)], ctx.rng("back", t.id, pid)), { dest: d.name }), { options: [{ id: "a", label: "War richtig schön", effects: ["sympathy.p+1"], reply: near(p) === "partner" ? "❤️" : near(p) === "parent" ? "Das fand ich auch." : "👊" }] }); }
  ctx.note("travel", `Zurück aus ${d.name}. ${bed < 0 ? "Der Rücken meldet sich noch." : joy >= 6 ? "Selten so gut erholt." : "Tat gut."}`, "internet");
}

/* ───────── Shops ───────── */
const GIFT: Record<Who, Record<"love" | "ok" | "again", string[]>> = {
  partner: { love: ["Es hat grad geklingelt und jetzt sitz ich hier mit {x} und grinse", "{x}?! Wofür das denn? Nein egal, ich behalt es", "Du bist unmöglich. Danke ❤️", "Ich hab die Verpackung aufgerissen wie an Weihnachten"], ok: ["Paket ist da. {x}, das ist süß von dir", "Danke dir. Hätte ich nicht mit gerechnet", "Oh, {x}. Wie bist du denn darauf gekommen 😄"], again: ["Noch mal {x}? Jetzt hab ich zwei 😅", "Schatz. Das hast du mir schon mal geschenkt"] },
  parent: { love: ["Der Paketbote war da. {x}! Du sollst doch nicht so viel Geld ausgeben. Danke.", "Ich habe mich so gefreut, ich musste gleich deine Tante anrufen.", "Das bekommt einen Ehrenplatz."], ok: ["Danke für das Paket. {x} kann ich gut gebrauchen.", "Wie lieb von dir."], again: ["Danke, mein Schatz. Davon habe ich jetzt zwei, aber eins ist für die Nachbarin."] },
  near: { love: ["DIGGA {x}?? du bist krank. danke", "paket kam an. ich rede ab jetzt nur noch gut über dich", "okay das ist zu viel. ich nehms trotzdem"], ok: ["haha {x}. danke dir", "paket ist da, sehr stark", "danke mann, das kam unerwartet"], again: ["hab ich doch schon von dir 😂 egal, eins fürs auto"] },
  work: { love: ["Das wäre nicht nötig gewesen. Vielen Dank."], ok: ["Danke, sehr aufmerksam."], again: ["Danke. Jetzt habe ich ein zweites fürs Büro."] },
};
export const giftFits = (g: Good, p: Row) => !g.for || g.for.includes(near(p));
export function order(ctx: Ctx, i: { item: string; person_id?: string | null }): string {
  const g = goodOf(i.item); if (!g) throw new UserError("Das ist leider ausverkauft."); const p = i.person_id ? person(ctx, i.person_id) : null; if (p && !p.active) throw new UserError("Dieser Kontakt ist nicht mehr Teil deines Umfelds.");
  need(ctx, g.price); const days = ctx.rng("paket", g.id, ctx.date, i.person_id ?? "").int(1, 3), o = ctx.add("purchase", { item: g.id, site: g.site, price: g.price, person_id: p?.id ?? null, date: ctx.date, due: addDays(ctx.date, days), status: "ordered" });
  book(ctx, { amount: -g.price, category: g.price >= 1000 ? "luxury" : "shopping", text: `${siteOf(g.site)!.name}: ${g.name}${p ? ` für ${p.name}` : ""}`, key: `order:${o.id}`, ref: { type: "purchase", id: o.id } });
  return `${g.name} bestellt${p ? `, geht direkt an ${p.name}` : ""}. Lieferung in ${days} ${days === 1 ? "Tag" : "Tagen"}.`;
}
function arrive(ctx: Ctx, o: Row) {
  const g = goodOf(o.item)!, src = { type: "purchase", id: o.id }; ctx.save("purchase", o.id, { status: o.person_id ? "given" : "owned" });
  if (!o.person_id) { const had = ctx.one("SELECT COUNT(*) n FROM purchase WHERE career_id=? AND person_id IS NULL AND status='owned' AND id<>? AND due>=?", o.id, addDays(ctx.date, -30))!.n; ctx.adjust("morale", g.joy / (1 + had * 0.5), g.name, src); ctx.note("travel", `Paket ist da: ${g.name}`, "internet"); return; }
  const p = person(ctx, o.person_id); if (!p.active) return;
  const again = !!ctx.one("SELECT id FROM purchase WHERE career_id=? AND person_id=? AND item=? AND status='given' AND id<>?", p.id, g.id, o.id), recent = ctx.one("SELECT COUNT(*) n FROM purchase WHERE career_id=? AND person_id=? AND status='given' AND id<>? AND due>=?", p.id, o.id, addDays(ctx.date, -30))!.n;
  const good = giftFits(g, p), joy = (g.gift * (good ? 1 : 0.4) * (again ? 0.3 : 1)) / (1 + recent), pool = GIFT[near(p)][again ? "again" : good && g.gift >= 3.5 ? "love" : "ok"];
  ctx.relate(p.id, "sympathy", joy, `Geschenk: ${g.name}`, src); if (joy >= 3) ctx.remember(p.id, `hat von mir ${g.name} bekommen`, 1, src);
  deliver(ctx, p, fill(fresh(ctx, p, pool, ctx.rng("gift", o.id)), { x: g.name }), { src, options: [{ id: "a", label: "Gern geschehen", effects: ["sympathy.p+1"], reply: near(p) === "partner" ? "Du kriegst dafür was zurück. Irgendwann" : near(p) === "parent" ? "Danke noch mal, mein Schatz." : "👊" }] });
}

/* ───────── Verhandeln ───────── */
export const OFFERS = [5, 10, 25] as const;
/** Bis zu drei Versuche pro Anzeige. Die Schmerzgrenze des Verkäufers steht vorher fest, unter den Wiederverkaufswert geht er nie. */
export function haggle(ctx: Ctx, i: { table: "property" | "vehicle"; id: string; offer: number }): string {
  const x = ctx.get(i.table, i.id, "Anzeige"); if (x.status !== "market") throw new UserError("Diese Anzeige ist nicht mehr online."); const h: Row = x.haggle ?? { n: 0 }; if (h.shut) throw new UserError("Der Verkäufer verhandelt nicht mehr.");
  const site = siteOfItem(i.table, x), rng = ctx.rng("feilschen", x.id), soft = ["mobileh", "autoscheuch", "wgbesucht", "casablank", "immoschaut", "lustwagen"].includes(site), limit = rng.range(soft ? 4 : 0, soft ? 14 : 6), say = ctx.rng("sagt", x.id, h.n), price = Math.round((x.price * (1 - i.offer / 100)) / 10) * 10, floor = i.table === "vehicle" ? Math.ceil(x.value * 1.03) : 0;
  if (i.offer <= limit && price >= floor) { const text = say.pick(SELLER.yes); ctx.save(i.table, x.id, { price, haggle: { n: h.n + 1, shut: true, say: text, off: i.offer, from: x.price } }); return `Handschlag: ${money(price)} statt ${money(x.price)}.`; }
  const shut = h.n >= 2 || (i.offer >= 25 && say.chance(0.5)), text = say.pick(shut ? SELLER.bye : i.offer - limit < 5 ? SELLER.near : SELLER.far); ctx.save(i.table, x.id, { haggle: { n: h.n + 1, shut, say: text } }); return `Verkäufer: „${text}“`;
}

/* ───────── Ansicht ───────── */
export function webView(ctx: Ctx) {
  const o = originOf(ctx), people = ctx.all("SELECT p.*, r.sympathy, r.trust FROM person p LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.active=1 AND p.role IN ('family','friend','teammate','agent') ORDER BY CASE p.role WHEN 'family' THEN 0 WHEN 'friend' THEN 1 WHEN 'agent' THEN 2 ELSE 3 END, r.sympathy DESC"), names = new Map(ctx.all("SELECT id, name FROM person WHERE career_id=?").map((p) => [p.id, p.name]));
  return {
    date: ctx.date, seed: webSeed(ctx), origin: o, balance: ctx.balance(), costPct: ctx.cfg.purchaseCostPct, adult: ctx.age() >= 18, km: Object.fromEntries(DESTS.map((d) => [d.id, distance(o, d)])), homes: ctx.all("SELECT dest, name FROM property WHERE career_id=? AND dest IS NOT NULL AND status='owned'"),
    matches: fitFor(ctx, ctx.all("SELECT date, opponent FROM match WHERE career_id=? AND status='planned' AND date>=? ORDER BY date", ctx.date)), people: people.map((p) => ({ id: p.id, name: p.name, who: near(p), travel: canTravel(ctx, p) })),
    trips: ctx.all("SELECT * FROM trip WHERE career_id=? ORDER BY status='done' OR status='cancelled', CASE WHEN status IN ('booked','away') THEN start_date END, start_date DESC LIMIT 40").map((t) => ({ ...t, with: t.people.map((x: string) => names.get(x) ?? "?"), refund: t.status === "booked" ? refundOf(ctx, t) : null })),
    properties: ctx.all("SELECT * FROM property WHERE career_id=? AND status='market' ORDER BY price").map((x) => ({ ...x, site: siteOfItem("property", x) })), vehicles: ctx.all("SELECT * FROM vehicle WHERE career_id=? AND status='market' ORDER BY price").map((x) => ({ ...x, site: siteOfItem("vehicle", x) })),
    orders: ctx.all("SELECT * FROM purchase WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 60").map((x) => ({ ...x, to: x.person_id ? names.get(x.person_id) : null })),
  };
}
export type { Dest, Stay };
