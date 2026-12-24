import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/AudioManager';
import type { WrongVariant } from '../game/types';
import { ChalkText } from './ChalkText';

export type Shake = (strength: number, ms: number) => void;
interface Props { variant: WrongVariant; reduced: boolean; shake: Shake; onEnd: () => void }

const HIT = 1.25;

function useTimeline(steps: [ms: number, fn: () => void][]) {
  useEffect(() => {
    const ids = steps.map(([ms, fn]) => setTimeout(fn, ms));
    return () => ids.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

export function WrongFx(p: Props) {
  if (p.variant === 'keys') return <KeyThrow {...p} />;
  if (p.variant === 'ruler') return <RulerSmack {...p} />;
  return <PlainWrong onEnd={p.onEnd} />;
}

function PlainWrong({ onEnd }: { onEnd: () => void }) {
  useTimeline([[1900, onEnd]]);
  return <div className="fx"><FalschText /></div>;
}

function FalschText({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div className="falsch" initial={{ scale: 1.25, rotate: -9, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={{ delay, duration: 0.16 }}>
      <ChalkText delay={delay * 1000} speed={1.7}>FALSCH!</ChalkText>
      <svg viewBox="0 0 400 30" aria-hidden><path pathLength={1} style={{ '--d': `${delay + 0.35}s` } as React.CSSProperties} d="M6 18C120 6 260 22 394 8M20 25C150 16 280 28 380 18" /></svg>
    </motion.div>
  );
}

/* ---------- Animation A: Schlüsselbund ---------- */
function KeyThrow({ reduced, shake, onEnd }: Props) {
  const [hit, setHit] = useState(false);
  const [healing, setHealing] = useState(false);
  useTimeline([
    [120, () => audio.play('schluessel')],
    [HIT * 1000, () => { setHit(true); audio.play('glas'); shake(reduced ? 0.3 : 1, reduced ? 250 : 650); }],
    [reduced ? 3000 : 4300, () => setHealing(true)],
    [reduced ? 3600 : 5100, onEnd],
  ]);
  const size = reduced ? 3.2 : 6.4;
  return (
    <div className="fx keys-fx">
      <motion.div
        className="keyring"
        style={{ filter: hit ? 'none' : undefined }}
        initial={{ left: '91%', top: '84%', scale: 0.34, rotate: -12, opacity: 0 }}
        animate={{
          left: ['91%', '91%', '88%', '50%', '51%', '53%'],
          top: ['84%', '78%', '66%', '45%', '58%', '165%'],
          scale: [0.34, 0.4, 0.5, size, size * 0.62, size * 0.5],
          rotate: [-12, 16, -22, reduced ? 200 : 700, reduced ? 214 : 742, reduced ? 260 : 830],
          rotateY: [0, 20, 40, reduced ? 0 : 360, 372, 420],
          opacity: [0, 1, 1, 1, 1, 1],
        }}
        transition={{ duration: 2.15, times: [0, 0.13, 0.3, HIT / 2.15, 0.7, 1], ease: ['easeOut', 'easeInOut', 'easeIn', 'easeOut', 'easeIn'] }}
      ><Keyring /></motion.div>
      {hit && (
        <motion.div className="glass" animate={{ opacity: healing ? 0 : 1 }} transition={{ duration: 0.7 }}>
          <Cracks small={reduced} />
          {!reduced && <div className="flash" />}
        </motion.div>
      )}
      {hit && <FalschText delay={0.9} />}
    </div>
  );
}

function Key({ rot, tone, bit }: { rot: number; tone: string; bit: string }) {
  return (
    <g transform={`rotate(${rot} 100 62)`}>
      <g transform="translate(100 84)" fill={`url(#${tone})`} stroke="#2a2013" strokeWidth="1.4" strokeLinejoin="round">
        <path fillRule="evenodd" d="M0 -8C-17 -8 -21 8 -15 18C-11 25 -5 27 -4 32H4C5 27 11 25 15 18C21 8 17 -8 0 -8ZM0 0C9 0 11 9 7 14C4 18 -4 18 -7 14C-11 9 -9 0 0 0Z" />
        <path d={`M-4.5 32H4.5V104H-4.5Z M-6.5 36H6.5V41H-6.5Z ${bit}`} />
        <path d="M-2 44V100" stroke="#fff" strokeOpacity=".5" strokeWidth="1.3" fill="none" />
      </g>
    </g>
  );
}

function Keyring() {
  return (
    <svg viewBox="-30 -4 260 220">
      <defs>
        <linearGradient id="messing" x1="0" x2="1"><stop offset="0" stopColor="#6e4f1c" /><stop offset=".35" stopColor="#f0cf7a" /><stop offset=".6" stopColor="#c0923c" /><stop offset="1" stopColor="#5a3e12" /></linearGradient>
        <linearGradient id="stahl" x1="0" x2="1"><stop offset="0" stopColor="#4c5054" /><stop offset=".4" stopColor="#e6e9ea" /><stop offset=".65" stopColor="#9ba0a3" /><stop offset="1" stopColor="#3b3f42" /></linearGradient>
        <linearGradient id="eisen" x1="0" x2="1"><stop offset="0" stopColor="#2a2623" /><stop offset=".4" stopColor="#8b827a" /><stop offset="1" stopColor="#25211e" /></linearGradient>
      </defs>
      <g transform="rotate(72 100 62)">
        <path d="M94 88H106L116 112V160C116 166 84 166 84 160V112Z" fill="#7b2f22" stroke="#3b130c" strokeWidth="2" /><circle cx="100" cy="102" r="4" fill="#2a0e09" />
        <text x="100" y="138" fontSize="15" fill="#f0dcc0" textAnchor="middle" fontFamily="Jost" fontWeight="600" transform="rotate(90 100 134)">RAUM 12</text>
      </g>
      <Key rot={-62} tone="eisen" bit="M4.5 78H20V84H13V89H20V98H4.5Z" />
      <Key rot={-28} tone="messing" bit="M4.5 74H22V80H16V86H22V96H4.5Z" />
      <Key rot={36} tone="eisen" bit="M4.5 80H17V98H11V91H4.5Z" />
      <Key rot={4} tone="stahl" bit="M4.5 70H21V77H14V82H21V88H14V96H4.5Z" />
      <circle cx="100" cy="42" r="37" fill="none" stroke="#24272a" strokeWidth="8.5" /><circle cx="100" cy="42" r="37" fill="none" stroke="url(#stahl)" strokeWidth="6" />
      <path d="M72 24A34 34 0 0 1 104 8" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity=".85" />
    </svg>
  );
}

/** Zufälliges Bruchbild: strahlenförmige Risse, Querbrüche und spiegelnde Scherben. */
function Cracks({ small }: { small: boolean }) {
  const art = useMemo(() => {
    const rnd = Math.random;
    const cx = 800; const cy = 420;
    const n = small ? 11 : 19;
    const radii = small ? [0, 26, 62, 120, 200, 300] : [0, 24, 58, 118, 205, 340, 540, 820, 1250];
    const rays = Array.from({ length: n }, (_, i) => {
      let a = ((i + (rnd() - 0.5) * 0.62) / n) * Math.PI * 2;
      return radii.map((r, k) => {
        a += (rnd() - 0.5) * (k < 3 ? 0.12 : 0.075);
        const q = r * (1 + (rnd() - 0.5) * 0.2);
        return [cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.94] as const;
      });
    });
    const P = (p: readonly [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const shards: { d: string; fill: string }[] = [];
    const cross: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = rays[i]; const b = rays[(i + 1) % n];
      for (let k = 1; k < radii.length; k++) {
        const light = rnd();
        shards.push({
          d: `M${P(a[k - 1])}L${P(a[k])}L${P(b[k])}L${P(b[k - 1])}Z`,
          fill: light > 0.55 ? `rgba(255,255,255,${((light - 0.5) * (k < 3 ? 0.75 : 0.3)).toFixed(3)})` : `rgba(4,14,12,${(light * (k < 3 ? 0.62 : 0.3)).toFixed(3)})`,
        });
        if (k < 4 || rnd() > 0.38) {
          const mx = (a[k][0] + b[k][0]) / 2 + (rnd() - 0.5) * radii[k] * 0.07;
          const my = (a[k][1] + b[k][1]) / 2 + (rnd() - 0.5) * radii[k] * 0.07;
          cross.push(`M${P(a[k])}L${P([mx, my])}L${P(b[k])}`);
        }
        if (rnd() > 0.72 && k > 2) cross.push(`M${P(a[k])}L${P(b[k - 1])}`);
      }
    }
    const fall = Array.from({ length: small ? 6 : 20 }, () => {
      const s = 12 + rnd() * 38;
      return {
        x: cx + (rnd() - 0.5) * 300, y: cy + (rnd() - 0.5) * 200, dx: (rnd() - 0.5) * 640, r: (rnd() - 0.5) * 900, t: 0.7 + rnd() * 0.8,
        d: `M0 ${-s}L${s * (0.4 + rnd() * 0.5)} ${s * rnd() * 0.6}L${-s * (0.2 + rnd() * 0.6)} ${s * 0.8}Z`,
      };
    });
    return { rays: rays.map((r) => r.map((p, k) => `${k ? 'L' : 'M'}${P(p)}`).join('')), cross, shards, fall };
  }, [small]);
  return (
    <svg className="cracks" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {art.shards.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
      <g fill="none" strokeLinejoin="bevel">
        <g stroke="#04100c" strokeOpacity=".75" transform="translate(1.8 2.2)">{art.rays.map((d, i) => <path key={i} d={d} strokeWidth="3.4" />)}{art.cross.map((d, i) => <path key={i} d={d} strokeWidth="2" />)}</g>
        <g stroke="#f7fffb">{art.rays.map((d, i) => <path key={i} d={d} strokeWidth={1.5 + (i % 3) * 0.7} strokeOpacity=".95" />)}{art.cross.map((d, i) => <path key={i} d={d} strokeWidth="1.2" strokeOpacity=".8" />)}</g>
      </g>
      <circle cx="800" cy="420" r="11" fill="#030806" /><circle cx="800" cy="420" r="20" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="6" strokeDasharray="7 3 13 4" />
      {art.fall.map((f, i) => (
        <motion.g key={i} initial={{ x: f.x, y: f.y, rotate: 0 }} animate={{ x: f.x + f.dx, y: 1100, rotate: f.r }} transition={{ duration: f.t, ease: 'easeIn' }}>
          <path d={f.d} fill="rgba(235,250,245,.55)" stroke="#fff" strokeWidth="1.4" />
        </motion.g>
      ))}
    </svg>
  );
}

/* ---------- Animation B: Holzlineal ---------- */
function RulerSmack({ reduced, shake, onEnd }: Props) {
  const [hit, setHit] = useState(false);
  const T = 2.5;
  const at = 1.32;
  useTimeline([
    [at * 1000 - 205, () => audio.play('lineal')],
    [at * 1000, () => { setHit(true); shake(reduced ? 0.25 : 0.9, reduced ? 220 : 480); }],
    [reduced ? 2800 : 3500, onEnd],
  ]);
  const back = reduced ? 26 : 37;
  const swing = {
    rotate: [14, 14, back, back + 4, -9, -5, -9, -8, 38],
    x: ['60%', '0%', '0%', '0%', '0%', '0%', '0%', '0%', '75%'],
  };
  const timing = { duration: T, times: [0, 0.14, 0.38, 0.475, at / T, 0.56, 0.6, 0.76, 1], ease: 'easeInOut' as const };
  return (
    <div className="fx ruler-fx">
      {!reduced && [0.045, 0.03, 0.015].map((lag, i) => (
        <motion.div key={lag} className="ruler ghost" initial={{ rotate: 18, x: '60%', opacity: 0 }}
          animate={{ ...swing, opacity: [0, 0, 0, 0.1 + i * 0.09, 0.16 + i * 0.09, 0, 0, 0, 0] }} transition={{ ...timing, delay: lag }}><Ruler /></motion.div>
      ))}
      <motion.div className="ruler" initial={{ rotate: 14, x: '60%' }} animate={swing} transition={timing}><Ruler /></motion.div>
      {hit && (
        <>
          {!reduced && (
            <svg className="impact" viewBox="-200 -200 400 400" aria-hidden>
              {Array.from({ length: 16 }, (_, i) => {
                const a = (i / 16) * Math.PI * 2 + 0.1; const r = i % 2 ? 190 : 145;
                return <path key={i} pathLength={1} d={`M${Math.cos(a) * 70} ${Math.sin(a) * 70}L${Math.cos(a) * r} ${Math.sin(a) * r}`} />;
              })}
            </svg>
          )}
          <FalschText delay={0.18} />
        </>
      )}
    </div>
  );
}

function Ruler() {
  return (
    <svg viewBox="0 0 1300 104">
      <defs>
        <linearGradient id="buche" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f0cf90" /><stop offset=".1" stopColor="#dfb36a" /><stop offset=".8" stopColor="#c8954c" /><stop offset="1" stopColor="#8a5c25" /></linearGradient>
      </defs>
      <rect x="2" y="3" width="1296" height="98" rx="5" fill="url(#buche)" stroke="#6b4417" strokeWidth="2.5" />
      {[24, 38, 52, 63, 74, 87].map((y, i) => <path key={y} d={`M6 ${y}C300 ${y + (i % 2 ? 7 : -5)} 800 ${y - 6} 1294 ${y + 2}`} stroke="#8a5a22" strokeOpacity=".32" strokeWidth={1 + (i % 3)} fill="none" />)}
      {Array.from({ length: 101 }, (_, i) => <path key={i} d={`M${30 + i * 12} 4V${i % 10 === 0 ? 40 : i % 5 === 0 ? 30 : 20}`} stroke="#33200a" strokeWidth={i % 10 ? 1.6 : 2.8} />)}
      {Array.from({ length: 10 }, (_, i) => <text key={i} x={30 + (i + 1) * 120} y="64" textAnchor="middle" fontSize="24" fontFamily="Jost" fontWeight="600" fill="#33200a">{(i + 1) * 10}</text>)}
      <circle cx="1268" cy="76" r="9" fill="#3a230a" /><text x="60" y="86" fontSize="17" fontFamily="Jost" fill="#4d3010" letterSpacing="3">BUCHE · 1 METER · LEHRMITTEL</text>
    </svg>
  );
}
