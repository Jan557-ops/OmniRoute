import { useMemo, useState } from "react";
import { Camera, HeartHandshake, MessageCircle, Plus, Sparkles } from "lucide-react";
import { POSITIONS, POSITION_GROUP } from "../../shared/constants.ts";
import { parseRoster, PLACE_LABEL, type Place } from "../../shared/roster.ts";
import { useGame, useRoute, useToast, useView, type Any } from "../api.tsx";
import { Ask, Avatar, Btn, Chip, cx, Empty, Field, Loading, Meter, Modal, NoClub, Num, PageHead, Panel, Sel, Seg, Tabs } from "../ui.tsx";

const PLACES: [Place, string][] = [["start", "Startelf"], ["bench", "Bank"], ["reserve", "Reserve"]];
const ROWS = [["LF", "MS", "ST", "RF"], ["LM", "ZOM", "RM"], ["ZM", "ZDM"], ["LV", "IV", "RV"], ["TW"]];
const ORDER = ["TW", "LV", "IV", "RV", "ZDM", "ZM", "LM", "RM", "ZOM", "LF", "RF", "MS", "ST"];
const bond = (p: Any) => (p.trust == null ? null : (p.trust + p.sympathy + p.respect + p.loyalty) / 4);
const tone = (v: number | null) => (v == null ? "bg-edge" : v >= 58 ? "bg-good" : v >= 42 ? "bg-lamp" : "bg-bad");
const word = (v: number | null) => (v == null ? "" : v >= 75 ? "eng verbunden" : v >= 58 ? "gutes Verhältnis" : v >= 42 ? "neutral" : v >= 25 ? "angespannt" : "zerrüttet");
const short = (n: string) => { const w = n.trim().split(/\s+/); return w.length > 1 ? w.slice(1).join(" ") : n; };
const byPos = (a: Any, b: Any) => ORDER.indexOf(a.position ?? "") - ORDER.indexOf(b.position ?? "") || (b.overall ?? 0) - (a.overall ?? 0);

function Card({ p, onClick }: { p: Any; onClick: () => void }) {
  const v = bond(p);
  return <button onClick={onClick} aria-label={`${p.name}, ${p.position ?? "ohne Position"}, Rating ${p.overall ?? "unbekannt"}`} className={cx("group relative w-[66px] shrink rounded-lg border bg-deep/90 px-1 pt-1.5 pb-1 text-center shadow-lg shadow-black/30 transition-transform hover:-translate-y-0.5 sm:w-[92px]", p.me ? "border-lamp" : "border-white/15 hover:border-white/40")}>
    <span className="flex items-baseline justify-center gap-1"><b className="num wide text-xl leading-none sm:text-2xl">{p.overall ?? "–"}</b><span className="text-[10.5px] font-semibold text-soft sm:text-[12px]">{p.position ?? "?"}</span></span>
    <span className="mt-1 block truncate text-[11px] leading-tight font-semibold sm:text-[13px]">{p.me ? "Du" : short(p.name)}</span>
    <span className={cx("mx-auto mt-1 block h-1 w-8 rounded-full", p.me ? "bg-lamp" : tone(v))} />
    {p.unread > 0 && <span className="absolute -top-1.5 -right-1.5 size-3.5 rounded-full border-2 border-panel bg-lamp" />}
  </button>;
}
function Pitch({ l, open }: { l: Any[]; open: (id: string) => void }) {
  const rows = ROWS.map((r, i) => { const m = l.filter((p) => r.includes(p.position) || (i === 2 && !p.position)), wing = (p: Any) => (/^L/.test(p.position ?? "") ? 0 : /^R/.test(p.position ?? "") ? 2 : 1); return m.sort((a, b) => wing(a) - wing(b)); });
  return <div className="relative overflow-hidden rounded-xl border border-line bg-[#1d5b3a]">
    <svg aria-hidden className="absolute inset-0 size-full" viewBox="0 0 100 120" preserveAspectRatio="none">{[0, 2, 4, 6].map((i) => <rect key={i} y={i * 17.2} width="100" height="17.2" fill="#fff" opacity=".045" />)}<g fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".5" vectorEffect="non-scaling-stroke"><rect x="3" y="3" width="94" height="114" /><path d="M3 42h94M25 117V99h50v18M38 117v-7h24v7" /><ellipse cx="50" cy="42" rx="14" ry="11" /></g></svg>
    <div className="relative flex min-h-[430px] flex-col justify-around gap-3 px-1.5 py-4 sm:min-h-[540px] sm:px-4">{rows.map((r, i) => r.length > 0 && <div key={i} className="flex items-center justify-evenly gap-1">{r.map((p) => <Card key={p.id} p={p} onClick={() => open(p.id)} />)}</div>)}{!l.length && <p className="mx-auto max-w-xs rounded-lg bg-black/40 px-4 py-3 text-center">Noch steht keiner in der Startelf. Tipp unten einen Spieler an und teil ihn ein.</p>}</div>
  </div>;
}
function List({ title, l, open, hint }: { title: string; l: Any[]; open: (id: string) => void; hint?: string }) {
  const g = useGame();
  return <Panel title={`${title} (${l.length})`}>{l.length ? <ul className="-mx-2 divide-y divide-line">{[...l].sort(byPos).map((p) => { const v = bond(p); return <li key={p.id} className="flex items-center gap-1"><button onClick={() => open(p.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-raised"><b className="num wide w-8 text-center text-xl">{p.overall ?? "–"}</b><span className="w-9 text-[12.5px] font-semibold text-mute">{p.position ?? "–"}</span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}{p.me && <span className="text-lamp"> (du)</span>}</span><span className="flex items-center gap-1.5 text-[12.5px] text-mute">{!p.me && <span className={cx("size-2 rounded-full", tone(v))} />}{p.me ? "" : word(v)}{p.shirt_number ? <span className="num">#{p.shirt_number}</span> : null}</span></span></button>{!p.me && <button aria-label={`${p.name} schreiben`} className="relative rounded-md p-2.5 text-mute hover:bg-raised hover:text-ink" onClick={() => g.go(`smartphone?p=${p.id}`)}><MessageCircle size={19} />{p.unread > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-lamp" />}</button>}</li>; })}</ul> : <p className="text-mute">{hint ?? "Noch keiner."}</p>}</Panel>;
}
function Player({ p, onClose, onEdit }: { p: Any; onClose: () => void; onEdit: () => void }) {
  const g = useGame();
  return <Modal title={<span className="flex items-center gap-3"><Avatar name={p.name} size={38} />{p.name}</span>} onClose={onClose}>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><span><b className="num wide text-4xl">{p.overall ?? "–"}</b><span className="ml-1.5 text-soft">Rating</span></span><span className="text-soft">{[p.position, p.shirt_number && `Nummer ${p.shirt_number}`, p.age && `${p.age} Jahre`, p.nationality].filter(Boolean).join(", ") || "Position noch offen"}</span>{!!p.fictional && !p.me && <Chip>erfundene Figur</Chip>}</div>
    {p.bio && <p className="mt-2 text-soft">{p.bio}</p>}
    <div className="mt-4"><Seg label="Platz in der Mannschaft" value={p.lineup ?? ""} onChange={(k) => g.run("team.place", { id: p.id, lineup: (k || null) as Place | null })} options={PLACES} /></div>
    {!p.me && <div className="mt-5 grid gap-4 sm:grid-cols-2"><Meter label="Vertrauen" value={p.trust} /><Meter label="Sympathie" value={p.sympathy} /><Meter label="Respekt" value={p.respect} /><Meter label="Loyalität" value={p.loyalty} /></div>}
    <div className="mt-5 flex flex-wrap gap-2">{p.me ? <Btn onClick={() => g.go("einstellungen")}>Eigenes Profil ändern</Btn> : <><Btn tone="main" onClick={() => g.go(`smartphone?p=${p.id}`)}><MessageCircle size={17} />Nachricht schreiben</Btn><Btn onClick={() => g.go(`beziehungen?p=${p.id}`)}><HeartHandshake size={17} />Verhältnis</Btn><Btn tone="ghost" onClick={onEdit}>Bearbeiten</Btn><Ask bad title={`${p.name} ist weg?`} text="Er verschwindet aus der Mannschaft und steht danach bei deinen früheren Weggefährten. Eure Geschichte und die Nachrichten bleiben." action="Aus der Mannschaft nehmen" onYes={async () => { if (await g.run("team.leave", { id: p.id }, { ok: `${p.name} ist nicht mehr im Team.` })) onClose(); }}>Nicht mehr im Team</Ask></>}</div>
  </Modal>;
}
function Edit({ p, onClose }: { p?: Any; onClose: () => void }) {
  const g = useGame(), toast = useToast(), [way, setWay] = useState<"einzeln" | "liste">(p ? "einzeln" : "liste"), [v, set] = useState<Any>({ name: p?.name ?? "", position: p?.position ?? "", overall: p?.overall ?? null, shirt_number: p?.shirt_number ?? null, lineup: p?.lineup ?? "" }), [text, setText] = useState(""), rows = useMemo(() => parseRoster(text).slice(0, 45), [text]), up = (x: Any) => set({ ...v, ...x });
  const one = async () => { if (await g.run("team.save", { ...(p ? { id: p.id } : {}), name: v.name.trim(), position: v.position || null, overall: v.overall, shirt_number: v.shirt_number, lineup: v.lineup || null }, { ok: p ? "Gespeichert." : `${v.name.trim()} ist in der Mannschaft.` })) { if (p) onClose(); else set({ ...v, name: "", overall: null, shirt_number: null }); } };
  const many = async () => { const r = await g.run("team.add", { rows }, { quiet: true }); if (r) { toast("ok", `${r.added} neu, ${r.updated} aktualisiert.`); onClose(); } };
  return <Modal title={p ? `${p.name} bearbeiten` : "Spieler hinzufügen"} onClose={onClose}>
    {!p && <Tabs value={way} onChange={setWay} tabs={[["liste", "Mehrere als Liste"], ["einzeln", "Einzeln"]]} />}
    {way === "einzeln" ? <form onSubmit={(e) => { e.preventDefault(); one(); }}><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Field label="Name" className="col-span-2 sm:col-span-4"><input className="field" maxLength={80} value={v.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="Position"><Sel value={v.position} onChange={(x) => up({ position: x })} placeholder="–" options={[...POSITIONS]} /></Field><Field label="Rating"><Num value={v.overall} onChange={(x) => up({ overall: x })} min={30} max={99} /></Field><Field label="Nummer"><Num value={v.shirt_number} onChange={(x) => up({ shirt_number: x })} min={1} max={99} /></Field><Field label="Platz"><Sel value={v.lineup} onChange={(x) => up({ lineup: x })} placeholder="Offen" options={PLACES} /></Field></div><div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>{p ? "Abbrechen" : "Fertig"}</Btn><Btn type="submit" tone="main" disabled={g.busy || v.name.trim().length < 2}>Speichern</Btn></div></form>
      : <><p className="mb-2 text-soft">Pro Zeile ein Spieler mit Position und Rating. Überschriften wie Startelf, Bank und Reserve teilen gleich mit ein. Wer schon da ist, wird nur aktualisiert.</p><textarea aria-label="Spielerliste" className="field min-h-44 font-mono text-[14px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Startelf\nMax Beispiel TW 84\nTom Muster IV 82 #5\nBank\nPaul Probe ZM 79"} />
        {rows.length > 0 && <ul className="num mt-3 max-h-52 divide-y divide-line overflow-y-auto rounded-lg border border-line px-3">{rows.map((r, i) => <li key={i} className="flex gap-3 py-1.5"><b className="w-7">{r.overall ?? "–"}</b><span className="w-9 text-mute">{r.position ?? "–"}</span><span className="min-w-0 flex-1 truncate">{r.name}{r.shirt_number ? ` #${r.shirt_number}` : ""}</span><span className="text-mute">{r.lineup ? PLACE_LABEL[r.lineup] : "offen"}</span></li>)}</ul>}
        <div className="mt-4 flex flex-wrap justify-between gap-2"><Btn onClick={() => g.go("sync?k=foto&was=squad")}><Camera size={16} />Kader abfotografieren</Btn><Btn tone="main" disabled={!rows.length || g.busy} onClick={many}>{rows.length ? `${rows.length} übernehmen` : "Übernehmen"}</Btn></div></>}
  </Modal>;
}
export function Team() {
  const g = useGame(), d = useView("team"), r = useRoute(), sel = r.query.get("p"), [edit, setEdit] = useState<Any>(null), open = (id: string) => g.go(`mannschaft?p=${id}`), close = () => g.go("mannschaft");
  if (!d) return <Loading />;
  if (d.none) return <><PageHead title="Mannschaft" /><NoClub /></>;
  const at = (k: Place | null) => d.players.filter((p: Any) => (p.lineup ?? null) === k), start = at("start"), rated = d.players.filter((p: Any) => p.overall), avg = (l: Any[]) => { const x = l.filter((p) => p.overall); return x.length ? Math.round(x.reduce((s, p) => s + p.overall, 0) / x.length) : null; }, p = d.players.find((x: Any) => x.id === sel), rest = at(null), sortable = d.players.filter((x: Any) => x.overall && x.position && POSITION_GROUP[x.position]).length >= 11;
  return <>
    <PageHead title="Mannschaft" text={<>{d.club?.name}, {d.players.length} Spieler{avg(start) ? `, Startelf im Schnitt ${avg(start)}` : ""}. Tipp einen Spieler an, dann siehst du euer Verhältnis oder schreibst ihm.</>}><Btn tone="main" onClick={() => setEdit({})}><Plus size={17} />Spieler hinzufügen</Btn><Btn onClick={() => g.go("sync?k=foto&was=squad")}><Camera size={17} />Abfotografieren</Btn>{sortable && <Ask title="Nach Rating einteilen?" text="Die Besten kommen in ein 4-3-3, neun auf die Bank, der Rest in die Reserve. Deine bisherige Einteilung wird überschrieben." action="Einteilen" onYes={() => g.run("team.sort", {}, { ok: "Eingeteilt." })}><Sparkles size={16} />Nach Rating einteilen</Ask>}</PageHead>
    {d.players.length < 11 && <div className="mb-4 rounded-xl border border-lamp/40 bg-lamp/8 px-4 py-3"><b>Da fehlen noch welche.</b><span className="block text-soft">Ich kenne nur die Spieler, die du eingetragen hast{rated.length < d.players.length ? ", und nicht von allen das Rating" : ""}. Am schnellsten geht es, wenn du den Kader in EA FC abfotografierst.</span></div>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
      <section><h2 className="mb-2 text-lg">Startelf ({start.length})</h2><Pitch l={start} open={open} /></section>
      <div className="space-y-4">{rest.length > 0 && <List title="Noch nicht eingeteilt" l={rest} open={open} />}<List title="Bank" l={at("bench")} open={open} /><List title="Reserve" l={at("reserve")} open={open} />{d.coach && <button className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-left hover:bg-raised" onClick={() => g.go(`beziehungen?p=${d.coach.id}`)}><Avatar name={d.coach.name} size={36} /><span><span className="block font-semibold">{d.coach.name}</span><span className="text-[13px] text-mute">Trainer</span></span></button>}</div>
    </div>
    {!d.players.length && <Empty>Noch keiner da.</Empty>}
    {p && !edit && <Player p={p} onClose={close} onEdit={() => setEdit(p)} />}
    {edit && <Edit p={edit.id ? edit : undefined} onClose={() => setEdit(null)} />}
  </>;
}
