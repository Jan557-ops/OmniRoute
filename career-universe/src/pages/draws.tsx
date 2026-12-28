import { lazy, Suspense, useState } from "react";
import { Play, Plus, Trash2 } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { roundsFor, split, twoLegs, typeOf } from "../../shared/rounds.ts";
import { useGame, type Any } from "../api.tsx";
import { Btn, Combo, Crest, Empty, Field, Modal, Panel, Sel } from "../ui.tsx";

const DrawShow = lazy(() => import("../draw.tsx").then((m) => ({ default: m.DrawShow })));
const SIDES: [string, string][] = [["H", "Zu Hause"], ["A", "Auswärts"], ["N", "Neutral"]];
interface Lot { opponent: string; venue: string; date: string; back: string }
const fresh = (venue = "H"): Lot => ({ opponent: "", venue, date: "", back: "" });

function DrawForm({ d, onClose }: { d: Any; onClose: () => void }) {
  const g = useGame(), euro = d.competitions.find((c: Any) => c.name === "UEFA Champions League")?.name ?? "", [comp, setComp] = useState<string>(euro), type = d.competitions.find((c: Any) => c.name === comp)?.type ?? typeOf(comp) ?? "cup";
  const [round, setRound] = useState("Ligaphase"), rounds = roundsFor(type), legs = twoLegs(round) && type === "continental", [lots, setLots] = useState<Lot[]>([fresh(), fresh("A")]), up = (i: number, p: Partial<Lot>) => setLots((l) => l.map((x, j) => (i === j ? { ...x, ...p } : x))), full = lots.filter((l) => l.opponent.trim().length > 1);
  const save = async () => {
    const items = full.flatMap((l) => (legs ? [{ opponent: l.opponent.trim(), venue: l.venue, round: `${round}, Hinspiel`, date: l.date || null }, { opponent: l.opponent.trim(), venue: l.venue === "H" ? "A" : l.venue === "A" ? "H" : "N", round: `${round}, Rückspiel`, date: l.back || null }] : [{ opponent: l.opponent.trim(), venue: l.venue, round: round || null, date: l.date || null }]));
    if (await g.run("draw.add", { competition: comp.trim(), ...(d.competitions.some((c: Any) => c.name === comp) ? {} : { competition_type: type }), round: round || null, items }, { quiet: true })) onClose();
  };
  return <Modal title="Auslosung eintragen" onClose={onClose} wide><form onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <p className="mb-4 max-w-[68ch] text-soft">Trag die Gegner aus EA FC ein. Danach siehst du die Ziehung, und die Spiele mit Datum stehen im Spielplan. Termine kannst du später nachtragen.</p>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Wettbewerb"><Combo value={comp} onChange={(v) => { setComp(v); }} options={d.competitions.filter((c: Any) => ["cup", "continental", "international"].includes(c.type)).map((c: Any) => c.name)} /></Field><Field label="Runde"><Sel value={rounds.includes(round) ? round : ""} onChange={setRound} placeholder="Nicht angegeben" options={rounds} /></Field></div>
    <ol className="mt-4 space-y-3">{lots.map((l, i) => <li key={i} className="grid grid-cols-2 items-end gap-2 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_130px_160px_auto]"><Field label={`Gegner ${i + 1}`} className="col-span-2 sm:col-span-1"><Combo value={l.opponent} onChange={(v) => up(i, { opponent: v })} options={d.clubs.map((c: Any) => c.name).filter((n: string) => n !== g.shell.club?.name)} placeholder="Verein" /></Field><Field label={legs ? "Hinspiel" : "Ort"}><Sel value={l.venue} onChange={(v) => up(i, { venue: v })} options={SIDES} /></Field><Field label={legs ? "Datum Hinspiel" : "Datum"}><input type="date" className="field" min={d.season.start} max={d.season.end} value={l.date} onChange={(e) => up(i, { date: e.target.value })} /></Field>
      <Btn aria-label={`Gegner ${i + 1} entfernen`} disabled={lots.length < 2} onClick={() => setLots((x) => x.filter((_, j) => j !== i))}><Trash2 size={15} /></Btn>{legs && <Field label="Datum Rückspiel" className="col-start-1 sm:col-start-3"><input type="date" className="field" min={d.season.start} max={d.season.end} value={l.back} onChange={(e) => up(i, { back: e.target.value })} /></Field>}</li>)}</ol>
    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4"><Btn type="submit" tone="main" disabled={!full.length || comp.trim().length < 2 || g.busy}>Ziehung starten</Btn><Btn disabled={lots.length >= 16} onClick={() => setLots((l) => [...l, fresh(l.length % 2 ? "A" : "H")])}><Plus size={15} />Gegner</Btn></div></form></Modal>;
}
function Drop({ x, onClose }: { x: Any; onClose: () => void }) {
  const g = useGame(), open = x.items.filter((i: Any) => i.status === "planned").length, go = async (games: boolean) => { if (await g.run("draw.remove", { id: x.id, games }, { ok: "Auslosung gelöscht." })) onClose(); };
  return <Modal title="Auslosung löschen?" onClose={onClose}><p className="text-soft">{open ? `${open === 1 ? "Ein Spiel daraus steht" : `${open} Spiele daraus stehen`} noch im Spielplan. Sollen die bleiben?` : "Die Ziehung verschwindet, sonst ändert sich nichts."}</p><div className="mt-5 flex flex-wrap gap-2">{open > 0 && <Btn tone="bad" onClick={() => go(true)}>Mit Spielen löschen</Btn>}<Btn onClick={() => go(false)}>{open ? "Spiele behalten" : "Löschen"}</Btn><Btn tone="ghost" onClick={onClose}>Abbrechen</Btn></div></Modal>;
}
export function Draws({ d }: { d: Any }) {
  const g = useGame(), [form, setForm] = useState(false), [show, setShow] = useState<Any>(null), [drop, setDrop] = useState<Any>(null), [dates, setDates] = useState<Record<string, string>>({});
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><p className="min-w-0 flex-1 basis-72 text-soft">Champions League, Pokal, egal was: Du sagst, gegen wen es geht, und die Kugeln werden gezogen.</p><Btn tone="main" onClick={() => setForm(true)}><Plus size={15} />Auslosung eintragen</Btn></div>
    {!d.draws.length && <Empty>Noch keine Auslosung in dieser Karriere.</Empty>}
    {d.draws.map((x: Any) => <Panel key={x.id} title={`${x.competition}${x.round ? `, ${x.round}` : ""}`} aside={<><span className="num">{fmtDate(x.date)}</span><Btn small onClick={() => setShow(x)}><Play size={13} />Nochmal ansehen</Btn><Btn small tone="ghost" aria-label={`Auslosung ${x.competition} löschen`} onClick={() => setDrop(x)}><Trash2 size={14} /></Btn></>}><ul className="grid gap-x-6 md:grid-cols-2">{x.items.map((i: Any, n: number) => { const key = `${x.id}|${n}`; return <li key={n} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-2.5"><Crest c={i.opp ?? { short: i.opponent.slice(0, 3).toUpperCase() }} size={24} /><span className="min-w-0 flex-1 basis-40"><span className="block truncate font-semibold">{i.opponent}</span><span className="num block text-[12.5px] text-mute">{[SIDES.find(([k]) => k === i.venue)![1], split(i.round).leg].filter(Boolean).join(", ")}{i.date ? `, ${fmtDate(i.date)}` : ""}</span></span>
      {i.match_id ? <Btn small tone="ghost" onClick={() => g.go(`matchday?id=${i.match_id}`)}>{i.status === "played" ? `${i.gf}:${i.ga}` : "Zum Spiel"}</Btn> : <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void g.run("draw.date", { id: x.id, index: n, date: dates[key] }, { ok: `${i.opponent} steht im Spielplan.` }); }}><input type="date" aria-label={`Termin gegen ${i.opponent}`} className="field !w-auto !py-1" min={d.season.start} max={d.season.end} value={dates[key] ?? ""} onChange={(e) => setDates({ ...dates, [key]: e.target.value })} /><Btn type="submit" small disabled={!dates[key] || g.busy}>Eintragen</Btn></form>}</li>; })}</ul></Panel>)}
    {form && <DrawForm d={d} onClose={() => setForm(false)} />}{drop && <Drop x={drop} onClose={() => setDrop(null)} />}{show && <Suspense fallback={null}><DrawShow d={show} replay onDone={() => setShow(null)} /></Suspense>}
  </div>;
}
