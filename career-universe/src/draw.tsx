import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { FastForward, RotateCcw } from "lucide-react";
import { fmtDate } from "../shared/dates.ts";
import { lookOf, surfaces } from "../shared/looks.ts";
import { split } from "../shared/rounds.ts";
import { groupBy } from "../shared/stats.ts";
import { useGame, type Any } from "./api.tsx";
import { Pattern, starPath } from "./looks.tsx";
import { Btn, Crest, cx } from "./ui.tsx";

/** Was mit einer Kugel passiert, und wie lange. */
const STEPS = [["mischen", 1100], ["ziehen", 900], ["oeffnen", 650], ["zeigen", 1900]] as const;
type Step = (typeof STEPS)[number][0];
const crestOf = (name: string, opp: Any) => opp ?? { short: name.replace(/[^A-Za-zÀ-ž]/g, "").slice(0, 3).toUpperCase() };
export const placeText = (v: string, city?: string | null) => (v === "H" ? "Zu Hause" : v === "A" ? "Auswärts" : city ? `In ${city}` : "Neutraler Platz");
const BALLS = [[-52, 8], [-26, 22], [4, 25], [34, 18], [56, 4], [-38, -8], [-8, 0], [22, -6], [44, -14], [-16, -20], [10, -24]] as const;

function Ball({ x, y, r, id, glow, half }: { x: number; y: number; r: number; id: string; glow: string; half?: "o" | "u" }) {
  const clip = `${id}-${half ?? "k"}-${Math.round(x)}-${Math.round(y)}`;
  return <g><clipPath id={clip}>{half ? <rect x={x - r - 1} y={half === "o" ? y - r - 1 : y} width={2 * r + 2} height={r + 1} /> : <circle cx={x} cy={y} r={r} />}</clipPath><g clipPath={`url(#${clip})`}><circle cx={x} cy={y} r={r} fill={`url(#${id}-ball)`} /><path d={starPath(x, y, r * 0.52)} fill={glow} opacity=".85" /><path d={`M${x - r} ${y}h${2 * r}`} stroke="#0008" strokeWidth={r * 0.06} /></g></g>;
}
/** Der Lostopf. Die gezogene Kugel steigt heraus und geht in der Mitte auf. */
function Pot({ step, left, glow, calm }: { step: Step | "ende"; left: number; glow: string; calm: boolean }) {
  const id = "topf", up = step !== "mischen" && step !== "ende", open = step === "oeffnen" || step === "zeigen", move = (t: string, ms: number): CSSProperties => ({ transform: t, transition: calm ? "none" : `transform ${ms}ms cubic-bezier(.3,.8,.3,1), opacity ${ms}ms ease` });
  return <svg viewBox="-110 -150 220 215" className="h-full max-h-[46dvh] w-full overflow-visible" aria-hidden>
    <defs><radialGradient id={`${id}-ball`} cx=".36" cy=".3" r=".9"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#dfe6ee" /><stop offset="1" stopColor="#7f8ca0" /></radialGradient><linearGradient id={`${id}-glas`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".3" stopColor="#fff" stopOpacity=".06" /><stop offset=".8" stopColor={glow} stopOpacity=".1" /><stop offset="1" stopColor="#fff" stopOpacity=".26" /></linearGradient></defs>
    <ellipse cx="0" cy="58" rx="78" ry="7" fill="#000" opacity=".4" />
    {BALLS.slice(0, Math.min(BALLS.length, left)).map(([x, y], i) => <g key={i} className={step === "mischen" && !calm ? "lose" : undefined} style={{ animationDelay: `${-i * 97}ms` }}><Ball x={x} y={y} r={13} id={id} glow={glow} /></g>)}
    <path d="M-84 -30C-88 18-58 54 0 54S88 18 84 -30" fill={`url(#${id}-glas)`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.600" /><ellipse cx="0" cy="-30" rx="84" ry="13" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="1.800" />
    <g style={{ ...move(up ? "translateY(-92px) scale(1.75)" : "translateY(0px) scale(.6)", 850), opacity: up ? 1 : 0 }}>{(["o", "u"] as const).map((h) => <g key={h} style={{ ...move(open ? `translate(${h === "o" ? -7 : 7}px, ${h === "o" ? -19 : 19}px) rotate(${h === "o" ? -18 : 14}deg)` : "none", 520), opacity: step === "zeigen" ? 0 : 1 }}><Ball x={0} y={0} r={15} id={id} glow={glow} half={h} /></g>)}</g>
  </svg>;
}

/** Die Ziehung läuft von allein. Ein Tipp geht zur nächsten Kugel, „Alles zeigen“ ans Ende. */
export function DrawShow({ d, onDone, replay }: { d: Any; onDone: () => void; replay?: boolean }) {
  const g = useGame(), ref = useRef<HTMLDialogElement>(null), look = lookOf(d.look), s = surfaces(d.look), calm = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const lots = useMemo(() => [...groupBy(d.items as Any[], (x: Any) => x.opponent)].map(([name, games]) => ({ name: name as string, games: games as Any[], opp: (games as Any[])[0]!.opp })), [d]), one = lots.length === 1;
  const [n, setN] = useState(-1), [k, setK] = useState(0), over = n >= lots.length, step: Step | "ende" = over || n < 0 ? "ende" : STEPS[k]![0], cur = lots[n], shown = over ? lots.length : step === "zeigen" ? n + 1 : Math.max(0, n);
  useEffect(() => { const x = ref.current!; if (!x.open) x.showModal(); return () => x.close(); }, []);
  const next = useCallback(() => { setK(0); setN((i) => Math.min(lots.length, i + 1)); }, [lots.length]);
  useEffect(() => { if (over || n < 0) return; if (calm) { if (k < 3) setK(3); return; } const t = setTimeout(() => (k < 3 ? setK(k + 1) : next()), STEPS[k]![1] * (one && k === 3 ? 1.4 : 1)); return () => clearTimeout(t); }, [n, k, over, calm, next, one]);
  // Bei acht Gegnern passt die Liste nicht aufs Handy. Sie läuft mit.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (!over && n >= 0) list.current?.children[Math.min(lots.length - 1, shown)]?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }); }, [shown, over, n, lots.length, calm]);
  const tap = () => { if (n < 0) next(); else if (!over) { if (k < 3) setK(3); else next(); } };
  const club = g.shell.club, round = split(d.round).name;
  return <dialog ref={ref} aria-label={`Auslosung ${d.competition}`} onCancel={(e) => { e.preventDefault(); if (over) onDone(); else setN(lots.length); }} className="fade-in m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden p-0 text-ink" style={{ background: s.deep, ...Object.fromEntries(Object.entries(s).map(([a, b]) => [`--color-${a}`, b])) } as CSSProperties}>
    <Pattern look={look.id === "standard" ? lookOf("koenigsklasse") : look} className="pointer-events-none absolute inset-0" />
    <div className="relative mx-auto flex h-full max-w-6xl flex-col px-4 py-5 sm:px-8">
      <header className="flex items-start justify-between gap-4"><div><p className="text-soft">{round || "Auslosung"}</p><h2 className="text-2xl leading-tight sm:text-4xl">{d.competition}</h2></div>{!over && n >= 0 && <Btn onClick={() => setN(lots.length)}><FastForward size={16} />Alles zeigen</Btn>}</header>
      {n < 0 ? <div className="grid flex-1 place-items-center text-center"><div className="panel-in"><div className="mx-auto w-fit"><Crest c={club} size={92} /></div><p className="wide mt-5 text-3xl font-bold sm:text-5xl">Die Auslosung</p><p className="mt-2 text-lg text-soft">{one ? `Auf wen trifft ${club?.name ?? "deine Mannschaft"}?` : `${lots.length} Kugeln, ${lots.length} Gegner für ${club?.name ?? "deine Mannschaft"}.`}</p><Btn tone="main" className="mt-7 !px-7 !py-3 text-base" autoFocus onClick={next}>Ziehung starten</Btn></div></div>
        : <div className={cx("grid min-h-0 flex-1 gap-4 pt-4", over ? "grid-rows-[minmax(0,1fr)]" : one ? "" : "grid-rows-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-1")}>
          {!over && <button type="button" onClick={tap} aria-label="Nächste Kugel" className="relative grid min-h-0 place-items-center rounded-xl focus-visible:outline-offset-[-4px]"><Pot step={step} left={Math.max(3, lots.length - n + (one ? 7 : 2))} glow={look.glow} calm={calm} />
            {cur && step === "zeigen" && <div role="status" className="lot absolute inset-x-0 top-[6%] mx-auto flex w-fit max-w-full flex-col items-center rounded-xl bg-[#f4f6f8] px-7 py-5 text-[#10151a] shadow-2xl shadow-black/60"><span className="drop-shadow-[0_0_1.5px_#0b1220]"><Crest c={crestOf(cur.name, cur.opp)} size={one ? 84 : 62} /></span><span className="wide mt-3 text-center text-2xl leading-tight font-bold text-balance sm:text-3xl">{cur.name}</span><span className="num mt-1 font-semibold text-[#46525e]">{cur.games.map((x: Any) => [split(x.round).leg, placeText(x.venue, x.city)].filter(Boolean).join(" ")).join(", ")}</span></div>}</button>}
          {(over || !one) && <section aria-label="Gegner" className={cx("min-h-0 overflow-y-auto", over && "mx-auto w-full max-w-3xl self-center")}><ol ref={list} className={cx("grid gap-2", over && lots.length > 4 && "sm:grid-cols-2")}>{lots.map((l, i) => { const on = i < shown; return <li key={l.name} className={cx("flex min-h-[58px] items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-500", on ? "border-edge bg-panel" : "border-dashed border-line")}>{on ? <><Crest c={crestOf(l.name, l.opp)} size={over && one ? 56 : 30} /><span className="min-w-0 flex-1"><span className={cx("block truncate font-semibold", over && one && "text-2xl")}>{l.name}</span>{l.games.map((x: Any, j: number) => <span key={j} className="num block text-[13px] text-soft">{[split(x.round).leg, placeText(x.venue, x.city)].filter(Boolean).join(" ")}{over ? `, ${x.date ? fmtDate(x.date) : "Termin folgt"}` : ""}</span>)}</span></> : <span className="num text-mute">{i + 1}</span>}</li>; })}</ol>
            {over && <div className="mt-6 flex flex-wrap justify-center gap-2"><Btn tone="main" autoFocus onClick={() => { onDone(); if (!replay) g.go("matchday?t=auslosung"); }}>{replay ? "Fertig" : "Zum Spielplan"}</Btn><Btn onClick={() => { setK(0); setN(0); }}><RotateCcw size={15} />Nochmal</Btn>{!replay && <Btn tone="ghost" onClick={onDone}>Schließen</Btn>}</div>}</section>}
        </div>}
    </div>
  </dialog>;
}
