import { z } from "zod";
import { COMPETITION_TYPES, POSITIONS, SQUAD_ROLES } from "../shared/constants.ts";
import { isIsoDate } from "../shared/dates.ts";
import { UserError } from "./engine/context.ts";

/** Kleiner, vollständiger CSV-Leser: erkennt Trennzeichen, Anführungszeichen, Zeilenumbrüche in Feldern und BOM. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const head = t.slice(0, t.indexOf("\n") < 0 ? t.length : t.indexOf("\n"));
  const sep = [";", "\t", ","].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}
export function parseDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-/.test(t)) return isIsoDate(t) ? t : null;
  const m = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/);
  if (!m) return null;
  const y = m[3]!.length === 2 ? `20${m[3]}` : m[3]!, d = `${y}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return isIsoDate(d) ? d : null;
}
/** Versteht deutsche und englische Schreibweisen: "1.250.000", "12,5 Mio. €", "€12.5M", "850K". */
export function parseNumber(s: string): number | null {
  let t = s.replace(/[€$£\s]/g, "").replace(/EUR/i, "");
  if (!t) return null;
  let mul = 1;
  const suffix = t.match(/(mio\.?|m|tsd\.?|k|%)$/i);
  if (suffix) { t = t.slice(0, -suffix[0].length); mul = /^m/i.test(suffix[0]) ? 1e6 : /^(t|k)/i.test(suffix[0]) ? 1e3 : 1; }
  const de = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t), en = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t);
  t = de ? t.replace(/\./g, "").replace(",", ".") : en ? t.replace(/,/g, "") : t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * mul * 100) / 100 : null;
}
export const IMPORT_KINDS = ["matches", "fixtures", "standings", "squad", "offers", "stats", "profile"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];
export const IMPORT_LABEL: Record<ImportKind, string> = { matches: "Spielresultate", fixtures: "Spielplan", standings: "Tabelle", squad: "Mannschaftskader", offers: "Transferangebote", stats: "Statistiken (Vorsaisons)", profile: "Spielerprofil" };
type F = [key: string, label: string, type: "text" | "int" | "num" | "date" | "bool" | "venue" | "pos", required: boolean, alias: string];
export const FIELDS: Record<ImportKind, F[]> = {
  matches: [["date", "Datum", "date", true, "datum date tag"], ["competition", "Wettbewerb", "text", true, "wettbewerb competition liga"], ["opponent", "Gegner", "text", true, "gegner opponent team"], ["venue", "Ort (H/A/N)", "venue", true, "ort venue heimauswaerts h/a"], ["gf", "Eigene Tore", "int", true, "eigenetore gf torefuer tore_team"], ["ga", "Gegentore", "int", true, "gegentore ga"], ["minutes", "Minuten", "int", false, "minuten minutes einsatzzeit min"], ["goals", "Tore", "int", false, "tore goals"], ["assists", "Vorlagen", "int", false, "vorlagen assists"], ["rating", "Bewertung", "num", false, "bewertung rating note"], ["yellow", "Gelb", "int", false, "gelb yellow"], ["red", "Rot", "int", false, "rot red"], ["table_rank", "Tabellenplatz", "int", false, "platz rang rank"], ["formation", "Formation", "text", false, "formation system"], ["possession", "Ballbesitz", "num", false, "ballbesitz possession"], ["shots", "Schüsse", "int", false, "schuesse shots"]],
  fixtures: [["date", "Datum", "date", true, "datum date"], ["competition", "Wettbewerb", "text", true, "wettbewerb competition"], ["opponent", "Gegner", "text", true, "gegner opponent"], ["venue", "Ort (H/A/N)", "venue", true, "ort venue h/a"], ["round", "Runde", "text", false, "runde round spieltag"], ["derby", "Derby", "bool", false, "derby"]],
  standings: [["rank", "Platz", "int", true, "platz rang rank pos"], ["team", "Verein", "text", true, "verein team club mannschaft"], ["played", "Spiele", "int", false, "spiele played sp"], ["won", "Siege", "int", false, "siege won w s"], ["drawn", "Remis", "int", false, "remis unentschieden drawn d u"], ["lost", "Niederlagen", "int", false, "niederlagen lost l n"], ["gf", "Tore", "int", false, "tore gf"], ["ga", "Gegentore", "int", false, "gegentore ga"], ["points", "Punkte", "int", true, "punkte points pkt pts"]],
  squad: [["name", "Name", "text", true, "name spieler player"], ["position", "Position", "pos", true, "position pos"], ["overall", "GES", "int", false, "ges overall ovr gesamt rating"], ["potential", "Potenzial", "int", false, "potenzial potential pot"], ["age", "Alter", "int", false, "alter age"], ["nationality", "Nationalität", "text", false, "nation nationalitaet nationality"], ["shirt_number", "Nummer", "int", false, "nummer number nr trikot"], ["market_value", "Marktwert", "int", false, "marktwert value"], ["wage", "Gehalt", "int", false, "gehalt wage"], ["contract_until", "Vertrag bis", "date", false, "vertragbis vertrag contract"], ["squad_role", "Rolle", "text", false, "rolle role"]],
  offers: [["club", "Verein", "text", true, "verein club team"], ["kind", "Art (Transfer/Leihe/Verlängerung)", "text", false, "art kind typ type"], ["fee", "Ablöse", "int", false, "abloese fee"], ["wage", "Gehalt/Woche", "int", true, "gehalt wage"], ["years", "Laufzeit (Jahre)", "int", true, "laufzeit jahre years"], ["signing_bonus", "Handgeld", "int", false, "handgeld signing"]],
  stats: [["season_label", "Saison", "text", true, "saison season"], ["club_name", "Verein", "text", true, "verein club"], ["competition", "Wettbewerb", "text", true, "wettbewerb competition"], ["apps", "Einsätze", "int", true, "einsaetze apps spiele"], ["goals", "Tore", "int", false, "tore goals"], ["assists", "Vorlagen", "int", false, "vorlagen assists"], ["minutes", "Minuten", "int", false, "minuten minutes"], ["rating", "Ø Note", "num", false, "note rating bewertung"], ["wins", "Siege", "int", false, "siege wins"], ["draws", "Remis", "int", false, "remis draws unentschieden"], ["losses", "Niederlagen", "int", false, "niederlagen losses"]],
  profile: [["overall", "GES", "int", false, "ges overall ovr"], ["potential", "Potenzial", "int", false, "potenzial potential"], ["market_value", "Marktwert", "int", false, "marktwert value"], ["wage", "Gehalt/Woche", "int", false, "gehalt wage"], ["contract_until", "Vertrag bis", "date", false, "vertragbis contract"], ["shirt_number", "Nummer", "int", false, "nummer number"], ["position", "Position", "pos", false, "position pos"]],
};
const POS_ALIAS: Record<string, string> = { GK: "TW", LB: "LV", LWB: "LV", LAV: "LV", CB: "IV", RB: "RV", RWB: "RV", RAV: "RV", CDM: "ZDM", CM: "ZM", LM: "LM", RM: "RM", CAM: "ZOM", LW: "LF", RW: "RF", CF: "MS", ST: "ST" };
const norm = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9/_]/g, "");

function convert(v: unknown, type: F[2]): unknown {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (type === "text") return s;
  if (type === "date") return parseDate(s);
  if (type === "int") { const n = parseNumber(s); return n == null ? null : Math.round(n); }
  if (type === "num") return parseNumber(s);
  if (type === "bool") return /^(1|ja|yes|true|x|derby)$/i.test(s);
  if (type === "venue") return /^(h|heim|home)/i.test(s) ? "H" : /^(a|aus|away|g|gast)/i.test(s) ? "A" : /^n/i.test(s) ? "N" : null;
  const p = s.toUpperCase();
  return (POSITIONS as readonly string[]).includes(p) ? p : (POS_ALIAS[p] ?? null);
}
export interface PreviewRow { values: Record<string, unknown>; errors: string[] }
/** Wandelt CSV oder JSON in prüfbare Zeilen um. Gespeichert wird hier nichts. */
export function previewImport(kind: ImportKind, text: string): { fields: { key: string; label: string; type: string; required: boolean }[]; rows: PreviewRow[]; unmapped: string[] } {
  const defs = FIELDS[kind], t = text.trim();
  let records: Record<string, unknown>[], headers: string[];
  if (/^[[{]/.test(t)) {
    let j: unknown;
    try { j = JSON.parse(t); } catch { throw new UserError("Die JSON-Daten sind ungültig."); }
    const l = Array.isArray(j) ? j : ((j as any).rows ?? (j as any).data ?? [j]);
    if (!Array.isArray(l) || l.some((x) => typeof x !== "object" || !x)) throw new UserError("Erwartet wird eine Liste von Objekten.");
    records = l as Record<string, unknown>[];
    headers = [...new Set(records.flatMap((r) => Object.keys(r)))];
  } else {
    const rows = parseCsv(t);
    if (rows.length < 2) throw new UserError("Es wurden keine Datenzeilen gefunden. Die erste Zeile muss Spaltennamen enthalten.");
    headers = rows[0]!;
    records = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
  }
  if (records.length > 1000) throw new UserError("Höchstens 1000 Zeilen pro Import.");
  const map = new Map<string, string>(), used = new Set<string>();
  for (const [key, label, , , alias] of defs) {
    const opts = [norm(key), norm(label), ...alias.split(" ").map(norm)], h = headers.find((x) => !used.has(x) && opts.includes(norm(x)));
    if (h) { map.set(key, h); used.add(h); }
  }
  const rows = records.map((r) => {
    const values: Record<string, unknown> = {}, errors: string[] = [];
    for (const [key, label, type, req] of defs) {
      const raw = map.has(key) ? r[map.get(key)!] : undefined, v = convert(raw, type);
      values[key] = v;
      if (v === null && (req || String(raw ?? "").trim())) errors.push(req && !String(raw ?? "").trim() ? `${label} fehlt` : `${label}: „${raw}“ nicht erkannt`);
    }
    return { values, errors };
  });
  return { fields: defs.map(([key, label, type, required]) => ({ key, label, type, required })), rows, unmapped: headers.filter((h) => !used.has(h)) };
}
/** Heuristische Zuordnung von OCR-Text eines Spielbildschirms. Ergebnis ist nur ein Vorschlag zur Prüfung. */
export function guessFromOcr(text: string, clubs: string[], own: string | null): { match: Record<string, unknown>; profile: Record<string, unknown>; lines: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), all = lines.join("\n"), n = (s: string) => norm(s).replace(/^(fc|sc|sv|vfb|vfl|tsg|1fc)|(fc|cf|ac)$/g, "");
  const m: Record<string, unknown> = {}, p: Record<string, unknown> = {};
  const score = all.match(/(?:^|\s)(\d{1,2})\s?[-:–]\s?(\d{1,2})(?=\s|$)/m), flat = norm(all);
  const found = clubs.map((c) => ({ c, i: flat.indexOf(n(c)) })).filter((x) => x.i >= 0 && n(x.c).length > 3).sort((a, b) => a.i - b.i), opp = found.find((x) => x.c !== own), me = found.find((x) => x.c === own);
  if (opp) m.opponent = opp.c;
  if (score) { const home = !me || !opp || me.i <= opp.i; m.venue = home ? "H" : "A"; m.gf = Number(score[home ? 1 : 2]); m.ga = Number(score[home ? 2 : 1]); }
  const num = (re: RegExp) => { const x = all.match(re); return x ? parseNumber(x[1]!) : null; };
  const pair = (re: RegExp) => { const l = lines.find((x) => re.test(x)); const v = l?.match(/\d+(?:[.,]\d+)?/g)?.map((x) => parseNumber(x)!); return v?.length ? v[m.venue === "A" ? v.length - 1 : 0]! : null; };
  for (const [k, re] of [["possession", /ballbesitz|possession/i], ["shots", /^\D*(sch[uü]sse|shots)\b(?!.*(tor|target))/i], ["passes", /p[aä]sse|passes/i], ["corners", /ecken|corners/i], ["fouls", /fouls/i], ["xg", /xg|erwartete tore|expected/i]] as const) { const v = pair(re); if (v != null) m[k] = v; }
  const set = (o: Record<string, unknown>, k: string, v: number | null, lo: number, hi: number) => { if (v != null && v >= lo && v <= hi) o[k] = v; };
  set(m, "rating", num(/(?:bewertung|rating|note)\D{0,12}(\d{1,2}[.,]\d)/i), 1, 10); set(m, "goals", num(/(?:^|\n)\D*\b(?:tore|goals)\b\D{0,8}(\d{1,2})\b/i), 0, 15); set(m, "assists", num(/(?:vorlagen|assists)\D{0,8}(\d{1,2})\b/i), 0, 15); set(m, "minutes", num(/(?:minuten|minutes)\D{0,8}(\d{1,3})\b/i), 0, 130);
  set(p, "overall", num(/(?:gesamt|overall|ges\b|ovr)\D{0,10}(\d{2})\b/i), 40, 99); set(p, "potential", num(/(?:potenzial|potential)\D{0,10}(\d{2})\b/i), 40, 99);
  set(p, "market_value", num(/(?:marktwert|value)\D{0,8}([\d.,]+\s?(?:mio\.?|m|k|tsd\.?)?)/i), 1000, 5e8); set(p, "wage", num(/(?:gehalt|wage)\D{0,8}([\d.,]+\s?(?:mio\.?|m|k|tsd\.?)?)/i), 50, 5e6);
  return { match: m, profile: p, lines };
}
export const matchInput = z.object({
  id: z.string().optional(), date: z.string().refine(isIsoDate, "Ungültiges Datum"), competition: z.string().trim().min(2, "Wettbewerb fehlt").max(80), competition_type: z.enum(COMPETITION_TYPES).optional(), opponent: z.string().trim().min(2, "Gegner fehlt").max(80), venue: z.enum(["H", "A", "N"]), team: z.enum(["club", "national"]).default("club"), round: z.string().max(60).nullish(), derby: z.boolean().default(false),
  gf: z.number().int().min(0).max(40), ga: z.number().int().min(0).max(40), pens: z.string().max(10).nullish(), minutes: z.number().int().min(0).max(130).nullish(), started: z.boolean().nullish(), goals: z.number().int().min(0).max(20).nullish(), assists: z.number().int().min(0).max(20).nullish(), rating: z.number().min(1).max(10).nullish(),
  yellow: z.number().int().min(0).max(2).nullish(), red: z.number().int().min(0).max(1).nullish(), captain: z.boolean().default(false), motm: z.boolean().default(false), injury: z.string().max(80).nullish(), injury_days: z.number().int().min(1).max(500).nullish(), special: z.string().max(600).nullish(), table_rank: z.number().int().min(1).max(40).nullish(),
  formation: z.string().max(12).nullish(), tactic: z.string().max(60).nullish(), possession: z.number().min(0).max(100).nullish(), shots: z.number().int().min(0).max(80).nullish(), shots_on: z.number().int().min(0).max(60).nullish(), opp_shots: z.number().int().min(0).max(80).nullish(), xg: z.number().min(0).max(15).nullish(), opp_xg: z.number().min(0).max(15).nullish(), passes: z.number().int().min(0).max(1500).nullish(), corners: z.number().int().min(0).max(40).nullish(), fouls: z.number().int().min(0).max(60).nullish(), attendance: z.number().int().min(0).max(200000).nullish(),
  lineup: z.array(z.object({ person_id: z.string(), started: z.boolean(), minutes: z.number().int().min(0).max(130), goals: z.number().int().min(0).max(15).default(0), assists: z.number().int().min(0).max(15).default(0), rating: z.number().min(1).max(10).nullish(), slot: z.string().max(8).nullish() })).max(23).optional(),
});
export const squadInput = z.object({ name: z.string().trim().min(2).max(80), position: z.enum(POSITIONS), overall: z.number().int().min(30).max(99).nullish(), potential: z.number().int().min(30).max(99).nullish(), age: z.number().int().min(14).max(50).nullish(), birth_date: z.string().refine(isIsoDate).nullish(), nationality: z.string().max(60).nullish(), shirt_number: z.number().int().min(1).max(99).nullish(), market_value: z.number().int().min(0).max(5e8).nullish(), wage: z.number().int().min(0).max(5e6).nullish(), contract_until: z.string().refine(isIsoDate).nullish(), squad_role: z.string().nullish().transform((v) => (SQUAD_ROLES as readonly string[]).includes(v ?? "") ? v : null) });
