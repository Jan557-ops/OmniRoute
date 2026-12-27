import { addDays, diffDays, fmtDate, weekday } from "../../shared/dates.ts";
import { blockedBy, type Day, dayText, missedTraining, planDays, within, works } from "../../shared/schedule.ts";
import { COACH_AWAY, type PlanMood } from "../data/plan.ts";
import { destOf } from "../data/web.ts";
import { deliver } from "./chat.ts";
import type { Ctx, Source } from "./context.ts";
import { fill } from "./fmt.ts";
import { fitFor, hurtSpans } from "./injury.ts";
import { fresh } from "./voices.ts";

/** Dein Terminplan ab einem Tag: eingetragene Spiele, Reisen und Verletzung sind echt, das Training dazwischen ist daraus abgeleitet. */
export function schedule(ctx: Ctx, from: string, n: number): Day[] {
  const a = addDays(from, -16), b = addDays(from, n + 16);
  return planDays(from, n, {
    matches: ctx.all("SELECT m.date, m.opponent, m.venue, m.team, m.status, m.round, m.minutes, c.name comp, c.type type FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.date>=? AND m.date<=? ORDER BY m.date", a, b) as any[], club: !!ctx.club(), hurt: hurtSpans(ctx),
    trips: ctx.all("SELECT start_date, end_date, dest FROM trip WHERE career_id=? AND status IN ('booked','away') AND end_date>=? AND start_date<=?", a, b).map((t) => ({ start_date: t.start_date, end_date: t.end_date, dest: destOf(t.dest)?.name ?? "" })),
  });
}
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
export const dayName = (d: string) => DAYS[weekday(d) - 1]!;
export const dayWord = (today: string, d: string) => { const n = diffDays(today, d); return n === 0 ? "heute" : n === 1 ? "morgen" : n === 2 ? "übermorgen" : n < 7 ? `am ${dayName(d)}` : `am ${fmtDate(d).slice(0, 6)}`; };
/** Der nächste Tag, an dem eine Unternehmung passt. */
export const nextFit = (days: Day[], after: string, thing: { id: string; kind: string }) => days.find((d) => d.date > after && !blockedBy(d, thing) && d.kind !== "final" && d.kind !== "double");
export const nextFree = (days: Day[], after: string) => days.find((d) => d.date > after && diffDays(after, d.date) < 7 && (d.kind === "free" || d.kind === "vacation"));
/** Drei oder mehr Spiele rund um diesen Tag: Es geht Schlag auf Schlag. */
export const crowded = (ctx: Ctx) => fitFor(ctx, ctx.all("SELECT date FROM match WHERE career_id=? AND date>=? AND date<=?", addDays(ctx.date, -3), addDays(ctx.date, 5))).length >= 3;
export const moodOf = (d: Day): PlanMood | undefined => (d.missed ? "watch" : d.kind === "match" ? (d.away ? "away" : "home") : d.kind === "trip" ? undefined : d.kind);
/** Für Claude: die nächsten Tage in einer Zeile. */
export function planLine(ctx: Ctx, me: string): string {
  const l = schedule(ctx, ctx.date, 8);
  return `Terminplan von ${me} (kennst du): ${l.map((d) => `${dayWord(ctx.date, d.date)} ${d.played && !d.missed ? `${d.label} (schon gespielt)` : dayText(d, me)}${d.kind === "match" && d.stage && !d.played ? ` (${d.stage})` : ""}`).join("; ")}.`;
}
/** Wer mehrere Einheiten verpasst, hört das vom Trainer. */
export function skipTraining(ctx: Ctx, start: string, end: string, src?: Source) { const coach = ctx.isPlayer ? ctx.person("coach") : undefined; if (coach) tellCoach(ctx, coach, missedOn(ctx, start, end), src); }
export const missedOn = (ctx: Ctx, start: string, end: string) => { const l = planDays(start, diffDays(start, end) + 1, { matches: ctx.all("SELECT date, opponent, venue, team, minutes FROM match WHERE career_id=? AND date>=? AND date<=?", addDays(start, -16), addDays(end, 16)) as any[], club: !!ctx.club(), hurt: hurtSpans(ctx) }); return missedTraining(within(l, start, end)); };
const NUM = ["", "einer Einheit", "zwei Einheiten", "drei Einheiten", "vier Einheiten", "fünf Einheiten", "sechs Einheiten", "sieben Einheiten"];
function tellCoach(ctx: Ctx, coach: Record<string, any>, n: number, src?: Source) {
  if (n < 2) return;
  const bad = n > 3, rng = ctx.rng("leave", coach.id, ctx.date);
  deliver(ctx, coach, fill(fresh(ctx, coach, COACH_AWAY[bad ? "bad" : "ok"], rng), { n: NUM[n] ?? `${n} Einheiten` }), { src, options: [{ id: "a", label: "Ich trainiere dort weiter", effects: ["respect.p+1"], reply: "Das seh ich dann an deinen Werten." }, { id: "b", label: "Ich brauch die Pause gerade", effects: bad ? [] : ["trust.p+1"], reply: bad ? "Dann komm mit frischem Kopf zurück." : "Versteh ich. Nimm sie dir." }] });
  ctx.relate(coach.id, "trust", bad ? -4 : -1, "Verpasste Trainingseinheiten", src);
}
export { blockedBy, dayText, works };
