import type { Row, Store } from "./db/store.ts";
import { INFO_CLASS_LABEL, ROLE_LABEL } from "../shared/constants.ts";
import { fmtDate, fmtLong } from "../shared/dates.ts";
import { aggregate } from "../shared/stats.ts";
import { Ctx } from "./engine/context.ts";
import { abroad, homeOf, origin } from "./engine/homes.ts";
import { boardRisk, clubState, currentRank, objectiveProgress, squad } from "./engine/coach.ts";
import { activeAgent, activeDeals, assets } from "./engine/finance.ts";
import { money } from "./engine/fmt.ts";
import { formOf } from "./engine/market.ts";
import { matchLine } from "./engine/fixtures.ts";
import { STAGES } from "./engine/transfers.ts";
import { CAST_SPECS, FACTS } from "./story/schema.ts";

const cls = (k: string) => INFO_CLASS_LABEL[k as keyof typeof INFO_CLASS_LABEL] ?? k;
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Verdichteter, vollständig klassifizierter Karrierekontext – Grundlage für KI-Rollen und den manuellen Export. */
export function careerContext(c: Ctx) {
  const me = c.self(), p = c.profile(), st = c.state(), k = c.contract(), a = assets(c), ag = activeAgent(c), club = c.club();
  const q = (n: number) => c.all("SELECT m.date,m.opponent,m.venue,m.gf,m.ga,m.minutes,m.goals,m.assists,m.rating,c.name comp FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.status='played' AND m.info_class<>'simulated' ORDER BY m.date DESC, m.rowid DESC LIMIT ?", n);
  const season = aggregate(c.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' AND competition_id NOT IN (SELECT id FROM competition WHERE type='friendly')", c.season.id) as any, c.career.mode, c.all("SELECT * FROM baseline_stat WHERE career_id=? AND season_label=?", c.season.label) as any);
  const total = aggregate(c.all("SELECT * FROM match WHERE career_id=? AND status='played' AND info_class<>'simulated' AND team='club' AND competition_id NOT IN (SELECT id FROM competition WHERE type='friendly')") as any, c.career.mode, c.all("SELECT * FROM baseline_stat WHERE career_id=?") as any);
  return {
    datum: c.date, saison: c.season.label, modus: c.isPlayer ? "Spieler" : "Trainer", person: { name: me.name, alter: c.age(), nationalitaet: me.nationality, aufgewachsen_in: origin(c) || null, position: p?.position ?? null, gesamtbewertung: p?.overall ?? null, marktwert: p?.market_value ?? null, marktwert_quelle: p?.mv_source === "ingame" ? "aus EA FC, danach simuliert fortgeschrieben" : p?.market_value ? "geschätzt" : null },
    verein: club ? { name: club.name, liga: c.one("SELECT name FROM competition WHERE career_id=? AND id=?", c.season.league_id)?.name, platz: currentRank(c) } : null, vertrag: k ? { gehalt_woche: k.wage, bis: k.end_date, art: k.kind, ausstiegsklausel: k.release_clause, klasse: cls(k.info_class) } : null,
    zustand: { reputation: Math.round(st.reputation), medienbild: Math.round(st.media), fans: Math.round(st.fans), moral: Math.round(st.morale), fitness: Math.round(st.fitness), follower: st.followers, verletzung: st.injury ? `${st.injury} bis ${st.injury_until}` : null, form_letzte_5: formOf(c) },
    saisonbilanz: season, karrierebilanz: total, letzte_spiele: q(8), spieltag: matchLine(c), naechste_spiele: c.all("SELECT m.date, m.opponent, m.venue, m.round, c.name comp FROM match m JOIN competition c ON c.id=m.competition_id WHERE m.career_id=? AND m.status='planned' AND m.date>=? ORDER BY m.date LIMIT 5", c.date),
    finanzen: { konto: a.cash, vermoegen: a.total, sponsoren: activeDeals(c).map((d) => ({ name: d.name, monatlich: d.monthly, bis: d.end_date })) }, berater: ag ? { name: ag.name, stil: ag.style, vertrauen: Math.round(c.relation(ag.id)?.trust ?? 50) } : null,
    beziehungen: c.people("coach", "agent", "board", "family", "friend", "teammate", "national_coach", "staff").map((x) => ({ name: x.name, rolle: ROLE_LABEL[x.role], wohnt_in: homeOf(c, x) || null, vertrauen: Math.round(x.trust ?? 50), sympathie: Math.round(x.sympathy ?? 50), erinnerung: c.one("SELECT text FROM memory WHERE career_id=? AND person_id=? ORDER BY date DESC, rowid DESC LIMIT 1", x.id)?.text ?? null })),
    transfers: { interesse: c.all("SELECT t.stage, t.credibility, cl.name FROM transfer_interest t JOIN club cl ON cl.id=t.club_id WHERE t.career_id=? AND t.stage<>'cold' ORDER BY t.score DESC LIMIT 6").map((t) => ({ verein: t.name, stufe: STAGES[t.stage]?.label, klasse: "Simuliert" })), angebote: c.all("SELECT o.*, cl.name FROM transfer_offer o JOIN club cl ON cl.id=o.club_id WHERE o.career_id=? AND o.status IN ('open','negotiating','interview','agreed')").map((o) => ({ verein: o.name, art: o.kind, status: o.status, gehalt: o.terms.wage, herkunft: o.origin === "ingame" ? "Bestätigt (EA FC)" : "Simuliert" })) },
    offene_ereignisse: c.all("SELECT title,text,due FROM event_instance WHERE career_id=? AND status='open'"), letzte_entscheidungen: c.all("SELECT date,area,title,choice,consequence FROM decision WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 12"),
    meilensteine: c.all("SELECT date,title,info_class FROM chronicle WHERE career_id=? AND importance>=2 ORDER BY date DESC, rowid DESC LIMIT 15").map((x) => ({ datum: x.date, titel: x.title, klasse: cls(x.info_class) })), schlagzeilen: c.all("SELECT date,headline,info_class,outlet FROM news WHERE career_id=? ORDER BY date DESC, rowid DESC LIMIT 10").map((n) => ({ datum: n.date, titel: n.headline, medium: n.outlet, klasse: cls(n.info_class) })), ziele: c.career.goals,
    trainer: !c.isPlayer && club ? (() => { const s = clubState(c), l = squad(c); return { vorstand: Math.round(st.board), risiko: boardRisk(c), transferbudget: s.transfer_budget, gehaltsbudget: s.wage_budget, vision: s.vision, vereinskonto: c.balance("club"), saisonziele: c.all("SELECT * FROM objective WHERE career_id=? AND season_id=?", c.season.id).map((o) => ({ ziel: o.title, stand: objectiveProgress(c, o).text })), kader: l.map((x) => ({ name: x.name, pos: x.position, ges: x.overall, stimmung: x.morale, rolle: x.squad_role })) }; })() : null,
  };
}
export type CareerContext = ReturnType<typeof careerContext>;
/** Jede Rolle sieht nur, was sie in der Welt wissen könnte. */
export function roleContext(c: Ctx, role: string): Row {
  const x = careerContext(c), base = { datum: x.datum, spieltag: x.spieltag, saison: x.saison, modus: x.modus, person: x.person, verein: x.verein };
  const sport = { saisonbilanz: x.saisonbilanz, letzte_spiele: x.letzte_spiele, naechste_spiele: x.naechste_spiele, form: x.zustand.form_letzte_5, verletzung: x.zustand.verletzung };
  const pub = { reputation: x.zustand.reputation, medienbild: x.zustand.medienbild, fans: x.zustand.fans };
  const t = x.trainer;
  switch (role) {
    case "agent": return { ...base, ...sport, vertrag: x.vertrag, transfers: x.transfers, ziele: x.ziele, berater: x.berater, sponsoren: x.finanzen.sponsoren };
    case "journalist": return { ...base, ...sport, ...pub, schlagzeilen: x.schlagzeilen, meilensteine: x.meilensteine };
    case "coach": return { ...base, ...sport, moral: x.zustand.moral, fitness: x.zustand.fitness, beziehung: x.beziehungen.filter((b) => b.rolle === "Trainer") };
    case "assistant": return { ...base, ...sport, kader: t?.kader, saisonziele: t?.saisonziele };
    case "director": return { ...base, ...sport, vertrag: x.vertrag, transferbudget: t?.transferbudget, gehaltsbudget: t?.gehaltsbudget, vision: t?.vision, kader: t?.kader };
    case "president": return { ...base, saisonbilanz: x.saisonbilanz, ...pub, vorstand: t?.vorstand, risiko: t?.risiko, saisonziele: t?.saisonziele, vereinskonto: t?.vereinskonto };
    case "teammate": return { ...base, letzte_spiele: x.letzte_spiele, naechste_spiele: x.naechste_spiele, moral: x.zustand.moral };
    case "fan": return { ...base, letzte_spiele: x.letzte_spiele, naechste_spiele: x.naechste_spiele, ...pub, schlagzeilen: x.schlagzeilen };
    case "finance": return { ...base, vertrag: x.vertrag, finanzen: x.finanzen, ziele: x.ziele };
    default: return { ...base, karrierebilanz: x.karrierebilanz, saisonbilanz: x.saisonbilanz, meilensteine: x.meilensteine, entscheidungen: x.letzte_entscheidungen, ziele: x.ziele };
  }
}
export const STORY_FORMAT = `Antworte mit einem JSON-Objekt {"templates":[…]}. Jede Vorlage:
{"id":"klein_mit_unterstrich","title":"…","category":"z. B. Kabine","mode":"player|coach|both","cooldownDays":365,"chainOnly":false,"cast":{"p":"teammate"},"conditions":["form>=7"],"background":"Hintergrund","text":"Situation mit {p} als Platzhalter für die Person","days":10,
 "choices":[{"label":"Antwort","outcome":"Kurzfristige Folge","effects":["trust.p+4","morale+2"],"later":[{"days":60,"effects":["reputation+1"],"text":"Langfristige Folge"}],"next":[{"id":"folge_ereignis","days":[14,30],"chance":0.5}],"memory":{"who":"p","text":"hat mir geholfen","sentiment":2}}]}
Regeln: 1–4 choices; höchstens 40 Vorlagen; Folgeereignisse müssen als eigene Vorlage enthalten sein (dort "chainOnly": true).
Personen (cast): ${CAST_SPECS.join(", ")}.
Wirkungen: money±N, followers±N%, marketValue±N%, reputation±N, media±N, fans±N, morale±N, fitness±N, board±N, trust.p±N, sympathy.p±N, respect.p±N, loyalty.p±N, flag.name=1 (Trainer zusätzlich clubMoney±N, image±N, playerMorale.p±N).
Bedingungen (>=, <=, ==, !=, >, <): ${Object.keys(FACTS).join(", ")}, flag.name.
Erfinde keine Spielergebnisse, Verträge oder Transfers als Tatsachen; Geschichten dürfen nur Situationen und Entscheidungen beschreiben.`;

export function contextMarkdown(c: Ctx): string {
  const x = careerContext(c), L: string[] = [], h = (t: string) => L.push("", `## ${t}`), li = (t: string) => L.push(`- ${t}`);
  L.push(`# Career Universe – Karrierekontext: ${x.person.name}`, "", `Stand ${fmtLong(x.datum)} · Saison ${x.saison} · ${x.modus}karriere`, "", "Kennzeichnung: **Bestätigt (EA FC)** = vom Nutzer aus dem Spiel übernommen · **Simuliert** = Fiktion von Career Universe · **Gerücht** = unbestätigte simulierte Meldung · **Geplant** = steht noch bevor.");
  h("Person"); li(`${x.person.name}, ${x.person.alter} Jahre, ${x.person.nationalitaet}${x.person.position ? `, ${x.person.position}` : ""}${x.person.gesamtbewertung ? `, GES ${x.person.gesamtbewertung}` : ""}`);
  if (x.person.aufgewachsen_in) li(`Aufgewachsen in ${x.person.aufgewachsen_in}${abroad(c) ? ", lebt jetzt am Ort des Vereins" : ""}`); if (c.career.settings?.notes) li(`Notizen zum Umfeld: ${String(c.career.settings.notes).replace(/\s*\n+\s*/g, " ")}`);
  if (x.person.marktwert) li(`Marktwert: ${money(x.person.marktwert)} (${x.person.marktwert_quelle})`);
  li(x.verein ? `Verein: ${x.verein.name} (${x.verein.liga})${x.verein.platz ? `, Tabellenplatz ${x.verein.platz}` : ""}` : "Aktuell ohne Verein");
  if (x.vertrag) li(`Vertrag (${x.vertrag.klasse}): ${money(x.vertrag.gehalt_woche)} pro Woche bis ${fmtDate(x.vertrag.bis)}`);
  h("Zustand (simuliert)"); li(`Reputation ${x.zustand.reputation}, Medienbild ${x.zustand.medienbild}, Fans ${x.zustand.fans}, Moral ${x.zustand.moral}, Fitness ${x.zustand.fitness} (je 0–100); ${x.zustand.follower.toLocaleString("de-DE")} Follower`); if (x.zustand.verletzung) li(`Verletzt: ${x.zustand.verletzung}`);
  const bil = (t: typeof x.saisonbilanz) => `${t.apps} Spiele (${t.wins} S / ${t.draws} U / ${t.losses} N)${c.isPlayer ? `, ${t.goals} Tore, ${t.assists} Vorlagen${t.rating ? `, Ø Note ${t.rating.toLocaleString("de-DE")}` : ""}` : `, Tore ${t.gf}:${t.ga}`}`;
  h("Bilanz (bestätigt)"); li(`Saison: ${bil(x.saisonbilanz)}`); li(`Karriere: ${bil(x.karrierebilanz)}`);
  if (x.letzte_spiele.length) { h("Letzte Spiele (bestätigt)"); for (const m of x.letzte_spiele) li(`${fmtDate(m.date)} ${m.comp}: ${m.gf}:${m.ga} ${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}${c.isPlayer && m.minutes ? ` – ${m.goals ?? 0} T, ${m.assists ?? 0} V${m.rating ? `, Note ${m.rating.toLocaleString("de-DE")}` : ""}` : ""}`); }
  if (x.naechste_spiele.length) { h("Nächste Spiele (geplant)"); for (const m of x.naechste_spiele) li(`${fmtDate(m.date)} ${m.venue === "A" ? "bei" : "gegen"} ${m.opponent}`); }
  h("Finanzen (simuliert)"); li(`Konto ${money(x.finanzen.konto)}, Gesamtvermögen ${money(x.finanzen.vermoegen)}`); for (const s of x.finanzen.sponsoren) li(`Sponsor ${s.name}: ${money(s.monatlich)} pro Monat bis ${fmtDate(s.bis)}`);
  if (x.transfers.interesse.length || x.transfers.angebote.length) { h("Transfers"); for (const t of x.transfers.interesse) li(`${t.verein}: ${t.stufe} (Simuliert)`); for (const o of x.transfers.angebote) li(`Angebot ${o.verein}: ${money(o.gehalt)} pro Woche (${o.herkunft})`); }
  h("Beziehungen (simuliert)"); for (const b of x.beziehungen) li(`${b.name} (${b.rolle}${b.wohnt_in ? `, wohnt in ${b.wohnt_in}` : ""}): Vertrauen ${b.vertrauen}, Sympathie ${b.sympathie}${b.erinnerung ? ` – erinnert sich: „${b.erinnerung}“` : ""}`);
  if (x.offene_ereignisse.length) { h("Offene Story-Ereignisse"); for (const e of x.offene_ereignisse) li(`${e.title}: ${cut(e.text, 220)}`); }
  if (x.letzte_entscheidungen.length) { h("Letzte Entscheidungen"); for (const d of x.letzte_entscheidungen) li(`${fmtDate(d.date)} ${d.area} – ${d.title}: ${d.choice}`); }
  if (x.meilensteine.length) { h("Meilensteine"); for (const m of x.meilensteine) li(`${fmtDate(m.datum)} ${m.titel} (${m.klasse})`); }
  if (x.trainer) { h("Trainerkarriere"); li(`Vertrauen der Vereinsführung ${x.trainer.vorstand}/100 (${x.trainer.risiko.level}), Transferbudget ${money(x.trainer.transferbudget)}`); li(`Vision: ${x.trainer.vision}`); for (const o of x.trainer.saisonziele) li(`${o.ziel}: ${o.stand}`); if (x.trainer.kader.length) li(`Kader: ${x.trainer.kader.map((k) => `${k.name} (${k.pos}${k.ges ? ` ${k.ges}` : ""}, Stimmung ${k.stimmung})`).join("; ")}`); }
  L.push("", "---", "", "## Auftrag an die KI", "", "Entwickle auf dieser Grundlage passende Storylines für die nächsten Wochen. Beziehe dich nur auf die obigen Angaben.", "", STORY_FORMAT);
  return L.join("\n") + "\n";
}
export const openCtx = (s: Store, id: string) => new Ctx(s, id);
