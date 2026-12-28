import { z } from "zod";
import type { Row, Store } from "./db/store.ts";
import { createCheckpoint, pruneHistory } from "./db/history.ts";
import { COMPETITION_TYPES, FORMATIONS, FREQUENCIES, NATIONS, PHILOSOPHIES, POSITIONS, REALISM_LEVELS, DIFFICULTIES, SQUAD_ROLES } from "../shared/constants.ts";
import { REALISM_FIELDS } from "../shared/realism.ts";
import { addDays, addYears, isIsoDate } from "../shared/dates.ts";
import { Ctx, revertSource, UserError } from "./engine/context.ts";
import { addClub, baselineSchema } from "./engine/create.ts";
import { OUTINGS, PLAN_KINDS } from "./data/outings.ts";
import { bookOuting, outingSchema } from "./engine/outings.ts";
import { destOf, goodOf } from "./data/web.ts";
import { bookFlight, bookRide, bookStay, cancelTrip, flightSchema, haggle, OFFERS, order } from "./engine/web.ts";
import { answerMessage, freeText, startTopic } from "./engine/chat.ts";
import * as coach from "./engine/coach.ts";
import { book, buyAsset, closeAccountCheck, income, sellAsset, toggleInsurance } from "./engine/finance.ts";
import { answerQuestion, declineInterview } from "./engine/interviews.ts";
import { anchorFor, fairValue } from "./engine/market.ts";
import { fixtureNews } from "./engine/fixtures.ts";
import { takeJersey } from "./engine/jerseys.ts";
import { placeSchema, removePlace, resetPlace, savePlace } from "./engine/places.ts";
import { numbersSchema, seasonNumbers } from "./engine/numbers.ts";
import { addDraw, dateDraw, drawSchema, dropDraw, seeDraw } from "./engine/draws.ts";
import { isLook, KINDS } from "../shared/looks.ts";
import { setSpot, spotSchema } from "./engine/travel.ts";
import { competitionId, loadSchedule, planMatch, reportFit, reportInjury, resetMatch, saveMatch, updateFixture } from "./engine/matches.ts";
import { answerMoment } from "./engine/moments.ts";
import { publish, userPost } from "./engine/media.ts";
import { replyTo } from "./engine/social.ts";
import { callup } from "./engine/national.ts";
import { addAgent, addPerson, addStaff } from "./engine/people.ts";
import { crown } from "./engine/honours.ts";
import { addAward, closeSeason } from "./engine/season.ts";
import { addMates, dropMate, PLACES, placeMate, saveMate, sortTeam } from "./engine/team.ts";
import { endDeal, negotiateDeal, respondDeal } from "./engine/sponsors.ts";
import { cast, decideEvent, spawnEvent } from "./engine/story.ts";
import { templateSchema } from "./story/schema.ts";
import { TEMPLATES } from "./story/index.ts";
import { advanceTo, attend, nextMatchday } from "./engine/time.ts";
import * as tr from "./engine/transfers.ts";
import { IMPORT_KINDS, IMPORT_LABEL, matchInput, squadInput } from "./import.ts";
import { fmtDate } from "../shared/dates.ts";
import { money } from "./engine/fmt.ts";

const id = z.string().min(3).max(60), date = z.string().refine(isIsoDate, "Ungültiges Datum"), eur = z.number().int().min(0).max(2_000_000_000), text = (n: number, min = 1) => z.string().trim().min(min).max(n);
const terms = z.object({ wage: eur, years: z.number().int().min(1).max(6), signing_bonus: eur.default(0), goal_bonus: eur.default(0), assist_bonus: eur.default(0), win_bonus: eur.default(0), title_bonus: eur.default(0), release_clause: eur.nullish().transform((v) => v || null), squad_role: z.enum(SQUAD_ROLES).nullish().transform((v) => v ?? null), severance_months: z.number().int().min(0).max(24).default(0) });
interface Def<S extends z.ZodType = z.ZodType> { schema: S; label: (i: z.output<S>, ctx: Ctx) => string; run: (ctx: Ctx, i: z.output<S>) => unknown; checkpoint?: string; quiet?: boolean }
const def = <S extends z.ZodType>(schema: S, label: Def<S>["label"], run: Def<S>["run"], o: Pick<Def, "checkpoint" | "quiet"> = {}): Def => ({ schema, label: label as any, run: run as any, ...o });
const none = z.object({}).default({});
const look = z.string().refine(isLook, "Diesen Hintergrund gibt es nicht.");
const fixtureInput = matchInput.pick({ date: true, competition: true, opponent: true, venue: true, team: true, round: true, derby: true, city: true });
const mateInput = z.object({ name: text(80, 2), position: z.enum(POSITIONS).nullish(), overall: z.number().int().min(30).max(99).nullish(), shirt_number: z.number().int().min(1).max(99).nullish(), nationality: z.string().max(60).nullish(), age: z.number().int().min(14).max(50).nullish(), lineup: z.enum(PLACES).nullish() });
const only = (ctx: Ctx, mode: string) => { if (ctx.career.mode !== mode) throw new UserError(mode === "coach" ? "Dieses Modul gehört zur Trainerkarriere." : "Dieses Modul gehört zur Spielerkarriere."); };

export const COMMANDS: Record<string, Def> = {
  /* Zeit */
  "time.day": def(none, () => "Nächster Tag", (c) => advanceTo(c, addDays(c.date, 1))),
  "time.week": def(none, () => "Nächste Woche", (c) => advanceTo(c, addDays(c.date, 7))),
  "time.matchday": def(none, () => "Zum nächsten Spieltag", (c) => advanceTo(c, nextMatchday(c))),
  "time.to": def(z.object({ date }), (i) => `Datum auf ${fmtDate(i.date)} gesetzt`, (c, i) => advanceTo(c, i.date)),
  "season.close": def(z.object({ final_rank: z.number().int().min(1).max(40).nullish(), titles: z.array(text(80)).max(10).default([]), awards: z.array(text(80)).max(20).default([]), next_start: date, next_league_id: id.nullish() }), (_i, c) => `Saisonwechsel nach ${c.season.label}`, (c, i) => closeSeason(c, i), { checkpoint: "Vor Saisonwechsel" }),
  /* Spieltage */
  "match.plan": def(matchInput.pick({ date: true, competition: true, competition_type: true, opponent: true, venue: true, team: true, round: true, derby: true, city: true }), (i) => `Spiel geplant: ${i.opponent}`, (c, i) => { c.closeTasks("first-fixture"); const m = planMatch(c, i); fixtureNews(c, [m.id]); return { id: m.id }; }),
  "match.update": def(matchInput.pick({ date: true, competition: true, competition_type: true, opponent: true, venue: true, team: true, round: true, derby: true, city: true }).extend({ id }), (i) => `Termin geändert: ${i.opponent}`, (c, i) => ({ id: updateFixture(c, i).id })),
  "match.save": def(matchInput, (i) => `Spieltag ${i.id ? "gespeichert" : "erfasst"}: ${i.opponent} ${i.gf}:${i.ga}`, (c, i) => { if (i.date > c.date) advanceTo(c, i.date); c.closeTasks("first-fixture"); return { id: saveMatch(c, i).id }; }),
  "schedule.load": def(z.object({ season_id: id }), () => "Echten Spielplan geladen", (c, i) => loadSchedule(c, i.season_id)),
  "match.place": def(spotSchema, () => "Spielort eingetragen", (c, i) => setSpot(c, i)),
  "draw.add": def(drawSchema, (i) => `Auslosung: ${i.competition}`, (c, i) => { c.closeTasks("first-fixture"); return { id: addDraw(c, i) }; }),
  "draw.seen": def(z.object({ id }), () => "Auslosung angesehen", (c, i) => seeDraw(c, i.id), { quiet: true }),
  "draw.date": def(z.object({ id, index: z.number().int().min(0).max(40), date }), () => "Termin zur Auslosung eingetragen", (c, i) => dateDraw(c, i)),
  "draw.remove": def(z.object({ id, games: z.boolean().default(false) }), () => "Auslosung gelöscht", (c, i) => dropDraw(c, i.id, i.games)),
  "match.reset": def(z.object({ id, keep: z.boolean().default(true) }), (_i) => "Spieltag zurückgesetzt", (c, i) => resetMatch(c, i.id, i.keep)),
  "match.plan_tactic": def(z.object({ match_id: id, tactic_id: id.nullish(), approach: text(60), focus: z.string().max(400).nullish(), lineup: z.array(id).max(11).default([]) }), () => "Matchplan gespeichert", (c, i) => { only(c, "coach"); c.get("match", i.match_id); const e = c.one("SELECT id FROM match_plan WHERE career_id=? AND match_id=?", i.match_id), d = { tactic_id: i.tactic_id ?? null, approach: i.approach, focus: i.focus ?? null, lineup: i.lineup }; if (e) c.save("match_plan", e.id, d); else c.add("match_plan", { match_id: i.match_id, ...d }); }),
  "standing.save": def(z.object({ competition_id: id, rows: z.array(z.object({ team: text(80), rank: z.number().int().min(1).max(60), played: z.number().int().min(0).default(0), won: z.number().int().min(0).default(0), drawn: z.number().int().min(0).default(0), lost: z.number().int().min(0).default(0), gf: z.number().int().min(0).default(0), ga: z.number().int().min(0).default(0), points: z.number().int().min(-20).default(0) })).max(60) }), () => "Tabelle aktualisiert", (c, i) => { c.get("competition", i.competition_id); c.store.run("DELETE FROM standing WHERE career_id=? AND season_id=? AND competition_id=?", c.id, c.season.id, i.competition_id); for (const r of i.rows) c.add("standing", { ...r, season_id: c.season.id, competition_id: i.competition_id, updated: c.date }); crown(c); }),
  "health.injury": def(z.object({ injury: text(80, 2), days: z.number().int().min(1).max(500) }), (i) => `Verletzung eingetragen: ${i.injury}`, (c, i) => { only(c, "player"); reportInjury(c, i); }),
  "health.fit": def(none, () => "Wieder fit gemeldet", (c) => { only(c, "player"); reportFit(c); }),
  /* Meldungen und kleine Entscheidungen */
  "alert.seen": def(z.object({ ids: z.array(id).max(200).optional() }), () => "Meldungen gelesen", (c, i) => { if (!i.ids) c.store.run("UPDATE alert SET seen=1 WHERE career_id=? AND seen=0", c.id); else for (const x of i.ids) c.store.run("UPDATE alert SET seen=1 WHERE career_id=? AND id=?", c.id, x); }, { quiet: true }),
  "moment.answer": def(z.object({ id, choice: z.number().int().min(0).max(3) }), () => "Kleine Entscheidung", (c, i) => answerMoment(c, i.id, i.choice)),
  "moment.later": def(z.object({ id }), () => "Entscheidung verschoben", (c, i) => { if (c.get("moment", i.id, "Situation").status === "open") c.save("moment", i.id, { status: "later" }); }, { quiet: true }),
  "jersey.take": def(z.object({ match_id: id, kind: z.enum(["swap", "own"]), who: text(60).nullish(), number: z.number().int().min(1).max(99).nullish(), kit: z.enum(["home", "away"]).nullish() }), (i) => (i.kind === "swap" ? "Trikot getauscht" : "Eigenes Trikot aufgehoben"), (c, i) => { const j = takeJersey(c, i); return { id: j.id, price: j.price }; }),
  "jersey.label": def(z.object({ id, who: text(60).nullish(), number: z.number().int().min(1).max(99).nullish(), kit: z.enum(["home", "away"]).nullish() }), () => "Trikot beschriftet", (c, i) => { c.get("jersey", i.id, "Trikot"); c.save("jersey", i.id, { who: i.who ?? null, number: i.number ?? null, ...(i.kit ? { kit: i.kit } : {}) }); }),
  /* Transfers */
  "offer.negotiate": def(z.object({ id, terms }), () => "Gegenforderung gestellt", (c, i) => tr.negotiate(c, i.id, i.terms)),
  "offer.delegate": def(z.object({ id }), () => "Verhandlung dem Berater überlassen", (c, i) => tr.delegate(c, i.id)),
  "offer.accept": def(z.object({ id }), () => "Angebot angenommen", (c, i) => tr.acceptOffer(c, i.id)),
  "offer.reject": def(z.object({ id }), () => "Angebot abgelehnt", (c, i) => tr.rejectOffer(c, i.id)),
  "offer.confirm": def(z.object({ id, coach_name: z.string().max(80).nullish() }), () => "Vollzug in EA FC bestätigt", (c, i) => tr.confirmOffer(c, i.id, { coachName: i.coach_name || undefined }), { checkpoint: "Vor Vertragsvollzug" }),
  "offer.ingame": def(z.object({ club_id: id, kind: z.enum(["transfer", "loan", "renewal", "coach_job"]), fee: eur.default(0), expires: date.nullish(), terms }), () => "Ingame-Angebot erfasst", (c, i) => ({ id: tr.enterIngameOffer(c, { ...i, expires: i.expires ?? undefined }).id })),
  "contract.renew": def(none, () => "Vertragsverlängerung angefragt", (c) => tr.requestRenewal(c)),
  "contract.set": def(z.object({ wage: eur, end_date: date, signing_bonus: eur.default(0), goal_bonus: eur.default(0), assist_bonus: eur.default(0), win_bonus: eur.default(0), title_bonus: eur.default(0), release_clause: eur.nullish(), squad_role: z.enum(SQUAD_ROLES).nullish() }), () => "Vertrag aus EA FC übernommen", (c, i) => {
    if (!c.career.club_id) throw new UserError("Ohne Verein kann kein Vertrag hinterlegt werden.");
    if (i.end_date <= c.date) throw new UserError("Das Vertragsende muss in der Zukunft liegen.");
    const cur = c.contract(); if (cur?.kind === "loan") throw new UserError("Während einer Leihe kann der Hauptvertrag nicht ersetzt werden.");
    if (cur) tr.closeContract(c, cur);
    tr.setContract(c, c.isPlayer ? "player" : "coach", c.career.club_id, { ...i, release_clause: i.release_clause ?? null, squad_role: i.squad_role ?? null }, c.date, i.end_date);
    c.closeTasks("contract-expiry"); c.closeTasks("profile");
  }),
  "loan.end": def(none, () => "Leihe beendet", (c) => { const l = c.contract(); if (l?.kind !== "loan") throw new UserError("Es läuft keine Leihe."); c.save("contract", l.id, { end_date: addDays(c.date, -1) }); tr.endLoan(c, { ...l, end_date: addDays(c.date, -1) }); }, { checkpoint: "Vor Leihende" }),
  "agent.fire": def(none, () => "Zusammenarbeit mit dem Berater beendet", (c) => { const a = c.one("SELECT * FROM agent_profile WHERE career_id=? AND status='active'"); if (!a) throw new UserError("Du hast keinen Berater."); c.save("agent_profile", a.id, { status: "ended", ended: c.date }); c.save("person", a.person_id, { active: 0, left_date: c.date }); const p = c.get("person", a.person_id); c.remember(p.id, "hat die Zusammenarbeit beendet", -2); c.chronicle("people", `Trennung von ${p.name}`, "Die Zusammenarbeit mit dem Berater ist beendet.", { info: "simulated" }); c.decide("Berater", p.name, "Zusammenarbeit beendet"); }),
  "agent.hire": def(z.object({ person_id: id }), () => "Neuen Berater verpflichtet", (c, i) => { if (c.one("SELECT id FROM agent_profile WHERE career_id=? AND status='active'")) throw new UserError("Beende zuerst die bestehende Zusammenarbeit."); const a = c.one("SELECT * FROM agent_profile WHERE career_id=? AND person_id=?", i.person_id); if (!a) throw new UserError("Berater nicht gefunden"); c.save("agent_profile", a.id, { status: "active", since: c.date, ended: null }); c.save("person", a.person_id, { active: 1, left_date: null }); if (!c.one("SELECT id FROM agent_profile WHERE career_id=? AND status='candidate'")) addAgent(c, c.rng("agents", c.date).int(0, 4), "candidate"); const p = c.get("person", i.person_id); c.decide("Berater", p.name, "Zusammenarbeit begonnen"); }),
  "agent.feedback": def(z.object({ offer_id: id, trust: z.boolean() }), (i) => (i.trust ? "Beraterempfehlung gefolgt" : "Berater widersprochen"), (c, i) => { const a = c.person("agent"); if (!a) throw new UserError("Du hast keinen Berater."); const o = c.get("transfer_offer", i.offer_id); if (c.one("SELECT id FROM decision WHERE career_id=? AND area='Berater' AND ref_id=?", o.id)) throw new UserError("Du hast dich zu dieser Empfehlung bereits geäußert."); c.relate(a.id, "trust", i.trust ? 4 : -2, i.trust ? "Du bist der Empfehlung gefolgt" : "Du hast der Empfehlung widersprochen"); if (!i.trust) c.relate(a.id, "respect", 2, "Du vertrittst eine eigene Meinung"); c.decide("Berater", "Empfehlung", i.trust ? "Vertraut" : "Widersprochen", undefined, { type: "offer", id: o.id }); }),
  /* Sponsoren & Geld */
  "sponsor.accept": def(z.object({ id }), () => "Sponsorenvertrag unterschrieben", (c, i) => respondDeal(c, i.id, "accept")),
  "sponsor.reject": def(z.object({ id }), () => "Sponsorenangebot abgelehnt", (c, i) => respondDeal(c, i.id, "reject")),
  "sponsor.negotiate": def(z.object({ id, monthly: eur, posts: z.number().int().min(0).max(4) }), () => "Mit Sponsor verhandelt", (c, i) => negotiateDeal(c, i.id, i)),
  "sponsor.cancel": def(z.object({ id }), () => "Sponsorenvertrag gekündigt", (c, i) => { const d = c.get("sponsor_deal", i.id); if (d.status !== "active") throw new UserError("Der Vertrag ist nicht aktiv."); book(c, { amount: -d.monthly * 2, category: "sponsor", text: "Vertragsstrafe wegen vorzeitiger Kündigung", key: `sponsorexit:${d.id}` }); endDeal(c, i.id, "Von dir gekündigt (Vertragsstrafe: zwei Monatsraten)"); c.adjust("media", -1, "Sponsorenvertrag gekündigt"); }),
  "finance.manual": def(z.object({ amount: z.number().int().min(-500_000_000).max(500_000_000).refine((x) => x !== 0, "Betrag fehlt"), category: z.enum(["luxury", "other", "advert", "living"]), text: text(120, 2) }), (i) => `Buchung: ${i.text}`, (c, i) => { if (i.category === "advert" && i.amount > 0) income(c, { amount: i.amount, category: "advert", text: i.text, agentCut: true }); else { if (i.amount < 0 && c.balance() + i.amount < 0) throw new UserError(`Das Guthaben (${money(c.balance())}) reicht nicht aus.`); book(c, { amount: i.amount, category: i.category, text: i.text }); if (i.category === "luxury") c.adjust("morale", Math.min(3, Math.log10(-i.amount + 1) / 2), `Gönnung: ${i.text}`); } closeAccountCheck(c); }),
  "finance.insurance": def(z.object({ kind: z.enum(["disability", "liability", "health"]) }), () => "Versicherung geändert", (c, i) => toggleInsurance(c, i.kind)),
  "asset.buy": def(z.object({ table: z.enum(["property", "vehicle", "business"]), id }), () => "Objekt gekauft", (c, i) => buyAsset(c, i.table, i.id, "buy")),
  "asset.rent": def(z.object({ table: z.enum(["property", "vehicle"]), id }), () => "Objekt gemietet", (c, i) => buyAsset(c, i.table, i.id, "rent")),
  "asset.sell": def(z.object({ table: z.enum(["property", "vehicle", "business"]), id }), () => "Objekt abgegeben", (c, i) => { sellAsset(c, i.table, i.id); closeAccountCheck(c); }),
  "property.residence": def(z.object({ id }), () => "Wohnsitz gewechselt", (c, i) => { const p = c.get("property", i.id); if (!["owned", "rented"].includes(p.status)) throw new UserError("Dieses Objekt gehört dir nicht."); if (p.dest) throw new UserError("Ein Ferienhaus kann nicht dein Hauptwohnsitz sein. Zum Training wäre es etwas weit."); c.store.run("UPDATE property SET residence=0 WHERE career_id=? AND residence=1", c.id); c.save("property", i.id, { residence: 1 }); }),
  /* Internet */
  "travel.flight": def(flightSchema, (i) => `Flug gebucht: ${destOf(i.dest)?.name ?? "Reise"}`, (c, i) => bookFlight(c, i)),
  "travel.stay": def(z.object({ trip: id, stay: text(20) }), () => "Unterkunft gebucht", (c, i) => bookStay(c, i)),
  "travel.ride": def(z.object({ trip: id, ride: text(20) }), () => "Mietwagen gebucht", (c, i) => bookRide(c, i)),
  "travel.cancel": def(z.object({ trip: id }), () => "Reise storniert", (c, i) => { const r = cancelTrip(c, i.trip); closeAccountCheck(c); return r; }),
  "web.order": def(z.object({ item: text(20), person_id: id.nullish() }), (i) => `Bestellt: ${goodOf(i.item)?.name ?? "Artikel"}`, (c, i) => order(c, i)),
  "web.haggle": def(z.object({ table: z.enum(["property", "vehicle"]), id, offer: z.number().int().refine((n) => (OFFERS as readonly number[]).includes(n), "Ungültiges Angebot") }), () => "Über den Preis verhandelt", (c, i) => haggle(c, i)),
  /* Smartphone */
  "chat.answer": def(z.object({ id, option: text(20) }), () => "Nachricht beantwortet", (c, i) => answerMessage(c, i.id, i.option)),
  "chat.topic": def(z.object({ person_id: id, topic: text(20) }), () => "Gespräch begonnen", (c, i) => startTopic(c, i.person_id, i.topic)),
  "chat.free": def(z.object({ person_id: id, text: text(1000), ai_reply: z.string().max(2000).optional(), ai_plan: z.enum(PLAN_KINDS).optional() }), () => "Nachricht geschrieben", (c, i) => freeText(c, i.person_id, i.text, i.ai_reply, i.ai_plan)),
  "chat.outing": def(outingSchema, (i) => `Verabredet: ${OUTINGS.find((o) => o.id === i.outing)?.name ?? "Unternehmung"}`, (c, i) => bookOuting(c, i)),
  "chat.read": def(z.object({ person_id: id.nullish(), channel: z.enum(["chat", "email"]), id: id.nullish() }), () => "Gelesen", (c, i) => { if (i.id) c.store.run("UPDATE message SET is_read=1 WHERE career_id=? AND id=? AND is_read=0", c.id, i.id); else if (i.person_id) c.store.run("UPDATE message SET is_read=1 WHERE career_id=? AND channel=? AND person_id=? AND is_read=0", c.id, i.channel, i.person_id); }, { quiet: true }),
  "news.read": def(z.object({ id: id.nullish() }), () => "Gelesen", (c, i) => { if (i.id) c.store.run("UPDATE news SET is_read=1 WHERE career_id=? AND id=? AND is_read=0", c.id, i.id); else c.store.run("UPDATE news SET is_read=1 WHERE career_id=? AND is_read=0", c.id); }, { quiet: true }),
  "social.post": def(z.object({ text: z.string().trim().max(500).default(""), deal_id: id.nullish(), pictures: z.array(z.object({ id: z.string().regex(/^[\w.:-]{1,200}$/), w: z.number().int().min(1).max(8000), h: z.number().int().min(1).max(8000) })).max(4, "Höchstens vier Bilder je Beitrag").default([]) }).refine((x) => x.pictures.length > 0 || x.text.length >= 2, "Schreib etwas oder füge ein Bild hinzu"), (i) => (i.pictures.length ? "Bild gepostet" : "Beitrag veröffentlicht"), (c, i) => { if (i.deal_id && c.get("sponsor_deal", i.deal_id).status !== "active") throw new UserError("Der Sponsorenvertrag ist nicht aktiv."); return { id: userPost(c, i.text, i.deal_id ? "ad" : "post", i.deal_id ?? undefined, i.pictures).id }; }),
  "social.delete": def(z.object({ id }), () => "Beitrag gelöscht", (c, i) => { const p = c.get("social_post", i.id, "Beitrag"); if (!p.own_post) throw new UserError("Du kannst nur eigene Beiträge löschen."); c.store.run("DELETE FROM social_post WHERE career_id=? AND (id=? OR parent_id=?)", c.id, p.id, p.id); return { pictures: ((p.pictures ?? []) as Row[]).map((x) => x.id) }; }),
  "social.like": def(z.object({ id }), () => "Reaktion", (c, i) => { const p = c.get("social_post", i.id); c.save("social_post", p.id, { liked: p.liked ? 0 : 1, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) }); }, { quiet: true }),
  "social.reply": def(z.object({ id, text: text(300), to: z.string().max(60).optional() }), () => "Kommentar geschrieben", (c, i) => { replyTo(c, i.id, i.text, i.to); if (c.one("SELECT COUNT(*) n FROM social_post WHERE career_id=? AND own_post=1 AND kind='comment' AND date=?", c.date)!.n <= 2) c.adjust("fans", 0.4, "Im Austausch mit Fans"); }),
  "calendar.add": def(z.object({ date, title: text(100, 2), kind: z.enum(["privat", "training", "interview", "sonstiges"]) }), (i) => `Termin: ${i.title}`, (c, i) => { if (i.date < c.date) throw new UserError("Der Termin liegt in der Vergangenheit."); c.appointment(i.date, i.title, i.kind); }),
  "calendar.attend": def(z.object({ id, yes: z.boolean() }), (i) => (i.yes ? "Termin wahrgenommen" : "Termin abgesagt"), (c, i) => attend(c, i.id, i.yes)),
  "task.done": def(z.object({ id }), () => "Aufgabe erledigt", (c, i) => { c.get("task", i.id); c.save("task", i.id, { status: "done" }); }),
  "task.add": def(z.object({ title: text(120, 2), due: date.nullish() }), (i) => `Aufgabe: ${i.title}`, (c, i) => c.task(i.title, { due: i.due ?? undefined })),
  "interview.answer": def(z.object({ question_id: id, option: z.number().int().min(0).max(5).optional(), text: z.string().trim().max(600).optional() }), () => "Interviewfrage beantwortet", (c, i) => { const r = answerQuestion(c, i.question_id, i); const q = c.get("interview_question", i.question_id); tr.advanceJobInterview(c, q.interview_id); return r; }),
  "interview.decline": def(z.object({ id }), () => "Interview abgelehnt", (c, i) => declineInterview(c, i.id)),
  /* Story & Menschen */
  "event.decide": def(z.object({ id, choice: z.number().int().min(0).max(3) }), () => "Story-Entscheidung getroffen", (c, i) => decideEvent(c, i.id, i.choice)),
  "story.import": def(z.object({ templates: z.array(templateSchema).min(1).max(40), start: z.string().optional() }), (i) => `${i.templates.length} Storylines importiert`, (c, i) => {
    const builtin = new Set(TEMPLATES.map((t) => t.id)), ids = new Set([...builtin, ...i.templates.map((t) => t.id)]);
    for (const t of i.templates) {
      if (builtin.has(t.id)) throw new UserError(`Die ID „${t.id}“ ist bereits durch eine mitgelieferte Vorlage belegt.`);
      for (const x of t.choices) for (const n of x.next) if (!ids.has(n.id)) throw new UserError(`„${t.title}“ verweist auf das unbekannte Folgeereignis „${n.id}“.`);
      const e = c.one("SELECT id FROM custom_template WHERE career_id=? AND template_id=?", t.id);
      if (e) c.save("custom_template", e.id, { data: t, active: 1 }); else c.add("custom_template", { template_id: t.id, data: t, origin: "import" });
    }
    if (i.start) { const t = i.templates.find((x) => x.id === i.start); if (!t) throw new UserError("Startereignis nicht gefunden"); const k = cast(c, t); if (!k) throw new UserError(`Für „${t.title}“ fehlen passende Personen in deiner Karriere.`); return { event: spawnEvent(c, t, k).id }; }
  }),
  "story.toggle": def(z.object({ id }), () => "Eigene Vorlage umgeschaltet", (c, i) => { const t = c.get("custom_template", i.id); c.save("custom_template", i.id, { active: t.active ? 0 : 1 }); }),
  "team.save": def(mateInput.extend({ id: id.nullish() }), (i) => `Mitspieler: ${i.name}`, (c, i) => { only(c, "player"); return { id: saveMate(c, i).id }; }),
  "team.add": def(z.object({ rows: z.array(mateInput).min(1).max(45) }), (i) => `Mannschaft: ${i.rows.length} Spieler`, (c, i) => { only(c, "player"); return addMates(c, i.rows); }),
  "team.place": def(z.object({ id, lineup: z.enum(PLACES).nullable() }), () => "Platz in der Mannschaft", (c, i) => { only(c, "player"); placeMate(c, i.id, i.lineup); }, { quiet: true }),
  "team.sort": def(none, () => "Mannschaft nach Rating sortiert", (c) => { only(c, "player"); sortTeam(c); }),
  "team.leave": def(z.object({ id }), () => "Mitspieler hat den Verein verlassen", (c, i) => { only(c, "player"); dropMate(c, i.id); }),
  "person.save": def(z.object({ id: id.nullish(), role: z.enum(["teammate", "friend", "family", "coach"]).nullish(), name: text(80, 2), bio: z.string().max(400).nullish(), birth_date: date.nullish(), nationality: z.string().max(60).nullish(), home: z.string().trim().max(60).nullish() }), (i) => `Person: ${i.name}`, (c, i) => { if (i.id) { const p = c.get("person", i.id); c.save("person", i.id, { name: i.name, bio: i.bio ?? p.bio, birth_date: i.birth_date ?? p.birth_date, nationality: i.nationality ?? p.nationality, ...(i.home !== undefined ? { home: i.home || null } : {}), ...(p.name !== i.name ? { fictional: 0 } : {}) }); return { id: i.id }; } if (!i.role) throw new UserError("Bitte wähle eine Rolle."); if (i.role === "coach") throw new UserError("Benenne den bestehenden Trainer um, statt einen zweiten anzulegen."); const made = addPerson(c, i.role, { name: i.name, bio: i.bio ?? undefined, birth_date: i.birth_date ?? undefined, nationality: i.nationality ?? undefined, club_id: i.role === "teammate" ? c.career.club_id : undefined }); if (i.home) c.save("person", made.id, { home: i.home }); return { id: made.id }; }),
  "coach.replace": def(z.object({ name: z.string().trim().max(80).nullish() }), () => "Trainerwechsel im Verein", (c, i) => { only(c, "player"); const old = c.person("coach"); if (old) c.save("person", old.id, { role: "former", former_role: "coach", left_date: c.date, club_id: c.rng("coachmove", c.date).pick(c.all("SELECT id FROM club WHERE career_id=? AND id<>?", c.career.club_id ?? "")).id }); const p = addPerson(c, "coach", { name: i.name || undefined, club_id: c.career.club_id, age: [36, 60] }); publish(c, { category: "Trainer", info: "confirmed", importance: 2, headline: `${p.name} übernimmt ${c.club()?.name}`, body: `${old ? `${old.name} muss gehen, ` : ""}${p.name} ist neuer Cheftrainer.` }); c.chronicle("people", `Neuer Trainer: ${p.name}`, old ? `Nachfolge von ${old.name}.` : "", { importance: 2 }); }),
  /* Nationalmannschaft & Auszeichnungen */
  "national.callup": def(z.object({ result: z.enum(["nominated", "omitted"]), window: z.string().regex(/^\d{4}-\d{2}$/).nullish(), tournament: z.string().max(80).nullish(), note: z.string().max(200).nullish() }), (i) => (i.result === "nominated" ? "Nominierung aus EA FC eingetragen" : "Nichtnominierung aus EA FC eingetragen"), (c, i) => { only(c, "player"); callup(c, i.result, "ingame", { window: i.window ?? undefined, tournament: i.tournament ?? undefined, note: i.note ?? undefined }); }),
  "national.captain": def(z.object({ captain: z.boolean() }), (i) => (i.captain ? "Kapitän der Nationalmannschaft" : "Kapitänsrolle abgegeben"), (c, i) => { const n = c.one("SELECT * FROM national_status WHERE career_id=?"); if (!n) throw new UserError("Keine Nationalmannschaft hinterlegt."); c.save("national_status", n.id, { captain: i.captain ? 1 : 0 }); if (i.captain) c.chronicle("national", `Kapitän von ${n.country}`, "Die Binde der Nationalmannschaft.", { importance: 4 }); }),
  "national.tournament": def(z.object({ name: text(80, 2), year: z.number().int().min(2000).max(2100), stage: text(60), status: z.enum(["running", "done"]), note: z.string().max(300).nullish() }), (i) => `Turnier: ${i.name} ${i.year}`, (c, i) => { const e = c.one("SELECT id FROM tournament WHERE career_id=? AND name=? AND year=?", i.name, i.year); if (e) c.save("tournament", e.id, { stage: i.stage, status: i.status, note: i.note ?? null }); else c.add("tournament", i); if (i.status === "done") c.chronicle("national", `${i.name} ${i.year}: ${i.stage}`, i.note ?? "", { importance: /sieg|titel|gewonn|meister/i.test(i.stage) ? 4 : 2 }); }),
  "award.add": def(z.object({ kind: z.enum(["title", "personal"]), name: text(80, 2), note: z.string().max(300).nullish(), date: date.nullish() }), (i) => `${i.kind === "title" ? "Titel" : "Auszeichnung"}: ${i.name}`, (c, i) => ({ id: addAward(c, { ...i, note: i.note ?? undefined, date: i.date && i.date <= c.date ? i.date : undefined }).id })),
  "claim.drop": def(z.object({ key: text(40) }), () => "Nicht eintragen", (c, i) => { c.setFlag(`claim_off:${c.season.id}:${i.key}`, c.date); }, { quiet: true }),
  "season.numbers": def(numbersSchema, () => "Saisonzahlen aus EA FC übernommen", (c, i) => { only(c, "player"); const r = seasonNumbers(c, i); if (i.market_value || i.overall) COMMANDS["profile.update"]!.run(c, { market_value: i.market_value ?? undefined, overall: i.overall ?? undefined }); return r; }),
  "place.save": def(placeSchema, (i) => `Karte: ${i.name}`, (c, i) => ({ id: savePlace(c, i) })),
  "place.remove": def(z.object({ key: text(80) }), () => "Ort von der Karte genommen", (c, i) => removePlace(c, i.key)),
  "place.reset": def(z.object({ key: text(80).nullish() }), () => "Ort zurückgesetzt", (c, i) => resetPlace(c, i.key)),
  "award.remove": def(z.object({ id }), () => "Auszeichnung entfernt", (c, i) => { const a = c.get("award", i.id); if (a.source_type === "standing") { c.setFlag(`no_title:${a.season_id}`, c.date); c.setFlag(`claim_off:${a.season_id}:league`, c.date); } revertSource(c, "award", i.id); c.store.run("DELETE FROM award WHERE id=?", i.id); }),
  "chronicle.add": def(z.object({ title: text(120, 2), body: z.string().max(2000).default(""), date: date.nullish() }), (i) => `Chronik: ${i.title}`, (c, i) => c.chronicle("note", i.title, i.body, { date: i.date ?? undefined })),
  /* Trainer */
  "squad.add": def(squadInput, (i) => `Kader: ${i.name}`, (c, i) => { only(c, "coach"); c.closeTasks("squad"); return { id: coach.addSquadPlayer(c, i).id }; }),
  "squad.update": def(z.object({ id, name: text(80, 2).optional(), position: z.enum(POSITIONS).optional(), overall: z.number().int().min(30).max(99).nullish(), potential: z.number().int().min(30).max(99).nullish(), shirt_number: z.number().int().min(1).max(99).nullish(), market_value: eur.nullish(), wage: eur.nullish(), contract_until: date.nullish(), squad_role: z.enum(SQUAD_ROLES).optional(), council: z.boolean().optional(), captain: z.boolean().optional(), injury_until: date.nullish() }), () => "Spieler bearbeitet", (c, i) => { only(c, "coach"); const { id: pid, name, ...rest } = i, p = c.one("SELECT * FROM player_profile WHERE career_id=? AND person_id=?", pid); if (!p) throw new UserError("Spieler nicht gefunden"); if (name) c.save("person", pid, { name, fictional: 0 }); if (rest.captain) c.store.run("UPDATE player_profile SET captain=0 WHERE career_id=? AND captain=1", c.id); if (rest.squad_role && rest.squad_role !== p.squad_role) { const up = SQUAD_ROLES.indexOf(rest.squad_role) < SQUAD_ROLES.indexOf(p.squad_role); c.playerMorale(pid, up ? 6 : -9, up ? "Aufwertung der Rolle" : "Herabstufung der Rolle"); } c.save("player_profile", p.id, { ...rest, info_class: "confirmed" }); }),
  "squad.remove": def(z.object({ id }), () => "Spieler entfernt", (c, i) => { only(c, "coach"); c.get("person", i.id); c.save("person", i.id, { role: "former", former_role: "squad", left_date: c.date, club_id: null }); }),
  "squad.generate": def(none, () => "Fiktiven Kader erzeugt", (c) => { only(c, "coach"); coach.generateSquad(c); c.closeTasks("squad"); }),
  "squad.talk": def(z.object({ id, kind: z.enum(["praise", "criticize", "motivate", "role", "private"]) }), () => "Einzelgespräch geführt", (c, i) => { only(c, "coach"); return coach.talkTo(c, i.id, i.kind); }),
  "squad.promise": def(z.object({ id, share: z.number().min(0.1).max(1), days: z.number().int().min(14).max(200) }), () => "Einsatzzeit versprochen", (c, i) => { only(c, "coach"); coach.makePromise(c, i.id, i.share, i.days); }),
  "squad.transfer": def(z.object({ direction: z.enum(["in", "out"]), person_id: id.nullish(), name: z.string().max(80).nullish(), position: z.enum(POSITIONS).nullish(), overall: z.number().int().min(30).max(99).nullish(), age: z.number().int().min(14).max(50).nullish(), other_club: text(80, 2), fee: eur, wage: eur.default(0), years: z.number().int().min(1).max(6).default(3) }).refine((x) => x.direction === "out" || (x.name && x.position), "Name und Position sind nötig"), (i) => `Transferfreigabe beantragt: ${i.name ?? "Abgang"}`, (c, i) => { only(c, "coach"); const t = coach.requestSquadTransfer(c, i); return t.note; }),
  "squad.transfer_done": def(z.object({ id }), () => "Kadertransfer vollzogen", (c, i) => coach.completeSquadTransfer(c, i.id)),
  "squad.transfer_drop": def(z.object({ id }), () => "Kadertransfer verworfen", (c, i) => { const t = c.get("squad_transfer", i.id); if (t.status !== "approved") throw new UserError("Der Transfer ist nicht offen."); c.save("squad_transfer", i.id, { status: "dropped" }); }),
  "staff.replace": def(z.object({ id }), () => "Mitarbeiter ersetzt", (c, i) => { only(c, "coach"); const p = c.get("person", i.id); if (p.role !== "staff" || !p.active) throw new UserError("Mitarbeiter nicht gefunden"); const s = c.one("SELECT * FROM staff_profile WHERE career_id=? AND person_id=?", i.id)!; book(c, { account: "club", amount: -s.wage * 12, category: "wages", text: `Abfindung ${p.name}`, key: `staffexit:${p.id}` }); c.save("person", i.id, { role: "former", former_role: "staff", left_date: c.date, club_id: null }); c.save("staff_profile", s.id, { status: "ended" }); return { id: coachStaff(c, p.staff_role) }; }),
  "tactic.save": def(z.object({ id: id.nullish(), name: text(60, 2), formation: z.enum(FORMATIONS), philosophy: z.enum(PHILOSOPHIES), pressing: z.number().int().min(0).max(100), line: z.number().int().min(0).max(100), width: z.number().int().min(0).max(100), tempo: z.number().int().min(0).max(100), notes: z.string().max(2000).default(""), main: z.boolean().default(false) }), (i) => `Taktik: ${i.name}`, (c, i) => { only(c, "coach"); const { id: tid, ...d } = i; if (d.main) c.store.run("UPDATE tactic SET main=0 WHERE career_id=? AND main=1", c.id); if (tid) { const o = c.get("tactic", tid); c.save("tactic", tid, { ...d, familiarity: o.formation !== d.formation ? Math.min(o.familiarity, 25) : o.philosophy !== d.philosophy ? o.familiarity * 0.75 : o.familiarity }); return { id: tid }; } return { id: c.add("tactic", { ...d, created: c.date }).id }; }),
  "tactic.remove": def(z.object({ id }), () => "Taktik gelöscht", (c, i) => { const t = c.get("tactic", i.id); if (t.main) throw new UserError("Die Haupttaktik kann nicht gelöscht werden."); c.store.run("UPDATE match_plan SET tactic_id=NULL WHERE career_id=? AND tactic_id=?", c.id, i.id); c.store.run("DELETE FROM tactic WHERE id=?", i.id); }),
  "board.budget": def(z.object({ kind: z.enum(["transfer", "wage"]), amount: eur.min(1), argument: z.enum(["results", "youth", "sales", "vision"]) }), () => "Budgetverhandlung geführt", (c, i) => { only(c, "coach"); return coach.requestBudget(c, i.kind, i.amount, i.argument); }),
  "board.set_budget": def(z.object({ transfer_budget: eur, wage_budget: eur }), () => "Budgets aus EA FC übernommen", (c, i) => { only(c, "coach"); c.save("club_state", coach.clubState(c).id, i); }),
  "board.objective": def(z.object({ id: id.nullish(), title: text(160, 3), metric: z.enum(["rank", "winrate", "youth", "finance", "manual"]), target: z.number().min(0).max(1000).default(0), weight: z.number().int().min(1).max(3).default(1), status: z.enum(["open", "done", "failed"]).default("open") }), (i) => `Saisonziel: ${i.title}`, (c, i) => { only(c, "coach"); const { id: oid, ...d } = i; if (oid) { c.get("objective", oid); c.save("objective", oid, { ...d, info_class: "confirmed" }); } else c.add("objective", { ...d, season_id: c.season.id, info_class: "confirmed", origin: "user" }); }),
  "board.project": def(z.object({ kind: z.enum(["stadium", "training", "academy", "scouting"]) }), () => "Vereinsprojekt gestartet", (c, i) => { only(c, "coach"); coach.startProject(c, i.kind); }),
  "board.leave": def(z.object({ reason: z.enum(["sacked", "resigned"]) }), (i) => (i.reason === "sacked" ? "Entlassung in EA FC bestätigt" : "Rücktritt in EA FC bestätigt"), (c, i) => { only(c, "coach"); coach.dismissed(c, i.reason); }, { checkpoint: "Vor Trainerwechsel" }),
  "club.join": def(z.object({ club_id: id, wage: eur, end_date: date }), () => "Neuer Verein aus EA FC übernommen", (c, i) => { if (c.career.club_id) throw new UserError("Du bist bereits bei einem Verein. Nutze das Transferzentrum."); const club = c.get("club", i.club_id); tr.joinClub(c, club); tr.setContract(c, c.isPlayer ? "player" : "coach", club.id, { wage: i.wage, severance_months: 6 }, c.date, i.end_date); c.chronicle("transfer", `Neuer Verein: ${club.name}`, `Vertrag bis ${fmtDate(i.end_date)}.`, { importance: 4 }); }, { checkpoint: "Vor Vereinswechsel" }),
  /* Profil, Welt, Einstellungen */
  "profile.update": def(z.object({ name: text(80, 2).optional(), birth_date: date.optional(), nationality: z.enum(NATIONS).optional(), position: z.enum(POSITIONS).optional(), shirt_number: z.number().int().min(1).max(99).nullish(), overall: z.number().int().min(40).max(99).nullish(), potential: z.number().int().min(40).max(99).nullish(), market_value: eur.nullish(), squad_role: z.enum(SQUAD_ROLES).nullish(), estimate_value: z.boolean().optional() }), () => "Profil aus EA FC aktualisiert", (c, i) => {
    const { name, birth_date, nationality, estimate_value, ...pp } = i, me = c.self();
    c.save("person", me.id, { name: name ?? me.name, birth_date: birth_date ?? me.birth_date, nationality: nationality ?? me.nationality });
    const p = c.profile(); if (!p) return;
    if (pp.overall && p.overall && pp.overall !== p.overall) c.chronicle("development", `Gesamtbewertung ${pp.overall}`, `Veränderung von ${p.overall} auf ${pp.overall}.`, { importance: pp.overall > p.overall ? 2 : 1 });
    const next = { ...p, ...Object.fromEntries(Object.entries(pp).filter(([, v]) => v !== undefined)) };
    let mv = next.market_value, src = i.market_value ? "ingame" : p.mv_source;
    if (estimate_value) { if (!next.overall) throw new UserError("Für eine Schätzung wird die Gesamtbewertung benötigt."); mv = fairValue({ overall: next.overall, age: c.age(), position: next.position }); src = "estimate"; }
    c.save("player_profile", p.id, { position: next.position, shirt_number: next.shirt_number, overall: next.overall, potential: next.potential, squad_role: next.squad_role, market_value: mv, mv_source: src, mv_anchor: mv ? anchorFor(c, next, mv) : 1 });
    if (mv) { c.metric("market_value", mv); c.closeTasks("profile"); } if (next.overall) c.metric("overall", next.overall);
  }),
  "career.settings": def(z.object({ name: text(80, 2).optional(), difficulty: z.enum(DIFFICULTIES).optional(), realism: z.enum(REALISM_LEVELS).optional(), event_frequency: z.enum(FREQUENCIES).optional(), overrides: z.record(z.string(), z.number()).optional(), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(), home: z.string().trim().max(80).nullish(), notes: z.string().trim().max(800).nullish(),
    looks: z.object({ mode: z.enum(["auto", "fest"]).optional(), fest: look.optional(), by: z.partialRecord(z.enum(KINDS), look).optional() }).nullish() }), () => "Einstellungen geändert", (c, i) => {
    const s = { ...c.career.settings };
    if (i.overrides) { const o: Record<string, number> = {}; for (const f of REALISM_FIELDS) { const v = i.overrides[f.key]; if (v !== undefined) { if (v < f.min || v > f.max) throw new UserError(`${f.label}: erlaubt sind ${f.min} bis ${f.max}.`); o[f.key] = v; } } s.realism = o; }
    if (i.accent !== undefined) s.accent = i.accent;
    if (i.looks !== undefined) s.looks = i.looks && { ...s.looks, ...i.looks, by: { ...s.looks?.by, ...i.looks.by } };
    if (i.home !== undefined) s.home = i.home || null; if (i.notes !== undefined) s.notes = i.notes || null;
    c.setCareer({ ...(i.name ? { name: i.name } : {}), ...(i.difficulty ? { difficulty: i.difficulty } : {}), ...(i.realism ? { realism: i.realism } : {}), ...(i.event_frequency ? { event_frequency: i.event_frequency } : {}), settings: s });
  }),
  "career.goals": def(z.object({ goals: z.array(z.object({ text: text(160, 2), done: z.boolean() })).max(12) }), () => "Karriereziele geändert", (c, i) => { const was = new Set((c.career.goals as Row[]).filter((g) => g.done).map((g) => g.text)); for (const g of i.goals) if (g.done && !was.has(g.text)) c.chronicle("goal", `Karriereziel erreicht: ${g.text}`, "", { importance: 3 }); c.setCareer({ goals: i.goals }); }),
  "world.club": def(z.object({ id: id.nullish(), name: text(80, 2), league: text(80, 2), color1: z.string().regex(/^#[0-9a-fA-F]{6}$/), color2: z.string().regex(/^#[0-9a-fA-F]{6}$/), level: z.number().int().min(40).max(95), prestige: z.number().int().min(1).max(100).optional(), finance: z.number().int().min(1).max(100).optional() }), (i) => `Verein: ${i.name}`, (c, i) => { if (!i.id) return { id: addClub(c, i).id }; const club = c.get("club", i.id), league = c.one("SELECT id FROM competition WHERE career_id=? AND type='league' AND name=? COLLATE NOCASE", i.league)?.id ?? c.add("competition", { name: i.league, type: "league" }).id; c.save("club", club.id, { name: i.name, league_id: league, color1: i.color1, color2: i.color2, level: i.level, prestige: i.prestige ?? club.prestige, finance: i.finance ?? club.finance, info_class: "confirmed" }); if (club.id === c.career.club_id) c.save("season", c.season.id, { league_id: league }); }),
  "world.competition": def(z.object({ name: text(80, 2), type: z.enum(COMPETITION_TYPES) }), (i) => `Wettbewerb: ${i.name}`, (c, i) => ({ id: competitionId(c, i.name, i.type) })),
  "baseline.save": def(z.object({ rows: z.array(baselineSchema).max(80) }), () => "Vorab-Statistiken gespeichert", (c, i) => { c.store.run("DELETE FROM baseline_stat WHERE career_id=?", c.id); for (const b of i.rows) c.add("baseline_stat", b); }),
  /* Import: geprüfte Zeilen übernehmen */
  "import.commit": def(z.object({ kind: z.enum(IMPORT_KINDS), rows: z.array(z.record(z.string(), z.any())).min(1).max(1000) }), (i) => `Import: ${IMPORT_LABEL[i.kind]} (${i.rows.length})`, (c, i) => importRows(c, i.kind, i.rows), { checkpoint: "Vor Import" }),
  /* KI-Vorschläge */
  "ai.store": def(z.object({ role: text(30), kind: z.enum(["text", "chronicle", "article", "task"]), title: text(160), payload: z.object({ text: z.string().max(12000) }), provider: text(80) }), () => "KI-Vorschlag gespeichert", (c, i) => ({ id: c.add("ai_suggestion", { ...i, date: c.date }).id }), { quiet: true }),
  "ai.apply": def(z.object({ id, text: z.string().max(12000).optional() }), () => "KI-Vorschlag übernommen", (c, i) => { const s = c.get("ai_suggestion", i.id); if (s.status !== "open") throw new UserError("Der Vorschlag ist bereits bearbeitet."); const t = i.text ?? s.payload.text; if (s.kind === "article") publish(c, { category: "Gesellschaft", info: "simulated", headline: s.title, body: t, persons: [c.self().name], outlet: { name: "Flutlicht Magazin", author: "KI-Redaktion", credibility: 60 } }); else if (s.kind === "task") c.task(s.title, { detail: t.slice(0, 500) }); else c.chronicle("note", s.title, t, { info: "simulated" }); c.save("ai_suggestion", i.id, { status: "applied" }); }),
  "ai.discard": def(z.object({ id }), () => "KI-Vorschlag verworfen", (c, i) => { c.get("ai_suggestion", i.id); c.save("ai_suggestion", i.id, { status: "discarded" }); }, { quiet: true }),
};
const coachStaff = (c: Ctx, role: string) => addStaff(c, role, c.career.club_id).id;

function importRows(c: Ctx, kind: string, rows: Row[]) {
  const fail = (i: number, e: unknown): never => { throw new UserError(`Zeile ${i + 1}: ${e instanceof z.ZodError ? e.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") : (e as Error).message}`); };
  let n = 0;
  const each = (f: (r: Row) => void) => rows.forEach((r, i) => { try { f(r); n++; } catch (e) { fail(i, e); } });
  const club = (name: string) => c.one("SELECT * FROM club WHERE career_id=? AND name=? COLLATE NOCASE", name) ?? c.get("club", addClub(c, { name, league: "Sonstige Vereine" }).id);
  if (kind === "matches") { const l = [...rows].sort((a, b) => String(a.date).localeCompare(String(b.date))); const ids: string[] = []; l.forEach((r, i) => { try {
    // Ohne Ergebnis ist das Spiel noch nicht gespielt und wird nur geplant. Die Zeit bleibt stehen.
    if (r.gf == null && r.ga == null) { const f = fixtureInput.parse(clean({ derby: false, ...r })); if (!c.one("SELECT id FROM match WHERE career_id=? AND date=? AND opponent=? COLLATE NOCASE", f.date, f.opponent)) ids.push(planMatch(c, f).id); n++; return; }
    const m = matchInput.parse(clean(r)); if (m.date > c.date) advanceTo(c, m.date); const plan = c.one("SELECT id FROM match WHERE career_id=? AND date=? AND status='planned' AND opponent=? COLLATE NOCASE", m.date, m.opponent); saveMatch(c, { ...m, id: plan?.id }); n++; } catch (e) { fail(i, e); } }); if (ids.length) { c.closeTasks("first-fixture"); fixtureNews(c, ids); } }
  else if (kind === "fixtures") { const ids: string[] = []; each((r) => { ids.push(planMatch(c, fixtureInput.parse(clean({ derby: false, ...r }))).id); c.closeTasks("first-fixture"); }); fixtureNews(c, ids); }
  else if (kind === "standings") { const cid = c.season.league_id; if (!cid) throw new UserError("Keine Liga hinterlegt."); COMMANDS["standing.save"]!.run(c, COMMANDS["standing.save"]!.schema.parse({ competition_id: cid, rows: rows.map(clean) })); n = rows.length; }
  else if (kind === "squad") { if (c.isPlayer) each((r) => { const { name, position, overall, shirt_number, nationality, age, lineup } = squadInput.parse(clean(r)); addMates(c, [{ name, position, overall: overall ?? undefined, shirt_number: shirt_number ?? undefined, nationality, age, lineup: lineup ?? undefined }]); }); else { each((r) => coach.addSquadPlayer(c, squadInput.parse(r))); c.closeTasks("squad"); } }
  else if (kind === "offers") each((r) => { const k = /leih|loan/i.test(r.kind ?? "") ? "loan" : /verl|renew/i.test(r.kind ?? "") ? "renewal" : c.isPlayer ? "transfer" : "coach_job"; tr.enterIngameOffer(c, { kind: k, club_id: club(r.club).id, fee: r.fee ?? 0, terms: terms.parse(clean({ wage: r.wage, years: r.years, signing_bonus: r.signing_bonus })) }); });
  else if (kind === "stats") each((r) => c.add("baseline_stat", baselineSchema.parse(clean(r))));
  else { const r = clean(rows[0]!), { wage, contract_until, ...p } = r; COMMANDS["profile.update"]!.run(c, COMMANDS["profile.update"]!.schema.parse(p)); if (wage || contract_until) { const cur = c.contract(); COMMANDS["contract.set"]!.run(c, COMMANDS["contract.set"]!.schema.parse({ wage: wage ?? cur?.wage ?? 0, end_date: contract_until ?? cur?.end_date ?? addYears(c.date, 1), goal_bonus: cur?.goal_bonus, assist_bonus: cur?.assist_bonus, win_bonus: cur?.win_bonus, title_bonus: cur?.title_bonus, release_clause: cur?.release_clause, squad_role: cur?.squad_role })); } n = 1; }
  return { imported: n };
}
const clean = (r: Row) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined && v !== ""));

/** Führt einen Befehl atomar aus: Entweder werden alle Folgen gespeichert oder keine. Jede Aktion ist einzeln zurückspulbar. */
export function execute(store: Store, careerId: string, name: string, raw: unknown): { result: unknown; feed: Ctx["feed"]; date: string } {
  const d = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!d) throw new UserError("Unbekannter Befehl");
  const input = d.schema.parse(raw ?? {});
  return store.tx(() => {
    if (d.checkpoint) createCheckpoint(store, careerId, d.checkpoint, "auto");
    const ctx = new Ctx(store, careerId), before = ctx.date;
    const label = d.label(input as never, ctx);
    // Reine Lesebestätigungen hängen sich an die letzte Aktion, damit die Zeitmaschine übersichtlich bleibt.
    const last = d.quiet ? store.one("SELECT MAX(id) id FROM action WHERE career_id=?", careerId)?.id : null;
    const action = last ?? Number(store.run("INSERT INTO action(career_id,created_at,date_before,command,label,input_json,season_id) VALUES(?,?,?,?,?,?,?)", careerId, new Date().toISOString(), before, name, label, JSON.stringify(input).slice(0, 20_000), ctx.season.id ?? null).lastInsertRowid);
    store.run("UPDATE log_ctx SET action_id=? WHERE id=1", action);
    const result = d.run(ctx, input as never);
    ctx.commit();
    store.run("UPDATE log_ctx SET action_id=NULL WHERE id=1");
    if (!last) store.run("UPDATE action SET date_after=? WHERE id=?", ctx.date, action);
    if (name === "season.close") pruneHistory(store, careerId, store.all("SELECT id FROM season WHERE career_id=? ORDER BY start_date DESC LIMIT 3", careerId).map((r) => r.id));
    return { result: result ?? null, feed: ctx.feed, date: ctx.date };
  });
}
