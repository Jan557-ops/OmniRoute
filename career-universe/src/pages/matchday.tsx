import { useEffect, useMemo, useState } from "react";
import { Camera, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { COMPETITION_TYPE_LABEL, FORMATIONS, POSITION_GROUP } from "../../shared/constants.ts";
import { join, LEGS, roundsFor, split, twoLegs, typeOf } from "../../shared/rounds.ts";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, useRoute, useView, type Any } from "../api.tsx";
import { Ask, Btn, Check, Chip, Combo, Crest, cx, EffectList, Empty, Field, Loading, money, NoClub, num, Num, Outcome, PageHead, Panel, Seg, Sel, Tabs, useForm } from "../ui.tsx";

const blank = (d: Any, player: boolean): Any => ({ id: undefined, date: d.date, competition: d.league?.name ?? "", competition_type: "", opponent: "", venue: "H", team: "club", round: "", derby: false, gf: null, ga: null, pens: "", minutes: player ? 90 : null, started: true, goals: 0, assists: 0, rating: null, yellow: 0, red: 0, captain: false, motm: false, injury: "", injury_days: null, special: "", table_rank: null, formation: "", tactic: "", possession: null, shots: null, shots_on: null, opp_shots: null, xg: null, opp_xg: null, passes: null, corners: null, fouls: null, attendance: null, lineup: [] });
const fromMatch = (m: Any, d: Any, player: boolean): Any => { const b = blank(d, player), planned = m.status === "planned"; for (const k of Object.keys(b)) if (m[k] !== undefined && !(planned && m[k] === null)) b[k] = m[k] ?? (typeof b[k] === "string" ? "" : m[k]); return { ...b, id: m.id, competition: m.comp, competition_type: "", derby: !!m.derby, captain: !!m.captain, motm: !!m.motm, started: m.started == null ? true : !!m.started, lineup: (m.lineup ?? []).map((l: Any) => ({ person_id: l.person_id, started: !!l.started, minutes: l.minutes, goals: l.goals, assists: l.assists, rating: l.rating, slot: l.slot })) }; };
const toInput = (v: Any, player: boolean) => { const o: Any = { ...v }; for (const k of Object.keys(o)) if (o[k] === "") o[k] = null; if (!o.competition_type) delete o.competition_type; if (player) { delete o.lineup; o.minutes ??= 0; if (!o.minutes) { o.goals = 0; o.assists = 0; o.rating = null; o.motm = false; o.captain = false; o.started = false; } } if (!o.id) delete o.id; return o; };

function Step({ label, value, set, max = 20, big }: { label: string; value: number | null; set: (n: number) => void; max?: number; big?: boolean }) {
  return <div className="text-center"><div className="mb-1 text-[13px] text-soft">{label}</div><div className="inline-flex items-center rounded-lg border border-line bg-deep"><button type="button" aria-label={`${label} verringern`} className="px-2.5 py-2 text-mute hover:text-ink" onClick={() => set(Math.max(0, (value ?? 0) - 1))}><Minus size={16} /></button><input aria-label={label} inputMode="numeric" className={cx("num wide w-12 bg-transparent text-center font-bold outline-none", big ? "text-3xl" : "text-xl")} value={value ?? ""} placeholder="–" onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); set(Math.min(max, n || 0)); }} onFocus={(e) => e.target.select()} /><button type="button" aria-label={`${label} erhöhen`} className="px-2.5 py-2 text-mute hover:text-ink" onClick={() => set(Math.min(max, (value ?? 0) + 1))}><Plus size={16} /></button></div></div>;
}
function Lineup({ v, up, d }: { v: Any; up: (p: Any) => void; d: Any }) {
  const by = new Map<string, Any>(v.lineup.map((l: Any) => [l.person_id, l])), order = { GK: 0, DEF: 1, MID: 2, ATT: 3 } as Any;
  const list = [...d.squad].sort((a: Any, b: Any) => order[POSITION_GROUP[a.position] ?? "MID"] - order[POSITION_GROUP[b.position] ?? "MID"] || (b.overall ?? 0) - (a.overall ?? 0));
  const set = (id: string, p: Any | null) => up({ lineup: p === null ? v.lineup.filter((l: Any) => l.person_id !== id) : by.has(id) ? v.lineup.map((l: Any) => (l.person_id === id ? { ...l, ...p } : l)) : [...v.lineup, { person_id: id, started: true, minutes: 90, goals: 0, assists: 0, rating: null, slot: null, ...p }] });
  const starters = v.lineup.filter((l: Any) => l.started).length, goals = v.lineup.reduce((s: number, l: Any) => s + (l.goals ?? 0), 0);
  if (!d.squad.length) return <Empty>Ohne Kader keine Aufstellung. Lege Spieler im Modul „Kader“ an oder importiere sie.</Empty>;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-3"><Chip tone={starters === 11 ? "good" : "warn"}>{starters} / 11 Startspieler</Chip><Chip>{v.lineup.length - starters} Einwechslungen</Chip>{v.gf != null && goals > v.gf && <Chip tone="bad">{goals} Torschützen bei {v.gf} Toren</Chip>}{d.lastLineup.length > 0 && <Btn small onClick={() => up({ lineup: d.lastLineup.filter((l: Any) => d.squad.some((s: Any) => s.id === l.person_id)).map((l: Any) => ({ person_id: l.person_id, started: !!l.started, minutes: l.started ? 90 : l.minutes, goals: 0, assists: 0, rating: null, slot: l.slot })) })}>Letzte Aufstellung</Btn>}</div>
      <div className="max-h-[26rem] overflow-auto rounded-lg border border-line"><table className="num w-full min-w-[640px]"><thead className="sticky top-0 z-10 bg-panel text-left text-[12.5px] text-mute"><tr><th className="px-3 py-2 font-medium">Spieler</th><th className="font-medium">Einsatz</th><th className="w-20 font-medium">Min.</th><th className="w-16 font-medium">Tore</th><th className="w-16 font-medium">Vorl.</th><th className="w-20 font-medium">Note</th></tr></thead><tbody>
        {list.map((p: Any) => { const l = by.get(p.id), hurt = p.injury_until && p.injury_until > v.date; return <tr key={p.id} className={cx("border-t border-line/70", !l && "text-mute")}><td className="px-3 py-1.5"><span className="mr-2 inline-block w-9 text-[12px] text-mute">{p.position}</span><span className={l ? "font-medium text-ink" : ""}>{p.name}</span>{p.overall && <span className="ml-2 text-mute">{p.overall}</span>}{hurt && <span className="ml-2"><Chip tone="bad">verletzt</Chip></span>}</td>
          <td><select aria-label={`Einsatz ${p.name}`} className="rounded border border-line bg-deep px-1.5 py-1 text-[13px]" value={!l ? "" : l.started ? "s" : "b"} onChange={(e) => set(p.id, e.target.value === "" ? null : e.target.value === "s" ? { started: true, minutes: 90 } : { started: false, minutes: 25 })}><option value="">–</option><option value="s">Startelf</option><option value="b">Eingewechselt</option></select></td>
          {(["minutes", "goals", "assists", "rating"] as const).map((k) => <td key={k} className="pr-2">{l && <Num aria-label={`${k} ${p.name}`} className="!px-2 !py-1" value={l[k]} onChange={(n) => set(p.id, { [k]: k === "rating" ? n : (n ?? 0) })} step={k === "rating" ? 0.1 : 1} min={k === "rating" ? 1 : 0} max={k === "rating" ? 10 : k === "minutes" ? 130 : 15} />}</td>)}</tr>; })}
      </tbody></table></div>
    </div>
  );
}
/** Runde aus einer Liste wählen. Spieltage bekommen eine Zahl, alles andere geht als eigener Text. */
function Round({ type, value, onChange }: { type: string; value: string; onChange: (v: string) => void }) {
  const { name, leg } = split(value), day = /^(\d+)\. Spieltag$/.exec(name), l = roundsFor(type), [own, setOwn] = useState(!!name && !day && !l.includes(name)), [num, setNum] = useState(!!day), mode = own ? "eigen" : num ? "tag" : name;
  return <>
    <Field label="Runde"><Sel value={mode} placeholder="Nicht angegeben" onChange={(v) => { setOwn(v === "eigen"); setNum(v === "tag"); onChange(v === "eigen" || v === "tag" ? "" : join(v, twoLegs(v) ? leg : "")); }} options={[...(type === "friendly" ? [] : [["tag", "Spieltag …"] as [string, string]]), ...l.map((x) => [x, x] as [string, string]), ["eigen", "Anderer Text …"]]} /></Field>
    {num && !own && <Field label="Welcher Spieltag?"><Num value={day ? +day[1]! : null} onChange={(n) => onChange(n ? `${n}. Spieltag` : "")} min={1} max={60} /></Field>}
    {own && <Field label="Name der Runde"><input className="field" value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} /></Field>}
    {!own && !num && twoLegs(name) && <Field label="Hin oder zurück"><Sel value={leg} placeholder="Nur ein Spiel" onChange={(v) => onChange(join(name, v))} options={[...LEGS]} /></Field>}
  </>;
}
function Editor({ m, d, s, onSaved, onNew }: { m: Any | null; d: Any; s: Any; onSaved: (id: string | null) => void; onNew: () => void }) {
  const g = useGame(), pl = g.player, f = useForm<Any>(m ? fromMatch(m, d, pl) : { ...blank(d, pl), ...(s.now ? {} : { date: s.start }) }), { v, up, on } = f, [more, setMore] = useState(!pl), [mode, setMode] = useState<"result" | "plan">(m?.status === "played" || (m && m.date <= d.date) || !m ? "result" : "plan");
  const played = m?.status === "played", result = mode === "result", base = v.date && v.competition.trim().length > 1 && v.opponent.trim().length > 1, ok = base && (!result || (v.gf != null && v.ga != null)), inv = pl && (v.goals ?? 0) + (v.assists ?? 0) > (v.gf ?? 99), same = (n: string) => n.trim().toLowerCase().replace(/^uefa\s+/, ""), known = d.competitions.find((c: Any) => c.name.toLowerCase() === v.competition.trim().toLowerCase()) ?? d.competitions.find((c: Any) => same(c.name) === same(v.competition)), type = v.competition_type || known?.type || typeOf(v.competition) || "cup";
  const save = async () => {
    const i = toInput(v, pl);
    if (!result) { const r = await g.run(m ? "match.update" : "match.plan", { ...(m ? { id: m.id } : {}), date: i.date, competition: i.competition, ...(i.competition_type ? { competition_type: i.competition_type } : {}), opponent: i.opponent, venue: i.venue, team: i.team, round: i.round, derby: i.derby }, { ok: m ? "Termin geändert." : `Spiel gegen ${i.opponent} geplant.` }); if (r && m) onSaved(m.id); else if (r) { onSaved(null); } return; }
    const r = await g.run("match.save", i, { ok: played ? "Spieltag korrigiert, alle Folgen neu berechnet." : s.now ? `${i.gf}:${i.ga} gegen ${i.opponent}. Statistik, Finanzen und Umfeld sind aktualisiert.` : `${i.gf}:${i.ga} gegen ${i.opponent} nachgetragen.` }); if (r) onSaved(r.id);
  };
  return (
    <Panel title={played ? "Spieltag bearbeiten" : m ? "Geplantes Spiel" : "Spieltag erfassen"} aside={m && <Btn small tone="ghost" onClick={onNew}><Plus size={14} />Neues Spiel</Btn>}>
      {!played && <div className="mb-4"><Seg label="Eingabeart" value={mode} onChange={setMode} options={m ? [["result", "Ergebnis eintragen"], ["plan", "Nur den Termin ändern"]] : [["result", "Ergebnis eintragen"], ["plan", "Nur planen"]]} /></div>}
      <form onSubmit={(e) => { e.preventDefault(); if (ok) save(); }}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Datum"><input type="date" className="field" value={v.date} min={s.start} max={s.end} onChange={on("date")} /></Field>
          <Field label="Gegner" className="sm:col-span-2"><Combo value={v.opponent} onChange={on("opponent")} options={d.clubs.map((c: Any) => c.name).filter((n: string) => n !== s.club)} placeholder="Verein" /></Field>
          <Field label="Ort"><Sel value={v.venue} onChange={on("venue")} placeholder={v.venue ? undefined : "Nicht bekannt"} options={[["H", "Heim"], ["A", "Auswärts"], ["N", "Neutral"]]} /></Field>
          <Field label="Wettbewerb" className="sm:col-span-2"><Combo value={v.competition} onChange={on("competition")} options={d.competitions.map((c: Any) => c.name)} /></Field>
          {!known && v.competition.trim().length > 1 && <Field label="Art des Wettbewerbs"><Sel value={v.competition_type} onChange={on("competition_type")} placeholder="Bitte wählen" options={Object.entries(COMPETITION_TYPE_LABEL) as [string, string][]} /></Field>}
          <Round key={type} type={type} value={v.round} onChange={on("round")} />
          {pl && d.national && <Field label="Mannschaft"><Sel value={v.team} onChange={on("team")} options={[["club", s.club ?? "Verein"], ["national", d.national]]} /></Field>}
          <div className="flex items-end pb-2"><Check checked={v.derby} onChange={on("derby")}>Derby</Check></div>
        </div>
        {result && <>
          <div className="mt-5 flex flex-wrap items-end justify-center gap-x-6 gap-y-4 rounded-lg bg-deep/60 px-3 py-4"><Step big label={s.club && v.team === "club" ? s.club : "Eigene Tore"} value={v.gf} set={on("gf")} max={40} /><span className="pb-3 text-2xl text-mute">:</span><Step big label={v.opponent || "Gegner"} value={v.ga} set={on("ga")} max={40} /><Field label="Elfmeterschießen" className="w-32"><input className="field" value={v.pens} onChange={on("pens")} placeholder="z. B. 5:4" maxLength={10} /></Field></div>
          {pl && <>
            <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4"><Step label="Tore" value={v.goals} set={on("goals")} /><Step label="Vorlagen" value={v.assists} set={on("assists")} /><Field label="Minuten" className="w-24"><Num value={v.minutes} onChange={on("minutes")} min={0} max={130} /></Field><Field label="Bewertung" className="w-24"><Num value={v.rating} onChange={on("rating")} step={0.1} min={1} max={10} placeholder="7,2" /></Field><div className="flex gap-1.5 pb-1">{[0, 30, 60, 90].map((n) => <Btn key={n} small tone="ghost" onClick={() => up({ minutes: n, started: n >= 60 })}>{n ? `${n}′` : "ohne Einsatz"}</Btn>)}</div></div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><Check checked={v.started} onChange={on("started")}>Startelf</Check><Check checked={v.motm} onChange={on("motm")}>Spieler des Spiels</Check><Check checked={v.captain} onChange={on("captain")}>Kapitän</Check><Check checked={v.yellow === 1} onChange={(b) => up({ yellow: b ? 1 : 0 })}>Gelb</Check><Check checked={v.yellow === 2} onChange={(b) => up({ yellow: b ? 2 : 0, red: b ? 1 : 0 })}>Gelb-Rot</Check><Check checked={v.red === 1 && v.yellow !== 2} onChange={(b) => up({ red: b ? 1 : 0, yellow: v.yellow === 2 ? 0 : v.yellow })}>Rot</Check></div>
            {inv && <p className="mt-2 text-warn">Mehr Torbeteiligungen als Mannschaftstore – bitte prüfen.</p>}
          </>}
          <button type="button" className="mt-5 font-semibold text-soft underline-offset-4 hover:text-ink hover:underline" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Weitere Angaben ausblenden" : "Verletzung, Besonderheiten und Mannschaftswerte"}</button>
          {more && <div className="fade-in mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {pl && <><Field label="Verletzung" className="col-span-2"><input className="field" value={v.injury} onChange={on("injury")} placeholder="z. B. Muskelfaserriss" maxLength={80} /></Field><Field label="Ausfall in Tagen"><Num value={v.injury_days} onChange={on("injury_days")} min={1} max={500} /></Field></>}
            <Field label="Tabellenplatz danach"><Num value={v.table_rank} onChange={on("table_rank")} min={1} max={40} /></Field>
            <Field label="Formation"><Sel value={v.formation} onChange={on("formation")} placeholder="–" options={[...FORMATIONS]} /></Field>
            {!pl && <Field label="Taktik"><Combo value={v.tactic} onChange={(t) => up({ tactic: t, formation: d.tactics.find((x: Any) => x.name === t)?.formation ?? v.formation })} options={d.tactics.map((t: Any) => t.name)} /></Field>}
            {([["Ballbesitz %", "possession", 1, 100], ["Schüsse", "shots", 1, 80], ["Aufs Tor", "shots_on", 1, 60], ["Schüsse Gegner", "opp_shots", 1, 80], ["xG", "xg", 0.01, 15], ["xG Gegner", "opp_xg", 0.01, 15], ["Pässe", "passes", 1, 1500], ["Ecken", "corners", 1, 40], ["Fouls", "fouls", 1, 60], ["Zuschauer", "attendance", 1, 200000]] as [string, string, number, number][]).map(([l, k, s, mx]) => <Field key={k} label={l}><Num value={v[k]} onChange={on(k)} step={s} min={0} max={mx} /></Field>)}
            <Field label="Besondere Ereignisse" className="col-span-2 sm:col-span-4"><textarea className="field min-h-16" value={v.special} onChange={on("special")} maxLength={600} placeholder="z. B. Siegtor in der Nachspielzeit" /></Field>
          </div>}
          {!pl && v.team === "club" && <div className="mt-5"><h3 className="mb-2 text-[15px]">Aufstellung und Wechsel</h3><Lineup v={v} up={up} d={d} /></div>}
        </>}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4"><Btn type="submit" tone="main" disabled={!ok || g.busy}>{result ? (played ? "Änderungen speichern" : "Spieltag speichern") : m ? "Termin speichern" : "Spiel planen"}</Btn>
          {played && <Ask title="Spieltag zurücksetzen?" text="Das Ergebnis wird entfernt und alle daraus entstandenen Prämien, Reaktionen, Meldungen und Wertänderungen werden zurückgenommen. Die Begegnung bleibt als geplantes Spiel erhalten." action="Zurücksetzen" onYes={() => g.run("match.reset", { id: m.id, keep: true }, { ok: "Spieltag zurückgesetzt." })}><RotateCcw size={15} />Zurücksetzen</Ask>}
          {m && <Ask bad title="Spiel löschen?" text={played ? "Das Spiel verschwindet samt aller Folgen." : "Das geplante Spiel wird entfernt."} action="Löschen" onYes={async () => { if (await g.run("match.reset", { id: m.id, keep: false }, { ok: "Spiel gelöscht." })) onNew(); }}><Trash2 size={15} />Löschen</Ask>}
          {result && v.date > d.date && <span className="text-[13px] text-mute">Die Zeit läuft beim Speichern bis {fmtDate(v.date)} weiter.</span>}
        </div>
      </form>
    </Panel>
  );
}
function StandingEditor({ d }: { d: Any }) {
  const g = useGame(), own = g.shell.club?.name, init = () => (d.standing.length ? d.standing.map((s: Any) => ({ team: s.team, played: s.played, won: s.won, drawn: s.drawn, lost: s.lost, gf: s.gf, ga: s.ga, points: s.points })) : d.clubs.filter((c: Any) => c.league_id === d.league?.id).map((c: Any) => ({ team: c.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 })));
  const [rows, set] = useState<Any[]>(init); useEffect(() => set(init()), [d.standing]);
  const upd = (i: number, k: string, x: Any) => set(rows.map((r, j) => { if (i !== j) return r; const n = { ...r, [k]: x ?? 0 }; if (["won", "drawn", "lost"].includes(k)) { n.points = n.won * 3 + n.drawn; n.played = n.won + n.drawn + n.lost; } return n; }));
  if (!d.league) return <NoClub />;
  return (
    <Panel title={d.league.name} aside={<Btn small onClick={() => g.go("sync?k=standings")}>Als CSV importieren</Btn>}>
      <p className="mb-3 text-soft">Trag die Tabelle aus EA FC ein, wann immer du möchtest. Siege, Remis und Niederlagen ergeben Spiele und Punkte automatisch, sortiert wird nach Punkten und Tordifferenz.</p>
      <div className="overflow-x-auto"><table className="num w-full min-w-[760px]"><thead className="text-left text-[12.5px] text-mute"><tr>{["", "Verein", "Sp.", "S", "U", "N", "Tore", "Gegen", "Pkt.", ""].map((h, i) => <th key={i} className="px-1 py-1.5 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className={r.team === own ? "bg-club/10" : ""}><td className="w-8 px-1 text-mute">{i + 1}</td><td className="min-w-52 px-1 py-0.5"><input aria-label={`Verein Zeile ${i + 1}`} className="field !py-1" value={r.team} onChange={(e) => upd(i, "team", e.target.value)} /></td>{["played", "won", "drawn", "lost", "gf", "ga", "points"].map((k) => <td key={k} className="w-20 px-1"><Num aria-label={`${k} ${r.team}`} className="!py-1" value={r[k]} onChange={(n) => upd(i, k, n)} min={k === "points" ? -30 : 0} max={400} /></td>)}<td><button aria-label={`${r.team} entfernen`} className="p-1 text-mute hover:text-bad" onClick={() => set(rows.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td></tr>)}</tbody></table></div>
      <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => set([...rows, { team: "", played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }])}><Plus size={15} />Verein</Btn><Btn onClick={() => set([...rows].sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf))}>Sortieren</Btn><Btn tone="main" disabled={g.busy || rows.filter((r) => r.team.trim().length > 1).length < 2} onClick={() => { const l = rows.filter((r) => r.team.trim().length > 1).sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf); g.run("standing.save", { competition_id: d.league.id, rows: l.map((r, i) => ({ ...r, team: r.team.trim(), rank: i + 1 })) }, { ok: "Tabelle gespeichert." }); }}>Tabelle speichern</Btn></div>
    </Panel>
  );
}
export function Matchday() {
  const g = useGame(), d = useView("matchday"), r = useRoute(), id = r.query.get("id"), tab = (r.query.get("t") ?? "spiele") as "spiele" | "tabelle", [fresh, setFresh] = useState(0), [filter, setFilter] = useState("");
  const all = useMemo(() => (d ? [...d.matches, ...d.seasons.flatMap((x: Any) => x.matches)] : []), [d]), m = useMemo(() => all.find((x: Any) => x.id === id) ?? null, [all, id]);
  if (!d) return <Loading />;
  const s = d.seasons.find((x: Any) => x.id === (m?.season_id ?? r.query.get("s"))) ?? d.seasons.find((x: Any) => x.now), games: Any[] = s.now ? d.matches : s.matches, at = s.now ? "matchday" : `matchday?s=${s.id}`;
  const list = games.filter((x: Any) => !filter || x.comp === filter), planned = list.filter((x: Any) => x.status === "planned").reverse(), played = list.filter((x: Any) => x.status === "played"), comps = [...new Set(games.map((x: Any) => x.comp))] as string[];
  const Row = ({ x }: { x: Any }) => <li><button onClick={() => g.go(`matchday?id=${x.id}`)} aria-current={x.id === id || undefined} className={cx("flex w-full items-center gap-3 rounded-md px-2 py-2 text-left", x.id === id ? "bg-raised" : "hover:bg-raised/60")}>{x.status === "played" ? <Outcome gf={x.gf} ga={x.ga} pens={x.pens} /> : <Crest c={x.opp ?? { short: x.opponent.slice(0, 3).toUpperCase() }} size={20} />}<span className="min-w-0 flex-1"><span className="block truncate font-medium">{x.venue === "A" ? "bei " : ""}{x.opponent}{x.team === "national" && <span className="text-mute"> (Nationalteam)</span>}</span><span className="num block truncate text-[12.5px] text-mute">{fmtDate(x.date)} · {x.comp}{x.round ? `, ${x.round}` : ""}</span></span>{x.status === "played" ? <span className="num text-right"><span className="block font-bold">{x.gf}:{x.ga}</span>{g.player && <span className="block text-[12.5px] text-mute">{x.minutes ? `${x.goals}/${x.assists}${x.rating != null ? ` · ${num(x.rating, 1)}` : ""}` : "–"}</span>}</span> : x.date < d.date && <Chip tone={s.now ? "warn" : undefined}>{s.now ? "offen" : "ohne Ergebnis"}</Chip>}</button></li>;
  return (
    <>
      <PageHead title="Matchday Center" text="Ein Eintrag aktualisiert Statistik, Formkurve, Marktwert, Prämien, Beziehungen und Medien. Korrigierst du ein Spiel, werden seine Folgen neu berechnet."><Btn tone="main" onClick={() => g.go("sync?k=foto")}><Camera size={17} />Ergebnis fotografieren</Btn><Btn onClick={() => g.go("sync?k=matches")}>Mehrere importieren</Btn></PageHead>
      <Tabs value={tab} onChange={(t) => g.go(`matchday?t=${t}`)} tabs={[["spiele", "Spiele"], ["tabelle", "Tabelle"]]} />
      {tab === "spiele" && d.seasons.length > 1 && <div className="mb-4 flex flex-wrap items-center gap-3"><Sel aria-label="Saison" className="!w-auto max-w-full" value={s.id} onChange={(x) => { setFilter(""); g.go(d.seasons.find((y: Any) => y.id === x).now ? "matchday" : `matchday?s=${x}`); }} options={d.seasons.map((x: Any) => [x.id, `Saison ${x.label}${x.club ? `, ${x.club}` : ""}`] as [string, string])} />{!s.now && <span className="text-[13px] text-mute">Frühere Saison. Nachträge ändern Statistik und Vitrine, sonst nichts.</span>}{!s.now && g.shell.mode === "player" && s.matches.length > 0 && <Btn small onClick={() => g.go("vitrine?t=trikots")}>Trikots dazuholen</Btn>}</div>}
      {tab === "spiele" && s.plan && <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-lamp/40 bg-lamp/8 px-4 py-3"><p className="min-w-0 flex-1 basis-64"><b>Echter Spielplan {s.club} {s.label}</b><span className="block text-soft">{s.plan.games} Spiele mit Gegner und Datum, ohne Ergebnisse. Die trägst du selbst ein, weil deine Karriere anders lief.{s.plan.loose ? ` Bei ${s.plan.loose} Spielen stand der genaue Tag noch nicht fest.` : ""}</span></p><Btn tone="main" disabled={g.busy} onClick={() => g.run("schedule.load", { season_id: s.id }, { ok: `${s.plan.games} Spiele eingetragen.` })}>Spielplan laden</Btn></div>}
      {tab === "tabelle" ? <StandingEditor d={d} /> : !g.shell.club && !d.national && s.now ? <NoClub /> : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
          <div className="min-w-0 space-y-4">
            <Editor key={`${m?.id ?? "neu"}-${m?.revision ?? 0}-${m?.status ?? ""}-${s.id}-${fresh}`} m={m} d={d} s={s} onSaved={(x) => (x ? g.go(`matchday?id=${x}`) : setFresh(fresh + 1))} onNew={() => { g.go(at); setFresh(fresh + 1); }} />
            {m && (m.status === "played" || !s.now) && <Panel title="Trikot"><div className="flex flex-wrap items-center gap-3"><p className="min-w-0 flex-1 basis-60 text-soft">Tausch dein Trikot mit einem Gegner oder heb deins auf, Heim oder Auswärts. Beides kostet, weil der Verein dir den Ersatz berechnet.</p><Btn onClick={() => g.go(`vitrine?t=trikots&m=${m.id}`)}>Trikot holen</Btn></div></Panel>}
            {m?.status === "played" && s.now && <Panel title="Was dieses Spiel ausgelöst hat">{m.effects.length || m.money.length ? <div className="space-y-3"><EffectList items={m.effects} />{m.money.length > 0 && <ul className="num">{m.money.map((t: Any, i: number) => <li key={i} className="flex justify-between border-b border-line py-1 last:border-0"><span>{t.description}</span><span className={t.amount < 0 ? "text-bad" : "text-good"}>{money(t.amount, true)}</span></li>)}</ul>}</div> : <p className="text-mute">Keine messbaren Folgen.</p>}</Panel>}
          </div>
          <div className="space-y-4">
            {comps.length > 1 && <Sel aria-label="Wettbewerb filtern" value={filter} onChange={setFilter} placeholder="Alle Wettbewerbe" options={comps} />}
            <Panel title={`${s.now ? "Geplant" : "Ohne Ergebnis"} (${planned.length})`}>{planned.length ? <ul className="-mx-2 max-h-[26rem] overflow-y-auto">{planned.map((x: Any) => <Row key={x.id} x={x} />)}</ul> : <p className="text-mute">Keine offenen Begegnungen.</p>}</Panel>
            <Panel title={`Gespielt in ${s.label} (${played.length})`}>{played.length ? <ul className="-mx-2 max-h-[34rem] overflow-y-auto">{played.map((x: Any) => <Row key={x.id} x={x} />)}</ul> : <p className="text-mute">Noch kein Ergebnis in dieser Saison.</p>}</Panel>
          </div>
        </div>
      )}
    </>
  );
}
