import { addDays, diffDays, weekday } from "./dates.ts";
import { split, weight } from "./rounds.ts";
/** Der Alltag zwischen den Spielen. EA FC verrät keinen Trainingsplan, deshalb wird er aus den eingetragenen Spielen abgeleitet. */
export type DayKind = "match" | "travel" | "final" | "recovery" | "training" | "double" | "free" | "vacation" | "rehab" | "trip";
export interface Day { date: string; kind: DayKind; label: string; time?: string; opp?: string; away?: boolean; national?: boolean; dest?: string; played?: boolean; stage?: string; round?: string; big?: boolean; /** Spieltag, an dem du verletzt fehlst. */ missed?: boolean; vs?: string }
/** Zeitraum, in dem jemand ausfällt: vom ersten Tag bis zum Tag der Rückkehr, der schon wieder zählt. */
export interface Out { from: string; until: string }
export const outOn = <T extends Out>(l: T[] | undefined, date: string): T | undefined => l?.find((x) => x.from <= date && date < x.until);
interface Game { date: string; opponent: string; venue: string; team?: string; status?: string; minutes?: number | null; comp?: string; type?: string; round?: string | null }
export interface PlanInput { matches: Game[]; trips?: { start_date: string; end_date: string; dest: string }[]; hurt?: Out[]; club: boolean }
/** Baut n Tage ab from. Die Spiele müssen auch die zwei Wochen davor und danach enthalten. */
export function planDays(from: string, n: number, i: PlanInput): Day[] {
  const missed = (m: Game) => !!outOn(i.hurt, m.date) && !m.minutes, games = new Map(i.matches.map((m) => [m.date, m])), away = (m: Game) => m.venue === "A" || m.team === "national", near = (d: string, k: number) => games.get(addDays(d, k));
  return Array.from({ length: n }, (_, k): Day => {
    const date = addDays(from, k), trip = i.trips?.find((t) => t.start_date <= date && t.end_date >= date), m = games.get(date), next = near(date, 1), prev = near(date, -1), base = { date }, about = (x: Game) => ({ stage: [x.comp, x.round].filter(Boolean).join(", ") || undefined, round: x.round ? split(x.round).name : undefined, big: weight(x.comp ?? "", x.type ?? "", x.round) >= 2 });
    if (m && !missed(m)) return { ...base, ...about(m), kind: "match", label: `Spiel ${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}`, opp: m.opponent, away: away(m), national: m.team === "national", played: m.status === "played" };
    if (trip) return { ...base, kind: "trip", label: `Reise nach ${trip.dest}`, dest: trip.dest };
    if (outOn(i.hurt, date)) return { ...base, kind: "rehab", label: "Reha", time: "10:00", ...(m ? { missed: true, opp: m.opponent, vs: `${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}`, played: m.status === "played" } : {}) };
    if (next) return away(next) ? { ...base, ...about(next), kind: "travel", label: "Abschlusstraining und Abreise", time: "11:00", opp: next.opponent, away: true, national: next.team === "national" } : { ...base, ...about(next), kind: "final", label: "Abschlusstraining", time: "16:00", opp: next.opponent };
    if (!i.club) return { ...base, kind: "training", label: "Einzeltraining", time: "10:00" };
    if (prev && !missed(prev)) return { ...base, kind: "recovery", label: "Auslaufen", time: "10:30", opp: prev.opponent };
    const month = +date.slice(5, 7), day = +date.slice(8), quiet = !Array.from({ length: 21 }, (_, x) => near(date, x - 10)).some(Boolean);
    if (quiet && ((month === 6 && day > 5) || (month === 7 && day < 6) || (month === 12 && day > 22))) return { ...base, kind: "vacation", label: "Urlaub" };
    if (near(date, -2) && !near(date, 2)) return { ...base, kind: "free", label: "Trainingsfrei" };
    if (weekday(date) === 7) return { ...base, kind: "free", label: "Trainingsfrei" };
    if (weekday(date) === 2 && !near(date, 2)) return { ...base, kind: "double", label: "Zwei Einheiten", time: "10:00 und 15:30" };
    return { ...base, kind: "training", label: "Training", time: "10:00" };
  });
}
export const works = (k: DayKind) => ["training", "double", "final", "travel", "recovery", "rehab"].includes(k);
interface Thing { id: string; kind: string; days?: number; tired?: boolean }
const WHOLE = ["ausflug", "freizeitpark"];
/** Was verletzt keine gute Idee ist. */
const ACTIVE: Record<string, string> = { bowling: "Geht verletzt nicht, erst wieder fit werden", kart: "Geht verletzt nicht, erst wieder fit werden", freizeitpark: "Geht verletzt nicht, erst wieder fit werden" };
/** Warum etwas an diesem Tag nicht geht. Leer heißt: passt. */
export function blockedBy(day: Day | undefined, o: Thing): string {
  if (!day || (o.days ?? 1) > 1) return "";
  if (day.kind === "trip") return `Da bist du in ${day.dest}`;
  if (day.kind === "match" && day.away) return `Da spielst du ${day.national ? "mit der Nationalmannschaft" : "auswärts"} gegen ${day.opp}`;
  if (day.kind === "travel") return `Da reist du zum Spiel gegen ${day.opp}`;
  if (day.kind === "match" && !day.played && !["essen", "zuhause"].includes(o.kind) && o.id !== "spazieren") return `Da spielst du gegen ${day.opp}`;
  if (o.tired && day.kind === "final") return `Am nächsten Tag spielst du gegen ${day.opp}`;
  if (day.kind === "rehab" && ACTIVE[o.id]) return ACTIVE[o.id]!;
  if (WHOLE.includes(o.id) && works(day.kind)) return `Dauert den ganzen Tag, da hast du ${day.kind === "rehab" ? "Reha" : "Training"}`;
  return "";
}
/** who: „dich“, wenn du angesprochen bist, sonst der Name. */
export const dayText = (d: Day, who = "dich") => `${d.label}${d.time ? `, ${d.time} Uhr` : ""}${d.missed ? `. Spiel ${d.vs} ohne ${who}` : ""}`;
/** Einheiten, die in einem Zeitraum ausfallen. */
export const missedTraining = (days: Day[]) => days.reduce((s, d) => s + (d.kind === "double" ? 2 : ["training", "final", "travel", "recovery"].includes(d.kind) ? 1 : 0), 0);
export const within = (days: Day[], a: string, b: string) => days.filter((d) => d.date >= a && d.date <= b);
/** Welchen Tag meint jemand mit „morgen“, „am Freitag“ oder „am Wochenende“? Ohne Angabe: heute. */
export function dayMeant(text: string, today: string): string {
  const t = text.toLowerCase(), names = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
  if (/übermorgen/.test(t)) return addDays(today, 2);
  if (/(^|[^a-zäöü])morgen(?![a-zäöü])/.test(t) && !/guten morgen/.test(t)) return addDays(today, 1);
  const i = names.findIndex((n) => t.includes(n)), wd = i >= 0 ? i + 1 : /wochenende/.test(t) ? 6 : 0;
  if (!wd) return today;
  const n = (wd - weekday(today) + 7) % 7;
  return addDays(today, i >= 0 && n === 0 && !/heute/.test(t) ? 7 : wd === 6 && i < 0 && weekday(today) === 7 ? 0 : n);
}
