import { X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="modal-body">
        <header><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen"><X /></button></header>
        {children}
      </div>
    </dialog>
  );
}

interface Ask { title: string; text: string; yes: string; run: () => void; danger?: boolean }
const ConfirmCtx = createContext<(a: Ask) => void>(() => undefined);
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const open = useCallback((a: Ask) => setAsk(a), []);
  return (
    <ConfirmCtx value={open}>
      {children}
      {ask && (
        <Modal key={ask.title + ask.text} title={ask.title} onClose={() => setAsk(null)}>
          <p className="modal-text">{ask.text}</p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setAsk(null)}>Abbrechen</button>
            <button type="button" className={`btn ${ask.danger ? 'bad' : 'good'}`} onClick={() => { setAsk(null); ask.run(); }}>{ask.yes}</button>
          </div>
        </Modal>
      )}
    </ConfirmCtx>
  );
}

export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}
