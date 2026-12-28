import { z } from "zod";
import { randomBytes } from "node:crypto";
import type { Store } from "../db/store.ts";
import { newKey } from "../db/history.ts";
import { DIFFICULTIES, FREQUENCIES, MODES, NATIONS, POSITIONS, REALISM_LEVELS, SQUAD_ROLES } from "../../shared/constants.ts";
import { addDays, addYears, ageAt, isIsoDate, seasonLabelFor } from "../../shared/dates.ts";
import { EXTRA_COMPETITIONS, LEAGUES, PHILO } from "../data/clubs.ts";
import { clamp, Ctx, UserError } from "./context.ts";
import { generateSquad, setupClubForCoach } from "./coach.ts";
import { book, recordMetrics, refreshMarkets, seedBusinesses } from "./finance.ts";
import { anchorFor } from "./market.ts";
import { publish } from "./media.ts";
import { setupNational } from "./national.ts";
import { addAgent, addPerson, clubPeople, seedPrivatePeople } from "./people.ts";
import { seedSponsors } from "./sponsors.ts";
import { setContract } from "./transfers.ts";
import { deliver } from "./chat.ts";
import { importPast, pastSchema } from "./past.ts";

export const isoDate = z.string().refine(isIsoDate, "Bitte ein gültiges Datum angeben");
const eur = z.number().int().min(0).max(2_000_000_000);
const opt = <T extends z.ZodType>(t: T) => t.nullish().transform((v) => v ?? null);
export const baselineSchema = z.object({ season_label: z.string().regex(/^\d{4}\/\d{2}$/, "Format: 2025/26"), club_name: z.string().min(1).max(80), competition: z.string().min(1).max(80), apps: z.number().int().min(0).max(120), goals: z.number().int().min(0).max(200).default(0), assists: z.number().int().min(0).max(200).default(0), minutes: z.number().int().min(0).max(12000).default(0), rating: z.number().min(0).max(10).nullish(), wins: z.number().int().min(0).max(120).default(0), draws: z.number().int().min(0).max(120).default(0), losses: z.number().int().min(0).max(120).default(0), yellow: z.number().int().min(0).max(60).default(0), red: z.number().int().min(0).max(20).default(0), motm: z.number().int().min(0).max(120).default(0), until: isoDate.nullish(), parts: z.array(z.object({ competition: z.string().min(1).max(80), apps: z.number().int().min(0).max(120), goals: z.number().int().min(0).max(200) })).max(8).nullish() });
export const createSchema = z.object({
  name: z.string().trim().min(2, "Bitte einen Namen angeben").max(80), birth_date: isoDate, nationality: z.enum(NATIONS), mode: z.enum(MODES), game_date: isoDate, season_start: isoDate.optional(),
  club: z.object({ name: z.string().trim().min(2).max(80), league: z.string().trim().min(2).max(80), country: z.string().max(60).optional(), color1: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), color2: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), level: z.number().int().min(40).max(95).optional() }),
  position: opt(z.enum(POSITIONS)), shirt_number: opt(z.number().int().min(1).max(99)), overall: opt(z.number().int().min(40).max(99)), potential: opt(z.number().int().min(40).max(99)), market_value: opt(eur), squad_role: opt(z.enum(SQUAD_ROLES)),
  wage: opt(eur), contract_until: opt(isoDate), release_clause: opt(eur), goals: z.array(z.string().trim().min(2).max(160)).max(12).default([]), start_money: z.number().int().min(-10_000_000).max(2_000_000_000).default(0),
  difficulty: z.enum(DIFFICULTIES).default("Profi"), realism: z.enum(REALISM_LEVELS).default("realistic"), event_frequency: z.enum(FREQUENCIES).default("normal"), coach_name: opt(z.string().max(80)), agent_style: z.number().int().min(0).max(4).default(1),
  national: z.object({ status: z.enum(["none", "squad"]).default("none"), caps: z.number().int().min(0).max(250).default(0), goals: z.number().int().min(0).max(200).default(0), captain: z.boolean().default(false) }).default({ status: "none", caps: 0, goals: 0, captain: false }),
  baseline: z.array(baselineSchema).max(60).default([]), generate_squad: z.boolean().default(false), transfer_budget: opt(eur), wage_budget: opt(eur), save_name: opt(z.string().max(80)), seed: z.string().max(64).optional(), past: pastSchema.optional(),
});
export type CreateInput = z.input<typeof createSchema>;

export function seedWorld(ctx: Ctx) {
  const cups = new Set<string>(), rng = ctx.rng("world"), groups = ["GK", "DEF", "MID", "ATT"], strat = ["Talente entwickeln", "Fertige Stars", "Ablösefreie Spieler", "Ausgewogen", "Ausgewogen"];
  for (const l of LEAGUES) {
    const lid = ctx.add("competition", { name: l.name, type: "league", country: l.country, tier: l.tier }).id;
    if (!cups.has(l.cup)) { cups.add(l.cup); ctx.add("competition", { name: l.cup, type: "cup", country: l.country }); }
    for (const line of l.clubs.split("\n")) {
      const [name, short, color1, color2, lv, pr, fi, ph] = line.split("|") as string[];
      const finance = Number(fi);
      ctx.add("club", { name, short, league_id: lid, color1, color2, level: Number(lv), prestige: Number(pr), finance, wage_level: clamp(finance + rng.int(-8, 8), 5, 99), philosophy: PHILO[ph!], strategy: finance > 85 ? rng.pick(["Fertige Stars", "Fertige Stars", "Ausgewogen"]) : rng.pick(strat), needs: rng.sample(groups, rng.int(1, 2)) });
    }
  }
  for (const [name, type, country] of EXTRA_COMPETITIONS) ctx.add("competition", { name, type, country });
}
export function addClub(ctx: Ctx, c: { name: string; league: string; country?: string; color1?: string; color2?: string; level?: number }) {
  if (ctx.one("SELECT id FROM club WHERE career_id=? AND name=? COLLATE NOCASE", c.name)) throw new UserError(`${c.name} existiert bereits.`);
  const league = ctx.one("SELECT * FROM competition WHERE career_id=? AND name=? COLLATE NOCASE", c.league) ?? ctx.add("competition", { name: c.league, type: "league", country: c.country ?? null, tier: 1 });
  const lv = c.level ?? Math.round(ctx.one("SELECT AVG(level) a FROM club WHERE career_id=? AND league_id=?", league.id)?.a ?? 68), rng = ctx.rng("club", c.name);
  const est = clamp(Math.round((lv - 55) * 2.4 + 10), 5, 95);
  return ctx.add("club", { name: c.name, short: c.name.replace(/[^A-Za-zÄÖÜäöü]/g, "").slice(0, 3).toUpperCase() || "FC", league_id: league.id, color1: c.color1 ?? "#5b8def", color2: c.color2 ?? "#ffffff", level: lv, prestige: est, finance: est, wage_level: est, philosophy: rng.pick(Object.values(PHILO)), strategy: "Ausgewogen", needs: ["MID"], info_class: "confirmed" });
}

export function createCareer(store: Store, raw: CreateInput): string {
  const i = createSchema.parse(raw), key = newKey(), id = `car-${key}`;
  const age = ageAt(i.birth_date, i.game_date);
  if (age < 15 || age > 80) throw new UserError(`Mit dem Geburtsdatum wäre die Person ${age} Jahre alt. Bitte prüfe Geburtstag und Spielstand-Datum.`);
  if (i.mode === "player" && !i.position) throw new UserError("Bitte wähle eine Position.");
  if (i.contract_until && i.contract_until <= i.game_date) throw new UserError("Das Vertragsende muss nach dem aktuellen Datum liegen.");
  if (i.potential && i.overall && i.potential < i.overall) throw new UserError("Das Potenzial kann nicht unter der Gesamtbewertung liegen.");
  const start = i.season_start ?? `${+i.game_date.slice(0, 4) - (i.game_date.slice(5) < "07-01" ? 1 : 0)}-07-01`, end = addDays(addYears(start, 1), -1);
  if (i.game_date < start || i.game_date > end) throw new UserError("Das aktuelle Datum liegt nicht in der angegebenen Saison.");
  return store.tx(() => {
    const now = new Date().toISOString();
    store.insert("career", { id, key, name: i.save_name || `${i.name} – ${i.club.name}`, mode: i.mode, game_date: i.game_date, start_date: i.game_date, seed: i.seed ?? randomBytes(8).toString("hex"), difficulty: i.difficulty, realism: i.realism, event_frequency: i.event_frequency, goals: i.goals.map((text) => ({ text, done: false })), settings: { careerStarted: i.baseline.length > 0 || i.national.caps > 0 }, created_at: now, updated_at: now });
    const ctx = new Ctx(store, id);
    seedWorld(ctx);
    const club = ctx.one("SELECT * FROM club WHERE career_id=? AND name=? COLLATE NOCASE", i.club.name) ?? ctx.one("SELECT * FROM club WHERE career_id=? AND id=?", addClub(ctx, i.club).id)!;
    const league = ctx.one("SELECT * FROM competition WHERE career_id=? AND type='league' AND name=? COLLATE NOCASE", i.club.league) ?? ctx.add("competition", { name: i.club.league, type: "league", country: i.club.country ?? null, tier: 1 });
    if (club.league_id !== league.id) { ctx.save("club", club.id, { league_id: league.id }); club.league_id = league.id; }
    const season = ctx.add("season", { label: seasonLabelFor(start, 6), start_date: start, end_date: end, club_id: club.id, league_id: league.id });
    ctx.setCareer({ club_id: club.id, season_id: season.id });
    ctx.season = store.one("SELECT * FROM season WHERE id=?", season.id)!;
    const me = addPerson(ctx, "self", { name: i.name, birth_date: i.birth_date, nationality: i.nationality, club_id: club.id, fictional: false });
    ctx.setCareer({ person_id: me.id });
    const rep = i.mode === "player" ? clamp(((i.overall ?? club.level - 6) - 52) * 1.75 + club.prestige * 0.12, 4, 96) : clamp(club.prestige * 0.72, 8, 90);
    ctx.add("persona_state", { reputation: Math.round(rep), media: 50, fans: 52, morale: 65, fitness: 92, board: 60, followers: Math.round(10 ** (2.4 + rep / 18.5)) });
    if (i.mode === "player") ctx.add("player_profile", { person_id: me.id, position: i.position, shirt_number: i.shirt_number, overall: i.overall, potential: i.potential, market_value: i.market_value, mv_source: i.market_value ? "ingame" : null, squad_role: i.squad_role, info_class: "confirmed" });
    else ctx.add("coach_profile", { person_id: me.id, philosophy: club.philosophy, preferred_formation: "4-2-3-1" });
    if (i.wage && i.contract_until) setContract(ctx, i.mode, club.id, { wage: i.wage, release_clause: i.release_clause, squad_role: i.squad_role, severance_months: i.mode === "coach" ? 6 : 0 }, i.game_date, i.contract_until);
    const pp = ctx.profile();
    if (pp?.market_value) ctx.save("player_profile", pp.id, { mv_anchor: anchorFor(ctx, pp, pp.market_value) });
    book(ctx, { amount: i.start_money, category: "start", text: "Startvermögen", key: "start", info: "confirmed" });
    for (const b of i.baseline) ctx.add("baseline_stat", b);
    seedPrivatePeople(ctx);
    for (let a = 0; a < 5; a++) addAgent(ctx, a, a === i.agent_style ? "active" : "candidate");
    for (const p of ctx.all("SELECT person_id FROM agent_profile WHERE career_id=? AND status='candidate'")) ctx.save("person", p.person_id, { active: 0 });
    clubPeople(ctx, club.id, { coach: i.mode === "player" ? (i.coach_name ?? undefined) : undefined });
    setupNational(ctx, i.national);
    seedSponsors(ctx); seedBusinesses(ctx); refreshMarkets(ctx);
    if (i.mode === "coach") { setupClubForCoach(ctx, club, { transfer_budget: i.transfer_budget ?? undefined, wage_budget: i.wage_budget ?? undefined }); if (i.generate_squad) generateSquad(ctx); }
    ctx.chronicle("start", `Karrierestart in Career Universe`, `${i.name} beginnt die Dokumentation bei ${club.name} (${league.name}), Saison ${season.label}.`, { importance: 4 });
    publish(ctx, { category: "Verein", info: "simulated", headline: `${i.name} und ${club.name}: Ein neues Kapitel`, body: `${i.name} geht ${i.mode === "player" ? "als Spieler" : "als Cheftrainer"} von ${club.name} in die nächste Phase der Saison ${season.label}. Diese Meldung ist Teil der simulierten Medienwelt von Career Universe.`, persons: [i.name] });
    const agent = ctx.person("agent")!;
    deliver(ctx, agent, `Hallo ${i.name.split(" ")[0]}, ich kümmer mich ab jetzt um Verträge und Angebote. Nummer hast du, ruf einfach an.`, { options: [{ id: "a", label: "Freut mich, passt", effects: ["trust.p+3", "sympathy.p+2"], reply: "Gut. Ich meld mich, wenn sich was tut." }, { id: "b", label: "Ich will, dass du alles rausholst", effects: ["respect.p+3"], reply: "Mach ich sowieso." }] });
    ctx.task("Erste Begegnung planen", { detail: "Trage dein nächstes Spiel im Matchday Center ein oder importiere den Spielplan.", link: "matchday", dedupe: "first-fixture" });
    if (i.mode === "player" && (!i.market_value || !i.wage)) ctx.task("Profil vervollständigen", { detail: "Marktwert oder Gehalt fehlen. Ohne diese Angaben bleiben die zugehörigen Simulationen inaktiv.", link: "einstellungen", dedupe: "profile" });
    if (i.mode === "coach" && !i.generate_squad) ctx.task("Kader erfassen", { detail: "Importiere deinen Kader per CSV oder lege Spieler an.", link: "kader", dedupe: "squad" });
    if (i.past) importPast(ctx, i.past, (c) => addClub(ctx, c));
    recordMetrics(ctx);
    ctx.commit();
    return id;
  });
}
