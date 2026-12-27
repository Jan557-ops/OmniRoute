import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handle, readableError } from "../server/routes.ts";
import { setModel } from "../server/ai.ts";
import { Store } from "../server/db/store.ts";
import { parseCsv, parseDate, parseNumber, previewImport } from "../server/import.ts";
import { parseStrict } from "../server/ai.ts";
import { z } from "zod";
import { coachInput, player, setup } from "./helpers.ts";

describe("Import", () => {
  it("liest CSV mit Anführungszeichen, Umbrüchen und BOM", () => expect(parseCsv('\uFEFFa;b\r\n"x;1";"Zeile 1\nZeile ""2"""\r\n')).toEqual([["a", "b"], ["x;1", 'Zeile 1\nZeile "2"']]));
  it("versteht deutsche und englische Zahlen und Daten", () => { expect([parseNumber("12,5 Mio. €"), parseNumber("€850K"), parseNumber("1.250.000"), parseNumber("1,250,000"), parseNumber("7,3"), parseNumber("abc")]).toEqual([12_500_000, 850_000, 1_250_000, 1_250_000, 7.3, null]); expect([parseDate("3.9.2026"), parseDate("2026-09-03"), parseDate("31.02.2026")]).toEqual(["2026-09-03", "2026-09-03", null]); });
  it("zeigt Fehler je Zeile und unbekannte Spalten", () => { const p = previewImport("matches", "Datum;Gegner;Wettbewerb;Ort;Eigene Tore;Gegentore;Quatsch\n22.08.2026;FC Augsburg;Bundesliga;H;2;x;1"); expect(p.unmapped).toEqual(["Quatsch"]); expect(p.rows[0]!.errors.join()).toContain("Gegentore"); });
  it("übernimmt geprüfte Resultate, Tabelle, Kader, Statistiken, Angebote und Profil", () => {
    const w = setup(), rows = (k: any, t: string) => { const p = previewImport(k, t); expect(p.rows.flatMap((r) => r.errors)).toEqual([]); return w.run("import.commit", { kind: k, rows: p.rows.map((r) => r.values) }).result; };
    expect(rows("matches", "Datum;Gegner;Wettbewerb;Ort;Eigene Tore;Gegentore;Minuten;Tore;Bewertung\n29.08.2026;RB Leipzig;Bundesliga;A;1;1;90;1;7,8\n22.08.2026;FC Augsburg;Bundesliga;H;2;0;90;1;7,5")).toEqual({ imported: 2 });
    rows("standings", '[{"rank":1,"team":"SC Freiburg","points":4},{"rank":2,"team":"RB Leipzig","points":4}]'); rows("stats", "Saison;Verein;Wettbewerb;Einsätze;Tore\n2025/26;SC Freiburg;Bundesliga;20;5"); rows("offers", "Verein;Gehalt;Laufzeit;Ablöse\nRB Leipzig;60K;4;20 Mio"); rows("profile", "GES;Marktwert;Gehalt/Woche\n76;14 Mio;30000");
    expect(w.one("SELECT overall,market_value FROM player_profile WHERE career_id=? AND overall=76")!.market_value).toBe(14e6); expect(w.one("SELECT wage FROM contract WHERE career_id=? AND status='active'")!.wage).toBe(30000);
    const c = setup({ ...coachInput, generate_squad: false }); c.run("import.commit", { kind: "squad", rows: previewImport("squad", "Name,Position,OVR,Age\nMax Muster,CB,71,24").rows.map((r) => r.values) }); expect(c.one("SELECT position FROM player_profile WHERE career_id=? AND overall=71")!.position).toBe("IV");
  });
});
describe("KI-Validierung", () => {
  const s = z.object({ text: z.string().min(1) });
  it("akzeptiert nur das vorgegebene Format", () => { expect(parseStrict('Klar!\n```json\n{"text":"ok"}\n```', s)).toEqual({ text: "ok" }); for (const bad of ["kein json", '{"text":1}', "{}"]) expect(() => parseStrict(bad, s)).toThrow(/nichts gespeichert/); });
});
describe("Funktionen der Anwendung", () => {
  let store: Store, id = "", seen: any = null, reply = '{"text":"Antwort der KI"}';
  const files = async () => { const { readFileSync } = await import("node:fs"), f = (n: string) => new Uint8Array(readFileSync(new URL(`../node_modules/dejavu-fonts-ttf/ttf/${n}.ttf`, import.meta.url))); return { Document: (await import("pdfkit-browser")).default, regular: f("DejaVuSans"), bold: f("DejaVuSans-Bold") }; };
  const j = async (path: string, body?: unknown, method?: string) => { try { return { ok: true, body: await handle(store, { pdf: files }, path, body, method) }; } catch (e) { return { ok: false, body: { error: readableError(e) } as any }; } };
  const claude = { label: "Claude", chat: async (system: string, user: string) => { seen = { system, user }; return reply; }, look: async (images: Blob[], prompt: string) => { seen = { images, prompt }; return reply; } };
  const actions = () => store.one("SELECT COUNT(*) n FROM action WHERE career_id=?", id)!.n;
  beforeAll(async () => { store = new Store(); id = (await j("/careers", player)).body.id; });
  afterAll(() => { setModel(null); store.close(); });
  it("meldet Eingabefehler verständlich", async () => { const r = await j("/careers", { ...player, name: "" }); expect(r.ok).toBe(false); expect(r.body.error).toMatch(/Namen/); for (const p of [`/careers/${id}/cmd/constructor`, `/careers/${id}/view/constructor`, "/quatsch"]) expect((await j(p, p.includes("cmd") ? {} : undefined)).ok).toBe(false); });
  it("liefert Exporte: Spielstand, Kontext, Karrierebuch als Markdown und PDF", async () => {
    await j(`/careers/${id}/cmd/match.save`, { date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf: 2, ga: 0, minutes: 90, goals: 1, rating: 8 });
    const dump = JSON.parse((await j(`/careers/${id}/export.json`)).body.file.data); expect((await j("/import", { dump, name: "Kopie" })).ok).toBe(true);
    const ctx = (await j(`/careers/${id}/context.md`)).body.file.data; expect(ctx).toContain("FC Augsburg"); expect(ctx).toContain("Bestätigt (EA FC)"); expect((await j(`/careers/${id}/book.md`)).body.file.data).toContain("## Saison 2026/27");
    const pdf = (await j(`/careers/${id}/book.pdf`)).body.file; expect(new TextDecoder().decode(pdf.data.slice(0, 5))).toBe("%PDF-"); expect(pdf.data.length).toBeGreaterThan(5000); expect(pdf.name).toMatch(/\.pdf$/);
  });
  it("arbeitet ohne KI mit Regelwerk", async () => { for (const role of ["agent", "journalist", "coach", "assistant", "director", "president", "teammate", "fan", "finance", "chronicler"]) { const r = await j(`/careers/${id}/ai/ask`, { role }); expect(r.body.provider).toBe("Regelwerk"); expect(r.body.text.length).toBeGreaterThan(40); } expect((await j(`/careers/${id}/photo`, { images: [new Blob(["x"])] })).body.error).toMatch(/von Hand/); });
  it("nutzt Claude über den Adapter, validiert und fällt bei Fehlern zurück", async () => {
    setModel(claude); const n = actions(), r = await j(`/careers/${id}/ai/ask`, { role: "agent", question: "Wie stehe ich?" }); expect(r.body.text).toBe("Antwort der KI"); expect(seen.system).toMatch(/Erfinde keine/); expect(actions()).toBe(n); // Antwort allein verändert nichts
    reply = "Unsinn"; const f = await j(`/careers/${id}/ai/ask`, { role: "agent" }); expect(f.body.provider).toBe("Regelwerk"); expect(f.body.fallback).toMatch(/gültige/);
    reply = '{"text":"Klar, wir reden morgen."}'; const p = store.one("SELECT id FROM person WHERE career_id=? AND role='agent' AND active=1", id)!.id; expect((await j(`/careers/${id}/ai/chat`, { person_id: p, text: "Wie sieht es aus?" })).body.result).toBe("Klar, wir reden morgen.");
    expect((await j("/ai/config", { provider: "none" })).body.active).toBe(false); expect((await j(`/careers/${id}/ai/ask`, { role: "agent" })).body.provider).toBe("Regelwerk"); await j("/ai/config", { provider: "claude" });
  });
  it("liest Fotos nur als Vorschlag und prüft jeden Wert", async () => {
    setModel(claude); const n = actions(), img = [new Blob(["x"], { type: "image/jpeg" })];
    reply = '```json\n{"kind":"matches","rows":[{"date":"2026-08-29","opponent":"RB Leipzig","competition":"Bundesliga","venue":"A","gf":3,"ga":1,"goals":2,"rating":9.1},{"opponent":"FC Augsburg","gf":"x"}],"note":"Zweite Zeile unscharf"}\n```';
    const r = await j(`/careers/${id}/photo`, { images: img }); expect(r.body).toMatchObject({ kind: "matches", note: "Zweite Zeile unscharf" }); expect(r.body.rows[0].errors.join()).toMatch(/^Minuten fehlen/); expect(r.body.rows[0].values).toMatchObject({ opponent: "RB Leipzig", gf: 3, goals: 2 }); expect(r.body.rows[1].errors.length).toBeGreaterThan(0); expect(actions()).toBe(n); expect(seen.prompt).toContain(player.club.name);
    const done = await j(`/careers/${id}/cmd/import.commit`, { kind: "matches", rows: [{ ...r.body.rows[0].values, minutes: 90 }] }); expect(done.body.error).toBeUndefined(); expect(done.body.result).toEqual({ imported: 1 });
    reply = '{"kind":"matches","rows":[],"note":"Nur ein Menü zu sehen."}'; expect((await j(`/careers/${id}/photo`, { images: img })).body.error).toMatch(/Nur ein Menü/); expect((await j(`/careers/${id}/photo`, { images: [] })).body.error).toMatch(/Foto auswählen/);
    setModel(null);
  });
  it("prüft importierte Storylines einzeln", async () => { const r = await j(`/careers/${id}/story/preview`, { text: 'Gern!\n```json\n{"templates":[{"id":"ok_story","title":"Titel","category":"Test","text":"Ein langer Text zur Lage","choices":[{"label":"Ja","outcome":"Gut"}]},{"id":"X"}]}\n```' }); expect(r.body.items.map((x: any) => x.ok)).toEqual([true, false]); });
  it("löscht nur die gewählte Karriere", async () => { const l = (await j("/careers")).body; const copy = l.find((c: any) => c.name === "Kopie").id; expect((await j(`/careers/${copy}`, undefined, "DELETE")).ok).toBe(true); expect((await j("/careers")).body.map((c: any) => c.id)).toEqual([id]); expect(store.one("SELECT COUNT(*) n FROM match WHERE career_id=?", copy)!.n).toBe(0); });
});
