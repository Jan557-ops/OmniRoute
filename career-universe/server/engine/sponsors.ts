import type { Row } from "../db/store.ts";
import { addDays, addMonths, daysInMonth, fmtDate, monthOf } from "../../shared/dates.ts";
import { SPONSORS } from "../data/names.ts";
import { clamp, Ctx, nice, UserError } from "./context.ts";
import { activeDeals, income } from "./finance.ts";
import { email } from "./chat.ts";
import { publish } from "./media.ts";
import { money } from "./fmt.ts";

export function seedSponsors(ctx: Ctx) { for (const [name, industry, tier, v] of SPONSORS) ctx.add("sponsor", { name, industry, tier, values_text: v }); }
export const marketability = (ctx: Ctx) => { const s = ctx.state(); return clamp(s.reputation * 0.45 + s.media * 0.2 + s.fans * 0.15 + Math.log10(Math.max(10, s.followers)) * 3.4, 0, 100); };
const monthlyCap = (ctx: Ctx) => ((ctx.contract()?.wage ?? 1500) * 4.33 * ctx.cfg.sponsorMaxWageSharePct) / 100;

export function createDeal(ctx: Ctx, sp: Row, renewalOf?: Row): Row | null {
  const rng = ctx.rng("deal", ctx.date, sp.id), m = marketability(ctx);
  const running = activeDeals(ctx).filter((d) => d.id !== renewalOf?.id).reduce((a, d) => a + d.monthly, 0);
  const raw = 90 * Math.exp(m * 0.082) * (0.7 + sp.tier * 0.16) * rng.range(0.8, 1.2) * ctx.cfg.sponsorFactor;
  const room = Math.max(0, monthlyCap(ctx) - running), monthly = nice(Math.min(renewalOf ? Math.max(raw, renewalOf.monthly * 0.9) : raw, room));
  if (monthly < 100) return null;
  const months = rng.pick([12, 12, 24, 36]), limit = Math.min(room, monthly * rng.range(1.05, 1.28) * (0.8 + ctx.cfg.negotiationEase * 0.2));
  const d = ctx.add("sponsor_deal", { sponsor_id: sp.id, status: "offered", offered: ctx.date, expires: addDays(ctx.date, 21), months, monthly, goal_bonus: ctx.isPlayer && rng.chance(0.6) ? nice(monthly * 0.06) : 0, posts_per_month: rng.int(1, 2), exclusive: 1, renewal: rng.chance(0.6) ? 1 : 0, limit_monthly: Math.floor(limit), log: [{ date: ctx.date, text: "Angebot eingegangen" }] });
  email(ctx, sp.name, renewalOf ? "Verlängerung unserer Partnerschaft" : "Partnerschaftsangebot", `Guten Tag,\n\n${sp.name} (${sp.industry}) steht für ${sp.values_text}. Wir bieten Ihnen eine Partnerschaft über ${months} Monate mit ${money(monthly)} pro Monat${d.goal_bonus ? ` und ${money(d.goal_bonus)} je Tor` : ""}. Erwartet werden ${d.posts_per_month} Werbebeiträge monatlich sowie Branchenexklusivität.\n\nDas Angebot gilt bis ${fmtDate(d.expires)}.`, { link: "sponsoren", src: { type: "deal", id: d.id } });
  ctx.task(`Sponsorenangebot von ${sp.name} prüfen`, { due: d.expires, link: "sponsoren", dedupe: `deal:${d.id}` });
  ctx.note("sponsor", `Sponsorenangebot: ${sp.name}`, "sponsoren");
  return d;
}
export function weeklySponsors(ctx: Ctx) {
  for (const d of ctx.all("SELECT * FROM sponsor_deal WHERE career_id=? AND status='offered' AND expires<?", ctx.date)) { ctx.save("sponsor_deal", d.id, { status: "expired" }); ctx.closeTasks(`deal:${d.id}`); }
  const rng = ctx.rng("sponsors", ctx.date), m = marketability(ctx), act = activeDeals(ctx), slots = 1 + Math.floor(m / 22);
  if (act.length >= slots || ctx.one("SELECT id FROM sponsor_deal WHERE career_id=? AND status='offered'")) return;
  if (!rng.chance(0.03 + m / 900)) return;
  const taken = new Set(act.map((d) => d.industry)), recent = new Set(ctx.all("SELECT sponsor_id FROM sponsor_deal WHERE career_id=? AND offered>?", addDays(ctx.date, -365)).map((x) => x.sponsor_id));
  const want = clamp(Math.ceil(m / 20), 1, 5);
  const sp = rng.weighted(ctx.all("SELECT * FROM sponsor WHERE career_id=?").filter((s) => !taken.has(s.industry) && !recent.has(s.id) && s.tier <= want), (s) => 1 / (1 + Math.abs(s.tier - want)));
  if (sp) createDeal(ctx, sp);
}
export function respondDeal(ctx: Ctx, id: string, action: "accept" | "reject"): void {
  const d = ctx.get("sponsor_deal", id, "Angebot"), sp = ctx.get("sponsor", d.sponsor_id);
  if (d.status !== "offered") throw new UserError("Dieses Angebot ist nicht mehr offen.");
  ctx.closeTasks(`deal:${id}`);
  if (action === "reject") { ctx.save("sponsor_deal", id, { status: "rejected" }); ctx.decide("Sponsoring", sp.name, "Abgelehnt", undefined, { type: "deal", id }); return; }
  const clash = activeDeals(ctx).find((x) => x.industry === sp.industry);
  if (clash) throw new UserError(`Exklusivität: Mit ${clash.name} besteht bereits ein Vertrag in der Branche ${sp.industry}.`);
  const end = addDays(addMonths(ctx.date, d.months), -1);
  ctx.save("sponsor_deal", id, { status: "active", start_date: ctx.date, end_date: end, log: [...d.log, { date: ctx.date, text: `Vertrag bis ${fmtDate(end)} unterschrieben` }] });
  ctx.appointment(addDays(ctx.date, 10), `Kampagnenshooting ${sp.name}`, "sponsor", { ref_type: "deal", ref_id: id, detail: "Ein Pflichttermin aus deinem Sponsorenvertrag." });
  ctx.decide("Sponsoring", sp.name, "Vertrag unterschrieben", `${money(d.monthly)} pro Monat bis ${fmtDate(end)}`, { type: "deal", id });
  ctx.chronicle("contract", `Partnerschaft mit ${sp.name}`, `${money(d.monthly)} pro Monat, Laufzeit ${d.months} Monate.`, { info: "simulated" });
  publish(ctx, { category: "Sponsoren", info: "simulated", headline: `${ctx.self().name} wird Gesicht von ${sp.name}`, body: `${sp.name} (${sp.industry}) hat ${ctx.self().name} als neuen Partner vorgestellt. Die Zusammenarbeit läuft bis ${fmtDate(end)}.`, persons: [ctx.self().name] });
}
export function negotiateDeal(ctx: Ctx, id: string, ask: { monthly: number; posts: number }): string {
  const d = ctx.get("sponsor_deal", id, "Angebot"), sp = ctx.get("sponsor", d.sponsor_id);
  if (d.status !== "offered") throw new UserError("Dieses Angebot ist nicht mehr offen.");
  const value = ask.monthly * (1 + (d.posts_per_month - ask.posts) * 0.08);
  if (value <= d.limit_monthly) {
    ctx.save("sponsor_deal", id, { monthly: ask.monthly, posts_per_month: ask.posts, log: [...d.log, { date: ctx.date, text: `Neue Konditionen: ${money(ask.monthly)}, ${ask.posts} Beiträge` }] });
    return `${sp.name} stimmt deinen Konditionen zu.`;
  }
  const left = d.patience - (value > d.limit_monthly * 1.35 ? 2 : 1);
  if (left <= 0) { ctx.save("sponsor_deal", id, { status: "withdrawn" }); ctx.closeTasks(`deal:${id}`); return `${sp.name} bricht die Gespräche ab.`; }
  const m = nice((d.monthly + d.limit_monthly) / 2);
  ctx.save("sponsor_deal", id, { patience: left, monthly: Math.max(d.monthly, Math.min(m, d.limit_monthly)), log: [...d.log, { date: ctx.date, text: `Gegenangebot: ${money(m)}` }] });
  return `${sp.name} lehnt ab, erhöht aber auf ${money(Math.max(d.monthly, Math.min(m, d.limit_monthly)))}.`;
}
export function endDeal(ctx: Ctx, id: string, why: string, status = "cancelled") {
  const d = ctx.get("sponsor_deal", id, "Vertrag");
  ctx.save("sponsor_deal", id, { status, end_date: ctx.date, log: [...d.log, { date: ctx.date, text: why }] });
}
/** Monatliche Pflichtprüfung – läuft vor der Monatsabrechnung. */
export function monthlySponsorReview(ctx: Ctx) {
  const m = monthOf(ctx.date), s = ctx.state();
  for (const d of activeDeals(ctx)) {
    const posts = ctx.one("SELECT COUNT(*) n FROM social_post WHERE career_id=? AND deal_id=? AND substr(date,1,7)=?", d.id, m)!.n;
    const full = d.start_date < `${m}-02`, missing = full ? Math.max(0, d.posts_per_month - posts) : 0;
    const sat = clamp(d.satisfaction + (missing ? -9 * missing : 3) + (s.media - 50) / 25, 0, 100), log = [...d.log];
    if (missing) log.push({ date: ctx.date, text: `${missing} vereinbarte Werbebeiträge fehlten` });
    ctx.save("sponsor_deal", d.id, { satisfaction: sat, log });
    if (sat < 12) {
      endDeal(ctx, d.id, "Kündigung durch den Sponsor wegen nicht erfüllter Pflichten");
      email(ctx, d.name, "Kündigung der Partnerschaft", "Da vereinbarte Leistungen wiederholt ausgeblieben sind, beenden wir den Vertrag mit sofortiger Wirkung.", { link: "sponsoren" });
      ctx.adjust("media", -2, `${d.name} kündigt Partnerschaft`);
      ctx.note("sponsor", `${d.name} kündigt den Vertrag`, "sponsoren");
    } else if (missing && !ctx.one("SELECT 1 x FROM message WHERE career_id=? AND channel='email' AND sender_name=? AND subject='Erinnerung an vereinbarte Beiträge' AND date>?", d.name, addDays(ctx.date, -100))) email(ctx, d.name, "Erinnerung an vereinbarte Beiträge", `Im laufenden Monat fehlten ${missing} vereinbarte Werbebeiträge. Bitte holen Sie dies zeitnah nach (Smartphone → Social).`, { link: "smartphone" });
  }
}
export function dailySponsors(ctx: Ctx) {
  for (const d of ctx.all("SELECT d.*, s.name FROM sponsor_deal d JOIN sponsor s ON s.id=d.sponsor_id WHERE d.career_id=? AND d.status='active' AND d.end_date<=?", ctx.date)) {
    // Der letzte Teilmonat wird mit Vertragsende abgerechnet, falls es nicht auf den Monatsletzten fällt.
    ctx.save("sponsor_deal", d.id, { status: "ended", log: [...d.log, { date: ctx.date, text: "Vertrag regulär ausgelaufen" }] });
    income(ctx, { amount: (d.monthly * +ctx.date.slice(8)) / daysInMonth(ctx.date), category: "sponsor", text: `${d.name} (Schlussrechnung)`, key: `sponsor:${d.id}:${monthOf(ctx.date)}`, ref: { type: "sponsor_deal", id: d.id }, agentCut: true });
    if (d.renewal && d.satisfaction >= 60) createDeal(ctx, ctx.get("sponsor", d.sponsor_id), d);
  }
}
