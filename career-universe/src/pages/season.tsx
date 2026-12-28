import { useState } from "react";
import { addDays, fmtDate } from "../../shared/dates.ts";
import { useGame, useView, type Any } from "../api.tsx";
import { Ask, Btn, Check, Field, Loading, Num, PageHead, Panel, Sel } from "../ui.tsx";
import { Review } from "./legacy.tsx";

export function Season() {
  const g = useGame(), d = useView("season"), [rank, setRank] = useState<number | null | undefined>(), [titles, setTitles] = useState<string[]>([]), [own, setOwn] = useState(""), [aw, setAw] = useState(""), [next, setNext] = useState(""), [lg, setLg] = useState("");
  if (!d) return <Loading />;
  const fr = rank === undefined ? d.rank : rank, awards = aw.split("\n").map((x) => x.trim()).filter((x) => x.length > 1), league = lg || d.league?.id || "";
  const flat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), owned = new Set(d.awards.map((x: Any) => flat(x.name))), have = { has: (t: string) => owned.has(flat(t)) }, names = [...new Set([d.league?.name, ...d.titles.filter((t: string) => !d.leagues.some((l: Any) => l.name === t))].filter(Boolean))] as string[];
  return (
    <>
      <PageHead title={`Saison ${d.season.label}`} text={d.over ? "Die Saison ist vorbei. Schließe sie ab, um Rückblick, Titelprämien und die neue Spielzeit zu erhalten." : `Läuft bis ${fmtDate(d.season.end_date)}. Du kannst jederzeit wechseln, wenn EA FC bereits weiter ist.`} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <Review s={{ label: d.season.label, review: d.preview }} player={g.player} preview={!d.over} />
        <Panel title="Saison abschließen">
          {d.open > 0 && <p className="mb-3 text-warn">{d.open === 1 ? "Ein geplantes Spiel hat" : `${d.open} geplante Spiele haben`} noch kein Ergebnis und {d.open === 1 ? "zählt" : "zählen"} dann nicht. <button className="font-semibold underline" onClick={() => g.go("matchday")}>Prüfen</button></p>}
          <div className="space-y-4"><Field label={`Abschlussplatz ${d.league?.name ?? "Liga"}`}><Num value={fr} onChange={setRank} min={1} max={40} /></Field>
            <div><div className="mb-1 text-[13px] font-medium text-soft">Gewonnene Titel</div><div className="grid gap-1.5">{names.map((t) => <Check key={t} checked={titles.includes(t) || have.has(t)} onChange={(b) => setTitles(b ? [...titles, t] : titles.filter((x) => x !== t))}>{t}{have.has(t) && <span className="text-mute"> (bereits eingetragen)</span>}</Check>)}</div><input aria-label="Weiterer Titel" className="field mt-2" value={own} maxLength={80} onChange={(e) => setOwn(e.target.value)} placeholder="Weiterer Titel" /></div>
            <Field label="Persönliche Auszeichnungen" hint="Eine pro Zeile"><textarea className="field min-h-20" value={aw} onChange={(e) => setAw(e.target.value)} placeholder={g.player ? "Torschützenkönig" : "Trainer der Saison"} /></Field>
            <Field label="Beginn der neuen Saison" hint="Die Sommerpause wird Tag für Tag verarbeitet."><input type="date" className="field" value={next || d.nextStart} min={addDays(d.date > d.season.end_date ? d.date : d.season.start_date, 1)} onChange={(e) => setNext(e.target.value)} /></Field>
            {g.shell.club && <Field label="Liga in der neuen Saison" hint="Bei Auf- oder Abstieg anpassen."><Sel value={league} onChange={setLg} options={d.leagues.map((l: Any) => [l.id, `${l.name}${l.country ? ` (${l.country})` : ""}`] as [string, string])} /></Field>}
            <Ask tone="main" disabled={g.busy} title={`Saison ${d.season.label} abschließen?`} text="Vorher wird automatisch ein Checkpoint angelegt. Titelprämien werden gebucht, Ziele bewertet und der Rückblick geschrieben." action="Saison abschließen" onYes={async () => { const r = await g.run("season.close", { final_rank: fr ?? null, titles: [...titles.filter((t) => !have.has(t)), ...(own.trim().length > 1 ? [own.trim()] : [])], awards, next_start: next || d.nextStart, next_league_id: league || null }, { ok: "Willkommen in der neuen Saison." }); if (r) { setTitles([]); setOwn(""); setAw(""); setRank(undefined); setNext(""); g.go("chronik?t=saisons"); } }}>Saison abschließen</Ask></div>
        </Panel>
      </div>
    </>
  );
}
