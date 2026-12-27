import { useEffect, useRef, useState } from "react";
import { fmtDate } from "../../shared/dates.ts";
import { KIND, LEVEL, MomentPanel } from "../alerts.tsx";
import { useGame, useView, type Any } from "../api.tsx";
import { Chip, cx, Empty, Loading, PageHead, Panel, Tabs } from "../ui.tsx";

export function Alerts() {
  const g = useGame(), d = useView("alerts"), [tab, setTab] = useState<"alle" | "wichtig" | "rest">("alle"), fresh = useRef<Set<string> | null>(null), [n, setN] = useState(40);
  if (d && !fresh.current) fresh.current = new Set(d.list.filter((a: Any) => !a.seen).map((a: Any) => a.id));
  // Wer die Liste öffnet, hat sie gesehen. Die Markierung „neu“ bleibt bis zum Verlassen stehen.
  useEffect(() => { const ids = d?.list.filter((a: Any) => !a.seen && a.level < 3).map((a: Any) => a.id); if (ids?.length && !g.busy) void g.run("alert.seen", { ids }, { quiet: true }); }, [d, g.busy]);
  if (!d) return <Loading />;
  const l = d.list.filter((a: Any) => tab === "alle" || (tab === "wichtig" ? a.level === 3 : a.level < 3)), days = [...new Set(l.slice(0, n).map((a: Any) => a.date))] as string[];
  return (
    <>
      <PageHead title="Meldungen" text="Wichtiges geht direkt als Fenster auf. Hier steht alles noch einmal, sortiert nach Tag." />
      <div className="max-w-4xl space-y-4">
        <MomentPanel m={d.moment} />
        <div><Tabs value={tab} onChange={(t) => { setTab(t); setN(40); }} tabs={[["alle", "Alle"], ["wichtig", "Wichtig"], ["rest", "Nachrichten"]]} />
          {days.length ? <div className="space-y-5">{days.map((day) => <section key={day}><h2 className="num mb-1.5 text-[13px] font-medium text-mute">{day === d.date ? "Heute" : fmtDate(day)}</h2><ul className="overflow-hidden rounded-xl border border-line bg-panel">{l.slice(0, n).filter((a: Any) => a.date === day).map((a: Any) => <li key={a.id} className="border-b border-line last:border-0"><button disabled={!a.link} onClick={() => g.go(a.link)} className={cx("flex w-full flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3 text-left enabled:hover:bg-raised", a.level === 3 && "bg-lamp/6")}><span className="flex-1 pt-0.5 sm:w-24 sm:flex-none text-[13px] text-mute">{KIND[a.kind] ?? "Karriere"}</span><span className="order-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1"><span className={a.level === 3 ? "font-semibold" : a.level === 1 ? "text-soft" : "font-medium"}>{a.title}</span>{a.text && <span className="line-clamp-2 block text-[13px] text-mute">{a.text}</span>}</span><span className="flex shrink-0 flex-wrap justify-end gap-1.5">{fresh.current?.has(a.id) && <Chip tone="good">neu</Chip>}<Chip tone={LEVEL[a.level]?.[1]}>{LEVEL[a.level]?.[0] ?? "Nachricht"}</Chip></span></button></li>)}</ul></section>)}{l.length > n && <button className="font-semibold text-soft hover:text-ink" onClick={() => setN(n + 60)}>Ältere anzeigen</button>}</div> : <Empty>Noch nichts passiert. Klick einen Tag weiter.</Empty>}</div>
        {d.answered.length > 0 && <Panel title="Deine kleinen Entscheidungen"><ul className="divide-y divide-line">{d.answered.map((m: Any) => <li key={m.id} className="flex flex-wrap items-baseline gap-x-3 py-2"><span className="num w-20 shrink-0 text-[13px] text-mute">{fmtDate(m.date)}</span><span className="font-medium">{m.title}</span><span className="text-soft">{m.choice}</span></li>)}</ul></Panel>}
      </div>
    </>
  );
}
