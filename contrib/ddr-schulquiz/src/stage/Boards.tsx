import { useMemo, useState, type FormEvent } from 'react';
import { nameTaken } from '../game/engine';
import { subjectById, subjectsForGrade, type SubjectId } from '../game/subjects';
import type { Exam, Player } from '../game/types';
import { act, useCatalog, useGame, useShell } from '../store/store';
import { ChalkText } from './ChalkText';
import { Doodle, WordMarks } from './Doodles';
import { DECOR, safeSketches } from './decor';
import { formatMath } from './math';

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/* ---------- Titel ---------- */
export interface TitleActions { onNew: () => void; onContinue: () => void; onSettings: () => void; onRules: () => void }

export function TitleBoard({ canContinue, ...on }: TitleActions & { canContinue: boolean }) {
  const publicView = useShell().role === 'fernseher';
  const [ready, setReady] = useState(false);
  const items: [string, () => void, boolean][] = [
    ['Neues Schuljahr beginnen', on.onNew, true],
    ['Spiel fortsetzen', on.onContinue, canContinue],
    ['Einstellungen', on.onSettings, true],
    ['Spielregeln', on.onRules, true],
  ];
  return (
    <div className="title-board">
      <Doodle sketch={DECOR.mathematik[2]} className="slot-a" delay={1.5} />
      <Doodle sketch={DECOR.astronomie[1]} className="slot-b" delay={2} />
      <Doodle sketch={DECOR.deutsch[1]} className="slot-c" delay={2.5} />
      <Doodle sketch={DECOR.biologie[0]} className="slot-d" delay={3} />
      <h1><ChalkText className="title-main" speed={0.55} delay={400}>ZURÜCK IN DIE SCHULE</ChalkText></h1>
      <ChalkText className="title-sub" delay={2600} speed={0.7} onDone={() => setReady(true)}>DDR Edition</ChalkText>
      {publicView ? (
        <p className={`title-wait chalk ${ready ? 'in' : ''}`}>Gleich beginnt der Unterricht …</p>
      ) : (
        <nav className={`title-menu ${ready ? 'in' : ''}`} aria-label="Hauptmenü">
          {items.map(([label, fn, enabled]) => (
            <button key={label} type="button" className="chalk-word" disabled={!enabled} onClick={fn}>
              <span className="chalk">{label}</span><WordMarks kind="under" />
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/* ---------- Einschulung ---------- */
export function PlayersBoard({ players }: { players: Player[] }) {
  const publicView = useShell().role === 'fernseher';
  const game = useGame();
  const catalog = useCatalog();
  const [name, setName] = useState('');
  const taken = name.trim() !== '' && nameTaken(game, name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || taken) return;
    act({ type: 'addPlayer', name });
    setName('');
  };
  return (
    <div className="players-board">
      <h2><ChalkText className="hand board-heading">Einschulung</ChalkText></h2>
      <ChalkText className="board-sub" delay={700} speed={1.6}>Wer kommt in die erste Klasse?</ChalkText>
      <ol className={players.length > 8 ? 'names many' : 'names'}>
        {players.map((p, i) => (
          <li key={p.id}>
            <span className="num chalk">{i + 1}.</span>
            <ChalkText speed={1.6}>{p.name}</ChalkText>
            {!publicView && (
              <button type="button" className="chalk-x" aria-label={`${p.name} entfernen`} onClick={() => act({ type: 'removePlayer', id: p.id })}>×</button>
            )}
          </li>
        ))}
      </ol>
      {!publicView && (
        <form onSubmit={submit} className="name-form">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={28} autoFocus placeholder="Name des Schülers" aria-label="Name des Schülers" />
          <button type="submit" className="chalk-word" disabled={!name.trim() || taken}><span className="chalk">Eintragen</span><WordMarks kind="under" /></button>
          <p className="chalk form-note" role="status">
            {taken ? 'Diesen Namen gibt es schon.' : !catalog?.questions.length ? 'Es fehlt noch der Fragenkatalog.' : players.length === 0 ? '' : players.length === 1 ? 'Allein lernt es sich schwer. Wer kommt noch dazu?' : ''}
          </p>
        </form>
      )}
    </div>
  );
}

/* ---------- Fächertafel ---------- */
export function SubjectBoard({ player, blocked, turn }: { player: Player; blocked: SubjectId[]; turn: number }) {
  const game = useGame();
  const catalog = useCatalog();
  const publicView = useShell().role === 'fernseher';
  const list = useMemo(
    () => [...subjectsForGrade(player.grade)].sort((a, b) => hash(a.id + player.id + turn) - hash(b.id + player.id + turn)),
    [player.grade, player.id, turn],
  );
  const chosen = game.phase === 'exam' && game.exam?.playerId === player.id ? game.exam.subject : null;
  const attempt = player.failed.filter((f) => f.grade === player.grade).length;
  return (
    <div className="subject-board">
      <header>
        <h2><ChalkText className="hand board-heading">Klasse {player.grade}</ChalkText></h2>
        <ChalkText className="board-pupil" delay={450} speed={1.4}>Schüler: {player.name}</ChalkText>
        {attempt > 0 && <ChalkText className="board-attempt" delay={900} speed={2}>{attempt + 1}. Versuch</ChalkText>}
      </header>
      <div className={`words n${list.length > 13 ? 16 : list.length > 8 ? 12 : 7}`}>
        {list.map((s, i) => {
          const used = blocked.includes(s.id);
          const r = hash(`${s.id}${turn}`);
          const missing = !!catalog && !catalog.questions.some((q) => q.grade === player.grade && q.subject === s.id);
          return (
            <button
              key={s.id}
              type="button"
              disabled={used || missing}
              className={`chalk-word ${used ? 'used' : ''} ${chosen === s.id ? 'chosen' : ''}`}
              style={{ color: used ? undefined : s.chalk, transform: `translate(${(r - 0.5) * 2.4}rem, ${(hash(s.id + i + turn) - 0.5) * 1.8}rem) rotate(${(r - 0.5) * 7}deg)` }}
              onClick={() => act({ type: 'chooseSubject', subject: s.id })}
              aria-label={used ? `${s.name}, bereits vergeben` : s.name}
            >
              <ChalkText delay={800 + i * 170} speed={2.4} sound={i % 2 === 0}>{s.name}</ChalkText>
              <WordMarks kind="under" />
              {used && <WordMarks kind="strike" />}
              {chosen === s.id && <WordMarks kind="circle" />}
            </button>
          );
        })}
      </div>
      <p className="chalk board-hint">{publicView ? 'Welches Fach soll es sein?' : 'Fach anklicken, um die Prüfung zu beginnen'}</p>
    </div>
  );
}

/* ---------- Prüfung ---------- */
const SLOTS = ['slot-a', 'slot-b', 'slot-c', 'slot-d'];

export function ExamBoard({ exam, name, late }: { exam: Exam; name: string; /** Ergebnis erst nach dem Strafeffekt zeigen. */ late: boolean }) {
  const subject = subjectById(exam.subject);
  const { question, results, judged } = exam;
  const number = results.length + (judged ? 0 : 1);
  const verdict = judged ? results.at(-1) : null;
  const len = question.text.length;
  const sketches = useMemo(
    () => safeSketches(exam.subject, question.text, question.answer),
    [exam.subject, question.text, question.answer],
  );
  const nodes = useMemo(() => formatMath(question.text, exam.subject), [question.text, exam.subject]);
  const answer = useMemo(() => formatMath(question.answer, exam.subject), [question.answer, exam.subject]);
  return (
    <div className={`exam-board s-${exam.subject} ${late ? 'late' : ''}`} style={{ '--accent': subject.chalk } as React.CSSProperties}>
      <div className="board-pattern" aria-hidden />
      {sketches.map((s, i) => s && <Doodle key={i} sketch={s} className={SLOTS[i]} delay={0.4 + i * 0.5} />)}
      <header className="exam-head">
        <p className="chalk">Klasse {exam.grade}<br />{name}</p>
        <h2 className="chalk hand">{subject.name}</h2>
        <div className="chalk exam-count">
          Frage {number} von 3
          <span className="tally" aria-label="Bisherige Bewertungen">
            {[0, 1, 2].map((i) => (
              <svg key={i} viewBox="0 0 40 40" className={`${results[i] ?? ''} ${judged && i === results.length - 1 ? 'now' : ''}`} aria-hidden>
                <path className="box" d="M5 7L35 5L36 35L6 36Z" />
                {results[i] === 'correct' && <path pathLength={1} d="M10 21L18 30L38 2" />}
                {results[i] === 'wrong' && <path pathLength={1} d="M10 10L31 31M31 9L10 32" />}
              </svg>
            ))}
          </span>
        </div>
      </header>
      <div className="question">
        <ChalkText fit={{ max: len < 45 ? 6.2 : len < 90 ? 5.2 : 4.5, min: 2.4, height: 25 }}>{nodes}</ChalkText>
      </div>
      <div className="solution" aria-live="polite">
        {exam.solutionShown && (
          <ChalkText className="solution-text" fit={{ max: 4.2, min: 2, height: 10.5 }} speed={1.2}>{answer}</ChalkText>
        )}
      </div>
      {verdict === 'correct' && (
        <svg className="big-check" viewBox="0 0 200 170" aria-label="Richtig" role="img">
          <path pathLength={1} d="M14 96C34 112 52 132 66 154C90 98 130 48 190 10" />
          <path pathLength={1} className="again" d="M18 92C38 108 54 128 67 147C92 92 132 44 186 13" />
        </svg>
      )}
      {verdict === 'wrong' && <p className="wrong-note chalk">Falsch</p>}
    </div>
  );
}
