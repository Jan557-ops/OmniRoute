/** Runden eines Wettbewerbs. Gespeichert wird der lesbare Text, z. B. „Halbfinale, Hinspiel“. */
export const KO = ["Playoffs", "1. Runde", "2. Runde", "3. Runde", "Sechzehntelfinale", "Achtelfinale", "Viertelfinale", "Halbfinale", "Spiel um Platz 3", "Finale"] as const;
export const LEGS = ["Hinspiel", "Rückspiel"] as const;
const BEFORE: Record<string, string[]> = { cup: ["Qualifikation"], continental: ["Qualifikation", "Ligaphase", "Gruppenphase"], international: ["Gruppenphase", "Qualifikation"], league: ["Playoffs", "Relegation", "Letzter Spieltag"], friendly: ["Testspiel"] };
/** Auswahl passend zur Art des Wettbewerbs. */
export const roundsFor = (type: string): string[] => (type === "league" ? [...BEFORE.league!, "Halbfinale", "Finale"] : type === "friendly" ? BEFORE.friendly! : [...(BEFORE[type] ?? BEFORE.continental!), ...KO]);
export const split = (round?: string | null): { name: string; leg: string } => { const [name = "", leg = ""] = (round ?? "").split(/,\s*/); return LEGS.includes(leg as "Hinspiel") ? { name, leg } : { name: round ?? "", leg: "" }; };
export const join = (name: string, leg: string) => (name && leg ? `${name}, ${leg}` : name);
/** Hin- und Rückspiel gibt es nur in Runden, die so gespielt werden können. */
export const twoLegs = (name: string) => ["Playoffs", "Relegation", "Qualifikation", "Sechzehntelfinale", "Achtelfinale", "Viertelfinale", "Halbfinale"].includes(name);
const WORDS: [RegExp, string][] = [
  [/(1\/8|round of 16|last 16|8e|huiti[eè]me|achtel)/i, "Achtelfinale"], [/(1\/16|round of 32|last 32|16e|seizi[eè]me|sechzehntel)/i, "Sechzehntelfinale"], [/(1\/4|quarter|quart|viertel)/i, "Viertelfinale"], [/(1\/2|semi|demi|halb)/i, "Halbfinale"],
  [/(third place|platz 3|platz drei|3rd place)/i, "Spiel um Platz 3"], [/play-?\s?offs?|zwischenrunde|barrage/i, "Playoffs"], [/league phase|ligaphase/i, "Ligaphase"], [/group|gruppe|poule/i, "Gruppenphase"], [/^(the )?final[es]?$|^endspiel$/i, "Finale"],
];
/** Bringt fremde Schreibweisen (Import, Foto) auf die hier benutzten Namen. Unbekanntes bleibt, wie es ist. */
export function normRound(t?: string | null): string | null {
  const s = (t ?? "").trim(); if (!s) return null;
  const leg = /hinspiel|1st leg|first leg|aller\b/i.test(s) ? "Hinspiel" : /rückspiel|2nd leg|second leg|retour/i.test(s) ? "Rückspiel" : "", bare = s.replace(/[,(–-]?\s*(hinspiel|rückspiel|1st leg|first leg|2nd leg|second leg|match aller|match retour|aller|retour)\)?/i, "").trim();
  const hit = /spieltag|matchday/i.test(bare) ? undefined : WORDS.find(([re]) => re.test(bare))?.[1];
  return join(hit ?? bare, leg) || null;
}
const SUPER = /super\s?(cup|coupe|copa)|supercopa|supercoppa|trophée des champions|community shield/i;
export const isFinal = (comp: string, type: string, round?: string | null) => type !== "friendly" && type !== "league" && (split(round).name === "Finale" || (!round && SUPER.test(comp)));
/** 0 Alltag, 1 K.-o.-Spiel, 2 ab Viertelfinale, 3 Finale. */
export function weight(comp: string, type: string, round?: string | null): 0 | 1 | 2 | 3 {
  if (isFinal(comp, type, round) || (type !== "friendly" && split(round).name === "Finale")) return 3;
  const n = split(round).name;
  return ["Viertelfinale", "Halbfinale"].includes(n) ? 2 : (KO as readonly string[]).includes(n) || n === "Relegation" ? 1 : 0;
}
/** Bekannte Namen erkennen, damit ein abfotografierter Wettbewerb nicht als irgendein Pokal gilt. */
export const typeOf = (name: string): string | undefined => (/champions league|europa league|conference league|uefa supercup|libertadores/i.test(name) ? "continental" : /nations league|weltmeisterschaft|europameisterschaft|world cup|länderspiel|qualifikation/i.test(name) ? "international" : /freundschaft|testspiel|friendly/i.test(name) ? "friendly" : undefined);
