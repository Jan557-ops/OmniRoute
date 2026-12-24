import { Download, FolderOpen, Save, Trash2, Upload, UserPlus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { audio } from '../audio/AudioManager';
import type { SoundName } from '../audio/synth';
import { nameTaken } from '../game/engine';
import { EXPECTED_QUESTIONS, GRADES, subjectById } from '../game/subjects';
import type { Channel } from '../game/types';
import { parseWorkbook, type Catalog } from '../importer/excel';
import { loadSlots, parseState, saveSlots, type SaveSlot } from '../store/persist';
import { act, getState, hasBundledCatalog, loadBundledCatalog, setCatalog, useCatalog, useGame, useShell } from '../store/store';
import { ClassBook } from './ClassBook';
import { Modal, useConfirm } from './ui';

export type DialogName = 'regeln' | 'einstellungen' | 'klassenbuch' | 'spieler' | 'staende' | 'katalog';

export function Dialogs({ name, close }: { name: DialogName | null; close: () => void }) {
  if (!name) return null;
  const all = {
    regeln: <Rules close={close} />, einstellungen: <SettingsDialog close={close} />, klassenbuch: <BookDialog close={close} />,
    spieler: <PlayersDialog close={close} />, staende: <SavesDialog close={close} />, katalog: <CatalogDialog close={close} />,
  };
  return all[name];
}

function BookDialog({ close }: { close: () => void }) {
  return <Modal title="Klassenbuch" onClose={close} wide><ClassBook game={useGame()} /></Modal>;
}

function Rules({ close }: { close: () => void }) {
  const rows = [
    ['Spielidee', 'Vier oder mehr Spieler starten in Klasse 1 und arbeiten sich bis zur 12. Klasse hoch.'],
    ['Fächerwahl', 'Wer an der Reihe ist, wählt ein noch freies Fach seiner Klasse von der Tafel.'],
    ['Prüfung', 'Es gibt drei Fragen. Geantwortet wird mündlich, der Spielleiter bewertet. Zwei weitere Fragen je Fach sind Ersatz.'],
    ['Versetzung', 'Mindestens zwei von drei Antworten müssen stimmen. Dann geht es in die nächste Klasse.'],
    ['Wiederholung', 'Wer durchfällt, wiederholt die Klasse in einer späteren Runde mit ungenutzten Fragen.'],
    ['Abitur', 'Wer zuerst die 12. Klasse besteht, gewinnt. Die anderen dürfen weiterspielen.'],
    ['Hinweis', 'Die Fragen sind für Erwachsene gedacht. Der Stundenplan ist ein Spielmodell.'],
  ];
  const keys = [['Leertaste', 'Animation überspringen'], ['L', 'Lösung zeigen (zweimal drücken)'], ['R / F', 'Richtig / Falsch'], ['N', 'Weiter'], ['U', 'Letzte Bewertung rückgängig'], ['K', 'Klassenbuch'], ['P', 'Pause'], ['V', 'Vollbild']];
  return (
    <Modal title="Spielregeln" onClose={close} wide>
      <dl className="rules">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h3>Tasten für den Spielleiter</h3>
      <dl className="keys">{keys.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
    </Modal>
  );
}

const CHANNEL_NAMES: Record<Channel, string> = {
  musik: 'Hintergrundmusik', glocke: 'Schulklingel', kreide: 'Kreide', schwamm: 'Tafelschwamm', schluessel: 'Schlüsselbund',
  glas: 'Glasbruch', lineal: 'Holzlineal', stempel: 'Stempel', richtig: 'Richtige Antwort',
};

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}

function SettingsDialog({ close }: { close: () => void }) {
  const { settings: s } = useGame();
  const role = useShell().role;
  return (
    <Modal title="Einstellungen" onClose={close} wide>
      <div className="two-col">
        <section>
          <h3>Ton</h3>
          <Check label="Alle Klänge eingeschaltet" checked={!s.muted} onChange={(v) => act({ type: 'settings', patch: { muted: !v } })} />
          <ul className={`mixer ${s.muted ? 'off' : ''}`}>
            {(Object.keys(CHANNEL_NAMES) as Channel[]).map((c) => (
              <li key={c}>
                <Check label={CHANNEL_NAMES[c]} checked={s.channels[c].on} onChange={(on) => act({ type: 'channel', channel: c, patch: { on } })} />
                <input type="range" min={0} max={1} step={0.05} value={s.channels[c].volume} aria-label={`Lautstärke ${CHANNEL_NAMES[c]}`} disabled={!s.channels[c].on}
                  onChange={(e) => act({ type: 'channel', channel: c, patch: { volume: Number(e.target.value) } })} />
                {c !== 'musik' ? <button type="button" className="btn small" onClick={() => { audio.unlock(); setTimeout(() => audio.play(c as SoundName), 60); }}>Probe</button> : <span />}
              </li>
            ))}
          </ul>
          {role === 'leiter' && <p className="note">Im Spiel kommt der Ton aus dem Fernsehfenster.</p>}
        </section>
        <section>
          <h3>Animationen</h3>
          <Check label="Animationen eingeschaltet" checked={s.animations} onChange={(animations) => act({ type: 'settings', patch: { animations } })} />
          <Check label="Fliegender Schlüsselbund" checked={s.keys} onChange={(keys) => act({ type: 'settings', patch: { keys } })} />
          <Check label="Holzlineal" checked={s.ruler} onChange={(ruler) => act({ type: 'settings', patch: { ruler } })} />
          <label className="field">Stärke der Strafeffekte
            <select value={s.intensity} onChange={(e) => act({ type: 'settings', patch: { intensity: e.target.value as 'voll' } })}><option value="voll">Voll</option><option value="reduziert">Reduziert</option></select>
          </label>
          <label className="field">Schreibtempo der Kreide
            <select value={s.tempo} onChange={(e) => act({ type: 'settings', patch: { tempo: e.target.value as 'normal' } })}><option value="langsam">Langsam</option><option value="normal">Normal</option><option value="schnell">Schnell</option></select>
          </label>
          <h3>Fächerwahl</h3>
          <Check label="Jedes Fach pro Klasse nur einmal für alle Spieler" checked={s.sharedSubjects} onChange={(sharedSubjects) => act({ type: 'settings', patch: { sharedSubjects } })} />
          <p className="note">Ausgeschaltet gilt die Sperre nur für den Spieler, der das Fach schon hatte.</p>
        </section>
      </div>
    </Modal>
  );
}

function PlayersDialog({ close }: { close: () => void }) {
  const game = useGame();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const taken = !!name.trim() && nameTaken(game, name);
  const add = (e: FormEvent) => { e.preventDefault(); if (name.trim() && !taken) { act({ type: 'addPlayer', name }); setName(''); } };
  return (
    <Modal title="Schüler verwalten" onClose={close} wide>
      <form className="row-form" onSubmit={add}>
        <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name des neuen Schülers" />
        <button className="btn good" disabled={!name.trim() || taken}><UserPlus />Hinzufügen</button>
        {taken && <span className="note">Diesen Namen gibt es schon.</span>}
      </form>
      <ul className="pupils">
        {game.players.map((p) => {
          const examining = game.phase === 'exam' && game.currentPlayerId === p.id;
          return (
            <li key={p.id}>
              <input defaultValue={p.name} key={p.name} maxLength={28} aria-label={`Name von ${p.name}`}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                onBlur={(e) => { const v = e.target.value; if (v.trim() && v !== p.name && !nameTaken(game, v, p.id)) act({ type: 'renamePlayer', id: p.id, name: v }); else e.target.value = p.name; }} />
              <label>Klasse
                <select value={p.grade} disabled={examining} title={examining ? 'Während der Prüfung gesperrt' : undefined}
                  onChange={(e) => { const grade = Number(e.target.value); confirm({ title: 'Klasse ändern?', text: `${p.name} wechselt von Klasse ${p.grade} in Klasse ${grade}. Bestandene Prüfungen ab Klasse ${grade} werden gestrichen.`, yes: 'Klasse ändern', run: () => act({ type: 'setGrade', id: p.id, grade }) }); }}>
                  {GRADES.map((g) => <option key={g}>{g}</option>)}
                </select>
              </label>
              <span className="note">{p.graduated ? 'Abitur bestanden' : `${p.correct} richtig, ${p.wrong} falsch`}</span>
              <button type="button" className="icon-btn" aria-label={`${p.name} entfernen`}
                onClick={() => confirm({ title: `${p.name} entfernen?`, text: 'Alle Ergebnisse dieses Schülers gehen verloren.', yes: 'Entfernen', danger: true, run: () => act({ type: 'removePlayer', id: p.id }) })}><Trash2 /></button>
            </li>
          );
        })}
      </ul>
      {!game.players.length && <p className="note">Noch ist niemand eingeschult.</p>}
    </Modal>
  );
}

function SavesDialog({ close }: { close: () => void }) {
  const game = useGame();
  const confirm = useConfirm();
  const [slots, setSlots] = useState<SaveSlot[]>(loadSlots);
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const store = (next: SaveSlot[]) => { if (saveSlots(next)) setSlots(next); else setMessage('Der Browser hat keinen Speicherplatz mehr. Bitte alte Stände löschen.'); };
  const save = () => {
    const now = new Date();
    store([{ id: String(now.getTime()), label: label.trim() || `Spielabend vom ${now.toLocaleDateString('de-DE')}`, savedAt: now.toISOString(), state: { ...getState(), undo: [] } }, ...slots]);
    setLabel('');
  };
  const load = (s: SaveSlot['state'], what: string) => confirm({ title: 'Spielstand laden?', text: `Das laufende Spiel wird durch „${what}“ ersetzt.`, yes: 'Laden', run: () => { act({ type: 'load', state: s }); close(); } });
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...game, undo: [] })], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `Schulquiz-Spielstand-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const importFile = async (f?: File) => {
    if (!f) return;
    let state = null;
    try { state = parseState(JSON.parse(await f.text())); } catch { state = null; }
    if (state) load(state, f.name); else setMessage(`„${f.name}“ ist kein gültiger Spielstand.`);
    if (file.current) file.current.value = '';
  };
  return (
    <Modal title="Spielstände" onClose={close}>
      <p className="note">Das laufende Spiel wird nach jedem Schritt automatisch gespeichert.</p>
      <div className="row-form">
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Bezeichnung" aria-label="Bezeichnung des Spielstands" />
        <button type="button" className="btn good" onClick={save} disabled={!game.players.length}><Save />Speichern</button>
      </div>
      <ul className="slots">
        {slots.map((s) => (
          <li key={s.id}>
            <div><b>{s.label}</b><span className="note">{new Date(s.savedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}, {s.state.players.length} Schüler</span></div>
            <button type="button" className="btn small" onClick={() => load(s.state, s.label)}><FolderOpen />Laden</button>
            <button type="button" className="icon-btn" aria-label={`${s.label} löschen`} onClick={() => confirm({ title: 'Spielstand löschen?', text: `„${s.label}“ wird endgültig gelöscht.`, yes: 'Löschen', danger: true, run: () => store(slots.filter((x) => x.id !== s.id)) })}><Trash2 /></button>
          </li>
        ))}
      </ul>
      <div className="modal-actions left">
        <button type="button" className="btn" onClick={exportFile} disabled={!game.players.length}><Download />Als Datei sichern</button>
        <button type="button" className="btn" onClick={() => file.current?.click()}><Upload />Aus Datei laden</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
      </div>
      {message && <p className="error" role="alert">{message}</p>}
    </Modal>
  );
}

function CatalogDialog({ close }: { close: () => void }) {
  const catalog = useCatalog();
  const shell = useShell();
  const confirm = useConfirm();
  const [failed, setFailed] = useState<Catalog | null>(null);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const take = async (f?: File) => {
    if (!f) return;
    setNote('');
    const parsed = parseWorkbook(await f.arrayBuffer(), f.name);
    if (input.current) input.current.value = '';
    if (!parsed.questions.length) { setFailed(parsed); return; }
    const use = () => { setFailed(null); if (!setCatalog(parsed)) setNote('Der Katalog ist geladen, konnte aber nicht dauerhaft gespeichert werden.'); };
    if (getState().started) confirm({ title: 'Fragenkatalog ersetzen?', text: `„${f.name}“ enthält ${parsed.questions.length} Fragen und ersetzt den bisherigen Katalog im laufenden Spiel.`, yes: 'Ersetzen', run: use });
    else use();
  };
  const shown = failed ?? catalog;
  const errors = shown?.issues.filter((i) => i.level === 'fehler') ?? [];
  const hints = shown?.issues.filter((i) => i.level === 'hinweis') ?? [];
  return (
    <Modal title="Fragenkatalog" onClose={close} wide>
      {catalog && !failed && (
        <p className={errors.length ? 'error' : 'ok'}>
          {catalog.questions.length} von {EXPECTED_QUESTIONS} Fragen aus „{catalog.fileName}“ geladen{errors.length || hints.length ? '.' : ', vollständig und ohne Fehler.'}
        </p>
      )}
      {!catalog && !failed && <p className="error">{shell.catalogLoading ? 'Der Fragenkatalog wird gelesen …' : shell.catalogError ?? 'Es ist noch kein Fragenkatalog geladen. Bitte die Datei Zurueck_in_die_Schule_DDR_Quiz.xlsx wählen.'}</p>}
      {failed && <p className="error" role="alert">„{failed.fileName}“ wurde nicht übernommen.</p>}
      {!!shown?.issues.length && (
        <ul className="issues">{[...errors, ...hints].slice(0, 200).map((i, k) => <li key={k} className={i.level}><b>{i.where}</b>{i.message}</li>)}</ul>
      )}
      <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}>
        <p>Excel-Datei hierher ziehen oder</p>
        <button type="button" className="btn good" onClick={() => input.current?.click()}><Upload />Datei wählen</button>
        <input ref={input} type="file" accept=".xlsx,.xls,.xlsm" hidden onChange={(e) => void take(e.target.files?.[0])} />
        <p className="note">Benötigte Spalten: Klasse, Fach, Frage und Lösung</p>
      </div>
      {hasBundledCatalog && <button type="button" className="btn" onClick={() => { setFailed(null); void loadBundledCatalog(); }}>Mitgelieferten Katalog laden</button>}
      {note && <p className="note">{note}</p>}
    </Modal>
  );
}

/** Rückfrage, wenn für ein Fach nicht genug ungenutzte Fragen übrig sind. */
export function PoolDialog() {
  const game = useGame();
  const r = game.poolRequest;
  if (!r) return null;
  const subject = subjectById(r.subject).name;
  const player = game.players.find((p) => p.id === game.currentPlayerId);
  const grade = game.exam?.grade ?? player?.grade;
  const dismiss = () => act({ type: 'dismissPool' });
  const can = r.reason === 'subject' || r.reason === 'skip';
  const text = {
    subject: `${player?.name} hat in ${subject}, Klasse ${grade}, nicht mehr genug ungenutzte Fragen für eine Prüfung. Sollen die bereits gestellten Fragen wieder freigegeben werden?`,
    skip: `Es gibt keine ungenutzte Ersatzfrage mehr in ${subject}. Sollen Fragen aus früheren Prüfungen von ${player?.name} wieder freigegeben werden?`,
    exhausted: `In dieser Prüfung sind keine Ersatzfragen mehr übrig. Bitte diese Frage bewerten oder die Prüfung abbrechen.`,
    missing: `Im Fragenkatalog stehen zu wenige Fragen für ${subject}, Klasse ${grade}. Bitte ein anderes Fach wählen.`,
  }[r.reason];
  return (
    <Modal title={can ? 'Fragen aufgebraucht' : 'Keine Fragen verfügbar'} onClose={dismiss}>
      <p className="modal-text">{text}</p>
      <div className="modal-actions">
        <button type="button" className={`btn ${can ? '' : 'good'}`} onClick={dismiss}>{r.reason === 'subject' ? 'Anderes Fach wählen' : can ? 'Bei dieser Frage bleiben' : 'Verstanden'}</button>
        {can && <button type="button" className="btn good" onClick={() => act({ type: 'releasePool' })}>Fragen freigeben</button>}
      </div>
    </Modal>
  );
}
