/**
 * Echte Spielpläne zum Nachladen. Nur Termine und Gegner, keine Ergebnisse: Wie die Spiele in der Karriere ausgingen, weiß nur der Nutzer.
 * Quellen: Wikipedia (Saisonseiten 2026/27 von Union und den Gegnern), fc-union-berlin.de, hessenschau.de. Stand 27.12.2026.
 * Spieltage 24 bis 34 waren da noch nicht genau angesetzt; ein ~ vor dem Datum steht für einen Tag aus dem vorgesehenen Zeitraum.
 * Format: Runde|Datum|Ort|Gegner
 */
export interface Schedule { club: string; season: string; games: { competition: string; round: string; date: string; loose: boolean; venue: "H" | "A"; opponent: string }[] }
const parse = (club: string, season: string, league: string, cup: string, raw: string): Schedule => ({ club, season, games: raw.split("\n").map((l) => { const [r, d, venue, opponent] = l.split("|") as [string, string, "H" | "A", string]; return { competition: /^\d+$/.test(r) ? league : cup, round: /^\d+$/.test(r) ? `${r}. Spieltag` : r, date: d.replace("~", ""), loose: d.startsWith("~"), venue, opponent }; }) });
export const SCHEDULES: Schedule[] = [parse("1. FC Union Berlin", "2026/27", "Bundesliga", "DFB-Pokal", `1. Runde|2026-08-23|A|Eintracht Braunschweig
1|2026-08-29|H|Eintracht Frankfurt
2|2026-09-05|A|Bayer 04 Leverkusen
3|2026-09-11|H|FC Schalke 04
4|2026-09-18|A|FC Bayern München
5|2026-10-10|H|SV Elversberg
6|2026-10-17|H|Borussia Dortmund
7|2026-10-24|A|FC Augsburg
2. Runde|2026-10-27|A|1. FC Köln
8|2026-11-01|H|1. FC Köln
9|2026-11-08|A|SC Freiburg
10|2026-11-21|H|RB Leipzig
11|2026-11-28|A|1. FSV Mainz 05
12|2026-12-05|H|Hamburger SV
13|2026-12-12|A|VfB Stuttgart
14|2026-12-20|H|TSG Hoffenheim
15|2027-01-10|A|SV Werder Bremen
16|2027-01-13|H|SC Paderborn 07
17|2027-01-16|A|Borussia Mönchengladbach
18|2027-01-24|A|Eintracht Frankfurt
19|2027-01-30|H|Bayer 04 Leverkusen
20|2027-02-06|A|FC Schalke 04
21|2027-02-13|H|FC Bayern München
22|2027-02-20|A|SV Elversberg
23|2027-02-27|A|Borussia Dortmund
24|~2027-03-03|H|FC Augsburg
25|~2027-03-06|A|1. FC Köln
26|~2027-03-13|H|SC Freiburg
27|~2027-03-20|A|RB Leipzig
28|~2027-04-03|H|1. FSV Mainz 05
29|~2027-04-10|A|Hamburger SV
30|~2027-04-17|H|VfB Stuttgart
31|~2027-04-24|A|TSG Hoffenheim
32|~2027-05-08|H|SV Werder Bremen
33|~2027-05-15|A|SC Paderborn 07
34|2027-05-22|H|Borussia Mönchengladbach`)];
