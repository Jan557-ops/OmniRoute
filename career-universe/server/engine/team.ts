import type { Row } from "../db/store.ts";
import { ageAt, addDays, addYears } from "../../shared/dates.ts";
import { POSITION_GROUP } from "../../shared/constants.ts";
import { type Ctx, UserError } from "./context.ts";
import { addPerson } from "./people.ts";

/** Die Mannschaft in der Spielerkarriere: du und deine Mitspieler. Werte kommen nur vom Nutzer, fehlende bleiben leer. */
export const PLACES = ["start", "bench", "reserve"] as const;
export type Place = (typeof PLACES)[number];
export interface Mate { name: string; position?: string | null; overall?: number | null; shirt_number?: number | null; nationality?: string | null; age?: number | null; lineup?: Place | null }
const LIMIT = 45;
const plain = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/g, "o").replace(/ł/g, "l").replace(/ı/g, "i").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const last = (n: string) => plain(n).split(" ").at(-1)!;
/** Auf der PS5 steht oft nur „K. Kvaratskhelia“ oder der Nachname. Eindeutig heißt: genau einer passt und der Vorname widerspricht nicht. */
export function sameMate(l: Row[], name: string): Row | undefined {
  const n = plain(name), exact = l.find((p) => plain(p.name) === n); if (exact) return exact;
  const words = n.split(" "), fits = l.filter((p) => { const w = plain(p.name).split(" "); return last(p.name) === words.at(-1) && (words.length === 1 || w.length === 1 || w[0]![0] === words[0]![0] && (w[0]!.length === 1 || words[0]!.length === 1 || w[0] === words[0])); });
  return fits.length === 1 ? fits[0] : undefined;
}
function profileFor(ctx: Ctx, person: string, v: Row) {
  const d = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)), p = ctx.one("SELECT id FROM player_profile WHERE career_id=? AND person_id=?", person);
  if (p) ctx.save("player_profile", p.id, d); else if (Object.values(d).some((x) => x != null)) ctx.add("player_profile", { person_id: person, ...d });
}
export function saveMate(ctx: Ctx, i: Mate & { id?: string | null }): Row {
  if (!ctx.career.club_id) throw new UserError("Ohne Verein gibt es keine Mannschaft.");
  const l = ctx.people("teammate"), me = ctx.self();
  if (i.id === me.id) { if (i.lineup !== undefined) ctx.save("person", me.id, { lineup: i.lineup }); return me; }
  const known = i.id ? l.find((p) => p.id === i.id) : sameMate(l, i.name);
  if (i.id && !known) throw new UserError("Diese Person ist kein Mitspieler.");
  if (i.id && l.some((p) => p.id !== i.id && plain(p.name) === plain(i.name))) throw new UserError(`${i.name} steht schon in der Mannschaft.`);
  if (!known && l.length >= LIMIT) throw new UserError(`Mehr als ${LIMIT} Mitspieler gehen nicht.`);
  let p = known;
  if (p) { const full = i.id || i.name.trim().length > p.name.length; ctx.save("person", p.id, { ...(full && p.name !== i.name.trim() ? { name: i.name.trim(), fictional: 0 } : {}), ...(i.nationality ? { nationality: i.nationality } : {}), ...(i.lineup !== undefined ? { lineup: i.lineup } : {}) }); }
  else {
    p = addPerson(ctx, "teammate", { name: i.name, club_id: ctx.career.club_id, rel: 48, nationality: i.nationality ?? undefined });
    // Geburtstag und Herkunft echter Spieler werden nicht ausgedacht.
    ctx.save("person", p.id, { lineup: i.lineup ?? null, birth_date: i.age ? addDays(addYears(ctx.date, -i.age), -180) : null, nationality: i.nationality ?? null });
  }
  profileFor(ctx, p.id, { position: i.position, overall: i.overall, shirt_number: i.shirt_number });
  return p;
}
/** Mehrere auf einmal, aus einer Liste oder einem Foto. Wer schon da ist, wird aktualisiert statt doppelt angelegt. */
export function addMates(ctx: Ctx, rows: Mate[]): { added: number; updated: number } {
  let added = 0, updated = 0; const me = ctx.self();
  for (const r of rows) {
    if (sameMate([me], r.name)) { if (r.lineup) ctx.save("person", me.id, { lineup: r.lineup }); updated++; continue; }
    const known = !!sameMate(ctx.people("teammate"), r.name); saveMate(ctx, r); if (known) updated++; else added++;
  }
  return { added, updated };
}
export function placeMate(ctx: Ctx, id: string, lineup: Place | null) {
  const me = ctx.self(); if (id !== me.id && !ctx.people("teammate").some((p) => p.id === id)) throw new UserError("Diese Person ist kein Mitspieler.");
  if (lineup === "start" && ctx.one("SELECT COUNT(*) n FROM person WHERE career_id=? AND active=1 AND lineup='start' AND role IN ('self','teammate') AND id<>?", id)!.n >= 11) throw new UserError("In der Startelf stehen schon elf. Nimm erst jemanden raus.");
  ctx.save("person", id, { lineup });
}
/** Verlässt die Mannschaft, bleibt aber als früherer Weggefährte mit seiner Geschichte erhalten. */
export function dropMate(ctx: Ctx, id: string) {
  if (!ctx.people("teammate").some((p) => p.id === id)) throw new UserError("Diese Person ist kein Mitspieler.");
  ctx.save("person", id, { role: "former", former_role: "teammate", left_date: ctx.date, club_id: null, lineup: null });
}
const roster = (ctx: Ctx): Row[] => ctx.all("SELECT p.id, p.name, p.role, p.fictional, p.bio, p.nationality, p.birth_date, p.lineup, pp.position, pp.overall, pp.shirt_number, r.trust, r.sympathy, r.respect, r.loyalty FROM person p LEFT JOIN player_profile pp ON pp.person_id=p.id LEFT JOIN relationship r ON r.person_id=p.id WHERE p.career_id=? AND p.active=1 AND p.role IN ('self','teammate') ORDER BY p.rowid");
/** Ein Vorschlag nach Rating: ein Torwart, vier hinten, drei Mitte, drei vorn, dann neun auf die Bank. */
export function sortTeam(ctx: Ctx) {
  const l = roster(ctx).filter((p) => p.overall && p.position).sort((a, b) => b.overall - a.overall), out = new Map<string, Place>();
  if (l.length < 11) throw new UserError("Dafür brauchen mindestens elf Spieler eine Position und ein Rating.");
  for (const [g, n] of [["GK", 1], ["DEF", 4], ["MID", 3], ["ATT", 3]] as const) for (const p of l.filter((x) => POSITION_GROUP[x.position] === g).slice(0, n)) out.set(p.id, "start");
  for (const p of l) if (out.size < 11 && !out.has(p.id) && POSITION_GROUP[p.position] !== "GK") out.set(p.id, "start");
  const rest = l.filter((p) => !out.has(p.id)), keeper = rest.find((p) => p.position === "TW"), bench = [...(keeper ? [keeper] : []), ...rest.filter((p) => p !== keeper)].slice(0, 9);
  for (const p of rest) out.set(p.id, bench.includes(p) ? "bench" : "reserve");
  for (const [id, lineup] of out) ctx.save("person", id, { lineup });
}
export function teamView(ctx: Ctx) {
  if (!ctx.isPlayer || !ctx.career.club_id) return { none: true };
  const unread = new Map(ctx.all("SELECT person_id, COUNT(*) n FROM message WHERE career_id=? AND direction='in' AND channel='chat' AND is_read=0 GROUP BY person_id").map((x) => [x.person_id, x.n]));
  const club = ctx.club();
  return { club: club ? { name: club.name, short: club.short, color1: club.color1, color2: club.color2 } : null, coach: ctx.person("coach") ? { id: ctx.person("coach")!.id, name: ctx.person("coach")!.name } : null, players: roster(ctx).map(({ birth_date, ...p }) => ({ ...p, me: p.role === "self", age: birth_date ? ageAt(birth_date, ctx.date) : null, unread: unread.get(p.id) ?? 0 })) };
}
/** Es schreiben dir nur die Mitspieler von sich aus, mit denen du wirklich zu tun hast. */
export function closeMates(ctx: Ctx, n = 6): Set<string> { return new Set([...ctx.people("teammate")].sort((a, b) => (b.sympathy ?? 0) + (b.trust ?? 0) - (a.sympathy ?? 0) - (a.trust ?? 0)).slice(0, n).map((p) => p.id)); }
