import { BookOpen } from 'lucide-react';
import { blockedSubjects, currentPlayer } from '../game/engine';
import { subjectById, subjectsForGrade } from '../game/subjects';
import { formatMath } from '../stage/math';
import { act, openTv, useCatalog, useGame, useShell } from '../store/store';
import { PlayControls, Toolbar } from './Controls';
import type { DialogName } from './Dialogs';

/** Private Ansicht des Spielleiters. Nur hier ist die Lösung jederzeit lesbar. */
export function ModeratorView({ openDialog, startNew }: { openDialog: (d: DialogName) => void; startNew: () => void }) {
  const game = useGame();
  const shell = useShell();
  const catalog = useCatalog();
  const player = currentPlayer(game);
  const { exam } = game;
  const canPick = ['board', 'certificate', 'end'].includes(game.phase) && !game.paused && !game.title;
  return (
    <div className="desk">
      <header className="desk-head">
        <h1>Lehrerpult</h1><p>Nur für den Spielleiter. Dieses Fenster gehört nicht auf den Fernseher.</p>
        <button type="button" className={`btn small ${game.showBook ? 'good' : ''}`} onClick={() => act({ type: 'book', on: !game.showBook })}><BookOpen />{game.showBook ? 'Klassenbuch vom Fernseher nehmen' : 'Klassenbuch auf dem Fernseher zeigen'}</button>
      </header>
      {!shell.tvAlive && <p className="error" role="alert">Das Fernsehfenster ist geschlossen. <button type="button" className="btn small" onClick={() => openTv()}>Wieder öffnen</button></p>}
      <Toolbar openDialog={openDialog} />
      <div className="desk-grid">
        <aside>
          <h2>Schüler</h2>
          <ul className="desk-list">
            {game.players.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={!canPick || p.graduated || (game.phase === 'board' && p.id === player?.id)} className={p.id === player?.id && game.phase !== 'players' ? 'active' : ''} onClick={() => act({ type: 'selectPlayer', id: p.id })}>
                  <span>{p.name}</span><b>{p.graduated ? 'Abitur' : `Kl. ${p.grade}`}</b>
                </button>
              </li>
            ))}
          </ul>
          {!game.players.length && <p className="note">Noch ist niemand eingeschult.</p>}
        </aside>
        <main>
          {game.title ? (
            <section className="desk-card">
              <h2>Titelbild</h2>
              <div className="controls">
                <button type="button" className="btn good xl" onClick={startNew}>Neues Schuljahr beginnen</button>
                <button type="button" className="btn" disabled={!game.players.length} onClick={() => act({ type: 'title', show: false })}>Spiel fortsetzen</button>
                <button type="button" className="btn" onClick={() => openDialog('regeln')}>Spielregeln</button>
              </div>
            </section>
          ) : game.phase === 'exam' && exam ? (
            <section className="desk-card">
              <p className="desk-meta">{player?.name} · Klasse {exam.grade} · {subjectById(exam.subject).name} · Frage {exam.results.length + (exam.judged ? 0 : 1)} von 3 · {exam.results.filter((r) => r === 'correct').length} richtig</p>
              <p className="desk-question">{formatMath(exam.question.text, exam.subject)}</p>
              <p className="desk-answer"><small>Lösung</small>{formatMath(exam.question.answer, exam.subject)}</p>
              <p className="note">{exam.solutionShown ? 'Die Lösung steht an der Tafel.' : 'Die Lösung ist auf dem Fernseher nicht zu sehen.'}</p>
            </section>
          ) : game.phase === 'board' && player ? (
            <section className="desk-card">
              <p className="desk-meta">{player.name} · Klasse {player.grade}</p>
              <h2>Fach wählen</h2>
              <div className="desk-subjects">
                {subjectsForGrade(player.grade).map((s) => {
                  const used = blockedSubjects(game, player).includes(s.id);
                  const n = catalog?.questions.filter((q) => q.grade === player.grade && q.subject === s.id && !player.usedQuestionIds.includes(q.id)).length ?? 0;
                  return <button type="button" key={s.id} disabled={used} onClick={() => act({ type: 'chooseSubject', subject: s.id })}>{s.name}<small>{used ? 'vergeben' : `${n} ungenutzte Fragen`}</small></button>;
                })}
              </div>
            </section>
          ) : game.phase === 'players' ? (
            <section className="desk-card"><h2>Einschulung</h2><p>{game.players.length} Schüler angemeldet.</p><button type="button" className="btn" onClick={() => openDialog('spieler')}>Schüler eintragen</button></section>
          ) : (
            <section className="desk-card"><h2>{game.phase === 'end' ? 'Spiel beendet' : 'Zeugnisausgabe'}</h2>
              {game.result && <p className="desk-question">{game.result.name}: {game.result.passed ? 'bestanden' : 'nicht bestanden'} ({game.result.correct} von {game.result.total})</p>}
            </section>
          )}
          <PlayControls openDialog={openDialog} />
        </main>
      </div>
    </div>
  );
}
