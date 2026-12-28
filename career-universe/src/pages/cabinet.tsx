import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, useRoute, useView, type Any } from "../api.tsx";
import { cupOf, Trophy } from "../art.tsx";
import { Shirt } from "../shirt.tsx";
import { Btn, cx, Empty, Field, Loading, Modal, money, Num, num, Outcome, PageHead, Seg, Sel, Stat, Tabs } from "../ui.tsx";

const pair = (m: Any) => (m.gf == null ? `${m.venue === "A" ? `${m.opponent} gegen ${m.club ?? "Dein Team"}` : `${m.club ?? "Dein Team"} gegen ${m.opponent}`}` : played(m));
const played = (m: Any) => (m.venue === "A" ? `${m.opponent} ${m.ga}:${m.gf} ${m.club ?? "Dein Team"}` : `${m.club ?? "Dein Team"} ${m.gf}:${m.ga} ${m.opponent}`);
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
const KIT: [string, string][] = [["home", "Heimtrikot"], ["away", "Auswärtstrikot"]];
/** Heim oder Auswärts, beide zum Vergleich nebeneinander. */
function KitPick({ kits, value, onChange, base }: { kits: Any; value: string; onChange: (k: string) => void; base: Any }) {
  return <div role="radiogroup" aria-label="Welches Trikot?" className="grid grid-cols-2 gap-3">{KIT.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={cx("beam grid place-items-center rounded-xl border-2 px-1 pt-3 pb-2.5 transition-colors", value === k ? "border-lamp" : "border-line opacity-70 hover:opacity-100")}><Shirt j={{ ...base, ...kits[k], kit: k }} size={136} /><b className="mt-1.5">{l}</b><span className="text-[12.5px] text-mute">{kits.guess === k ? "passt zum Spielort" : "\u00a0"}</span></button>)}</div>;
}
const LIMIT = 30;
function AddShirt({ d, only, onClose }: { d: Any; only: string | null; onClose: (id?: string) => void }) {
  const g = useGame(), seasons = [...new Set(d.open.map((m: Any) => m.season))] as string[], [q, setQ] = useState(""), [season, setSeason] = useState(""), [sel, setSel] = useState<Any>(() => d.open.find((m: Any) => m.id === only) ?? null), [kind, setKind] = useState<"swap" | "own">(() => (sel && sel.swap == null ? "own" : "swap")), [kit, setKit] = useState(""), [who, setWho] = useState(""), [no, setNo] = useState<number | null>(null);
  const l = d.open.filter((m: Any) => (!season || m.season === season) && m.opponent.toLowerCase().includes(q.toLowerCase()));
  const pick = (m: Any) => { setSel(m); setKind(m.swap == null ? "own" : "swap"); setKit(""); setWho(""); setNo(null); };
  if (sel) {
    const kits = sel.kits[kind], side = kit || kits.guess, price = sel[kind], own = kind === "own", base = { team: own ? sel.club : sel.opponent, who: who || (own ? d.me.who : ""), number: no ?? (own ? d.me.number : null) };
    const take = async () => { const r = await g.run("jersey.take", { match_id: sel.id, kind, kit: side, who: who.trim() || null, number: no }, { ok: own ? "Dein Trikot hängt jetzt in der Vitrine." : `Trikot von ${sel.opponent} ist deins.` }); if (r) onClose(r.id); };
    return <Modal wide title="Trikot dazuholen" onClose={() => onClose()}><form onSubmit={(e) => { e.preventDefault(); take(); }}>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2"><span className="min-w-0 flex-1 basis-52"><b className="block">{pair(sel)}</b><span className="num block text-[13px] text-mute">{fmtDate(sel.date)} · {stage(sel)}</span></span>{!only && <Btn small tone="ghost" onClick={() => setSel(null)}><ChevronLeft size={15} />Anderes Spiel</Btn>}</div>
      {sel.swap != null && sel.own != null && <div className="mb-3"><Seg label="Tauschen oder behalten" value={kind} onChange={(k) => { setKind(k); setKit(""); }} options={[["swap", "Mit dem Gegner tauschen"], ["own", "Eigenes behalten"]]} /></div>}
      <KitPick kits={kits} value={side} onChange={setKit} base={base} />
      <div className="mt-4 grid grid-cols-[1fr_7rem] gap-3"><Field label={own ? "Name hinten drauf" : "Von wem?"} hint={own ? undefined : "Kannst du auch später eintragen."}><input className="field" maxLength={60} value={who} placeholder={own ? d.me.who : "Name des Spielers"} onChange={(e) => setWho(e.target.value)} /></Field><Field label="Nummer"><Num value={no} onChange={setNo} min={1} max={99} placeholder={own && d.me.number ? String(d.me.number) : undefined} /></Field></div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><span className="text-[13px] text-mute">Auf deinem Konto sind <span className="num">{money(d.balance)}</span>.</span><Btn type="submit" tone="main" disabled={g.busy || price == null || price > d.balance}>{own ? "Behalten" : "Tauschen"}, {money(price)}</Btn></div>
    </form></Modal>;
  }
  return <Modal wide title="Trikot dazuholen" onClose={() => onClose()}>
    <p className="max-w-[68ch] text-soft">Such dir das Spiel aus, danach wählst du Heim- oder Auswärtstrikot. Je größer Gegner und Spiel, desto teurer. Spiele aus früheren Saisons gehen auch.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">{d.open.length > 8 && <input aria-label="Gegner suchen" className="field" placeholder="Gegner suchen" value={q} onChange={(e) => setQ(e.target.value)} />}{seasons.length > 1 && <Sel aria-label="Saison" value={season} onChange={setSeason} placeholder="Alle Saisons" options={seasons} />}</div>
    {l.length ? <><ul className="mt-3 divide-y divide-line">{l.slice(0, LIMIT).map((m: Any) => <li key={m.id}><button onClick={() => pick(m)} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-raised"><span className="flex shrink-0 -space-x-3">{KIT.map(([k]) => <Shirt key={k} j={{ ...m.kits.swap[k], kit: k, team: m.opponent }} size={38} />)}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{pair(m)}</span><span className="num block text-[13px] text-mute">{fmtDate(m.date)} · {stage(m)}</span></span><span className="num shrink-0 text-soft">{money(m.swap ?? m.own)}</span></button></li>)}</ul>{l.length > LIMIT && <p className="mt-2 text-[13px] text-mute">{l.length - LIMIT} weitere. Such nach dem Gegner oder wähl eine Saison.</p>}</> : <div className="mt-3"><Empty>{d.open.length ? "Kein Spiel passt dazu." : "Trikots gibt es nur zu Spielen, die du einzeln eingetragen hast."}</Empty></div>}
    <p className="mt-4 border-t border-line pt-3 text-[13px] text-mute">Spiel fehlt? Im <button className="font-semibold text-soft underline underline-offset-4 hover:text-ink" onClick={() => g.go("matchday")}>Matchday Center</button> kannst du oben die Saison wechseln und es nachtragen.</p>
  </Modal>;
}
function Shirts({ d, open, add }: { d: Any; open: string | null; add: string | null }) {
  const g = useGame(), l: Any[] = d.jerseys, box = useRef<HTMLUListElement>(null), [i, setI] = useState(() => Math.max(0, l.findIndex((j) => j.id === open))), [more, setMore] = useState<string | null>(add), [edit, setEdit] = useState<Any>(null), [front, setFront] = useState(false), at = Math.min(i, l.length - 1), j = l[at];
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
            {l.map((x, k) => <li key={x.id} className="w-[200px] shrink-0 snap-center"><button tabIndex={-1} aria-label={`${x.team}, ${fmtDate(x.game.date)}`} onClick={() => (k === at ? setFront(!front) : show(k))} className={cx("grid w-full place-items-center transition-[transform,opacity] duration-300", k === at ? "" : "scale-[.72] opacity-45")}><Shirt j={x} front={front && k === at} /></button></li>)}
          </ul>
          <div key={j.id} className="panel-in mx-auto max-w-md px-4 text-center" aria-live="polite">
            <div className="num text-soft">{fmtDate(j.game.date)}</div>
            <div className="wide mt-0.5 flex items-center justify-center gap-2.5 text-xl font-bold sm:text-2xl">{j.game.gf != null && <Outcome gf={j.game.gf} ga={j.game.ga} pens={j.game.pens} />}<span>{pair(j.game)}</span></div>
            <div className="mt-1 text-soft">{stage(j.game)}{j.game.pens ? `, i. E. ${j.game.pens}` : ""}{j.game.made ? " · Ergebnis ausgedacht" : ""}</div>
            {j.game.gf == null && <button className="mt-1 font-semibold text-lamp underline-offset-4 hover:underline" onClick={() => g.go(`matchday?id=${j.game.id}`)}>Ergebnis nachtragen</button>}
            <div className="mt-1 font-medium">{j.kit === "away" ? "Auswärtstrikot" : "Heimtrikot"} von {j.team}</div>
            <div className="mt-0.5 text-[13px] text-mute">{j.kind === "swap" ? `Getauscht${j.who ? ` mit ${j.who}` : ""}` : "Dein eigenes"}, {money(j.price)}{g.player && j.game.minutes ? ` · ${j.game.goals} ${j.game.goals === 1 ? "Tor" : "Tore"}, ${j.game.assists} ${j.game.assists === 1 ? "Vorlage" : "Vorlagen"}${j.game.rating != null ? `, Note ${num(j.game.rating, 1)}` : ""}` : ""}</div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2"><Btn small aria-label="Vorheriges Trikot" disabled={at === 0} onClick={() => show(at - 1)}><ChevronLeft size={17} /></Btn><span className="num w-16 text-[13px] text-mute">{at + 1} von {l.length}</span><Btn small aria-label="Nächstes Trikot" disabled={at === l.length - 1} onClick={() => show(at + 1)}><ChevronRight size={17} /></Btn><Btn small tone="ghost" onClick={() => setFront(!front)}>{front ? "Rückseite" : "Vorderseite"}</Btn><Btn small tone="ghost" onClick={() => setEdit({ id: j.id, who: j.who ?? "", number: j.number, kit: j.kit, j })}>Ändern</Btn><Btn small tone="ghost" onClick={() => g.go(`matchday?id=${j.game.id}`)}>Zum Spiel</Btn></div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3"><Stat label="Trikots" value={l.length} /><Stat label="Getauscht" value={l.filter((x) => x.kind === "swap").length} /><Stat label="Ausgegeben" value={money(d.spent)} /><Btn tone="main" className="ml-auto" onClick={() => setMore("")}><Plus size={16} />Trikot dazuholen</Btn></div>
      </>}
      {more != null && <AddShirt d={d} only={more || null} onClose={added} />}
      {edit && <Modal title="Trikot ändern" onClose={() => setEdit(null)}><form onSubmit={async (e) => { e.preventDefault(); if (await g.run("jersey.label", { id: edit.id, who: edit.who.trim() || null, number: edit.number, kit: edit.kit }, { ok: "Gespeichert." })) setEdit(null); }}><div className="mb-4"><KitPick kits={edit.j.kits} value={edit.kit} onChange={(k) => setEdit({ ...edit, kit: k })} base={{ team: edit.j.team, who: edit.who, number: edit.number }} /></div><div className="grid grid-cols-[1fr_7rem] gap-3"><Field label="Name hinten drauf" hint="Von wem ist das Trikot?"><input className="field" maxLength={60} value={edit.who} onChange={(e) => setEdit({ ...edit, who: e.target.value })} /></Field><Field label="Nummer"><Num value={edit.number} onChange={(n) => setEdit({ ...edit, number: n })} min={1} max={99} /></Field></div><div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setEdit(null)}>Abbrechen</Btn><Btn type="submit" tone="main" disabled={g.busy}>Speichern</Btn></div></form></Modal>}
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
