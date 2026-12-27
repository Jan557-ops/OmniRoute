import type { Row } from "../db/store.ts";
import { addDays, daysInMonth, diffDays, maxDate, minDate, monthOf, monthStart } from "../../shared/dates.ts";
import { TXN_CATEGORY } from "../../shared/constants.ts";
import { BUSINESSES } from "../data/names.ts";
import { DESTS, distance, type Ground, type Origin, ORIGINS } from "../data/web.ts";
import { clamp, Ctx, nice, round, UserError, type Source } from "./context.ts";
import { money } from "./fmt.ts";

interface Booking { amount: number; category: string; text: string; key?: string; account?: string; ref?: Source; src?: Source; info?: string }

/** Einzige Stelle, die Geld bewegt. Der period_key ist eindeutig – dieselbe Abrechnung kann nie doppelt gebucht werden. */
export function book(ctx: Ctx, b: Booking): Row | null {
  const amount = Math.round(b.amount);
  if (!amount) return null;
  if (!(b.category in TXN_CATEGORY)) throw new Error(`Unbekannte Kategorie ${b.category}`);
  const account = b.account ?? "personal";
  if (b.key && ctx.one("SELECT id FROM txn WHERE career_id=? AND account=? AND period_key=?", account, b.key)) return null;
  return ctx.add("txn", { account, date: ctx.date, amount, category: b.category, description: b.text, period_key: b.key, ref_type: b.ref?.type, ref_id: b.ref?.id, source_type: b.src?.type, source_id: b.src?.id, info_class: b.info ?? "simulated" });
}
export const activeAgent = (ctx: Ctx) => ctx.one("SELECT p.*, a.id AS profile_id, a.status, a.experience, a.negotiation, a.loyalty, a.network, a.reputation AS agent_rep, a.commission, a.style, a.since FROM agent_profile a JOIN person p ON p.id=a.person_id WHERE a.career_id=? AND a.status='active'");

/** Bruttoeinnahme inkl. Steuer und Beraterprovision als getrennte, nachvollziehbare Buchungen. Gibt den Nettobetrag zurück. */
export function income(ctx: Ctx, b: Booking & { agentCut?: boolean }): number {
  const row = book(ctx, b);
  if (!row) return 0;
  const tax = -Math.round((row.amount * ctx.cfg.taxRatePct) / 100);
  book(ctx, { ...b, amount: tax, category: "tax", text: `Steuer (${ctx.cfg.taxRatePct} %) auf ${b.text}`, key: b.key && `tax:${b.key}` });
  let fee = 0;
  const agent = b.agentCut ? activeAgent(ctx) : undefined;
  if (agent) {
    fee = -Math.round((row.amount * agent.commission) / 100);
    book(ctx, { ...b, amount: fee, category: "agent_fee", text: `Provision ${agent.name} (${agent.commission} %) auf ${b.text}`, key: b.key && `agent:${b.key}` });
  }
  return row.amount + tax + fee;
}
/** Bucht das Gehalt vom letzten bezahlten Tag bis `until` (taggenau, Wochengehalt / 7). */
export function settleSalary(ctx: Ctx, c: Row, until: string): number {
  const to = minDate(until, c.ended_date ?? c.end_date);
  const from = maxDate(addDays(c.paid_until, 1), c.start_date);
  const days = diffDays(from, to) + 1;
  if (days <= 0) return 0;
  ctx.save("contract", c.id, { paid_until: to });
  c.paid_until = to;
  const club = ctx.one("SELECT name FROM club WHERE career_id=? AND id=?", c.club_id);
  return income(ctx, { amount: (c.wage / 7) * days, category: "salary", text: `Gehalt ${club?.name ?? ""} (${days} Tage)`, key: `salary:${c.id}:${from}`, ref: { type: "contract", id: c.id }, agentCut: true });
}

const monthShare = (from: string | null, today: string) => {
  const start = from && from > monthStart(today) ? from : monthStart(today);
  return (diffDays(start, today) + 1) / daysInMonth(today);
};
export const activeDeals = (ctx: Ctx) => ctx.all("SELECT d.*, s.name, s.industry, s.tier FROM sponsor_deal d JOIN sponsor s ON s.id=d.sponsor_id WHERE d.career_id=? AND d.status='active'");

export function assets(ctx: Ctx) {
  const v = (t: string, col: string) => ctx.one(`SELECT COALESCE(SUM(${col}),0) s FROM ${t} WHERE career_id=? AND status='owned'`)!.s as number;
  const cash = ctx.balance(), property = v("property", "price"), vehicles = v("vehicle", "value"), business = v("business", "value");
  return { cash, property, vehicles, business, total: cash + property + vehicles + business };
}

/** Monatsabschluss am letzten Tag des Monats. */
export function monthEndFinance(ctx: Ctx) {
  const m = monthOf(ctx.date);
  let net = 0;
  for (const c of ctx.all("SELECT * FROM contract WHERE career_id=? AND status='active' AND kind IN ('player','coach','loan')")) net += settleSalary(ctx, c, ctx.date);
  for (const d of activeDeals(ctx)) {
    const factor = d.satisfaction < 35 ? 0.5 : 1;
    income(ctx, { amount: d.monthly * monthShare(d.start_date, ctx.date) * factor, category: "sponsor", text: `${d.name}${factor < 1 ? " (gekürzt wegen offener Pflichten)" : ""}`, key: `sponsor:${d.id}:${m}`, ref: { type: "sponsor_deal", id: d.id }, agentCut: true });
  }
  for (const p of ctx.all("SELECT * FROM property WHERE career_id=? AND status IN ('owned','rented')")) {
    const s = monthShare(p.acquired, ctx.date);
    if (p.status === "rented") book(ctx, { amount: -p.rent * s, category: "rent", text: `Miete ${p.name}`, key: `rent:${p.id}:${m}`, ref: { type: "property", id: p.id } });
    else {
      book(ctx, { amount: -p.upkeep * s, category: "upkeep", text: `Unterhalt ${p.name}`, key: `upkeep:${p.id}:${m}`, ref: { type: "property", id: p.id } });
      ctx.save("property", p.id, { price: Math.round(p.price * (1 + ctx.rng("prop", p.id, m).range(-0.003, 0.0065))) });
    }
  }
  const home = ctx.one("SELECT distance_km FROM property WHERE career_id=? AND residence=1 AND status IN ('owned','rented')");
  const cars = ctx.all("SELECT * FROM vehicle WHERE career_id=? AND status IN ('owned','rented')");
  for (const v of cars) {
    const s = monthShare(v.acquired, ctx.date);
    book(ctx, { amount: -(v.status === "rented" ? v.rent : v.upkeep) * s, category: v.status === "rented" ? "rent" : "upkeep", text: `${v.status === "rented" ? "Leasing" : "Unterhalt"} ${v.name}`, key: `car:${v.id}:${m}`, ref: { type: "vehicle", id: v.id } });
    const km = Math.round((((home?.distance_km ?? 12) * 2 * 24) / cars.length + 300) * s);
    const condition = clamp(v.condition - 0.5 * s - km / 8000, 20, 100);
    ctx.save("vehicle", v.id, { mileage: v.mileage + km, condition, value: vehicleValue(v.price, v.mileage + km, condition) });
  }
  for (const o of ctx.all("SELECT * FROM obligation WHERE career_id=? AND active=1")) book(ctx, { amount: -o.amount * monthShare(o.start_date, ctx.date), category: o.category, text: o.name, key: `obligation:${o.id}:${m}`, ref: { type: "obligation", id: o.id } });
  for (const b of ctx.all("SELECT * FROM business WHERE career_id=? AND status='owned'")) {
    const r = ctx.rng("business", b.id, m);
    const profit = Math.round(b.monthly * (1 + b.risk * r.range(-1.25, 1.25)));
    if (profit > 0) income(ctx, { amount: profit, category: "business", text: `Gewinn ${b.name}`, key: `business:${b.id}:${m}`, ref: { type: "business", id: b.id } });
    else book(ctx, { amount: profit, category: "business", text: `Verlust ${b.name}`, key: `business:${b.id}:${m}`, ref: { type: "business", id: b.id } });
    ctx.save("business", b.id, { value: Math.round(clamp(b.value * (1 + r.range(-0.02, 0.023) * b.risk), b.price * 0.3, b.price * 2)) });
  }
  const share = monthShare(maxDate(ctx.career.start_date, monthStart(ctx.date)), ctx.date);
  book(ctx, { amount: -(ctx.cfg.livingBase * share + (net * ctx.cfg.livingPct) / 100), category: "living", text: "Lebenshaltungskosten", key: `living:${m}` });
  const a = assets(ctx);
  if (a.cash < 0) {
    ctx.task("Konto ausgleichen", { detail: `Dein simuliertes Konto steht bei ${money(a.cash)}. Verkaufe Objekte oder senke laufende Kosten.`, link: "finanzen", dedupe: "overdraft" });
    ctx.note("finance", `Konto im Minus: ${money(a.cash)}`, "finanzen");
  } else ctx.closeTasks("overdraft");
  recordMetrics(ctx);
}

export function recordMetrics(ctx: Ctx) {
  const s = ctx.state(), p = ctx.profile(), a = assets(ctx), c = ctx.contract();
  if (p?.market_value) ctx.metric("market_value", p.market_value);
  if (p?.overall) ctx.metric("overall", p.overall);
  ctx.metric("followers", s.followers);
  ctx.metric("reputation", s.reputation);
  ctx.metric("fans", s.fans);
  ctx.metric("board", s.board);
  ctx.metric("cash", a.cash);
  ctx.metric("net_worth", a.total);
  if (c) ctx.metric("wage", c.wage);
}

/* ───────── Marktplätze ───────── */
const vehicleValue = (price: number, km: number, condition: number) => Math.round(price * clamp(0.86 - km / 260_000, 0.12, 0.86) * (0.55 + condition / 222));
const DISTRICTS = ["Altstadt", "Seeviertel", "Hafenquartier", "Villenhügel", "Gartenstadt", "Nordpark", "Schlossallee", "Weinberg", "Uferpromenade", "Bahnhofsviertel", "Domviertel", "Kastanienallee", "Alter Schlachthof", "Mühleninsel", "Sonnenhang", "Künstlerkolonie", "Am Stadtwald", "Kanalufer", "Marktplatz", "Weststadt"];
const PROPERTY_KINDS: [string, number, number, number, number, string[]][] = [
  ["Apartment", 45, 95, 5200, 0.0042, ["Balkon", "Einbauküche", "Tiefgarage", "Aufzug"]], ["Loft", 90, 180, 6400, 0.0043, ["Hohe Decken", "Dachterrasse", "Smart Home", "Kamin"]],
  ["Stadthaus", 130, 220, 5600, 0.0038, ["Garten", "Garage", "Homeoffice", "Fußbodenheizung"]], ["Penthouse", 140, 320, 10500, 0.0044, ["Panoramablick", "Concierge", "Whirlpool", "Privataufzug"]],
  ["Villa", 280, 620, 9000, 0.0036, ["Pool", "Fitnessraum", "Heimkino", "Gästehaus", "Alarmanlage"]], ["Landhaus", 220, 480, 4300, 0.0036, ["Obstwiese", "Kleinspielfeld", "Sauna", "Stallungen"]],
  ["Apartment", 28, 44, 5400, 0.0044, ["Klappbett", "Balkon", "Kochnische", "Waschkeller"]], ["Loft", 120, 260, 5900, 0.0042, ["Alte Fabrik", "Kletterwand", "Tischtennisraum", "Galerie"]],
  ["Stadthaus", 95, 150, 4900, 0.0039, ["Reihenendhaus", "Kleiner Garten", "Carport", "Hobbykeller"]], ["Penthouse", 90, 170, 9200, 0.0044, ["Dachgarten", "Rundumblick", "Außenküche", "Aufzug"]],
  ["Villa", 450, 1150, 11800, 0.0034, ["Kinosaal", "Bowlingbahn", "Kleinspielfeld", "Spa", "Garage für 8 Autos", "Hubschrauberlandeplatz"]], ["Landhaus", 160, 420, 3300, 0.0037, ["Bauernhof", "Fischteich", "Hühnerstall", "Scheune"]],
  ["Landhaus", 180, 340, 6100, 0.0036, ["Fachwerk", "Weinkeller", "Kachelofen", "Rosengarten"]], ["Villa", 240, 480, 7600, 0.0037, ["Bauhaus", "Solardach", "Wärmepumpe", "Naturpool"]],
];
const CARS: [string, string, number, number][] = [
  ["Stadtflitzer Pico", "Kleinwagen", 16_000, 130], ["Volta Hatch E", "Kompakt (elektrisch)", 38_000, 160], ["Rehberg Tourer", "Kombi", 47_000, 240], ["Meridian Executive", "Limousine", 82_000, 420],
  ["Kestrel Ridge", "SUV", 96_000, 520], ["Falk Roadster", "Cabrio", 74_000, 430], ["Voltara GT", "Sportwagen (elektrisch)", 145_000, 780], ["Corsaro V8", "Sportwagen", 210_000, 1450],
  ["Aurelio Superleggera", "Supersportwagen", 390_000, 2900], ["Oldtimer Falk 1967", "Klassiker", 120_000, 900],
  ["Smarties Fortwenig", "Kleinwagen", 12_000, 95], ["Fiasko 500", "Kleinwagen", 14_500, 110], ["Mini Kuper", "Kleinwagen", 31_000, 170], ["Folkswagen Gulf", "Kompakt", 29_000, 165], ["Hondi Zivil", "Kompakt", 27_000, 150], ["Toyoda Priusnis", "Kompakt (Hybrid)", 34_000, 140],
  ["Dacianer Dusternis", "SUV", 19_500, 150], ["Schkoda Oktopus Kombi", "Kombi", 36_000, 190], ["Folfo V60 Elch", "Kombi", 55_000, 280], ["Tesslar Model Ö", "Limousine (elektrisch)", 58_000, 260], ["Ohdi A-Sechs", "Limousine", 71_000, 390], ["PMW Blinkerlos", "Limousine", 88_000, 480], ["Jiep Wrumms", "SUV", 64_000, 380],
  ["Mörzedes G-Lände", "SUV", 185_000, 1100], ["Porschitz 9-Elfer", "Sportwagen", 172_000, 980], ["Lamborghetto Stiero", "Supersportwagen", 345_000, 2600], ["Ferracci Testaruhig", "Supersportwagen", 420_000, 3100], ["Rolls-Reuse Phantomschmerz", "Limousine", 510_000, 3400], ["Bugatschi Schironimo", "Supersportwagen", 2_950_000, 14_500],
  ["Toyoda Jaris", "Kleinwagen", 17_000, 105],
  ["Fiasko Pandabär", "Kleinwagen", 13_000, 100],
  ["Renoh Klio", "Kleinwagen", 18_500, 115],
  ["Oppel Korsett", "Kleinwagen", 19_000, 120],
  ["Hündchi i10", "Kleinwagen", 14_000, 100],
  ["Zitrön Zeh-Drei", "Kleinwagen", 17_500, 115],
  ["Susuki Schwips", "Kleinwagen", 18_000, 110],
  ["Pöschoh 208", "Kleinwagen", 22_000, 130],
  ["Oppel Astrein", "Kompakt", 28_000, 160],
  ["Forz Fokussiert", "Kompakt", 27_500, 160],
  ["Matzda Drei", "Kompakt", 29_500, 165],
  ["Säat Lehon", "Kompakt", 28_500, 160],
  ["Kiah Siehd", "Kompakt", 26_000, 150],
  ["Folkswagen Gulf GeTeIh", "Kompakt", 46_000, 260],
  ["PMW Einser mit Stern", "Kompakt", 43_000, 250],
  ["Ohdi A-Drei", "Kompakt", 41_000, 240],
  ["Hondi Zivil Typ Rrrr", "Kompakt", 56_000, 330],
  ["Folkswagen Passt", "Kombi", 46_000, 240],
  ["Ohdi RS-Sechs Familienpanzer", "Kombi", 142_000, 920],
  ["Mörzedes E-Klasse T-Shirt", "Kombi", 72_000, 360],
  ["Forz Mondeoh", "Kombi", 34_000, 190],
  ["Subaruh Außenseiter", "Kombi", 42_000, 230],
  ["PMW Dreier Turing", "Kombi", 61_000, 330],
  ["Alfa Rohmeo Julia", "Limousine", 53_000, 330],
  ["Mörzedes S wie Sofa", "Limousine", 128_000, 720],
  ["Leksus Lautlos", "Limousine", 92_000, 430],
  ["Maseratzi Quattroportemonnaie", "Limousine", 138_000, 990],
  ["Bentleih Continental Breakfast", "Limousine", 265_000, 1_900],
  ["Jaguah Miau", "Limousine", 66_000, 410],
  ["Porschitz Kajenne", "SUV", 108_000, 680],
  ["Porschitz Mahkahn", "SUV", 84_000, 520],
  ["PMW X-Fünfhundert", "SUV", 94_000, 540],
  ["Ohdi Kuh Sieben", "SUV", 89_000, 510],
  ["Folkswagen Tiguanin", "SUV", 42_000, 230],
  ["Nissän Kaschkai", "SUV", 33_000, 190],
  ["Toyoda Raff Vier", "SUV", 39_000, 200],
  ["Land Räuber Defekter", "SUV", 82_000, 560],
  ["Reinsch Rover Sportlich Gemeint", "SUV", 132_000, 890],
  ["Lamborghetto Uhrus", "SUV", 258_000, 1_900],
  ["Bentleih Bentäjger", "SUV", 212_000, 1_500],
  ["Rolls-Reuse Kullinahn", "SUV", 390_000, 2_700],
  ["Folfo EX Neunzig Elche", "SUV (elektrisch)", 86_000, 370],
  ["Mini Kuper Oben Ohne", "Cabrio", 37_000, 210],
  ["Matzda MX-Pfiff", "Cabrio", 34_000, 200],
  ["PMW Zett Vier", "Cabrio", 68_000, 390],
  ["Mörzedes SL Schönwetter", "Cabrio", 139_000, 820],
  ["Folkswagen Käferle Cabrio", "Cabrio", 29_000, 180],
  ["Bentleih Oben Offen", "Cabrio", 285_000, 2_050],
  ["Porschitz Boxster ohne Handschuhe", "Cabrio", 78_000, 470],
  ["Forz Mustangst", "Sportwagen", 62_000, 480],
  ["Schevrolet Korwette", "Sportwagen", 118_000, 820],
  ["PMW M Vier Gewinnt", "Sportwagen", 112_000, 760],
  ["Nissän GT-Ärger", "Sportwagen", 121_000, 840],
  ["Toyoda Suppra", "Sportwagen", 69_000, 430],
  ["Ohdi R-Ach", "Sportwagen", 188_000, 1_250],
  ["Aston Martini Geschüttelt", "Sportwagen", 205_000, 1_450],
  ["Mörzedes AMGeh Weg", "Sportwagen", 179_000, 1_200],
  ["Porschitz GT Dreist", "Sportwagen", 228_000, 1_500],
  ["Alpinenglühen A110", "Sportwagen", 72_000, 440],
  ["Mecklären 720 Ess", "Supersportwagen", 298_000, 2_300],
  ["Ferracci Purosanguinisch", "Supersportwagen", 405_000, 2_900],
  ["Ferracci LaFerrari-Eis", "Supersportwagen", 1_900_000, 9_800],
  ["Lamborghetto Hurrikahn", "Supersportwagen", 268_000, 2_100],
  ["Pagahni Hui-ayra", "Supersportwagen", 2_600_000, 12_500],
  ["Koenigsäggli Jesko", "Supersportwagen", 3_100_000, 15_000],
  ["Mecklären Pe Eins", "Supersportwagen", 1_450_000, 8_200],
  ["Bugatschi Wehrong", "Supersportwagen", 1_750_000, 11_000],
  ["Tesslar Model Drei Komma Ö", "Limousine (elektrisch)", 44_000, 190],
  ["Tesslar Model Üpsilon", "SUV (elektrisch)", 52_000, 210],
  ["Tesslar Cybertrog", "SUV (elektrisch)", 99_000, 460],
  ["Porschitz Teikahn", "Sportwagen (elektrisch)", 118_000, 620],
  ["Folkswagen ID Kein Buzz", "Bus (elektrisch)", 61_000, 270],
  ["Mörzedes EQ Ess-Zimmer", "Limousine (elektrisch)", 109_000, 480],
  ["Ohdi E-Tronn", "SUV (elektrisch)", 81_000, 360],
  ["Renoh Zoff", "Kleinwagen (elektrisch)", 24_000, 110],
  ["Fiasko 500 mit Kabel", "Kleinwagen (elektrisch)", 29_000, 120],
  ["Hündchi Ionisch 5", "Kompakt (elektrisch)", 46_000, 190],
  ["Rimaz Nevermind", "Supersportwagen (elektrisch)", 2_100_000, 9_400],
  ["Folkswagen Käfer Herbie 1968", "Klassiker", 24_000, 210],
  ["Folkswagen Bulli T1 Hippie", "Klassiker", 78_000, 480],
  ["Zitrön Ente 2CV", "Klassiker", 17_000, 160],
  ["Trabbi 601 Pappenheimer", "Klassiker", 9_500, 110],
  ["Mörzedes 300 SL Flügeltierchen", "Klassiker", 1_350_000, 5_200],
  ["Jaguah E-Typ", "Klassiker", 148_000, 980],
  ["Porschitz 356 Großvater", "Klassiker", 135_000, 860],
  ["Forz Mustangst 1965", "Klassiker", 56_000, 420],
  ["Cadillarg Rosalie 1959", "Klassiker", 92_000, 640],
  ["Mini Kuper 1972", "Klassiker", 28_000, 230],
  ["Fiasko 500 von Nonna", "Klassiker", 19_000, 170],
  ["Alfa Rohmeo Spinne", "Klassiker", 47_000, 390],
  ["Feuerwehrauto außer Dienst", "Bus, Kuriosität", 32_000, 520],
  ["Eiswagen mit Melodie", "Bus, Kuriosität", 27_000, 340],
  ["Londoner Doppeldecker", "Bus, Kuriosität", 64_000, 880],
  ["Golfcart mit Unterbodenlicht", "Cabrio, Kuriosität (elektrisch)", 11_000, 60],
  ["Wohnmobil Schneckenhaus", "Bus, Kuriosität", 88_000, 520],
  ["Traktor Fendt-astisch", "SUV, Kuriosität", 74_000, 430],
];
const COLORS = ["#e3dccb", "#7a8f3c", "#1f6f78", "#8a4b2a", "#b23a48", "#2f6690", "#3a3f47", "#c9ccd1", "#2d6a4f", "#d08c27", "#6d597a", "#0f1115"];

/** Heimatflughafen: das Land steht an der Liga des Vereins, ohne Verein zählt die Nationalität. */
export function originOf(ctx: Ctx): Origin {
  const land = ctx.club() && ctx.one("SELECT country FROM competition WHERE career_id=? AND id=?", ctx.club()!.league_id)?.country, [name, lat, lon] = ORIGINS[land ?? ctx.self().nationality ?? ""] ?? ORIGINS.Deutschland!;
  return { name, lat, lon };
}
const ABROAD: Record<Ground, [string, string, number, number, string[]][]> = {
  strand: [["Villa", "Villa Sonnenbrand", 180, 420, ["Pool", "Meerblick", "Ziege inklusive", "Außendusche", "Grillplatz"]], ["Landhaus", "Finca Siesta", 140, 300, ["Olivenbäume", "Hängematte", "Innenhof", "Zitronenbaum"]], ["Villa", "Villa Palmentraum", 260, 640, ["Privatstrand", "Infinitypool", "Bootssteg", "Personalzimmer", "Außenküche"]], ["Landhaus", "Fischerhaus Salzige Luft", 70, 140, ["Blaue Fensterläden", "Terrasse", "Räucherofen", "Netze an der Wand"]], ["Penthouse", "Penthouse Wellenblick", 110, 260, ["Dachpool", "Meerblick", "Aufzug", "Klimaanlage"]], ["Apartment", "Strandwohnung Flipflop", 48, 95, ["Meerblick", "Klimaanlage", "Balkon", "Sand überall"]]],
  stadt: [["Penthouse", "Penthouse Himmelwärts", 120, 280, ["Dachpool", "Skyline-Blick", "Concierge", "Klimaanlage"]], ["Loft", "Altbauloft Azulejo", 70, 150, ["Dachterrasse", "Hohe Decken", "Bäckerei im Haus", "Balkon"]], ["Apartment", "Apartment Kleine Flucht", 38, 80, ["Balkon", "Markt vor der Tür", "Einbauküche", "Bogenfenster"]], ["Stadthaus", "Stadthaus Bunte Tür", 110, 240, ["Innenhof", "Dachterrasse", "Kachelboden", "Zitronenbaum"]]],
  berg: [["Landhaus", "Hütte Zur Lawine", 110, 260, ["Kamin", "Sauna", "Skikeller", "Kuhglocken"]], ["Apartment", "Apartment Einkehrschwung", 50, 95, ["Balkon", "Skikeller", "Kachelofen"]], ["Villa", "Chalet Dreimal Tief Luftholen", 240, 580, ["Spa", "Kinosaal", "Panoramafenster", "Skilift vor der Tür", "Kamin"]], ["Loft", "Loft im Heuboden", 80, 160, ["Alte Balken", "Kamin", "Heuduft", "Sauna"]]],
};
const ISLES = ["mallorca", "ibiza", "teneriffa", "grancanaria", "madeira", "sardinien", "sizilien", "kreta", "korfu", "mykonos", "bali", "sansibar", "mauritius", "hawaii"];
const placeOf = (d: { id: string; name: string }) => (ISLES.includes(d.id) ? `auf ${d.name}` : d.id === "lofoten" ? "auf den Lofoten" : d.id === "dolomiten" ? "in den Dolomiten" : d.id === "comersee" ? "am Comer See" : d.id === "algarve" ? "an der Algarve" : d.id === "toskana" ? "in der Toskana" : `in ${d.name}`);
export function refreshMarkets(ctx: Ctx) {
  const m = monthOf(ctx.date), rng = ctx.rng("markets", m), club = ctx.club();
  const cityFactor = 0.8 + (club?.prestige ?? 50) / 140;
  ctx.store.run("DELETE FROM property WHERE career_id=? AND status='market'", ctx.id);
  ctx.store.run("DELETE FROM vehicle WHERE career_id=? AND status='market'", ctx.id);
  for (let i = 0; i < 40; i++) {
    const [kind, lo, hi, perM2, yieldPct, feats] = PROPERTY_KINDS[i < 12 ? i % 6 : i < 15 ? 0 : i < 23 ? i - 9 : rng.int(1, PROPERTY_KINDS.length - 1)]!;
    const size = rng.int(lo, hi), district = rng.pick(DISTRICTS);
    const price = nice(size * perM2 * cityFactor * rng.range(0.8, 1.25));
    ctx.add("property", { name: `${kind} ${district}`, kind, location: `${district}${club ? ` · Raum ${club.short}` : ""}`, price, rent: round(price * yieldPct, 50), size, features: rng.sample(feats, rng.int(2, 3)), upkeep: round(price * 0.0009 + size * 2.5, 10), distance_km: Math.round(rng.range(1, 34) * 10) / 10, status: "market", listed: ctx.date, look: rng.int(0, 5) });
  }
  // Ferienhäuser im Ausland: Wer dort eins besitzt, braucht auf Reisen keine Unterkunft.
  const from = originOf(ctx);
  for (const d of rng.sample(DESTS.filter((x) => x.home), 20)) {
    const [kind, name, lo, hi, feats] = rng.pick(ABROAD[d.kind]), size = rng.int(lo, hi), price = nice(size * 4300 * d.home! * rng.range(0.8, 1.3));
    ctx.add("property", { name: `${name} ${placeOf(d)}`, kind, location: `${d.name}, ${d.land}`, dest: d.id, price, rent: round(price * 0.004, 50), size, features: rng.sample(feats, 3), upkeep: round(price * 0.0008 + size * 2.5, 10), distance_km: distance(from, d), status: "market", listed: ctx.date, look: rng.int(0, 5) });
  }
  ctx.setFlag("web_market2", m);
  for (const [name, cls, base, upkeep] of [...rng.sample(CARS.filter((c) => c[2] < 100_000), 44), ...rng.sample(CARS.filter((c) => c[2] >= 100_000), 20)]) {
    const km = rng.chance(0.4) ? rng.int(5, 60) : rng.int(8_000, 95_000), condition = km < 100 ? 100 : rng.int(68, 96);
    const price = km < 100 ? base : nice(base * clamp(0.9 - km / 230_000, 0.3, 0.9));
    ctx.add("vehicle", { name, class: cls, price, rent: round(base * 0.0165, 10), upkeep: round(upkeep * rng.range(0.9, 1.2), 5), condition, mileage: km, value: vehicleValue(price, km, condition), status: "market", listed: ctx.date, color: rng.pick(COLORS) });
  }
}
export function seedBusinesses(ctx: Ctx) {
  for (const [name, sector, price, monthly, risk] of BUSINESSES) ctx.add("business", { name, sector, price, monthly, risk, status: "market", value: price });
}
const needCash = (ctx: Ctx, amount: number) => {
  if (ctx.balance() < amount) throw new UserError(`Dafür reicht dein simuliertes Guthaben nicht (${money(ctx.balance())} verfügbar, ${money(amount)} nötig).`);
};
export function buyAsset(ctx: Ctx, table: "property" | "vehicle" | "business", id: string, mode: "buy" | "rent") {
  const a = ctx.get(table, id, "Objekt");
  if (a.status !== "market") throw new UserError("Dieses Objekt ist nicht mehr verfügbar.");
  const ref = { type: table, id };
  if (mode === "rent") {
    if (table === "business") throw new UserError("Beteiligungen können nur gekauft werden.");
    if (a.dest) throw new UserError("Ferienhäuser gibt es nur zu kaufen.");
    if (table === "property") for (const r of ctx.all("SELECT id FROM property WHERE career_id=? AND residence=1")) ctx.save("property", r.id, { residence: 0 });
    needCash(ctx, a.rent);
    ctx.save(table, id, { status: "rented", acquired: ctx.date, ...(table === "property" ? { residence: 1 } : {}) });
    ctx.decide("Lifestyle", a.name, table === "property" ? "Gemietet" : "Geleast", `${money(a.rent)} pro Monat`, ref);
  } else {
    const extra = table === "property" ? Math.round((a.price * ctx.cfg.purchaseCostPct) / 100) : 0;
    needCash(ctx, a.price + extra);
    const category = table === "business" ? "business_buy" : table;
    book(ctx, { amount: -a.price, category, text: `Kauf ${a.name}`, key: `buy:${id}`, ref });
    if (extra) book(ctx, { amount: -extra, category, text: `Kaufnebenkosten ${a.name}`, key: `buycost:${id}`, ref });
    ctx.save(table, id, { status: "owned", acquired: ctx.date, ...(table === "business" ? {} : { paid: a.price }) });
    if (table === "property" && !a.dest && !ctx.one("SELECT id FROM property WHERE career_id=? AND residence=1 AND status IN ('owned','rented')")) ctx.save("property", id, { residence: 1 });
    ctx.decide("Lifestyle", a.name, "Gekauft", money(-a.price - extra), ref);
    if (a.price >= 1_000_000) ctx.chronicle("life", `${a.name} gekauft`, `Kaufpreis ${money(a.price)}.`, { info: "simulated" });
  }
}
export function sellAsset(ctx: Ctx, table: "property" | "vehicle" | "business", id: string) {
  const a = ctx.get(table, id, "Objekt");
  const ref = { type: table, id };
  const label = a.name;
  if (a.status === "rented") {
    const m = monthOf(ctx.date);
    book(ctx, { amount: -a.rent * monthShare(a.acquired, ctx.date), category: "rent", text: `Schlussrechnung ${label}`, key: table === "property" ? `rent:${id}:${m}` : `car:${id}:${m}`, ref });
    ctx.save(table, id, { status: "ended", ...(table === "property" ? { residence: 0 } : {}) });
    ctx.decide("Lifestyle", label, "Vertrag beendet", undefined, ref);
    return;
  }
  if (a.status !== "owned") throw new UserError("Dieses Objekt gehört dir nicht.");
  const price = table === "property" ? Math.round(a.price * 0.97) : a.value;
  book(ctx, { amount: price, category: table === "business" ? "business_buy" : table, text: `Verkauf ${label}`, key: `sell:${id}`, ref });
  ctx.save(table, id, { status: "sold", ...(table === "property" ? { residence: 0 } : {}) });
  ctx.decide("Lifestyle", label, "Verkauft", money(price), ref);
}
export const INSURANCES: Record<string, { name: string; amount: (wageWeek: number) => number; text: string }> = {
  disability: { name: "Sportinvaliditätsversicherung", amount: (w) => round(Math.max(120, w * 0.012), 10), text: "Zahlt bei Verletzungen ab 28 Tagen einmalig 10 % eines Monatsgehalts je ausgefallener Woche." },
  liability: { name: "Privathaftpflicht", amount: () => 25, text: "Deckt private Schäden ab. Verhindert Kosten aus passenden Story-Ereignissen." },
  health: { name: "Private Krankenversicherung", amount: () => 890, text: "Schnellere Facharzttermine: Nach Verletzungen startest du mit besserer Fitness." },
};
export function toggleInsurance(ctx: Ctx, kind: string) {
  const def = INSURANCES[kind];
  if (!def) throw new UserError("Unbekannte Versicherung");
  const cur = ctx.one("SELECT * FROM obligation WHERE career_id=? AND ref_type='insurance' AND ref_id=? AND active=1", kind);
  if (cur) {
    book(ctx, { amount: -cur.amount * monthShare(cur.start_date, ctx.date), category: "insurance", text: `${cur.name} (Schlussbeitrag)`, key: `obligation:${cur.id}:${monthOf(ctx.date)}` });
    ctx.save("obligation", cur.id, { active: 0, end_date: ctx.date });
  } else ctx.add("obligation", { name: def.name, category: "insurance", amount: def.amount(ctx.contract()?.wage ?? 0), start_date: ctx.date, ref_type: "insurance", ref_id: kind });
}
export const hasInsurance = (ctx: Ctx, kind: string) => !!ctx.one("SELECT id FROM obligation WHERE career_id=? AND ref_type='insurance' AND ref_id=? AND active=1", kind);

export function closeAccountCheck(ctx: Ctx) { if (ctx.balance() >= 0) ctx.closeTasks("overdraft"); }
