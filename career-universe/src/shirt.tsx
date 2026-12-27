import { useId, type ReactNode } from "react";
import type { Any } from "./api.tsx";

/** Trikots sind eigene Zeichnungen in den Farben des Vereins, ohne Wappen, Sponsoren und Herstellerzeichen. */
const hex = (c: unknown, or: string) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? String(c) : or);
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const lum = (h: string) => { const [r, g, b] = rgb(h); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
const TORSO = "M82 22C94 30 146 30 158 22L177 31C173 58 173 78 176 98C179 140 179 192 181 240C150 249 90 249 59 240C61 192 61 140 64 98C67 78 67 58 63 31Z";
const LEFT = "M66 29C46 36 33 50 25 71L8 118C20 128 35 134 50 135L65 100C68 78 69 52 66 29Z", RIGHT = "M174 29C194 36 207 50 215 71L232 118C220 128 205 134 190 135L175 100C172 78 171 52 174 29Z";
const CUFF_L = "M8 118C20 128 35 134 50 135L54 126C40 124 25 118 12 108Z", CUFF_R = "M232 118C220 128 205 134 190 135L186 126C200 124 215 118 228 108Z";
const bars = (n: number, w: number, from = 60, to = 180) => Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n - w / 2);

/** Das Muster auf dem Rumpf. a ist die Grundfarbe und schon gemalt. */
function Pattern({ p, b }: { p: string; b: string }): ReactNode {
  switch (p) {
    case "stripes": return bars(4, 15, 45, 195).map((x) => <rect key={x} x={x} y="0" width="17" height="260" fill={b} />);
    case "wide": return bars(4, 2).map((x) => <rect key={x} x={x} y="0" width="2.200" height="260" fill={b} />);
    case "pin": return bars(13, 2).map((x) => <rect key={x} x={x} y="0" width="2" height="260" fill={b} />);
    case "hoops": return [44, 88, 132, 176, 220].map((y) => <rect key={y} y={y} width="240" height="22" fill={b} />);
    case "halves": return <rect x="120" width="120" height="260" fill={b} />;
    case "quarters": return <><rect width="120" height="130" fill={b} /><rect x="120" y="130" width="120" height="130" fill={b} /></>;
    case "sash": return <path d="M52 62 84 20 190 196 178 246Z" fill={b} />;
    case "diag": return <path d="M180 14 180 252 56 252Z" fill={b} />;
    case "band": return <rect y="104" width="240" height="34" fill={b} />;
    case "line": return <><rect y="108" width="240" height="6" fill="#14161a" /><rect y="114" width="240" height="6" fill={b} /></>;
    case "centre": return <><rect x="98" width="44" height="260" fill={b} /><path d="M95 0v260M145 0v260" stroke="#f4f4f4" strokeWidth="3" /></>;
    case "block": return <rect x="88" width="64" height="260" fill={b} />;
    case "cross": return <><rect x="108" width="24" height="260" fill={b} /><rect y="92" width="240" height="24" fill={b} /></>;
    case "rays": return [[118, 122, 106, 134], [94, 97, 66, 90], [143, 146, 150, 174], [74, 76, 40, 56], [164, 166, 184, 200]].map(([x1, x2, x3, x4]) => <path key={x1} d={`M${x1} 40H${x2}L${x4} 252H${x3}Z`} fill={b} />);
    case "tone": return Array.from({ length: 12 }, (_, i) => <path key={i} d={`M50 ${22 + i * 20}l35 12 35-12 35 12 35-12v9l-35 12-35-12-35 12-35-12Z`} fill={b} opacity=".8" />);
    case "diamond": return <path d={Array.from({ length: 16 }, (_, i) => `M${-120 + i * 24} 0L${140 + i * 24} 260M${360 - i * 24} 0L${100 - i * 24} 260`).join("")} stroke={b} strokeWidth="2" fill="none" />;
    case "check": return Array.from({ length: 48 }, (_, i) => { const c = i % 6, r = Math.floor(i / 6); return (c + r) % 2 ? null : <rect key={i} x={54 + c * 22} y={12 + r * 30} width="22" height="30" fill={b} />; });
    case "marble": return <g fill="none" stroke={b} strokeLinecap="round">{[[40, 62, 9], [70, 96, 4], [96, 104, 12], [130, 150, 6], [158, 168, 14], [196, 210, 7], [222, 226, 11]].map(([y, z, w]) => <path key={y} d={`M46 ${z! + 14}C84 ${y! - 14} 110 ${z! + 22} 142 ${y}S178 ${y! - 18} 196 ${y! + 4}`} strokeWidth={w} />)}</g>;
    case "brush": return <g fill={b}>{[["M56 66 118 40 104 60 62 84Z"], ["M100 92 184 54 176 74 116 106Z"], ["M58 132 126 104 108 130 70 150Z"], ["M112 168 184 126 180 150 128 182Z"], ["M58 206 112 176 96 206 64 224Z"], ["M116 236 184 196 182 222 140 246Z"]].map(([d]) => <path key={d} d={d} />)}</g>;
    case "swirl": return <><path d="M60 250C70 180 110 120 184 108V170C140 168 110 200 104 250Z" fill={b} /><path d="M120 250C124 214 146 196 184 190V204C156 210 140 226 138 250Z" fill="#dfe9f5" /></>;
    case "bolt": return <g fill="none" stroke={b} strokeLinejoin="round" strokeWidth="4"><path d="M66 34 88 62 84 80 112 112 120 134 104 160 108 182 76 222" /><path d="M174 34 152 66 156 82 130 110 120 134 138 162 134 186 166 224" /><path d="M88 62 100 52M152 66 142 54M104 160 84 154M138 162 160 152M108 182 122 204M134 186 124 214" strokeWidth="2.400" /></g>;
    default: return null;
  }
}
const BUSY = ["stripes", "hoops", "halves", "quarters", "sash", "diag", "band", "centre", "block", "cross", "rays", "check", "brush", "marble", "swirl", "bolt"];
/** Trikot in Vereinsfarben, von hinten mit Name und Nummer oder von vorn. */
export function Shirt({ j, size = 230, front = false }: { j: Any; size?: number; front?: boolean }) {
  const id = useId(), a = hex(j.color1, "#3a4754"), b = hex(j.color2, "#eef2f5"), sl = hex(j.sleeve, a), tr = hex(j.trim, b), p: string = j.pattern ?? "plain", busy = BUSY.includes(p) && Math.abs(lum(a) - lum(b)) > 0.12;
  // Auf unruhigem Grund bekommt die Beflockung einen Rand, damit man sie lesen kann.
  const mid = busy ? (lum(a) + lum(b)) / 2 : lum(a), ink = mid > 0.56 ? "#14161a" : "#ffffff", halo = busy ? (ink === "#ffffff" ? "#14161a" : "#ffffff") : "none", plain = !busy && Math.abs(lum(a) - lum(tr)) > 0.36 ? tr : ink;
  const name = String(j.who ?? "").trim().split(/\s+/).at(-1)!.toUpperCase().slice(0, 13), hoop = p === "hoops", font = { fontFamily: "Archivo Variable, sans-serif", fontWeight: 800, textAnchor: "middle" as const, paintOrder: "stroke" };
  return (
    <svg width={size} height={(size * 256) / 240} viewBox="0 0 240 256" role="img" aria-label={`${j.kit === "away" ? "Auswärtstrikot" : "Heimtrikot"} ${j.team}${j.who ? `, ${j.who}` : ""}${j.number ? `, Nummer ${j.number}` : ""}${front ? ", von vorn" : ""}`} className="block">
      <defs>
        <clipPath id={`${id}t`}><path d={TORSO} /></clipPath><clipPath id={`${id}s`}><path d={LEFT} /><path d={RIGHT} /></clipPath>
        <linearGradient id={`${id}g`} x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".36" /><stop offset=".16" stopColor="#000" stopOpacity=".08" /><stop offset=".36" stopColor="#fff" stopOpacity=".12" /><stop offset=".62" stopColor="#000" stopOpacity=".02" /><stop offset=".86" stopColor="#000" stopOpacity=".12" /><stop offset="1" stopColor="#000" stopOpacity=".4" /></linearGradient>
        <linearGradient id={`${id}v`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".1" /><stop offset=".4" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".24" /></linearGradient>
        <linearGradient id={`${id}l`} x1="1" x2="0" y1="0" y2=".6"><stop offset="0" stopColor="#000" stopOpacity=".3" /><stop offset=".45" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></linearGradient>
        <linearGradient id={`${id}r`} x1="0" x2="1" y1="0" y2=".6"><stop offset="0" stopColor="#000" stopOpacity=".34" /><stop offset=".45" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".34" /></linearGradient>
        <pattern id={`${id}m`} width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1.500" cy="1.500" r=".55" fill="#000" opacity=".13" /></pattern>
        <filter id={`${id}b`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.200" /></filter>
      </defs>
      <ellipse cx="120" cy="248" rx="66" ry="6" fill="#000" opacity=".34" filter={`url(#${id}b)`} />
      <g clipPath={`url(#${id}s)`}>
        <rect width="120" height="140" fill={sl} /><rect x="120" width="120" height="140" fill={p === "halves" && sl === a ? b : sl} />
        {hoop && [44, 88].map((y) => <rect key={y} y={y} width="240" height="22" fill={b} />)}
        <path d={CUFF_L} fill={tr} /><path d={CUFF_R} fill={tr} /><rect width="240" height="140" fill={`url(#${id}m)`} />
        <path d={LEFT} fill={`url(#${id}l)`} /><path d={RIGHT} fill={`url(#${id}r)`} />
        <g fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="5" filter={`url(#${id}b)`}><path d="M62 48C52 74 48 96 40 124M178 48C188 74 192 96 200 124" /><path d="M66 96C54 88 44 86 30 88M174 96C186 88 196 86 210 88" /></g>
      </g>
      <g clipPath={`url(#${id}t)`}>
        <rect width="240" height="256" fill={a} /><Pattern p={p} b={b} />
        <rect width="240" height="256" fill={`url(#${id}m)`} /><rect x="59" width="122" height="256" fill={`url(#${id}g)`} /><rect width="240" height="256" fill={`url(#${id}v)`} />
        <g fill="none" stroke="#000" strokeOpacity=".3" strokeWidth="6" strokeLinecap="round" filter={`url(#${id}b)`}><path d="M64 98C82 112 92 128 96 150M176 98C158 112 148 128 144 150" /><path d="M64 214C78 204 94 198 112 197M178 200C162 194 148 193 134 196M78 246C82 232 84 222 83 212M160 247C157 234 157 222 160 212" strokeOpacity=".2" /></g>
        <g fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="5" strokeLinecap="round" filter={`url(#${id}b)`}><path d="M74 100C92 116 100 132 102 152M70 224C84 214 98 209 112 208M172 212C160 206 148 204 138 206" /></g>
        <path d="M59 236C90 245 150 245 181 236" fill="none" stroke="#000" strokeOpacity=".25" strokeWidth="1.200" strokeDasharray="3 2" />
      </g>
      {front ? <><path d="M84 23C86 58 154 58 156 23C146 29 94 29 84 23Z" fill="#0b0d10" /><path d="M88 24C96 34 144 34 152 24C146 28 94 28 88 24Z" fill={a} /><path d="M88 24C96 34 144 34 152 24" fill="none" stroke={tr} strokeWidth="4" opacity=".75" /><path d="M83 22C85 60 155 60 157 22" fill="none" stroke={tr} strokeWidth="6.500" /><path d="M83 22C85 60 155 60 157 22" fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="1" /></>
        : <><path d="M82 22C94 31 146 31 158 22L154 17C144 24 96 24 86 17Z" fill={tr} stroke="#000" strokeOpacity=".3" strokeWidth=".8" /><path d="M64 33C84 44 156 44 176 33" fill="none" stroke="#000" strokeOpacity=".14" strokeWidth="1.200" /></>}
      <g fill="none" stroke="#000" strokeOpacity=".5" strokeWidth="1.400" strokeLinejoin="round"><path d={LEFT} /><path d={RIGHT} /><path d={TORSO} /></g>
      {front ? j.number && <text x="120" y="112" fontSize="30" fill={busy ? ink : plain} stroke={halo} strokeWidth={busy ? 4 : 0} {...font}>{j.number}</text>
        : <>{name && <text x="120" y="66" fontSize={name.length > 9 ? 13 : 16.5} letterSpacing="1.100" fill={busy ? ink : plain} stroke={halo} strokeWidth={busy ? 3.5 : 0} {...font}>{name}</text>}
          {j.number && <text x="120" y="153" fontSize="92" fill={busy ? ink : plain} stroke={halo} strokeWidth={busy ? 6 : 0} style={{ fontStretch: "84%" }} {...font}>{j.number}</text>}</>}
    </svg>
  );
}
