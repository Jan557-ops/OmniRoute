import { describe, expect, it } from "vitest";
import { rewindTo } from "../server/db/history.ts";
import { aggregate } from "../shared/stats.ts";
import { VIEWS, view } from "../server/views.ts";
import type { CreateInput } from "../server/engine/create.ts";
import { loadParts } from "../server/db/history.ts";
import { Store } from "../server/db/store.ts";
import { pack, split } from "../web/saves.ts";
import { playSeason, setup, snapshot } from "./helpers.ts";

const SEASONS = 6;
export function simulate(name: string, input: CreateInput) {
  for (const realism of ["relaxed", "realistic", "hardcore"] as const)
    describe(`${name}, ${realism}: ${SEASONS} Saisons`, () => {
      const w = setup({ ...input, realism });
      it("läuft vollständig und bleibt konsistent und plausibel", () => {
        for (let i = 0; i < SEASONS; i++) {
          playSeason(w, `${name}-${i}`, i === 2 ? 0.6 : 0.15);
          const closed = w.all("SELECT * FROM season WHERE career_id=? AND status='closed' ORDER BY start_date").at(-1)!, ms = w.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND team='club'", closed.id);
          expect(ms.length).toBe(38);
          expect(closed.review.totals).toEqual(aggregate(ms as any, input.mode as any)); // Rückblick = Neuberechnung aus den gespeicherten Spielen
          const st = w.one("SELECT * FROM persona_state WHERE career_id=?")!; for (const k of ["reputation", "media", "fans", "morale", "fitness", "board"]) { expect(st[k]).toBeGreaterThanOrEqual(0); expect(st[k]).toBeLessThanOrEqual(100); }
        }
        expect(w.all("SELECT id FROM season WHERE career_id=?")).toHaveLength(SEASONS + 1);
        // Datenbankintegrität
        expect(w.store.db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
        // Kein doppeltes Gehalt: genau eine Zahlung je Vertrag und Monat
        expect(w.all("SELECT period_key, COUNT(*) n FROM txn WHERE career_id=? AND category='salary' GROUP BY 1 HAVING n>1")).toEqual([]);
        const k = w.all("SELECT * FROM contract WHERE career_id=? ORDER BY start_date"), paid = w.one("SELECT SUM(amount) s FROM txn WHERE career_id=? AND category='salary'")!.s;
        const owed = k.reduce((s, c) => s + (c.wage / 7) * Math.max(0, (Date.parse(c.paid_until) - Date.parse(c.start_date)) / 86400000 + 1), 0); expect(Math.abs(paid / owed - 1)).toBeLessThan(0.002);
        // Keine Verträge überlappen
        for (let i = 1; i < k.length; i++) expect(k[i]!.start_date > (k[i - 1]!.ended_date ?? k[i - 1]!.end_date)).toBe(true);
        // Marktwertentwicklung bleibt im Rahmen
        if (input.mode === "player") { const mv = w.all("SELECT date,value FROM metric WHERE career_id=? AND name='market_value' ORDER BY date"); const v = mv.map((m) => m.value); expect(Math.min(...v)).toBeGreaterThan(1_000_000); expect(Math.max(...v)).toBeLessThan(90_000_000); }
        // Ereignisdichte, Gerüchte und Angebote bleiben realistisch
        const n = (s: string) => w.one(s)!.n as number, years = SEASONS, factor = realism === "relaxed" ? 1.6 : 1;
        expect(n("SELECT COUNT(*) n FROM event_instance WHERE career_id=?") / years).toBeGreaterThan(8); expect(n("SELECT COUNT(*) n FROM event_instance WHERE career_id=?") / years).toBeLessThan(36 * factor);
        expect(n("SELECT COUNT(*) n FROM transfer_offer WHERE career_id=? AND origin='simulated' AND kind<>'renewal'") / years).toBeLessThanOrEqual(6 * factor);
        // Sponsoring nie höher als erlaubt, Vermögen nicht explodiert
        const bal = n("SELECT SUM(amount) n FROM txn WHERE career_id=? AND account='personal'"); expect(bal).toBeGreaterThan(0); expect(bal).toBeLessThan(paid * 1.6);
        if (input.mode === "coach") { const c = n("SELECT SUM(amount) n FROM txn WHERE career_id=? AND account='club'"); expect(c).toBeGreaterThan(-20_000_000); expect(c).toBeLessThan(120_000_000); }
        // Kein offenes Ereignis bleibt über seine Frist hinaus liegen
        const d = w.store.one("SELECT game_date d FROM career WHERE id=?", w.id)!.d; expect(w.all("SELECT id FROM event_instance WHERE career_id=? AND status='open' AND due<?", d)).toEqual([]);
        for (const v of Object.keys(VIEWS)) { const t = performance.now(), j = JSON.stringify(view(w.store, w.id, v)); expect(j, v).not.toMatch(/NaN|\{\w+\}/); expect(performance.now() - t, `${v} zu langsam`).toBeLessThan(700); }
      });
      it("passt nach allen Saisons in die Kontospeicherung und lädt unverändert", () => {
        const parts = split(w.store, w.id), sizes = parts.map((t) => pack(t).length); expect(Math.max(...sizes)).toBeLessThan(240_000); expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(4_000_000);
        const b = new Store(); loadParts(b, w.id, parts.flatMap((t) => JSON.parse(t)), []); expect(snapshot({ store: b, id: w.id })).toEqual(snapshot(w)); b.close();
      });
      it("lässt sich über einen Saisonwechsel hinweg exakt zurückspulen", () => {
        const s = snapshot(w); playSeason(w, "rewind", 0.1);
        const first = w.store.one("SELECT MIN(id) i FROM action WHERE career_id=? AND season_id=(SELECT id FROM season WHERE career_id=? AND status='closed' ORDER BY start_date DESC LIMIT 1)", w.id, w.id)!.i;
        rewindTo(w.store, w.id, first); expect(snapshot(w)).toEqual(s);
      });
    });
}
