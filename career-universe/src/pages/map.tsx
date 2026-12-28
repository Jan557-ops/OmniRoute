import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Beer, BriefcaseBusiness, Building2, Flag, Goal, Heart, House, Hotel, KeyRound, LocateFixed, MapPin, Minus, Pencil, Plane, PlaneTakeoff, Plus, Search, ShoppingBag, Users, Utensils, X } from "lucide-react";
import { GROUNDS, REGIONS, TOWNS } from "../../server/data/atlas.ts";
import type { PlaceKind } from "../../server/engine/places.ts";
import { siteOf } from "../../server/data/web.ts";
import { diffDays, fmtDate } from "../../shared/dates.ts";
import { api, useGame, useRoute, useView, type Any } from "../api.tsx";
import { type Box, DETAIL, km, loadRegion, loadWorld, MAXZ, MINZ, mx, my, paint, type Region, regionOf, settle, toLat, toLon, type View } from "../atlas.ts";
import { Ask, Btn, cx, Empty, Field, Loading, Modal, money, num, Seg, Sel } from "../ui.tsx";
import { Planner } from "./planner.tsx";
import { StopCard, TONE, toneOf, Trips } from "./trips.tsx";

type Kind = PlaceKind | "stadt" | "zuhaben" | keyof typeof TONE;
const LOOK: Record<Kind, [icon: typeof House, color: string, label: string]> = {
  wohnung: [House, "#f6c85f", "Zuhause"], familie: [Heart, "#f58aa8", "Familie"], freunde: [Users, "#8ec5ff", "Freunde"], arbeit: [BriefcaseBusiness, "#c3a6ff", "Arbeit"], verein: [Flag, "#eef2f5", "Verein"],
  essen: [Utensils, "#ffab66", "Essen"], ausgehen: [Beer, "#5fd0c5", "Ausgehen"], shoppen: [ShoppingBag, "#e79bf0", "Shoppen"], hotel: [Hotel, "#7fb4ff", "Hotel"], reise: [Plane, "#7fb4ff", "Reiseziel"],
  immobilie: [Building2, "#f6c85f", "Dein Eigentum"], zuhaben: [KeyRound, "#a3d977", "Zu haben"], flughafen: [PlaneTakeoff, "#b4c0cb", "Flughafen"], eigen: [MapPin, "#f07167", "Eigener Ort"], stadt: [MapPin, "#f6c85f", "Stadt"],
  heim: [House, TONE.heim, "Heimstadion"], spiel: [Goal, TONE.spiel, "Hier gespielt"], kommt: [Goal, TONE.kommt, "Kommt noch"],
};
interface Mark { id: string; kind: Kind; name: string; lat: number; lon: number; rank: number; note?: string; pin?: Any; dest?: Any; stay?: Any; offer?: Any; stop?: Any; count?: number; small?: boolean }
const LAYERS: [string, string, Kind[]][] = [["meine", "Meine Orte", ["wohnung", "familie", "freunde", "arbeit", "verein", "immobilie", "flughafen", "eigen"]], ["essen", "Essen", ["essen"]], ["ausgehen", "Ausgehen & Shoppen", ["ausgehen", "shoppen"]], ["hotels", "Hotels & Reiseziele", ["hotel", "reise"]], ["zuhaben", "Wohnungen zu haben", ["zuhaben"]]];
const CITY_Z = 12.2, RANK: Partial<Record<Kind, number>> = { wohnung: 0, eigen: 1, familie: 1, arbeit: 1, verein: 2, freunde: 2, immobilie: 2, flughafen: 3 };
/** Ungefähre Strecke auf der Straße und wie man sie zurücklegt. */
function way(a: { lat: number; lon: number }, b: { lat: number; lon: number }): string {
  const d = km(a, b) * 1.3, t = (h: number) => (h < 1 ? `${Math.max(2, Math.round((h * 60) / 5) * 5)} Min.` : `${num(h, h < 9.5 ? 1 : 0)} Std.`);
  return d < 0.15 ? "" : d < 1.6 ? `${Math.round(d * 10) * 100} m, ${Math.max(2, Math.round(d * 13))} Min. zu Fuß` : d < 700 ? `${num(d)} km, etwa ${t(d < 25 ? d / 27 + 0.05 : 0.9 + (d - 25) / 95)} mit dem Auto` : `${num(km(a, b))} km, etwa ${t(km(a, b) / 800 + 0.6)} Flug`;
}
const span = (a: string, b: string) => `${fmtDate(a).slice(0, 6)} bis ${fmtDate(b)}`;

/* ───────── Leinwand mit Pins ───────── */
interface Handle { fly: (lat: number, lon: number, z: number) => void; zoom: (d: number) => void; view: () => View }
const clampView = (v: View, H: number): View => { const z = Math.max(MINZ, Math.min(MAXZ, v.z)), half = H / 2 / (256 * 2 ** z); return { z, x: Math.max(0, Math.min(1, v.x)), y: half >= 0.5 ? 0.5 : Math.max(half, Math.min(1 - half, v.y)) }; };
let last: View | null = null; // Beim Wiederkommen liegt die Karte da, wo man sie verlassen hat.
interface Leg { a: [number, number]; b: [number, number]; been: boolean }
/** Flugbögen von Stadion zu Stadion. Gestrichelt ist, was noch kommt. */
function arcs(c: CanvasRenderingContext2D, legs: Leg[], sx: (lon: number) => number, sy: (lat: number) => number, W: number, H: number) {
  c.lineWidth = 1.5; for (const l of legs) { const x = sx(l.a[1]), y = sy(l.a[0]), u = sx(l.b[1]), v = sy(l.b[0]), far = Math.hypot(u - x, v - y); if (far < 14 || Math.max(x, u) < 0 || Math.min(x, u) > W || Math.min(y, v) - far * 0.2 > H || Math.max(y, v) < 0) continue; c.strokeStyle = l.been ? TONE.spiel : TONE.kommt; c.globalAlpha = l.been ? 0.55 : 0.7; c.setLineDash(l.been ? [] : [5, 5]); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + u) / 2, (y + v) / 2 - far * 0.2, u, v); c.stroke(); }
  c.setLineDash([]); c.globalAlpha = 1;
}
function Canvas({ marks, legs, sel, placing, onPick, onTap, onView, handle, start }: { marks: Mark[]; legs: Leg[]; sel: string; placing: boolean; onPick: (m: Mark) => void; onTap: (lat: number, lon: number) => void; onView: (z: number, near: string[]) => void; handle: RefObject<Handle | null>; start: View }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), view = useRef<View>(last ?? start), pins = useRef(new Map<string, HTMLButtonElement>()), frame = useRef(0), anim = useRef(0), props = useRef({ marks, legs, sel, onView }), told = useRef(""), widths = useRef(new Map<string, number>());
  props.current = { marks, legs, sel, onView };
  const draw = useCallback(() => {
    frame.current = 0; const el = box.current, c = cv.current?.getContext("2d"); if (!el || !c || !cv.current) return; const W = el.clientWidth, H = el.clientHeight, ratio = Math.min(2, devicePixelRatio || 1); if (!W) return;
    if (cv.current.width !== Math.round(W * ratio) || cv.current.height !== Math.round(H * ratio)) { cv.current.width = Math.round(W * ratio); cv.current.height = Math.round(H * ratio); }
    const v = (view.current = clampView(view.current, H)), size = 256 * 2 ** v.z, sx = (lon: number) => (mx(lon) - v.x) * size + W / 2, sy = (lat: number) => (my(lat) - v.y) * size + H / 2; last = v;
    const near = v.z < DETAIL ? [] : Object.entries(REGIONS).filter(([, [, , , w, s, e, n]]) => sx(e) > 0 && sx(w) < W && sy(s) > 0 && sy(n) < H).map(([id]) => id), key = `${Math.round(v.z * 4)}|${near}`; if (key !== told.current) { told.current = key; props.current.onView(v.z, near); }
    // Pins zuerst: Der wichtigere behält Bild und Namen, was darunter läge, schrumpft auf einen Punkt.
    const taken: Box[] = [], hit = (b: Box) => taken.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    for (const m of [...props.current.marks].sort((a, b) => +(b.id === props.current.sel) - +(a.id === props.current.sel) || a.rank - b.rank)) {
      const b = pins.current.get(m.id); if (!b) continue; const x = sx(m.lon), y = sy(m.lat), out = x < -40 || y < -20 || x > W + 40 || y > H + 50; b.style.display = out ? "none" : ""; if (out) continue; b.style.transform = `translate(${x}px, ${y}px)`;
      const head = { x: x - 15, y: y - 38, w: 30, h: 38 }, dot = m.id !== props.current.sel && (!!m.small || hit(head)); if (!dot) taken.push(head); else taken.push({ x: x - 5, y: y - 5, w: 10, h: 10 });
      let w = widths.current.get(m.name); if (!w) { c.font = '600 12.5px "Archivo Variable", system-ui, sans-serif'; widths.current.set(m.name, (w = c.measureText(m.name).width + 8)); } const label = { x: x - w / 2, y: y + (dot ? 6 : 2), w, h: 17 }, show = !hit({ ...label, y: label.y + 1 }) && (!dot || v.z > 3.2); if (show) taken.push(label);
      b.dataset.dot = dot ? "1" : ""; b.dataset.label = show ? "1" : "";
    }
    paint(c, W, H, ratio, v, near.map(regionOf).filter((r): r is Region => !!r), taken); arcs(c, props.current.legs, sx, sy, W, H);
  }, []);
  const redraw = useCallback(() => { if (!frame.current) frame.current = requestAnimationFrame(draw); }, [draw]);
  useLayoutEffect(() => { draw(); }, [marks, legs, sel, draw]);
  useEffect(() => { const o = new ResizeObserver(redraw); o.observe(box.current!); loadWorld().then(redraw, () => {}); document.fonts?.ready.then(() => { widths.current.clear(); redraw(); }); return () => { o.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; cancelAnimationFrame(anim.current); }; }, [redraw]);
  const zoomAt = useCallback((d: number, px?: number, py?: number) => { const el = box.current!, W = el.clientWidth, H = el.clientHeight, v = view.current, z = Math.max(MINZ, Math.min(MAXZ, v.z + d)), a = 256 * 2 ** v.z, b = 256 * 2 ** z, ox = (px ?? W / 2) - W / 2, oy = (py ?? H / 2) - H / 2; view.current = { z, x: v.x + ox / a - ox / b, y: v.y + oy / a - oy / b }; redraw(); }, [redraw]);
  useEffect(() => {
    handle.current = {
      view: () => view.current, zoom: (d) => { cancelAnimationFrame(anim.current); let left = d; const step = () => { const k = Math.abs(left) < 0.06 ? left : left * 0.28; left -= k; zoomAt(k); if (left) anim.current = requestAnimationFrame(step); }; step(); },
      fly: (lat, lon, z) => {
        cancelAnimationFrame(anim.current); const a = view.current, b = { x: mx(lon), y: my(lat), z }, far = Math.hypot(a.x - b.x, a.y - b.y); if (matchMedia("(prefers-reduced-motion: reduce)").matches || !far) { view.current = b; return redraw(); }
        // Weite Wege gehen über den Blick von oben: erst raus, dann rüber, dann wieder rein.
        const top = Math.min(a.z, b.z, Math.max(MINZ, Math.log2(1.6 / far))), t0 = performance.now(), ms = Math.min(1500, 500 + 230 * (a.z + b.z - 2 * top)), ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
        const step = (now: number) => { const t = Math.min(1, (now - t0) / ms), e = ease(t), dip = 4 * e * (1 - e), base = a.z + (b.z - a.z) * e, mid = (a.z + b.z) / 2, zz = base + (top - mid) * dip, p = top < Math.min(a.z, b.z) ? ease(Math.max(0, Math.min(1, (t - 0.2) / 0.6))) : e; view.current = t === 1 ? b : { z: Math.min(zz, MAXZ), x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }; redraw(); if (t < 1) anim.current = requestAnimationFrame(step); };
        anim.current = requestAnimationFrame(step);
      },
    };
  }, [handle, redraw, zoomAt]);
  // Ziehen, Kneifen, Mausrad. Tippen zählt nur, wenn der Finger stehen geblieben ist.
  const touch = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), at = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  useEffect(() => { const el = box.current!, f = (e: WheelEvent) => { e.preventDefault(); cancelAnimationFrame(anim.current); const p = at(e); zoomAt(Math.max(-0.7, Math.min(0.7, -e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.012 : 0.0028))), p.x, p.y); }; el.addEventListener("wheel", f, { passive: false }); return () => el.removeEventListener("wheel", f); }, [zoomAt]);
  const down = (e: React.PointerEvent) => { if (e.button) return; cancelAnimationFrame(anim.current); if (!touch.current.size) moved.current = 0; touch.current.set(e.pointerId, at(e)); };
  const move = (e: React.PointerEvent) => {
    const old = touch.current.get(e.pointerId); if (!old) return; const now = at(e), other = [...touch.current].find(([id]) => id !== e.pointerId)?.[1], v = view.current, size = 256 * 2 ** v.z;
    moved.current += Math.hypot(now.x - old.x, now.y - old.y); if (moved.current > 5 && !box.current!.hasPointerCapture(e.pointerId)) box.current!.setPointerCapture(e.pointerId); touch.current.set(e.pointerId, now);
    const dx = (now.x - old.x) / (other ? 2 : 1), dy = (now.y - old.y) / (other ? 2 : 1); view.current = { ...v, x: v.x - dx / size, y: v.y - dy / size };
    if (other) { const a = Math.hypot(old.x - other.x, old.y - other.y), b = Math.hypot(now.x - other.x, now.y - other.y); if (a > 10 && b > 10) zoomAt(Math.log2(b / a), (now.x + other.x) / 2, (now.y + other.y) / 2); } redraw();
  };
  const up = (e: React.PointerEvent) => { const one = touch.current.size === 1 && touch.current.has(e.pointerId); touch.current.delete(e.pointerId); if (!one || e.type !== "pointerup" || moved.current > 5 || (e.target as HTMLElement).closest("button")) return; const p = at(e), el = box.current!, v = view.current, size = 256 * 2 ** v.z; onTap(toLat(v.y + (p.y - el.clientHeight / 2) / size), toLon(v.x + (p.x - el.clientWidth / 2) / size)); };
  const keys = (e: React.KeyboardEvent) => { if (e.target !== box.current) return; const s = 90 / (256 * 2 ** view.current.z), k: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }; if (k[e.key]) { view.current = { ...view.current, x: view.current.x + k[e.key]![0], y: view.current.y + k[e.key]![1] }; redraw(); } else if (e.key === "+" || e.key === "-") zoomAt(e.key === "+" ? 0.7 : -0.7); else if (e.key === "Enter" && placing) onTap(toLat(view.current.y), toLon(view.current.x)); else return; e.preventDefault(); };
  return <div ref={box} tabIndex={0} role="application" aria-label="Karte. Pfeiltasten verschieben, Plus und Minus zoomen." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={(e) => { const p = at(e); if (!placing && !(e.target as HTMLElement).closest("button")) zoomAt(1, p.x, p.y); }} onKeyDown={keys} className={cx("absolute inset-0 touch-none overflow-hidden select-none", placing ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")}>
    <canvas ref={cv} className="absolute inset-0 size-full" />
    {marks.map((m) => { const [Icon, color] = LOOK[m.kind]; return <button key={m.id} type="button" ref={(e) => { if (e) pins.current.set(m.id, e); else pins.current.delete(m.id); }} aria-label={m.name} aria-pressed={m.id === sel} onClick={() => { if (moved.current <= 5) onPick(m); }} className="group absolute -top-[38px] -left-[15px] h-[38px] w-[30px] focus-visible:outline-none data-[dot=1]:-top-[11px] data-[dot=1]:-left-[11px] data-[dot=1]:size-[22px]" style={{ zIndex: m.id === sel ? 20 : 10 - m.rank }}><span className="absolute top-[38px] left-[15px] block size-0 group-data-[dot=1]:top-[11px] group-data-[dot=1]:left-[11px]">
      <span className="absolute -top-[38px] -left-[15px] block h-[38px] w-[30px] group-data-[dot=1]:hidden"><svg viewBox="0 0 30 38" className="absolute inset-0 drop-shadow-[0_2px_3px_rgba(0,0,0,.55)] group-focus-visible:brightness-125" aria-hidden><path d="M15 37C15 37 28 23.500 28 14.500A13 13 0 0 0 2 14.500C2 23.500 15 37 15 37Z" fill={m.id === sel ? "#fff" : color} stroke="#12181f" strokeWidth="1.500" /></svg>{m.count ? <span className="num absolute inset-x-0 top-[5px] text-center text-[13px] font-bold text-[#14181d]">{m.count}</span> : <Icon size={15} strokeWidth={2.3} className="absolute top-[7px] left-[7.5px] text-[#14181d]" />}</span>
      <span className="absolute -top-[11px] -left-[11px] hidden size-[22px] place-items-center group-data-[dot=1]:grid"><span className="size-[10px] rounded-full border-[1.500px] border-[#12181f]" style={{ background: color }} /></span>
      <span className="pointer-events-none absolute top-0.5 left-0 hidden -translate-x-1/2 text-[12.5px] leading-[17px] font-semibold whitespace-nowrap text-ink [text-shadow:0_0_3px_#12181f,0_0_3px_#12181f,0_1px_2px_#12181f] group-data-[dot=1]:top-1.5 group-data-[label=1]:block">{m.name}</span>
    </span></button>; })}
  </div>;
}

/* ───────── Suche ───────── */
interface Hit { id: string; name: string; sub: string; lat: number; lon: number; z: number; mark?: string }
const fold = (s: string) => s.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
let towns: [string, string, number, number][] | null = null;
function find(q: string, marks: Mark[], dests: Any[]): Hit[] {
  const w = fold(q.trim()); if (w.length < 2) return []; towns ??= TOWNS.split("\n").map((l) => { const [n, a, b] = l.split("|"); return [n!, fold(n!), +a!, +b!]; });
  const out: Hit[] = [], score = (s: string) => { const f = fold(s); return f === w ? 0 : f.startsWith(w) ? 1 : f.includes(` ${w}`) || f.includes(`-${w}`) ? 2 : f.includes(w) ? 3 : 9; }, put = (s: number, h: Hit) => { if (s < 9) out.push({ ...h, s } as Any); };
  for (const m of marks) put(Math.min(score(m.name), score(LOOK[m.kind][2]) + 0.5, score(m.note ?? "") + 1.2), { id: m.id, name: m.name, sub: LOOK[m.kind][2], lat: m.lat, lon: m.lon, z: m.kind === "flughafen" ? 11 : 14.5, mark: m.id });
  for (const d of dests) put(Math.min(score(d.name) + 0.1, score(d.land) + 0.6), { id: `ziel:${d.id}`, name: d.name, sub: d.name === d.land ? "Reiseziel" : `Reiseziel, ${d.land}`, lat: d.lat, lon: d.lon, z: 10, mark: `ziel:${d.id}` });
  for (const [club, city, , lat, lon, stadium] of GROUNDS) if (stadium) put(Math.min(score(stadium), score(club)) + 0.7, { id: `st:${club}`, name: stadium, sub: `${club}${city ? `, ${city}` : ""}`, lat, lon, z: 14 });
  for (const [n, f, lat, lon] of towns) { const s = f === w ? 0.3 : f.startsWith(w) ? 1.4 : 9; put(s, { id: `o:${n}${lat}`, name: n, sub: "Ort", lat, lon, z: 11.4 }); }
  return (out as Any[]).sort((a, b) => a.s - b.s || a.name.length - b.name.length).slice(0, 8);
}

const NONE: Leg[] = [];
/* ───────── Seite ───────── */
export function MapPage() {
  const g = useGame(), d = useView("map"), t = useView("travel"), { query } = useRoute(), handle = useRef<Handle | null>(null), [z, setZ] = useState(12), [near, setNear] = useState<string[]>([]), [loaded, setLoaded] = useState(0), [bad, setBad] = useState(""), [sel, setSel] = useState(query.get("o") ?? ""), [off, setOff] = useState<Set<string>>(new Set(["zuhaben"])), [q, setQ] = useState(""), [placing, setPlacing] = useState<Any>(null), [edit, setEdit] = useState<Any>(null), panel = useRef<HTMLDivElement>(null), games = query.get("v") === "spiele", [season, setSeason] = useState("");
  const want = useMemo(() => { const base = d?.city?.region || d?.pins.find((p: Any) => p.key === "wohnung")?.region; return [...new Set([...(REGIONS[base] ? [base] : []), ...(d?.pins ?? []).filter((p: Any) => p.around && REGIONS[p.region]).map((p: Any) => p.region), ...near])] as string[]; }, [d, near]);
  useEffect(() => { for (const id of want) if (!regionOf(id)) loadRegion(id).then(() => { setBad(""); setLoaded((n) => n + 1); }, () => setBad(id)); }, [want]);
  useEffect(() => { loadWorld().catch(() => setBad("welt")); }, []);
  /** Wo jeder Pin wirklich liegt. Ausgedachte Orte warten, bis die Straßen der Stadt geladen sind. */
  const mine: Mark[] = useMemo(() => (d?.pins ?? []).map((p: Any) => { const r = p.around && regionOf(p.region), at = r ? settle(r, p, p.around, p.seed, !!p.dest) : p; return { id: p.key, kind: p.kind, name: p.name, note: p.note, lat: at.lat, lon: at.lon, rank: RANK[p.kind as Kind] ?? 4, pin: p }; }), [d, loaded]);
  const home = mine.find((m) => m.kind === "wohnung") ?? mine.find((m) => m.kind === "familie") ?? (d?.city as { lat: number; lon: number } | null) ?? null;
  const start = useMemo<View>(() => { const c = d?.city ?? d?.pins[0], r = REGIONS[d?.city?.region]; return r ? { x: mx(r[2]), y: my(r[1]), z: 11.4 } : c ? { x: mx(c.lon), y: my(c.lat), z: 11.4 } : { x: mx(10), y: my(48), z: 4 }; }, [!!d]);
  const hidden = (k: Kind) => LAYERS.some(([id, , kinds]) => off.has(id) && kinds.includes(k));
  const marks: Mark[] = useMemo(() => {
    if (!d) return []; const l: Mark[] = [], close = z >= DETAIL;
    if (games) return (t?.stops ?? []).filter((s: Any) => !season || s.home || s.games.some((x: Any) => x.season === season)).map((s: Any): Mark => { const kind = toneOf(season ? { ...s, home: s.home && s.games.some((x: Any) => x.season === season), games: s.games.filter((x: Any) => x.season === season) } : s), n = s.games.filter((x: Any) => !season || x.season === season).length; return { id: `spiel:${s.key}`, kind, name: close && s.stadium ? s.stadium : s.city, lat: s.lat, lon: s.lon, rank: kind === "heim" ? (s.km ? 1 : 0) : s.km > 1500 ? 2 : kind === "spiel" ? 3 : 4, stop: s, note: s.stadium ? `${s.stadium}, ${s.city}` : s.city, count: n }; }).filter((m: Mark) => !season || m.stop.games.some((x: Any) => x.season === season));
    // Von weit oben steht eine ganze Stadt für ihre Orte.
    if (close) for (const m of mine) { if (hidden(m.kind) || (z < 10.4 && (RANK[m.kind] ?? 4) > 1 && m.id !== sel)) continue; l.push({ ...m, small: z < 11.4 && (RANK[m.kind] ?? 4) > 2 }); }
    else if (!off.has("meine")) { const by = new Map<string, Mark[]>(); for (const m of mine) if (LAYERS[0]![2].includes(m.kind) && (m.kind !== "flughafen" || z > 5)) { const k = [...by.keys()].find((x) => km(by.get(x)![0]!, m) < 60) ?? m.id; by.set(k, [...(by.get(k) ?? []), m]); } for (const [k, x] of by) { const f = [...x].sort((a, b) => a.rank - b.rank)[0]!; l.push(x.length === 1 ? f : { id: `stadt:${k}`, kind: "stadt", name: x.some((m) => m.kind === "wohnung") ? "Zuhause" : x.some((m) => m.id === "eltern") ? "Heimat" : f.name, lat: f.lat, lon: f.lon, rank: 0, count: x.length }); } }
    if (!off.has("hotels")) for (const x of d.dests) {
      const trip = d.trips.find((t: Any) => t.dest === x.id) ?? d.plans.find((t: Any) => t.dest === x.id), city = d.city && km(d.city, x) < 40; if (city) continue; const id = `ziel:${x.id}`, r = regionOf(x.region), inside = close && near.includes(x.region) && z > 8.8;
      if (!inside) { l.push({ id, kind: "reise", name: x.name, lat: x.lat, lon: x.lon, rank: trip ? 1 : 5, dest: x, small: !trip && sel !== id }); continue; }
      if (r) for (const s of x.stays) { const at = settle(r, x, [0, x.kind === "stadt" ? 5 : 40], s.seed, x.kind === "strand"); l.push({ id: `hotel:${x.id}:${s.id}`, kind: "hotel", name: s.name, ...at, rank: d.trips.some((t: Any) => t.dest === x.id && t.stay?.id === s.id) ? 0 : 3, dest: x, stay: s }); }
    }
    if (!off.has("zuhaben") && close) { const c = d.city, r = c && regionOf(c.region); if (r && near.includes(c.region)) for (const p of d.market.filter((x: Any) => !x.dest)) l.push({ id: `angebot:${p.id}`, kind: "zuhaben", name: money(p.price), ...settle(r, { lat: r.f.c[0], lon: r.f.c[1] }, [Math.max(0, Math.min(p.km, 16) - 2), Math.min(p.km, 16) + 2], p.seed), rank: 4, offer: p }); }
    return l;
  }, [d, t, games, season, mine, z, off, near, sel, loaded]);
  const legs = useMemo<Leg[]>(() => { if (!games || !t) return NONE; if (!season) return t.legs; const at = new Set(t.stops.filter((s: Any) => s.games.some((x: Any) => x.season === season)).map((s: Any) => `${s.lat},${s.lon}`)); return t.legs.filter((l: Leg) => at.has(l.a.join()) && at.has(l.b.join())); }, [t, games, season]);
  const all = useMemo(() => [...mine, ...marks.filter((m) => !m.pin && m.kind !== "stadt" && m.kind !== "reise")], [mine, marks]), hits = useMemo(() => (d ? find(q, all, d.dests) : []), [q, all, d]);
  const show = (id: string, lat: number, lon: number, to: number) => { setSel(id); handle.current?.fly(lat, lon, to); if (matchMedia("(max-width: 1023px)").matches) scrollTo({ top: 0, behavior: "smooth" }); };
  const dest = (id: string) => { const x = d.dests.find((y: Any) => y.id === id); if (x) show(`ziel:${id}`, x.lat, x.lon, REGIONS[x.region] ? Math.max(9, Math.min(12, (innerWidth < 1024 ? 8.4 : 9) - Math.log2((REGIONS[x.region]![5] - REGIONS[x.region]![3])))) : 7); };
  // Aufruf von anderen Seiten: ?z=malediven zeigt ein Reiseziel, ?o=wohnung einen Ort.
  const aim = `${query.get("z") ?? ""}|${query.get("o") ?? ""}`; useEffect(() => { if (!d) return; const [x, o] = aim.split("|"); if (x) dest(x); else if (o) { const m = mine.find((y) => y.id === o); if (m) show(o, m.lat, m.lon, 14); } }, [aim, !!d]);
  const onView = useCallback((v: number, n: string[]) => { setZ(Math.round(v * 4) / 4); setNear((o) => (o.join() === n.join() ? o : n)); }, []);
  // Spiele zeigt man von oben: erst mal der ganze Kontinent.
  const was = useRef(false); useEffect(() => { if (games && t?.home) { setSel(""); handle.current?.fly(t.home.lat, t.home.lon, innerWidth < 1024 ? 3.7 : 4.4); } else if (was.current && !games) { setSel(""); if (d?.city) handle.current?.fly(d.city.lat, d.city.lon, 11.4); } was.current = games; }, [games, !!t, !!d]);
  if (!d) return <Loading />;
  const stop = (key: string) => { const s = t?.stops.find((x: Any) => x.key === key); if (s) show(`spiel:${key}`, s.lat, s.lon, Math.max(4.6, Math.min(9, 13 - Math.log2(Math.max(s.km, 20) / 6)))); };
  const pick = (m: Mark) => { if (placing) return; if (m.kind === "stadt") { const l = mine.filter((x) => km(x, m) < 60 && LAYERS[0]![2].includes(x.kind) && x.kind !== "flughafen"), wide = Math.max(...l.map((x) => km(x, l[0]!)), 4); handle.current?.fly(l.reduce((s, x) => s + x.lat, 0) / l.length, l.reduce((s, x) => s + x.lon, 0) / l.length, Math.max(10.4, Math.min(12.4, 15 - Math.log2(wide * 1.1)))); setSel(""); return; } if (m.kind === "reise") return dest(m.dest.id); setSel(m.id); };
  const tap = (lat: number, lon: number) => { if (!placing) return setSel(""); const p = placing; setPlacing(null); if (p === "neu") setEdit({ kind: "eigen", name: "", note: "", lat, lon }); else void g.run("place.save", { key: p.key, kind: p.kind, name: p.name, note: p.note, lat, lon }, { ok: `${p.name} liegt jetzt hier.` }); };
  const cur = marks.find((m) => m.id === sel) ?? mine.find((m) => m.id === sel) ?? (sel.startsWith("ziel:") ? (() => { const x = d.dests.find((y: Any) => `ziel:${y.id}` === sel); return x && ({ id: sel, kind: "reise", name: x.name, lat: x.lat, lon: x.lon, rank: 0, dest: x } as Mark); })() : null), go = (m: { id: string; lat: number; lon: number }, to = 14.5) => show(m.id, m.lat, m.lon, to);
  return <div className="lg:grid lg:h-[calc(100dvh-9.500rem)] lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-4">
    <h1 className="sr-only">Karte</h1>
    <section aria-label="Karte" className="relative h-[62dvh] min-h-[360px] overflow-hidden rounded-xl border border-edge bg-[#0f2231] lg:h-auto">
      <Canvas marks={marks} legs={legs} sel={sel} placing={!!placing} onPick={pick} onTap={tap} onView={onView} handle={handle} start={start} />
      <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-col gap-2">
        {placing ? <div role="status" className="pointer-events-auto flex items-center gap-3 rounded-lg border border-lamp bg-panel px-3.5 py-2.5 shadow-lg shadow-black/40"><span className="min-w-0 flex-1"><b>{placing === "neu" ? "Wo liegt der Ort?" : `Wohin mit „${placing.name}“?`}</b> <span className="text-soft">Tipp auf die Karte.</span></span><Btn small onClick={() => setPlacing(null)}>Abbrechen</Btn></div> : <>
          <div className="pointer-events-auto relative w-full max-w-md"><Search size={16} className="pointer-events-none absolute top-1/2 left-3 z-10 -translate-y-1/2 text-mute" /><input type="search" aria-label="Ort suchen" placeholder="Ort, Stadt oder Reiseziel suchen" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { const h = hits[0]; setQ(""); if (h.id.startsWith("ziel:")) dest(h.id.slice(5)); else show(h.mark ?? "", h.lat, h.lon, h.z); } if (e.key === "Escape") setQ(""); }} className="field !bg-panel !pl-9 shadow-lg shadow-black/40" />
            {q.trim().length > 1 && <ul aria-label="Treffer" className="absolute inset-x-0 top-full mt-1 max-h-[46dvh] overflow-y-auto rounded-lg border border-edge bg-panel py-1 shadow-xl shadow-black/50">{hits.map((h) => <li key={h.id}><button type="button" onClick={() => { setQ(""); if (h.id.startsWith("ziel:")) dest(h.id.slice(5)); else show(h.mark ?? "", h.lat, h.lon, h.z); }} className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left hover:bg-raised"><span className="truncate font-semibold">{h.name}</span><span className="shrink-0 text-[12.5px] text-mute">{h.sub}</span></button></li>)}{!hits.length && <li className="px-3 py-2 text-mute">Nichts gefunden.</li>}</ul>}</div>
          <div role="group" aria-label="Was die Karte zeigt" className="pointer-events-auto flex max-w-full gap-1.5 self-start overflow-x-auto pb-1"><div className="shrink-0 rounded-md whitespace-nowrap shadow shadow-black/40"><Seg label="Was willst du sehen?" value={games ? "spiele" : "orte"} onChange={(v) => g.go(v === "spiele" ? "karte?v=spiele" : "karte")} options={[["orte", "Orte"], ["spiele", "Spiele"]]} /></div>{games && t && [["", "Alle"], ...t.seasons.map((s: Any) => [s.label, s.label])].map(([id, label]) => <button key={id} type="button" aria-pressed={season === id} onClick={() => { setSeason(id!); setSel(""); }} className={cx("rounded-full border px-3 py-1 text-[12.5px] font-semibold whitespace-nowrap shadow shadow-black/40", season === id ? "border-edge bg-raised text-ink" : "border-line bg-panel/90 text-mute hover:text-ink")}>{label}</button>)}{!games && LAYERS.map(([id, label]) => <button key={id} type="button" aria-pressed={!off.has(id)} onClick={() => setOff((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; })} className={cx("rounded-full border px-3 py-1 text-[12.5px] font-semibold whitespace-nowrap shadow shadow-black/40", off.has(id) ? "border-line bg-panel/90 text-mute hover:text-ink" : "border-edge bg-raised text-ink")}>{label}</button>)}</div>
        </>}
      </div>
      <div className="absolute right-3 bottom-7 z-30 flex flex-col gap-2"><div className="flex flex-col overflow-hidden rounded-lg border border-edge bg-panel shadow-lg shadow-black/40">{([["Näher ran", Plus, 1], ["Weiter weg", Minus, -1]] as const).map(([l, I, n]) => <button key={l} type="button" aria-label={l} title={l} onClick={() => handle.current?.zoom(n)} className="grid size-10 place-items-center hover:bg-raised"><I size={18} /></button>)}</div>
        <button type="button" aria-label="Zu dir nach Hause" title="Zu dir nach Hause" disabled={!home} onClick={() => { if (games && t?.home) { setSel(""); return handle.current?.fly(t.home.lat, t.home.lon, innerWidth < 1024 ? 3.7 : 4.4); } const h = mine.find((m) => m.kind === "wohnung"); if (h) go(h, 13); else if (home) show("", home.lat, home.lon, 12); }} className="grid size-10 place-items-center rounded-lg border border-edge bg-panel shadow-lg shadow-black/40 enabled:hover:bg-raised disabled:opacity-40"><LocateFixed size={18} /></button>
        {!games && <button type="button" aria-label="Eigenen Ort eintragen" title="Eigenen Ort eintragen" onClick={() => { setPlacing("neu"); setSel(""); }} className="grid size-10 place-items-center rounded-lg border border-lamp bg-lamp text-[#14181d] shadow-lg shadow-black/40 hover:brightness-110"><MapPin size={18} /></button>}</div>
      <p className="absolute right-0 bottom-0 z-10 rounded-tl bg-[#12181f]/85 px-2 py-0.5 text-[11px] text-mute">© OpenStreetMap-Mitwirkende, Overture Maps Foundation, Natural Earth</p>
      {bad && <p role="alert" className="absolute bottom-8 left-3 z-30 rounded-lg border border-warn/50 bg-panel px-3 py-2 text-[13px]">Ein Kartenteil lädt gerade nicht. <button type="button" className="font-semibold text-lamp hover:underline" onClick={() => { setBad(""); (bad === "welt" ? loadWorld() : loadRegion(bad)).then(() => setLoaded((n) => n + 1), () => setBad(bad)); }}>Nochmal versuchen</button></p>}
    </section>
    <div ref={panel} className="mt-4 min-h-0 lg:mt-0 lg:overflow-y-auto">
      {cur?.stop ? <StopCard key={cur.id} s={cur.stop} d={t} way={t?.home ? way(t.home, cur) : ""} close={() => setSel("")} /> : games ? (t ? <Trips d={t} season={season} pick={stop} /> : <Loading />) : cur ? <Card key={cur.id} m={cur} d={d} home={home} mine={mine} close={() => setSel("")} go={go} dest={dest} move={() => { setPlacing(cur.pin); if (matchMedia("(max-width: 1023px)").matches) scrollTo({ top: 0, behavior: "smooth" }); }} edit={() => setEdit({ ...cur.pin, lat: undefined, lon: undefined })} hotel={(s) => { const m = marks.find((x) => x.id === s); setSel(s); if (m) handle.current?.fly(m.lat, m.lon, 12.6); }} />
        : <Places d={d} mine={mine} home={home} go={go} dest={dest} />}
    </div>
    {edit && <PlaceForm p={edit} onClose={() => setEdit(null)} onSaved={(k) => { setEdit(null); setSel(k); }} />}
  </div>;
}

function Row({ kind, name, sub, onClick }: { kind: Kind; name: string; sub?: string; onClick: () => void }) {
  const [Icon, color] = LOOK[kind];
  return <li><button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-raised"><span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: color }}><Icon size={15} strokeWidth={2.3} className="text-[#14181d]" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{name}</span>{sub && <span className="num block truncate text-[12.5px] text-mute">{sub}</span>}</span></button></li>;
}
/** Nichts ausgewählt: die eigenen Orte und wohin es als Nächstes geht. */
function Places({ d, mine, home, go, dest }: { d: Any; mine: Mark[]; home: Any; go: (m: Mark, z?: number) => void; dest: (id: string) => void }) {
  const g = useGame(), l = mine.filter((m) => LAYERS[0]![2].includes(m.kind)).sort((a, b) => a.rank - b.rank), soon = [...d.trips.map((t: Any) => ({ id: t.id, dest: t.dest, start: t.start, end: t.end, text: t.stay ? t.stay.name : "Noch kein Hotel" })), ...d.plans.map((p: Any) => ({ id: p.id, dest: p.dest, start: p.date, end: p.end, text: p.title }))].sort((a, b) => a.start.localeCompare(b.start)), name = (id: string) => d.dests.find((x: Any) => x.id === id)?.name;
  return <div className="space-y-5 rounded-xl border border-line bg-panel p-3">
    {soon.length > 0 && <section><h2 className="px-2 text-[15px]">Steht an</h2><ul className="mt-1">{soon.map((t) => <Row key={t.id} kind="reise" name={name(t.dest)} sub={`${span(t.start, t.end)}, ${t.text}`} onClick={() => dest(t.dest)} />)}</ul></section>}
    <section><h2 className="px-2 text-[15px]">Deine Orte</h2>{l.length ? <ul className="mt-1">{l.map((m) => <Row key={m.id} kind={m.kind} name={m.name} sub={[m.note, m.kind !== "wohnung" && home && km(home, m) > 25 ? `${num(km(home, m))} km weg` : ""].filter(Boolean).join(", ")} onClick={() => go(m, m.kind === "flughafen" ? 11 : undefined)} />)}</ul> : <p className="px-2 py-2 text-mute">Noch leer. Mit dem gelben Knopf auf der Karte trägst du einen Ort ein.</p>}</section>
    <section><h2 className="px-2 text-[15px]">Urlaub</h2><ul className="mt-1">{["malediven", "mallorca", "dubai", "bali"].filter((x) => !soon.some((s) => s.dest === x)).slice(0, 3).map((x) => { const y = d.dests.find((z: Any) => z.id === x); return <Row key={x} kind="reise" name={y.name} sub={`${y.stays.length} Unterkünfte ab ${money(Math.min(...y.stays.map((s: Any) => s.night)), true)} die Nacht`} onClick={() => dest(x)} />; })}</ul><p className="px-2 pt-1 text-[12.5px] text-mute">Alle {d.dests.length} Ziele findest du über die Suche oder wenn du rauszoomst.</p></section>
    <p className="border-t border-line px-2 pt-3 text-[12.5px] text-mute">Städte, Straßen und Stadien sind echt. Wohnungen, Lokale, Hotels und wo deine Leute wohnen, ist ausgedacht. Jeden Ort kannst du verschieben und umbenennen.{d.hidden > 0 && <> <button type="button" className="font-semibold text-lamp hover:underline" onClick={() => g.run("place.reset", {}, { ok: "Alle Orte sind wieder da." })}>{d.hidden === 1 ? "Einen ausgeblendeten Ort" : `${d.hidden} ausgeblendete Orte`} wieder zeigen</button></>}</p>
  </div>;
}

function Card({ m, d, home, mine, close, go, dest, move, edit, hotel }: { m: Mark; d: Any; home: Any; mine: Mark[]; close: () => void; go: (m: Mark, z?: number) => void; dest: (id: string) => void; move: () => void; edit: () => void; hotel: (id: string) => void }) {
  const g = useGame(), [, color, label] = LOOK[m.kind], p = m.pin, x = m.dest, trip = x && d.trips.find((t: Any) => t.dest === x.id), plan = x && d.plans.find((t: Any) => t.dest === x.id), w = home && m.kind !== "wohnung" ? way(home, m) : "", [Icon] = LOOK[m.kind];
  const flight = x && <Btn tone={trip ? "plain" : "main"} onClick={() => g.go(`internet?s=flugwurst&d=${x.id}`)}><Plane size={15} />{trip ? "Weiteren Flug suchen" : "Flug suchen"}</Btn>;
  return <article aria-label={m.name} className="panel-in rounded-xl border border-line bg-panel p-4">
    <header className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: color }}><Icon size={18} strokeWidth={2.2} className="text-[#14181d]" /></span><div className="min-w-0 flex-1"><h2 className="text-lg leading-tight">{m.offer ? m.offer.name : m.name}</h2><p className="text-[13px] text-mute">{label}{x && m.kind === "hotel" ? ` in ${x.name}` : x && x.land !== x.name ? `, ${x.land}` : ""}</p></div><button type="button" aria-label="Schließen" onClick={close} className="rounded p-1 text-mute hover:text-ink"><X size={18} /></button></header>
    {(m.note || w) && <div className="mt-3 space-y-1">{m.note && <p className="text-soft">{m.note}{/[.!?]$/.test(m.note) ? "" : "."}</p>}{w && <p className="num text-[13.5px] text-soft">Von {mine.some((y) => y.kind === "wohnung") ? "dir zu Hause" : "dir"}: {w}</p>}</div>}
    {p?.outing && <Meet p={p} />}
    {p?.around && !p.outing && <p className="mt-2 text-[13px] text-mute">Der genaue Punkt ist ausgedacht. Du kannst ihn verschieben.</p>}
    {p?.person && <div className="mt-4 flex flex-wrap gap-2"><Btn tone="main" onClick={() => g.go(`smartphone?p=${p.person}`)}>Schreiben</Btn><Btn onClick={() => g.go(`beziehungen?p=${p.person}`)}>Zur Person</Btn></div>}
    {m.kind === "wohnung" && <div className="mt-4 flex flex-wrap gap-2">{p.property ? <Btn onClick={() => g.go("lifestyle")}>Immobilien & Autos</Btn> : <Btn tone="main" onClick={() => g.go("internet?s=immowelpe")}>Wohnung suchen</Btn>}</div>}
    {m.kind === "immobilie" && <Btn className="mt-4" onClick={() => g.go("lifestyle")}>Immobilien & Autos</Btn>}
    {p?.key === "stadion" && <Btn className="mt-4" onClick={() => g.go("matchday")}>Zum Matchday Center</Btn>}
    {m.kind === "flughafen" && <Btn tone="main" className="mt-4" onClick={() => g.go("internet?s=flugwurst")}><Plane size={15} />Flüge suchen</Btn>}
    {m.offer && <><p className="mt-3 text-soft">Steht für <b className="num text-ink">{money(m.offer.price, true)}</b> im Netz.</p><Btn tone="main" className="mt-3" onClick={() => g.go("lifestyle")}>Angebote ansehen</Btn></>}
    {m.kind === "reise" && x && <>
      <p className="mt-3 text-soft">{x.text}</p>
      {trip ? <p className="num mt-3 rounded-lg border border-lamp/50 bg-lamp/8 px-3 py-2">{trip.status === "away" ? "Du bist gerade hier" : "Gebucht"}, {span(trip.start, trip.end)}. {trip.stay ? `Du schläfst hier: ${trip.stay.name}.` : "Ein Hotel fehlt noch."}</p> : plan ? <p className="num mt-3 rounded-lg border border-lamp/50 bg-lamp/8 px-3 py-2">{plan.title}, {span(plan.date, plan.end)}. Flug und Unterkunft sind im Preis schon drin.</p> : null}
      <div className="mt-3">{flight}</div>
      <h3 className="mt-5 text-[15px]">Unterkünfte</h3><ul className="mt-1 -mx-1">{[...x.stays].sort((a: Any, b: Any) => a.night - b.night).map((s: Any) => <li key={s.id}><button type="button" onClick={() => hotel(`hotel:${x.id}:${s.id}`)} className="flex w-full items-baseline justify-between gap-3 rounded-lg px-1 py-2 text-left hover:bg-raised"><span className="min-w-0"><span className="block truncate font-semibold">{s.name}</span><span className="block text-[12.5px] text-mute">{"★".repeat(Math.round(s.stars))}{trip?.stay?.id === s.id && <b className="text-lamp"> Gebucht</b>}</span></span><span className="num shrink-0 text-right font-semibold">{money(s.night, true)}<span className="block text-[12px] font-normal text-mute">pro Nacht</span></span></button></li>)}</ul></>}
    {m.kind === "hotel" && m.stay && <HotelCard s={m.stay} x={x} trip={trip} plan={plan} balance={d.balance} flight={flight} back={() => dest(x.id)} />}
    {p && <footer className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-3 text-[13px] font-semibold text-soft"><button type="button" className="hover:text-ink" onClick={move}>Verschieben</button><button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={edit}><Pencil size={12} />Umbenennen</button>{p.key.startsWith("own:") ? <Ask small tone="ghost" title={`${m.name} löschen?`} text="Der Ort verschwindet von deiner Karte." action="Löschen" bad onYes={() => { void g.run("place.remove", { key: p.key }, { ok: "Gelöscht." }); close(); }}>Löschen</Ask> : <button type="button" className="hover:text-ink" onClick={() => { void g.run("place.remove", { key: p.key }, { ok: `${m.name} ist ausgeblendet.` }); close(); }}>Ausblenden</button>}{p.moved && <button type="button" className="hover:text-ink" onClick={() => void g.run("place.reset", { key: p.key }, { ok: "Liegt wieder da, wo es vorher war." })}>Zurücksetzen</button>}</footer>}
    {m.kind === "eigen" && !p && <Btn onClick={() => go(m)}>Hinzoomen</Btn>}
  </article>;
}
function HotelCard({ s, x, trip, plan, balance, flight, back }: { s: Any; x: Any; trip: Any; plan: Any; balance: number; flight: React.ReactNode; back: () => void }) {
  const g = useGame(), nights = trip ? diffDays(trip.start, trip.end) : 0, open = trip?.status === "booked" && !trip.stay, mine = trip?.stay?.id === s.id, web = `internet?s=${s.site}&t=${trip?.id}`;
  return <><p className="mt-3 text-soft">{s.text}{/[.!?]$/.test(s.text) ? "" : "."}</p>
    <dl className="mt-3 grid grid-cols-2 gap-3"><div><dt className="text-[13px] text-mute">Preis</dt><dd className="num text-lg font-semibold">{money(s.night, true)}</dd><dd className="text-[12.5px] text-mute">pro Nacht {s.house ? "fürs ganze Haus" : "für zwei"}</dd></div><div><dt className="text-[13px] text-mute">Sterne</dt><dd className="text-lg text-lamp" aria-label={`${s.stars} von 5`}>{"★".repeat(Math.round(s.stars))}</dd><dd className="text-[12.5px] text-mute">bei {siteOf(s.site)?.name}</dd></div></dl>
    {mine ? <p className="num mt-4 rounded-lg border border-good/50 bg-good/10 px-3 py-2">Gebucht, {span(trip.start, trip.end)}.</p> : open ? <div className="mt-4"><p className="num mb-3 text-soft">Deine Reise: {span(trip.start, trip.end)}, {nights} {nights === 1 ? "Nacht" : "Nächte"}. Buchen geht direkt bei {siteOf(s.site)?.name}, da siehst du den genauen Preis für alle.</p><Btn tone="main" onClick={() => g.go(web)}>Bei {siteOf(s.site)?.name} buchen</Btn></div>
      : <div className="mt-4"><p className="mb-3 text-soft">{trip ? `Für deine Reise hast du schon was: ${trip.stay?.name ?? "alles gebucht"}.` : plan ? `Für ${x.name} ist schon alles geplant. Willst du auf eigene Faust hin, brauchst du zuerst einen Flug.` : "Buch zuerst den Flug, dann kannst du dir das Zimmer nehmen."}{!trip && s.night > balance && " Für eine Nacht hier reicht dein Konto gerade nicht."}</p>{flight}</div>}
    <button type="button" className="mt-4 text-[13px] font-semibold text-lamp hover:underline" onClick={back}>Alle Unterkünfte in {x.name}</button></>;
}
/** Restaurant angetippt: mit wem und wann. Der Rest läuft wie im Chat. */
function Meet({ p }: { p: Any }) {
  const g = useGame(), d = useView("phone"), [who, setWho] = useState(""), [hasAi, setHasAi] = useState(false), [wait, setWait] = useState(false); useEffect(() => { api("/ai/config").then((c) => setHasAi(c.provider !== "none")).catch(() => {}); }, []);
  if (!d) return <p className="mt-4 text-mute">Schaut nach, wer Zeit hat …</p>; const people = d.people.filter((x: Any) => x.outings.includes(p.outing)), o = d.outings.find((x: Any) => x.id === p.outing), one = people.find((x: Any) => x.id === who);
  return <div className="mt-4">{o && <p className="num mb-3 font-semibold">{o.price ? `${money(o.price, true)} für zwei` : "Kostet nichts"}</p>}
    {!people.length ? <Empty>Gerade passt das bei niemandem.</Empty> : <Field label="Mit wem?"><Sel aria-label="Mit wem?" value={who} onChange={setWho} placeholder="Aussuchen" options={people.map((x: Any) => [x.id, x.name] as [string, string])} /></Field>}
    {wait && <p role="status" className="mt-3 text-mute">{one?.name} schreibt …</p>}
    {one && !wait && <div className="mt-3"><Planner key={one.id} d={d} p={one} start={p.plan} pre={p.outing} ai={hasAi} onWait={setWait} onClose={() => { setWho(""); g.go(`smartphone?p=${one.id}`); }} /></div>}</div>;
}
const OWN: [Kind, string][] = [["eigen", "Einfach ein Ort"], ["wohnung", "Wohnung"], ["familie", "Familie"], ["freunde", "Freunde"], ["arbeit", "Arbeit"], ["verein", "Verein"], ["essen", "Essen"], ["ausgehen", "Ausgehen"], ["shoppen", "Shoppen"], ["hotel", "Hotel"]];
function PlaceForm({ p, onClose, onSaved }: { p: Any; onClose: () => void; onSaved: (k: string) => void }) {
  const g = useGame(), [name, setName] = useState(p.name), [note, setNote] = useState(p.note ?? ""), [kind, setKind] = useState<string>(p.kind), own = !p.key || p.key.startsWith("own:");
  return <Modal title={p.key ? "Ort ändern" : "Neuer Ort"} onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); const r = await g.run("place.save", { key: p.key, kind, name, note: note || null, lat: p.lat, lon: p.lon }, { ok: "Steht auf der Karte." }); if (r) onSaved(r.id); }} className="space-y-4">
    <Field label="Name"><input className="field" autoFocus required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Zum Beispiel: Mein alter Bolzplatz" /></Field>
    {own && <Field label="Was ist das?"><Sel aria-label="Was ist das?" value={kind} onChange={setKind} options={OWN as [string, string][]} /></Field>}
    <Field label="Notiz"><input className="field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kann leer bleiben" /></Field>
    <div className="flex gap-2"><Btn type="submit" tone="main" disabled={g.busy || name.trim().length < 2}>Speichern</Btn><Btn type="button" onClick={onClose}>Abbrechen</Btn></div></form></Modal>;
}
