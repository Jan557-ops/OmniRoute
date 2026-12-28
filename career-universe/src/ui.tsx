import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import { INFO_CLASS_LABEL } from "../shared/constants.ts";
import { fmtDate } from "../shared/dates.ts";
import { outcome } from "../shared/stats.ts";
import { useGame, type Any } from "./api.tsx";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
/** Knapp für enge Kennzahlen: 657 Tsd. € */
export const moneyShort = (v: number) => (Math.abs(v) >= 1e5 && Math.abs(v) < 1e6 ? `${Math.round(v / 1000).toLocaleString("de-DE")} Tsd. €` : money(v));
export function money(v: number | null | undefined, exact = false): string {
  if (v == null) return "–";
  const a = Math.abs(v), s = v < 0 ? "−" : "", n = (x: number, d: number) => x.toLocaleString("de-DE", { maximumFractionDigits: d });
  return !exact && a >= 1e6 ? `${s}${n(a / 1e6, a >= 1e7 ? 1 : 2)} Mio. €` : `${s}${n(a, 0)} €`;
}
export const num = (v: number | null | undefined, d = 0) => (v == null ? "–" : v.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d }));
export const signed = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toLocaleString("de-DE", { maximumFractionDigits: d })}`;

export function Btn({ tone = "plain", small, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "main" | "plain" | "bad" | "ghost"; small?: boolean }) {
  return <button type="button" {...p} className={cx("inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors disabled:opacity-45", small ? "px-2.5 py-1.5 text-[13px]" : "px-4 py-2", tone === "main" && "bg-lamp text-[#17140a] enabled:hover:bg-[#ffd987]", tone === "plain" && "border border-edge bg-raised enabled:hover:border-mute enabled:hover:brightness-125", tone === "bad" && "border border-bad/50 text-bad enabled:hover:bg-bad/10", tone === "ghost" && "text-soft enabled:hover:bg-raised enabled:hover:text-ink", className)} />;
}
export function Panel({ title, aside, children, className, flush }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx("panel-in min-w-0 rounded-xl border border-line bg-panel", className)}>
      {(title || aside) && <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pt-3 pb-1">{title ? <h2 className="text-[15px]">{title}</h2> : <span />}{aside && <div className="flex items-center gap-2 text-[13px] text-mute">{aside}</div>}</header>}
      <div className={flush ? "" : "px-4 pt-2 pb-4"}>{children}</div>
    </section>
  );
}
export const PageHead = ({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div className="min-w-0"><h1 className="text-[26px] leading-tight sm:text-3xl">{title}</h1>{text && <p className="mt-1 max-w-[72ch] text-soft">{text}</p>}</div>{children && <div className="flex flex-wrap items-center gap-2">{children}</div>}</div>
);
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-mute"><p className="mx-auto max-w-[52ch]">{children}</p>{action && <div className="mt-3">{action}</div>}</div>;
export const Loading = () => <div className="grid gap-4 lg:grid-cols-3" aria-label="Wird geladen">{[2, 1, 1, 2].map((s, i) => <div key={i} className={cx("h-40 animate-pulse rounded-xl bg-panel", s === 2 && "lg:col-span-2")} />)}</div>;

const TAG: Record<string, string> = { confirmed: "text-good border-good/40", simulated: "text-[#8db7ff] border-[#8db7ff]/35", rumor: "text-warn border-warn/40", planned: "text-soft border-edge" };
/** Herkunft jeder Information – überall gleich dargestellt. */
export const Info = ({ k }: { k: string }) => <span className={cx("inline-block shrink-0 rounded border px-1.5 py-px text-[11.5px] leading-4 font-medium whitespace-nowrap", TAG[k] ?? TAG.planned)}>{INFO_CLASS_LABEL[k as keyof typeof INFO_CLASS_LABEL] ?? k}</span>;
export const Chip = ({ children, tone }: { children: ReactNode; tone?: "good" | "bad" | "warn" | "lamp" }) => <span className={cx("inline-block rounded px-1.5 py-px text-[12px] font-medium whitespace-nowrap", tone === "good" ? "bg-good/15 text-good" : tone === "bad" ? "bg-bad/15 text-bad" : tone === "warn" ? "bg-warn/15 text-warn" : tone === "lamp" ? "bg-lamp/15 text-lamp" : "bg-raised text-soft")}>{children}</span>;

export function Meter({ label, value, max = 100, hint, tone }: { label: string; value: number | null | undefined; max?: number; hint?: string; tone?: string }) {
  const v = Math.round(value ?? 0), p = Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div title={hint}>
      <div className="flex justify-between gap-3 text-[13px]"><span className="text-soft">{label}</span><span className="num font-semibold">{value == null ? "–" : v}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={max}><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${p}%`, background: tone ?? (p < 30 ? "var(--color-bad)" : p < 50 ? "var(--color-warn)" : "var(--color-good)") }} /></div>
    </div>
  );
}
export const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => <div className="min-w-0"><div className="text-[13px] text-mute">{label}</div><div className="num wide mt-0.5 truncate text-xl font-semibold">{value}</div>{sub && <div className="num mt-0.5 text-[13px] text-soft">{sub}</div>}</div>;

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, ReactNode][]; value: T; onChange: (t: T) => void }) {
  return <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={cx("-mb-px border-b-2 px-3 py-2 font-semibold whitespace-nowrap transition-colors", k === value ? "border-lamp text-ink" : "border-transparent text-mute hover:text-ink")}>{l}</button>)}</div>;
}
export function Seg<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (t: T) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-md border border-line bg-deep p-0.5">{options.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={k === value} onClick={() => onChange(k)} className={cx("rounded px-3 py-1.5 text-[13px] font-semibold transition-colors", k === value ? "bg-edge text-ink" : "text-mute hover:text-ink")}>{l}</button>)}</div>;
}
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={cx("block min-w-0", className)}><span className="mb-1 block text-[13px] font-medium text-soft">{label}</span>{children}{hint && <span className="mt-1 block text-[12.5px] text-mute">{hint}</span>}</label>;
}
/** Zahlenfeld mit deutscher Gruppierung; leeres Feld = nicht angegeben (null). */
export function Num({ value, onChange, step = 1, min, max, placeholder, id, ...rest }: { value: number | null | undefined; onChange: (v: number | null) => void; step?: number; min?: number; max?: number; placeholder?: string; id?: string; "aria-label"?: string; className?: string }) {
  const plain = min != null && min >= 1000 && max != null && max <= 2100, [t, set] = useState<string | null>(null), dec = step < 1, shown = t ?? (value == null ? "" : dec || plain ? String(value).replace(".", ",") : value.toLocaleString("de-DE"));
  return <input {...rest} id={id} className={cx("field num", rest.className)} inputMode={dec ? "decimal" : "numeric"} value={shown} placeholder={placeholder} onFocus={(e) => { set(value == null ? "" : String(value).replace(".", ",")); requestAnimationFrame(() => e.target.select()); }}
    onChange={(e) => { const s = e.target.value.replace(dec ? /[^\d,.-]/g : /[^\d-]/g, ""); set(s); const n = dec ? Number(s.replace(",", ".")) : Number(s); onChange(s === "" || s === "-" || Number.isNaN(n) ? null : n); }}
    onKeyDown={(e) => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); const n = Math.round(((value ?? min ?? 0) + (e.key === "ArrowUp" ? step : -step)) * 100) / 100, c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n)); onChange(c); set(String(c).replace(".", ",")); }}
    onBlur={() => { set(null); if (value != null) { const c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, value)); if (c !== value) onChange(c); } }} />;
}
export const Sel = ({ value, onChange, options, ...p }: { value: string | null | undefined; onChange: (v: string) => void; options: (string | [string, string])[]; "aria-label"?: string; className?: string; placeholder?: string }) => <select aria-label={p["aria-label"]} className={cx("field", p.className)} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>{p.placeholder !== undefined && <option value="">{p.placeholder}</option>}{options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o[0]} value={o[0]}>{o[1]}</option>))}</select>;
export const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (b: boolean) => void; children: ReactNode }) => <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-[#f6c85f]" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>;
export function Combo({ value, onChange, options, ...p }: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; "aria-label"?: string }) {
  const id = useId();
  return <><input {...p} className="field" list={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" /><datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist></>;
}
export function Modal({ title, children, onClose, wide }: { title: ReactNode; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }} className={cx("fade-in m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-edge bg-panel p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-black/65", wide ? "max-w-5xl" : "max-w-xl")}>
      <div className="flex max-h-[92dvh] flex-col"><header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3"><h2 className="text-lg">{title}</h2><button onClick={onClose} aria-label="Schließen" className="rounded p-1.5 text-mute hover:bg-raised hover:text-ink"><X size={18} /></button></header><div className="overflow-y-auto px-5 py-4">{children}</div></div>
    </dialog>
  );
}
export function Confirm({ title, text, action, onYes, onClose, bad }: { title: string; text: ReactNode; action: string; onYes: () => void; onClose: () => void; bad?: boolean }) {
  return <Modal title={title} onClose={onClose}><div className="text-soft">{text}</div><div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>Abbrechen</Btn><Btn tone={bad ? "bad" : "main"} onClick={() => { onClose(); onYes(); }}>{action}</Btn></div></Modal>;
}
/** Knopf mit Rückfrage für folgenreiche Schritte. */
export function Ask({ children, title, text, action, onYes, tone, small, bad, disabled }: { children: ReactNode; title: string; text: ReactNode; action: string; onYes: () => void; tone?: "main" | "plain" | "bad" | "ghost"; small?: boolean; bad?: boolean; disabled?: boolean }) {
  const [o, set] = useState(false);
  return <><Btn tone={tone ?? (bad ? "bad" : "plain")} small={small} disabled={disabled} onClick={() => set(true)}>{children}</Btn>{o && <Confirm {...{ title, text, action, onYes, bad }} onClose={() => set(false)} />}</>;
}
const lum = (h: string) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
/** Wählt die Vereinsfarbe, die auf dunklem Grund erkennbar bleibt; sehr dunkle Farben werden aufgehellt. */
export function accentOf(c1?: string | null, c2?: string | null): string {
  if (!c1 || !/^#[0-9a-f]{6}$/i.test(c1)) return "#f6c85f";
  if (lum(c1) >= 0.09) return c1;
  if (c2 && lum(c2) >= 0.09 && lum(c2) < 0.85) return c2;
  const mix = (h: string) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.5 + 128 * 0.5 + 20).toString(16).padStart(2, "0")).join("");
  return mix(c1);
}
/** Neutrales, selbst gezeichnetes Vereinszeichen – bewusst keine echten Wappen. */
export function Crest({ c, size = 36 }: { c?: { short?: string; color1?: string; color2?: string } | null; size?: number }) {
  const a = c?.color1 ?? "#3a4754", b = c?.color2 ?? "#b4c0cb", id = useId(), ink = lum(a) > 0.4 ? "#10151a" : "#fff";
  return <svg width={size} height={size * 1.12} viewBox="0 0 40 45" aria-hidden className="shrink-0"><defs><clipPath id={id}><path d="M20 1.5 37 6v17c0 10-7.4 16.500-17 20.500C10.400 39.500 3 33 3 23V6Z" /></clipPath></defs><g clipPath={`url(#${id})`}><rect width="40" height="45" fill={a} /><path d="M0 31h40v14H0Z" fill={b} /></g><path d="M20 1.500 37 6v17c0 10-7.400 16.500-17 20.500C10.400 39.500 3 33 3 23V6Z" fill="none" stroke={b} strokeOpacity=".75" strokeWidth="1.600" /><text x="20" y="23.500" textAnchor="middle" fontSize="11.500" fontWeight="800" fill={ink} fontFamily="Archivo Variable, sans-serif" style={{ fontStretch: "88%" }}>{(c?.short ?? "?").slice(0, 3)}</text></svg>;
}
export const Avatar = ({ name, size = 36, role }: { name: string; size?: number; role?: string }) => { const h = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7); return <span aria-hidden title={role} className="grid shrink-0 place-items-center rounded-full font-bold" style={{ width: size, height: size, fontSize: size * 0.36, background: `oklch(0.34 0.05 ${h})`, color: `oklch(0.9 0.06 ${h})` }}>{name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("")}</span>; };
export const resultTone = (gf: number, ga: number) => (gf > ga ? "S" : gf < ga ? "N" : "U");
export const Outcome = ({ gf, ga, pens, size = 22 }: { gf: number; ga: number; pens?: string | null; size?: number }) => { const o = outcome({ gf, ga, pens }), r = resultTone(o, 0); return <span aria-label={r === "S" ? "Sieg" : r === "N" ? "Niederlage" : "Unentschieden"} className={cx("grid shrink-0 place-items-center rounded text-[12px] font-bold", r === "S" ? "bg-good text-[#06210f]" : r === "N" ? "bg-bad text-[#2b0906]" : "bg-edge text-ink")} style={{ width: size, height: size }}>{r}</span>; };
export const Table = ({ head, children, right = [], min = 0 }: { head: ReactNode[]; children: ReactNode; right?: number[]; min?: number }) => <div className="overflow-x-auto"><table className="num w-full border-collapse text-left" style={{ minWidth: min || undefined }}><thead><tr className="border-b border-line text-[12.5px] text-mute">{head.map((h, i) => <th key={i} className={cx("px-2 py-2 font-medium whitespace-nowrap", right.includes(i) && "text-right")}>{h}</th>)}</tr></thead><tbody className="[&>tr:last-child]:border-0 [&>tr]:border-b [&>tr]:border-line/70 [&_td]:px-2 [&_td]:py-2">{children}</tbody></table></div>;
export const Day = ({ d }: { d?: string | null }) => <span className="num whitespace-nowrap">{d ? fmtDate(d) : "–"}</span>;
export function useForm<T extends Record<string, Any>>(init: T) { const [v, set] = useState<T>(init); return { v, set, up: (p: Partial<T>) => set((o) => ({ ...o, ...p })), on: <K extends keyof T>(k: K) => (x: Any) => set((o) => ({ ...o, [k]: x && typeof x === "object" && "target" in x ? x.target.value : x })) }; }
export const NoClub = () => { const g = useGame(); return <Empty action={<Btn onClick={() => g.go("transfers")}>Zum Transferzentrum</Btn>}>Du bist aktuell bei keinem Verein unter Vertrag. Sobald du einen neuen Verein übernimmst, steht dieses Modul wieder bereit.</Empty>; };
export const TARGET_LABEL: Record<string, string> = { reputation: "Reputation", media: "Medienbild", fans: "Fans", morale: "Moral", fitness: "Fitness", board: "Vereinsführung", followers: "Follower", marketValue: "Marktwert", trust: "Vertrauen", sympathy: "Sympathie", respect: "Respekt", loyalty: "Loyalität", playerMorale: "Stimmung" };
export const EffectList = ({ items }: { items: Any[] }) => !items.length ? null : <ul className="flex flex-wrap gap-1.5">{items.map((e, i) => <li key={i} title={e.reason}><Chip tone={e.delta > 0 ? "good" : "bad"}>{TARGET_LABEL[e.target] ?? e.target}{e.name ? ` · ${e.name}` : ""} {e.target === "marketValue" ? `${e.delta > 0 ? "+" : "−"}${money(Math.abs(e.delta))}` : signed(e.delta, e.target === "followers" ? 0 : 1)}</Chip></li>)}</ul>;

/** Auf dem Handy ersetzt die Einzelansicht die Liste; dieser Knopf führt zurück. */
export const Back = ({ to, children }: { to: string; children: ReactNode }) => { const g = useGame(); return <button className="mb-3 flex items-center gap-1 font-semibold text-soft lg:hidden" onClick={() => g.go(to)}><ChevronLeft size={18} />{children}</button>; };
