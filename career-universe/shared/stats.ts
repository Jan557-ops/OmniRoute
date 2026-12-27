/** Reine Statistikfunktionen – rechnen ausschließlich auf gespeicherten Spielen (und optional übernommenen Vorab-Werten). */
export interface StatMatch {
  id?: string; date: string; status?: string; team?: string; opponent?: string; gf: number; ga: number; minutes?: number | null; goals?: number | null; assists?: number | null;
  rating?: number | null; yellow?: number | null; red?: number | null; motm?: number | boolean | null; venue?: string; [k: string]: any;
}
export interface Totals {
  matches: number; apps: number; goals: number; assists: number; minutes: number; rating: number | null; wins: number; draws: number; losses: number; gf: number; ga: number;
  yellow: number; red: number; motm: number; cleanSheets: number; winRate: number; pointsPerGame: number; goalsPer90: number; contributionsPer90: number; minutesPerGoal: number | null;
}
export interface Baseline { apps: number; goals: number; assists: number; minutes: number; rating?: number | null; wins: number; draws: number; losses: number; yellow: number; red: number }

const r2 = (n: number) => Math.round(n * 100) / 100;
/** `mode` entscheidet, was als Einsatz zählt: Spieler nur mit Minuten, Trainer jedes Spiel. */
export function aggregate(matches: StatMatch[], mode: "player" | "coach" = "player", baselines: Baseline[] = []): Totals {
  const t = { matches: 0, apps: 0, goals: 0, assists: 0, minutes: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, yellow: 0, red: 0, motm: 0, cleanSheets: 0 };
  let rs = 0, rn = 0;
  for (const m of matches) {
    if (m.status && m.status !== "played") continue;
    t.matches++;
    const played = mode === "coach" || (m.minutes ?? 0) > 0;
    // Bilanz zählt für Spieler nur bei eigenem Einsatz – sonst würde die Karrierequote fremde Spiele enthalten.
    if (played) {
      t.apps++;
      if (m.gf > m.ga) t.wins++; else if (m.gf < m.ga) t.losses++; else t.draws++;
      if (m.ga === 0) t.cleanSheets++;
      t.goals += m.goals ?? 0; t.assists += m.assists ?? 0; t.minutes += m.minutes ?? 0; t.yellow += m.yellow ?? 0; t.red += m.red ?? 0; t.motm += +(m.motm ?? 0);
      if (m.rating != null) { rs += m.rating; rn++; }
    }
    t.gf += m.gf; t.ga += m.ga;
  }
  for (const b of baselines) {
    t.matches += b.apps; t.apps += b.apps; t.goals += b.goals; t.assists += b.assists; t.minutes += b.minutes; t.wins += b.wins; t.draws += b.draws; t.losses += b.losses; t.yellow += b.yellow; t.red += b.red;
    if (b.rating != null) { rs += b.rating * b.apps; rn += b.apps; }
  }
  const decided = t.wins + t.draws + t.losses;
  return {
    ...t, rating: rn ? r2(rs / rn) : null, winRate: decided ? r2((t.wins / decided) * 100) : 0, pointsPerGame: decided ? r2((t.wins * 3 + t.draws) / decided) : 0,
    goalsPer90: t.minutes ? r2((t.goals / t.minutes) * 90) : 0, contributionsPer90: t.minutes ? r2(((t.goals + t.assists) / t.minutes) * 90) : 0, minutesPerGoal: t.goals ? Math.round(t.minutes / t.goals) : null,
  };
}
export function groupBy<T>(list: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) { const k = key(x); (m.get(k) ?? m.set(k, []).get(k)!).push(x); }
  return m;
}
function longest(ms: StatMatch[], ok: (m: StatMatch) => boolean) {
  let best = 0, cur = 0;
  for (const m of ms) { cur = ok(m) ? cur + 1 : 0; best = Math.max(best, cur); }
  return { best, current: cur };
}
export interface RecordEntry { key: string; label: string; value: string; detail?: string }
export function records(matches: StatMatch[], mode: "player" | "coach"): RecordEntry[] {
  const ms = matches.filter((m) => m.status === "played" && (mode === "coach" || (m.minutes ?? 0) > 0)).sort((a, b) => a.date.localeCompare(b.date));
  if (!ms.length) return [];
  const desc = (m: StatMatch) => `${m.gf}:${m.ga} gegen ${m.opponent} am ${m.date.split("-").reverse().join(".")}`;
  const max = (f: (m: StatMatch) => number) => ms.reduce((a, b) => (f(b) > f(a) ? b : a));
  const out: RecordEntry[] = [];
  const n = (k: number) => `${k} ${k === 1 ? "Spiel" : "Spiele"}`;
  if (mode === "player") {
    const g = max((m) => m.goals ?? 0), a = max((m) => m.assists ?? 0), r = max((m) => m.rating ?? 0);
    if (g.goals) out.push({ key: "goals", label: "Meiste Tore in einem Spiel", value: String(g.goals), detail: desc(g) });
    if (a.assists) out.push({ key: "assists", label: "Meiste Vorlagen in einem Spiel", value: String(a.assists), detail: desc(a) });
    if (r.rating) out.push({ key: "rating", label: "Beste Spielbewertung", value: r.rating.toLocaleString("de-DE"), detail: desc(r) });
    const s = longest(ms, (m) => (m.goals ?? 0) > 0), c = longest(ms, (m) => (m.goals ?? 0) + (m.assists ?? 0) > 0);
    if (s.best > 1) out.push({ key: "scoring", label: "Längste Torserie", value: n(s.best), detail: s.current ? `aktuell ${n(s.current)}` : undefined });
    if (c.best > 1) out.push({ key: "contrib", label: "Längste Serie mit Torbeteiligung", value: n(c.best), detail: c.current ? `aktuell ${n(c.current)}` : undefined });
  }
  const w = longest(ms, (m) => m.gf > m.ga), u = longest(ms, (m) => m.gf >= m.ga), big = max((m) => m.gf - m.ga), low = max((m) => m.ga - m.gf);
  if (w.best > 1) out.push({ key: "wins", label: "Längste Siegesserie", value: n(w.best), detail: w.current ? `aktuell ${n(w.current)}` : undefined });
  if (u.best > 1) out.push({ key: "unbeaten", label: "Längste ungeschlagene Serie", value: n(u.best), detail: u.current ? `aktuell ${n(u.current)}` : undefined });
  if (big.gf > big.ga) out.push({ key: "bigwin", label: "Höchster Sieg", value: `${big.gf}:${big.ga}`, detail: desc(big) });
  if (low.ga > low.gf) out.push({ key: "bigloss", label: "Höchste Niederlage", value: `${low.gf}:${low.ga}`, detail: desc(low) });
  return out;
}
