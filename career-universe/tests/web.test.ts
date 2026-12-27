import { describe, expect, it } from "vitest";
import { airlineOf, AIRLINES, DESTS, destOf, GOODS, MAX_NIGHTS, quote, RIDES, SITES, siteOf, staysFor } from "../server/data/web.ts";
import { VIEWS } from "../server/views.ts";
import { Ctx } from "../server/engine/context.ts";
import { addDays } from "../shared/dates.ts";
import { coachInput, player, setup, type World } from "./helpers.ts";

const today = (w: World) => w.one("SELECT game_date d FROM career WHERE id=?")!.d as string, view = (w: World) => VIEWS.web!(new Ctx(w.store, w.id)) as any, cash = (w: World) => view(w).balance as number;
const rich = (w: World, n = 5_000_000) => w.run("finance.manual", { amount: n, category: "other", text: "Testgeld" });
const go = (w: World, days: number) => w.run("time.to", { date: addDays(today(w), days) });
const friend = (w: World, name = "Kim Muster", role = "family", x: object = {}) => { w.run("person.save", { name, role, bio: "Freundin seit 2025", ...x }); return w.one("SELECT * FROM person WHERE career_id=? AND name=?", name)!; };
const flight = (w: World, x: object = {}) => ({ site: "lifthansa", dest: "rom", start: addDays(today(w), 5), end: addDays(today(w), 9), cabin: "eg", extras: [], people: [], ...x });

describe("Internet", () => {
  it("Seiten und Waren sind eindeutig, jede Airline fliegt irgendwohin", () => {
    for (const l of [SITES, DESTS, GOODS]) expect(new Set(l.map((x) => x.id)).size).toBe(l.length); expect(new Set(SITES.map((s) => s.url)).size).toBe(SITES.length); expect(SITES.length).toBeGreaterThanOrEqual(18);
    for (const s of SITES) { expect(s.url).toMatch(/^www\.[a-z0-9.-]+\.fc$/); expect(s.stars.length).toBeGreaterThan(1); expect(s.look).toHaveLength(7); }
    for (const a of AIRLINES) { expect(siteOf(a.id)).toBeTruthy(); const o = { name: "Frankfurt", lat: 50.03, lon: 8.57 }, x = { start: "2026-08-10", end: "2026-08-14", today: "2026-07-01", people: 2, cabin: "" }, l = DESTS.map((d) => quote("s", a, d, o, x)).filter((q) => q); expect(l.length).toBeGreaterThan(8); for (const q of l) { expect(q!.price).toBeGreaterThan(30); expect(q!.dep).toMatch(/^\d\d:\d\d$/); } }
  });
  it("bucht genau zum angezeigten Preis, mit Kalender, Mail und Aufgabe", () => {
    const w = setup(), d = view(w), f = flight(w, { extras: ["fenster"] }), q = quote(d.seed, airlineOf("lifthansa")!, destOf("rom")!, d.origin, { ...f, today: d.date, people: 1 })!; w.run("travel.flight", f); expect(cash(w)).toBe(d.balance - q.price);
    expect(w.all("SELECT title FROM appointment WHERE career_id=? AND kind='reise' ORDER BY date").map((x) => x.title)).toEqual(["Abflug nach Rom", "Rückflug aus Rom"]); const m = w.one("SELECT text FROM message WHERE career_id=? AND channel='email' AND sender_name='Lifthansa'")!; expect(m.text).toContain("Rom"); expect(m.text).not.toMatch(/\{|undefined/);
    const t = view(w).trips[0]; w.run("travel.stay", { trip: t.id, stay: "mitte" }); w.run("travel.ride", { trip: t.id, ride: "pico" }); expect(w.one("SELECT COUNT(*) n FROM task WHERE career_id=? AND status='open' AND dedupe LIKE 'bed:%'")!.n).toBe(0); expect(() => w.run("travel.stay", { trip: t.id, stay: "lux" })).toThrow(/schon/); w.store.close();
  });
  it("fliegt aus dem Land des Vereins ab", () => {
    const from = (name: string, league: string, x: object = {}) => { const w = setup({ ...player, club: { name, league }, ...x }), o = view(w).origin.name; w.store.close(); return o; };
    expect(from("Paris Saint-Germain", "Ligue 1")).toBe("Paris"); expect(from("Real Madrid", "LaLiga")).toBe("Madrid"); expect(from("FC Bayern München", "Bundesliga")).toBe("Frankfurt");
  });
  it("lehnt Unmögliches ab, ohne Geld zu bewegen", () => {
    const w = setup(), b = cash(w), no = (x: object, re: RegExp) => expect(() => w.run("travel.flight", flight(w, x))).toThrow(re); w.run("match.plan", { date: addDays(today(w), 7), competition: "Bundesliga", opponent: "FC Augsburg", venue: "H" });
    no({}, /FC Augsburg/); const late = { start: addDays(today(w), 20), end: addDays(today(w), 24) }; no({ start: today(w) }, /morgen/); no({ ...late, end: addDays(today(w), 20 + MAX_NIGHTS + 1) }, /Nächte/); no({ ...late, site: "emiratlos", cabin: "ratlos" }, /fliegt diese Strecke nicht/); no({ ...late, cabin: "holz" }, /Klasse/); no({ ...late, site: "privatjetzt", cabin: "gross", dest: "tokio" }, /Konto/); no({ ...late, site: "buchding" }, /nicht/); expect(cash(w)).toBe(b);
    w.run("travel.flight", flight(w, late)); no({ start: addDays(today(w), 22), end: addDays(today(w), 28) }, /schon in Rom/); w.store.close();
  });
  it("Reise zu zweit: Chat, Abflug, Rückkehr, danach mehr Nähe und keine doppelten Nachrichten unterwegs", () => {
    const w = setup(); rich(w); const p = friend(w), sym = () => w.one("SELECT sympathy s FROM relationship WHERE career_id=? AND person_id=?", p.id)!.s, s0 = sym(); w.run("travel.flight", flight(w, { people: [p.id] })); const id = view(w).trips[0].id; w.run("travel.stay", { trip: id, stay: "lux" });
    expect(w.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=? AND text LIKE 'Hab uns Flüge nach Rom%'", p.id)!.n).toBe(1); go(w, 5); expect(view(w).trips[0].status).toBe("away"); expect(() => w.run("chat.outing", { person_id: p.id, outing: "kino", date: today(w) })).toThrow(/in Rom/);
    const start = today(w); go(w, 4); expect(view(w).trips[0].status).toBe("done"); expect(w.one("SELECT COUNT(*) n FROM message WHERE career_id=? AND person_id=? AND direction='in' AND date>? AND date<?", p.id, start, today(w))!.n).toBe(0); expect(sym()).toBeGreaterThan(s0 + 3); w.store.close();
  });
  it("Storno zahlt nach Regel zurück, ein neues Spiel sagt die Reise von selbst ab", () => {
    const w = setup(), b = cash(w); w.run("travel.flight", flight(w, { start: addDays(today(w), 20), end: addDays(today(w), 23) })); const t = view(w).trips[0]; w.run("travel.cancel", { trip: t.id }); expect(cash(w)).toBe(b - t.price + Math.round(t.price * 0.8)); expect(() => w.run("travel.cancel", { trip: t.id })).toThrow();
    w.run("travel.flight", flight(w)); w.run("match.plan", { date: addDays(today(w), 7), competition: "Bundesliga", opponent: "RB Leipzig", venue: "A" }); go(w, 5); expect(view(w).trips.filter((x: any) => x.status === "cancelled")).toHaveLength(2); expect(w.one("SELECT COUNT(*) n FROM appointment WHERE career_id=? AND kind='reise' AND status='planned'")!.n).toBe(0); w.store.close();
  });
  it("Ferienhaus: kein Wohnsitz, keine Miete, aber gratis Unterkunft", () => {
    const w = setup(); rich(w, 40_000_000); w.run("time.day"); const h = view(w).properties.find((x: any) => x.site === "casablank" && x.dest !== "tirol")!; expect(() => w.run("asset.rent", { table: "property", id: h.id })).toThrow(/nur zu kaufen/); w.run("asset.buy", { table: "property", id: h.id }); expect(() => w.run("property.residence", { id: h.id })).toThrow(/Ferienhaus/); expect(w.one("SELECT residence r FROM property WHERE career_id=? AND id=?", h.id)!.r).toBe(0);
    w.run("travel.flight", flight(w, { dest: h.dest })); expect(view(w).trips[0].stay.name).toBe(h.name); w.store.close();
  });
  it("Verhandeln: höchstens drei Versuche, Preis sinkt nur beim Handschlag und nie unter den Wiederverkaufswert", () => {
    const w = setup(); w.run("time.day"); let deals = 0; const l = [...view(w).vehicles.map((x: any) => ["vehicle", x]), ...view(w).properties.map((x: any) => ["property", x])] as [string, any][];
    for (const [table, x] of l) { for (let k = 0; k < 4; k++) { const cur = w.one(`SELECT * FROM ${table} WHERE career_id=? AND id=?`, x.id)!; if (cur.haggle?.shut) { expect(() => w.run("web.haggle", { table, id: x.id, offer: 5 })).toThrow(/nicht mehr/); break; } expect(k).toBeLessThan(3); w.run("web.haggle", { table, id: x.id, offer: 5 }); } const y = w.one(`SELECT * FROM ${table} WHERE career_id=? AND id=?`, x.id)!; if (y.haggle.off) { deals++; expect(y.price).toBeLessThan(x.price); if (table === "vehicle") expect(y.price).toBeGreaterThan(y.value); } else expect(y.price).toBe(x.price); }
    expect(deals).toBeGreaterThan(3); expect(deals).toBeLessThan(l.length); expect(() => w.run("web.haggle", { table: "vehicle", id: l[0]![1].id, offer: 90 })).toThrow(); w.store.close();
  });
  it("Geschenke kommen an und werden beim zweiten Mal erkannt, eigene Pakete auch", () => {
    const w = setup(); rich(w); const p = friend(w); w.run("web.order", { item: "kette", person_id: p.id }); w.run("web.order", { item: "tasse" }); go(w, 3); expect(view(w).orders.map((o: any) => o.status).sort()).toEqual(["given", "owned"]); w.run("web.order", { item: "kette", person_id: p.id }); go(w, 3);
    const m = w.all("SELECT text FROM message WHERE career_id=? AND person_id=? AND source_type='purchase' ORDER BY rowid", p.id).map((x) => x.text); expect(m).toHaveLength(2); expect(m[1]).toMatch(/zwei|schon mal/); expect(m.join()).not.toMatch(/\{/); w.store.close();
  });
  it("unter 18: Reise nur mit Familie, kein Mietwagen für Minderjährige; Trainer kann auch buchen", () => {
    const w = setup(); const p = friend(w, "Robin Jung", "friend", { birth_date: "2010-01-01" }); expect(view(w).people.find((x: any) => x.id === p.id).travel).toBe(false); expect(() => w.run("travel.flight", flight(w, { people: [p.id] }))).toThrow(/mitkommen/); w.store.close();
    const c = setup(coachInput); c.run("travel.flight", flight(c)); expect(view(c).trips).toHaveLength(1); c.store.close();
  });
  it("große Auswahl: Ziele, Betten, Mietwagen, Waren und auf jeder Verkaufsseite Anzeigen", () => {
    expect(DESTS.length).toBeGreaterThanOrEqual(90); expect(AIRLINES.length).toBeGreaterThanOrEqual(8); expect(GOODS.length).toBeGreaterThan(110); expect(RIDES.length).toBeGreaterThan(15);
    for (const s of SITES.filter((x) => x.kind === "shop")) expect(GOODS.filter((g) => g.site === s.id).length, s.name).toBeGreaterThan(10);
    for (const d of DESTS) { const l = staysFor("s", d); expect(new Set(l.map((x) => x.id)).size).toBe(l.length); for (const s of ["buchding", "luftbude", "trivialgo"]) expect(l.filter((x) => x.site === s).length, `${s} ${d.name}`).toBeGreaterThan(3); }
    const w = setup(), v = view(w), n = (l: any[], s: string) => l.filter((x) => x.site === s).length; expect(v.vehicles.length).toBeGreaterThan(60); expect(v.properties.length).toBeGreaterThan(55); expect(new Set(v.vehicles.map((x: any) => x.name)).size).toBe(v.vehicles.length);
    for (const s of SITES) if (s.kind === "auto" || s.kind === "immo") expect(n(s.kind === "auto" ? v.vehicles : v.properties, s.id), s.name).toBeGreaterThan(1); w.store.close();
  });
  it("jede Airline bucht mit fertiger Mail, auch der zweite Autoverleih steht richtig auf dem Konto", () => {
    const w = setup(); rich(w); let at = 5; for (const a of AIRLINES) { const o = view(w).origin, dest = DESTS.find((d) => quote("x", a, d, o, { start: addDays(today(w), at), end: addDays(today(w), at + 2), today: today(w), people: 1, cabin: a.cabins[0]!.id }))!; w.run("travel.flight", flight(w, { site: a.id, dest: dest.id, cabin: a.cabins[0]!.id, start: addDays(today(w), at), end: addDays(today(w), at + 2) })); at += 4; const m = w.one("SELECT text FROM message WHERE career_id=? AND channel='email' AND sender_name=?", siteOf(a.id)!.name)!; expect(m.text).toContain(dest.name); expect(m.text).not.toMatch(/\{|undefined/); }
    w.run("travel.ride", { trip: view(w).trips[0].id, ride: "bulli" }); expect(w.one("SELECT COUNT(*) n FROM txn WHERE career_id=? AND description LIKE 'Hertzlich: Bulli Berta%'")!.n).toBe(1); w.store.close();
  });
  it("ältere Spielstände bekommen den großen Markt am nächsten Tag, Gekauftes bleibt", () => {
    const w = setup(); rich(w, 90_000_000); const car = view(w).vehicles[0]; w.run("asset.buy", { table: "vehicle", id: car.id }); const c = new Ctx(w.store, w.id); w.store.run("DELETE FROM vehicle WHERE career_id=? AND status='market'", w.id); c.setFlag("web_market2", null as any); c.setFlag("web_market", "2026-07"); w.run("time.day"); expect(view(w).vehicles.length).toBeGreaterThan(60); expect(w.one("SELECT status FROM vehicle WHERE career_id=? AND id=?", car.id)!.status).toBe("owned"); w.store.close();
  });
});
