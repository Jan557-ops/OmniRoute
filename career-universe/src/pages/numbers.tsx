import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { aggregate, groupBy } from "../../shared/stats.ts";
import { useGame, type Any } from "../api.tsx";
import { Btn, Check, Field, Modal, Num, num, Sel, useForm } from "../ui.tsx";

const FIELDS: [string, string, string?][] = [["apps", "Einsätze"], ["goals", "Tore"], ["assists", "Vorlagen"], ["motm", "Spieler des Spiels"], ["wins", "Siege"], ["draws", "Unentschieden"], ["losses", "Niederlagen"], ["yellow", "Gelbe Karten"], ["red", "Rote Karten"]];
/** Saisonzahlen so, wie EA FC sie zeigt. Vorausgefüllt mit dem, was die App bis heute zählt. */
export function NumbersForm({ d, onClose }: { d: Any; onClose: () => void }) {
  const has = (l: string) => d.matches.some((m: Any) => m.season === l && m.team === "club") || d.baseline.some((b: Any) => b.season_label === l), all = d.seasons.filter((s: Any) => s.club && has(s.label)).map((s: Any) => s.label).reverse() as string[];
  const [season, setSeason] = useState<string>(all.find((l) => l === d.current) ?? all[0] ?? d.current);
  return <Modal wide title="Deine Zahlen aus EA FC" onClose={onClose}>
    {all.length > 1 && <Field label="Saison"><Sel aria-label="Saison" className="!w-auto" value={season} onChange={setSeason} options={all} /></Field>}
    <Sums key={season} d={d} season={season} onClose={onClose} />
  </Modal>;
}
function Sums({ d, season, onClose }: { d: Any; season: string; onClose: () => void }) {
  const g = useGame(), init = useMemo(() => {
    const ms = d.matches.filter((m: Any) => m.season === season && m.team === "club" && m.comp_type !== "friendly"), base = d.baseline.filter((x: Any) => x.season_label === season), t = aggregate(ms, "player", base), old = base.find((x: Any) => x.parts?.length)?.parts as Any[] | undefined;
    const parts = old ?? [...groupBy(ms as Any[], (m) => m.comp)].map(([competition, l]) => { const x = aggregate(l as Any, "player"); return { competition, apps: x.apps, goals: x.goals }; }).filter((x) => x.apps > 2).sort((a, b) => b.apps - a.apps).slice(0, 6);
    return { apps: t.apps, goals: t.goals, assists: t.assists, wins: t.wins, draws: t.draws, losses: t.losses, yellow: t.yellow, red: t.red, motm: t.motm, rating: t.rating == null ? null : Math.round(t.rating * 10) / 10, totw: null, potm: null, market_value: null, overall: null, parts: parts.map((x) => ({ ...x, top: d.awards.some((a: Any) => a.season === season && a.name.toLowerCase().includes("torschützenkönig") && x.competition.toLowerCase().endsWith(a.name.replace(/^.*?könig\s*/i, "").toLowerCase())) })) } as Record<string, Any>;
  }, []);
  const f = useForm(init), v = f.v, rest = [...new Set(d.matches.filter((m: Any) => m.season === season && m.comp_type !== "friendly" && m.team === "club").map((m: Any) => m.comp))].filter((c) => !v.parts.some((x: Any) => x.competition === c)) as string[], played = (v.wins ?? 0) + (v.draws ?? 0) + (v.losses ?? 0), set = (i: number, p: Any) => f.up({ parts: v.parts.map((x: Any, j: number) => (j === i ? { ...x, ...p } : x)) }), sum = (k: string) => v.parts.reduce((a: number, x: Any) => a + (x[k] ?? 0), 0);
  const bad = v.apps == null || v.goals == null ? "Einsätze und Tore fehlen noch." : played !== v.apps ? `Siege, Unentschieden und Niederlagen ergeben ${played}, Einsätze sind es ${v.apps}.` : sum("apps") > v.apps ? `In den Wettbewerben stehen ${sum("apps")} Einsätze, insgesamt sind es ${v.apps}.` : sum("goals") > v.goals ? `In den Wettbewerben stehen ${sum("goals")} Tore, insgesamt sind es ${v.goals}.` : "";
  const save = async () => { const n = (x: Any) => x ?? 0, r = await g.run("season.numbers", { ...v, season, ...Object.fromEntries(FIELDS.map(([k]) => [k, n(v[k])])), parts: v.parts.map((x: Any) => ({ ...x, apps: n(x.apps), goals: n(x.goals) })) }, { ok: "Deine Zahlen gelten jetzt überall." }); if (r) onClose(); };
  return <>
    <p className="mt-3 text-soft">Schreib ab, was EA FC anzeigt. Diese Summen gelten für {season === d.current ? "alles bis heute" : `die ganze Saison ${season}`}, deine einzelnen Spiele bleiben stehen und zählen nicht doppelt.</p>
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">{FIELDS.map(([k, l]) => <Field key={k} label={l}><Num aria-label={l} min={0} max={200} value={v[k]} onChange={f.on(k)} /></Field>)}<Field label="Ø Note"><Num aria-label="Ø Note" min={0} max={10} step={0.1} value={v.rating} onChange={f.on("rating")} /></Field></div>
    <h3 className="mt-6 mb-2 text-[15px]">Davon je Wettbewerb</h3>
    <ul className="space-y-2">{v.parts.map((x: Any, i: number) => <li key={x.competition} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line px-3 py-2.5"><b className="min-w-0 flex-1 basis-40 truncate">{x.competition}</b><label className="flex items-center gap-2 text-[13px] text-mute [&_input]:w-16">Einsätze<Num aria-label={`Einsätze ${x.competition}`} min={0} max={120} value={x.apps} onChange={(n) => set(i, { apps: n })} /></label><label className="flex items-center gap-2 text-[13px] text-mute [&_input]:w-16">Tore<Num aria-label={`Tore ${x.competition}`} min={0} max={200} value={x.goals} onChange={(n) => set(i, { goals: n })} /></label><Check checked={x.top} onChange={(b) => set(i, { top: b })}>Torschützenkönig</Check><button type="button" aria-label={`${x.competition} weglassen`} onClick={() => f.up({ parts: v.parts.filter((_: Any, j: number) => j !== i) })} className="rounded p-1 text-mute hover:text-ink"><X size={16} /></button></li>)}</ul>
    {rest.length > 0 && v.parts.length < 8 && <Sel aria-label="Wettbewerb dazu" className="mt-2 !w-auto" value="" onChange={(c) => c && f.up({ parts: [...v.parts, { competition: c, apps: 0, goals: 0, top: false }] })} placeholder="Wettbewerb dazu" options={rest} />}
    {v.apps > sum("apps") && <p className="num mt-2 text-[13px] text-mute">Übrig: {v.apps - sum("apps")} Einsätze, {num((v.goals ?? 0) - sum("goals"))} Tore. Steht dann als „Weitere Pflichtspiele“ da.</p>}
    <h3 className="mt-6 mb-2 text-[15px]">Falls du es weißt</h3>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Field label="Team of the Week"><Num aria-label="Team of the Week" min={0} max={60} value={v.totw} onChange={f.on("totw")} placeholder="Wie oft?" /></Field><Field label="Spieler des Monats"><Num aria-label="Spieler des Monats" min={0} max={12} value={v.potm} onChange={f.on("potm")} placeholder="Wie oft?" /></Field><Field label="Marktwert in €"><Num aria-label="Marktwert in €" min={0} max={400_000_000} step={1_000_000} value={v.market_value} onChange={f.on("market_value")} /></Field><Field label="Gesamtstärke"><Num aria-label="Gesamtstärke" min={40} max={99} value={v.overall} onChange={f.on("overall")} /></Field></div>
    {bad && <p role="alert" className="num mt-4 text-warn">{bad}</p>}
    <div className="mt-5 flex gap-2"><Btn tone="main" disabled={!!bad || g.busy} onClick={save}>Übernehmen</Btn><Btn onClick={onClose}>Abbrechen</Btn></div>
  </>;
}
