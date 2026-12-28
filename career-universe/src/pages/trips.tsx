import { useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, type Any } from "../api.tsx";
import { Btn, Combo, cx, num, resultTone } from "../ui.tsx";

export const TONE = { heim: "#f6c85f", spiel: "#7fd6a4", kommt: "#8ec5ff" } as const;
export const toneOf = (s: Any) => (s.home ? "heim" : s.games.some((x: Any) => x.been) ? "spiel" : "kommt") as keyof typeof TONE;
export const kmText = (n: number) => `${num(n < 100 ? n : Math.round(n / 10) * 10)} km`;
const side = (x: Any) => (x.venue === "A" ? `bei ${x.opponent}` : `gegen ${x.opponent}`);

/** Stadt nachtragen oder ändern. */
function City({ x, cities, onDone }: { x: Any; cities: string[]; onDone?: () => void }) {
  const g = useGame(), [v, setV] = useState("");
  return <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await g.run("match.place", { id: x.id, city: v.trim() }, { ok: `Steht jetzt in ${v.trim()}.` })) { setV(""); onDone?.(); } }}><Combo aria-label={`Stadt für das Spiel gegen ${x.opponent}`} value={v} onChange={setV} options={cities} placeholder="Stadt" /><Btn type="submit" small disabled={v.trim().length < 2 || g.busy}>Eintragen</Btn></form>;
}
function Game({ x, cities, city }: { x: Any; cities: string[]; city?: boolean }) {
  const g = useGame(), [edit, setEdit] = useState(false), t = x.status === "played" ? resultTone(x.gf, x.ga) : "";
  return <li className="py-2"><div className="flex items-baseline gap-3"><button type="button" onClick={() => g.go(`matchday?id=${x.id}`)} className="min-w-0 flex-1 rounded text-left hover:text-lamp"><span className="block truncate font-semibold">{side(x)}</span><span className="num block text-[12.5px] text-mute">{fmtDate(x.date)}, {x.comp}{x.round ? `, ${x.round}` : ""}</span></button>
    <span className="num shrink-0 text-right">{x.status === "played" ? <b className={t === "S" ? "text-good" : t === "N" ? "text-bad" : ""}>{x.gf}:{x.ga}</b> : <span className="text-[12.5px] text-mute">{x.been ? "ohne Ergebnis" : "kommt noch"}</span>}{x.status === "played" && !x.been && <span className="block text-[12px] text-mute">ohne dich</span>}{x.made && <span className="block text-[12px] text-lamp">ausgedacht</span>}</span></div>
    {x.deduced && <p className="text-[12.5px] text-mute">Heim oder auswärts war nicht eingetragen, das kommt aus dem anderen Ligaspiel.</p>}
    {city && x.venue === "N" && (edit ? <City x={x} cities={cities} onDone={() => setEdit(false)} /> : <p className="mt-0.5 text-[12.5px] text-mute">{x.guess ? "Die Stadt ist ausgesucht. " : ""}<button type="button" className="font-semibold text-lamp hover:underline" onClick={() => setEdit(true)}>Stadt ändern</button></p>)}</li>;
}

export function StopCard({ s, d, way, close }: { s: Any; d: Any; way: string; close: () => void }) {
  const l: Any[] = [...s.games].reverse(), been = l.filter((x) => x.been).length, tone = toneOf(s);
  return <article aria-label={s.stadium ?? s.city} className="panel-in rounded-xl border border-line bg-panel p-4">
    <header className="flex items-start gap-3"><span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: TONE[tone] }} /><div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">{s.stadium ?? s.city}</h2><p className="text-[13px] text-mute">{[s.stadium ? s.city : "", s.land && s.land !== s.city ? s.land : ""].filter(Boolean).join(", ")}</p></div><button type="button" aria-label="Schließen" onClick={close} className="rounded p-1 text-mute hover:text-ink"><X size={18} /></button></header>
    {way && d.home && s.km > 0 && <p className="num mt-3 text-soft">Von {d.home.stadium ?? d.home.city}: {way}</p>}
    <p className="num mt-1 text-soft">{been ? `${been === 1 ? "Einmal" : `${been}-mal`} hier gespielt` : "Hier warst du noch nicht"}{l.length > been ? `, ${l.filter((x) => !x.been && x.status === "planned").length} geplant` : ""}</p>
    <ul className="mt-2 max-h-[46dvh] divide-y divide-line overflow-y-auto pr-1 lg:max-h-none">{l.map((x) => <Game key={x.id} x={x} cities={d.cities} city />)}</ul>
  </article>;
}

/** Übersicht neben der Karte: wie weit, wie oft, wohin als Nächstes. */
export function Trips({ d, season, pick }: { d: Any; season: string; pick: (key: string) => void }) {
  const g = useGame(), [all, setAll] = useState(false), t = d.total, s = d.seasons.find((x: Any) => x.label === season), games: (Any & { stop: Any })[] = d.stops.flatMap((x: Any) => x.games.map((y: Any) => ({ ...y, stop: x }))), next = games.filter((x) => !x.been && x.away && x.date >= d.date && x.status === "planned").sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const stops = d.stops.filter((x: Any) => x.games.some((y: Any) => y.been && (!season || y.season === season))).sort((a: Any, b: Any) => b.km - a.km), shown = all ? stops : stops.slice(0, 6), open: Any[] = d.open.filter((x: Any) => !season || x.season === season), [more, setMore] = useState(false);
  const Go = ({ x, title, sub, right }: { x: string; title: string; sub: string; right: string }) => <li><button type="button" onClick={() => pick(x)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-raised"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}</span><span className="num block truncate text-[12.5px] text-mute">{sub}</span></span><span className="num shrink-0 font-semibold">{right}</span><ChevronRight size={15} className="shrink-0 text-mute" /></button></li>;
  if (!games.length) return <div className="rounded-xl border border-line bg-panel p-4 text-soft">Noch keine Spiele eingetragen. Sobald du im Matchday Center etwas planst, taucht es hier auf.</div>;
  return <div className="space-y-5 rounded-xl border border-line bg-panel p-3">
    <section className="px-2 pt-1"><h2 className="text-[15px]">{s ? `Saison ${s.label}` : "Deine Karriere"}</h2><p className="num wide mt-1 text-3xl leading-tight font-bold">{num(s ? s.km : t.km)} km</p><p className="num text-soft">{s ? `${s.away} ${s.away === 1 ? "Reise" : "Reisen"} bisher${s.club ? ` mit ${s.club}` : ""}${s.ahead ? `, ${num(s.ahead)} km kommen noch` : ""}` : `${t.away} ${t.away === 1 ? "Reise" : "Reisen"}, ${t.cities} ${t.cities === 1 ? "Stadt" : "Städte"}, ${t.lands.length} ${t.lands.length === 1 ? "Land" : "Länder"}`}</p></section>
    {!s && t.far && <section><h2 className="px-2 text-[15px]">Am weitesten weg</h2><ul className="mt-1"><Go x={t.far.key} title={t.far.city} sub={`${side(t.far)}, ${fmtDate(t.far.date)}`} right={kmText(t.far.km)} /></ul></section>}
    {next.length > 0 && <section><h2 className="px-2 text-[15px]">Als Nächstes unterwegs</h2><ul className="mt-1">{next.map((x) => <Go key={x.id} x={x.stop.key} title={x.stop.city} sub={`${side(x)}, ${fmtDate(x.date)}`} right={kmText(x.km)} />)}</ul></section>}
    {open.length > 0 && <section><h2 className="px-2 text-[15px]">Wo war das?</h2><p className="px-2 text-[13px] text-mute">{open.length === 1 ? "Bei einem Spiel" : `Bei ${open.length} Spielen`} weiß die Karte den Ort nicht. Tipp ihn an, wenn du willst.</p><ul className="mt-1 divide-y divide-line px-2">{(more ? open : open.slice(0, 3)).map((x) => <li key={x.id} className="py-2.5"><p className="font-semibold">{x.opponent}</p><p className="num text-[12.5px] text-mute">{fmtDate(x.date)}, {x.comp}{x.gf != null ? `, ${x.gf}:${x.ga}` : ""}</p>{x.venue ? <City x={x} cities={d.cities} /> : <div className="mt-2 flex gap-2">{([["H", "Zu Hause"], ["A", "Auswärts"]] as const).map(([v, l]) => <Btn key={v} small disabled={g.busy} onClick={() => g.run("match.place", { id: x.id, venue: v }, { ok: "Eingetragen." })}>{l}</Btn>)}</div>}</li>)}</ul>{open.length > 3 && <button type="button" className="px-2 text-[13px] font-semibold text-lamp hover:underline" onClick={() => setMore(!more)}>{more ? "Weniger" : `Alle ${open.length} zeigen`}</button>}</section>}
    {!s && d.seasons.length > 1 && <section><h2 className="px-2 text-[15px]">Nach Saison</h2><ul className="mt-1 divide-y divide-line px-2">{d.seasons.map((x: Any) => <li key={x.label} className="num flex items-baseline justify-between gap-3 py-2"><span className="min-w-0"><b>{x.label}</b> <span className="text-mute">{x.club}</span></span><span className="shrink-0 text-right">{num(x.km || x.ahead)} km{!x.km && x.ahead ? <span className="block text-[12px] text-mute">geplant</span> : null}</span></li>)}</ul></section>}
    {stops.length > 0 && <section><h2 className="px-2 text-[15px]">Wo du schon warst</h2><ul className="mt-1">{shown.map((x: Any) => { const n = x.games.filter((y: Any) => y.been && (!season || y.season === season)).length; return <Go key={x.key} x={x.key} title={x.city} sub={[x.stadium, `${n} ${n === 1 ? "Spiel" : "Spiele"}`].filter(Boolean).join(", ")} right={x.km ? kmText(x.km) : x.home ? "daheim" : "nebenan"} />; })}</ul>{stops.length > 6 && <button type="button" className={cx("px-2 pt-1 text-[13px] font-semibold text-lamp hover:underline")} onClick={() => setAll(!all)}>{all ? "Weniger" : `Alle ${stops.length} Stadien`}</button>}</section>}
    <p className="border-t border-line px-2 pt-3 text-[12.5px] text-mute">Gezählt ist die Luftlinie hin und zurück, ab dem Stadion, in dem du damals zu Hause warst. Testspiele auf derselben Reise zählen als eine Tour. Spiele ohne dich zählen nicht.</p>
  </div>;
}
