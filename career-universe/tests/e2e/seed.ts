/** Erzeugt gut gefüllte Test-Spielstände (frei erfundene Personen) für den Oberflächentest: node tests/e2e/seed.ts <ordner> */
import { writeFileSync } from "node:fs";
import { dumpCareer } from "../../server/db/history.ts";
import { previewImport, type ImportKind } from "../../server/import.ts";
import { addDays } from "../../shared/dates.ts";
import { coachInput, player, playSeason, setup } from "../helpers.ts";

const dir = process.argv[2]!;
for (const [mode, input] of [["player", { ...player, name: "Mika Testmann" }], ["coach", { ...coachInput, name: "Robin Beispiel", generate_squad: true }]] as const) {
  const w = setup(input), imp = (k: ImportKind, rows: object[]) => w.run("import.commit", { kind: k, rows: previewImport(k, JSON.stringify(rows)).rows.map((r) => r.values) });
  playSeason(w, `${mode}-1`, 0.4); playSeason(w, `${mode}-2`, 0.3, 19);
  const c = w.store.one("SELECT game_date, club_id FROM career WHERE id=?", w.id)!, club = w.store.one("SELECT name FROM club WHERE id=?", c.club_id)!.name;
  const teams = [club, "FC Bayern München", "Borussia Dortmund", "RB Leipzig", "Bayer 04 Leverkusen", "VfB Stuttgart", "Eintracht Frankfurt", "VfL Wolfsburg"];
  imp("standings", teams.map((team, i) => ({ rank: ((i + 4) % 8) + 1, team, points: 40 - ((i + 4) % 8) * 3, played: 19 })));
  for (const [i, o] of ["FC Augsburg", "1. FC Union Berlin", "SV Werder Bremen"].entries()) w.run("match.plan", { date: addDays(c.game_date, 5 + i * 7), competition: w.store.one("SELECT name FROM competition WHERE id=(SELECT league_id FROM season WHERE career_id=? AND status='active')", w.id)!.name, opponent: o, venue: i % 2 ? "A" : "H", derby: i === 0 });
  w.run("person.save", { name: "Toni Beispiel", role: "family", bio: "Partnerin seit 2025" });
  if (mode === "player") { w.run("national.callup", { result: "nominated", window: c.game_date.slice(0, 7) }); imp("offers", [{ club: "RB Leipzig", wage: 60000, years: 4, fee: 20000000 }]); }
  if (mode === "player") for (const [i, position] of ["TW", "IV", "IV", "LV", "RV", "ZDM", "ZM", "ZOM", "LF", "RF", "TW", "ZM", "ST"].entries()) w.run("team.save", { name: `Teo Muster${"abcdefghijklm"[i]}`, position, overall: 84 - i, shirt_number: i + 20, lineup: i < 10 ? "start" : "bench" });
  writeFileSync(`${dir}/${mode}.json`, JSON.stringify(dumpCareer(w.store, w.id))); w.store.close();
}
// Eine abgeschlossene erste Saison, zu der es einen echten Spielplan gibt.
{ const w = setup({ ...player, name: "Mika Testmann", club: { name: "1. FC Union Berlin", league: "Bundesliga" } }); w.run("time.to", { date: "2027-06-20" }); w.run("season.close", { final_rank: 8, titles: [], awards: [], next_start: "2027-07-01" }); writeFileSync(`${dir}/union.json`, JSON.stringify(dumpCareer(w.store, w.id))); w.store.close(); }
