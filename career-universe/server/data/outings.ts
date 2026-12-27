/** Unternehmungen, die sich im Chat verabreden lassen. Orte und Preise sind erfunden; der Preis gilt für beide zusammen. */
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_KINDS = ["essen", "ausgehen", "zuhause", "shoppen", "trip"] as const;
export const PLAN_LABEL: Record<PlanKind, string> = { essen: "Essen", ausgehen: "Rausgehen", zuhause: "Zu Hause", shoppen: "Shoppen", trip: "Wegfahren" };
export interface Outing { id: string; kind: PlanKind; name: string; hint: string; price: number; joy: number; days?: number; months?: number[]; not?: string[]; only?: string[]; tired?: boolean; ask: string }
const winter = [11, 12, 1, 2, 3], summer = [5, 6, 7, 8, 9];
export const OUTINGS: Outing[] = [
  { id: "kochen", kind: "essen", name: "Selbst kochen", hint: "Einkaufen und zusammen in der Küche stehen", price: 25, joy: 4, ask: "Wir kochen selbst" },
  { id: "doener", kind: "essen", name: "Döner auf die Hand", hint: "Schnell, billig, immer richtig", price: 18, joy: 2, ask: "Döner" },
  { id: "fruehstueck", kind: "essen", name: "Frühstück im Café", hint: "Mit allem, auch dem zweiten Kaffee", price: 42, joy: 3, ask: "Frühstück im Café" },
  { id: "pizza", kind: "essen", name: "Pizzeria um die Ecke", hint: "Steinofen, laute Küche", price: 48, joy: 3, ask: "Pizzeria um die Ecke" },
  { id: "burger", kind: "essen", name: "Burgerladen", hint: "Pommes müssen geteilt werden", price: 44, joy: 3, ask: "Burger essen" },
  { id: "sushi", kind: "essen", name: "Sushi-Bar", hint: "Platte für zwei", price: 96, joy: 4, ask: "Sushi" },
  { id: "steak", kind: "essen", name: "Steakhaus", hint: "Mit Vorspeise und Dessert", price: 165, joy: 4, ask: "Steakhaus" },
  { id: "terrasse", kind: "essen", name: "Restaurant über den Dächern", hint: "Fensterplatz mit Aussicht", price: 260, joy: 5, not: ["mate", "work"], ask: "Das Restaurant über den Dächern" },
  { id: "stern", kind: "essen", name: "Sternerestaurant", hint: "Sieben Gänge, kleine Portionen", price: 640, joy: 6, not: ["mate"], ask: "Sternerestaurant" },
  { id: "spazieren", kind: "ausgehen", name: "Spazieren gehen", hint: "Kostet nichts, hilft immer", price: 0, joy: 2, ask: "Eine Runde spazieren" },
  { id: "kino", kind: "ausgehen", name: "Kino", hint: "Zwei Karten, einmal großes Popcorn", price: 44, joy: 3, ask: "Kino" },
  { id: "bar", kind: "ausgehen", name: "Bar", hint: "Ein paar Drinks, wird eher spät", price: 72, joy: 3, not: ["parent"], tired: true, ask: "Auf einen Drink in die Bar" },
  { id: "bowling", kind: "ausgehen", name: "Bowling", hint: "Zwei Runden mit Leihschuhen", price: 52, joy: 3, ask: "Bowling" },
  { id: "kart", kind: "ausgehen", name: "Kartbahn", hint: "Drei Rennen, danach wird diskutiert", price: 110, joy: 4, not: ["parent"], ask: "Kartfahren" },
  { id: "therme", kind: "ausgehen", name: "Therme", hint: "Tageskarten, gut für müde Beine", price: 98, joy: 4, ask: "Therme" },
  { id: "konzert", kind: "ausgehen", name: "Konzert", hint: "Gute Plätze", price: 190, joy: 5, tired: true, ask: "Konzert" },
  { id: "markt", kind: "ausgehen", name: "Weihnachtsmarkt", hint: "Punsch, Mandeln und kalte Füße", price: 38, joy: 4, months: [12], ask: "Weihnachtsmarkt" },
  { id: "freizeitpark", kind: "ausgehen", name: "Freizeitpark", hint: "Ganzer Tag, vorne sitzen", price: 170, joy: 5, months: [4, ...summer, 10], ask: "Freizeitpark" },
  { id: "film", kind: "zuhause", name: "Filmabend", hint: "Decke, Popcorn, Handy weg", price: 12, joy: 3, ask: "Filmabend auf der Couch" },
  { id: "zocken", kind: "zuhause", name: "Zocken", hint: "Verlierer holt Getränke", price: 0, joy: 3, not: ["parent"], ask: "Eine Runde zocken" },
  { id: "spieleabend", kind: "zuhause", name: "Spieleabend", hint: "Brettspiele und Snacks", price: 20, joy: 3, ask: "Spieleabend" },
  { id: "liefern", kind: "zuhause", name: "Was bestellen", hint: "Essen kommt, niemand spült", price: 45, joy: 3, ask: "Wir bestellen was" },
  { id: "bummeln", kind: "shoppen", name: "Stadtbummel", hint: "Bisschen gucken, bisschen kaufen", price: 150, joy: 3, ask: "Stadtbummel" },
  { id: "sneaker", kind: "shoppen", name: "Sneaker-Laden", hint: "Ein Paar für jeden", price: 380, joy: 4, not: ["parent"], ask: "Sneaker kaufen" },
  { id: "boutique", kind: "shoppen", name: "Große Shoppingtour", hint: "Tüten tragen inklusive", price: 1900, joy: 5, ask: "Eine richtige Shoppingtour" },
  { id: "ausflug", kind: "trip", name: "Tagesausflug an den See", hint: "Auto voll, Handy leise", price: 85, joy: 4, ask: "Tagesausflug an den See" },
  { id: "heimat", kind: "trip", name: "Besuch in der Heimat", hint: "Zwei Tage nach Hause, alle sehen", price: 380, joy: 6, days: 2, ask: "Ich komm mal wieder nach Hause" },
  { id: "wellness", kind: "trip", name: "Wellnesshotel", hint: "Eine Nacht mit Frühstück", price: 540, joy: 5, days: 2, ask: "Eine Nacht ins Wellnesshotel" },
  { id: "stadt", kind: "trip", name: "Wochenende in Rom", hint: "Flug, Hotel und viel Pasta", price: 1450, joy: 6, days: 3, ask: "Ein Wochenende in Rom" },
  { id: "ski", kind: "trip", name: "Hütte in den Bergen", hint: "Schnee, Kamin, Käse", price: 1700, joy: 6, days: 3, months: winter, ask: "Ein paar Tage Hütte in den Bergen" },
  { id: "meer", kind: "trip", name: "Woche am Meer", hint: "Hotel direkt am Strand", price: 4800, joy: 7, days: 7, ask: "Eine Woche ans Meer" },
  { id: "malediven", kind: "trip", name: "Malediven", hint: "Bungalow auf dem Wasser", price: 16500, joy: 9, days: 9, only: ["partner"], ask: "Malediven" },
];
