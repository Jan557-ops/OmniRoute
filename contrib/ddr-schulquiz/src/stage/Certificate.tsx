import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { standings } from '../game/engine';
import { subjectById } from '../game/subjects';
import type { ExamResult, GameState, Player } from '../game/types';
import type { Shake } from './WrongFx';

interface StampProps { text: string; tone: 'gruen' | 'rot'; fresh: boolean; at: number; big?: boolean; shake: Shake; skip: number }

/** Stempel: schlägt auf, wackelt nach und hinterlässt ungleichmäßige Farbe. */
function Stamp({ text, tone, fresh, at, big, shake, skip }: StampProps) {
  const [inked, setInked] = useState(!fresh);
  const [first] = useState(skip);
  const instant = skip !== first;
  useEffect(() => {
    if (inked) return;
    const hit = () => {
      setInked(true);
      audio.play('stempel');
      audio.play('glocke');
      shake(big ? 0.55 : 0.35, 260);
    };
    const t = setTimeout(hit, instant ? 0 : at * 1000);
    return () => clearTimeout(t);
  }, [inked, instant, at, big, shake]);
  return (
    <div className={`stamp ${tone} ${big ? 'big' : ''}`}>
      {inked && (
        <motion.div className="ink" initial={fresh ? { scale: 1.06, opacity: 0.6 } : false} animate={{ scale: 1, opacity: 0.92, rotate: fresh ? [0, 1.6, -1.1, 0.5, 0] : 0 }} transition={{ duration: 0.45 }}>
          <span>{text}</span>
        </motion.div>
      )}
      {fresh && !instant && (
        <motion.svg className="stamp-tool" viewBox="0 0 300 260" aria-hidden
          initial={{ y: '-150%', scale: 2.3, rotate: 13, opacity: 0 }}
          animate={{ y: ['-150%', '-95%', '0%', '0%', '-3%', '0%', '-170%'], scale: [2.3, 1.9, 1, 1, 1.01, 1, 2], rotate: [13, 10, 0, 2.5, -2, 0, -10], opacity: [0, 1, 1, 1, 1, 1, 0] }}
          transition={{ delay: at - 0.62, duration: 1.6, times: [0, 0.27, 0.3875, 0.46, 0.53, 0.6, 1], ease: ['easeOut', 'easeIn', 'easeOut', 'easeOut', 'easeOut', 'easeIn'] }}>
          <defs><linearGradient id="griff" x1="0" x2="1"><stop offset="0" stopColor="#3d1d0b" /><stop offset=".35" stopColor="#b06a35" /><stop offset="1" stopColor="#40200d" /></linearGradient></defs>
          <path d="M150 8C186 8 196 40 182 66C172 84 172 112 184 148H116C128 112 128 84 118 66C104 40 114 8 150 8Z" fill="url(#griff)" stroke="#2a1205" strokeWidth="2" />
          <path d="M40 148H260L276 200H24Z" fill="url(#griff)" stroke="#2a1205" strokeWidth="2" /><rect x="18" y="200" width="264" height="22" fill="#6b3a1a" stroke="#2a1205" strokeWidth="2" /><rect x="22" y="222" width="256" height="14" fill={tone === 'rot' ? '#7a1712' : '#1f4d36'} />
        </motion.svg>
      )}
    </div>
  );
}

function PaperFrame() {
  const waves = useMemo(() => {
    const line = (o: number) => {
      let d = '';
      for (let i = 0; i <= 160; i++) d += `${i ? 'L' : 'M'}${(i * 10).toFixed(0)} ${(12 + Math.sin(i * 0.8 + o) * 8).toFixed(1)}`;
      return d;
    };
    return [0, 1.05, 2.1, 3.15, 4.2, 5.25].map(line);
  }, []);
  const band = (cls: string) => <svg className={`guilloche ${cls}`} viewBox="0 0 1600 24" preserveAspectRatio="none" aria-hidden>{waves.map((d, i) => <path key={i} d={d} vectorEffect="non-scaling-stroke" />)}</svg>;
  return <>{band('top')}{band('bottom')}<div className="paper-rule" aria-hidden /></>;
}

const school = (grade: number) => (grade > 10 ? 'Erweiterte Oberschule' : 'Polytechnische Oberschule');
const today = () => new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

interface ViewProps { game: GameState; fresh: boolean; shake: Shake }

export function Certificate({ game, fresh, shake }: ViewProps) {
  const r = game.result as ExamResult;
  const animated = fresh && game.settings.animations;
  return (
    <motion.div className="overlay-paper" initial={animated ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      <motion.article className="certificate" initial={animated ? { y: '70%', rotate: 5 } : false} animate={{ y: 0, rotate: -0.6 }} transition={{ duration: 0.6, ease: [0.2, 0.9, 0.3, 1] }}>
        <PaperFrame />
        <p className="cert-school">{school(r.grade)}</p>
        <h2>Zeugnis</h2>
        <p className="cert-for">für</p>
        <p className="cert-name hand-ink">{r.name}</p>
        <Stamp key={game.fx.id} text={r.passed ? 'BESTANDEN' : 'NICHT BESTANDEN'} tone={r.passed ? 'gruen' : 'rot'} fresh={animated} at={1.35} shake={shake} skip={game.skipAnim} />
        <dl>
          <div><dt>Klasse</dt><dd>{r.grade}</dd></div>
          <div><dt>Prüfungsfach</dt><dd>{subjectById(r.subject).name}</dd></div>
          <div><dt>Richtige Antworten</dt><dd>{r.correct} von {r.total}</dd></div>
        </dl>
        <motion.p className={`cert-outcome ${r.passed ? '' : 'again'}`} initial={animated ? { opacity: 0, y: 14 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: animated ? 2.7 : 0, duration: 0.4 }}>
          {r.passed ? `Versetzt in Klasse ${r.grade + 1}` : 'KLASSE WIEDERHOLEN'}
        </motion.p>
        <footer><span>{today()}</span><span className="signature hand-ink">Der Klassenleiter</span></footer>
      </motion.article>
    </motion.div>
  );
}

/* ---------- Schulabschluss ---------- */
export function Graduation({ game, fresh, shake }: ViewProps) {
  const p = game.players.find((x) => x.id === game.result?.playerId) as Player | undefined;
  const animated = fresh && game.settings.animations;
  const petals = useMemo(() => Array.from({ length: 46 }, (_, i) => ({ left: Math.random() * 100, delay: 2 + Math.random() * 5, dur: 6 + Math.random() * 5, size: 1.4 + Math.random() * 1.6, kind: i % 3, drift: (Math.random() - 0.5) * 16 })), []);
  if (!p) return null;
  const best = Object.entries(p.subjectsPlayed).sort((a, b) => b[1] - a[1])[0];
  const winner = game.winnerId === p.id;
  const quote = Math.round((p.correct / Math.max(1, p.correct + p.wrong)) * 100);
  const rows: [string, string][] = [
    ['Bestandene Klassen', String(p.passed.length)],
    ['Richtige Antworten', String(p.correct)],
    ['Falsche Antworten', String(p.wrong)],
    ['Trefferquote', `${quote} %`],
    ['Fehlversuche', String(p.failed.length)],
    ['Häufigstes Prüfungsfach', best ? subjectById(best[0] as never).name : 'keines'],
  ];
  return (
    <motion.div className="overlay-paper grand" initial={animated ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
      {animated && <div className="petals" aria-hidden>{petals.map((q, i) => <i key={i} className={`k${q.kind}`} style={{ left: `${q.left}%`, width: `${q.size}rem`, height: `${q.size}rem`, animationDelay: `${q.delay}s`, animationDuration: `${q.dur}s`, '--drift': `${q.drift}rem` } as React.CSSProperties} />)}</div>}
      <motion.article className="certificate diploma" initial={animated ? { scale: 0.3, rotate: -14, y: '60%' } : false} animate={{ scale: 1, rotate: 0, y: 0 }} transition={{ delay: animated ? 0.5 : 0, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}>
        <PaperFrame />
        <p className="cert-school">Erweiterte Oberschule · Reifeprüfung</p>
        <h2>Abschlusszeugnis</h2>
        <p className="cert-name hand-ink">{p.name}</p>
        <p className="cert-text">{winner ? 'hat vor allen anderen die zwölf Schuljahre geschafft und das Spiel gewonnen.' : 'hat alle zwölf Schuljahre geschafft und das Abitur erreicht.'}</p>
        <Stamp key={game.fx.id} text="SCHULABSCHLUSS BESTANDEN" tone="rot" fresh={animated} at={2.9} big shake={shake} skip={game.skipAnim} />
        <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <footer><span>{today()}</span><span className="signature hand-ink">Der Direktor</span></footer>
      </motion.article>
    </motion.div>
  );
}

/* ---------- Spielende ---------- */
export function EndBoard({ game }: { game: GameState }) {
  const list = standings(game).slice(0, 10);
  return (
    <div className="end-board">
      <h2 className="chalk hand board-heading">Letzter Schultag</h2>
      <p className="chalk board-sub">{game.winnerId ? `Gewonnen hat ${game.players.find((p) => p.id === game.winnerId)?.name}` : 'Der Unterricht ist beendet'}</p>
      <ol>
        {list.map((p, i) => (
          <li key={p.id} className="chalk"><span>{i + 1}.</span><b>{p.name}</b><span>{p.graduated ? 'Abitur' : `Klasse ${p.grade}`}</span><span>{p.correct} richtig</span></li>
        ))}
      </ol>
    </div>
  );
}
