import type { Row, Store } from "../db/store.ts";
import { rewindTo } from "../db/history.ts";
import { fmtDate } from "../../shared/dates.ts";
import { Ctx, UserError } from "./context.ts";
import { hasJersey, takeJersey } from "./jerseys.ts";
import { resetMatch, saveMatch, STAT } from "./matches.ts";
import { advanceTo } from "./time.ts";

/**
 * Im Datum zurückgehen. Alles, was die Tage danach gebracht haben (Nachrichten, Zahlungen, Ereignisse), verschwindet.
 * Was der Nutzer eingetragen hat, bleibt: Spiele, Mannschaft, Personen, Einstellungen und Nachträge aus früheren Saisons.
 * Ergebnisse, die nach dem neuen Datum liegen, werden wieder zu geplanten Spielen.
 */
const KEEP = new Set(["team.save", "team.add", "team.leave", "team.sort", "person.save", "career.settings", "career.goals", "profile.update", "baseline.save", "world.club", "world.competition", "squad.add", "squad.update", "squad.remove", "squad.generate", "tactic.save", "tactic.remove", "story.import", "story.toggle", "schedule.load", "time.keep", "place.save", "place.remove", "place.reset"]);
const KEEP_IMPORT = /^\{"kind":"(squad|stats|profile)"/;
/** Nur Angaben des Nutzers, keine Folgen wie Buchungen oder Meldungen. */
const TABLES = new Set(["career", "person", "player_profile", "coach_profile", "relationship", "club", "competition", "tactic", "baseline_stat", "custom_template", "place", "draw"]);
const WIPED = new Set(["baseline_stat", "tactic", "custom_template", "place"]);
/** Verträge gelten ab ihrem Tag. Gehalt und Laufzeit der eigenen Person gehen deshalb mit zurück. */
const OF_CONTRACT = new Set(["wage", "contract_until"]);
const NOT_CAREER = new Set(["id", "key", "seq", "seed", "game_date", "updated_at", "season_id", "club_id", "parent_club_id", "person_id"]);
const FIXTURE = ["date", "competition_id", "club_id", "opponent", "venue", "venue_open", "team", "round", "derby", "place"] as const;

/** Frühestes erreichbares Datum in der laufenden Saison und die Ergebnisse, die dabei wieder offen würden. */
export function backView(ctx: Ctx) {
  const first = ctx.one("SELECT date_before d FROM action WHERE career_id=? AND season_id=? ORDER BY id LIMIT 1", ctx.season.id)?.d as string | undefined, min = first && first > ctx.season.start_date ? first : (first ?? ctx.date);
  return { min, games: ctx.all("SELECT id, date, opponent, venue, gf, ga FROM match WHERE career_id=? AND season_id=? AND status='played' AND date>? ORDER BY date", ctx.season.id, min) };
}

interface Change { tbl: string; id: string; op: "I" | "U" | "D"; row: Row; cols: string[] }
/** Was der Nutzer ab einer Aktion selbst geändert hat, als Vorwärtsschritte. Das Protokoll kennt nur die alten Werte, die neuen ergeben sich aus dem jeweils nächsten Eintrag. */
function ownChanges(s: Store, careerId: string, from: number): Change[] {
  const own = new Set(s.all("SELECT id, command, substr(input_json,1,40) i FROM action WHERE career_id=? AND id>=?", careerId, from).filter((a) => KEEP.has(a.command) || (a.command === "import.commit" && KEEP_IMPORT.test(a.i ?? ""))).map((a) => a.id));
  const later = new Map<string, Row | null>(), out: Change[] = [];
  for (const c of s.db.prepare("SELECT * FROM change_log WHERE career_id=? AND action_id>=? ORDER BY id DESC").all(careerId, from) as Row[]) {
    if (!TABLES.has(c.tbl)) continue;
    const key = `${c.tbl}/${c.row_id}`, old = c.old_json ? (JSON.parse(c.old_json) as Row) : null, now = later.has(key) ? later.get(key)! : ((s.db.prepare(`SELECT * FROM ${c.tbl} WHERE id=?`).get(c.row_id) as Row | undefined) ?? null);
    later.set(key, old);
    if (!own.has(c.action_id)) continue;
    if (c.op === "D") out.push({ tbl: c.tbl, id: c.row_id, op: "D", row: {}, cols: [] });
    else if (now) out.push({ tbl: c.tbl, id: c.row_id, op: c.op, row: now, cols: c.op === "I" ? Object.keys(now) : Object.keys(now).filter((k) => old && k in old && old[k] !== now[k]) });
  }
  return out.reverse();
}
function apply(s: Store, careerId: string, l: Change[], me: string | null) {
  const refs = new Map<string, { from: string; table: string }[]>(), missing = (t: string, row: Row, k: string) => { if (!refs.has(t)) refs.set(t, s.all(`PRAGMA foreign_key_list(${t})`) as any); const r = refs.get(t)!.find((x) => x.from === k); return !!r && row[k] != null && !s.one(`SELECT 1 x FROM ${r.table} WHERE id=?`, row[k]); };
  for (const c of l) {
    const cols = c.cols.filter((k) => s.columns(c.tbl).has(k) && !(c.tbl === "career" && NOT_CAREER.has(k)) && !(c.tbl === "player_profile" && c.op === "U" && c.row.person_id === me && OF_CONTRACT.has(k)));
    if (c.op === "D") { if (WIPED.has(c.tbl)) s.db.prepare(`DELETE FROM ${c.tbl} WHERE id=? AND career_id=?`).run(c.id, careerId); continue; }
    // Verweist eine Zeile auf etwas, das es an dem Tag noch nicht gab, etwa einen Mitspieler, der mit weg ist, bleibt sie draußen.
    if (c.op === "I") { if (!cols.some((k) => missing(c.tbl, c.row, k))) s.db.prepare(`INSERT OR IGNORE INTO ${c.tbl}(${cols.join(",")}) VALUES(${cols.map(() => "?").join(",")})`).run(...cols.map((k) => c.row[k])); continue; }
    const set = cols.filter((k) => !missing(c.tbl, c.row, k)); if (set.length) s.db.prepare(`UPDATE ${c.tbl} SET ${set.map((k) => `${k}=?`).join(",")} WHERE id=?`).run(...set.map((k) => c.row[k]), c.id);
  }
}

export function goBack(store: Store, careerId: string, date: string): { reopened: number } {
  return store.tx(() => {
    const was = new Ctx(store, careerId), { min } = backView(was);
    if (date >= was.date) throw new UserError("Das Datum muss vor dem heutigen liegen.");
    if (date < min) throw new UserError(min < was.date ? `Zurück geht es höchstens bis zum ${fmtDate(min)}. Ältere Stände findest du unter „Spielstände“.` : "Weiter zurück geht es hier nicht. Ältere Stände findest du unter „Spielstände“.");
    const from = store.one("SELECT id, date_before FROM action WHERE career_id=? AND date_after>? ORDER BY id LIMIT 1", careerId, date); if (!from) throw new UserError("Für diese Zeit fehlt das Protokoll. Ältere Stände findest du unter „Spielstände“.");
    const all = (t: string) => was.all(`SELECT * FROM ${t} WHERE career_id=? ORDER BY rowid`), season = was.season.id, club = was.career.club_id;
    const matches = all("match"), players = all("match_player"), jerseys = all("jersey"), comps = new Map(all("competition").map((c) => [c.id, c])), places = was.all("SELECT id, lineup FROM person WHERE career_id=? AND role IN ('self','teammate')"), own = ownChanges(store, careerId, from.id);
    rewindTo(store, careerId, from.id, `Vor dem Zurückgehen auf den ${fmtDate(date)}`);
    const start = (command: string, label: string) => { const id = Number(store.run("INSERT INTO action(career_id,created_at,date_before,date_after,command,label,input_json,season_id) VALUES(?,?,?,?,?,?,?,?)", careerId, new Date().toISOString(), from.date_before, from.date_before, command, label, JSON.stringify({ date }), season).lastInsertRowid); store.run("UPDATE log_ctx SET action_id=? WHERE id=1", id); return id; };
    // Eigener Protokolleintrag, damit die Angaben auch beim nächsten Zurückgehen als Eingaben des Nutzers erkannt werden.
    start("time.keep", "Eigene Angaben behalten");
    // Nummern werden nie doppelt vergeben, weil behaltene Einträge ihre alten mitbringen.
    store.update("career", careerId, { seq: was.career.seq });
    const same = new Ctx(store, careerId).career.club_id === club; apply(store, careerId, own.filter((c) => (same || c.tbl !== "player_profile") && !(c.op === "I" && c.tbl === "person" && c.row.role === "teammate" && !same)), was.career.person_id);
    const action = start("time.back", `Im Datum zurück auf ${fmtDate(date)}`);
    const ctx = new Ctx(store, careerId), have = new Map(ctx.all("SELECT * FROM match WHERE career_id=?").map((m) => [m.id, m])), keep = new Set(matches.map((m) => m.id));
    if (same) for (const p of places) store.run("UPDATE person SET lineup=? WHERE id=? AND career_id=? AND role IN ('self','teammate')", p.lineup, p.id, careerId);
    const known = (m: Row) => { const c = comps.get(m.competition_id)!; let id = ctx.one("SELECT id FROM competition WHERE career_id=? AND name=?", c.name)?.id; if (!id) { store.insert("competition", c); id = c.id; } return id as string; };
    for (const id of have.keys()) if (!keep.has(id)) resetMatch(ctx, id, false);
    const squad = (id: string) => players.filter((x) => x.match_id === id && ctx.one("SELECT id FROM person WHERE career_id=? AND id=?", x.person_id)), results: Row[] = []; let reopened = 0;
    for (const m of matches) {
      const old = have.get(m.id), live = m.season_id === season; if (!old && live && m.team === "club" && m.club_id !== ctx.career.club_id) continue;
      const base = { ...Object.fromEntries(FIXTURE.map((k) => [k, m[k]])), competition_id: known(m) };
      if (!live) { const row = { ...m, competition_id: base.competition_id }; if (!old) store.insert("match", row); else if (JSON.stringify(old) !== JSON.stringify(m)) store.update("match", m.id, row); if (!old || old.revision !== m.revision || old.status !== m.status) { store.run("DELETE FROM match_player WHERE career_id=? AND match_id=?", careerId, m.id); for (const x of squad(m.id)) store.insert("match_player", x); } continue; }
      if (m.status === "played" && m.date > date) reopened++;
      if (old?.status === "played" && (m.status === "planned" || m.date > date)) resetMatch(ctx, m.id, true);
      if (!old) ctx.add("match", { id: m.id, season_id: season, status: "planned", ...base }); else if (old.status === "planned" && FIXTURE.some((k) => JSON.stringify(old[k]) !== JSON.stringify(m[k]))) store.update("match", m.id, base);
      if (m.status === "played" && m.date <= date && !(old?.status === "played" && old.revision === m.revision && old.gf === m.gf && old.ga === m.ga)) results.push(m);
    }
    for (const m of results.sort((a, b) => a.date.localeCompare(b.date))) {
      if (m.date > ctx.date) advanceTo(ctx, m.date);
      const c = comps.get(m.competition_id)!; saveMatch(ctx, { ...Object.fromEntries(STAT.map((k) => [k, m[k]])), id: m.id, date: m.date, competition: c.name, competition_type: c.type, opponent: m.opponent, venue: m.venue, team: m.team, round: m.round, derby: m.derby, gf: m.gf, ga: m.ga, lineup: squad(m.id).map((x) => ({ ...x, started: !!x.started })) });
      if (m.venue_open) store.update("match", m.id, { venue_open: 1 });
    }
    if (date > ctx.date) advanceTo(ctx, date);
    // Wo gespielt wurde, gilt auch dann, wenn es erst später nachgetragen wurde.
    for (const m of matches) { const now = ctx.one("SELECT id, venue, venue_open, place_json FROM match WHERE career_id=? AND id=?", m.id); if (now && (now.venue !== m.venue || now.venue_open !== m.venue_open || JSON.stringify(now.place) !== JSON.stringify(m.place))) store.update("match", m.id, { venue: m.venue, venue_open: m.venue_open, place: m.place }); }
    for (const j of jerseys) {
      const m = j.match_id && ctx.one("SELECT * FROM match WHERE career_id=? AND id=?", j.match_id), mine = ctx.one("SELECT id FROM jersey WHERE career_id=? AND id=?", j.id);
      if (mine) store.update("jersey", j.id, { who: j.who, number: j.number, kit: j.kit });
      else if (m && (m.status === "played" || m.season_id !== season) && !hasJersey(ctx, m.id, j.kind)) try { takeJersey(ctx, { match_id: m.id, kind: j.kind, who: j.who, number: j.number, kit: j.kit }); } catch (e) { if (!(e instanceof UserError)) throw e; }
    }
    ctx.commit(); store.run("UPDATE log_ctx SET action_id=NULL WHERE id=1"); store.run("UPDATE action SET date_after=? WHERE id=?", ctx.date, action);
    return { reopened };
  });
}
