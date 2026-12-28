import type { Row } from "../db/store.ts";
import { addDays, diffDays, fmtDate } from "../../shared/dates.ts";
import { weight } from "../../shared/rounds.ts";
import { LATE_FIXTURE } from "../data/plan.ts";
import { deliver } from "./chat.ts";
import type { Ctx } from "./context.ts";
import { fill } from "./fmt.ts";
import { finalBuzz } from "./honours.ts";
import { hurtNow, hurtOn } from "./injury.ts";
import { clearClashes, inMood, near } from "./outings.ts";
import { dayName, dayWord } from "./schedule.ts";
import { inCity } from "./travel.ts";
import { fresh, voiceOf } from "./voices.ts";

const FULL = "SELECT m.*, c.name comp, c.type comp_type FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=?";
export const stageOf = (m: Row) => [m.comp, m.round].filter(Boolean).join(", ");
/** Für Claude: Ist heute, morgen oder übermorgen Spieltag? Steht bei jeder Rolle ganz oben. */
export function matchLine(ctx: Ctx): string {
  const me = ctx.self().name, where = (m: Row) => `${m.team === "national" ? "mit der Nationalmannschaft " : ""}${m.venue === "A" ? "auswärts bei" : m.venue === "H" ? "zu Hause gegen" : "gegen"} ${m.opponent}${inCity(m)} (${stageOf(m)})`;
  const done = ctx.one(`${FULL} AND m.status='played' AND m.date=? LIMIT 1`, ctx.date), m = ctx.one(`${FULL} AND m.status='planned' AND m.date>=? ORDER BY m.date LIMIT 1`, ctx.date), out: string[] = [];
  if (done) out.push(`HEUTE WAR SPIELTAG. Das Spiel ${where(done)} ist vorbei, es ging ${done.gf}:${done.ga} aus.${ctx.isPlayer && !done.minutes ? ` ${me} war nicht dabei.` : ""}`);
  if (!m) return [...out, done ? "" : "Heute ist kein Spiel eingetragen.", "Wann das nächste Spiel ist, steht noch nicht fest. Nenne keins."].filter(Boolean).join(" ");
  const n = diffDays(ctx.date, m.date), big = weight(m.comp, m.comp_type, m.round) >= 2 ? " Ein großes Spiel, das wissen alle." : "";
  if (hurtOn(ctx, m.date)) return [...out, `${n === 0 ? "HEUTE spielt" : n === 1 ? "MORGEN spielt" : `Am ${dayName(m.date)}, ${fmtDate(m.date)}, spielt`} die Mannschaft ${where(m)}, aber ohne ${me} wegen der Verletzung.${n === 0 ? " Es ist noch nicht gespielt, das Ergebnis kennt keiner." : ""}`].join(" ");
  if (n === 0) out.push(`HEUTE IST SPIELTAG. ${me} spielt heute ${where(m)}. Es ist noch nicht gespielt, das Ergebnis kennt keiner.${big}`);
  else if (n === 1) out.push(`MORGEN IST SPIELTAG. ${me} spielt morgen ${where(m)}. Heute ist ${m.venue === "A" || m.team === "national" ? "Abschlusstraining und Abreise" : "Abschlusstraining"}.${big}`);
  else out.push(`${done ? "" : "Heute ist kein Spiel. "}Das nächste ist ${n < 7 ? `${dayWord(ctx.date, m.date)} (${n < 3 ? `${dayName(m.date)}, ` : ""}${fmtDate(m.date)})` : `am ${dayName(m.date)}, ${fmtDate(m.date)}`}: ${where(m)}.${big}`);
  if (n < 2) out.push("Du weißt das. Schlag nichts vor, was nicht dazu passt, und frag nicht, wann gespielt wird.");
  return out.join(" ");
}
/** Für Claude: Verletzung in einer Zeile, damit niemand vom Training oder vom Duschen redet. */
export function hurtLine(ctx: Ctx): string {
  const h = hurtNow(ctx), me = ctx.self().name; if (!h) return "";
  return `VERLETZT: ${h.name}, seit ${fmtDate(h.since)}. ${me} fällt bis zum ${fmtDate(h.until)} aus, spielt und trainiert nicht und macht nur Reha. Das weißt du längst. Tu nie so, als käme ${me} gerade vom Training oder aus einem Spiel, wünsch kein gutes Spiel, sag nichts vom Duschen und frag nicht, warum ${me} nicht gespielt hat. Reite auch nicht ständig darauf herum. Einzelheiten zur Verletzung, die hier nicht stehen, kennst du nicht.`;
}
/** Ein Spiel wurde kurzfristig eingetragen: Alle, die es angeht, wissen es sofort und nicht erst am nächsten Tag. */
export function fixtureNews(ctx: Ctx, ids: string[]) {
  if (ctx.isPlayer || ctx.club()) finalBuzz(ctx, true); // Ein Endspiel spricht sich schon Tage vorher herum.
  const l = ids.map((id) => ctx.one(`${FULL} AND m.id=?`, id)).filter((m): m is Row => !!m && m.status === "planned" && m.date >= ctx.date && m.date <= addDays(ctx.date, 3)).sort((a, b) => a.date.localeCompare(b.date)), m = l[0];
  if (!m) return;
  clearClashes(ctx);
  if (hurtOn(ctx, m.date)) return; // Du fehlst ohnehin, da überrascht das Spiel niemanden.
  const n = diffDays(ctx.date, m.date); if (n > 1 || !ctx.isPlayer) return; // Ab übermorgen denken morgen früh ohnehin alle dran.
  const src = { type: "fixture", id: m.id }, told = (id: string) => ctx.one("SELECT id FROM message WHERE career_id=? AND person_id=? AND direction='in' AND date=? AND instr(text, ?)>0", id, ctx.date, m.opponent);
  const close = ctx.people("family", "friend").filter((p) => inMood(p)).sort((a, b) => Number(voiceOf(b) === "partner") - Number(voiceOf(a) === "partner") || (b.sympathy ?? 0) - (a.sympathy ?? 0))[0], coach = ctx.person(m.team === "national" ? "national_coach" : "coach");
  const key = n === 0 ? "today" : m.venue === "A" || m.team === "national" ? "away" : "home";
  for (const p of [close, coach]) {
    if (!p || told(p.id)) continue;
    const role = p === coach ? "coach" : near(p), pool = LATE_FIXTURE[role]?.[key]; if (!pool) continue;
    const t = fresh(ctx, p, pool.map((x) => x.t), ctx.rng("late", p.id, m.id)), x = pool.find((y) => y.t === t)!, say = (s: string) => fill(s, { opp: m.opponent });
    deliver(ctx, p, say(x.t), { src, options: [{ id: "a", label: say(x.a[0]), effects: ["sympathy.p+1"], reply: say(x.a[1]) }, { id: "b", label: say(x.b[0]), effects: ["sympathy.p+1"], reply: say(x.b[1]) }] });
  }
}
