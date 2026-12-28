import { useEffect, useLayoutEffect } from "react";
import { lookOf, type Look, surfaces } from "../shared/looks.ts";

/** Färbt die ganze App ein. Beim Verlassen der Karriere steht wieder alles auf Standard. */
export function useLook(value: string) {
  useLayoutEffect(() => { const r = document.documentElement.style; for (const [k, v] of Object.entries(surfaces(value))) r.setProperty(`--color-${k}`, v); document.documentElement.dataset.look = value; }, [value]);
  useEffect(() => () => { const r = document.documentElement; for (const k of Object.keys(surfaces("standard"))) r.style.removeProperty(`--color-${k}`); delete r.dataset.look; }, []);
}
/** Eigener Sternenhimmel: feste Plätze, damit nichts flackert. */
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 61.803) % 100, y: ((i * 37.7) % 100) * 0.92, r: 0.35 + ((i * 7) % 10) / 12, o: 0.18 + ((i * 13) % 10) / 22 }));
export const starPath = (x: number, y: number, r: number) => { const p: string[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; p.push(`${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`); } return `M${p.join("L")}Z`; };
export function Pattern({ look, className }: { look: Look; className?: string }) {
  const { pattern: p, glow } = look; if (look.id === "standard") return null;
  return <div aria-hidden className={className} style={{ background: `radial-gradient(70% 60% at 82% -8%, ${glow}55, transparent 70%), radial-gradient(55% 45% at 0% 8%, ${glow}2e, transparent 70%)` }}>
    {p === "sterne" && <svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">{STARS.map((s, i) => <path key={i} d={starPath(s.x, s.y * 0.62, s.r)} fill="#fff" opacity={s.o * 0.55} />)}</svg>}
    {p === "streifen" && <div className="absolute inset-0" style={{ background: `repeating-linear-gradient(115deg, ${glow}12 0 46px, transparent 46px 132px)` }} />}
    {p === "netz" && <div className="absolute inset-0" style={{ background: `repeating-linear-gradient(60deg, ${glow}16 0 1px, transparent 1px 34px), repeating-linear-gradient(-60deg, ${glow}16 0 1px, transparent 1px 34px)`, maskImage: "linear-gradient(#000, transparent 80%)" }} />}
    {p === "licht" && <div className="absolute inset-0" style={{ background: `conic-gradient(from 200deg at 74% -12%, transparent 0 14deg, ${glow}1c 20deg, transparent 27deg 42deg, ${glow}16 48deg, transparent 56deg)` }} />}
  </div>;
}
export const Backdrop = ({ value }: { value: string }) => <Pattern look={lookOf(value)} className="fade-in pointer-events-none fixed inset-0 -z-10 overflow-hidden" />;
