import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, useRoute, useView, type Any } from "../api.tsx";
import { Avatar, Btn, Chip, cx, Empty, Info, Loading, num, PageHead, Panel, Sel, Table, Tabs } from "../ui.tsx";

function Event({ e, hit }: { e: Any; hit: boolean }) {
  const g = useGame(), open = e.status === "open";
  return (
    <article className={cx("panel-in rounded-xl border bg-panel p-5", hit ? "border-lamp/60" : "border-line")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-mute"><span className="num">{fmtDate(e.date)}</span><span>{e.category}</span><Info k={e.info_class} />{e.parent_id && <Chip>Fortsetzung</Chip>}{open && <span className="num ml-auto">Entscheidung bis {fmtDate(e.due)}</span>}</div>
      <h2 className="mt-2 text-xl">{e.title}</h2>
      <p className="mt-2 max-w-[75ch] text-base text-ink/90">{e.text}</p>
      {e.background && <p className="mt-2 max-w-[75ch] text-soft">{e.background}</p>}
      {e.people.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{e.people.map((p: Any) => <li key={p.key}><button className="flex items-center gap-2 rounded-full bg-raised py-1 pr-3 pl-1 text-[13px] hover:text-lamp" onClick={() => g.go(`beziehungen?p=${p.id}`)}><Avatar name={p.name ?? "?"} size={24} />{p.name}</button></li>)}</ul>}
      {open ? <ul className="mt-5 grid gap-2">{e.choices.map((c: Any, i: number) => <li key={i}><button disabled={g.busy} onClick={() => g.run("event.decide", { id: e.id, choice: i })} className="group flex w-full items-center gap-4 rounded-lg border border-edge bg-raised px-4 py-3 text-left transition-colors enabled:hover:border-lamp"><span className="min-w-0 flex-1"><span className="block font-semibold">{c.label}</span>{(c.short?.length > 0 || c.long) && <span className="mt-0.5 block text-[13px] text-mute">{c.short?.length ? `Absehbar: ${c.short.join(", ")}` : ""}{c.long ? `${c.short?.length ? ". " : ""}Hat spätere Folgen.` : ""}</span>}</span><ArrowRight size={17} className="shrink-0 text-mute group-hover:text-lamp" /></button></li>)}</ul>
        : <div className="mt-4 rounded-lg bg-deep/60 p-3">{e.choice && <div className="font-semibold">Deine Wahl: {e.choice}</div>}{e.outcome && <p className="mt-1 text-soft">{e.outcome}</p>}</div>}
      <details className="mt-4 text-[13px] text-mute"><summary className="w-fit hover:text-ink">Warum ist das passiert?</summary><p className="mt-1">{e.trigger_text} Eintrittswahrscheinlichkeit zum Zeitpunkt der Ziehung: {num(e.probability * (e.probability <= 1 ? 100 : 1), 1)} %.</p></details>
    </article>
  );
}
export function Story() {
  const g = useGame(), d = useView("story"), r = useRoute(), tab = (r.query.get("t") ?? "offen") as "offen" | "verlauf" | "entscheidungen" | "vorlagen", focus = r.query.get("e"), [cat, setCat] = useState(""), [q, setQ] = useState(""), [n, setN] = useState(15);
  if (!d) return <Loading />;
  const hist = d.history.filter((e: Any) => !cat || e.category === cat), sel = focus && d.history.find((e: Any) => e.id === focus), tpl = d.templates.filter((t: Any) => (!cat || t.category === cat) && t.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead title="Story" text="Entscheidungen wirken auf Beziehungen, Ruf und Geld, manche erst Monate später. Zwischen Ereignissen liegt bewusst Ruhe."><Btn onClick={() => g.go("ki?t=austausch")}>Eigene Storylines importieren</Btn></PageHead>
      <Tabs value={tab} onChange={(t) => { setCat(""); g.go(`story?t=${t}`); }} tabs={[["offen", `Offen (${d.open.length})`], ["verlauf", `Verlauf (${d.history.length})`], ["entscheidungen", "Entscheidungen"], ["vorlagen", `Ereignisse (${d.templates.length})`]]} />
      {tab === "offen" && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]"><div className="space-y-4">{sel && <Event e={sel} hit />}{d.open.map((e: Any) => <Event key={e.id} e={e} hit={e.id === focus} />)}{!d.open.length && !sel && <Empty>Gerade ist es ruhig. Das nächste Ereignis kommt, wenn deine Situation es hergibt.</Empty>}</div>
        <Panel title="Erzähltempo"><dl className="num space-y-2"><div className="flex justify-between"><dt className="text-soft">Erwartete Ereignisse pro Monat</dt><dd className="font-semibold">{num(d.chance, 1)}</dd></div><div className="flex justify-between"><dt className="text-soft">Derzeit mögliche Ereignisse</dt><dd className="font-semibold">{d.eligible}</dd></div><div className="flex justify-between"><dt className="text-soft">Vorgemerkte Spätfolgen</dt><dd className="font-semibold">{d.planned}</dd></div></dl><p className="mt-3 text-[13px] text-mute">Welche es sind, bleibt offen. Tempo und Mindestabstand stellst du in den Einstellungen ein.</p><Btn small className="mt-3" onClick={() => g.go("einstellungen?t=realismus")}>Einstellungen öffnen</Btn></Panel></div>}
      {(tab === "verlauf" || tab === "vorlagen") && <div className="mb-4 grid gap-2 sm:grid-cols-2"><Sel aria-label="Kategorie" value={cat} onChange={setCat} placeholder="Alle Kategorien" options={[...new Set((tab === "verlauf" ? d.history : d.templates).map((e: Any) => e.category))].sort() as string[]} />{tab === "vorlagen" && <input aria-label="Ereignis suchen" className="field" placeholder="Ereignis suchen" value={q} onChange={(e) => setQ(e.target.value)} />}</div>}
      {tab === "verlauf" && <div className="max-w-4xl space-y-4">{hist.slice(0, n).map((e: Any) => <Event key={e.id} e={e} hit={e.id === focus} />)}{!hist.length && <Empty>Noch keine abgeschlossenen Ereignisse.</Empty>}{hist.length > n && <Btn onClick={() => setN(n + 20)}>Ältere anzeigen</Btn>}</div>}
      {tab === "entscheidungen" && <Panel title="Alle Entscheidungen deiner Karriere">{d.decisions.length ? <Table min={640} head={["Datum", "Bereich", "Thema", "Entscheidung", "Folge"]}>{d.decisions.map((x: Any) => <tr key={x.id} className="align-top"><td>{fmtDate(x.date)}</td><td className="text-soft">{x.area}</td><td className="font-medium">{x.title}</td><td>{x.choice}</td><td className="text-soft">{x.consequence ?? "–"}</td></tr>)}</Table> : <Empty>Noch keine Entscheidungen.</Empty>}</Panel>}
      {tab === "vorlagen" && <><Panel title="Ereigniskatalog" aside={`${d.total} insgesamt, ${tpl.length} angezeigt`}><Table min={760} head={["Ereignis", "Kategorie", "Bedingungen", "Auswahl", "Aktuell"]}>{tpl.map((t: Any) => <tr key={t.id} className="align-top"><td className="font-medium">{t.title}{t.rare && <span className="ml-2"><Chip tone="lamp">selten</Chip></span>}{t.follow && <span className="ml-2"><Chip>mit Folgeereignis</Chip></span>}</td><td className="text-soft">{t.category}</td><td className="text-[13px] text-soft">{t.chainOnly ? "Nur als Folge eines anderen Ereignisses" : t.conditions.join(", ") || "keine"}</td><td>{t.choices}</td><td>{t.possible ? <Chip tone="good">möglich</Chip> : <span className="text-mute">–</span>}</td></tr>)}</Table></Panel>
        {d.custom.length > 0 && <Panel className="mt-4" title="Importierte Vorlagen"><ul className="divide-y divide-line">{d.custom.map((t: Any) => <li key={t.id} className="flex items-center justify-between gap-3 py-2"><span><b>{t.title}</b> <span className="text-mute">{t.category}</span></span><Btn small onClick={() => g.run("story.toggle", { id: t.id }, { quiet: true })}>{t.active ? "Deaktivieren" : "Aktivieren"}</Btn></li>)}</ul></Panel>}</>}
    </>
  );
}
