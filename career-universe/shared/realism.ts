import type { RealismLevel } from "./constants.ts";

export interface RealismConfig {
  mvMatchCapPct: number; mvYearUpPct: number; mvYearDownPct: number; sponsorFactor: number; sponsorMaxWageSharePct: number; offersPerWindow: number;
  interestPerWeek: number; eventsPerMonth: number; minDaysBetweenEvents: number; rareFactor: number; taxRatePct: number; livingBase: number; livingPct: number;
  purchaseCostPct: number; relationVolatility: number; interviewChancePct: number; followerGrowth: number; boardPatience: number; negotiationEase: number; rumorsPerMonth: number; momentsPerWeek: number;
}
export const REALISM: Record<RealismLevel, RealismConfig> = {
  relaxed: { mvMatchCapPct: 4, mvYearUpPct: 200, mvYearDownPct: 40, sponsorFactor: 1.5, sponsorMaxWageSharePct: 120, offersPerWindow: 5, interestPerWeek: 0.7, eventsPerMonth: 3, minDaysBetweenEvents: 5, rareFactor: 1.5, taxRatePct: 35, livingBase: 1500, livingPct: 4, purchaseCostPct: 4, relationVolatility: 0.8, interviewChancePct: 35, followerGrowth: 1.4, boardPatience: 1.4, negotiationEase: 1.25, rumorsPerMonth: 3, momentsPerWeek: 3 },
  realistic: { mvMatchCapPct: 2.5, mvYearUpPct: 120, mvYearDownPct: 50, sponsorFactor: 1, sponsorMaxWageSharePct: 60, offersPerWindow: 3, interestPerWeek: 0.45, eventsPerMonth: 2.2, minDaysBetweenEvents: 7, rareFactor: 1, taxRatePct: 42, livingBase: 2000, livingPct: 6, purchaseCostPct: 8, relationVolatility: 1, interviewChancePct: 28, followerGrowth: 1, boardPatience: 1, negotiationEase: 1, rumorsPerMonth: 2, momentsPerWeek: 3 },
  hardcore: { mvMatchCapPct: 1.5, mvYearUpPct: 70, mvYearDownPct: 60, sponsorFactor: 0.7, sponsorMaxWageSharePct: 35, offersPerWindow: 2, interestPerWeek: 0.3, eventsPerMonth: 1.8, minDaysBetweenEvents: 9, rareFactor: 0.6, taxRatePct: 47, livingBase: 2500, livingPct: 8, purchaseCostPct: 11, relationVolatility: 1.3, interviewChancePct: 25, followerGrowth: 0.75, boardPatience: 0.75, negotiationEase: 0.8, rumorsPerMonth: 1.5, momentsPerWeek: 3 },
};
export const REALISM_FIELDS: { key: keyof RealismConfig; label: string; hint: string; min: number; max: number; step: number; group: string }[] = [
  { key: "mvMatchCapPct", label: "Max. Marktwertsprung pro Spiel (%)", hint: "Obergrenze der Veränderung nach einer einzelnen Begegnung", min: 0, max: 15, step: 0.5, group: "Marktwert" },
  { key: "mvYearUpPct", label: "Max. Marktwertanstieg in 12 Monaten (%)", hint: "Deckelt den Anstieg gegenüber dem Wert vor einem Jahr", min: 10, max: 500, step: 10, group: "Marktwert" },
  { key: "mvYearDownPct", label: "Max. Marktwertverlust in 12 Monaten (%)", hint: "Untergrenze gegenüber dem Wert vor einem Jahr", min: 5, max: 90, step: 5, group: "Marktwert" },
  { key: "sponsorFactor", label: "Höhe der Sponsorenangebote", hint: "1 = realistisches Niveau", min: 0, max: 5, step: 0.1, group: "Finanzen" },
  { key: "sponsorMaxWageSharePct", label: "Sponsoring: max. Anteil am Gehalt (%)", hint: "Alle Sponsoren zusammen überschreiten diesen Anteil nicht", min: 0, max: 300, step: 5, group: "Finanzen" },
  { key: "taxRatePct", label: "Steuersatz (%)", hint: "Pauschal auf alle steuerpflichtigen Einnahmen", min: 0, max: 70, step: 1, group: "Finanzen" },
  { key: "livingBase", label: "Lebenshaltung Sockelbetrag (€/Monat)", hint: "Fester Teil der Lebenshaltungskosten", min: 0, max: 20000, step: 100, group: "Finanzen" },
  { key: "livingPct", label: "Lebenshaltung (% vom Nettogehalt)", hint: "Variabler Teil: Der Lebensstil wächst mit", min: 0, max: 50, step: 1, group: "Finanzen" },
  { key: "purchaseCostPct", label: "Kaufnebenkosten Immobilien (%)", hint: "Notar, Steuer, Makler", min: 0, max: 20, step: 1, group: "Finanzen" },
  { key: "offersPerWindow", label: "Max. Angebote pro Transferfenster", hint: "Simulierte Angebote, nicht Ingame-Angebote", min: 0, max: 15, step: 1, group: "Transfers" },
  { key: "interestPerWeek", label: "Neues Vereinsinteresse pro Woche", hint: "Wahrscheinlichkeit je Woche", min: 0, max: 2, step: 0.05, group: "Transfers" },
  { key: "rumorsPerMonth", label: "Max. Transfergerüchte pro Monat", hint: "Begrenzt Gerüchtemeldungen", min: 0, max: 10, step: 0.5, group: "Transfers" },
  { key: "negotiationEase", label: "Verhandlungsspielraum", hint: "Höher = Gegenseite gibt eher nach", min: 0.3, max: 2, step: 0.05, group: "Transfers" },
  { key: "eventsPerMonth", label: "Story-Ereignisse pro Monat", hint: "Erwartungswert vor Häufigkeitseinstellung", min: 0, max: 10, step: 0.2, group: "Story" },
  { key: "momentsPerWeek", label: "Kleine Entscheidungen pro Woche", hint: "Autogramm geben, Wette annehmen, Trikot tauschen. 0 schaltet sie ab", min: 0, max: 7, step: 0.5, group: "Story" },
  { key: "minDaysBetweenEvents", label: "Mindestabstand Story-Ereignisse (Tage)", hint: "Verhindert künstliches Dauerdrama", min: 0, max: 60, step: 1, group: "Story" },
  { key: "rareFactor", label: "Häufigkeit außergewöhnlicher Ereignisse", hint: "1 = realistisch", min: 0, max: 3, step: 0.1, group: "Story" },
  { key: "relationVolatility", label: "Beziehungsdynamik", hint: "Wie stark Beziehungen auf Ereignisse reagieren", min: 0.2, max: 3, step: 0.1, group: "Soziales" },
  { key: "interviewChancePct", label: "Interviewanfragen nach Spielen (%)", hint: "Grundwahrscheinlichkeit", min: 0, max: 100, step: 1, group: "Soziales" },
  { key: "followerGrowth", label: "Follower-Wachstum", hint: "1 = realistisch", min: 0, max: 5, step: 0.05, group: "Soziales" },
  { key: "boardPatience", label: "Geduld des Vorstands", hint: "Höher = langsamerer Vertrauensverlust (Trainer)", min: 0.3, max: 3, step: 0.05, group: "Trainer" },
];
export const FREQUENCY_FACTOR: Record<string, number> = { low: 0.5, normal: 1, high: 1.8 };
