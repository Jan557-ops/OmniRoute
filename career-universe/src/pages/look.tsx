import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { KINDS, LOOK_KINDS, lookFor, type LookKind, LOOKS, lookOf, surfaces } from "../../shared/looks.ts";
import { useGame, type Any } from "../api.tsx";
import { Pattern } from "../looks.tsx";
import { Btn, cx, Panel, Seg } from "../ui.tsx";

/** Eine Reihe Farbfelder und ein Feld für die eigene Farbe. */
function Swatches({ label, value, onPick }: { label: string; value: string; onPick: (v: string) => void }) {
  const own = value.startsWith("#");
  return <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">{LOOKS.map((l) => { const s = surfaces(l.id), on = l.id === value; return <button key={l.id} type="button" role="radio" aria-checked={on} aria-label={l.name} title={l.name} onClick={() => onPick(l.id)} className={cx("relative grid h-10 w-14 place-items-center overflow-hidden rounded-md border-2", on ? "border-lamp" : "border-transparent hover:border-mute")} style={{ background: s.raised }}><Pattern look={l} className="absolute inset-0" />{on && <Check size={17} strokeWidth={3} className="relative text-lamp" />}</button>; })}
    <label className={cx("relative grid h-10 w-24 cursor-pointer place-items-center overflow-hidden rounded-md border-2 text-[12.5px] font-semibold", own ? "border-lamp text-ink" : "border-line text-soft hover:border-mute")} style={own ? { background: surfaces(value).raised } : undefined}>Eigene<input type="color" aria-label={`Eigene Farbe für ${label}`} className="absolute inset-0 size-full cursor-pointer opacity-0" value={own ? value : lookOf(value).hex} onChange={(e) => onPick(e.target.value)} /></label></div>;
}
function Preview({ value, club, title }: { value: string; club: string; title: string }) {
  const s = surfaces(value); return <div aria-hidden className="relative isolate h-24 overflow-hidden rounded-lg border p-2.5" style={{ background: s.pitch, borderColor: s.line, "--club": club } as CSSProperties}><Pattern look={lookOf(value)} className="absolute inset-0 -z-10" /><div className="flex h-full flex-col justify-between rounded-md border px-3 py-2" style={{ background: s.panel, borderColor: s.line }}><span className="text-[13px] font-semibold">{title}</span><span className="flex gap-2"><span className="h-2 w-16 rounded-full" style={{ background: s.edge }} /><span className="h-2 w-8 rounded-full bg-lamp" /></span></div></div>;
}
export function LookSettings({ d }: { d: Any }) {
  const g = useGame(), s = d.career.looks, now = g.shell.look as { kind: LookKind; value: string }, fixed = s.mode === "fest", set = (looks: Any) => void g.run("career.settings", { looks }, { quiet: true }), club = g.shell.club?.color1 ?? "#f6c85f";
  return <div className="space-y-4"><Panel title="Wann wechselt der Hintergrund?"><Seg label="Wann wechselt der Hintergrund?" value={fixed ? "fest" : "auto"} onChange={(mode) => set(mode === "fest" ? { mode, fest: s.fest ?? now.value } : { mode })} options={[["auto", "Mit dem Wettbewerb"], ["fest", "Immer gleich"]]} />
    <p className="mt-3 max-w-[72ch] text-soft">{fixed ? "Die App sieht immer so aus, egal was ansteht." : <>Es zählt das nächste Spiel in den kommenden sieben Tagen. {now.kind === "frei" ? "Gerade steht keins an." : <>Gerade ist das: <b className="text-ink">{LOOK_KINDS[now.kind][0]}</b>.</>}</>}</p>
    {fixed && <div className="mt-4 grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_220px]"><Swatches label="alle Wochen" value={lookFor(s, "liga")} onPick={(fest) => set({ fest })} /><Preview value={lookFor(s, "liga")} club={club} title="Jede Woche" /></div>}</Panel>
    {!fixed && <Panel title="Welcher Hintergrund wann?" aside={Object.keys(s.by ?? {}).length > 0 && <Btn small onClick={() => set({ by: Object.fromEntries(KINDS.map((k) => [k, LOOK_KINDS[k][2]])) })}>Alles wie am Anfang</Btn>}><ul className="divide-y divide-line">{KINDS.map((k) => { const [label, hint] = LOOK_KINDS[k], v = lookFor({ ...s, mode: "auto" }, k); return <li key={k} className="grid items-center gap-x-5 gap-y-3 py-4 first:pt-1 md:grid-cols-[minmax(0,1fr)_220px]"><div><h3 className="text-[15px]">{label}{now.kind === k && <span className="ml-2 text-[12.5px] font-semibold text-lamp">gerade aktiv</span>}</h3><p className="mb-2.5 text-[13px] text-mute">{hint}</p><Swatches label={label} value={v} onPick={(x) => set({ by: { [k]: x } })} /></div><Preview value={v} club={club} title={label} /></li>; })}</ul></Panel>}</div>;
}
