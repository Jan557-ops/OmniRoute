import { MotionConfig } from 'framer-motion';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { audio } from './audio/AudioManager';
import { PlayControls, Toolbar } from './host/Controls';
import { Dialogs, PoolDialog, type DialogName } from './host/Dialogs';
import { ModeratorView } from './host/ModeratorView';
import { ConfirmProvider, toggleFullscreen, useConfirm } from './host/ui';
import { Stage } from './stage/Stage';
import { storageWorks } from './store/persist';
import { act, embedded, getCatalog, useGame, useShell } from './store/store';

const DESIGN = { width: 1920, height: 1080 };

/** Skaliert die Bühne einheitlich vom Laptop bis zum 4K-Fernseher. */
function useStageScale(active: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (!active) { root.style.fontSize = ''; return; }
    const fit = () => {
      const { innerWidth: w, innerHeight: h } = window;
      const k = w / h < 1.15 ? Math.min(w / 940, h / 1050) : Math.min(w / DESIGN.width, h / DESIGN.height);
      root.style.fontSize = `${Math.max(5.5, 16 * k)}px`;
      root.classList.toggle('portrait', w / h < 1.15);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); root.classList.remove('portrait'); };
  }, [active]);
}

const useAudioReady = () => useSyncExternalStore((f) => audio.onReady(f), () => audio.ready);

function Shell() {
  const game = useGame();
  const { role } = useShell();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [warned, setWarned] = useState(false);
  const ready = useAudioReady();
  const [entered, setEntered] = useState(false);
  useStageScale(role !== 'leiter');

  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // Mauszeiger auf dem Fernseher nach kurzer Zeit ausblenden.
  useEffect(() => {
    if (role !== 'fernseher') return;
    let t = 0;
    const move = () => { document.body.classList.remove('no-cursor'); clearTimeout(t); t = window.setTimeout(() => document.body.classList.add('no-cursor'), 2500); };
    window.addEventListener('pointermove', move);
    return () => { clearTimeout(t); window.removeEventListener('pointermove', move); document.body.classList.remove('no-cursor'); };
  }, [role]);

  const startNew = () => {
    if (!getCatalog()?.questions.length) { setDialog('katalog'); return; }
    if (game.players.length)
      confirm({ title: 'Neues Schuljahr beginnen?', text: 'Das bisherige Spiel wird beendet. Du kannst es vorher unter „Spielstände“ sichern.', yes: 'Neu beginnen', danger: true, run: () => act({ type: 'newGame' }) });
    else act({ type: 'newGame' });
  };

  const stage = (dock?: React.ReactNode) => (
    <Stage onNew={startNew} onContinue={() => act({ type: 'title', show: false })} onSettings={() => setDialog('einstellungen')} onRules={() => setDialog('regeln')} dock={dock} />
  );

  if (role === 'fernseher')
    return (
      <>
        {stage()}
        {!entered && !ready && (
          <button type="button" className="tv-enter" onClick={() => { setEntered(true); toggleFullscreen(); }}>
            <strong>Fernsehansicht</strong><span>Dieses Fenster auf den Fernseher ziehen und dann hier klicken, um Vollbild und Ton einzuschalten.</span>
          </button>
        )}
      </>
    );

  return (
    <>
      {role === 'leiter' ? <ModeratorView openDialog={setDialog} startNew={startNew} /> : stage(
        <div className={`dock ${game.phase === 'exam' && !game.title && !game.paused ? 'compact' : ''}`}><Toolbar openDialog={setDialog} /><PlayControls openDialog={setDialog} /></div>,
      )}
      {!storageWorks() && !warned && (
        <button type="button" className="storage-warning" role="alert" onClick={() => setWarned(true)}>
          {embedded ? 'Der Spielstand bleibt hier nur erhalten, solange das Spiel offen ist.' : 'Der Browser speichert den Spielstand nicht. Bitte nicht im privaten Modus spielen oder den Stand als Datei sichern.'} <u>Verstanden</u>
        </button>
      )}
      <PoolDialog />
      <Dialogs name={dialog} close={() => setDialog(null)} />
    </>
  );
}

export function App() {
  return <MotionConfig reducedMotion="never"><ConfirmProvider><Shell /></ConfirmProvider></MotionConfig>;
}
