import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Heart, ImageOff, ImagePlus, Trash2, X } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { pictures, status } from "../../web/backend.ts";
import { shrink } from "../../web/pictures.ts";
import { useGame, useToast, type Any } from "../api.tsx";
import { Trend } from "../charts.tsx";
import { Ask, Avatar, Btn, Chip, Crest, cx, Empty, Modal, num, Seg, Sel, Stat } from "../ui.tsx";

type Draft = { blob: Blob; w: number; h: number; url: string };
const usePictures = () => useSyncExternalStore(status.subscribe, () => pictures);
const MAX = 4;

function Photo({ p, alt, onOpen, className }: { p: Any; alt: string; onOpen?: () => void; className?: string }) {
  const lib = usePictures(), [src, setSrc] = useState<string | null>(null), [gone, setGone] = useState(false);
  useEffect(() => { let live = true; setGone(false); lib?.url(p.id).then((u) => { if (live) { if (u) setSrc(u); else setGone(true); } }).catch(() => live && setGone(true)); return () => { live = false; }; }, [lib, p.id]);
  if (gone) return <div className={cx("grid min-h-28 place-items-center bg-raised p-4 text-center text-[13px] text-mute", className)}><span><ImageOff className="mx-auto mb-1" size={20} />Bild nicht mehr vorhanden</span></div>;
  const img = <img src={src ?? undefined} alt={alt} width={p.w} height={p.h} loading="lazy" onError={() => src && setGone(true)} className={onOpen ? "size-full object-cover" : "mx-auto h-auto max-h-[76dvh] w-auto max-w-full"} />;
  return onOpen ? <button type="button" aria-label="Bild vergrößern" onClick={onOpen} className={cx("block overflow-hidden bg-raised", className)}>{img}</button> : img;
}
function Gallery({ post }: { post: Any }) {
  const l: Any[] = post.pictures ?? [], [open, setOpen] = useState<number | null>(null); if (!l.length) return null;
  const alt = (i: number) => `Bild ${l.length > 1 ? `${i + 1} von ${l.length} ` : ""}von ${post.author}${post.text ? `: ${post.text.slice(0, 80)}` : ""}`;
  return <><div className={cx("mt-3 grid gap-1 overflow-hidden rounded-lg", l.length > 1 && "grid-cols-2")}>{l.map((p, i) => <Photo key={p.id} p={p} alt={alt(i)} onOpen={() => setOpen(i)} className={l.length === 1 ? "max-h-[520px]" : l.length === 3 && i === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"} />)}</div>
    {open != null && <Modal wide title={`${post.author}, ${fmtDate(post.date)}`} onClose={() => setOpen(null)}><Photo key={l[open]!.id} p={l[open]!} alt={alt(open)} />{l.length > 1 && <div className="mt-4 flex items-center justify-center gap-3"><Btn small onClick={() => setOpen((open + l.length - 1) % l.length)}>Vorheriges</Btn><span className="num text-mute">{open + 1} / {l.length}</span><Btn small onClick={() => setOpen((open + 1) % l.length)}>Nächstes</Btn></div>}</Modal>}</>;
}
/** Grafiken der Vereins- und Fußballseiten: selbst gezeichnet, keine echten Wappen oder Fotos. */
function Card({ c }: { c: Any }) {
  if (c.t === "player") return <div className="relative mt-3 overflow-hidden rounded-lg bg-[#0d1115] px-5 py-5 text-white" style={{ backgroundImage: `linear-gradient(115deg, transparent 66%, ${c.color1} 66% 86%, ${c.color2} 86%)` }}><div className="max-w-[62%]"><div className="num wide text-6xl leading-none font-extrabold">{c.big}</div><div className="mt-1 text-[13px] font-bold tracking-wide">{c.label}</div><div className="wide mt-4 text-xl leading-tight font-extrabold break-words">{c.name}</div><div className="num mt-1 text-[13px] text-white/75">{c.sub}</div></div></div>;
  const side = (x: Any) => <div className="min-w-0 flex-1 text-center"><div className="flex justify-center"><Crest c={x} size={52} /></div><div className="mt-2 text-[13.5px] leading-tight font-semibold break-words">{x.name}</div></div>;
  return <div className="mt-3 overflow-hidden rounded-lg bg-[#0d1115] text-white"><div className="flex h-1.5"><span className="flex-1" style={{ background: c.a.color1 }} /><span className="flex-1" style={{ background: c.b.color1 }} /></div><div className="flex items-center gap-2 px-3 py-5">{side(c.a)}<div className="num wide shrink-0 px-1 text-center text-4xl font-extrabold">{c.t === "next" ? <span className="text-xl text-white/70">vs</span> : `${c.x}:${c.y}`}</div>{side(c.b)}</div>{(c.comp || c.line) && <div className="num border-t border-white/10 px-4 py-2 text-center text-[13px] text-white/75">{[c.comp, c.line].filter(Boolean).join(" · ")}</div>}</div>;
}
const Face = ({ p, s = 38 }: { p: Any; s?: number }) => p.kind === "club" && p.short ? <span className="grid shrink-0 place-items-center" style={{ width: s, height: s }}><Crest c={p} size={s * 0.86} /></span> : p.kind === "media" ? <span aria-hidden className="num grid shrink-0 place-items-center rounded-full bg-white font-extrabold text-[#0d1115]" style={{ width: s, height: s, fontSize: s * 0.36 }}>{p.author === "433" ? "433" : p.author.split(" ").map((x: string) => x[0]).join("").slice(0, 3)}</span> : <Avatar name={p.author} size={s} />;

function Composer({ d }: { d: Any }) {
  const g = useGame(), toast = useToast(), lib = usePictures(), pick = useRef<HTMLInputElement>(null), [text, setText] = useState(""), [deal, setDeal] = useState(""), [pics, setPics] = useState<Draft[]>([]), [work, setWork] = useState(""), all = useRef<Draft[]>([]);
  all.current = pics; useEffect(() => () => all.current.forEach((x) => URL.revokeObjectURL(x.url)), []);
  const add = async (files: File[]) => {
    const l = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)), room = MAX - pics.length; if (!l.length) { if (files.length) toast("bad", "Das ist kein Bild."); return; }
    if (l.length > room) toast("info", `Höchstens ${MAX} Bilder je Beitrag.`);
    setWork("Bild wird vorbereitet …");
    for (const f of l.slice(0, room)) try { const s = await shrink(f), x = { ...s, url: URL.createObjectURL(s.blob) }; setPics((o) => [...o, x]); } catch (e) { toast("bad", (e as Error).message); }
    setWork("");
  };
  const drop = (x: Draft) => { URL.revokeObjectURL(x.url); setPics((o) => o.filter((y) => y !== x)); };
  const send = async () => {
    const up: Any[] = [], undo = () => up.forEach((x) => void lib?.remove(x.id).catch(() => {}));
    try { for (const [i, x] of pics.entries()) { setWork(`Lädt hoch … ${i + 1} von ${pics.length}`); up.push({ id: await lib!.add(x.blob), w: x.w, h: x.h }); } } catch (e) { undo(); setWork(""); return toast("bad", (e as Error).message); }
    const ok = await g.run("social.post", { text: text.trim(), deal_id: deal || null, pictures: up }, { ok: up.length ? "Bild gepostet." : "Beitrag veröffentlicht." }); setWork("");
    if (ok) { pics.forEach((x) => URL.revokeObjectURL(x.url)); setPics([]); setText(""); } else undo();
  };
  return <form className="mb-4 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(); }} onDragOver={(e) => lib && e.preventDefault()} onDrop={(e) => { if (lib) { e.preventDefault(); void add([...e.dataTransfer.files]); } }}>
    <textarea aria-label="Neuer Beitrag" className="field min-h-20" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const f = [...e.clipboardData.files]; if (lib && f.length) { e.preventDefault(); void add(f); } }} placeholder={pics.length ? "Bildunterschrift (kannst du auch weglassen)" : "Was möchtest du teilen?"} />
    {pics.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{pics.map((x, i) => <li key={x.url} className="relative"><img src={x.url} alt={`Vorschau ${i + 1}`} className="size-24 rounded-lg object-cover" /><button type="button" aria-label={`Bild ${i + 1} entfernen`} disabled={!!work} onClick={() => drop(x)} className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/75 text-white hover:bg-black"><X size={15} /></button></li>)}</ul>}
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2">{lib && <Btn disabled={!!work || pics.length >= MAX} onClick={() => pick.current?.click()} type="button"><ImagePlus size={17} />Bild</Btn>}{d.deals.length > 0 && <Sel aria-label="Werbepartner" className="!w-auto" value={deal} onChange={setDeal} placeholder="Persönlicher Beitrag" options={d.deals.map((x: Any) => [x.id, `Werbung für ${x.name}`] as [string, string])} />}<span role={work ? "status" : undefined} className="num text-[13px] text-mute">{work || `${text.length} / 500`}</span></div><Btn type="submit" tone="main" disabled={(text.trim().length < 2 && !pics.length) || !!work || g.busy}>Posten</Btn></div>
    <input ref={pick} type="file" hidden multiple accept="image/*" aria-label="Bilder für den Beitrag" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void add(f); }} />
  </form>;
}
type Show = "alle" | "welt" | "eigene";
export function Social({ d }: { d: Any }) {
  const g = useGame(), [n, setN] = useState(20), [reply, setReply] = useState<Record<string, string>>({}), [show, setShow] = useState<Show>("alle");
  const { all, kids } = useMemo(() => { const kids = new Map<string, Any[]>(), all: Any[] = []; for (const p of d.posts) if (p.parent_id) (kids.get(p.parent_id) ?? kids.set(p.parent_id, []).get(p.parent_id)!).unshift(p); else all.push(p); return { all, kids }; }, [d]);
  const own = all.filter((p) => p.own_post), roots = show === "eigene" ? own : show === "welt" ? all.filter((p) => p.kind === "club" || p.kind === "media") : all;
  return <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(240px,1fr)]"><div className="min-w-0">
    <Composer d={d} />
    <div className="mb-3"><Seg<Show> label="Beiträge" value={show} onChange={(x) => { setShow(x); setN(20); }} options={[["alle", "Für dich"], ["welt", "International"], ["eigene", "Eigene"]]} /></div>
    {!roots.length && <Empty>{show === "welt" ? "Hier posten Vereine und Fußballseiten aus aller Welt. Die ersten Beiträge kommen, sobald du einen Tag weitergehst oder ein Spiel einträgst." : "Noch keine Beiträge."}</Empty>}
    <ul className="space-y-3">{roots.slice(0, n).map((p: Any) => { const k = kids.get(p.id) ?? []; return <li key={p.id} className="rounded-lg border border-line p-4"><div className="flex items-center gap-3"><Face p={p} /><div className="min-w-0 flex-1"><span className="font-semibold">{p.author}</span> <span className="text-mute">@{p.handle}</span><div className="num text-[12.5px] text-mute">{fmtDate(p.date)}{p.deal_id && <span className="ml-2"><Chip>Anzeige</Chip></span>}</div></div>{!!p.own_post && <Ask small tone="ghost" bad title="Beitrag löschen?" text={p.pictures?.length ? "Der Beitrag verschwindet samt Kommentaren. Die Bilder werden endgültig gelöscht, auch die Zeitmaschine holt sie nicht zurück." : "Der Beitrag verschwindet samt Kommentaren."} action="Löschen" onYes={() => void g.run("social.delete", { id: p.id }, { ok: "Beitrag gelöscht." })}><Trash2 size={16} aria-label="Beitrag löschen" /></Ask>}</div>
      {p.text && <p className="mt-2 text-[15px] break-words whitespace-pre-line">{p.text}</p>}<Gallery post={p} />{p.card && <Card c={p.card} />}
      <div className="num mt-3 flex items-center gap-4 text-[13px] text-mute"><button aria-pressed={!!p.liked} aria-label="Gefällt mir" className={cx("flex items-center gap-1.5 hover:text-ink", p.liked && "text-bad")} onClick={() => g.run("social.like", { id: p.id }, { quiet: true })}><Heart size={15} fill={p.liked ? "currentColor" : "none"} />{num(p.likes)}</button><button className="hover:text-ink" onClick={() => setReply({ ...reply, [p.id]: reply[p.id] ?? "" })}>Kommentieren ({k.length})</button></div>
      {k.length > 0 && <ul className="mt-3 space-y-2.5 border-l-2 border-line pl-4">{k.map((c: Any) => <li key={c.id}><span className="font-semibold">{c.author}</span> <span className="text-soft">{c.text}</span> <button aria-label="Kommentar gefällt mir" className={cx("num ml-1 text-[12.5px]", c.liked ? "text-bad" : "text-mute hover:text-ink")} onClick={() => g.run("social.like", { id: c.id }, { quiet: true })}>♥ {num(c.likes)}</button></li>)}</ul>}
      {reply[p.id] !== undefined && <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const t = reply[p.id]!.trim(); if (t && (await g.run("social.reply", { id: p.id, text: t }, { quiet: true }))) setReply(({ [p.id]: _x, ...o }) => o); }}><input autoFocus aria-label="Kommentar" className="field" maxLength={300} value={reply[p.id]} onChange={(e) => setReply({ ...reply, [p.id]: e.target.value })} /><Btn type="submit">Senden</Btn></form>}</li>; })}</ul>{roots.length > n && <Btn className="mt-3" onClick={() => setN(n + 20)}>Mehr anzeigen</Btn>}</div>
    <div className="space-y-5"><div className="flex items-center gap-4"><Avatar name={d.me.name} size={64} /><div><div className="text-lg font-semibold">{d.me.name}</div><div className="text-mute">{g.shell.club?.name ?? "Vereinslos"}</div></div></div><div className="grid grid-cols-2 gap-4"><Stat label="Follower" value={num(d.followers)} /><Stat label="Eigene Beiträge" value={own.length} /></div><div><h3 className="mb-2 text-[15px]">Follower-Entwicklung</h3><Trend data={d.followersHistory} series={[{ key: "value", label: "Follower" }]} height={170} fmt={(v) => num(v)} /></div><p className="text-[13px] text-mute">Alle Accounts außer deinem sind simuliert. Vereine und Seiten wie 433 posten hier nicht wirklich.</p></div></div>;
}
