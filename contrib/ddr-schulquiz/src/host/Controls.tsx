import { BookOpen, Check, Database, Eye, FastForward, FolderOpen, Home, Maximize, Monitor, MonitorX, Pause, Play, Settings, SkipForward, Trash2, Undo2, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { currentPlayer } from '../game/engine';
import { act, closeTv, embedded, openTv, useCatalog, useGame, useShell } from '../store/store';
import type { DialogName } from './Dialogs';
import { toggleFullscreen, useConfirm } from './ui';

/** Zweistufiger Schutz: Die Lösung erscheint erst beim zweiten Klick innerhalb von 3 Sekunden. */
function useArmed(key: string, run: () => void) {
  const [armed, setArmed] = useState<string | null>(null);
  const isArmed = armed === key;
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(null), 3000); return () => clearTimeout(t); }, [armed]);
  return { isArmed, press: () => { if (isArmed) { setArmed(null); run(); } else setArmed(key); } };
}

export function PlayControls({ openDialog }: { openDialog: (d: DialogName) => void }) {
  const game = useGame();
  const catalog = useCatalog();
  const role = useShell().role;
  const confirm = useConfirm();
  const exam = game.phase === 'exam' ? game.exam : null;
  const last = !!exam?.judged && exam.results.length >= 3;
  const reveal = () => act({ type: 'solution' });
  const armed = useArmed(exam?.question.id ?? '', reveal);
  const showSolution = () => { if (!exam || exam.solutionShown) return; if (exam.judged) reveal(); else armed.press(); };

  const advance = () => {
    if (exam?.judged) act({ type: 'next' });
    else if (game.phase === 'certificate') act({ type: 'continue' });
  };
  const ref = useRef({ showSolution, advance, openDialog });
  useEffect(() => { ref.current = { showSolution, advance, openDialog }; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || t.closest('input,select,textarea,dialog')) return;
      if (document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); act({ type: 'skipAnim' }); }
      else if (k === 'l') ref.current.showSolution();
      else if (k === 'r') act({ type: 'judge', verdict: 'correct' });
      else if (k === 'f') act({ type: 'judge', verdict: 'wrong' });
      else if (k === 'n') ref.current.advance();
      else if (k === 'u') act({ type: 'undo' });
      else if (k === 'k') ref.current.openDialog('klassenbuch');
      else if (k === 'p') act({ type: 'pause', on: !gameRef.current.paused });
      else if (k === 'v') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const gameRef = useRef(game);
  useEffect(() => { gameRef.current = game; });

  if (game.title) return null;
  if (game.paused) return <div className="controls"><button type="button" className="btn good xl" onClick={() => act({ type: 'pause', on: false })}><Play />Unterricht fortsetzen</button></div>;

  const undo = game.undo.length > 0 && <button type="button" className="btn" onClick={() => act({ type: 'undo' })} title="Letzte Bewertung rückgängig machen"><Undo2 />Rückgängig</button>;

  if (game.phase === 'players') {
    const ready = !!catalog?.questions.length;
    return (
      <div className="controls">
        {!ready && <button type="button" className="btn" onClick={() => openDialog('katalog')}><Database />Fragenkatalog laden</button>}
        <button type="button" className="btn good xl" disabled={!game.players.length || !ready} onClick={() => act({ type: 'start' })}>Unterricht beginnen</button>
      </div>
    );
  }
  if (exam) {
    const abort = () => confirm({ title: 'Prüfung abbrechen?', text: 'Die bisherigen Bewertungen dieser Prüfung werden gestrichen. Das Fach bleibt wählbar.', yes: 'Prüfung abbrechen', danger: true, run: () => act({ type: 'abortExam' }) });
    return (
      <div className="controls">
        {!exam.judged ? (
          <>
            <button type="button" className={`btn ${armed.isArmed ? 'armed' : ''}`} disabled={exam.solutionShown} onClick={showSolution}>
              <Eye />{armed.isArmed ? 'Wirklich zeigen?' : role === 'leiter' ? 'Lösung an die Tafel' : 'Lösung anzeigen'}
            </button>
            <button type="button" className="btn good xl" onClick={() => act({ type: 'judge', verdict: 'correct' })}><Check />Richtig</button>
            <button type="button" className="btn bad xl" onClick={() => act({ type: 'judge', verdict: 'wrong' })}><X />Falsch</button>
            <button type="button" className="btn" onClick={() => act({ type: 'skipQuestion' })}><SkipForward />Frage überspringen</button>
          </>
        ) : (
          <>
            <button type="button" className="btn" disabled={exam.solutionShown} onClick={showSolution}><Eye />{role === 'leiter' ? 'Lösung an die Tafel' : 'Lösung anzeigen'}</button>
            <button type="button" className="btn good xl" onClick={advance}>{last ? 'Zeugnis ausstellen' : 'Nächste Frage'}</button>
          </>
        )}
        {undo}
        <button type="button" className="btn quiet" onClick={abort}>Prüfung abbrechen</button>
      </div>
    );
  }
  if (game.phase === 'certificate')
    return <div className="controls">{undo}<button type="button" className="btn good xl" onClick={advance}>Weiter</button></div>;
  if (game.phase === 'graduation') {
    const others = game.players.some((p) => !p.graduated);
    return (
      <div className="controls">
        {undo}
        {others && <button type="button" className="btn good xl" onClick={() => act({ type: 'continue' })}>Die anderen spielen weiter</button>}
        <button type="button" className={`btn ${others ? '' : 'good xl'}`} onClick={() => act({ type: 'endGame' })}>Spiel beenden</button>
      </div>
    );
  }
  if (game.phase === 'end') {
    const open = game.players.filter((p) => !p.graduated);
    return (
      <div className="controls">
        {!!open.length && <button type="button" className="btn" onClick={() => act({ type: 'selectPlayer', id: open[0].id })}>Weiterspielen</button>}
        <button type="button" className="btn good xl" onClick={() => act({ type: 'title', show: true })}>Zum Titelbild</button>
      </div>
    );
  }
  return <div className="controls">{undo}<PlayerSelect /></div>;
}

/** Der Spielleiter bestimmt, wer an der Reihe ist. */
function PlayerSelect() {
  const game = useGame();
  const cur = currentPlayer(game);
  return (
    <label className="turn-select">An der Reihe
      <select value={cur?.id ?? ''} onChange={(e) => act({ type: 'selectPlayer', id: e.target.value })}>
        {game.players.map((p) => <option key={p.id} value={p.id} disabled={p.graduated}>{p.name} ({p.graduated ? 'Abitur' : `Klasse ${p.grade}`})</option>)}
      </select>
    </label>
  );
}

function Tool({ label, onClick, children, on }: { label: string; onClick: () => void; children: ReactNode; on?: boolean }) {
  return <button type="button" className={`tool ${on ? 'on' : ''}`} onClick={onClick} title={label} aria-label={label}>{children}<span>{label}</span></button>;
}

export function Toolbar({ openDialog }: { openDialog: (d: DialogName) => void }) {
  const game = useGame();
  const shell = useShell();
  const confirm = useConfirm();
  const [blocked, setBlocked] = useState(false);
  const tv = () => {
    if (shell.role === 'leiter') closeTv();
    else setBlocked(!openTv());
  };
  return (
    <nav className="toolbar" aria-label="Werkzeuge des Spielleiters">
      <Tool label="Titelbild" onClick={() => act({ type: 'title', show: true })}><Home /></Tool>
      <Tool label="Klassenbuch" onClick={() => openDialog('klassenbuch')}><BookOpen /></Tool>
      <Tool label="Schüler" onClick={() => openDialog('spieler')}><Users /></Tool>
      <Tool label="Spielstände" onClick={() => openDialog('staende')}><FolderOpen /></Tool>
      <Tool label="Einstellungen" onClick={() => openDialog('einstellungen')}><Settings /></Tool>
      <Tool label="Fragen" onClick={() => openDialog('katalog')}><Database /></Tool>
      {game.started && <Tool label={game.paused ? 'Fortsetzen' : 'Pause'} on={game.paused} onClick={() => act({ type: 'pause', on: !game.paused })}>{game.paused ? <Play /> : <Pause />}</Tool>}
      <Tool label="Animation überspringen" onClick={() => act({ type: 'skipAnim' })}><FastForward /></Tool>
      {document.fullscreenEnabled && <Tool label="Vollbild" onClick={toggleFullscreen}><Maximize /></Tool>}
      {!embedded && <Tool label={shell.role === 'leiter' ? 'Ein Bildschirm' : 'Zwei Bildschirme'} onClick={tv}>{shell.role === 'leiter' ? <MonitorX /> : <Monitor />}</Tool>}
      <Tool label="Zurücksetzen" onClick={() => confirm({ title: 'Gesamtes Spiel zurücksetzen?', text: 'Alle Schüler und Ergebnisse des laufenden Spiels werden gelöscht. Gespeicherte Spielstände und Einstellungen bleiben erhalten.', yes: 'Zurücksetzen', danger: true, run: () => act({ type: 'reset' }) })}><Trash2 /></Tool>
      {blocked && <p className="error" role="alert">Der Browser hat das zweite Fenster blockiert. Bitte Pop-ups für diese Seite erlauben.</p>}
    </nav>
  );
}

