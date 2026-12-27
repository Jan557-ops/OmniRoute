import type { Rng } from "../engine/rng.ts";
/** Bausteine für ausschließlich fiktive Personen. */
const POOLS: Record<string, [string, string]> = {
  de: ["Leon Jonas Felix Maximilian Tim Niklas Lukas Moritz Paul Jannik Fabian Matthias Stefan Oliver Marco Robin Till Hendrik Benedikt Carsten", "Brandauer Kessling Hartwig Lindner Vogelsang Reinhold Steinke Althaus Ruppert Dornfeld Wiesinger Kranich Bollmann Eckstein Falkner Grothe Hellmann Immenhof Jarosch Kaltenbach"],
  en: ["Callum Harvey Declan Jude Owen Lewis Toby Reece Alfie Connor Marcus Elliot Nathan Rory", "Ashcombe Barlowe Crowhurst Denham Ellsworth Farnley Garrick Holloway Kingsley Loxton Merrick Northcott Pemberton Redfern"],
  fr: ["Mathis Hugo Enzo Théo Maxence Yanis Lucas Adrien Bastien Quentin", "Delacourt Moreaux Vasseur Lambertin Rochefort Beaumarchand Fontenelle Girardet Marchais Tessier"],
  es: ["Álvaro Iker Pablo Sergio Mateo Hugo Diego Javi Rubén Unai", "Carrasquilla Montero Beltrán Arrieta Valcárcel Olmedo Zubiarre Cifuentes Marín Echevarren"],
  it: ["Matteo Lorenzo Davide Alessio Riccardo Tommaso Filippo Nicolò", "Barellini Castagneri Fontanari Graziosi Morandelli Pellegrani Sartoretti Vianello"],
  nl: ["Daan Sem Joris Bram Thijs Ruben Jesse Luuk", "van der Hoeven Kuipersma Brouwerens de Wittink Hoekstraat Verbeeck"],
  af: ["Amadou Ibrahima Kofi Seydou Emeka Yusuf Moussa Cheikh", "Diarrassou Kouamé-Bah Okonjo Mensahri Traoreba Ndiayou Bakayo"],
  sa: ["Thiago João Matheus Gustavo Rafael Bruno Nicolás Facundo", "Albuquerque Barretto Cavalcante Figueiral Monteverde Quiroga Salvatierra Teixeiro"],
};
const FEMALE = "Clara Miriam Johanna Leonie Katrin Sophie Nadine Helena Franziska Isabel Greta Annika".split(" ");
const NAT: Record<string, string[]> = { de: ["Deutschland", "Österreich", "Schweiz"], en: ["England", "Schottland", "Irland"], fr: ["Frankreich", "Belgien"], es: ["Spanien"], it: ["Italien"], nl: ["Niederlande"], af: ["Senegal", "Ghana", "Nigeria", "Mali"], sa: ["Brasilien", "Argentinien", "Uruguay"] };
const LAST = (p: string) => (p === "nl" ? ["van der Hoeven", "Kuipersma", "Brouwerens", "de Wittink", "Hoekstraat", "Verbeeck"] : POOLS[p]![1].split(" "));
export function poolFor(country?: string | null): string {
  return Object.entries(NAT).find(([, l]) => l.includes(country ?? ""))?.[0] ?? (country === "USA" ? "en" : country === "Portugal" ? "sa" : "de");
}
export function fakePerson(rng: Rng, opts: { pool?: string; mix?: boolean; female?: boolean; lastName?: string } = {}) {
  const pool = opts.mix && rng.chance(0.55) ? rng.pick(Object.keys(POOLS)) : (opts.pool ?? "de");
  const first = opts.female ? rng.pick(FEMALE) : rng.pick(POOLS[pool]![0].split(" "));
  return { name: `${first} ${opts.lastName ?? rng.pick(LAST(pool))}`, nationality: rng.pick(NAT[pool]!) };
}
export const OUTLETS: { name: string; credibility: number; style: "seriös" | "boulevard" | "insider" | "lokal" | "international" }[] = [
  { name: "Flutlicht Magazin", credibility: 88, style: "seriös" }, { name: "Anpfiff Täglich", credibility: 74, style: "seriös" },
  { name: "Kurvenblatt", credibility: 66, style: "lokal" }, { name: "Strafraum Boulevard", credibility: 42, style: "boulevard" },
  { name: "Transfer Radar", credibility: 57, style: "insider" }, { name: "The Touchline Post", credibility: 80, style: "international" },
];
export const FAN_HANDLES = ["nordkurve_nils","block13_ultra","taktikfuchs","oldschool_libero","abseits_anna","ballgefuehl","stehplatz_steffi","xg_nerd","dauerkarte87","eckfahne_eddy","kreisliga_kalle","fankurve_fritzi","tribuene_tom","flankengott","hattrick_hanna","pressing_pia"];
export const SPONSORS: [string, string, number, string][] = [
  ["Volantis", "Sportartikel", 5, "Leistung und Wille"], ["Kestrel Athletics", "Sportartikel", 3, "Nachwuchs und Ehrgeiz"], ["Borealis Wear", "Sportartikel", 2, "Bodenständigkeit"],
  ["Hydrolyt", "Getränke", 3, "Energie"], ["Quellwerk", "Getränke", 1, "Regionalität"], ["Auris Audio", "Elektronik", 4, "Stil"], ["Pixelhain", "Elektronik", 2, "Gaming"],
  ["Meridian Uhren", "Luxus", 5, "Eleganz"], ["Castellan", "Mode", 4, "Auftreten"], ["Nordfaden", "Mode", 2, "Nachhaltigkeit"], ["Voltara Motors", "Automobil", 5, "Innovation"], ["Autohaus Rehberg", "Automobil", 1, "Heimat"],
  ["Finovia Bank", "Finanzen", 4, "Verlässlichkeit"], ["Sparwerk Digital", "Finanzen", 2, "Zugänglichkeit"], ["ProNutra", "Ernährung", 2, "Disziplin"], ["Kornblume Bäckereien", "Ernährung", 1, "Nahbarkeit"],
  ["Aerion Airlines", "Reisen", 4, "Weltoffenheit"], ["Fernblick Reisen", "Reisen", 2, "Familie"], ["Clearskin Lab", "Pflege", 3, "Selbstbewusstsein"], ["Barbershop Union", "Pflege", 1, "Straßenkultur"],
  ["Ludarena", "Gaming", 3, "Community"], ["Telvio", "Telekommunikation", 4, "Verbindung"], ["Lichtblick Stiftung", "Soziales", 1, "Verantwortung"], ["Triton Gyms", "Fitness", 2, "Training"],
];
export const BUSINESSES: [string, string, number, number, number][] = [
  ["Café Anstoß", "Gastronomie", 120_000, 1_100, 1.2], ["Fünf-gegen-fünf Halle Ost", "Sportanlagen", 450_000, 3_900, 0.7], ["Streetwear-Label „Zwölf“", "Mode", 250_000, 2_600, 1.8],
  ["Physio-Zentrum am Ring", "Gesundheit", 600_000, 4_700, 0.5], ["E-Sport-Team Orbit", "Gaming", 350_000, 3_300, 2.2], ["Solarpark Nord (Anteil)", "Energie", 1_500_000, 9_800, 0.3], ["Food-Truck Doppelpass", "Gastronomie", 60_000, 700, 1.5],
];
