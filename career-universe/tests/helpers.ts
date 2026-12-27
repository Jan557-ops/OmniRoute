import { Store, type Row } from "../server/db/store.ts";
import { execute } from "../server/commands.ts";
import { createCareer, type CreateInput } from "../server/engine/create.ts";
import { Rng } from "../server/engine/rng.ts";
import { addDays } from "../shared/dates.ts";

/** Frei erfundene Testperson – die Tests enthalten keine realen Karrieredaten. */
export const player: CreateInput = {
  name: "Test Spieler", birth_date: "2006-03-14", nationality: "Deutschland", mode: "player", game_date: "2026-07-01", club: { name: "SC Freiburg", league: "Bundesliga" }, position: "ST", shirt_number: 9, overall: 74, potential: 86,
  market_value: 9_000_000, wage: 25_000, contract_until: "2029-06-30", start_money: 50_000, squad_role: "Rotationsspieler", seed: "test-seed", goals: ["Nationalspieler werden"],
};
export const coachInput: CreateInput = { name: "Test Trainer", birth_date: "1984-05-02", nationality: "Deutschland", mode: "coach", game_date: "2026-07-01", club: { name: "VfL Bochum", league: "2. Bundesliga" }, wage: 14_000, contract_until: "2029-06-30", start_money: 100_000, seed: "coach-seed", generate_squad: true };
export const memory = () => new Store(":memory:");
export const setup = (input: CreateInput = player) => { const store = memory(), id = createCareer(store, input); return { store, id, run: (cmd: string, i: unknown = {}) => execute(store, id, cmd, i), one: (sql: string, ...p: any[]) => store.one(sql, id, ...p), all: (sql: string, ...p: any[]) => store.all(sql, id, ...p) }; };
export type World = ReturnType<typeof setup>;

const OPP = ["FC Bayern München", "Borussia Dortmund", "RB Leipzig", "Bayer 04 Leverkusen", "Eintracht Frankfurt", "VfB Stuttgart", "VfL Wolfsburg", "1. FC Union Berlin", "SV Werder Bremen", "1. FSV Mainz 05", "FC Augsburg", "TSG Hoffenheim", "Borussia Mönchengladbach", "1. FC Köln", "Hamburger SV", "FC St. Pauli", "1. FC Heidenheim"];
export function result(rng: Rng, strength: number, coach: boolean): Row {
  const poisson = (l: number) => { let k = 0, p = 1; const e = Math.exp(-l); do { k++; p *= rng.next(); } while (p > e); return k - 1; };
  const gf = Math.min(7, poisson(1.45 + strength)), ga = Math.min(7, poisson(1.35 - strength * 0.6));
  if (coach) return { gf, ga, formation: "4-2-3-1", possession: rng.int(38, 63), shots: gf + rng.int(6, 14), opp_shots: ga + rng.int(5, 13) };
  const minutes = rng.chance(0.12) ? 0 : rng.chance(0.7) ? 90 : rng.int(20, 75);
  if (!minutes) return { gf, ga, minutes: 0 };
  let goals = 0, assists = 0;
  for (let g = 0; g < gf; g++) { const r = rng.next(); if (r < 0.27) goals++; else if (r < 0.42) assists++; }
  const rating = Math.round(Math.min(10, Math.max(4.5, 6.5 + goals * 0.9 + assists * 0.5 + (gf - ga) * 0.12 + rng.range(-0.6, 0.6))) * 10) / 10;
  return { gf, ga, minutes, started: minutes > 60, goals, assists, rating, yellow: rng.chance(0.14) ? 1 : 0, ...(rng.chance(0.02) ? { injury: "Muskelfaserriss", injury_days: rng.int(10, 45) } : {}) };
}
/** Spielt eine komplette Saison: 34 Ligaspiele, vier Pokalspiele; Angebote, Gespräche und Ereignisse werden beantwortet. */
export function playSeason(w: World, seed: string, strength = 0.15, rounds = 34) {
  const rng = new Rng(seed), s = w.one("SELECT * FROM season WHERE career_id=? AND status='active'")!, coach = w.store.one("SELECT mode FROM career WHERE id=?", w.id)!.mode === "coach";
  let d = addDays(s.start_date, 48); const dates: string[] = [];
  for (let i = 0; i < 34; i++) { dates.push(d); d = addDays(d, i === 16 ? 28 : 7); }
  let cup = 0;
  for (const [i, date] of dates.slice(0, rounds).entries()) {
    playMatch(w, rng, date, s.league_id, OPP[i % OPP.length]!, i % 2 ? "A" : "H", coach, strength, i);
    if (i % 9 === 4 && cup++ < 4) playMatch(w, rng, addDays(date, 3), null, rng.pick(OPP), "A", coach, strength, i);
    react(w, rng);
  }
  if (rounds >= 34) w.run("season.close", { final_rank: rng.int(5, 13), titles: strength > 0.5 ? ["DFB-Pokal"] : [], awards: [], next_start: addDays(s.end_date, 1) });
}
function playMatch(w: World, rng: Rng, date: string, league: string | null, opponent: string, venue: "H" | "A", coach: boolean, strength: number, i: number) {
  const comp = league ? w.store.one("SELECT name FROM competition WHERE id=?", league)!.name : "DFB-Pokal";
  const own = w.one("SELECT cl.name FROM career c JOIN club cl ON cl.id=c.club_id WHERE c.id=?")?.name;
  if (!own) return;
  const r = result(rng, strength, coach); let lineup: Row[] | undefined;
  if (coach) {
    const l = w.all("SELECT p.id FROM person p JOIN player_profile pp ON pp.person_id=p.id WHERE p.career_id=? AND p.role='squad' AND p.active=1 ORDER BY pp.overall DESC LIMIT 16").map((x) => x.id); let g = r.gf;
    if (l.length >= 11) lineup = l.map((id, k) => { const goals = g > 0 && k > 5 ? 1 : 0; g -= goals; return { person_id: id, started: k < 11, minutes: k < 11 ? 90 : k < 14 ? 20 : 0, goals, assists: 0, rating: 6.8 }; });
  }
  w.run("match.save", { date, competition: comp, opponent: opponent === own ? "Holstein Kiel" : opponent, venue, ...r, ...(league ? { table_rank: rng.int(5, 13) } : {}), lineup, round: `${i + 1}. Spieltag` });
}
/** Beantwortet ein Interview vollständig, auch wenn unterwegs nachgehakt wird. */
export function answerAll(w: World, id: string, pick: (q: Row) => number = () => 0) {
  for (let q; (q = w.one("SELECT * FROM interview_question WHERE career_id=? AND interview_id=? AND answer IS NULL ORDER BY ord LIMIT 1", id)); ) w.run("interview.answer", { question_id: q.id, option: pick(q) });
}
export function react(w: World, rng: Rng) {
  for (const e of w.all("SELECT id, choices_json FROM event_instance WHERE career_id=? AND status='open'")) w.run("event.decide", { id: e.id, choice: rng.int(0, e.choices.length - 1) });
  for (const i of w.all("SELECT id FROM interview WHERE career_id=? AND status='open' AND kind<>'job'")) answerAll(w, i.id, (q) => rng.int(0, q.options.length - 1));
  for (const d of w.all("SELECT id FROM sponsor_deal WHERE career_id=? AND status='offered'")) { try { w.run(rng.chance(0.6) ? "sponsor.accept" : "sponsor.reject", { id: d.id }); } catch { w.run("sponsor.reject", { id: d.id }); } }
  const k = w.one("SELECT end_date FROM contract WHERE career_id=? AND status='active' AND kind<>'loan'"), date = w.store.one("SELECT game_date d FROM career WHERE id=?", w.id)!.d as string;
  if (k && k.end_date < addDays(date, 400) && !w.one("SELECT id FROM decision WHERE career_id=? AND area='Vertrag' AND date>?", addDays(date, -61))) w.run("contract.renew");
  for (const o of w.all("SELECT * FROM transfer_offer WHERE career_id=? AND kind='renewal' AND status='open'")) { w.run("offer.accept", { id: o.id }); w.run("offer.confirm", { id: o.id }); }
  for (const m of w.all("SELECT id, options_json FROM message WHERE career_id=? AND options_json IS NOT NULL AND answered IS NULL AND channel='chat' LIMIT 3")) w.run("chat.answer", { id: m.id, option: rng.pick(m.options as Row[]).id });
}
/** Vollständiger Zustand ohne Protokoll und Zeitstempel – für exakte Vergleiche. */
export function snapshot(w: { store: Store; id: string }) {
  const out: Record<string, Row[]> = {};
  for (const t of w.store.careerTables) out[t] = (w.store.db.prepare(`SELECT * FROM ${t} WHERE career_id=? ORDER BY id`).all(w.id) as Row[]).map((r) => ({ ...r }));
  const { updated_at: _u, ...career } = w.store.db.prepare("SELECT * FROM career WHERE id=?").get(w.id) as Row;
  return { career: { ...career }, ...out };
}
