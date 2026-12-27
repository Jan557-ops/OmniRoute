import { useId } from "react";
import type { Any } from "./api.tsx";

/** Alle Pokale und Trikots sind eigene Zeichnungen, keine Nachbildungen echter Trophäen, Wappen oder Trikots. */
export type Cup = "schale" | "pokal" | "henkel" | "supercup" | "welt" | "ball" | "schuh" | "stern" | "tafel";
export function cupOf(kind: string, name: string): Cup {
  const n = name.toLowerCase();
  if (kind !== "title") return /torsch|torj|schützenk|golden boot|goldener schuh|scorer/.test(n) ? "schuh" : /ballon|weltfuß|fußballer des jahres|goldener ball/.test(n) ? "ball" : /spieler|player|mvp|talent|golden boy|trainer|elf|team/.test(n) ? "stern" : "tafel";
  if (/super\s?(cup|coupe|copa)|supercopa|supercoppa|trophée des champions|shield/.test(n)) return "supercup";
  if (/weltmeister|europameister|nations|world cup|klub-wm|club world/.test(n)) return "welt";
  if (/champions league|europa league|conference|libertadores/.test(n)) return "henkel";
  return /bundesliga|liga|ligue|serie|league|meister|eredivisie|division/.test(n) ? "schale" : "pokal";
}
export function Trophy({ type, size = 120 }: { type: Cup; size?: number }) {
  const id = useId(), gold = !["schale", "henkel", "supercup"].includes(type), [a, b, c] = gold ? ["#fff0bd", "#eeb93f", "#8a5a14"] : ["#ffffff", "#bcc8d3", "#5d6b79"], m = `url(#${id})`, edge = { stroke: c, strokeWidth: 1.2, strokeLinejoin: "round" as const };
  const base = <><path d="M40 112h40l4 12H36Z" fill="#2b2118" stroke="#120d08" strokeWidth="1" /><rect x="33" y="123" width="54" height="9" rx="2" fill="#3a2d20" stroke="#120d08" strokeWidth="1" /><rect x="48" y="115.500" width="24" height="5" rx="1" fill={m} /></>, shine = <path d="M47 24c-2 16 0 30 5 40" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />;
  const star = (x: number, y: number, r: number) => <path d={Array.from({ length: 10 }, (_, i) => { const q = -Math.PI / 2 + (i * Math.PI) / 5, l = i % 2 ? r * 0.45 : r; return `${i ? "L" : "M"}${(x + Math.cos(q) * l).toFixed(1)} ${(y + Math.sin(q) * l).toFixed(1)}`; }).join("") + "Z"} fill={m} {...edge} />;
  return (
    <svg width={size} height={(size * 140) / 120} viewBox="0 0 120 140" aria-hidden className="shrink-0">
      <defs><linearGradient id={id} x1="0" x2="1" y1="0" y2=".5"><stop offset="0" stopColor={c} /><stop offset=".22" stopColor={b} /><stop offset=".42" stopColor={a} /><stop offset=".62" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient></defs>
      <ellipse cx="60" cy="133" rx="38" ry="4" fill="#000" opacity=".35" />
      {type === "schale" && <><circle cx="60" cy="58" r="46" fill={m} {...edge} /><circle cx="60" cy="58" r="36" fill="none" stroke={c} strokeWidth="1.200" /><circle cx="60" cy="58" r="17" fill="none" stroke={c} strokeWidth="1.200" />{Array.from({ length: 12 }, (_, i) => <g key={i} transform={`rotate(${i * 30} 60 58)`}><path d="M60 23v17" stroke={c} strokeWidth="1" /><circle cx="60" cy="17" r="2.600" fill={i % 3 ? a : "#f6c85f"} stroke={c} strokeWidth=".8" /></g>)}{star(60, 58, 12)}<path d="M44 103h32l5 20H39Z" fill="#2b2118" stroke="#120d08" /><rect x="33" y="123" width="54" height="9" rx="2" fill="#3a2d20" stroke="#120d08" /></>}
      {type === "pokal" && <><path d="M36 26C14 24 14 56 42 60M84 26c22-2 22 30-6 34" fill="none" stroke={b} strokeWidth="6" strokeLinecap="round" /><path d="M34 16h52c0 34-8 54-26 58-18-4-26-24-26-58Z" fill={m} {...edge} /><ellipse cx="60" cy="16" rx="26" ry="5" fill={a} {...edge} /><path d="M55 74h10l3 24 9 14H43l9-14Z" fill={m} {...edge} />{shine}{star(60, 42, 9)}{base}</>}
      {type === "henkel" && <><path d="M41 22C8 14 10 66 48 78M79 22c33-8 31 44-7 56" fill="none" stroke={b} strokeWidth="7" strokeLinecap="round" /><path d="M38 12h44l-5 22c5 22 0 42-13 50v14h9l5 14H42l5-14h9V84c-13-8-18-28-13-50Z" fill={m} {...edge} /><path d="M43 34h34" stroke={c} strokeWidth="1.200" />{star(60, 56, 9)}{base}</>}
      {type === "supercup" && <><path d="M46 10h28l-7 34 10 30c0 14-7 24-12 38H55C50 98 43 88 43 74l10-30Z" fill={m} {...edge} /><path d="M53 44h14M43 74h34" stroke={c} strokeWidth="1.200" /><path d="M52 16c1 12 3 20 5 27" stroke="#fff" strokeOpacity=".7" strokeWidth="2.500" fill="none" strokeLinecap="round" />{star(60, 62, 7)}{base}</>}
      {type === "welt" && <><path d="M46 112c0-20-8-28-10-44 10 8 14 10 24 10s14-2 24-10c-2 16-10 24-10 44Z" fill={m} {...edge} /><circle cx="60" cy="42" r="29" fill={m} {...edge} /><path d="M31 42h58M60 13c-16 16-16 42 0 58M60 13c16 16 16 42 0 58M37 25c14 7 32 7 46 0M37 59c14-7 32-7 46 0" fill="none" stroke={c} strokeWidth="1.200" />{base}</>}
      {type === "ball" && <><circle cx="60" cy="54" r="40" fill={m} {...edge} /><path d="m60 38 15 11-6 18H51l-6-18Z" fill={c} opacity=".55" /><path d="M60 38V15M75 49l21-9M69 67l13 20M51 67 38 87M45 49l-21-9" stroke={c} strokeWidth="1.600" /><path d="M36 34c5-8 11-12 18-14" stroke="#fff" strokeOpacity=".8" strokeWidth="3.500" fill="none" strokeLinecap="round" /><path d="M48 92h24l4 20H44Z" fill={m} {...edge} />{base}</>}
      {type === "schuh" && <><path d="M22 58c-1-14 6-24 14-26l10 2c3 12 10 18 22 22l22 7c9 3 13 9 12 17l-1 4H24c-3-8-2-17-2-26Z" fill={m} {...edge} /><path d="M50 46l8-7M57 52l8-7M65 56l7-7" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" /><path d="M23 76h79" stroke={c} strokeWidth="1.400" />{[30, 44, 74, 90].map((x) => <rect key={x} x={x} y="84" width="7" height="7" rx="2" fill={b} stroke={c} />)}<path d="M54 91h12l4 21H50Z" fill={m} {...edge} />{base}</>}
      {type === "stern" && <>{star(60, 48, 38)}<path d="M54 74h12l6 38H48Z" fill={m} {...edge} />{base}</>}
      {type === "tafel" && <><path d="M28 14h64v58c0 16-18 24-32 32-14-8-32-16-32-32Z" fill="#3a2d20" stroke="#120d08" /><path d="M35 21h50v49c0 12-14 18-25 25-11-7-25-13-25-25Z" fill={m} {...edge} />{star(60, 46, 14)}<path d="M46 70h28M50 77h20" stroke={c} strokeWidth="1.600" />{base}</>}
    </svg>
  );
}
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]; return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
/** Trikot von hinten in den Vereinsfarben. look wählt eins von sechs einfachen Mustern. */
export function Shirt({ j, size = 230 }: { j: Any; size?: number }) {
  const id = useId(), a: string = /^#[0-9a-f]{6}$/i.test(j.color1) ? j.color1 : "#3a4754", b: string = /^#[0-9a-f]{6}$/i.test(j.color2) ? j.color2 : "#eef2f5", busy = [1, 2].includes(j.look), ink = Math.abs(lum(a) - lum(b)) > 0.3 && !busy ? b : lum(a) > 0.55 ? "#14181d" : "#ffffff", halo = busy ? (ink === "#ffffff" ? "#14181d" : "#ffffff") : "none";
  const body = "M70 22 96 12c8 9 40 9 48 0l26 10 46 34-24 38-20-12v136H68V82L48 94 24 56Z", name = String(j.who ?? "").trim().split(/\s+/).at(-1)!.toUpperCase().slice(0, 13);
  return (
    <svg width={size} height={(size * 232) / 240} viewBox="0 0 240 232" role="img" aria-label={`Trikot ${j.team}${j.who ? `, ${j.who}` : ""}${j.number ? `, Nummer ${j.number}` : ""}`} className="block">
      <defs><clipPath id={id}><path d={body} /></clipPath><linearGradient id={`${id}g`} x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".28" /><stop offset=".3" stopColor="#fff" stopOpacity=".07" /><stop offset=".62" stopColor="#000" stopOpacity=".02" /><stop offset="1" stopColor="#000" stopOpacity=".32" /></linearGradient></defs>
      <g clipPath={`url(#${id})`}>
        <rect width="240" height="232" fill={a} />
        {j.look === 1 && [68, 108, 148].map((x) => <rect key={x} x={x + 10} width="17" height="232" fill={b} />)}
        {j.look === 2 && [92, 132, 172].map((y) => <rect key={y} y={y} width="240" height="19" fill={b} />)}
        {j.look === 3 && <path d="M60 236 158 0h22L82 236Z" fill={b} opacity=".85" />}
        {j.look === 4 && <><path d="M0 0h68v232H0ZM172 0h68v232h-68Z" fill={b} /></>}
        {j.look === 5 && <path d="M0 0h240v50H0Z" fill={b} opacity=".9" />}
        <path d="M24 56 48 94l6-4L31 51ZM216 56l-24 38-6-4 23-39Z" fill={j.look === 4 ? a : b} /><path d="M68 211h104v7H68Z" fill={b} />
        <rect width="240" height="232" fill={`url(#${id}g)`} />
        <path d="M68 82c6 20 6 40 2 60M172 82c-6 20-6 40-2 60M92 218c4-14 3-26 0-36" fill="none" stroke="#000" strokeOpacity=".18" strokeWidth="3" />
      </g>
      <path d="M96 12c8 9 40 9 48 0" fill="none" stroke={b} strokeWidth="5" /><path d={body} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="1.500" strokeLinejoin="round" />
      <g fill={j.look === 5 && lum(b) > 0.55 ? "#14181d" : j.look === 5 ? "#ffffff" : ink} stroke={halo} strokeWidth={busy ? 3 : 0} paintOrder="stroke" fontFamily="Archivo Variable, sans-serif" textAnchor="middle" fontWeight="800">{name && <text x="120" y="50" fontSize={name.length > 9 ? 13 : 16} letterSpacing="1">{name}</text>}</g>
      {j.number && <text x="120" y="144" fontSize="84" fill={ink} stroke={halo} strokeWidth={busy ? 5 : 0} paintOrder="stroke" fontFamily="Archivo Variable, sans-serif" fontWeight="800" textAnchor="middle" style={{ fontStretch: "85%" }}>{j.number}</text>}
    </svg>
  );
}
