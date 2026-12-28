import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtDate } from "../shared/dates.ts";
import { Empty, Table } from "./ui.tsx";
import type { Any } from "./api.tsx";

/* Feste Reihenfolge, geprüft auf Farbfehlsichtigkeit gegen die Panel-Farbe. Serienfarben gehören zur Größe, nicht zum Rang. */
export const HUES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
export interface Series { key: string; label: string; hue?: number }
type Fmt = (v: number) => string;
const axis = { stroke: "#8c9ba9", fontSize: 12, tickLine: false, axisLine: false } as const;
const short: Fmt = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 })} Mio.` : Math.abs(v) >= 1e4 ? `${Math.round(v / 1e3).toLocaleString("de-DE")} Tsd.` : v.toLocaleString("de-DE", { maximumFractionDigits: 1 }));
function Tip({ active, payload, label, series, fmt, head }: Any) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return <div className="rounded-lg border border-edge bg-deep px-3 py-2 text-[13px] shadow-xl shadow-black/50"><div className="mb-1 font-semibold">{head ? head(row, label) : label}</div>{series.filter((s: Series) => row[s.key] != null).map((s: Series) => <div key={s.key} className="num flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: HUES[s.hue ?? 0] }} /><span className="text-soft">{s.label}</span><span className="ml-auto pl-4 font-semibold">{fmt(row[s.key])}</span></div>)}</div>;
}
const Legend = ({ series }: { series: Series[] }) => (series.length < 2 ? null : <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-soft">{series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: HUES[s.hue ?? 0] }} />{s.label}</li>)}</ul>);
function Frame({ children, table, series, empty }: { children: ReactNode; table: ReactNode; series: Series[]; empty?: string | false }) {
  const [t, set] = useState(false);
  if (empty) return <Empty>{empty}</Empty>;
  return <div><div className="flex items-start justify-between gap-4"><Legend series={series} /><button onClick={() => set(!t)} className="ml-auto text-[12.5px] text-mute underline-offset-2 hover:text-ink hover:underline">{t ? "Diagramm" : "Tabelle"}</button></div>{t ? <div className="max-h-72 overflow-y-auto">{table}</div> : children}</div>;
}
/** Zeitreihe auf echter Zeitachse – Lücken zwischen Messpunkten bleiben maßstäblich. */
export function Trend({ data, series, fmt = short, height = 220, zero, domain, target }: { data: Any[]; series: Series[]; fmt?: Fmt; height?: number; zero?: boolean; domain?: [number, number]; target?: number }) {
  const rows = useMemo(() => data.map((d) => ({ ...d, t: Date.parse(d.date) })), [data]), many = rows.length > 1 && rows.at(-1)!.t - rows[0]!.t > 5e10;
  return (
    <Frame series={series} empty={rows.length < 2 && "Sobald mindestens zwei Messpunkte vorliegen, erscheint hier der Verlauf."} table={<Table head={["Datum", ...series.map((s) => s.label)]} right={series.map((_, i) => i + 1)}>{[...rows].reverse().map((r) => <tr key={r.date}><td>{fmtDate(r.date)}</td>{series.map((s) => <td key={s.key} className="text-right">{r[s.key] == null ? "–" : fmt(r[s.key])}</td>)}</tr>)}</Table>}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={rows} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} {...axis} minTickGap={42} tickFormatter={(t) => new Date(t).toLocaleDateString("de-DE", many ? { month: "short", year: "2-digit", timeZone: "UTC" } : { day: "2-digit", month: "2-digit", timeZone: "UTC" })} />
          <YAxis {...axis} width={62} tickFormatter={fmt === short || !fmt ? short : (v) => (Math.abs(v) >= 1e4 ? short(v) : fmt(v))} domain={domain ?? [zero ? 0 : "auto", "auto"]} />
          {target != null && <ReferenceLine y={target} stroke="#8c9ba9" strokeDasharray="4 4" />}
          <Tooltip content={<Tip series={series} fmt={fmt} head={(r: Any) => fmtDate(r.date)} />} cursor={{ stroke: "#8c9ba9", strokeWidth: 1 }} />
          {series.map((s) => <Line key={s.key} dataKey={s.key} stroke={HUES[s.hue ?? 0]} strokeWidth={2} type="monotone" dot={rows.length < 14 ? { r: 3, strokeWidth: 0, fill: HUES[s.hue ?? 0] } : false} activeDot={{ r: 5, stroke: "var(--color-panel)", strokeWidth: 2 }} connectNulls isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </Frame>
  );
}
export function Bars({ data, x, series, fmt = short, height = 220, stacked, head, domain, onPick }: { data: Any[]; x: string; series: Series[]; fmt?: Fmt; height?: number; stacked?: boolean; head?: (r: Any) => string; domain?: [number | "auto", number | "auto"]; onPick?: (r: Any) => void }) {
  return (
    <Frame series={series} empty={!data.length && "Noch keine Daten vorhanden."} table={<Table head={[" ", ...series.map((s) => s.label)]} right={series.map((_, i) => i + 1)}>{data.map((r, i) => <tr key={i}><td>{head ? head(r) : r[x]}</td>{series.map((s) => <td key={s.key} className="text-right">{r[s.key] == null ? "–" : fmt(r[s.key])}</td>)}</tr>)}</Table>}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%" onClick={(e: Any) => { const r = data[Number(e?.activeTooltipIndex)]; if (r && onPick) onPick(r); }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axis} width={58} tickFormatter={short} domain={domain} ticks={typeof domain?.[1] === "number" && domain[1] <= 5 ? Array.from({ length: domain[1] + 1 }, (_x, i) => i) : undefined} />
          <Tooltip content={<Tip series={series} fmt={fmt} head={head} />} cursor={{ fill: "#ffffff0a" }} />
          {series.map((s, i) => <Bar key={s.key} dataKey={s.key} fill={HUES[s.hue ?? 0]} maxBarSize={30} stackId={stacked ? "a" : undefined} radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0} stroke={stacked ? "var(--color-panel)" : undefined} strokeWidth={stacked ? 1 : 0} isAnimationActive={false}>{data.map((_, k) => <Cell key={k} />)}</Bar>)}
        </BarChart>
      </ResponsiveContainer>
    </Frame>
  );
}
export function Spark({ values, width = 120, height = 34, hue = 0 }: { values: number[]; width?: number; height?: number; hue?: number }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), pt = values.map((v, i) => `${((i / (values.length - 1)) * (width - 6) + 3).toFixed(1)},${(height - 4 - ((v - lo) / (hi - lo || 1)) * (height - 8)).toFixed(1)}`);
  const [lx, ly] = pt.at(-1)!.split(",");
  return <svg width={width} height={height} aria-hidden><polyline points={pt.join(" ")} fill="none" stroke={HUES[hue]} strokeWidth="2" strokeLinejoin="round" /><circle cx={lx} cy={ly} r="3" fill={HUES[hue]} /></svg>;
}
