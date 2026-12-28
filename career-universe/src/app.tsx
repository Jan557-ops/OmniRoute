import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Award, Bell, Bot, Building2, CalendarDays, CarFront, ChartNoAxesColumn, ChevronsRight, ClipboardList, Flag, Globe, Handshake, Landmark, LayoutDashboard, MapPinned, Menu, Mic, Newspaper, RefreshCw, Save, Settings, Smartphone, Sparkles, Swords, Trophy, Users, UsersRound, Wallet, X, ArrowLeftRight } from "lucide-react";
import { addDays, fmtDate, fmtLong } from "../shared/dates.ts";
import { GameProvider, nav, ToastHost, useGame, useRoute, useView, type Any } from "./api.tsx";
import { accentOf, Btn, Crest, cx, Loading, Modal } from "./ui.tsx";
import { ClaimStrip, KIND, MatchStrip, Popups } from "./alerts.tsx";
import { Backdrop, useLook } from "./looks.tsx";
import { HurtStrip } from "./injury.tsx";
import { status, saveNow } from "../web/backend.ts";
import { StartPage } from "./pages/start.tsx";
import { Wizard } from "./pages/wizard.tsx";

const page = (f: () => Promise<Any>, k: string) => lazy(() => f().then((m) => ({ default: m[k] })));
const PAGES: Record<string, ReturnType<typeof page>> = {
  dashboard: page(() => import("./pages/dashboard.tsx"), "Dashboard"), matchday: page(() => import("./pages/matchday.tsx"), "Matchday"), statistik: page(() => import("./pages/statistics.tsx"), "Statistics"), transfers: page(() => import("./pages/transfers.tsx"), "Transfers"),
  story: page(() => import("./pages/story.tsx"), "Story"), news: page(() => import("./pages/media.tsx"), "News"), interviews: page(() => import("./pages/media.tsx"), "Interviews"), internet: page(() => import("./pages/internet.tsx"), "Internet"), smartphone: page(() => import("./pages/phone.tsx"), "Phone"), finanzen: page(() => import("./pages/finance.tsx"), "Finance"), lifestyle: page(() => import("./pages/lifestyle.tsx"), "Lifestyle"), sponsoren: page(() => import("./pages/sponsors.tsx"), "Sponsors"),
  beziehungen: page(() => import("./pages/relations.tsx"), "Relations"), nationalmannschaft: page(() => import("./pages/national.tsx"), "National"), kader: page(() => import("./pages/squad.tsx"), "Squad"), taktik: page(() => import("./pages/tactics.tsx"), "Tactics"), vorstand: page(() => import("./pages/club.tsx"), "Board"), verein: page(() => import("./pages/club.tsx"), "Club"),
  karte: page(() => import("./pages/map.tsx"), "MapPage"), mannschaft: page(() => import("./pages/team.tsx"), "Team"),
  vitrine: page(() => import("./pages/cabinet.tsx"), "Cabinet"), meldungen: page(() => import("./pages/alerts.tsx"), "Alerts"),
  chronik: page(() => import("./pages/legacy.tsx"), "Legacy"), saison: page(() => import("./pages/season.tsx"), "Season"), sync: page(() => import("./pages/sync.tsx"), "Sync"), ki: page(() => import("./pages/ai.tsx"), "Ai"), spielstaende: page(() => import("./pages/saves.tsx"), "Saves"), einstellungen: page(() => import("./pages/settings.tsx"), "SettingsPage"),
};
const DrawShow = lazy(() => import("./draw.tsx").then((m) => ({ default: m.DrawShow })));
type Item = [id: string, label: string, icon: typeof Bot, count?: string, only?: "player" | "coach"];
const NAV: [string, Item[]][] = [
  ["Sport", [["dashboard", "Cockpit", LayoutDashboard], ["meldungen", "Meldungen", Bell, "alerts"], ["matchday", "Matchday Center", Swords], ["statistik", "Statistik", ChartNoAxesColumn], ["mannschaft", "Mannschaft", UsersRound, undefined, "player"], ["kader", "Kader", UsersRound, undefined, "coach"], ["taktik", "Taktik", ClipboardList, undefined, "coach"], ["nationalmannschaft", "Nationalmannschaft", Flag, undefined, "player"], ["transfers", "Transferzentrum", ArrowLeftRight, "offers"]]],
  ["Verein", [["vorstand", "Vorstand", Landmark, undefined, "coach"], ["verein", "Vereinsentwicklung", Building2, undefined, "coach"]]],
  ["Leben", [["story", "Story", Sparkles, "story"], ["smartphone", "Smartphone", Smartphone, "messages"], ["karte", "Karte", MapPinned], ["internet", "Internet", Globe], ["news", "News", Newspaper, "news"], ["interviews", "Interviews", Mic, "interviews"], ["beziehungen", "Beziehungen", Users]]],
  ["Geld", [["finanzen", "Finanzen", Wallet], ["sponsoren", "Sponsoren", Handshake, "sponsors"], ["lifestyle", "Immobilien & Autos", CarFront]]],
  ["Vermächtnis", [["vitrine", "Vitrine", Award], ["saison", "Saison", CalendarDays], ["chronik", "Chronik & Ruhmeshalle", Trophy]]],
  ["System", [["sync", "EA-FC-Abgleich", RefreshCw], ["ki", "KI & Berater", Bot], ["spielstaende", "Spielstände", Save], ["einstellungen", "Einstellungen", Settings]]],
];
export function Logo({ size = 26 }: { size?: number }) { return <span className="flex items-center gap-2.5"><svg width={size} height={size} viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="32" r="12" fill="#f6c85f" /><ellipse cx="32" cy="32" rx="28" ry="10.5" fill="none" stroke="#eef2f5" strokeWidth="3.400" transform="rotate(-28 32 32)" /><circle cx="56" cy="18.500" r="4.600" fill="#eef2f5" /></svg><span className="wide text-[15px] leading-none font-bold tracking-tight">Career Universe</span></span>; }

function Sidebar({ current, onPick }: { current: string; onPick: () => void }) {
  const g = useGame();
  return (
    <nav aria-label="Hauptmenü" className="flex flex-col gap-4 px-3 pb-8">
      {NAV.map(([group, items]) => { const l = items.filter((i) => !i[4] || i[4] === g.shell.mode); return l.length ? <div key={group}><div className="px-2.5 pb-1 text-[12px] text-mute">{group}</div>{l.map(([id, label, Icon, c]) => { const n = c ? g.shell.counts[c] : 0, on = current === id; return (
        <a key={id} href="#start" onClick={(e) => { e.preventDefault(); g.go(id); onPick(); }} aria-current={on ? "page" : undefined} className={cx("relative flex items-center gap-3 rounded-md px-2.5 py-[7px] font-medium transition-colors", on ? "bg-raised text-ink before:absolute before:inset-y-1.5 before:-left-3 before:w-[3px] before:rounded-r before:bg-club" : "text-soft hover:bg-panel hover:text-ink")}><Icon size={17} strokeWidth={1.9} className={on ? "text-club" : "text-mute"} /><span className="truncate">{label}</span>{n > 0 && <span className="num ml-auto rounded-full bg-edge px-1.5 text-[11.5px] leading-[18px] font-semibold text-ink">{n > 99 ? "99+" : n}</span>}</a>); })}</div> : null; })}
    </nav>
  );
}
/** Zeigt, ob der Stand sicher im Claude-Konto liegt. */
function SaveMark() {
  const [s, where, err] = useSyncExternalStore(status.subscribe, status.get).split("|");
  if (s === "error") return <button className="rounded border border-bad/60 px-2 py-1 text-[13px] font-semibold text-bad" title={err} onClick={() => void saveNow()}>Nicht gespeichert – erneut</button>;
  return <span className="ml-auto text-[12.5px] text-mute sm:ml-0" role="status" title={where === "account" ? "Privat in deinem Claude-Konto, auf jedem Gerät verfügbar" : "Nur in diesem Browser"}>{s === "saving" ? "Speichert …" : where === "account" ? "Gespeichert" : <>Lokal<span className="hidden sm:inline"> gespeichert</span></>}</span>;
}
/** Datum wählen, vor oder zurück. Beim Zurückgehen steht vorher da, welche Ergebnisse wieder offen wären. */
function DateDialog({ onClose }: { onClose: () => void }) {
  const g = useGame(), b = useView("back"), s = g.shell, [d, setD] = useState(s.date), back = !!d && d < s.date, end = s.season.over ? s.date : s.season.end, min = b?.min ?? s.date;
  const lost: Any[] = back && b ? b.games.filter((x: Any) => x.date > d) : [], early = back && !!b && d < min, ok = !!d && d !== s.date && d <= end && (!back || (!!b && !early)), far = min < s.date;
  const go = async (to: string) => { onClose(); if (to < s.date) await g.run("", { date: to }, { path: `/careers/${g.id}/back`, ok: `Du bist wieder am ${fmtDate(to)}.` }); else await g.run("time.to", { date: to }); };
  const less = (n: number) => { const x = addDays(d || s.date, -n); setD(x < min ? min : x); };
  return <Modal title="Datum ändern" onClose={onClose}>
    <p className="text-soft">Heute ist der <b className="num text-ink">{fmtDate(s.date)}</b>. Wähl einen Tag davor oder danach.</p>
    <div className="mt-4 flex flex-wrap items-center gap-2"><input aria-label="Zieldatum" type="date" className="field !w-auto" min={min} max={end} value={d} onChange={(e) => setD(e.target.value)} /><Btn small disabled={!far || d <= min} onClick={() => less(1)}>1 Tag zurück</Btn><Btn small disabled={!far || d <= min} onClick={() => less(7)}>1 Woche zurück</Btn>{!s.season.over && <Btn small onClick={() => setD(end)}>Saisonende</Btn>}</div>
    {early || (b && !far) ? <p className="mt-4 text-warn">{far ? `Zurück geht es höchstens bis zum ${fmtDate(min)}.` : "Weiter zurück geht es hier nicht."} Ältere Stände findest du unter „Spielstände“.</p>
      : back ? <div className="mt-4 space-y-3"><p>Nachrichten, Zahlungen, Verträge und Ereignisse nach dem {fmtDate(d)} verschwinden. Deine Mannschaft, Einstellungen und alle eingetragenen Spiele bleiben.</p>
        {lost.length > 0 && <div className="rounded-lg border border-warn/40 bg-warn/8 px-3 py-2.5"><b>{lost.length === 1 ? "Ein Ergebnis wird" : `${lost.length} Ergebnisse werden`} wieder offen</b><ul className="num mt-1 max-h-40 overflow-y-auto text-soft">{lost.map((x) => <li key={x.id}>{fmtDate(x.date)} {x.venue === "A" ? "bei " : ""}{x.opponent} {x.gf}:{x.ga}</li>)}</ul>{g.player && <p className="mt-1 text-[13px] text-mute">Trikots aus diesen Spielen gehen mit weg.</p>}</div>}
        <p className="text-[13px] text-mute">Der jetzige Stand wird vorher gesichert. Du findest ihn unter „Spielstände“.</p></div>
      : d > s.date ? <p className="mt-4 text-soft">Zahlungen, Termine und Ereignisse bis dahin laufen ganz normal durch.</p> : null}
    <div className="mt-5 flex flex-wrap gap-2"><Btn tone="main" disabled={!ok || g.busy} onClick={() => go(d)}>{!d || d === s.date ? "Anderen Tag wählen" : back ? `Zurück zum ${fmtDate(d)}` : `Weiter zum ${fmtDate(d)}`}</Btn><Btn onClick={onClose}>Abbrechen</Btn></div>
  </Modal>;
}
/** Anzeigetafel: alle Zeitschritte an einem Ort. */
function Clock({ onPick }: { onPick: () => void }) {
  const g = useGame(), s = g.shell, cal = <Btn small tone="ghost" aria-label="Datum ändern" title="Datum ändern, vor oder zurück" onClick={onPick}><CalendarDays size={16} /></Btn>;
  if (s.season.over) return <div className="flex items-center gap-1.5"><span className="mr-1.5 hidden text-soft sm:inline">Saison {s.season.label} ist beendet</span><Btn tone="main" small onClick={() => g.go("saison")}>Saisonwechsel</Btn>{cal}</div>;
  return (
    <div className="flex items-center gap-1.5">
      <Btn small disabled={g.busy} onClick={() => g.run("time.day")} title="Einen Tag weiter">Tag</Btn><Btn small disabled={g.busy} onClick={() => g.run("time.week")} title="Sieben Tage weiter">Woche</Btn>
      <Btn small tone="main" disabled={g.busy || !s.next || s.next.date <= s.date} onClick={() => g.run("time.matchday")} title={s.next ? `Weiter bis ${fmtDate(s.next.date)}` : "Kein Spiel geplant"}><ChevronsRight size={15} />Spieltag</Btn>
      {cal}
    </div>
  );
}
function Frame() {
  const g = useGame(), r = useRoute(), [open, setOpen] = useState(false), [pick, setPick] = useState(false), P = PAGES[r.page] ?? PAGES.dashboard!, s = g.shell;
  useLook(s.look.value);
  useEffect(() => { document.title = `${s.person.name} · Career Universe`; }, [s.person.name]);
  useEffect(() => { document.getElementById("inhalt")?.scrollTo(0, 0); window.scrollTo(0, 0); }, [r.page]);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[244px_minmax(0,1fr)]" style={{ "--club": accentOf(s.accent, s.club?.color2) } as CSSProperties}>
      <Backdrop value={s.look.value} />
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-deep lg:flex"><a href="#start" onClick={(e) => { e.preventDefault(); nav("/"); }} className="block px-5 py-5"><Logo /></a><Sidebar current={PAGES[r.page] ? r.page : "dashboard"} onPick={() => {}} /></aside>
      {open && <div className="fade-in fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setOpen(false)}><div className="h-full w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-deep" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-between px-5 py-4"><a href="#start"><Logo /></a><button aria-label="Menü schließen" onClick={() => setOpen(false)}><X /></button></div><Sidebar current={r.page} onPick={() => setOpen(false)} /></div></div>}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-pitch/95 px-3 py-2.5 backdrop-blur sm:px-6">
          <button className="rounded p-1.5 lg:hidden" aria-label="Menü öffnen" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <a href="#start" onClick={(e) => { e.preventDefault(); nav("/"); }} title="Karriere wechseln" className="flex min-w-0 flex-1 basis-36 items-center gap-2.5 rounded-md hover:bg-panel md:flex-none md:basis-auto md:pr-2"><Crest c={s.club} size={28} /><span className="min-w-0"><span className="block truncate leading-tight font-semibold">{s.person.name}</span><span className="block truncate text-[12.5px] leading-tight text-mute">{s.club?.name ?? "Vereinslos"} · {s.mode === "player" ? "Spieler" : "Trainer"}</span></span></a>
          <div className="num ml-auto hidden text-right leading-tight md:block"><div className="font-semibold">{fmtLong(s.date)}</div><div className="text-[12.5px] text-mute">{s.next ? `${fmtDate(s.next.date)}: ${s.next.venue === "A" ? "bei" : "gegen"} ${s.next.opponent}` : `Saison ${s.season.label}`}</div></div>
          <button className="num rounded px-1 font-semibold underline decoration-mute decoration-dotted underline-offset-4 md:hidden" onClick={() => setPick(true)} aria-label={`${fmtDate(s.date)}, Datum wechseln`}>{fmtDate(s.date)}</button>
          <button className="relative rounded p-1.5 text-soft hover:bg-panel hover:text-ink" aria-label={s.counts.alerts ? `Meldungen, ${s.counts.alerts} neu` : "Meldungen"} title="Meldungen" onClick={() => g.go("meldungen")}><Bell size={19} />{s.counts.alerts > 0 && <span aria-hidden className="num absolute -top-0.5 -right-1 min-w-[17px] rounded-full bg-lamp px-1 text-center text-[11px] leading-[17px] font-bold text-[#17140a]">{s.counts.alerts > 99 ? "99+" : s.counts.alerts}</span>}</button>
          <Clock onPick={() => setPick(true)} /><SaveMark />
          {pick && <DateDialog onClose={() => setPick(false)} />}
        </header>
        <HurtStrip /><ClaimStrip /><MatchStrip page={r.page} />
        <main id="inhalt" className="mx-auto w-full max-w-[1500px] min-w-0 flex-1 px-3 py-5 sm:px-6"><Suspense fallback={<Loading />}><P key={r.page} /></Suspense></main>
      </div>
      {s.draw && !g.busy ? <Suspense fallback={null}><DrawShow key={s.draw.id} d={s.draw} onDone={() => g.run("draw.seen", { id: s.draw.id }, { quiet: true })} /></Suspense> : <Popups hold={g.busy} />}
      {g.digest && !s.draw && !s.popups.length && s.moment?.status !== "open" && <Modal title={`Das ist passiert (bis ${fmtDate(s.date)})`} onClose={g.closeDigest}><ul className="divide-y divide-line">{g.digest.map((f, i) => <li key={i}><button className="flex w-full items-baseline gap-3 py-2 text-left hover:text-lamp" onClick={() => { g.closeDigest(); if (f.link) g.go(f.link); }}><span className="w-24 shrink-0 text-[13px] text-mute">{KIND[f.kind] ?? "Karriere"}</span><span>{f.text}</span></button></li>)}</ul></Modal>}
    </div>
  );
}
export function App() {
  return <ToastHost><Root /></ToastHost>;
}
function Root() {
  const r = useRoute();
  if (r.page === "neu") return <Wizard />;
  if (!r.career) return <StartPage />;
  return <GameProvider key={r.career} id={r.career} onMissing={() => nav("/")}><Frame /></GameProvider>;
}
