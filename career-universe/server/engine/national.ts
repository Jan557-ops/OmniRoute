import type { Row } from "../db/store.ts";
import { addDays } from "../../shared/dates.ts";
import { POSITION_GROUP } from "../../shared/constants.ts";
import { fakePerson, poolFor } from "../data/names.ts";
import { clamp, Ctx, UserError } from "./context.ts";
import { deliver, email } from "./chat.ts";
import { formOf } from "./market.ts";
import { publish } from "./media.ts";
import { addPerson } from "./people.ts";
import { fresh } from "./voices.ts";

export const WINDOWS: Record<string, string> = { "09": "September", "10": "Oktober", "11": "November", "03": "März", "06": "Juni" };
export const windowKey = (date: string) => `${date.slice(0, 4)}-${date.slice(5, 7)}`;
const STRENGTH: Record<string, number> = { Frankreich: 87, Spanien: 87, England: 86, Brasilien: 85, Argentinien: 85, Portugal: 85, Deutschland: 84, Italien: 83, Niederlande: 83, Belgien: 81, Kroatien: 80, Uruguay: 80, Kolumbien: 79, Marokko: 80, Dänemark: 78, Schweiz: 77, Österreich: 77, Türkei: 78, Norwegen: 78, Serbien: 77, Schweden: 77, Japan: 77, Senegal: 78, Polen: 76, Ukraine: 76, USA: 76, Mexiko: 76, Nigeria: 77, Elfenbeinküste: 77, Tschechien: 75, Schottland: 75, Ungarn: 74, Südkorea: 76, Ecuador: 77 };

export function setupNational(ctx: Ctx, o: { status?: string; caps?: number; goals?: number; captain?: boolean } = {}) {
  const me = ctx.self();
  if (!me.nationality || !ctx.isPlayer) return;
  const lvl = STRENGTH[me.nationality] ?? 71, pos = ctx.profile()?.position ?? "ZM", rng = ctx.rng("national");
  const coach = addPerson(ctx, "national_coach", { rel: 48, age: [45, 64], nationality: me.nationality, bio: `Nationaltrainer ${me.nationality} (fiktiv)` });
  const rivals = Array.from({ length: 4 }, (_, i) => ({ name: fakePerson(rng, { pool: poolFor(me.nationality) }).name, position: pos, overall: lvl + 2 - i * 2 + rng.int(-1, 1), form: Math.round(rng.range(6.6, 7.4) * 10) / 10 }));
  ctx.add("national_status", { country: me.nationality, caps_before: o.caps ?? 0, goals_before: o.goals ?? 0, status: o.status ?? "none", captain: o.captain ? 1 : 0, coach_person_id: coach.id, rivals });
}
export const national = (ctx: Ctx) => ctx.one("SELECT * FROM national_status WHERE career_id=?");
export function nationalScore(ctx: Ctx): { me: number; rivals: Row[]; rank: number; slots: number } | null {
  const n = national(ctx), p = ctx.profile();
  if (!n) return null;
  const trust = ctx.relation(n.coach_person_id)?.trust ?? 50, form = formOf(ctx, 8) ?? 6.6, ov = p?.overall ?? (ctx.club()?.level ?? 70) - 3;
  const me = Math.round((ov + (form - 6.9) * 5 + (trust - 50) / 14 + (n.status === "squad" ? 1.2 : 0)) * 10) / 10;
  const rivals = (n.rivals as Row[]).map((r) => ({ ...r, score: Math.round((r.overall + (r.form - 6.9) * 5) * 10) / 10 })).sort((a, b) => b.score - a.score);
  const slots = POSITION_GROUP[p?.position ?? "ZM"] === "GK" ? 3 : 2;
  return { me, rivals, rank: rivals.filter((r) => r.score > me).length + 1, slots };
}
export function callup(ctx: Ctx, result: "nominated" | "omitted", origin: "ingame" | "simulated", o: { tournament?: string; note?: string; window?: string } = {}) {
  const n = national(ctx);
  if (!n) throw new UserError("Hinterlege zuerst eine Nationalität.");
  const window = o.window ?? windowKey(ctx.date), prev = ctx.one("SELECT * FROM callup WHERE career_id=? AND window=?", window);
  if (prev?.origin === "ingame" && origin === "simulated") return; // EA FC hat immer Vorrang.
  const s = nationalScore(ctx), label = `${WINDOWS[window.slice(5)] ?? new Date(`${window}-15`).toLocaleString("de-DE", { month: "long" })} ${window.slice(0, 4)}`;
  if (prev) {
    ctx.store.run("DELETE FROM news WHERE career_id=? AND source_type='callup' AND source_id=?", ctx.id, prev.id);
    ctx.save("callup", prev.id, { result, origin, tournament: o.tournament ?? null, note: o.note ?? null, date: ctx.date });
  }
  const c = prev ?? ctx.add("callup", { window, date: ctx.date, result, origin, tournament: o.tournament, note: o.note, score: s?.me });
  const yes = result === "nominated", me = ctx.self().name, src = { type: "callup", id: c.id };
  ctx.save("national_status", n.id, { status: yes ? "squad" : n.status === "squad" ? "dropped" : n.status });
  if (yes && n.caps_before === 0 && !ctx.one("SELECT id FROM chronicle WHERE career_id=? AND kind='national'")) ctx.chronicle("national", `Erste dokumentierte Nominierung für ${n.country}`, o.tournament ?? label, { importance: 3, info: origin === "ingame" ? "confirmed" : "simulated", src });
  if (yes || n.status === "squad") publish(ctx, { category: "Nationalmannschaft", info: origin === "ingame" ? "confirmed" : "simulated", importance: 2, headline: yes ? `${n.country} nominiert ${me}` : `${me} fehlt im Aufgebot von ${n.country}`, body: yes ? `${me} steht im Aufgebot für ${o.tournament ?? `die Länderspiele im ${label}`}.` : `Das Trainerteam verzichtet im ${label} auf ${me}.`, persons: [me], src });
  ctx.adjust("morale", yes ? 5 : n.status === "squad" ? -5 : -1, yes ? "Nominierung zur Nationalmannschaft" : "Nicht nominiert", src);
  if (yes) ctx.adjust("reputation", 0.8, "Nominierung zur Nationalmannschaft", src);
  const coach = ctx.one("SELECT * FROM person WHERE career_id=? AND id=?", n.coach_person_id);
  if (yes && coach) deliver(ctx, coach, fresh(ctx, coach, ["Du bist dabei. Komm fit an.", "Hab dich nominiert. Wir sehen uns.", "Bist wieder im Kader. Freu mich auf dich.", "Koffer packen, du bist dabei."], ctx.rng("callup", coach.id, ctx.date)), { src, options: [{ id: "a", label: "Danke, ich freu mich", effects: ["trust.p+3", "respect.p+2"], reply: "Dann bis bald." }, { id: "b", label: "Ich will von Anfang an spielen", effects: ["respect.p+2", "trust.p+1"], reply: "Das liegt an dir." }] });
  if (origin === "simulated") email(ctx, `Verband ${n.country}`, yes ? "Nominierung (simuliert)" : "Kaderinformation (simuliert)", `${yes ? "Sie wurden für die kommenden Länderspiele nominiert." : "Sie gehören diesmal nicht zum Aufgebot."}\n\nDiese Entscheidung ist simuliert. Trage unter „Nationalmannschaft“ die tatsächliche Nominierung aus EA FC ein – sie hat immer Vorrang.`, { link: "nationalmannschaft", src });
  ctx.note("national", yes ? `Nominierung für ${n.country}${origin === "simulated" ? " (simuliert)" : ""}` : `Nicht für ${n.country} nominiert${origin === "simulated" ? " (simuliert)" : ""}`, "nationalmannschaft", { level: yes ? 3 : 2 });
}
export function dailyNational(ctx: Ctx) {
  if (!ctx.isPlayer || ctx.date.slice(8) !== "01") return;
  const n = national(ctx);
  if (!n) return;
  const rng = ctx.rng("nat", ctx.date);
  ctx.save("national_status", n.id, { rivals: (n.rivals as Row[]).map((r) => ({ ...r, form: Math.round(clamp(r.form + rng.range(-0.3, 0.3), 6, 8.2) * 10) / 10 })) });
  if (!WINDOWS[ctx.date.slice(5, 7)] || ctx.one("SELECT id FROM callup WHERE career_id=? AND window=?", windowKey(ctx.date))) return;
  const s = nationalScore(ctx), st = ctx.state();
  if (!s || ctx.one("SELECT COUNT(*) n FROM match WHERE career_id=? AND status='played' AND minutes>0 AND date>?", addDays(ctx.date, -120))!.n < 3) return;
  const fit = !(st.injury_until && st.injury_until > ctx.date), ok = fit && s.me >= (STRENGTH[n.country] ?? 71) - 5 && s.rank <= s.slots;
  if (ok || n.status === "squad" || s.rank <= s.slots + 1) callup(ctx, ok ? "nominated" : "omitted", "simulated", { note: ok ? `Rang ${s.rank} auf deiner Position` : fit ? `Rang ${s.rank} auf deiner Position` : "Verletzt" });
}
