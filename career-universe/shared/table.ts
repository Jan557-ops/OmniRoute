/** Der eigene Verein in einer eingetragenen Tabelle. EA FC und der Nutzer kürzen Namen gern ab („PSG“, „Bayern“). */
interface Club { name: string; short?: string | null }
const words = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w.length > 2 && !/^\d+$/.test(w) && !["fsv", "tsg", "vfl", "vfb", "ssc", "club", "real", "sporting"].includes(w));
export function ownRow<T extends { team: string }>(rows: T[], club?: Club | null): T | undefined {
  if (!club?.name) return undefined;
  const low = (t: string) => t.trim().toLowerCase(), exact = rows.find((r) => low(r.team) === low(club.name)) ?? (club.short ? rows.find((r) => low(r.team) === low(club.short!)) : undefined);
  if (exact) return exact;
  const own = words(club.name), hit = rows.filter((r) => { const w = words(r.team); return w.length > 0 && (w.every((x) => own.includes(x)) || own.every((x) => w.includes(x))) && !(w.length < own.length && AMBIGUOUS.has(w.join(" "))); });
  return hit.length === 1 ? hit[0] : undefined;
}
/** Städte mit zwei Vereinen: Der Stadtname allein sagt nicht, wer gemeint ist. */
const AMBIGUOUS = new Set(["manchester", "madrid", "paris", "berlin", "hamburg", "wien", "istanbul", "lisboa", "milano", "london", "sevilla"]);
/** Vereine je Liga mit einfacher Hin- und Rückrunde. Ligen mit Endrunde fehlen absichtlich, dort entscheidet die Tabelle allein nichts. */
const TEAMS: Record<string, number> = { Bundesliga: 18, "2. Bundesliga": 18, "3. Liga": 20, "Premier League": 20, "EFL Championship": 24, LaLiga: 20, "Serie A": 20, "Ligue 1": 18, Eredivisie: 18, "Liga Portugal": 18, "Süper Lig": 18, "Saudi Pro League": 18 };
interface Standing { team: string; rank: number; played: number; points: number }
/** Erst wenn dich keiner mehr einholen kann, bist du Meister. */
export function isChampion(league: string, rows: Standing[], club?: Club | null): boolean {
  const n = TEAMS[league], own = ownRow(rows, club); if (!n || !own || own.rank !== 1 || !own.points || rows.length < 2) return false;
  const total = 2 * (Math.max(n, rows.length) - 1), left = (r: Standing) => Math.max(0, total - r.played);
  if (own.points > own.played * 3 || !rows.some((r) => r.rank === 2)) return false;
  return rows.every((r) => r === own || r.points + 3 * left(r) < own.points || (r.points <= own.points && !left(r) && !left(own)));
}
