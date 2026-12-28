import { addDays } from "./dates.ts";

/** Hintergründe. Jeder ist eine Grundfarbe, daraus entstehen alle Flächen mit derselben Helligkeit. So bleibt die Schrift immer gleich gut lesbar. */
export type Pattern = "licht" | "sterne" | "streifen" | "netz" | "ruhig";
export interface Look { id: string; name: string; hex: string; glow: string; pattern: Pattern; dim?: number }
export const LOOKS: Look[] = [
  { id: "standard", name: "Standard", hex: "#5b6b7c", glow: "#5b6b7c", pattern: "ruhig" },
  { id: "blau", name: "Dunkelblau", hex: "#123a9c", glow: "#2f6bff", pattern: "streifen" },
  { id: "koenigsklasse", name: "Königsklasse", hex: "#241db4", glow: "#7a6bff", pattern: "sterne" },
  { id: "schwarz", name: "Schwarz", hex: "#7a7a7a", glow: "#d9b45a", pattern: "licht", dim: 0.3 },
  { id: "orange", name: "Orange", hex: "#8a4310", glow: "#ff8a1f", pattern: "streifen" },
  { id: "gruen", name: "Rasengrün", hex: "#12603a", glow: "#3fbf7f", pattern: "netz" },
  { id: "rot", name: "Dunkelrot", hex: "#8c1526", glow: "#ff4d5e", pattern: "licht" },
  { id: "gold", name: "Schwarz-Gold", hex: "#6b5a2e", glow: "#f6c85f", pattern: "licht", dim: 0.6 },
  { id: "tuerkis", name: "Türkis", hex: "#0f5f6b", glow: "#4fd6e0", pattern: "netz" },
];
export type LookKind = "liga" | "cl" | "europa" | "pokal" | "land" | "test" | "frei";
export const LOOK_KINDS: Record<LookKind, [label: string, hint: string, start: string]> = {
  liga: ["Liga", "Ligue 1, Bundesliga und jede andere Liga", "blau"], cl: ["Champions League", "Auch beim UEFA Supercup", "koenigsklasse"], europa: ["Europa & Conference League", "Donnerstags in Europa", "orange"], pokal: ["Pokal & Supercup", "Alle nationalen Pokale", "schwarz"],
  land: ["Nationalmannschaft", "Länderspiele und Turniere", "gold"], test: ["Testspiele", "Vorbereitung und Freundschaftsspiele", "gruen"], frei: ["Ohne Spiel", "Wenn die nächsten sieben Tage nichts ansteht", "standard"],
};
export const KINDS = Object.keys(LOOK_KINDS) as [LookKind, ...LookKind[]];
export interface LookSettings { mode?: "auto" | "fest"; fest?: string; by?: Partial<Record<LookKind, string>> }
export const isLook = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v) || LOOKS.some((l) => l.id === v);
/** Zu welchem Topf ein Wettbewerb gehört. Der Name geht vor, weil eigene Einträge manchmal als „Pokal“ angelegt sind. */
export const kindOf = (comp: string, type: string, team?: string): LookKind => (team === "national" || type === "international" ? "land" : /europa league|conference league/i.test(comp) ? "europa" : /champions league|uefa.*super/i.test(comp) ? "cl" : type === "continental" ? "europa" : type === "friendly" ? "test" : type === "league" ? "liga" : "pokal");
/** Das Spiel, das die Woche bestimmt: heute, sonst das nächste in den kommenden sieben Tagen. */
export const weekGame = <T extends { date: string }>(today: string, games: T[]): T | undefined => games.filter((g) => g.date >= today && g.date <= addDays(today, 6)).sort((a, b) => a.date.localeCompare(b.date))[0];
export const lookFor = (s: LookSettings | null | undefined, kind: LookKind): string => { const v = s?.mode === "fest" ? s.fest : s?.by?.[kind]; return v && isLook(v) ? v : LOOK_KINDS[kind][2]; };
export const lookOf = (v: string): Look => LOOKS.find((l) => l.id === v) ?? { id: v, name: "Eigene Farbe", hex: v, glow: v, pattern: "licht" };

const lin = (h: string) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const hex = (c: number[]) => "#" + c.map((v) => { const x = Math.max(0, Math.min(1, v)); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0"); }).join("");
export const luminance = (h: string) => { const [r, g, b] = lin(h) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number]; return (x + 0.05) / (y + 0.05); };
/** Die Flächen im Standard. Daran richten sich alle anderen aus. */
export const SURFACES = { deep: "#0a0d11", pitch: "#0e1217", panel: "#151b22", raised: "#1c242d", line: "#28323d", edge: "#3a4754" } as const;
export function surfaces(v: string): Record<keyof typeof SURFACES, string> {
  const l = lookOf(v), out = { ...SURFACES } as Record<keyof typeof SURFACES, string>; if (l.id === "standard") return out;
  const c = lin(l.hex), grey = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, soft = c.map((x) => x * 0.88 + (grey || 0.02) * 0.12), own = 0.2126 * soft[0]! + 0.7152 * soft[1]! + 0.0722 * soft[2]! || 0.02;
  for (const k of Object.keys(SURFACES) as (keyof typeof SURFACES)[]) { const f = (luminance(SURFACES[k]) * (k === "line" || k === "edge" ? 0.5 + (l.dim ?? 1) / 2 : (l.dim ?? 1))) / own; out[k] = hex(soft.map((x) => x * f)); }
  return out;
}
