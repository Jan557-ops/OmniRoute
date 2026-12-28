import { z } from "zod";
import { COMPETITION_TYPES } from "../../shared/constants.ts";
import { fmtDate, isIsoDate } from "../../shared/dates.ts";
import { split } from "../../shared/rounds.ts";
import type { Row } from "../db/store.ts";
import { deliver } from "./chat.ts";
import { type Ctx, revertSource, UserError } from "./context.ts";
import { fixtureNews } from "./fixtures.ts";
import { fill, list } from "./fmt.ts";
import { inMood } from "./outings.ts";
import { competitionId, planMatch, resetMatch } from "./matches.ts";
import { publish } from "./media.ts";
import { fresh, voiceOf } from "./voices.ts";

/** Ein Gegner aus der Auslosung. Ohne Datum steht nur der Gegner fest, das Spiel kommt in den Plan, sobald der Termin da ist. */
export interface DrawItem { opponent: string; venue: "H" | "A" | "N"; round: string | null; date: string | null; match_id: string | null; city: string | null }
const day = z.string().refine(isIsoDate, "Ungültiges Datum");
export const drawSchema = z.object({
  competition: z.string().trim().min(2, "Wettbewerb fehlt").max(80), competition_type: z.enum(COMPETITION_TYPES).optional(), round: z.string().trim().max(60).nullish(),
  items: z.array(z.object({ opponent: z.string().trim().min(2, "Gegner fehlt").max(80), venue: z.enum(["H", "A", "N"]), round: z.string().trim().max(60).nullish(), date: day.nullish(), city: z.string().trim().max(60).nullish() })).min(1, "Trag mindestens einen Gegner ein.").max(16),
});
type Input = z.output<typeof drawSchema>;
const plan = (ctx: Ctx, comp: string, x: { opponent: string; venue: string; round?: string | null; date: string; city?: string | null }, type?: string) => planMatch(ctx, { date: x.date, competition: comp, competition_type: type, opponent: x.opponent, venue: x.venue, team: "club", round: x.round, derby: false, ...(x.city ? { city: x.city } : {}) }).id as string;

/** Speichert die Auslosung und plant alle Spiele, die schon ein Datum haben. Zu sehen ist sie erst als Ziehung. */
export function addDraw(ctx: Ctx, i: Input): string {
  const twice = i.items.find((x, n) => i.items.some((y, k) => k < n && y.opponent.toLowerCase() === x.opponent.toLowerCase() && y.venue === x.venue && (y.round ?? "") === (x.round ?? ""))); if (twice) throw new UserError(`${twice.opponent} steht doppelt drin.`);
  const comp = ctx.get("competition", competitionId(ctx, i.competition, i.competition_type), "Wettbewerb").name as string;
  const items: DrawItem[] = i.items.map((x) => {
    const round = x.round || i.round || null, old = x.date ? ctx.one("SELECT m.id FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.date=? AND m.opponent=? COLLATE NOCASE AND c.name=?", x.date, x.opponent, comp) : undefined;
    return { opponent: x.opponent, venue: x.venue, round, date: x.date ?? null, city: x.city || null, match_id: x.date ? (old?.id ?? plan(ctx, comp, { ...x, round, date: x.date }, i.competition_type)) : null };
  });
  return ctx.add("draw", { competition: comp, round: i.round || null, date: ctx.date, items, seen: 0 }).id;
}
export function dateDraw(ctx: Ctx, i: { id: string; index: number; date: string }) {
  const d = ctx.get("draw", i.id, "Auslosung"), l = d.items as DrawItem[], x = l[i.index]; if (!x) throw new UserError("Dieses Spiel gibt es in der Auslosung nicht."); if (x.match_id && ctx.one("SELECT id FROM match WHERE career_id=? AND id=?", x.match_id)) throw new UserError("Der Termin steht schon. Ändern kannst du ihn im Spielplan.");
  const id = plan(ctx, d.competition, { ...x, date: i.date }); ctx.save("draw", d.id, { items: l.map((y, n) => (n === i.index ? { ...y, date: i.date, match_id: id } : y)) }); fixtureNews(ctx, [id]);
}

const HEAD = ["{comp}: Das sind die Gegner von {club}", "{club} kennt die Gegner in der {comp}", "Auslosung {comp}: {club} trifft unter anderem auf {top}", "Los-Abend in der {comp}: {top} wartet auf {club}"];
const ONE = ["{comp}: {club} trifft im {round} auf {top}", "{round}: {club} bekommt es mit {top} zu tun", "Das Los sagt {top}: So geht es für {club} weiter"];
const TALK: Record<"friend" | "family" | "partner", { many: string[]; one: string[] }> = {
  friend: { many: ["Auslosung gesehen?? {top} 😳", "Bruder {top}, das wird wild", "Hab die Auslosung im Stream geguckt, {top} nehm ich mir frei"], one: ["{top} also. Schafft ihr", "Ihr habt {top} gezogen, ich brauch Karten 😂", "{top}. Gutes Los oder schlechtes Los, was sagst du"] },
  family: { many: ["Wir haben die Auslosung geschaut. {top}, aufregend!", "Na, zufrieden mit den Gegnern? {top} ist ja ein Kracher."], one: ["{top} also. Wir drücken die Daumen.", "Haben gerade gehört, dass es gegen {top} geht. Toll!"] },
  partner: { many: ["ok {top} klingt nach viel Reisen für dich 🙈", "hab die Auslosung mitgeguckt, bei {top} komm ich mit ja?", "{top}… ich bin jetzt schon nervös"], one: ["{top} also 👀 du machst das", "hab grad gesehen ihr spielt gegen {top}, wie findest dus"] },
};
/** Nach der Ziehung wissen es alle. Vorher verrät nichts die Gegner. */
export function seeDraw(ctx: Ctx, id: string) {
  const d = ctx.get("draw", id, "Auslosung"); if (d.seen) return; ctx.save("draw", d.id, { seen: 1 });
  const l = d.items as DrawItem[], names = [...new Set(l.map((x) => x.opponent))], club = ctx.club()?.name ?? "die Mannschaft", level = (n: string) => ctx.one("SELECT level FROM club WHERE career_id=? AND name=? COLLATE NOCASE", n)?.level ?? 0, top = [...names].sort((a, b) => level(b) - level(a))[0]!, one = names.length === 1, src = { type: "draw", id: d.id }, rng = ctx.rng("draw", d.id);
  const vars = { comp: d.competition, club, top, round: split(d.round).name || d.competition }, say = (x: DrawItem) => `${x.opponent}${x.venue === "A" ? " auswärts" : x.venue === "H" ? " zu Hause" : ""}${x.date ? ` (${fmtDate(x.date)})` : ""}`;
  publish(ctx, { category: "Verein", headline: fill(rng.pick(one ? ONE : HEAD), vars), body: `${one ? "Das Los ist gefallen" : "Die Gegner stehen fest"}: ${list(l.map(say))}.${l.some((x) => !x.date) ? " Einige Termine folgen noch." : ""}`, info: "confirmed", importance: 2, src, persons: [ctx.self().id] });
  if (!ctx.isPlayer) return;
  const p = ctx.people("family", "friend").filter((x) => inMood(x) && (x.sympathy ?? 50) >= 30).sort((a, b) => (b.sympathy ?? 0) - (a.sympathy ?? 0)), who = p.length ? rng.pick(p.slice(0, 3)) : null;
  if (who) { const v = voiceOf(who), pool = TALK[v === "partner" ? "partner" : who.role === "friend" ? "friend" : "family"][one ? "one" : "many"]; deliver(ctx, who, fresh(ctx, who, pool.map((t) => fill(t, vars)), rng), { src }); }
}
/** Löscht die Ziehung, auf Wunsch samt der Spiele daraus, die noch nicht gespielt sind. */
export function dropDraw(ctx: Ctx, id: string, games: boolean) {
  const d = ctx.get("draw", id, "Auslosung"); revertSource(ctx, "draw", d.id);
  if (games) for (const x of d.items as DrawItem[]) if (x.match_id && ctx.one("SELECT id FROM match WHERE career_id=? AND id=? AND status='planned'", x.match_id)) resetMatch(ctx, x.match_id, false);
  ctx.store.run("DELETE FROM draw WHERE id=?", d.id);
}
export const drawsOf = (ctx: Ctx, only?: "open"): Row[] => ctx.all(`SELECT * FROM draw WHERE career_id=? ${only ? "AND seen=0" : ""} ORDER BY date DESC, rowid DESC`);
