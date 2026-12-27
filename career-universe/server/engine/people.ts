import type { Row } from "../db/store.ts";
import { addDays, addYears } from "../../shared/dates.ts";
import { fakePerson, OUTLETS, poolFor } from "../data/names.ts";
import { clamp, Ctx, nice } from "./context.ts";

export interface PersonOpts { name?: string; staff_role?: string; club_id?: string | null; age?: [number, number]; rel?: number; bio?: string; outlet?: string; female?: boolean; mix?: boolean; lastName?: string; fictional?: boolean; nationality?: string; birth_date?: string; met?: string }
/** Legt eine dauerhafte Person samt Beziehung an. Ohne Namen entsteht eine fiktive Figur. */
export function addPerson(ctx: Ctx, role: string, o: PersonOpts = {}): Row {
  const n = ctx.one("SELECT COUNT(*) n FROM person WHERE career_id=?")!.n;
  const rng = ctx.rng("person", role, o.staff_role ?? "", n, ctx.date);
  const club = o.club_id ? ctx.one("SELECT c.*, l.country FROM club c LEFT JOIN competition l ON l.id=c.league_id WHERE c.career_id=? AND c.id=?", o.club_id) : undefined;
  let f = fakePerson(rng, { pool: poolFor(club?.country), mix: o.mix, female: o.female, lastName: o.lastName });
  for (let i = 0; i < 6 && ctx.one("SELECT id FROM person WHERE career_id=? AND name=?", f.name); i++) f = fakePerson(rng, { pool: poolFor(club?.country), mix: o.mix, female: o.female, lastName: o.lastName });
  const [lo, hi] = o.age ?? [30, 58];
  const p = ctx.add("person", {
    role, staff_role: o.staff_role, name: o.name?.trim() || f.name, birth_date: o.birth_date ?? addDays(addYears(ctx.date, -rng.int(lo, hi)), -rng.int(1, 360)), nationality: o.nationality ?? f.nationality, club_id: o.club_id,
    professionalism: rng.int(35, 92), ambition: rng.int(30, 95), temperament: rng.int(15, 90), loyalty_trait: rng.int(25, 92), fictional: o.fictional === false || o.name ? 0 : 1, met_date: o.met ?? ctx.date, bio: o.bio, outlet: o.outlet,
  });
  if (role !== "self") {
    const b = o.rel ?? 50;
    ctx.add("relationship", { person_id: p.id, trust: clamp(b + rng.int(-6, 6), 5, 95), sympathy: clamp(b + rng.int(-6, 8), 5, 95), respect: clamp(b + rng.int(-5, 8), 5, 95), loyalty: clamp(b + rng.int(-8, 4), 5, 95) });
  }
  return p;
}
const AGENT_STYLES: [string, string, [number, number, number, number, number, number]][] = [
  ["Der Netzwerker", "Kennt jeden Sportdirektor persönlich. Drängt gern auf Bewegung.", [70, 66, 45, 90, 74, 8]],
  ["Die Vertraute", "Plant langfristig und stellt deine Interessen über schnelle Provisionen.", [58, 60, 92, 48, 60, 5]],
  ["Der Verhandlungsprofi", "Holt aus Verträgen das Maximum heraus, verlangt dafür aber viel.", [84, 92, 52, 68, 82, 10]],
  ["Der Aufsteiger", "Jung, hungrig und günstig – aber mit wenig Erfahrung.", [28, 48, 74, 36, 34, 3]],
  ["Die Strategin", "Analysiert Kader und Spielideen, bevor sie ein Angebot empfiehlt.", [66, 74, 70, 62, 68, 7]],
];
export function addAgent(ctx: Ctx, i: number, status: string, name?: string): Row {
  const [style, bio, v] = AGENT_STYLES[i % AGENT_STYLES.length]!;
  const p = addPerson(ctx, "agent", { female: style.startsWith("Die"), bio, name, rel: status === "active" ? 58 : 45 });
  const r = ctx.rng("agent", p.id), j = (x: number) => clamp(x + r.int(-6, 6), 5, 98);
  ctx.add("agent_profile", { person_id: p.id, status, experience: j(v[0]), negotiation: j(v[1]), loyalty: j(v[2]), network: j(v[3]), reputation: j(v[4]), commission: v[5], style, since: status === "active" ? ctx.date : null });
  return p;
}
/** Neues Umfeld bei einem Verein. Frühere Weggefährten, die dort noch unter Vertrag stehen, kehren mit ihrer Vorgeschichte zurück. */
export function clubPeople(ctx: Ctx, clubId: string, o: { coach?: string; rel?: number } = {}) {
  const back = ctx.all("SELECT * FROM person WHERE career_id=? AND role='former' AND active=1 AND club_id=?", clubId);
  for (const p of back) ctx.save("person", p.id, { role: p.former_role ?? "teammate", former_role: null, left_date: null });
  const has = (r: string) => ctx.all("SELECT id FROM person WHERE career_id=? AND role=? AND active=1 AND club_id=?", r, clubId).length;
  if (ctx.isPlayer) {
    if (!has("coach")) addPerson(ctx, "coach", { club_id: clubId, name: o.coach, rel: o.rel ?? 50, age: [38, 62] });
    for (let i = has("teammate"); i < 6; i++) addPerson(ctx, "teammate", { club_id: clubId, mix: true, rel: (o.rel ?? 48) - (i === 4 ? 8 : 0), age: i === 0 ? [18, 20] : i === 1 ? [32, 35] : [21, 30], bio: ["Talent aus der Akademie", "Erfahrener Führungsspieler", "Enger Trainingspartner", "Kreativspieler", "Konkurrent auf deiner Position", "Spaßvogel der Kabine"][i] });
  }
  if (!has("board")) addPerson(ctx, "board", { club_id: clubId, rel: 52, age: [48, 70] });
}
export function leaveClubPeople(ctx: Ctx, clubId: string) {
  for (const p of ctx.all("SELECT * FROM person WHERE career_id=? AND club_id=? AND active=1 AND role IN ('coach','teammate','board','squad','staff')", clubId)) ctx.save("person", p.id, { role: "former", former_role: p.role, left_date: ctx.date, lineup: null });
  if (ctx.isPlayer) ctx.save("person", ctx.career.person_id, { lineup: null });
}
export function seedPrivatePeople(ctx: Ctx) {
  const parts = ctx.self().name.trim().split(/\s+/), lastName = parts.length > 1 ? parts.at(-1) : undefined;
  addPerson(ctx, "family", { female: true, lastName, rel: 80, age: [44, 56], bio: "Mutter (fiktiv)" });
  addPerson(ctx, "family", { lastName, rel: 76, age: [17, 30], bio: "Bruder (fiktiv)" });
  addPerson(ctx, "friend", { rel: 72, age: [20, 30], bio: "Freund aus Jugendzeiten (fiktiv)" });
  OUTLETS.slice(0, 5).forEach((o, i) => addPerson(ctx, "journalist", { outlet: o.name, female: i % 2 === 0, bio: `Berichtet für ${o.name}` }));
}
export const STAFF_SPEC: Record<string, [string, string[]]> = {
  assistant: ["Trainingssteuerung", ["Pressing", "Spielaufbau", "Standards"]], director: ["Kaderplanung", ["Talente", "Vertragspoker", "Schnäppchen"]], goalkeeping: ["Torwartspiel", ["Strafraumbeherrschung", "Reflexe", "Aufbauspiel"]],
  fitness: ["Belastungssteuerung", ["Prävention", "Ausdauer", "Regeneration"]], scout: ["Talentsichtung", ["Nachwuchs", "Südamerika", "Skandinavien"]], analyst: ["Gegneranalyse", ["Daten", "Video", "Standards"]],
};
export function addStaff(ctx: Ctx, role: string, clubId: string, status = "active"): Row {
  const club = ctx.get("club", clubId), p = addPerson(ctx, "staff", { staff_role: role, club_id: clubId, rel: 54, age: [29, 60] });
  const r = ctx.rng("staff", p.id), q = 35 + club.level * 0.45, a = () => clamp(Math.round(q + r.int(-16, 16)), 20, 97), ability = a();
  ctx.add("staff_profile", { person_id: p.id, ability, teaching: a(), analysis: a(), motivation: a(), wage: nice(400 * Math.exp(ability * 0.033) * (0.5 + club.finance / 100)), specialty: r.pick(STAFF_SPEC[role]![1]), status });
  if (status !== "active") ctx.save("person", p.id, { active: 0 });
  return p;
}
