import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { audio } from '../audio/AudioManager';
import { getState } from '../store/store';

interface Unit { x0: number; x1: number; y0: number; y1: number; space: boolean; pause: number }
interface Line { x: number; top: number; bottom: number; units: Unit[] }

/** Misst jedes Zeichen (und jeden Formelteil) an seiner gesetzten Position. */
function measure(root: HTMLElement): Line[] {
  const box = root.getBoundingClientRect();
  const units: Unit[] = [];
  const add = (r: DOMRect, ch: string) => {
    if (!r.width || !r.height) return;
    units.push({
      x0: r.left - box.left, x1: r.right - box.left, y0: r.top - box.top, y1: r.bottom - box.top,
      space: ch === ' ', pause: /[,;:]/.test(ch) ? 110 : /[.?!]/.test(ch) ? 170 : 0,
    });
  };
  const range = document.createRange();
  const walk = (node: Node) => {
    if (node instanceof HTMLElement && node.dataset.atom !== undefined) return add(node.getBoundingClientRect(), 'x');
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent ?? '';
      for (let i = 0; i < t.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rects = range.getClientRects();
        if (rects.length) add(rects[rects.length - 1], t[i]);
      }
      return;
    }
    node.childNodes.forEach(walk);
  };
  walk(root);
  const lines: Line[] = [];
  for (const u of units) {
    const line = lines.at(-1);
    const mid = (u.y0 + u.y1) / 2;
    if (line && mid > line.top && mid < line.bottom && u.x1 > line.units.at(-1)!.x0) {
      line.units.push(u);
      line.top = Math.min(line.top, u.y0);
      line.bottom = Math.max(line.bottom, u.y1);
    } else lines.push({ x: u.x0, top: u.y0, bottom: u.y1, units: [u] });
  }
  return lines;
}

const TEMPO = { langsam: 1.55, normal: 1, schnell: 0.55 } as const;
const MAX_MS = 7500;

interface Props {
  children: ReactNode;
  className?: string;
  /** false: Text steht sofort da. */
  write?: boolean;
  delay?: number;
  speed?: number;
  sound?: boolean;
  /** Schrift verkleinern, bis der Text in diese Höhe (rem) passt. */
  fit?: { max: number; min: number; height: number };
  onDone?: () => void;
}

/** Text, der wie von unsichtbarer Hand mit Kreide geschrieben wird. */
export function ChalkText({ children, className = '', write = true, delay = 0, speed = 1, sound = true, fit, onDone }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const dust = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useLayoutEffect(() => {
    const box = inner.current;
    if (!fit || !box) return;
    const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
    const apply = () => {
      for (let size = fit.max; size >= fit.min; size -= 0.2) {
        box.style.fontSize = `${size}rem`;
        if (box.scrollHeight <= fit.height * rem() && box.scrollWidth <= box.clientWidth + 1) break;
      }
    };
    apply();
    void document.fonts.ready.then(apply);
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [fit?.max, fit?.min, fit?.height, children]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = outer.current;
    const text = inner.current;
    const settings = getState().settings;
    if (!el || !text) return;
    if (!write || !settings.animations) { done.current?.(); return; }
    el.style.opacity = '0';
    let raf = 0;
    let alive = true;
    let soundOn = false;
    const skipAt = getState().skipAnim;
    const quiet = () => { if (soundOn) { audio.chalkOff(); soundOn = false; } };
    const finish = () => {
      quiet();
      el.style.maskImage = el.style.webkitMaskImage = '';
      el.style.opacity = '1';
      if (tip.current) tip.current.style.opacity = '0';
      done.current?.();
    };

    void document.fonts.ready.then(() => {
      if (!alive) return;
      const lines = measure(text);
      const steps: { line: Line; unit: Unit; from: number; to: number }[] = [];
      let clock = delay;
      const base = 46 * TEMPO[settings.tempo] / speed;
      for (const line of lines) {
        for (const unit of line.units) {
          const ms = unit.space ? base * 0.5 : base * (0.7 + Math.random() * 0.75);
          steps.push({ line, unit, from: clock, to: clock + ms });
          clock += ms + unit.pause * TEMPO[settings.tempo] / speed;
        }
        clock += 130 / speed;
      }
      if (!steps.length) return finish();
      const total = clock - delay;
      const squeeze = Math.min(1, (MAX_MS * TEMPO[settings.tempo]) / total);
      const g = dust.current?.getContext('2d') ?? null;
      const cv = dust.current;
      if (cv) { cv.width = Math.ceil(el.clientWidth); cv.height = Math.ceil(el.clientHeight + 60); }
      const bits: { x: number; y: number; vx: number; vy: number; life: number; r: number }[] = [];
      const start = performance.now();
      let i = 0;
      let lastFrame = start;
      const pad = 6;

      const frame = (now: number) => {
        if (!alive) return;
        if (getState().skipAnim !== skipAt) return finish();
        // Im Hintergrund oder bei Pause steht die Kreide still.
        const t = delay + (now - start - delay) / (now - start > delay ? squeeze : 1);
        while (i < steps.length && t >= steps[i].to) i++;
        const writing = i < steps.length && t >= steps[i].from;
        const s = steps[Math.min(i, steps.length - 1)];
        const k = Math.min(1, Math.max(0, (t - s.from) / (s.to - s.from)));
        const x = i >= steps.length ? s.unit.x1 : s.unit.x0 + (s.unit.x1 - s.unit.x0) * k;
        const top = s.line.top;
        const h = s.line.bottom - top;
        const li = lines.indexOf(s.line);
        // Zeilen überlappen sich (Ober- und Unterlängen), daher in der Mitte trennen.
        const cut = li > 0 ? (lines[li - 1].bottom + top) / 2 : -40;
        const w = Math.max(0, x - s.line.x + pad);
        const mask = `linear-gradient(#000,#000), linear-gradient(90deg,#000 calc(100% - ${pad * 1.6}px),transparent)`;
        el.style.maskImage = el.style.webkitMaskImage = mask;
        el.style.maskRepeat = 'no-repeat';
        el.style.maskSize = `300% ${Math.max(0, cut + 40)}px, ${w + 20}px ${h + 80}px`;
        el.style.maskPosition = `0 -40px, ${s.line.x - 20}px ${cut}px`;
        el.style.opacity = t >= delay ? '1' : '0';

        const wob = Math.sin(now / 34) * h * 0.17 + Math.sin(now / 15) * h * 0.05;
        const cy = top + h * 0.56 + (writing && !s.unit.space ? wob : -h * 0.05);
        if (tip.current) {
          tip.current.style.opacity = t >= delay - 200 ? '1' : '0';
          tip.current.style.transform = `translate(${x}px, ${cy}px) rotate(${Math.sin(now / 60) * 4}deg)`;
        }
        if (sound) {
          const scratch = writing && !s.unit.space;
          if (scratch && !soundOn) { audio.chalkOn(); soundOn = true; }
          if (!writing && i < steps.length && t < steps[i].from - 60) quiet();
        }
        if (g && cv) {
          const dt = Math.min(40, now - lastFrame) / 16;
          if (writing && !s.unit.space && Math.random() < 0.75 * dt)
            bits.push({ x, y: cy + h * 0.14, vx: (Math.random() - 0.5) * 0.7, vy: 0.2 + Math.random() * 0.6, life: 1, r: h * (0.006 + Math.random() * 0.012) });
          g.clearRect(0, 0, cv.width, cv.height);
          for (let b = bits.length - 1; b >= 0; b--) {
            const p = bits[b];
            p.vy += 0.035 * dt; p.x += p.vx * dt; p.y += p.vy * dt * (h / 60); p.life -= 0.022 * dt;
            if (p.life <= 0) { bits.splice(b, 1); continue; }
            g.fillStyle = `rgba(244,241,228,${p.life * 0.6})`;
            g.fillRect(p.x, p.y, p.r * 2, p.r * 2);
          }
        }
        lastFrame = now;
        if (i >= steps.length) return finish();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => { alive = false; cancelAnimationFrame(raf); quiet(); };
    // Der Text wird genau einmal beim Einblenden geschrieben.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`chalk-wrap ${className}`}>
      <div ref={outer}><div ref={inner} className="chalk">{children}</div></div>
      <canvas ref={dust} className="chalk-dust" aria-hidden />
      <div ref={tip} className="chalk-tip" aria-hidden />
    </div>
  );
}
