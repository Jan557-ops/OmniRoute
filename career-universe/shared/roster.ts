import { POSITIONS } from "./constants.ts";

/** Positionskürzel, wie sie auf Englisch oder in anderen Schreibweisen im Spiel stehen. */
export const POS_ALIAS: Record<string, string> = { GK: "TW", LB: "LV", LWB: "LV", LAV: "LV", CB: "IV", RB: "RV", RWB: "RV", RAV: "RV", CDM: "ZDM", CM: "ZM", LM: "LM", RM: "RM", CAM: "ZOM", LW: "LF", LA: "LF", RW: "RF", RA: "RF", CF: "MS", ST: "ST" };
export const positionOf = (s: string): string | null => { const p = s.trim().toUpperCase(); return (POSITIONS as readonly string[]).includes(p) ? p : (POS_ALIAS[p] ?? null); };
export type Place = "start" | "bench" | "reserve";
export const PLACE_LABEL: Record<Place, string> = { start: "Startelf", bench: "Bank", reserve: "Reserve" };
export interface RosterRow { name: string; position?: string; overall?: number; shirt_number?: number; lineup?: Place }
const HEAD: [RegExp, Place][] = [[/^(startelf|start-?11|starting|aufstellung|stammelf)\b/i, "start"], [/^(bank|ersatzbank|auswechselbank|ersatz|bench)\b/i, "bench"], [/^(reserven?|reserves|tribüne)\b/i, "reserve"]];
/** Liest eine getippte Liste, ein Spieler pro Zeile: Name, Position, Rating, #Nummer in beliebiger Reihenfolge. Überschriften wie „Bank“ gelten bis zur nächsten. */
export function parseRoster(text: string): RosterRow[] {
  const out: RosterRow[] = []; let place: Place | undefined;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/^[\s•*·-]+/, "").trim(); if (!line) continue;
    const head = HEAD.find(([r]) => r.test(line));
    if (head) { place = head[1]; line = line.replace(/^[^:]*:?/, (x) => (x.endsWith(":") ? "" : x)).trim(); if (!line || HEAD.some(([r]) => r.test(line))) continue; }
    // „Bank: Name 80, Name 78“ steht in einer Zeile. Dann trennen Kommas die Spieler, sonst die Angaben zu einem.
    const parts = line.split(/\s*[,;]\s*/).filter(Boolean), many = parts.length > 1 && parts.every((p) => /\p{L}{3,}/u.test(p));
    for (const part of many ? parts : [line]) {
      const r: RosterRow = { name: "", ...(place ? { lineup: place } : {}) }, words: string[] = [];
      for (const w of part.split(/[\s,;|/()]+/).filter(Boolean)) {
        const no = /^#(\d{1,2})$/.exec(w), n = /^\d{1,2}$/.test(w) ? Number(w) : null, pos = w === w.toUpperCase() ? positionOf(w) : null;
        if (no) r.shirt_number = Number(no[1]); else if (n != null && n >= 40 && !r.overall) r.overall = n; else if (n != null && n > 0) r.shirt_number ??= n; else if (pos && !r.position) r.position = pos; else if (!/^(ges|ovr|rating|nr\.?)$/i.test(w)) words.push(w);
      }
      r.name = words.join(" ").replace(/[^\p{L}\p{M}'’. -]/gu, "").trim();
      if (r.name.length > 1) out.push(r);
    }
  }
  return out;
}
