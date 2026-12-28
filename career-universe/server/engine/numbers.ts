import { z } from "zod";
import { diffDays } from "../../shared/dates.ts";
import type { Row } from "../db/store.ts";
import { type Ctx, UserError } from "./context.ts";
import { addAward } from "./season.ts";

const n = (max: number) => z.number().int().min(0).max(max);
/** Die Zahlen, die EA FC am Saisonende selbst zeigt. */
export const numbersSchema = z.object({
  /** Ohne Angabe die laufende Saison. EA FC zeigt die Summen oft erst, wenn sie hier schon abgeschlossen ist. */
  season: z.string().max(20).nullish(),
  apps: n(120), goals: n(200), assists: n(200), wins: n(120), draws: n(120), losses: n(120), yellow: n(60), red: n(20).default(0), motm: n(120).default(0), rating: z.number().min(0).max(10).nullish(),
  parts: z.array(z.object({ competition: z.string().trim().min(2).max(80), apps: n(120), goals: n(200), top: z.boolean().default(false) })).max(8).default([]),
  totw: n(60).nullish(), potm: n(12).nullish(), market_value: n(400_000_000).nullish(), overall: z.number().int().min(40).max(99).nullish(),
});
export type Numbers = z.input<typeof numbersSchema>;
const bare = (s: string) => s.replace(/\s*\(\d+\s*[×x]\)/, "").trim().toLowerCase();
/** „Team of the Week (4×)“ wird zu „(10×)“, statt ein zweites Mal in der Vitrine zu stehen. */
function count(ctx: Ctx, s: Row, date: string, name: string, times: number | null | undefined) {
  if (!times) return;
  const full = times > 1 ? `${name} (${times}×)` : name, old = ctx.all("SELECT * FROM award WHERE career_id=? AND season_id=? AND kind='personal'", s.id).filter((a) => bare(a.name) === name.toLowerCase());
  if (!old.length) return void award(ctx, s, date, full);
  ctx.save("award", old[0]!.id, { name: full, date, note: null }); for (const a of old.slice(1)) ctx.store.run("DELETE FROM award WHERE id=?", a.id);
}
/** Eine Auszeichnung aus einer Saison, die lange vorbei ist, kommt nur in Vitrine und Chronik. Niemand meldet sie noch als Neuigkeit. */
function award(ctx: Ctx, s: Row, date: string, name: string, note?: string, loud = false) {
  if (diffDays(date, ctx.date) <= 21) return void addAward(ctx, { kind: "personal", name, note, date, season_id: s.id, quiet: !loud });
  const row = ctx.add("award", { season_id: s.id, kind: "personal", name, date, note }); ctx.chronicle("award", `Auszeichnung: ${name}`, note ?? `Saison ${s.label}`, { importance: 4, date, season_id: s.id, src: { type: "award", id: row.id } });
}
/**
 * Diese Zahlen gelten ab jetzt für alles, was bis heute gespielt ist. Die einzelnen Spiele bleiben stehen, zählen aber nicht noch einmal.
 * Was danach kommt, etwa ein Nachholspiel, wird wieder normal dazugezählt.
 */
export function seasonNumbers(ctx: Ctx, i: z.output<typeof numbersSchema>) {
  const s = i.season ? ctx.one("SELECT * FROM season WHERE career_id=? AND label=?", i.season) : ctx.season; if (!s) throw new UserError(`Die Saison ${i.season} gibt es hier nicht.`);
  const now = s.id === ctx.season.id, date: string = now ? ctx.date : s.end_date, club = (now ? ctx.club()?.name : ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", s.club_id)?.name) as string | undefined; if (!club) throw new UserError("Ohne Verein gibt es keine Saisonzahlen.");
  if (i.wins + i.draws + i.losses !== i.apps) throw new UserError(`Siege, Unentschieden und Niederlagen ergeben zusammen ${i.wins + i.draws + i.losses}, du hast aber ${i.apps} Einsätze angegeben.`);
  const sum = (k: "apps" | "goals") => i.parts.reduce((a, x) => a + x[k], 0);
  if (sum("apps") > i.apps || sum("goals") > i.goals) throw new UserError("In den Wettbewerben stehen mehr Einsätze oder Tore als insgesamt.");
  if (new Set(i.parts.map((x) => x.competition.toLowerCase())).size !== i.parts.length) throw new UserError("Ein Wettbewerb steht doppelt da.");
  ctx.store.run("DELETE FROM baseline_stat WHERE career_id=? AND season_label=? AND club_name=?", ctx.id, s.label, club);
  ctx.add("baseline_stat", { season_label: s.label, club_name: club, competition: "Alle Pflichtspiele", apps: i.apps, goals: i.goals, assists: i.assists, minutes: 0, rating: i.rating, wins: i.wins, draws: i.draws, losses: i.losses, yellow: i.yellow, red: i.red, motm: i.motm, until: date, parts: i.parts.map(({ top: _t, ...x }) => x) });
  const mine = ctx.all("SELECT name FROM award WHERE career_id=? AND season_id=? AND kind='personal'", s.id).map((a) => a.name.toLowerCase()); let first = true;
  // Die wichtigste Kanone macht die Runde. Drei Mal dieselbe Meldung am selben Tag liest niemand gern.
  for (const x of i.parts.filter((y) => y.top)) {
    const name = `Torschützenkönig ${x.competition.replace(/^UEFA (?!Super)/, "")}`; if (mine.includes(name.toLowerCase())) continue;
    award(ctx, s, date, name, `${x.goals} Tore in ${x.apps} Einsätzen`, first); first = false;
  }
  count(ctx, s, date, "Team of the Week", i.totw); count(ctx, s, date, "Spieler des Monats", i.potm);
  return { apps: i.apps };
}
