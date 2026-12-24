import type { ReactNode } from 'react';
import type { SubjectId } from '../game/subjects';

const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '−' };
const SUB: Record<string, string> = Object.fromEntries('₀₁₂₃₄₅₆₇₈₉'.split('').map((c, i) => [c, String(i)]));
const FRACTION_SUBJECTS: SubjectId[] = ['mathematik', 'physik'];

const TOKEN = new RegExp([
  '([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)', // 1 hochgestellt
  '([₀-₉]+)', // 2 tiefgestellt
  '\\^\\(([^()]{1,20})\\)|\\^\\{([^{}]{1,20})\\}|\\^(-?\\w{1,6})', // 3–5 Potenz
  '√\\(([^()]{1,30})\\)|√(\\d{1,8}|[a-z])|sqrt\\(([^()]{1,30})\\)', // 6–8 Wurzel
  '(?<![\\d/.,])(\\d{1,3})/(\\d{1,3})(?![\\d/]|[.,]\\d|-)', // 9–10 Bruch
].join('|'), 'g');

/** Zahl und Einheit nicht durch einen Zeilenumbruch trennen. */
const UNIT = /(\d) (?=(?:mm|cm|dm|km|m|g|kg|t|s|h|N|Nm|J|W|kW|V|A|Hz|mol|°C|Uhr|Prozent|Meter|Gramm|Sekunden|Minuten|Stunden)(?![A-Za-zäöü]))/g;

/** Setzt Brüche, Potenzen, Wurzeln und Indizes als echte Formelteile. */
export function formatMath(raw: string, subject: SubjectId): ReactNode[] {
  const text = raw.replace(UNIT, '$1\u00a0');
  const fractions = FRACTION_SUBJECTS.includes(subject);
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index;
    let node: ReactNode = null;
    const power = m[3] ?? m[4] ?? m[5];
    const root = m[6] ?? m[7] ?? m[8];
    if (m[1]) node = <sup key={key++}>{[...m[1]].map((c) => SUP[c]).join('')}</sup>;
    else if (m[2]) node = <sub key={key++}>{[...m[2]].map((c) => SUB[c]).join('')}</sub>;
    else if (power !== undefined) node = <sup key={key++}>{power}</sup>;
    else if (root !== undefined) node = <span key={key++} data-atom className="root"><span aria-hidden>√</span><span className="radicand">{root}</span></span>;
    else if (m[9] && fractions)
      node = <span key={key++} data-atom className="frac" role="math" aria-label={`${m[9]} durch ${m[10]}`}><span>{m[9]}</span><span>{m[10]}</span></span>;
    if (!node) continue;
    if (at > last) out.push(text.slice(last, at));
    out.push(node);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
