import { z } from "zod";
import { split } from "../../shared/rounds.ts";
import { diffDays } from "../../shared/dates.ts";
import { km, type Spot } from "../../shared/geo.ts";
import { GROUNDS } from "../data/atlas.ts";
import { LEAGUES } from "../data/clubs.ts";
import { FAR_CLUBS, FINALS, HOSTS } from "../data/grounds.ts";
import { DESTS } from "../data/web.ts";
import type { Row } from "../db/store.ts";
import { type Ctx, UserError } from "./context.ts";
import { townOf } from "./places.ts";

/** Wo ein Spiel stattfindet. guess heißt: Die Stadt hat sich jemand ausgesucht, sie stand nicht fest. */
export interface Place extends Spot { city: string; land?: string; stadium?: string; guess?: boolean }

const plain = (s: string) => s.toLowerCase().replaceAll("ß", "ss").replaceAll("ø", "o").normalize("NFD").replace(/[^a-z0-9]/g, "");
/** Vereinsname ohne die Kürzel, die jeder anders schreibt. */
const core = (s: string) => plain(s.replace(/\b(FC|AFC|CF|SC|AC|AS|SV|FK|SK|RC|SCO|OGC|SS|US|TSG|VfL|VfB|Club|Football)\b\.?/gi, " ")).replace(/s$/, "");
let clubs: { exact: Map<string, Place>; loose: Map<string, Place | null> } | null = null;
function index() {
  if (clubs) return clubs; const exact = new Map<string, Place>(), loose = new Map<string, Place | null>(), land = new Map(LEAGUES.flatMap((l) => l.clubs.trim().split("\n").map((c) => [c.split("|")[0]!.trim(), l.country] as const)));
  const put = (names: string[], p: Place) => { for (const n of names) { exact.set(plain(n), p); const c = core(n); if (c.length > 3) { const o = loose.get(c); loose.set(c, o === undefined || o === p ? p : null); } } };
  for (const [name, city, , lat, lon, stadium] of GROUNDS) put(name === "Athletic Club" ? [name, "Athletic Bilbao", "Atlético Bilbao"] : [name], { city: name === "AS Monaco" ? "Monaco" : city || name, land: name === "AS Monaco" ? "Monaco" : land.get(name), lat, lon, ...(stadium ? { stadium } : {}) });
  for (const [names, city, l, lat, lon, stadium] of FAR_CLUBS) put(names.split("="), { city, land: l, lat, lon, stadium });
  return (clubs = { exact, loose });
}
/** Heimstadion eines Vereins, auch wenn der Name etwas anders geschrieben ist. */
export function clubPlace(name?: string | null): Place | null { if (!name) return null; const i = index(); return i.exact.get(plain(name)) ?? i.loose.get(core(name)) ?? null; }
/** Eine Stadt, die der Nutzer nennt. */
export function cityPlace(name: string, near?: Spot): Place | null {
  const w = plain(name), h = HOSTS.find((x) => x[0].split("=").some((n) => plain(n) === w)); if (h) return { city: h[1], land: h[2], lat: h[3], lon: h[4], stadium: h[5] };
  const d = DESTS.find((x) => plain(x.name) === w); if (d) return { city: d.name, land: d.land, lat: d.lat, lon: d.lon };
  const c = clubPlace(name) ?? [...index().exact.values()].find((p) => plain(p.city) === w); if (c) return { city: c.city, land: c.land, lat: c.lat, lon: c.lon };
  const t = townOf(name, near); return t && plain(t.name) === w ? { city: t.name, lat: t.lat, lon: t.lon } : null;
}
export function placeFor(name: string, guess = false): Place { const p = cityPlace(name); if (!p) throw new UserError(`„${name}“ kenne ich nicht. Nimm die nächste größere Stadt.`); return { ...p, ...(guess ? { guess: true } : {}) }; }

const finalPlace = (m: Row): Place | null => { const y = +m.date.slice(0, 4), f = FINALS.find(([re, , year]) => re.test(m.comp) && (!year || year === y)); return f && (split(m.round).name === "Finale" || /supercup/i.test(m.comp)) ? cityPlace(f[1]) : null; };
export type Side = "H" | "A" | "N" | null;
/** Heim oder auswärts, wenn es nicht eingetragen ist: In der Liga gibt es jeden Gegner einmal zu Hause und einmal auswärts. */
function side(m: Row, all: Row[]): { venue: Side; deduced: boolean } {
  if (!m.venue_open) return { venue: m.venue, deduced: false };
  if (finalPlace(m)) return { venue: "N", deduced: false };
  const twin = m.comp_type === "league" ? all.filter((x) => x.id !== m.id && x.season_id === m.season_id && x.competition_id === m.competition_id && core(x.opponent) === core(m.opponent)) : [];
  return twin.length === 1 && !twin[0]!.venue_open && twin[0]!.venue !== "N" ? { venue: twin[0]!.venue === "H" ? "A" : "H", deduced: true } : { venue: null, deduced: false };
}
const base = (m: Row) => (m.team === "national" ? null : clubPlace(m.club_name));
function where(m: Row, v: Side): Place | null { return (m.place as Place | null) ?? (v === "H" ? base(m) : v === "A" ? clubPlace(m.opponent) : v === "N" ? finalPlace(m) : null); }
const GAMES = "SELECT m.*, c.name comp, c.type comp_type, cl.name club_name, s.label season FROM match m JOIN competition c ON c.id=m.competition_id JOIN season s ON s.id=m.season_id LEFT JOIN club cl ON cl.id=m.club_id WHERE m.career_id=?";
/** „in Tokio“, wenn ein Spiel nicht bei einem der beiden Vereine stattfindet. */
export const inCity = (m: Row): string => { const p = m.venue === "N" && !m.venue_open ? ((m.place as Place | null) ?? finalPlace(m)) : null; return p ? ` in ${p.city}` : ""; };
export const cityOf = (m: Row): string | null => (m.place as Place | null)?.city ?? (m.venue === "N" && !m.venue_open ? (finalPlace(m)?.city ?? null) : null);

export const cityNames = [...new Set(HOSTS.map((h) => h[1]))].sort((a, b) => a.localeCompare(b, "de"));
/** Weiter als das fliegt niemand zwischen zwei Testspielen nach Hause. */
const TOUR_KM = 2500, TOUR_DAYS = 8;
/** Alle Spiele mit Ort, Weg und Entfernung. Wer nicht gespielt hat, war auch nicht unterwegs. */
export function travelView(ctx: Ctx) {
  const all = ctx.all(`${GAMES} ORDER BY m.date, m.rowid`), home = clubPlace(ctx.club()?.name);
  const games = all.map((m) => {
    const s = side(m, all), p = where(m, s.venue), from = base(m) ?? home, been = m.date < ctx.date ? !(m.status === "played" && m.minutes === 0) : m.date === ctx.date && m.status === "played" && m.minutes !== 0, away = !!p && s.venue !== "H" && !!from && km(from, p) >= 1;
    return { m, place: p, from, been, away, venue: s.venue, deduced: s.deduced, far: p && from ? km(from, p) : 0, way: 0 };
  });
  // Weg: hin und zurück. Liegen zwei weite Spiele dicht beieinander, geht es von dort direkt weiter.
  const legs: { a: [number, number]; b: [number, number]; been: boolean }[] = [], drawn = new Set<string>(), line = (a: Spot, b: Spot, been: boolean) => { const k = [`${a.lat},${a.lon}`, `${b.lat},${b.lon}`].sort().join("|"); if (drawn.has(k)) return; drawn.add(k); legs.push({ a: [a.lat, a.lon], b: [b.lat, b.lon], been }); };
  for (const been of [true, false]) {
    const l = games.filter((g) => g.been === been && g.away && (been || g.m.date >= ctx.date)), tour = (a: (typeof l)[0] | undefined, b: (typeof l)[0] | undefined) => !!a && !!b && a.m.comp_type === "friendly" && b.m.comp_type === "friendly" && a.far > TOUR_KM && b.far > TOUR_KM && a.from === b.from && diffDays(a.m.date, b.m.date) <= TOUR_DAYS && !games.some((g) => g.venue === "H" && g.m.date > a.m.date && g.m.date < b.m.date);
    l.forEach((g, i) => { const start: Spot = tour(l[i - 1], g) ? l[i - 1]!.place! : g.from!, last = !tour(g, l[i + 1]); g.way = km(start, g.place!) + (last ? km(g.place!, g.from!) : 0); line(start, g.place!, been); if (last) line(g.place!, g.from!, been); });
  }
  const out = (g: (typeof games)[0]) => ({ id: g.m.id, date: g.m.date, season: g.m.season, club: g.m.club_name, opponent: g.m.opponent, team: g.m.team, venue: g.venue, deduced: g.deduced, comp: g.m.comp, type: g.m.comp_type, round: g.m.round, status: g.m.status, gf: g.m.gf, ga: g.m.ga, made: g.m.info_class === "simulated", been: g.been, km: Math.round(g.far), way: Math.round(g.way), away: g.away, picked: !!g.m.place, guess: !!(g.m.place as Place | null)?.guess });
  const stops = new Map<string, Place & { key: string; home: boolean; km: number; games: ReturnType<typeof out>[] }>();
  for (const g of games) if (g.place) { const k = `${g.place.lat.toFixed(3)},${g.place.lon.toFixed(3)}`, s = stops.get(k) ?? { ...g.place, guess: undefined, key: k, home: false, km: home ? Math.round(km(home, g.place)) : 0, games: [] }; if (g.venue === "H") s.home = true; s.games.push(out(g)); stops.set(k, s); }
  const was = games.filter((g) => g.been && g.place), list = [...stops.values()], seen = list.filter((s) => s.games.some((g) => g.been)), far = was.filter((g) => g.away).sort((a, b) => b.far - a.far)[0];
  return {
    date: ctx.date, home: home && { city: home.city, stadium: home.stadium ?? null, lat: home.lat, lon: home.lon, club: ctx.club()!.name }, stops: list, legs,
    open: games.filter((g) => !g.place).map(out).reverse(), cities: cityNames,
    total: { games: was.length, away: was.filter((g) => g.away).length, km: Math.round(was.reduce((s, g) => s + g.way, 0)), cities: new Set(seen.map((s) => s.city)).size, grounds: seen.length, lands: [...new Set(seen.map((s) => s.land).filter((x): x is string => !!x))], far: far ? { ...out(far), city: far.place!.city, key: `${far.place!.lat.toFixed(3)},${far.place!.lon.toFixed(3)}` } : null },
    seasons: [...new Set(games.map((g) => g.m.season as string))].map((label) => { const l = games.filter((g) => g.m.season === label), b = l.filter((g) => g.been && g.away); return { label, club: l[0]!.m.club_name as string | null, games: l.length, away: b.length, km: Math.round(b.reduce((s, g) => s + g.way, 0)), ahead: Math.round(l.filter((g) => !g.been && g.away).reduce((s, g) => s + g.way, 0)) }; }).reverse(),
  };
}
export const spotSchema = z.object({ id: z.string().min(1), city: z.string().trim().max(60).nullish(), venue: z.enum(["H", "A", "N"]).optional(), guess: z.boolean().default(false) });
/** Trägt nur nach, wo gespielt wurde. Ergebnis und Folgen bleiben, wie sie sind. */
export function setSpot(ctx: Ctx, i: z.output<typeof spotSchema>) {
  const m = ctx.get("match", i.id, "Begegnung"); if (!i.venue && i.city === undefined) throw new UserError("Sag, wo gespielt wurde.");
  ctx.save("match", m.id, { ...(i.venue ? { venue: i.venue, venue_open: 0 } : {}), ...(i.city !== undefined ? { place: i.city ? placeFor(i.city, i.guess) : null, ...(m.venue_open && !i.venue && i.city ? { venue: "N", venue_open: 0 } : {}) } : i.venue !== "N" ? { place: null } : {}) });
}
