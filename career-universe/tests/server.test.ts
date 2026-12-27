import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/index.ts";
import { Store } from "../server/db/store.ts";
import { guessFromOcr, parseCsv, parseDate, parseNumber, previewImport } from "../server/import.ts";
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
  it("ordnet erkannten Text eines Ergebnisbildschirms zu", () => expect(guessFromOcr("SC Freiburg 2 - 1 FC Augsburg\nBallbesitz 57 % 43 %\nSchüsse 14 8", ["SC Freiburg", "FC Augsburg"], "SC Freiburg").match).toMatchObject({ opponent: "FC Augsburg", venue: "H", gf: 2, ga: 1, possession: 57, shots: 14 }));
});
describe("KI-Validierung", () => {
  const s = z.object({ text: z.string().min(1) });
  it("akzeptiert nur das vorgegebene Format", () => { expect(parseStrict('Klar!\n```json\n{"text":"ok"}\n```', s)).toEqual({ text: "ok" }); for (const bad of ["kein json", '{"text":1}', "{}"]) expect(() => parseStrict(bad, s)).toThrow(/nichts gespeichert/); });
});
describe("HTTP-Server", () => {
  const dir = mkdtempSync(join(tmpdir(), "cu-")); let srv: Server, store: Store, base = "", id = "", llm: Server, reply = '{"text":"Antwort der KI"}', llmBody: any;
  const j = async (path: string, body?: unknown, h: Record<string, string> = {}, method = body === undefined ? "GET" : "POST") => { const r = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...h }, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); return { status: r.status, body: t.startsWith("{") || t.startsWith("[") ? JSON.parse(t) : t, headers: r.headers }; };
  beforeAll(async () => {
    store = new Store(join(dir, "t.db")); srv = createApp(store, dir); await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    llm = createServer((q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { llmBody = b ? JSON.parse(b) : null; r.setHeader("content-type", "application/json"); r.end(q.url === "/api/tags" ? JSON.stringify({ models: [{ name: "probe:latest" }] }) : JSON.stringify({ message: { content: reply } })); }); }); await new Promise<void>((ok) => llm.listen(0, "127.0.0.1", ok));
    id = (await j("/api/careers", player)).body.id;
  });
  afterAll(() => { srv.close(); srv.closeAllConnections(); llm.close(); llm.closeAllConnections(); store.close(); rmSync(dir, { recursive: true, force: true }); });
  it("meldet Eingabefehler verständlich", async () => { const r = await j("/api/careers", { ...player, name: "" }); expect(r.status).toBe(400); expect(r.body.error).toMatch(/Namen/); expect((await j(`/api/careers/${id}/cmd/constructor`, {})).status).toBe(400); expect((await j(`/api/careers/${id}/view/constructor`)).status).toBe(400); expect((await j("/api/gibtsnicht")).status).toBe(404); });
  it("weist fremde Herkunft und fremde Hostnamen ab", async () => { expect((await j(`/api/careers/${id}/cmd/time.day`, {}, { origin: "https://boese.example" })).status).toBe(403); expect((await j(`/api/careers/${id}/cmd/time.day`, {}, { "content-type": "text/plain" })).status).toBe(415); });
  it("gibt keine Dateien außerhalb der Oberfläche heraus", async () => { const r = await j("/..%2f..%2fpackage.json"); expect(JSON.stringify(r.body)).not.toContain("devDependencies"); });
  it("liefert Exporte: Spielstand, Kontext, Karrierebuch als Markdown und PDF", async () => {
    await j(`/api/careers/${id}/cmd/match.save`, { date: "2026-08-22", competition: "Bundesliga", opponent: "FC Augsburg", venue: "H", gf: 2, ga: 0, minutes: 90, goals: 1, rating: 8 });
    const dump = await j(`/api/careers/${id}/export.json`); expect((await j("/api/import", { dump: dump.body, name: "Kopie" })).status).toBe(200);
    expect((await j(`/api/careers/${id}/context.md`)).body).toMatch(/FC Augsburg[\s\S]*Bestätigt \(EA FC\)|Bestätigt \(EA FC\)[\s\S]*FC Augsburg/); expect((await j(`/api/careers/${id}/book.md`)).body).toContain("## Saison 2026/27");
    const pdf = await fetch(`${base}/api/careers/${id}/book.pdf`); const b = Buffer.from(await pdf.arrayBuffer()); expect(b.subarray(0, 5).toString()).toBe("%PDF-"); expect(b.length).toBeGreaterThan(5000);
  });
  it("arbeitet ohne KI mit Regelwerk", async () => { for (const role of ["agent", "journalist", "coach", "assistant", "director", "president", "teammate", "fan", "finance", "chronicler"]) { const r = await j(`/api/careers/${id}/ai/ask`, { role }); expect(r.body.provider).toBe("Regelwerk"); expect(r.body.text.length, role).toBeGreaterThan(40); expect(r.body.text).not.toMatch(/undefined|null|NaN/); } });
  it("nutzt Ollama über den Adapter, validiert und fällt bei Fehlern zurück", async () => {
    const url = `http://127.0.0.1:${(llm.address() as AddressInfo).port}`, actions = () => store.one("SELECT COUNT(*) n FROM action WHERE career_id=?", id)!.n;
    await j("/api/ai/config", { provider: "ollama", url, model: "probe" }); expect((await j("/api/ai/test", {})).body.message).toMatch(/gefunden/);
    const n = actions(), r = await j(`/api/careers/${id}/ai/ask`, { role: "agent", question: "Wie stehe ich?" }); expect(r.body.text).toBe("Antwort der KI"); expect(llmBody.messages[0].content).toMatch(/Erfinde keine/); expect(actions()).toBe(n); // Antwort allein verändert nichts
    reply = "Unsinn"; const f = await j(`/api/careers/${id}/ai/ask`, { role: "agent" }); expect(f.body.provider).toBe("Regelwerk"); expect(f.body.fallback).toMatch(/gültige/);
    reply = '{"text":"Klar, wir reden morgen."}'; const p = store.one("SELECT id FROM person WHERE career_id=? AND role='agent' AND active=1", id)!.id; expect((await j(`/api/careers/${id}/ai/chat`, { person_id: p, text: "Wie sieht es aus?" })).body.result).toBe("Klar, wir reden morgen.");
    await j("/api/ai/config", { provider: "none" });
  });
  it("gibt gespeicherte Schlüssel nie wieder aus", async () => { await j("/api/ai/config", { provider: "openai", url: "http://127.0.0.1:9/v1", model: "x", key: "geheim-123" }); expect(JSON.stringify((await j("/api/ai/config")).body)).not.toContain("geheim-123"); expect(JSON.stringify((await j(`/api/careers/${id}/export.json`)).body)).not.toContain("geheim-123"); await j("/api/ai/config", { provider: "none" }); });
  it("prüft importierte Storylines einzeln", async () => { const r = await j(`/api/careers/${id}/story/preview`, { text: 'Gern!\n```json\n{"templates":[{"id":"ok_story","title":"Titel","category":"Test","text":"Ein langer Text zur Lage","choices":[{"label":"Ja","outcome":"Gut"}]},{"id":"X"}]}\n```' }); expect(r.body.items.map((x: any) => x.ok)).toEqual([true, false]); });
  it("sichert die Datenbankdatei", () => { store.backupFile(join(dir, "t.db"), "start"); expect(readdirSync(join(dir, "backups"))).toHaveLength(1); });
  it("löscht nur die gewählte Karriere", async () => { const l = (await j("/api/careers")).body; const copy = l.find((c: any) => c.name === "Kopie").id; expect((await j(`/api/careers/${copy}`, undefined, {}, "DELETE")).status).toBe(200); expect((await j("/api/careers")).body.map((c: any) => c.id)).toEqual([id]); expect(store.one("SELECT COUNT(*) n FROM match WHERE career_id=?", copy)!.n).toBe(0); });
});
