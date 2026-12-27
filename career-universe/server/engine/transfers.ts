import type { Row } from "../db/store.ts";
import { addDays, addMonths, diffDays, fmtDate, monthOf, monthsBetween } from "../../shared/dates.ts";
import { POSITION_GROUP, SQUAD_ROLES } from "../../shared/constants.ts";
import { clamp, Ctx, nice, UserError } from "./context.ts";
import { activeAgent, income, settleSalary } from "./finance.ts";
import { anchorFor, coachWage, fairWage, formOf } from "./market.ts";
import { publish } from "./media.ts";
import { deliver, email } from "./chat.ts";
import { createInterview } from "./interviews.ts";
import { clubPeople, leaveClubPeople } from "./people.ts";
import { setupClubForCoach } from "./coach.ts";
import { money } from "./fmt.ts";

export interface Terms { wage: number; years: number; signing_bonus: number; goal_bonus: number; assist_bonus: number; win_bonus: number; title_bonus: number; release_clause: number | null; squad_role: string | null; severance_months: number }
export function transferWindow(date: string): { open: boolean; key: string; label: string; ends?: string } {
  const md = date.slice(5), y = date.slice(0, 4);
  if (md >= "06-15" && md <= "09-01") return { open: true, key: `${y}-S`, label: "Sommertransferfenster", ends: `${y}-09-01` };
  if (md >= "01-01" && md <= "02-01") return { open: true, key: `${y}-W`, label: "Wintertransferfenster", ends: `${y}-02-01` };
  return { open: false, key: "", label: "Transferfenster geschlossen" };
}
export const transferBudget = (finance: number) => 190_000_000 * (finance / 100) ** 3.6;

/** Nachvollziehbare Interessenbewertung 0–100 mit Begründungen. */
export function interestScore(ctx: Ctx, club: Row, pre?: { form: number | null; own?: Row; contract?: Row; profile?: Row; rep: number }): { score: number; reasons: string[] } {
  const x = pre ?? { form: formOf(ctx, 8), own: ctx.club(), contract: ctx.contract(), profile: ctx.profile(), rep: ctx.state().reputation };
  const reasons: string[] = [], age = ctx.age(), form = x.form ?? 6.8;
  if (!ctx.isPlayer) {
    const target = 22 + x.rep * 0.72 + (form - 6.6) * 4, fit = Math.exp(-(((club.prestige - target) / 14) ** 2));
    if (fit > 0.5) reasons.push("Reputation passt zum Verein");
    if (form > 7.2) reasons.push("Starke Ergebnisse");
    return { score: clamp(fit * 85 * (0.7 + (form - 5.5) * 0.2), 0, 100), reasons };
  }
  const p = x.profile, months = x.contract ? monthsBetween(ctx.date, x.contract.end_date) : 0;
  const ov = (p?.overall ?? (x.own?.level ?? 70) - 2) + (form - 6.9) * 2.2 + (age <= 22 ? (23 - age) * 0.7 : 0);
  const fit = Math.exp(-(((club.level - ov - 0.5) / 3.6) ** 2));
  if (fit > 0.6) reasons.push("Leistungsniveau passt");
  const need = (club.needs as string[]).includes(POSITION_GROUP[p?.position ?? "ZM"]!) ? 1 : 0.3;
  if (need === 1) reasons.push("Bedarf auf deiner Position");
  const strat = club.strategy === "Talente entwickeln" ? (age <= 23 ? 1.25 : 0.55) : club.strategy === "Fertige Stars" ? (age >= 24 && age <= 30 ? 1.2 : 0.6) : club.strategy === "Ablösefreie Spieler" ? (months <= 12 ? 1.4 : 0.35) : 1;
  if (strat > 1.1) reasons.push(`Transferstrategie: ${club.strategy}`);
  const mv = p?.market_value ?? 0, cost = months <= 6 ? 0 : mv * (months > 24 ? 1.25 : 1), afford = cost <= transferBudget(club.finance) ? 1 : 0.06;
  if (months <= 12) reasons.push("Vertrag läuft bald aus");
  const con = months <= 6 ? 1.35 : months <= 12 ? 1.25 : months <= 24 ? 1.05 : 0.85;
  const rep = clamp(1 - Math.max(0, club.prestige - x.rep - 25) / 70, 0.2, 1);
  if (form >= 7.4) reasons.push("Auffällig gute Form");
  return { score: clamp(100 * fit * need * strat * afford * con * rep, 0, 100), reasons };
}
export const STAGES: Record<string, { label: string; next?: string; p: number }> = {
  watch: { label: "Scout-Beobachtung", next: "interest", p: 0.22 }, interest: { label: "Internes Interesse", next: "concrete", p: 0.16 }, concrete: { label: "Konkretes Interesse", p: 0 }, offer: { label: "Angebot abgegeben", p: 0 }, cold: { label: "Erkaltet", p: 0 },
};
const rumorsThisMonth = (ctx: Ctx) => ctx.one("SELECT COUNT(*) n FROM news WHERE career_id=? AND category='Transfer' AND info_class='rumor' AND substr(date,1,7)=?", monthOf(ctx.date))!.n;

export function weeklyTransfers(ctx: Ctx) {
  const rng = ctx.rng("transfers", ctx.date), me = ctx.self().name;
  const known = ctx.all("SELECT t.*, c.name, c.short, c.level, c.prestige, c.finance, c.wage_level, c.needs_json, c.strategy, c.league_id FROM transfer_interest t JOIN club c ON c.id=t.club_id WHERE t.career_id=?");
  const pre = { form: formOf(ctx, 8), own: ctx.club(), contract: ctx.contract(), profile: ctx.profile(), rep: ctx.state().reputation };
  if (ctx.isPlayer && ctx.career.parent_club_id) return; // Während einer Leihe ruht der Markt.
  const win = transferWindow(ctx.date);
  const canRumor = () => rumorsThisMonth(ctx) < ctx.cfg.rumorsPerMonth;
  for (const t of known.filter((k) => !["cold", "offer"].includes(k.stage))) {
    const s = interestScore(ctx, t, pre), score = clamp(t.score * 0.7 + s.score * 0.3 + rng.range(-6, 6), 0, 100);
    let stage = t.stage as string;
    if (score < 14 || rng.chance(0.05)) stage = "cold";
    else if (STAGES[stage]?.next && rng.chance(STAGES[stage]!.p * (score / 55))) stage = STAGES[stage]!.next!;
    ctx.save("transfer_interest", t.id, { score, stage, reasons: s.reasons, updated: ctx.date, credibility: clamp(Math.round(20 + score * 0.6 + (stage === "concrete" ? 15 : 0)), 5, 95) });
    if (stage !== t.stage && stage !== "cold") {
      ctx.note("transfer", `${t.name}: ${STAGES[stage]!.label}`, "transfers");
      if (canRumor() && rng.chance(0.5)) rumor(ctx, t.name, stage === "concrete", { type: "interest", id: t.id });
      const agent = activeAgent(ctx);
      if (agent && stage === "concrete") deliver(ctx, agent, `${t.name} meint es ernst. ${s.reasons.slice(0, 2).join(", ") || "Die schauen schon länger bei dir zu"}. Angebot gibt es noch keins.`, { options: [{ id: "a", label: "Ok, halt mich auf dem Laufenden", effects: ["trust.p+1"], reply: "Klar." }, { id: "b", label: "Kein Interesse, ich bleib", effects: ["trust.p+1", `flag.not_interested_${t.short.replace(/\W/g, "")}=1`], reply: "Ok, sag ich denen." }] });
    }
    if (stage === "concrete" && win.open && !ctx.flag(`not_interested_${t.short.replace(/\W/g, "")}`)) {
      const inWindow = ctx.all("SELECT date FROM transfer_offer WHERE career_id=? AND origin='simulated' AND kind IN ('transfer','loan','coach_job')").filter((o) => transferWindow(o.date).key === win.key).length;
      if (inWindow < ctx.cfg.offersPerWindow && rng.chance(0.2 + score / 300)) makeOffer(ctx, ctx.get("club", t.club_id), { interestId: t.id });
    }
  }
  // Begrenzte Zahl gleichzeitiger Interessenten: Auch gefragte Profis stehen nicht bei zwanzig Vereinen auf der Liste.
  const activeNow = known.filter((k) => k.stage !== "cold").length, maxInterest = 2 + Math.floor(pre.rep / 25);
  if (activeNow < maxInterest && rng.chance(ctx.cfg.interestPerWeek * (win.open ? 1.3 : 0.6))) {
    const have = new Set(known.filter((k) => k.stage !== "cold" || diffDays(k.updated, ctx.date) < 120).map((k) => k.club_id));
    const list = ctx.all("SELECT * FROM club WHERE career_id=?").filter((c) => c.id !== ctx.career.club_id && !have.has(c.id)).map((c) => ({ c, ...interestScore(ctx, c, pre) })).filter((x) => x.score > 22);
    const hit = rng.weighted(list, (x) => x.score ** 2);
    if (hit) {
      const old = known.find((k) => k.club_id === hit.c.id);
      const data = { stage: "watch", score: hit.score, credibility: Math.round(25 + hit.score / 3), reasons: hit.reasons, updated: ctx.date };
      if (old) ctx.save("transfer_interest", old.id, data);
      else ctx.add("transfer_interest", { club_id: hit.c.id, first_date: ctx.date, ...data });
      ctx.note("transfer", `${hit.c.name} beobachtet dich`, "transfers", { level: 1 });
      if (canRumor() && rng.chance(0.25)) rumor(ctx, hit.c.name, false);
    }
  }
  // Frei erfundene Boulevard-Gerüchte ohne echtes Interesse – bewusst mit niedriger Glaubwürdigkeit.
  if (canRumor() && rng.chance(0.05)) {
    const c = rng.weighted(ctx.all("SELECT * FROM club WHERE career_id=? AND id<>?", ctx.career.club_id ?? ""), (x) => x.prestige ** 3);
    if (c) publish(ctx, { category: "Transfer", info: "rumor", style: "boulevard", headline: `Verrücktes Gerücht: ${me} zu ${c.name}?`, body: `Angeblich soll ${c.name} einen Vorstoß bei ${me} planen. Belege nennt der Bericht nicht, aus dem Umfeld gibt es keine Bestätigung.`, persons: [me] });
  }
}
function rumor(ctx: Ctx, club: string, strong: boolean, src?: { type: string; id: string }) {
  const me = ctx.self().name, own = ctx.club()?.name ?? "seinem Verein", rng = ctx.rng("rumor", ctx.date, club);
  publish(ctx, { category: "Transfer", info: "rumor", src, importance: strong ? 2 : 1, persons: [me], headline: strong ? rng.pick([`${club} macht bei ${me} ernst`, `${me}: ${club} erhöht den Druck`]) : rng.pick([`${club} hat ${me} auf der Liste`, `Scouts von ${club} beobachten ${me}`]), body: strong ? `Nach Informationen aus Branchenkreisen beschäftigt sich ${club} intensiv mit ${me}. Bei ${own} heißt es offiziell, es liege kein Angebot vor.` : `${club} soll die Entwicklung von ${me} verfolgen. Konkrete Gespräche hat es bislang nicht gegeben.` });
  if (rng.chance(0.35)) createInterview(ctx, "rumor");
}

/** Nach jedem Abschluss ohne Wechsel erkaltet das Interesse – sonst blockiert es neue Interessenten. */
const cool = (ctx: Ctx, clubId: string) => ctx.store.run("UPDATE transfer_interest SET stage='cold', updated=? WHERE career_id=? AND club_id=? AND stage<>'cold'", ctx.date, ctx.id, clubId);
const cost = (t: Terms) => t.wage * 52 * t.years + t.signing_bonus + (t.goal_bonus * 14 + t.assist_bonus * 9 + t.win_bonus * 18) * t.years + t.title_bonus * 0.4 * t.years + t.wage * 4.33 * t.severance_months * 0.3;
export function makeOffer(ctx: Ctx, club: Row, o: { kind?: string; interestId?: string } = {}): Row {
  const rng = ctx.rng("offer", ctx.date, club.id), p = ctx.profile(), cur = ctx.contract(), own = ctx.club(), age = ctx.age(), agent = activeAgent(ctx);
  let kind = o.kind ?? (ctx.isPlayer ? "transfer" : "coach_job");
  if (kind === "transfer" && age <= 22 && own && (p?.overall ?? 0) < own.level - 5 && cur && monthsBetween(ctx.date, cur.end_date) > 14 && rng.chance(0.7)) kind = "loan";
  const ov = p?.overall ?? (own?.level ?? 70) - 2;
  let base = ctx.isPlayer ? fairWage(ov, club.finance, club.wage_level) : coachWage(club.finance, ctx.state().reputation);
  if (cur && kind !== "loan") base = kind === "renewal" ? Math.max(cur.wage * rng.range(1.02, 1.2), base * 0.85) : club.finance >= (own?.finance ?? 50) - 5 ? Math.max(base, cur.wage * 1.08) : base;
  const years = kind === "loan" ? 1 : ctx.isPlayer ? (age >= 32 ? rng.int(1, 2) : rng.int(3, 5)) : rng.int(2, 3);
  const g = POSITION_GROUP[p?.position ?? "ZM"], wage = kind === "loan" ? (cur?.wage ?? base) : nice(base * rng.range(0.92, 1.08));
  const lead = ov - club.level, role = ctx.isPlayer ? SQUAD_ROLES[lead >= 3 ? 0 : lead >= 0 ? 1 : lead >= -4 ? 2 : age <= 21 ? 4 : 3]! : null;
  const terms: Terms = {
    wage, years, signing_bonus: kind === "loan" ? 0 : nice(wage * rng.range(3, 9)), goal_bonus: ctx.isPlayer && g !== "GK" ? nice(wage * (g === "ATT" ? 0.09 : 0.05)) : 0, assist_bonus: ctx.isPlayer && g !== "GK" ? nice(wage * 0.04) : 0,
    win_bonus: nice(wage * 0.03), title_bonus: nice(wage * 4), release_clause: null, squad_role: role, severance_months: ctx.isPlayer ? 0 : rng.int(3, 9),
  };
  if (kind === "loan") Object.assign(terms, { goal_bonus: 0, assist_bonus: 0, win_bonus: 0, title_bonus: 0 });
  const skill = agent ? (agent.negotiation - 50) / 400 : -0.04;
  const limit = cost(terms) * (1.06 + rng.range(0, 0.16) + skill) * (0.75 + ctx.cfg.negotiationEase * 0.25);
  const mv = p?.market_value ?? 0, months = cur ? monthsBetween(ctx.date, cur.end_date) : 0;
  const fee = kind === "transfer" ? (months <= 6 ? 0 : cur?.release_clause ? Math.min(cur.release_clause, nice(mv * 1.3)) : nice(mv * rng.range(0.9, 1.3))) : kind === "loan" ? nice(mv * 0.04) : 0;
  const offer = ctx.add("transfer_offer", { kind, club_id: club.id, origin: "simulated", status: "open", date: ctx.date, expires: addDays(ctx.date, kind === "renewal" ? 45 : 14), fee, terms, limit: { cost: limit }, patience: rng.int(2, 4) });
  if (o.interestId) ctx.save("transfer_interest", o.interestId, { stage: "offer", updated: ctx.date });
  ctx.save("transfer_offer", offer.id, { agent_note: agentNote(ctx, { ...offer, terms, fee, kind }, club, cur) });
  ctx.add("negotiation_round", { offer_id: offer.id, date: ctx.date, party: "club", terms, message: `${club.name} legt ein erstes Angebot vor.` });
  const name = { transfer: "Transferangebot", loan: "Leihangebot", renewal: "Angebot zur Vertragsverlängerung", coach_job: "Trainerangebot" }[kind]!;
  email(ctx, club.name, `${name} (simuliert)`, `Sehr geehrte Damen und Herren,\n\nwir unterbreiten Ihnen hiermit ein ${name}: ${money(terms.wage)} pro Woche, Laufzeit ${terms.years} ${terms.years === 1 ? "Jahr" : "Jahre"}, Handgeld ${money(terms.signing_bonus)}.${role ? ` Vorgesehene Rolle: ${role}.` : ""}\n\nDas Angebot gilt bis zum ${fmtDate(offer.expires)}.\n\nMit freundlichen Grüßen\n${club.name}`, { link: "transfers", src: { type: "offer", id: offer.id } });
  ctx.task(`${name} von ${club.name} prüfen`, { due: offer.expires, link: "transfers", dedupe: `offer:${offer.id}` });
  ctx.note("transfer", `Simuliertes ${name}: ${club.name}`, "transfers", { level: 3, detail: "Schau dir die Bedingungen an und entscheide, ob du verhandelst." });
  if (kind === "coach_job") {
    ctx.save("transfer_offer", offer.id, { status: "interview" });
    createInterview(ctx, "job", { offerId: offer.id, facts: { offerClub: club.name } });
  }
  return offer;
}
/** Einschätzung des Beraters. Illoyale Berater gewichten Provision und Wechselbewegung stärker. */
export function agentNote(ctx: Ctx, offer: Row, club: Row, cur?: Row): string {
  const a = activeAgent(ctx);
  if (!a) return "Du hast aktuell keinen Berater. Du verhandelst auf eigene Faust.";
  const own = ctx.club(), t = offer.terms as Terms, up = cur ? (t.wage / Math.max(1, cur.wage) - 1) * 100 : null, step = own ? club.level - own.level : 0;
  const parts: string[] = [];
  if (offer.kind !== "loan") parts.push(up == null ? `${money(t.wage)} pro Woche ist ein fairer Einstieg.` : up > 25 ? `Finanziell wäre das ein Sprung um ${Math.round(up)} %.` : up < 0 ? `Du würdest ${Math.abs(Math.round(up))} % weniger verdienen.` : `Das Gehalt läge ${Math.round(up)} % über deinem aktuellen.`);
  if (offer.kind === "transfer" || offer.kind === "coach_job") parts.push(step >= 3 ? "Sportlich ist es ein klarer Schritt nach oben." : step <= -3 ? "Sportlich wäre es ein Rückschritt." : "Sportlich bewegen wir uns auf Augenhöhe.");
  if (offer.kind === "loan") parts.push("Eine Leihe bringt Spielpraxis, dein Stammverein behält die Rechte.");
  if (t.squad_role) parts.push(["Schlüsselspieler", "Stammspieler"].includes(t.squad_role) ? `Als ${t.squad_role} bekommst du Minuten.` : `Als ${t.squad_role} musst du um Einsätze kämpfen.`);
  let v = (up ?? 10) / 12 + step * 0.8 + (t.squad_role === "Schlüsselspieler" ? 2 : t.squad_role === "Stammspieler" ? 1 : -1);
  if (a.loyalty < 55 && offer.kind !== "renewal") v += 2;
  if (a.loyalty > 80 && offer.kind === "renewal") v += 1;
  parts.push(v > 2.5 ? "Meine Empfehlung: Verhandeln und annehmen." : v > 0 ? "Ich würde nachverhandeln, bevor wir entscheiden." : "Ich rate dir davon ab.");
  return parts.join(" ");
}
export function negotiate(ctx: Ctx, id: string, ask: Terms, by = "player"): string {
  const o = ctx.get("transfer_offer", id, "Angebot"), club = ctx.get("club", o.club_id);
  if (!["open", "negotiating"].includes(o.status)) throw new UserError("Dieses Angebot kann nicht mehr verhandelt werden.");
  if (o.origin === "ingame") throw new UserError("Ingame-Angebote verhandelst du in EA FC. Trage hier das Ergebnis ein.");
  const lim = o.limit.cost, cur = o.terms as Terms;
  ctx.add("negotiation_round", { offer_id: id, date: ctx.date, party: by, terms: ask, message: by === "agent" ? "Dein Berater legt eine Gegenforderung vor." : "Du legst eine Gegenforderung vor." });
  const mv = ctx.profile()?.market_value ?? 0;
  const c = cost(ask) * (ask.release_clause && mv && ask.release_clause < mv * 1.4 ? 1.12 : 1) * (SQUAD_ROLES.indexOf(ask.squad_role as any) < SQUAD_ROLES.indexOf(cur.squad_role as any) ? 1.05 : 1);
  const say = (message: string, terms?: Terms, patch: Row = {}) => {
    ctx.add("negotiation_round", { offer_id: id, date: ctx.date, party: "club", terms, message });
    ctx.save("transfer_offer", id, { status: "negotiating", ...(terms ? { terms } : {}), ...patch });
    return message;
  };
  if (c <= lim) return say(`${club.name} akzeptiert deine Forderungen.`, ask);
  const left = o.patience - (c > lim * 1.3 ? 2 : 1);
  if (left <= 0) {
    ctx.closeTasks(`offer:${id}`); cool(ctx, club.id);
    const m = say(`${club.name} zieht das Angebot zurück. Die Vorstellungen liegen zu weit auseinander.`, undefined, { status: "withdrawn", closed_date: ctx.date, patience: 0 });
    ctx.decide("Transfer", `Verhandlung mit ${club.name}`, "Gescheitert", m, { type: "offer", id });
    return m;
  }
  const k = clamp((lim * 0.985 - cost(cur)) / Math.max(1, cost(ask) - cost(cur)), 0, 1), mix = (f: keyof Terms) => nice(Number(cur[f]) + (Number(ask[f]) - Number(cur[f])) * k);
  const counter: Terms = { ...cur, wage: mix("wage"), signing_bonus: mix("signing_bonus"), goal_bonus: mix("goal_bonus"), assist_bonus: mix("assist_bonus"), win_bonus: mix("win_bonus"), title_bonus: mix("title_bonus"), release_clause: ask.release_clause && ask.release_clause >= mv * 1.4 ? ask.release_clause : cur.release_clause, years: cur.years, severance_months: cur.severance_months };
  return say(c > lim * 1.3 ? `${club.name} reagiert verschnupft: „Das sprengt unseren Rahmen.“ Es liegt ein letztes Entgegenkommen vor.` : `${club.name} kommt dir entgegen, geht aber nicht auf alles ein.`, counter, { patience: left });
}
export function delegate(ctx: Ctx, id: string): string {
  const a = activeAgent(ctx);
  if (!a) throw new UserError("Du hast keinen Berater.");
  const o = ctx.get("transfer_offer", id, "Angebot"), t = o.terms as Terms;
  const push = 1.03 + (a.negotiation / 100) * 0.13;
  const r = negotiate(ctx, id, { ...t, wage: nice(t.wage * push), signing_bonus: nice(t.signing_bonus * (push + 0.05)), goal_bonus: nice(t.goal_bonus * 1.1), assist_bonus: nice(t.assist_bonus * 1.1) }, "agent");
  ctx.relate(a.id, "trust", 1.5, "Du hast deinem Berater die Verhandlung überlassen");
  return r;
}
export function acceptOffer(ctx: Ctx, id: string) {
  const o = ctx.get("transfer_offer", id, "Angebot"), club = ctx.get("club", o.club_id);
  if (!["open", "negotiating"].includes(o.status)) throw new UserError(o.status === "interview" ? "Zuerst steht das Bewerbungsgespräch an." : "Dieses Angebot ist nicht mehr gültig.");
  ctx.save("transfer_offer", id, { status: "agreed" });
  ctx.closeTasks(`offer:${id}`);
  ctx.decide("Transfer", club.name, "Einigung erzielt", "Wartet auf Bestätigung aus EA FC", { type: "offer", id });
  ctx.task(o.kind === "renewal" ? "Verlängerung in EA FC bestätigen" : `Wechsel zu ${club.name} in EA FC bestätigen`, { detail: "Diese Einigung ist simuliert. Sie wird erst Teil deiner Karriere, wenn du sie als in EA FC vollzogen bestätigst.", link: "transfers", dedupe: `confirm:${id}` });
}
export function rejectOffer(ctx: Ctx, id: string) {
  const o = ctx.get("transfer_offer", id, "Angebot"), club = ctx.get("club", o.club_id);
  if (!["open", "negotiating", "agreed", "interview"].includes(o.status)) throw new UserError("Dieses Angebot ist bereits abgeschlossen.");
  ctx.save("transfer_offer", id, { status: o.status === "agreed" ? "cancelled" : "rejected", closed_date: ctx.date });
  for (const k of [`offer:${id}`, `confirm:${id}`]) ctx.closeTasks(k);
  for (const i of ctx.all("SELECT id FROM interview WHERE career_id=? AND offer_id=? AND status='open'", id)) { ctx.save("interview", i.id, { status: "declined" }); ctx.closeTasks(`interview:${i.id}`); }
  cool(ctx, club.id);
  ctx.setFlag(`rejected_${club.id.split("-").at(-1)}`, ctx.date);
  ctx.decide("Transfer", club.name, o.status === "agreed" ? "Einigung verworfen" : "Angebot abgelehnt", undefined, { type: "offer", id });
  if (o.kind !== "renewal" && ctx.club()) { ctx.adjust("fans", 1.5, `Angebot von ${club.name} abgelehnt`); const c = ctx.person("coach"); if (c) ctx.relate(c.id, "trust", 2, `Du hast ${club.name} abgesagt`); }
  else if (o.kind === "renewal") ctx.adjust("board", -3, "Vertragsverlängerung abgelehnt");
}
export function requestRenewal(ctx: Ctx): string {
  const c = ctx.contract(), club = ctx.club();
  if (!c || !club) throw new UserError("Es ist kein aktiver Vertrag hinterlegt.");
  if (c.kind === "loan") throw new UserError("Während einer Leihe kann nicht verlängert werden.");
  if (ctx.one("SELECT id FROM transfer_offer WHERE career_id=? AND kind='renewal' AND status IN ('open','negotiating','agreed')")) throw new UserError("Es läuft bereits eine Verlängerungsverhandlung.");
  const last = ctx.one("SELECT MAX(date) d FROM decision WHERE career_id=? AND area='Vertrag'")?.d;
  if (last && diffDays(last, ctx.date) < 60) throw new UserError("Der Verein möchte erst nach zwei Monaten erneut sprechen.");
  const b = ctx.state().board, months = monthsBetween(ctx.date, c.end_date), form = formOf(ctx, 8) ?? 6.7;
  const p = clamp((b - 30) / 60 + (form - 6.6) * 0.35 + (months < 18 ? 0.25 : -0.05), 0.05, 0.97), ok = ctx.rng("renewal", ctx.date).chance(p);
  ctx.decide("Vertrag", "Verlängerung angefragt", ok ? "Verein ist gesprächsbereit" : "Verein lehnt vorerst ab");
  if (ok) { makeOffer(ctx, club, { kind: "renewal" }); return `${club.name} legt dir ein Angebot vor.`; }
  ctx.adjust("morale", -2, "Verein lehnt Vertragsgespräche ab");
  return `${club.name} möchte aktuell nicht über eine Verlängerung sprechen.`;
}
/** Vom Nutzer erfasstes, tatsächlich in EA FC vorliegendes Angebot. */
export function enterIngameOffer(ctx: Ctx, i: Row): Row {
  const o = ctx.add("transfer_offer", { kind: i.kind, club_id: i.club_id, origin: "ingame", status: "open", date: ctx.date, expires: i.expires ?? addDays(ctx.date, 14), fee: i.fee ?? 0, terms: i.terms, patience: 0 });
  const club = ctx.get("club", i.club_id);
  ctx.save("transfer_offer", o.id, { agent_note: agentNote(ctx, o, club, ctx.contract()) });
  publish(ctx, { category: "Transfer", info: "confirmed", importance: 2, headline: `${club.name} gibt Angebot für ${ctx.self().name} ab`, body: `${club.name} hat ein offizielles Angebot vorgelegt.${o.fee ? ` Als Ablöse werden ${money(o.fee)} genannt.` : ""}`, persons: [ctx.self().name], src: { type: "offer", id: o.id } });
  return o;
}

/* ───────── Vollzug ───────── */
export function setContract(ctx: Ctx, kind: string, clubId: string, t: Partial<Terms> & { wage: number }, start: string, end: string, info = "confirmed"): Row {
  return ctx.add("contract", { kind, club_id: clubId, status: "active", start_date: start, end_date: end, wage: Math.round(t.wage), signing_bonus: t.signing_bonus ?? 0, goal_bonus: t.goal_bonus ?? 0, assist_bonus: t.assist_bonus ?? 0, win_bonus: t.win_bonus ?? 0, title_bonus: t.title_bonus ?? 0, release_clause: t.release_clause ?? null, squad_role: t.squad_role ?? null, severance_months: t.severance_months ?? 0, signed_date: ctx.date, paid_until: addDays(start < ctx.date ? ctx.date : start, -1), info_class: info });
}
export function closeContract(ctx: Ctx, c: Row, status = "ended", lastDay = addDays(ctx.date, -1)) {
  settleSalary(ctx, c, lastDay);
  ctx.save("contract", c.id, { status, ended_date: status === "paused" ? null : lastDay < c.start_date ? c.start_date : lastDay });
}
/** Vertragsende, das zur Laufzeit passt: Saisonende (30.06.), mindestens ein halbes Jahr entfernt. */
const contractEnd = (date: string, years: number) => { const y = +date.slice(0, 4) + (date.slice(5) > "06-30" ? 1 : 0); return `${y + Math.max(1, years) - 1}-06-30` <= addMonths(date, 5) ? `${y + years}-06-30` : `${y + years - 1}-06-30`; };

export function confirmOffer(ctx: Ctx, id: string, o: { date?: string; coachName?: string } = {}) {
  const offer = ctx.get("transfer_offer", id, "Angebot"), club = ctx.get("club", offer.club_id), t = offer.terms as Terms;
  if (offer.status !== "agreed" && !(offer.origin === "ingame" && offer.status === "open")) throw new UserError("Nur angenommene Angebote können bestätigt werden.");
  const me = ctx.self().name, old = ctx.club(), cur = ctx.contract(), end = contractEnd(ctx.date, t.years), src = { type: "offer", id };
  const kind = offer.kind === "loan" ? "loan" : ctx.isPlayer ? "player" : "coach";
  if (cur) closeContract(ctx, cur, offer.kind === "loan" ? "paused" : "ended");
  const c = setContract(ctx, kind, club.id, t, ctx.date, end);
  if (t.signing_bonus) income(ctx, { amount: t.signing_bonus, category: "signing_bonus", text: `Handgeld ${club.name}`, key: `signing:${c.id}`, ref: { type: "contract", id: c.id }, agentCut: true, info: "confirmed" });
  ctx.save("transfer_offer", id, { status: "confirmed", closed_date: ctx.date });
  for (const k of [`offer:${id}`, `confirm:${id}`, "contract-expiry"]) ctx.closeTasks(k);
  if (offer.kind === "renewal") {
    ctx.chronicle("contract", `Vertrag bei ${club.name} verlängert`, `Laufzeit bis ${fmtDate(end)}, ${money(t.wage)} pro Woche.`, { importance: 2, src });
    publish(ctx, { category: "Vertrag", info: "confirmed", importance: 2, headline: `${me} verlängert bei ${club.name}`, body: `${club.name} und ${me} setzen die Zusammenarbeit fort. Der neue Vertrag läuft bis ${fmtDate(end)}.`, persons: [me], src });
    ctx.adjust("board", 5, "Vertragsverlängerung"); ctx.adjust("fans", 3, "Vertragsverlängerung"); ctx.adjust("morale", 4, "Vertragsverlängerung");
  } else {
    if (offer.kind === "loan") ctx.setCareer({ parent_club_id: old?.id ?? null });
    joinClub(ctx, club, { coachName: o.coachName });
    ctx.chronicle("transfer", offer.kind === "loan" ? `Leihe zu ${club.name}` : `Wechsel zu ${club.name}`, `${old ? `Von ${old.name}. ` : ""}${offer.fee ? `Ablöse: ${money(offer.fee)}. ` : ctx.isPlayer ? "Ablösefrei. " : ""}Vertrag bis ${fmtDate(end)}.`, { importance: 4, src });
    publish(ctx, { category: "Transfer", info: "confirmed", importance: 3, headline: offer.kind === "coach_job" ? `${me} übernimmt ${club.name}` : offer.kind === "loan" ? `${club.name} leiht ${me} aus` : `Perfekt: ${me} wechselt zu ${club.name}`, body: `${club.name} hat die Verpflichtung von ${me} bestätigt. Der Vertrag läuft bis ${fmtDate(end)}.${offer.fee ? ` Die Ablöse beträgt ${money(offer.fee)}.` : ""}`, persons: [me], src });
    const s = ctx.state();
    ctx.adjust("followers", s.followers * clamp((club.prestige - (old?.prestige ?? 40)) / 180 + 0.04, 0.01, 0.35) * ctx.cfg.followerGrowth, `Wechsel zu ${club.name}`);
    createInterview(ctx, "presentation", { src });
  }
  const p = ctx.profile();
  if (p) ctx.save("player_profile", p.id, { mv_anchor: p.market_value ? anchorFor(ctx, p, p.market_value) : 1, squad_role: t.squad_role ?? p.squad_role });
}
export function joinClub(ctx: Ctx, club: Row, o: { coachName?: string } = {}) {
  const old = ctx.career.club_id;
  if (old && old !== club.id) leaveClubPeople(ctx, old);
  ctx.setCareer({ club_id: club.id });
  ctx.save("person", ctx.career.person_id, { club_id: club.id });
  ctx.save("season", ctx.season.id, { club_id: club.id, league_id: club.league_id });
  ctx.season.club_id = club.id; ctx.season.league_id = club.league_id;
  clubPeople(ctx, club.id, { coach: o.coachName });
  if (!ctx.isPlayer) setupClubForCoach(ctx, club);
  const s = ctx.state();
  ctx.save("persona_state", s.id, { board: 62, fans: clamp(45 + (s.reputation - club.prestige) * 0.3, 30, 75), morale: clamp(s.morale + 8, 0, 100) });
  ctx.store.run("UPDATE transfer_interest SET stage='cold', updated=? WHERE career_id=? AND stage<>'cold'", ctx.date, ctx.id);
  ctx.store.run("UPDATE transfer_offer SET status='expired', closed_date=? WHERE career_id=? AND origin='simulated' AND status IN ('open','negotiating','interview')", ctx.date, ctx.id);
  ctx.setFlag("first_match_pending", club.id);
}
export function endLoan(ctx: Ctx, loan: Row) {
  const parent = ctx.one("SELECT * FROM contract WHERE career_id=? AND status='paused' ORDER BY start_date DESC LIMIT 1");
  const club = ctx.career.parent_club_id ? ctx.get("club", ctx.career.parent_club_id) : undefined, from = ctx.club();
  closeContract(ctx, loan, "ended", loan.end_date);
  if (parent) ctx.save("contract", parent.id, { status: "active", paid_until: loan.end_date });
  ctx.setCareer({ parent_club_id: null });
  if (club) {
    joinClub(ctx, club);
    ctx.chronicle("transfer", `Rückkehr zu ${club.name}`, `Die Leihe bei ${from?.name ?? "dem Leihverein"} ist beendet.`, { importance: 2 });
    ctx.note("transfer", `Leihe beendet – zurück bei ${club.name}`, "transfers", { level: 3 });
  }
}
export function dailyContracts(ctx: Ctx) {
  for (const o of ctx.all("SELECT * FROM transfer_offer WHERE career_id=? AND status IN ('open','negotiating','interview') AND expires<?", ctx.date)) {
    ctx.save("transfer_offer", o.id, { status: "expired", closed_date: ctx.date });
    ctx.closeTasks(`offer:${o.id}`); cool(ctx, o.club_id);
    for (const i of ctx.all("SELECT id FROM interview WHERE career_id=? AND offer_id=? AND status='open'", o.id)) { ctx.save("interview", i.id, { status: "expired" }); ctx.closeTasks(`interview:${i.id}`); }
  }
  for (const c of ctx.all("SELECT * FROM contract WHERE career_id=? AND status IN ('active','paused') AND end_date<?", ctx.date)) {
    if (c.kind === "loan") { endLoan(ctx, c); continue; }
    closeContract(ctx, c, "expired", c.end_date);
    ctx.task("Vertragssituation klären", { detail: "Dein hinterlegter Vertrag ist ausgelaufen. Trage deinen aktuellen Vertrag aus EA FC ein oder bestätige einen Wechsel.", link: "transfers", dedupe: "contract-expiry" });
    ctx.note("contract", "Dein Vertrag ist ausgelaufen", "transfers");
    ctx.chronicle("contract", "Vertragsende", `Der Vertrag bei ${ctx.club()?.name ?? "deinem Verein"} ist ausgelaufen.`, { importance: 2 });
  }
  const c = ctx.contract();
  if (c && c.kind !== "loan") {
    const d = diffDays(ctx.date, c.end_date);
    if (d === 365 || d === 180 || d === 60) {
      ctx.task("Vertragsverlängerung prüfen", { detail: `Dein Vertrag endet am ${fmtDate(c.end_date)}.`, due: c.end_date, link: "transfers", dedupe: "contract-expiry" });
      const a = activeAgent(ctx);
      if (a) deliver(ctx, a, `Dein Vertrag läuft am ${fmtDate(c.end_date)} aus. Was machen wir?`, { options: [{ id: "renew", label: "Ich will verlängern", effects: ["trust.p+1", "flag.renewal_wish=1"], reply: "Gut. Stoß es im Transferzentrum an, ich bin dabei." }, { id: "wait", label: "Erstmal abwarten", effects: ["trust.p+1"], reply: "Mutig. Ich hör mich um." }] });
    }
  }
}
export function advanceJobInterview(ctx: Ctx, interviewId: string) {
  const iv = ctx.get("interview", interviewId);
  if (iv.kind !== "job" || iv.status !== "done") return;
  const o = ctx.get("transfer_offer", iv.offer_id), club = ctx.get("club", o.club_id);
  const ok = (iv.score ?? 0) >= 5 || ctx.rng("job", iv.id).chance((iv.score ?? 0) * 0.16);
  ctx.save("transfer_offer", o.id, ok ? { status: "open" } : { status: "rejected", closed_date: ctx.date });
  if (!ok) { ctx.closeTasks(`offer:${o.id}`); cool(ctx, club.id); }
  email(ctx, club.name, ok ? "Ergebnis Ihres Gesprächs" : "Absage", ok ? `Ihr Auftreten hat uns überzeugt. ${club.name} möchte die Vertragsgespräche mit Ihnen aufnehmen. (simuliert)` : `Vielen Dank für das Gespräch. ${club.name} hat sich für eine andere Lösung entschieden. (simuliert)`, { link: "transfers" });
  ctx.note("transfer", ok ? `${club.name} will dich verpflichten (simuliert)` : `Absage von ${club.name} (simuliert)`, "transfers", { level: ok ? 3 : 2 });
}
