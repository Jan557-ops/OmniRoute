import { useEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '../audio/AudioManager';
import { getState, useGame } from '../store/store';

interface Props {
  /** Ändert sich der Schlüssel, wird die Tafel gewischt und neu beschrieben. */
  id: string;
  children: ReactNode;
  /** Wartezeit vor dem Wischen, z. B. damit das eingekreiste Fach sichtbar ist. */
  linger?: number;
}

const WIPE_MS = 1050;
const STROKES = 3;

export function BoardSurface({ id, children, linger = 0 }: Props) {
  const skip = useGame().skipAnim;
  const [shown, setShown] = useState({ id, node: children });
  const layer = useRef<HTMLDivElement>(null);
  const sponge = useRef<HTMLDivElement>(null);
  const damp = useRef<HTMLDivElement>(null);
  const live = shown.id === id;
  const latest = useRef({ id, node: children });
  useEffect(() => { latest.current = { id, node: children }; });

  // Solange der Schlüssel gleich bleibt, folgt der gemerkte Inhalt den aktuellen Daten.
  const frozen = useRef(shown.node);
  useEffect(() => { if (live) frozen.current = children; });

  useEffect(() => {
    if (live) return;
    const el = layer.current;
    let raf = 0;
    let timer = 0;
    const swap = () => {
      if (el) el.style.maskImage = el.style.webkitMaskImage = '';
      if (sponge.current) sponge.current.style.opacity = '0';
      setShown(latest.current);
    };
    if (!getState().settings.animations || skip !== getState().skipAnim || !el) { timer = window.setTimeout(swap, 0); return () => clearTimeout(timer); }
    const wipe = () => {
      audio.play('schwamm');
      const start = performance.now();
      const W = el.clientWidth;
      const H = el.clientHeight;
      const band = H / STROKES;
      damp.current?.animate(
        [{ opacity: 0 }, { opacity: 0.55, offset: 0.35 }, { opacity: 0 }],
        { duration: WIPE_MS * 2.6, easing: 'ease-out' },
      );
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / WIPE_MS) * STROKES;
        const images: string[] = []; const sizes: string[] = []; const positions: string[] = [];
        for (let i = 0; i < STROKES; i++) {
          const p = Math.min(1, Math.max(0, t - i));
          const eased = p * p * (3 - 2 * p);
          const left = i % 2 === 0;
          const rest = W * (1 - eased);
          images.push(`linear-gradient(${left ? 270 : 90}deg,#000 calc(100% - 5rem),rgba(0,0,0,${p ? 0.12 : 1}))`);
          sizes.push(`${rest}px ${band + 1}px`);
          positions.push(`${left ? W - rest : 0}px ${i * band}px`);
        }
        el.style.maskImage = el.style.webkitMaskImage = images.join(',');
        el.style.maskRepeat = 'no-repeat';
        el.style.maskSize = sizes.join(',');
        el.style.maskPosition = positions.join(',');
        const i = Math.min(STROKES - 1, Math.floor(t));
        const p = Math.min(1, t - i);
        const eased = p * p * (3 - 2 * p);
        const x = (i % 2 === 0 ? eased : 1 - eased) * W;
        if (sponge.current) {
          sponge.current.style.opacity = '1';
          sponge.current.style.transform =
            `translate(${x}px, ${(i + 0.5) * band + Math.sin(p * Math.PI) * band * 0.12}px) translate(-50%,-50%) rotate(${(i % 2 ? -1 : 1) * (12 - p * 24)}deg)`;
        }
        if (t >= STROKES) return swap();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    timer = window.setTimeout(wipe, linger);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [live, id, skip]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={damp} className="board-damp" aria-hidden />
      <div ref={layer} key={shown.id} className="board-layer" inert={!live}>{live ? children : frozen.current}</div>
      <div ref={sponge} className="sponge" aria-hidden><i /></div>
    </>
  );
}
