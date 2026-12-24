import type { CSSProperties } from 'react';
import type { Sketch } from './decor';

/** Eine Kreidezeichnung, die Strich für Strich entsteht. */
export function Doodle({ sketch, className = '', delay = 0 }: { sketch: Sketch; className?: string; delay?: number }) {
  return (
    <svg viewBox="-4 -8 208 212" className={`doodle ${className}`} aria-hidden>
      {sketch.paths.map((d, i) => (
        <path key={i} d={d} pathLength={1} style={{ '--d': `${delay + i * 0.28}s` } as CSSProperties} />
      ))}
      {sketch.labels?.map(([x, y, t, size = 24], i) => (
        <text key={t + i} x={x} y={y} fontSize={size} style={{ '--d': `${delay + 1 + i * 0.2}s` } as CSSProperties}>{t}</text>
      ))}
    </svg>
  );
}

/** Handgezeichnete Unterstreichung, Durchstreichung und Einkreisung um ein Wort. */
export function WordMarks({ kind }: { kind: 'under' | 'strike' | 'circle' }) {
  const d = {
    under: 'M3 92C24 86 50 94 97 87',
    strike: 'M-2 58C20 46 62 64 102 46M0 50C30 62 66 44 101 58',
    circle: 'M60 -6C18 -14 -8 18 -5 54C-2 98 40 114 74 106C112 98 116 40 92 12C76 -8 44 -14 22 -2',
  }[kind];
  return (
    <svg className={`mark mark-${kind}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={d} pathLength={1} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
