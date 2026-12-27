import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, useRoute, useView, type Any } from "../api.tsx";
import { cupOf, Shirt, Trophy } from "../art.tsx";
import { Btn, cx, Empty, Field, Loading, Modal, money, Num, num, Outcome, PageHead, Stat, Tabs } from "../ui.tsx";

const pair = (m: Any) => (m.venue === "A" ? `${m.opponent} ${m.ga}:${m.gf} ${m.club ?? "Dein Team"}` : `${m.club ?? "Dein Team"} ${m.gf}:${m.ga} ${m.opponent}`);
const stage = (m: Any) => [m.comp, m.round].filter(Boolean).join(", ");
/** Gleiche Titel stehen zusammen. Steht „(2×)“ schon im Namen, zählt das mit. */
function shelves(awards: Any[]) {
  const by = new Map<string, Any>();
  for (const a of awards) { const n = +(/\((\d+)\s*[×x]\)/.exec(a.name)?.[1] ?? 1), name = a.name.replace(/\s*\(\d+\s*[×x]\)/, "").trim(), k = `${a.kind}|${name.toLowerCase()}`, e = by.get(k) ?? { key: k, kind: a.kind, name, count: 0, items: [] }; e.count += n; e.items.push({ ...a, n }); by.set(k, e); }
  return [...by.values()];
}
function Trophies({ d, open }: { d: Any; open: string | null }) {
  const g = useGame(), all = useMemo(() => shelves(d.awards), [d]), [sel, setSel] = useState<Any>(() => all.find((x) => x.items.some((a: Any) => a.id === open)) ?? null);
  const Shelf = ({ title, l, empty }: { title: string; l: Any[]; empty: string }) => <section><h2 className="mb-2 text-lg">{title}</h2>{l.length ? <ul className="grid grid-cols-2 gap-y-6 rounded-xl border border-line bg-gradient-to-b from-[#1b2129] to-deep px-2 pt-6 pb-3 sm:grid-cols-3 lg:grid-cols-5">{l.map((t) => <li key={t.key} className="min-w-0"><button onClick={() => setSel(t)} className="group flex h-full w-full flex-col items-center"><span className="relative transition-transform duration-200 group-hover:-translate-y-1"><Trophy type={cupOf(t.kind, t.name)} size={104} />{t.count > 1 && <span className="num absolute -top-1 -right-2 rounded-full bg-lamp px-2 text-[13px] leading-6 font-bold text-[#17140a]">{t.count}×</span>}</span><span aria-hidden className="mt-0.5 h-1.5 w-full bg-gradient-to-b from-white/22 to-white/5" /><span className="mt-2 px-1 text-center leading-snug font-semibold group-hover:text-lamp">{t.name}</span><span className="num px-1 text-center text-[13px] text-mute">{[...new Set(t.items.map((a: Any) => a.season).filter(Boolean))].slice(0, 2).join(", ")}</span></button></li>)}</ul> : <Empty>{empty}</Empty>}</section>;
  return (
    <div className="space-y-7">
      <Shelf title="Titel" l={all.filter((x) => x.kind === "title")} empty="Noch leer. Gewinnst du ein Finale und trägst die Runde mit ein, steht der Pokal von allein hier." />
      <Shelf title="Persönliche Auszeichnungen" l={all.filter((x) => x.kind !== "title")} empty="Noch keine. Eintragen kannst du sie in der Ruhmeshalle oder beim Saisonwechsel." />
      <Btn onClick={() => g.go("chronik?t=ruhm")}><Plus size={16} />Titel nachtragen</Btn>
      {sel && <Modal title={sel.name} onClose={() => setSel(null)}><div className="beam grid place-items-center rounded-lg py-6"><Trophy type={cupOf(sel.kind, sel.name)} size={170} /></div><ul className="mt-4 divide-y divide-line">{sel.items.map((a: Any) => <li key={a.id} className="py-2.5"><div className="flex items-baseline justify-between gap-3"><b>{a.season ? `Saison ${a.season}` : "Ohne Saison"}{a.n > 1 ? ` (${a.n}×)` : ""}</b><span className="num text-[13px] text-mute">{fmtDate(a.date)}</span></div>{a.club && <div className="text-soft">{a.club}</div>}{a.game ? <button className="mt-1 text-left font-medium underline-offset-4 hover:text-lamp hover:underline" onClick={() => g.go(`matchday?id=${a.game.id}`)}>Finale: {pair(a.game)}{a.game.pens ? ` (i. E. ${a.game.pens})` : ""}</button> : a.note && <p className="mt-1 text-soft">{a.note}</p>}</li>)}</ul></Modal>}
    </div>
  );
}
function AddShirt({ d, only, onClose }: { d: Any; only: string | null; onClose: (id?: string) => void }) {
  const g = useGame(), [q, setQ] = useState(""), l = d.open.filter((m: Any) => (only ? m.id === only : m.opponent.toLowerCase().includes(q.toLowerCase())));
  const take = async (m: Any, kind: string) => { const r = await g.run("jersey.take", { match_id: m.id, kind }, { ok: kind === "swap" ? `Trikot von ${m.opponent} ist deins.` : "Dein Trikot hängt jetzt in der Vitrine." }); if (r) onClose(r.id); };
  return <Modal wide title="Trikot dazuholen" onClose={() => onClose()}>
    <p className="max-w-[68ch] text-soft">Beim Tausch ist dein eigenes weg, und der Verein stellt dir den Ersatz in Rechnung. Je größer Gegner und Spiel, desto teurer. Auf deinem Konto sind <b className="num text-ink">{money(d.balance)}</b>.</p>
    {!only && d.open.length > 8 && <input aria-label="Gegner suchen" className="field mt-3" placeholder="Gegner suchen" value={q} onChange={(e) => setQ(e.target.value)} />}
    {l.length ? <ul className="mt-3 divide-y divide-line">{l.map((m: Any) => <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><Outcome gf={m.gf} ga={m.ga} pens={m.pens} /><span className="min-w-0 flex-1 basis-52"><span className="block font-semibold">{pair(m)}</span><span className="num block text-[13px] text-mute">{fmtDate(m.date)} · {stage(m)}</span></span><span className="flex flex-wrap gap-2">{m.swap != null && <Btn small disabled={g.busy || m.swap > d.balance} onClick={() => take(m, "swap")}>Tauschen, {money(m.swap)}</Btn>}{m.own != null && <Btn small tone="ghost" disabled={g.busy || m.own > d.balance} onClick={() => take(m, "own")}>Eigenes behalten, {money(m.own)}</Btn>}</span></li>)}</ul> : <div className="mt-3"><Empty>{d.open.length ? "Kein Spiel passt dazu." : "Trikots gibt es nur zu Spielen, die du einzeln eingetragen hast."}</Empty></div>}
  </Modal>;
}
function Shirts({ d, open, add }: { d: Any; open: string | null; add: string | null }) {
  const g = useGame(), l: Any[] = d.jerseys, box = useRef<HTMLUListElement>(null), [i, setI] = useState(() => Math.max(0, l.findIndex((j) => j.id === open))), [more, setMore] = useState<string | null>(add), [edit, setEdit] = useState<Any>(null), at = Math.min(i, l.length - 1), j = l[at];
  const show = (k: number, smooth = true) => { const n = Math.max(0, Math.min(l.length - 1, k)), el = box.current?.children[n] as HTMLElement | undefined; if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - (box.current.clientWidth - el.clientWidth) / 2, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" }); setI(n); };
  useEffect(() => { if (l.length) show(at, false); }, [l.length]);
  // Beim Wischen gilt das Trikot in der Mitte.
  const swipe = () => { const b = box.current; if (!b) return; const mid = b.scrollLeft + b.clientWidth / 2; let best = 0, dist = Infinity; [...b.children].forEach((c, k) => { const e = c as HTMLElement, x = Math.abs(e.offsetLeft + e.clientWidth / 2 - mid); if (x < dist) { dist = x; best = k; } }); if (best !== at) setI(best); };
  const added = (id?: string) => { setMore(null); if (id) g.go(`vitrine?t=trikots&j=${id}`); else if (add) g.go("vitrine?t=trikots"); };
  useEffect(() => { const k = l.findIndex((x) => x.id === open); if (k >= 0) show(k); }, [open, l.length]);
  return (
    <div>
      {!j ? <Empty action={<Btn tone="main" onClick={() => setMore("")}>Erstes Trikot holen</Btn>}>Noch hängt hier nichts. Tausch nach einem Spiel dein Trikot oder heb dein eigenes auf.</Empty> : <>
        <div className="beam relative overflow-hidden rounded-xl border border-line pt-3 pb-5">
          <ul ref={box} tabIndex={0} aria-label="Gesammelte Trikots, mit den Pfeiltasten blättern" onScroll={swipe} onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); show(at + (e.key === "ArrowRight" ? 1 : -1)); } }} className="relative flex snap-x snap-mandatory items-end overflow-x-auto pb-2 [scrollbar-width:none]" style={{ paddingInline: "calc(50% - 100px)" }}>
            {l.map((x, k) => <li key={x.id} className="w-[200px] shrink-0 snap-center"><button tabIndex={-1} aria-label={`${x.team}, ${fmtDate(x.game.date)}`} onClick={() => show(k)} className={cx("grid w-full place-items-center transition-[transform,opacity] duration-300", k === at ? "" : "scale-[.72] opacity-45")}><Shirt j={x} /></button></li>)}
          </ul>
          <div key={j.id} className="panel-in mx-auto max-w-md px-4 text-center" aria-live="polite">
            <div className="num text-soft">{fmtDate(j.game.date)}</div>
            <div className="wide mt-0.5 flex items-center justify-center gap-2.5 text-xl font-bold sm:text-2xl"><Outcome gf={j.game.gf} ga={j.game.ga} pens={j.game.pens} /><span>{pair(j.game)}</span></div>
            <div className="mt-1 text-soft">{stage(j.game)}{j.game.pens ? `, i. E. ${j.game.pens}` : ""}</div>
            <div className="mt-1 text-[13px] text-mute">{j.kind === "swap" ? `Getauscht${j.who ? ` mit ${j.who}` : ""}` : "Dein eigenes"}, {money(j.price)}{g.player && j.game.minutes ? ` · ${j.game.goals} ${j.game.goals === 1 ? "Tor" : "Tore"}, ${j.game.assists} ${j.game.assists === 1 ? "Vorlage" : "Vorlagen"}${j.game.rating != null ? `, Note ${num(j.game.rating, 1)}` : ""}` : ""}</div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2"><Btn small aria-label="Vorheriges Trikot" disabled={at === 0} onClick={() => show(at - 1)}><ChevronLeft size={17} /></Btn><span className="num w-16 text-[13px] text-mute">{at + 1} von {l.length}</span><Btn small aria-label="Nächstes Trikot" disabled={at === l.length - 1} onClick={() => show(at + 1)}><ChevronRight size={17} /></Btn><Btn small tone="ghost" onClick={() => setEdit({ id: j.id, who: j.who ?? "", number: j.number })}>Beschriften</Btn><Btn small tone="ghost" onClick={() => g.go(`matchday?id=${j.game.id}`)}>Zum Spiel</Btn></div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3"><Stat label="Trikots" value={l.length} /><Stat label="Getauscht" value={l.filter((x) => x.kind === "swap").length} /><Stat label="Ausgegeben" value={money(d.spent)} /><Btn tone="main" className="ml-auto" onClick={() => setMore("")}><Plus size={16} />Trikot dazuholen</Btn></div>
      </>}
      {more != null && <AddShirt d={d} only={more || null} onClose={added} />}
      {edit && <Modal title="Trikot beschriften" onClose={() => setEdit(null)}><form onSubmit={async (e) => { e.preventDefault(); if (await g.run("jersey.label", { id: edit.id, who: edit.who.trim() || null, number: edit.number }, { ok: "Beschriftet." })) setEdit(null); }}><div className="grid grid-cols-[1fr_7rem] gap-3"><Field label="Name hinten drauf" hint="Von wem ist das Trikot?"><input className="field" maxLength={60} value={edit.who} onChange={(e) => setEdit({ ...edit, who: e.target.value })} /></Field><Field label="Nummer"><Num value={edit.number} onChange={(n) => setEdit({ ...edit, number: n })} min={1} max={99} /></Field></div><div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setEdit(null)}>Abbrechen</Btn><Btn type="submit" tone="main" disabled={g.busy}>Speichern</Btn></div></form></Modal>}
    </div>
  );
}
export function Cabinet() {
  const g = useGame(), d = useView("cabinet"), r = useRoute(), tab = r.query.get("t") === "trikots" ? "trikots" : "pokale";
  if (!d) return <Loading />;
  return (
    <>
      <PageHead title="Vitrine" text="Deine Pokale und die Trikots, die du nach den Spielen gesammelt hast." />
      <Tabs value={tab} onChange={(t) => g.go(`vitrine?t=${t}`)} tabs={[["pokale", `Trophäen (${shelves(d.awards).reduce((s, x) => s + x.count, 0)})`], ["trikots", `Trikots (${d.jerseys.length})`]]} />
      {tab === "pokale" ? <Trophies d={d} open={r.query.get("a")} /> : <Shirts d={d} open={r.query.get("j")} add={r.query.get("m")} />}
    </>
  );
}
