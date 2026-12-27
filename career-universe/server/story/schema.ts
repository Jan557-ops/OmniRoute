import { z } from "zod";
import { isEffect } from "../engine/effects.ts";

/** Bedingungen sind Zeichenketten wie "form>=7.3" oder "flag.mentor==1". Dieselbe Sprache nutzen importierte Storylines. */
export const FACTS: Record<string, string> = {
  age: "Alter", form: "Form (Ø letzte 5)", apps: "Saisoneinsätze", goals: "Saisontore", assists: "Saisonvorlagen", goals5: "Tore in den letzten 5 Spielen", matches: "Saisonspiele des Teams", noWin: "Spiele ohne Sieg in Folge", winRun: "Siege in Folge",
  minutesShare: "Einsatzanteil letzte 6 Spiele (%)", contractMonths: "Restvertrag (Monate)", marketValue: "Marktwert", wage: "Wochengehalt", reputation: "Reputation", media: "Medienbild", fans: "Fanbeliebtheit", morale: "Moral", fitness: "Fitness", board: "Vertrauen der Vereinsführung",
  followers: "Follower", balance: "Kontostand", netWorth: "Gesamtvermögen", trustCoach: "Vertrauen des Trainers", trustAgent: "Vertrauen des Beraters", rank: "Tabellenplatz", monthsAtClub: "Monate beim Verein", month: "Monat", windowOpen: "Transferfenster offen", injured: "Verletzt",
  sponsors: "Aktive Sponsoren", interest: "Interessierte Vereine", rejected: "Abgelehnte Angebote (180 Tage)", nominated: "Nationalspieler", formerClubs: "Ehemalige Vereine", owned: "Eigene Immobilien", cars: "Fahrzeuge", businesses: "Beteiligungen", squadSize: "Kadergröße",
  unhappy: "Unzufriedene Kaderspieler", careerMonths: "Karrieremonate", clubCash: "Vereinskonto", image: "Vereinsimage", academy: "Akademiestufe", posts: "Eigene Beiträge (30 Tage)", interviews: "Interviews (60 Tage)", derbyWin: "Derbysieg (14 Tage)", redCard: "Rote Karte (14 Tage)", hattrick: "Dreierpack (14 Tage)", bigLoss: "Hohe Niederlage (10 Tage)",
};
const COND = /^(flag\.\w{1,40}|[a-zA-Z0-9]+)\s*(>=|<=|==|!=|>|<)\s*(-?[\w.-]+)$/;
export function parseCondition(c: string): { fact: string; op: string; value: string } | null {
  const m = c.match(COND);
  if (!m || (!m[1]!.startsWith("flag.") && !(m[1]! in FACTS))) return null;
  return { fact: m[1]!, op: m[2]!, value: m[3]! };
}
export function evalCondition(c: string, facts: Record<string, number | null>, flag: (n: string) => string | undefined): boolean {
  const p = parseCondition(c);
  if (!p) return false;
  if (p.fact.startsWith("flag.")) { const v = flag(p.fact.slice(5)) ?? "0"; return p.op === "==" ? v === p.value : p.op === "!=" ? v !== p.value : cmp(Number(v), p.op, Number(p.value)); }
  const v = facts[p.fact];
  return v == null ? false : cmp(v, p.op, Number(p.value));
}
const cmp = (a: number, op: string, b: number) => (op === ">=" ? a >= b : op === "<=" ? a <= b : op === "==" ? a === b : op === "!=" ? a !== b : op === ">" ? a > b : a < b);
export const describeCondition = (c: string) => { const p = parseCondition(c); return p ? `${p.fact.startsWith("flag.") ? `Merkmal „${p.fact.slice(5)}“` : FACTS[p.fact]} ${p.op.replace(">=", "≥").replace("<=", "≤").replace("==", "=").replace("!=", "≠")} ${p.value}` : c; };

export const CAST_SPECS = ["coach","agent","board","family","friend","journalist","national_coach","teammate","teammate.young","teammate.old","teammate.rival","teammate.friend","teammate.cold","former","former.coach","former.teammate","squad","squad.unhappy","squad.young","squad.old","squad.captain","squad.star","squad.council","squad.bench","staff.assistant","staff.director","staff.goalkeeping","staff.fitness","staff.scout","staff.analyst"] as const;
const effect = z.string().max(60).refine(isEffect, "Unbekannte Wirkung");
const id = z.string().regex(/^[a-z0-9_]{3,50}$/, "IDs bestehen aus a–z, 0–9 und _");
export const choiceSchema = z.object({
  label: z.string().min(2).max(140), outcome: z.string().min(2).max(700), effects: z.array(effect).max(10).default([]),
  later: z.array(z.object({ days: z.number().int().min(1).max(900), effects: z.array(effect).max(8).default([]), text: z.string().min(2).max(500) })).max(3).default([]),
  next: z.array(z.object({ id, days: z.tuple([z.number().int().min(1).max(900), z.number().int().min(1).max(900)]), chance: z.number().min(0).max(1) })).max(3).default([]),
  memory: z.object({ who: z.string().max(20), text: z.string().max(160), sentiment: z.number().int().min(-3).max(3) }).optional(),
});
export const templateSchema = z.object({
  id, title: z.string().min(3).max(120), category: z.string().min(2).max(40), mode: z.enum(["player", "coach", "both"]).default("both"), weight: z.number().min(0).max(5).default(1), cooldownDays: z.number().int().min(14).max(3650).default(365),
  chainOnly: z.boolean().default(false), rare: z.boolean().default(false), cast: z.record(z.string().regex(/^[a-z]\w{0,15}$/), z.enum(CAST_SPECS)).default({}), conditions: z.array(z.string().max(60).refine((c) => parseCondition(c) !== null, "Unbekannte Bedingung")).max(8).default([]),
  background: z.string().max(600).default(""), text: z.string().min(10).max(1200), choices: z.array(choiceSchema).min(1).max(4), days: z.number().int().min(1).max(60).default(10),
});
export type Template = z.infer<typeof templateSchema>;
export type Choice = z.infer<typeof choiceSchema>;

/* Kurzschreibweise für die mitgelieferten Vorlagen */
type L = [number, string[], string];
type N = [string, number, number, number];
export const C = (label: string, outcome: string, effects: string[] = [], o: { l?: L[]; n?: N[]; m?: [string, string, number] } = {}): Choice => ({
  label, outcome, effects, later: (o.l ?? []).map(([days, e, text]) => ({ days, effects: e, text })), next: (o.n ?? []).map(([nid, a, b, chance]) => ({ id: nid, days: [a, b], chance })), memory: o.m && { who: o.m[0], text: o.m[1], sentiment: o.m[2] },
});
export const E = (tid: string, title: string, category: string, cast: Template["cast"], conditions: string[], background: string, text: string, choices: Choice[], o: Partial<Pick<Template, "weight" | "cooldownDays" | "chainOnly" | "rare" | "days">> = {}): Omit<Template, "mode"> => ({
  id: tid, title, category, cast, conditions, background, text, choices, weight: o.weight ?? 1, cooldownDays: o.cooldownDays ?? 400, chainOnly: o.chainOnly ?? false, rare: o.rare ?? false, days: o.days ?? 10,
});
