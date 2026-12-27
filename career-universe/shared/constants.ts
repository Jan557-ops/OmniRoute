export const MODES = ["player", "coach"] as const;
export type Mode = (typeof MODES)[number];
export const POSITIONS = ["TW","LV","IV","RV","ZDM","ZM","LM","RM","ZOM","LF","RF","MS","ST"] as const;
export type Position = (typeof POSITIONS)[number];
export const POSITION_GROUP: Record<string, "GK" | "DEF" | "MID" | "ATT"> = {
  TW: "GK", LV: "DEF", IV: "DEF", RV: "DEF", ZDM: "MID", ZM: "MID", LM: "MID", RM: "MID", ZOM: "MID", LF: "ATT", RF: "ATT", MS: "ATT", ST: "ATT",
};
export const FORMATIONS = ["4-2-3-1","4-3-3","4-4-2","4-1-2-1-2","4-1-4-1","4-5-1","3-5-2","3-4-3","3-4-2-1","5-3-2","5-2-3","4-2-2-2","4-3-2-1","4-4-1-1"] as const;
export const PHILOSOPHIES = ["Ballbesitz","Gegenpressing","Umschaltspiel","Tiefer Block","Flügelspiel","Direktes Spiel"] as const;
export const REALISM_LEVELS = ["relaxed", "realistic", "hardcore"] as const;
export type RealismLevel = (typeof REALISM_LEVELS)[number];
export const REALISM_LABEL: Record<RealismLevel, string> = { relaxed: "Entspannt", realistic: "Realistisch", hardcore: "Hardcore" };
export const DIFFICULTIES = ["Nicht angegeben","Amateur","Halbprofi","Profi","Weltklasse","Legende","Ultimativ"] as const;
export const FREQUENCIES = ["low", "normal", "high"] as const;
export const FREQUENCY_LABEL: Record<string, string> = { low: "Selten", normal: "Ausgewogen", high: "Häufig" };
export const INFO_CLASS = ["confirmed", "simulated", "rumor", "planned"] as const;
export type InfoClass = (typeof INFO_CLASS)[number];
export const INFO_CLASS_LABEL: Record<InfoClass, string> = {
  confirmed: "Bestätigt (EA FC)", simulated: "Simuliert", rumor: "Gerücht", planned: "Geplant",
};
export const COMPETITION_TYPES = ["league","cup","continental","international","friendly"] as const;
export const COMPETITION_TYPE_LABEL: Record<string, string> = {
  league: "Liga", cup: "Pokal", continental: "Europapokal", international: "Länderspiel", friendly: "Testspiel",
};
export const ROLE_LABEL: Record<string, string> = {
  self: "Du", coach: "Trainer", teammate: "Mitspieler", agent: "Berater", board: "Vereinsführung", director: "Sportdirektor",
  journalist: "Journalist", sponsor: "Sponsor", friend: "Freundeskreis", family: "Familie", national_coach: "Nationaltrainer",
  squad: "Kader", staff: "Trainerteam", rival: "Konkurrent", former: "Weggefährte", fan: "Fanvertretung",
};
export const STAFF_LABEL: Record<string, string> = {
  assistant: "Co-Trainer", director: "Sportdirektor", goalkeeping: "Torwarttrainer", fitness: "Athletiktrainer", scout: "Scout", analyst: "Analyst",
};
export const SQUAD_ROLES = ["Schlüsselspieler","Stammspieler","Rotationsspieler","Ergänzungsspieler","Perspektivspieler"] as const;
export const NATIONS = ["Deutschland","Österreich","Schweiz","England","Schottland","Wales","Irland","Frankreich","Spanien","Portugal","Italien","Niederlande","Belgien","Dänemark","Norwegen","Schweden","Finnland","Island","Polen","Tschechien","Slowakei","Ungarn","Kroatien","Serbien","Slowenien","Bosnien-Herzegowina","Albanien","Kosovo","Griechenland","Türkei","Rumänien","Bulgarien","Ukraine","Georgien","USA","Kanada","Mexiko","Brasilien","Argentinien","Uruguay","Kolumbien","Chile","Ecuador","Peru","Paraguay","Venezuela","Marokko","Algerien","Tunesien","Ägypten","Senegal","Ghana","Nigeria","Kamerun","Elfenbeinküste","Mali","DR Kongo","Südafrika","Japan","Südkorea","Australien","Iran","Saudi-Arabien","China","Indien","Neuseeland"] as const;
export const AI_ROLES: Record<string, string> = {
  agent: "Spielerberater", journalist: "Journalist", coach: "Trainer", assistant: "Co-Trainer", director: "Sportdirektor",
  president: "Vereinspräsident", teammate: "Mitspieler", fan: "Fanvertretung", finance: "Finanzberater", chronicler: "Karrierechronist",
};
export const TXN_CATEGORY: Record<string, string> = {
  start: "Startvermögen", salary: "Gehalt", signing_bonus: "Handgeld", goal_bonus: "Torprämie", assist_bonus: "Vorlagenprämie", win_bonus: "Siegprämie",
  title_bonus: "Titelprämie", sponsor: "Sponsoring", advert: "Werbung", business: "Unternehmensgewinn", business_buy: "Beteiligung", severance: "Abfindung", tax: "Steuern",
  agent_fee: "Beraterprovision", rent: "Miete", property: "Immobilien", vehicle: "Fahrzeuge", insurance: "Versicherung", insurance_payout: "Versicherungsleistung",
  living: "Lebenshaltung", outing: "Unternehmungen", travel: "Reisen", shopping: "Einkäufe", jersey: "Trikots", luxury: "Luxus", upkeep: "Unterhalt", event: "Ereignis", storno: "Storno", other: "Sonstiges",
  transfer_in: "Transferausgabe", transfer_out: "Transfererlös", wages: "Personalkosten", tv: "TV-Gelder", tickets: "Spieltagserlöse", club_sponsor: "Vereinssponsoren", project: "Vereinsprojekt", board: "Vorstandszuschuss",
};
