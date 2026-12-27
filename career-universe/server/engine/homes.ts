import type { Row } from "../db/store.ts";
import type { Ctx } from "./context.ts";
import { addDays } from "../../shared/dates.ts";
import { isPrivate, voiceOf } from "./voices.ts";

/** Vereine, deren Name die Stadt nicht verrät. */
const CITY: [RegExp, string][] = [[/hertha/i, "berlin"], [/schalke/i, "gelsenkirchen"], [/hamburger|st\. pauli/i, "hamburg"], [/hoffenheim/i, "sinsheim"], [/juventus/i, "turin"], [/\binter\b|\bmilan\b|internazionale/i, "mailand"], [/\broma\b|lazio/i, "rom"], [/napoli/i, "neapel"], [/fiorentina/i, "florenz"], [/arsenal|chelsea|tottenham|west ham|fulham|crystal palace|brentford|queens park|millwall/i, "london"], [/aston villa/i, "birmingham"], [/everton/i, "liverpool"], [/espanyol/i, "barcelona"], [/rayo|getafe|atl[eé]tico madrid/i, "madrid"], [/betis/i, "sevilla"], [/benfica|sporting cp/i, "lissabon"], [/ajax/i, "amsterdam"], [/feyenoord/i, "rotterdam"], [/psv/i, "eindhoven"], [/galatasaray|fenerbah|be[sş]ikta/i, "istanbul"], [/rapid|austria wien/i, "wien"], [/lyonnais/i, "lyon"]];
/** „Musterhude und Beispielstadt“ sind zwei Orte. */
export const places = (t?: string | null) => String(t ?? "").split(/\s*(?:,|;|\/|&|\bund\b)\s*/i).map((x) => x.trim()).filter(Boolean);
/** Liegt einer der Orte dort, wo der Verein spielt? */
export function sameCity(place: string, club?: string | null): boolean {
  if (!club) return false; const c = `${club} ${CITY.filter(([re]) => re.test(club)).map(([, x]) => x).join(" ")}`.toLowerCase().split(/[^\p{L}]+/u);
  return places(place).some((p) => p.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 2 && !["bad", "der", "den", "die", "bei", "von", "vom", "main", "sankt"].includes(w) && c.includes(w)));
}
export const origin = (ctx: Ctx): string => ctx.career.settings?.home ?? "";
/** Bei mehreren Orten hat jede Person einen festen davon, die Eltern den zuerst genannten. */
const settle = (ctx: Ctx, p: Row, t: string) => { const l = places(t); return l.length < 2 ? t : voiceOf(p) === "parent" ? l[0]! : ctx.rng("home", p.id).pick(l); };
/** Wo jemand aus dem privaten Umfeld wohnt: eigene Angabe, sonst deine Heimat. Wer mit dir zusammen ist, lebt ohne Angabe bei dir. Leer heißt: nicht bekannt. */
export const homeOf = (ctx: Ctx, p: Row): string => (!isPrivate(voiceOf(p)) ? "" : p.home || (voiceOf(p) === "partner" ? "" : settle(ctx, p, origin(ctx))));
/** Zwei Tage Heimatbesuch: Dann sind alle dort wieder um die Ecke. */
export const visiting = (ctx: Ctx) => !!ctx.one("SELECT id FROM appointment WHERE career_id=? AND plan='heimat' AND status='done' AND date>=? AND date<=?", addDays(ctx.date, -1), ctx.date);
/** Ort, wenn die Person nicht dort wohnt, wo du gerade lebst. Ohne Verein lebst du in der Heimat. */
export function farFrom(ctx: Ctx, p: Row): string {
  const h = homeOf(ctx, p), club = ctx.club()?.name; if (!h || sameCity(p.home || origin(ctx), club) || (!club && (!origin(ctx) || places(h).some((x) => places(origin(ctx)).includes(x)))) || (visiting(ctx) && !p.home)) return "";
  return h;
}
/** Lebst du selbst gerade woanders als da, wo du herkommst? */
export const abroad = (ctx: Ctx): string => { const h = origin(ctx), club = ctx.club()?.name; return h && club && !sameCity(h, club) ? h : ""; };
/** Für Claude: wer wo wohnt und was das für den Chat heißt. */
export function homeLines(ctx: Ctx, p: Row): string[] {
  if (!isPrivate(voiceOf(p))) return []; const me = ctx.self().name, h = origin(ctx), away = abroad(ctx), far = farFrom(ctx, p), mine = homeOf(ctx, p), notes = String(ctx.career.settings?.notes ?? "").trim(), l: string[] = [];
  if (h) l.push(`${me} ist in ${h} groß geworden${away ? ` und lebt jetzt dort, wo der Verein spielt (${ctx.club()!.name}), also nicht in ${h}` : ""}. Familie und Freunde wohnen noch dort, wenn hier nichts anderes steht.`);
  if (away && visiting(ctx)) l.push(`Gerade ist ${me} für zwei Tage zu Besuch in ${h}.`);
  if (far) l.push(`Du wohnst in ${mine}, ${me} nicht. Ihr seht euch nur, wenn einer von euch die Reise macht. Also kein „komm kurz rum“, kein „bin gleich da“, kein „holst du mich ab“. Ein Treffen muss man vorher ausmachen. Ihr telefoniert, schreibt, und Spiele schaust du meistens im Fernsehen. Von deinem Alltag dort darfst du erzählen.`);
  else if (away && visiting(ctx) && !p.home && voiceOf(p) !== "partner") l.push(`Du wohnst in ${mine}.`);
  else if (voiceOf(p) === "partner" && !p.home) l.push(`Ihr wohnt zusammen${away ? `, nicht in ${h}. Dorthin fahrt ihr zu Besuch` : ""}.`);
  else if (mine) l.push(`Du wohnst in ${mine}, ganz in der Nähe von ${me}.`);
  if (notes) l.push(`Das hat ${me} selbst aufgeschrieben. Es stimmt und geht allem anderen vor, auch dem Verlauf: ${notes.replace(/\s*\n+\s*/g, " ")}`);
  return l;
}
/** Gestrichene Erfindungen aus älteren Nachrichten. Claude soll sie nicht wieder aufgreifen. */
const RETIRED = /\bmoped|\byamaha/i;
export const withoutRetired = <T extends Row>(l: T[]): T[] => { let day = ""; return l.filter((m) => { if (RETIRED.test(m.text)) day = m.date; return m.date !== day; }); };
