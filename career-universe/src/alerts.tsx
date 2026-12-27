import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Trophy as TrophyIcon } from "lucide-react";
import { fmtDate } from "../shared/dates.ts";
import { useGame, type Any } from "./api.tsx";
import { cupOf, Trophy } from "./art.tsx";
import { Avatar, Btn, Chip, cx, Modal, money } from "./ui.tsx";

export const KIND: Record<string, string> = { transfer: "Transfers", story: "Story", interview: "Medien", sponsor: "Sponsoren", national: "Nationalteam", health: "Fitness", contract: "Vertrag", finance: "Finanzen", board: "Vorstand", squad: "Kader", club: "Verein", season: "Saison", birthday: "Privates", travel: "Unterwegs", market: "Marktwert", chronicle: "Chronik", milestone: "Meilenstein", title: "Vitrine", matchday: "Spieltag" };
export const LEVEL: Record<number, [string, "lamp" | undefined]> = { 3: ["Wichtig", "lamp"], 2: ["Nachricht", undefined], 1: ["Randnotiz", undefined] };

const Choice = ({ children, sub, onClick, disabled }: { children: ReactNode; sub?: ReactNode; onClick: () => void; disabled?: boolean }) => <li><button type="button" disabled={disabled} onClick={onClick} className="group flex w-full items-center gap-4 rounded-lg border border-edge bg-raised px-4 py-3 text-left transition-colors enabled:hover:border-lamp disabled:opacity-55"><span className="min-w-0 flex-1"><span className="block font-semibold">{children}</span>{sub && <span className="mt-0.5 block text-[13px] text-mute">{sub}</span>}</span><ArrowRight size={17} className="shrink-0 text-mute group-hover:text-lamp" /></button></li>;
const Folgen = ({ r }: { r: Any }) => <div role="status" className="fade-in"><p className="text-base">{r.text ?? r.outcome}</p>{r.effects?.length > 0 && <ul className="mt-3 flex flex-wrap gap-1.5">{r.effects.map((e: string) => <li key={e}><Chip>{e}</Chip></li>)}</ul>}</div>;

/** Kleine Entscheidung mit sofortiger Antwort. Im Fenster und auf den Seiten dieselbe Darstellung. */
export function Moment({ m, onDone }: { m: Any; onDone?: (r: Any) => void }) {
  const g = useGame();
  return <><p className="max-w-[62ch] text-base text-ink/90">{m.text}</p><ul className="mt-4 grid gap-2">{m.picks.map((p: Any, i: number) => <Choice key={i} disabled={g.busy || m.status === "done"} sub={p.cost ? `Kostet ${money(p.cost)}` : undefined} onClick={async () => { const r = await g.run("moment.answer", { id: m.id, choice: i }, { quiet: true }); if (r) onDone?.({ ...r, title: m.title }); }}>{p.label}</Choice>)}</ul></>;
}
/** Dieselbe Situation direkt auf einer Seite, mit Antwort an Ort und Stelle. */
export function MomentPanel({ m }: { m: Any }) {
  const [r, set] = useState<Any>(null), g = useGame(); if (!m && !r) return null;
  return <section className="panel-in rounded-xl border border-lamp/50 bg-panel px-5 py-4"><h2 className="mb-1 text-lg">{r?.title ?? m.title}</h2>{r ? <><Folgen r={r} />{r.jersey && <Btn small className="mt-3" onClick={() => g.go(`vitrine?t=trikots&j=${r.jersey}`)}>In der Vitrine ansehen</Btn>}</> : <Moment m={m} onDone={set} />}</section>;
}
/** Wichtiges geht als Fenster auf, eins nach dem anderen. Alles andere landet in den Meldungen. */
export function Popups({ hold }: { hold: boolean }) {
  const g = useGame(), list: Any[] = g.shell.popups, m = g.shell.moment?.status === "open" ? g.shell.moment : null, [done, setDone] = useState<Any>(null), [gone, setGone] = useState<string[]>([]), total = useRef(0);
  const rest = list.filter((x) => !gone.includes(x.id)), a = rest[0], n = rest.length + (m && !gone.includes(m.id) ? 1 : 0);
  useEffect(() => { if (!n) total.current = 0; else total.current = Math.max(total.current, n); }, [n]);
  if (hold && !done) return null;
  const seen = (ids: string[]) => { setGone((l) => [...l, ...ids]); void g.run("alert.seen", { ids }, { quiet: true }); };
  const count = total.current > 1 && n > 1 ? <span className="num mr-auto self-center text-[13px] text-mute">Noch {n - 1} weitere</span> : <span className="mr-auto" />;
  if (done) return <Modal key="folge" title={done.title} onClose={() => setDone(null)}><Folgen r={done} /><div className="mt-5 flex justify-end gap-2">{done.jersey && <Btn onClick={() => { setDone(null); g.go(`vitrine?t=trikots&j=${done.jersey}`); }}>In die Vitrine</Btn>}<Btn tone="main" onClick={() => setDone(null)}>Weiter</Btn></div></Modal>;
  if (a) {
    const e = a.event, close = () => seen([a.id]);
    return <Modal key={a.id} title={a.title} onClose={close}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-mute"><Chip tone="lamp">Wichtig</Chip><span>{e?.category ?? KIND[a.kind] ?? "Karriere"}</span><span className="num">{fmtDate(a.date)}</span>{e && <span className="num ml-auto">Zeit bis {fmtDate(e.due)}</span>}</div>
      {a.kind === "title" && <div className="beam mb-4 grid place-items-center rounded-lg py-5"><Trophy type={cupOf("title", a.title.split(": ").slice(1).join(": ") || a.title)} size={150} /></div>}
      {(e?.text ?? a.text) && <p className="text-base text-ink/90">{e?.text ?? a.text}</p>}
      {e ? <>{e.background && <p className="mt-2 text-soft">{e.background}</p>}{e.people.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{e.people.map((p: Any) => <li key={p.key} className="flex items-center gap-2 rounded-full bg-raised py-1 pr-3 pl-1 text-[13px]"><Avatar name={p.name ?? "?"} size={24} />{p.name}</li>)}</ul>}
        <ul className="mt-4 grid gap-2">{e.choices.map((c: Any, i: number) => <Choice key={i} disabled={g.busy} sub={[c.short?.length ? `Absehbar: ${c.short.join(", ")}` : "", c.long ? "Hat spätere Folgen" : ""].filter(Boolean).join(". ") || undefined} onClick={async () => { const r = await g.run("event.decide", { id: e.id, choice: i }, { quiet: true }); if (r) { setGone((l) => [...l, a.id]); setDone({ ...r, title: e.title }); } }}>{c.label}</Choice>)}</ul>
        <div className="mt-4 flex justify-end gap-2">{count}<Btn onClick={close}>Später entscheiden</Btn></div></>
        : <div className="mt-5 flex flex-wrap justify-end gap-2">{count}{rest.length > 1 && <Btn tone="ghost" onClick={() => seen(rest.filter((x) => !x.event).map((x) => x.id))}>Alle gelesen</Btn>}{a.link && <Btn onClick={() => { close(); g.go(a.link); }}>Ansehen</Btn>}<Btn tone="main" onClick={close}>Alles klar</Btn></div>}
    </Modal>;
  }
  if (m && !gone.includes(m.id)) { const later = () => { setGone((l) => [...l, m.id]); void g.run("moment.later", { id: m.id }, { quiet: true }); }; return <Modal key={m.id} title={m.title} onClose={later}><Moment m={m} onDone={setDone} /><div className="mt-4 flex justify-end"><Btn tone="ghost" onClick={later}>Später</Btn></div></Modal>; }
  return null;
}
/** Du hast von einem Titel oder einer Auszeichnung erzählt, oder die Tabelle zeigt es. Ein Tipp, und alle wissen Bescheid. */
export function ClaimStrip() {
  const g = useGame(), c = g.shell.claims?.[0]; if (!c) return null;
  return <div className="border-b border-lamp/50 bg-lamp/12"><div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-6"><TrophyIcon size={17} className="shrink-0 text-lamp" /><span className="min-w-0 flex-1 basis-52 leading-snug"><b>{c.text}</b> <span className="text-soft">Einmal eintragen, dann wissen es alle.</span></span><span className="flex gap-2"><Btn small tone="ghost" disabled={g.busy} onClick={() => g.run("claim.drop", { key: c.key }, { quiet: true })}>Nein</Btn><Btn small tone="main" disabled={g.busy} onClick={() => g.run("award.add", { kind: c.kind, name: c.name, date: c.date })}>Eintragen</Btn></span></div></div>;
}
/** Leiste am Spieltag und am Tag davor, bei einem Endspiel schon zehn Tage vorher. */
export function MatchStrip({ page }: { page: string }) {
  const g = useGame(), s = g.shell, n = s.next && s.next.days <= 1 ? s.next : s.final; if (!n || (page === "matchday" && n.days === 0)) return null;
  const where = n.venue_open ? "gegen" : n.venue === "A" ? "bei" : "gegen", big = n.big >= 2 && !n.missed;
  return <div className={cx("border-b", big ? "border-lamp/50 bg-lamp/12" : "border-line bg-panel")}><div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-6"><b className={cx("wide", n.days === 0 || big ? "text-lamp" : "")}>{n.big === 3 && !n.missed ? (n.days > 1 ? `Noch ${n.days} Tage bis zum Finale` : n.days ? "Morgen ist das Finale" : "Heute ist das Finale") : n.days ? "Morgen ist Spieltag" : "Heute ist Spieltag"}{n.missed && " ohne dich"}</b><span className="min-w-0">{where} {n.opponent}<span className="text-mute"> · {n.comp}{n.round ? `, ${n.round}` : ""}</span></span><span className="ml-auto">{n.days === 0 ? <Btn small tone="main" onClick={() => g.go(`matchday?id=${n.id}`)}>Ergebnis eintragen</Btn> : <Btn small onClick={() => g.go(`matchday?id=${n.id}`)}>Spiel öffnen</Btn>}</span></div></div>;
}
