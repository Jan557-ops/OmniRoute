import { z } from "zod";
import { GROUNDS, REGIONS, TOWNS } from "../data/atlas.ts";
import { OUTINGS, type PlanKind } from "../data/outings.ts";
import { SPOTS } from "../data/spots.ts";
import { DESTS, destOf, stayPrice, staysFor } from "../data/web.ts";
import type { Row } from "../db/store.ts";
import { addDays } from "../../shared/dates.ts";
import { type Ctx, UserError } from "./context.ts";
import { originOf } from "./finance.ts";
import { list } from "./fmt.ts";
import { homeOf, origin, places } from "./homes.ts";
import { hash } from "./rng.ts";
import { voiceOf } from "./voices.ts";
import { webSeed } from "./web.ts";

/**
 * Die Karte. Straßen, Städte und Stadien gibt es wirklich. Wo jemand wohnt, arbeitet oder isst, ist ausgedacht:
 * Der Pin liegt irgendwo im richtigen Ort und lässt sich verschieben. Echte Adressen stehen nirgends.
 */
export const PLACE_KINDS = ["wohnung", "familie", "freunde", "arbeit", "verein", "essen", "ausgehen", "shoppen", "hotel", "reise", "immobilie", "flughafen", "eigen"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export interface Pin {
  key: string; kind: PlaceKind; name: string; note: string; lat: number; lon: number; region: string;
  /** Ohne festen Punkt sucht sich die Karte im Umkreis (Kilometer) eine Stelle an einer Straße. Gleicher Startwert, gleiche Stelle. */
  around?: [min: number, max: number]; seed?: number; moved?: boolean; person?: string; outing?: string; plan?: PlanKind; property?: string; dest?: string; stay?: string;
}
const key = z.string().trim().min(3).max(80);
export const placeSchema = z.object({ key: key.nullish(), kind: z.enum(PLACE_KINDS).default("eigen"), name: z.string().trim().min(2).max(60), note: z.string().trim().max(200).nullish(), lat: z.number().min(-85).max(85).nullish(), lon: z.number().min(-180).max(180).nullish() });

const plain = (s: string) => s.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/[^a-z]/g, "");
let towns: Map<string, [string, number, number][]> | null = null;
const gazetteer = () => { if (!towns) { towns = new Map(); for (const l of TOWNS.split("\n")) { const [n, a, b] = l.split("|") as [string, string, string], k = plain(n); towns.set(k, [...(towns.get(k) ?? []), [n, +a, +b]]); } } return towns; };
/** Der kleinste Ausschnitt, in dem der Punkt mit etwas Luft zum Rand liegt. */
export function regionAt(lat: number, lon: number): string {
  let best = "", size = Infinity;
  for (const [id, r] of Object.entries(REGIONS)) { const [, , , w, s, e, n] = r, a = (e - w) * (n - s); if (lon > w && lon < e && lat > s && lat < n && a < size) { best = id; size = a; } }
  return best;
}
/** „Beispielstadt“ oder „Zimmer in Beispielstadt“ nachschlagen. Gibt es den Namen mehrfach, zählt der Ort, der am nächsten liegt. */
export function townOf(text: string, near?: { lat: number; lon: number }): { name: string; lat: number; lon: number } | null {
  const g = gazetteer(), l = g.get(plain(text)) ?? text.split(/[\s,()]+/).filter((w) => w.length > 3 && /^\p{Lu}/u.test(w)).map((w) => g.get(plain(w))).find(Boolean); if (!l) return null;
  const [name, lat, lon] = near ? [...l].sort((a, b) => Math.hypot(a[1] - near.lat, a[2] - near.lon) - Math.hypot(b[1] - near.lat, b[2] - near.lon))[0]! : l[0]!; return { name, lat, lon };
}
export function groundOf(club?: string | null) { const g = club && GROUNDS.find((x) => x[0].toLowerCase() === club.toLowerCase()); return g ? { city: g[1], region: g[2], lat: g[3], lon: g[4], stadium: g[5] } : null; }

const first = (n: string) => n.split(" ")[0]!;
const whose = (n: string) => (/[sßxz]$/i.test(n) ? `${n}’` : `${n}s`);
function autoPins(ctx: Ctx): Pin[] {
  const pins: Pin[] = [], club = ctx.club(), g = groundOf(club?.name), seed = (k: string) => hash(`karte|${ctx.career.seed}|${k}`), month = +ctx.date.slice(5, 7);
  const city = g && (REGIONS[g.region] ? { lat: REGIONS[g.region]![1], lon: REGIONS[g.region]![2] } : { lat: g.lat, lon: g.lon }), start = city ?? townOf(places(origin(ctx))[0] ?? "") ?? { lat: 51.2, lon: 10.4 };
  const add = (p: Omit<Pin, "region" | "seed"> & { region?: string }) => { pins.push({ ...p, region: p.region ?? regionAt(p.lat, p.lon), ...(p.around ? { seed: seed(p.key) } : {}) }); };
  const people = ctx.people("family", "friend"), partner = people.find((p) => voiceOf(p) === "partner"), together = partner && !homeOf(ctx, partner);

  // Da, wo du spielst.
  const flats = ctx.all("SELECT * FROM property WHERE career_id=? AND status IN ('owned','rented')", ), home = flats.find((p) => p.residence);
  if (city && g) {
    if (home) add({ key: "wohnung", kind: "wohnung", name: together ? "Euer Zuhause" : "Dein Zuhause", note: `${home.name}. ${together ? `Hier wohnst du mit ${first(partner!.name)}.` : "Hier wohnst du."}`, ...city, around: [1, Math.max(3, Math.min(home.distance_km, 16))], property: home.id });
    else add({ key: "wohnung", kind: "wohnung", name: together ? "Eure Wohnung" : "Deine Wohnung", note: "Noch nichts Eigenes. Angebote gibt es im Internet unter Immobilien.", ...city, around: [1, 5] });
    if (g.stadium) add({ key: "stadion", kind: "verein", name: g.stadium, note: `Heimstadion von ${club!.name}`, lat: g.lat, lon: g.lon, region: g.region });
    add({ key: "training", kind: "verein", name: "Trainingsgelände", note: `Hier trainiert ${club!.name}`, ...city, around: [4, 9] });
    for (const o of OUTINGS) { const l = SPOTS[o.id]; if (l && (!o.months || o.months.includes(month) || o.months.length > 1)) add({ key: `ort:${o.id}`, kind: o.kind === "essen" ? "essen" : o.kind === "shoppen" ? "shoppen" : "ausgehen", name: l.names[seed(`name|${g.city}|${o.id}`) % l.names.length]!, note: `${o.name}. ${o.hint}`, ...city, around: [l.r?.[0] ?? 0.3, l.r?.[1] ?? 4], outing: o.id, plan: o.kind }); }
  }
  for (const p of flats.filter((x) => !x.residence)) { const d = destOf(p.dest); if (d || city) add({ key: `haus:${p.id}`, kind: "immobilie", name: p.name, note: p.status === "owned" ? "Gehört dir" : "Von dir gemietet", ...(d ? center(d.id) : city!), around: d ? [0, 8] : [1, Math.max(3, Math.min(p.distance_km, 18))], property: p.id }); }

  // Deine Leute, jeder in seinem Ort. Wer zusammen wohnt, teilt sich einen Pin.
  const parents = people.filter((p) => voiceOf(p) === "parent"), at = (p: Row) => townOf(places(homeOf(ctx, p))[0] ?? "", start);
  if (parents[0]) { const t = at(parents[0]); if (t) add({ key: "eltern", kind: "familie", name: parents.length > 1 ? "Bei deinen Eltern" : `Bei ${/mutter|mama/i.test(parents[0].bio ?? "") ? "deiner Mutter" : /vater|papa/i.test(parents[0].bio ?? "") ? "deinem Vater" : first(parents[0].name)}`, note: `${list(parents.map((p) => first(p.name)))} in ${t.name}`, ...pos(t), around: [0, 1.6], person: parents[0].id }); }
  for (const p of people.filter((x) => voiceOf(x) !== "parent" && !(x === partner && together))) { const t = at(p); if (t) add({ key: `bei:${p.id}`, kind: p.role === "friend" ? "freunde" : "familie", name: `Bei ${first(p.name)}`, note: `${p.name} wohnt in ${t.name}`, ...pos(t), around: [0, t.name === "Berlin" ? 7 : 2.4], person: p.id }); }
  if (partner) {
    const n = first(partner.name), t = together ? (city && g ? { ...city, name: g.city } : null) : at(partner), line = String(ctx.career.settings?.notes ?? "").split(/[.!?\n]+/).find((x) => /familie|eltern/i.test(x) && (x.includes(n) || /freundin|partner/i.test(x)));
    if (t) add({ key: `arbeit:${partner.id}`, kind: "arbeit", name: `${whose(n)} Arbeit`, note: `Hier arbeitet ${n}`, ...pos(t), around: [0.8, 5], person: partner.id });
    const fam = line && places(line.replace(/^.*\bin\s+/i, "")).map((x) => townOf(x, start)).filter((x) => x).at(-1); if (fam) add({ key: `familie:${partner.id}`, kind: "familie", name: `${whose(n)} Familie`, note: `In ${fam.name}`, ...pos(fam), around: [0, fam.name === "Berlin" ? 7 : 2.4], person: partner.id });
  }
  const o = originOf(ctx); add({ key: "flughafen", kind: "flughafen", name: `Flughafen ${o.name}`, note: "Von hier fliegst du los", lat: o.lat, lon: o.lon });
  return pins;
}
const pos = (t: { lat: number; lon: number }) => ({ lat: t.lat, lon: t.lon });
/** Mitte des Ausschnitts, sonst der Flughafen des Ziels. */
const center = (id: string) => { const r = REGIONS[id], d = destOf(id)!; return r ? { lat: r[1], lon: r[2] } : { lat: d.lat, lon: d.lon }; };

export function mapView(ctx: Ctx) {
  const saved = ctx.all("SELECT * FROM place WHERE career_id=?"), by = new Map(saved.map((x) => [x.key, x])), auto = autoPins(ctx), known = new Set(auto.map((p) => p.key));
  const pins = auto.filter((p) => !by.get(p.key)?.hidden).map((p) => { const x = by.get(p.key); if (!x) return p; const put = x.lat != null; return { ...p, name: x.name, note: x.note ?? p.note, ...(put ? { lat: x.lat, lon: x.lon, region: regionAt(x.lat, x.lon), around: undefined, moved: true } : {}) }; });
  for (const x of saved) if (!known.has(x.key) && x.key.startsWith("own:")) pins.push({ key: x.key, kind: x.kind, name: x.name, note: x.note ?? "", lat: x.lat, lon: x.lon, region: regionAt(x.lat, x.lon) });
  const seed = webSeed(ctx), trips = ctx.all("SELECT * FROM trip WHERE career_id=? AND status IN ('booked','away') ORDER BY start_date"), plans = ctx.all("SELECT id, date, title, plan FROM appointment WHERE career_id=? AND plan IN ('malediven','stadt') AND status='planned' AND date>=? ORDER BY date", ctx.date);
  return {
    date: ctx.date, city: groundOf(ctx.club()?.name), pins, hidden: saved.filter((x) => x.hidden && known.has(x.key)).length, balance: ctx.balance(), player: ctx.isPlayer,
    dests: DESTS.map((d) => ({ id: d.id, name: d.name, land: d.land, text: d.text, kind: d.kind, ...center(d.id), region: REGIONS[d.id] ? d.id : regionAt(d.lat, d.lon),
      stays: staysFor(seed, d).map((s) => ({ id: s.id, site: s.site, name: s.name, text: s.text, stars: s.stars, night: stayPrice(s, 1, 2), house: !!s.house, seed: hash(`hotel|${seed}|${d.id}|${s.id}`) })) })),
    trips: trips.map((t) => ({ id: t.id, dest: t.dest, start: t.start_date, end: t.end_date, status: t.status, stay: t.stay ? { id: t.stay.id, name: t.stay.name } : null })),
    plans: plans.map((a) => ({ id: a.id, date: a.date, end: addDays(a.date, (OUTINGS.find((x) => x.id === a.plan)?.days ?? 1) - 1), title: a.title, dest: a.plan === "stadt" ? "rom" : a.plan })),
    market: ctx.all("SELECT id, name, kind, price, distance_km, dest FROM property WHERE career_id=? AND status='market' ORDER BY price").map((p) => ({ id: p.id, name: p.name, price: p.price, dest: p.dest, km: p.distance_km, seed: hash(`haus|${p.id}`) })),
  };
}

export function savePlace(ctx: Ctx, i: z.output<typeof placeSchema>): string {
  const own = !i.key || i.key.startsWith("own:"), old = i.key ? ctx.one("SELECT * FROM place WHERE career_id=? AND key=?", i.key) : undefined, auto = own ? undefined : autoPins(ctx).find((p) => p.key === i.key);
  if ((i.lat == null) !== (i.lon == null)) throw new UserError("Dem Punkt fehlt eine Koordinate.");
  if (own && i.key && !old) throw new UserError("Diesen Ort gibt es nicht mehr."); if (!own && !auto) throw new UserError("Diesen Ort gibt es nicht mehr.");
  if (own && !old && i.lat == null) throw new UserError("Tipp zuerst auf die Karte, wo der Ort liegt.");
  if (own && !old && ctx.one("SELECT COUNT(*) n FROM place WHERE career_id=? AND key LIKE 'own:%'")!.n >= 200) throw new UserError("Mehr als 200 eigene Orte passen nicht auf die Karte.");
  const row = { kind: own ? i.kind : auto!.kind, name: i.name, note: i.note || null, lat: i.lat ?? old?.lat ?? null, lon: i.lon ?? old?.lon ?? null, hidden: 0, date: ctx.date };
  if (old) { ctx.save("place", old.id, row); return old.key; }
  const x = ctx.add("place", { ...row, key: i.key ?? null }); if (i.key) return i.key;
  ctx.save("place", x.id, { key: `own:${x.id}` }); return `own:${x.id}`;
}
/** Eigene Orte sind danach weg, die automatischen nur ausgeblendet. */
export function removePlace(ctx: Ctx, k: string) {
  const old = ctx.one("SELECT * FROM place WHERE career_id=? AND key=?", k);
  if (k.startsWith("own:")) { if (!old) throw new UserError("Diesen Ort gibt es nicht mehr."); ctx.store.run("DELETE FROM place WHERE id=?", old.id); return; }
  const auto = autoPins(ctx).find((p) => p.key === k); if (!auto) throw new UserError("Diesen Ort gibt es nicht mehr.");
  if (old) ctx.save("place", old.id, { hidden: 1 }); else ctx.add("place", { key: k, kind: auto.kind, name: auto.name, hidden: 1, date: ctx.date });
}
/** Ein Ort liegt wieder da, wo er am Anfang war. Ohne Angabe kommen alle ausgeblendeten zurück. */
export function resetPlace(ctx: Ctx, k?: string | null) {
  if (k?.startsWith("own:")) throw new UserError("Eigene Orte lassen sich nur verschieben oder löschen.");
  if (k) ctx.store.run("DELETE FROM place WHERE career_id=? AND key=?", ctx.id, k); else for (const x of ctx.all("SELECT id FROM place WHERE career_id=? AND hidden=1 AND key NOT LIKE 'own:%'")) ctx.save("place", x.id, { hidden: 0 });
}
