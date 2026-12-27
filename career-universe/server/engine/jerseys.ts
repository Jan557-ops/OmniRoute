import type { Row } from "../db/store.ts";
import { hash } from "./rng.ts";
import { weight } from "../../shared/rounds.ts";
import { type Ctx, revertSource, UserError } from "./context.ts";
import { book } from "./finance.ts";
import { money } from "./fmt.ts";
import { FLAGS } from "../data/flags.ts";

export type JerseyKind = "swap" | "own";
const LIST = "SELECT m.*, c.name comp, c.type comp_type, cl.name club_name, cl.color1 own1, cl.color2 own2, s.label season FROM match m JOIN competition c ON c.id=m.competition_id JOIN season s ON s.id=m.season_id LEFT JOIN club cl ON cl.id=m.club_id WHERE m.career_id=?";
const bare = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|cf|sc|ac|afc|ssc|sv|vfl|vfb|tsg|fsv|rc|as|ss|cd|ud|rcd|1|04|05|09)\b|[^a-z0-9 ]/g, " ").replace(/s\b/g, "").replace(/\s+/g, " ").trim();
/** Farben des Gegners. Kennt die App den Verein nicht, bekommt er feste, ausgedachte Farben. */
export function coloursOf(clubs: Row[], name: string, national = false): { color1: string; color2: string } {
  const flag = national ? FLAGS[name] : undefined; if (flag) return { color1: flag[0], color2: flag[1] };
  const c = clubs.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? clubs.find((x) => bare(x.name) && bare(x.name) === bare(name));
  if (c) return { color1: c.color1, color2: c.color2 };
  const P = [["#1f3a5f", "#f1c40f"], ["#7a1f2b", "#f2f2f2"], ["#0f5c4a", "#f5f0e1"], ["#c8102e", "#111418"], ["#2b2d42", "#ef8354"], ["#5b2a86", "#f2f2f2"], ["#e07a1f", "#1a1a1a"], ["#3a7ca5", "#f2f2f2"]] as const, k = P[hash(name) % P.length]!;
  return { color1: k[0], color2: k[1] };
}
/** Ein Tausch kostet: Der Verein berechnet dir das Ersatztrikot, bei großen Gegnern und Spielen mehr. */
export function jerseyPrice(ctx: Ctx, m: Row, kind: JerseyKind): number {
  const rival = ctx.one("SELECT prestige FROM club WHERE career_id=? AND name=? COLLATE NOCASE", m.opponent)?.prestige ?? 55, own = ctx.club()?.prestige ?? 55, c = m.comp ? { name: m.comp, type: m.comp_type } : ctx.get("competition", m.competition_id);
  return Math.round(((kind === "swap" ? 60 + rival * 1.1 + own * 0.5 : 50 + own * 0.8) * [1, 1.15, 1.4, 1.9][weight(c.name, c.type, m.round)]! * (m.derby ? 1.1 : 1)) / 10) * 10;
}
export const hasJersey = (ctx: Ctx, matchId: string, kind: JerseyKind) => ctx.one("SELECT id FROM jersey WHERE career_id=? AND match_id=? AND kind=?", matchId, kind);
export function takeJersey(ctx: Ctx, i: { match_id: string; kind: JerseyKind; who?: string | null; number?: number | null }): Row {
  const m = ctx.get("match", i.match_id, "Spiel");
  if (m.status !== "played") throw new UserError("Das Spiel ist noch nicht gespielt.");
  if (hasJersey(ctx, m.id, i.kind)) throw new UserError("Das Trikot hast du schon.");
  const price = jerseyPrice(ctx, m, i.kind); if (price > ctx.balance()) throw new UserError(`Dafür reicht dein Konto nicht. Es kostet ${money(price)}.`);
  if (i.kind === "swap") ctx.store.run("UPDATE moment SET status='done', choice='Getauscht' WHERE career_id=? AND key='trikot' AND source_id=? AND status IN ('open','later')", ctx.id, m.id);
  const j = ctx.add("jersey", { match_id: m.id, kind: i.kind, who: i.who || null, number: i.number ?? null, price, bought: ctx.date, date: m.date });
  book(ctx, { amount: -price, category: "jersey", text: i.kind === "swap" ? `Trikottausch mit ${m.opponent}` : `Eigenes Trikot vom Spiel gegen ${m.opponent}`, key: `jersey:${j.id}`, src: { type: "jersey", id: j.id } });
  return j;
}
/** Wird das Spiel gelöscht oder zurückgesetzt, gibt es auch das Trikot nicht. Das Geld kommt zurück. */
export function dropJerseys(ctx: Ctx, matchId: string) { for (const j of ctx.all("SELECT id FROM jersey WHERE career_id=? AND match_id=?", matchId)) { revertSource(ctx, "jersey", j.id); ctx.store.run("DELETE FROM jersey WHERE id=?", j.id); } }

/** Vitrine: Pokale, Auszeichnungen und Trikots mit dem Spiel, aus dem sie stammen. */
export function cabinet(ctx: Ctx) {
  const clubs = ctx.all("SELECT name, color1, color2 FROM club WHERE career_id=?"), ms = ctx.all(`${LIST} AND m.status='played' ORDER BY m.date DESC, m.rowid DESC`), by = new Map(ms.map((m) => [m.id, m])), jerseys = ctx.all("SELECT * FROM jersey WHERE career_id=? ORDER BY date DESC, rowid DESC"), me = ctx.self().name.split(" ").at(-1)!, number = ctx.profile()?.shirt_number ?? null;
  const game = (m: Row) => ({ id: m.id, date: m.date, opponent: m.opponent, venue: m.venue_open ? null : m.venue, gf: m.gf, ga: m.ga, pens: m.pens, comp: m.comp, round: m.round, goals: m.goals, assists: m.assists, rating: m.rating, minutes: m.minutes, team: m.team, club: m.club_name, season: m.season });
  return {
    awards: ctx.all("SELECT a.*, s.label season, cl.name club, cl.color1, cl.color2 FROM award a LEFT JOIN season s ON s.id=a.season_id LEFT JOIN club cl ON cl.id=s.club_id WHERE a.career_id=? ORDER BY a.date DESC, a.rowid DESC").map((a) => ({ id: a.id, kind: a.kind, name: a.name, date: a.date, note: a.note, season: a.season, club: a.club, game: a.source_type === "match" && by.has(a.source_id) ? game(by.get(a.source_id)!) : null })),
    jerseys: jerseys.filter((j) => by.has(j.match_id)).map((j) => { const m = by.get(j.match_id)!, own = j.kind === "own", col = own ? (m.team === "national" ? coloursOf(clubs, ctx.self().nationality ?? "", true) : { color1: m.own1 ?? "#3a4754", color2: m.own2 ?? "#eef2f5" }) : coloursOf(clubs, m.opponent, m.team === "national"); return { id: j.id, kind: j.kind, who: own ? (j.who ?? me) : j.who, number: j.number ?? (own ? number : null), price: j.price, team: own ? (m.team === "national" ? ctx.self().nationality : m.club_name) : m.opponent, ...col, look: hash(own ? (m.club_name ?? "") : m.opponent) % 6, game: game(m) }; }),
    open: ms.slice(0, 60).map((m) => ({ ...game(m), swap: hasIn(jerseys, m.id, "swap") ? null : jerseyPrice(ctx, m, "swap"), own: hasIn(jerseys, m.id, "own") ? null : jerseyPrice(ctx, m, "own") })).filter((m) => m.swap != null || m.own != null), balance: ctx.balance(), spent: jerseys.reduce((s, j) => s + j.price, 0),
  };
}
const hasIn = (l: Row[], id: string, kind: JerseyKind) => l.some((j) => j.match_id === id && j.kind === kind);
