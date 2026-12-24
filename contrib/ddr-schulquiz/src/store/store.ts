import { useSyncExternalStore } from 'react';
import { initialState, reduce } from '../game/engine';
import type { Action, GameState } from '../game/types';
import { parseWorkbook, type Catalog } from '../importer/excel';
import { CATALOG_KEY, STATE_KEY, loadCatalog, loadState, parseState, saveCatalog, saveState } from './persist';

/**
 * Rolle des Fensters:
 *  einzel   – ein Bildschirm: Tafel und Lehrerpult zusammen
 *  leiter   – nur der Spielleiter sieht dieses Fenster (mit Lösungen)
 *  fernseher – öffentliche Ansicht ohne Lösungen
 */
export type Role = 'einzel' | 'leiter' | 'fernseher';

interface Shell { role: Role; tvAlive: boolean; catalogLoading: boolean; catalogError: string | null }

const me = Math.random().toString(36).slice(2);
let state: GameState = loadState() ?? initialState();
let catalog: Catalog | null = loadCatalog();
let shell: Shell = {
  role: location.hash === '#fernseher' ? 'fernseher' : 'einzel', tvAlive: false, catalogLoading: false, catalogError: null,
};
/** Effekte, die schon vor dem Laden dieses Fensters stattfanden, werden nicht wiederholt. */
export const bootFx = state.fx.id;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

type Message =
  | { app: 'zids'; from: string; kind: 'state'; state: GameState }
  | { app: 'zids'; from: string; kind: 'catalog' }
  | { app: 'zids'; from: string; kind: 'hello' }
  | { app: 'zids'; from: string; kind: 'tv' }
  | { app: 'zids'; from: string; kind: 'bye' };

type Body = Message extends infer M ? M extends Message ? Omit<M, 'app' | 'from'> : never : never;

// Transport 1: BroadcastChannel. Transport 2: postMessage zwischen geöffneten Fenstern
// (nötig, wenn das Spiel per Doppelklick als Datei läuft). Transport 3: storage-Ereignis.
let bus: BroadcastChannel | null = null;
try { bus = new BroadcastChannel('zids'); } catch { bus = null; }
let tvWindow: Window | null = null;

function send(body: Body) {
  const msg = { app: 'zids', from: me, ...body };
  bus?.postMessage(msg);
  for (const w of [tvWindow, window.opener as Window | null]) {
    try { if (w && !w.closed) w.postMessage(msg, '*'); } catch { /* Fenster gehört nicht mehr zum Spiel */ }
  }
}

let lastTv = 0;
let ignoreTvUntil = 0;
function receive(raw: unknown, source?: Window) {
  const m = raw as Message;
  if (!m || m.app !== 'zids' || m.from === me) return;
  if (m.kind === 'state') adopt(m.state);
  else if (m.kind === 'catalog') { catalog = loadCatalog(); emit(); }
  else if (m.kind === 'hello') { if (state.rev > 0) send({ kind: 'state', state }); }
  else if (m.kind === 'tv') {
    if (shell.role === 'fernseher' || Date.now() < ignoreTvUntil) return;
    if (source) tvWindow = source;
    lastTv = Date.now();
    // Auch nach dem Neuladen des Spielleiterfensters bleibt die Lösung hier privat.
    if (!shell.tvAlive || shell.role !== 'leiter') setShell({ role: 'leiter', tvAlive: true });
  }
  else if (m.kind === 'bye') { lastTv = 0; setShell({ tvAlive: false }); }
}
function adopt(incoming: GameState) {
  if (!incoming || incoming.rev <= state.rev) return;
  const valid = parseState(incoming);
  if (valid) { state = valid; emit(); }
}

if (bus) bus.onmessage = (e) => receive(e.data);
window.addEventListener('message', (e) => {
  // Als Datei geöffnet melden beide Fenster den Ursprung "null".
  const own = location.protocol === 'file:' ? 'null' : location.origin;
  if (e.origin === own && e.source && e.source !== window) receive(e.data, e.source as Window);
});
window.addEventListener('storage', (e) => {
  if (e.key === STATE_KEY) { const s = loadState(); if (s) adopt(s); }
  if (e.key === CATALOG_KEY) { catalog = loadCatalog(); emit(); }
});

function setShell(patch: Partial<Shell>) { shell = { ...shell, ...patch }; emit(); }

send({ kind: 'hello' });
if (shell.role === 'fernseher') {
  const beat = () => send({ kind: 'tv' });
  beat();
  setInterval(beat, 1000);
  window.addEventListener('pagehide', () => send({ kind: 'bye' }));
} else {
  setInterval(() => {
    const alive = Date.now() - lastTv < 4000 && !(tvWindow && tvWindow.closed);
    if (alive !== shell.tvAlive) setShell({ tvAlive: alive });
  }, 1000);
}

export function act(action: Action) {
  const next = reduce(state, action, { questions: catalog?.questions ?? [], rng: Math.random });
  if (next === state) return;
  state = { ...next, rev: state.rev + 1 };
  saveState(state);
  send({ kind: 'state', state });
  emit();
}

export const getState = () => state;
export const getCatalog = () => catalog;
export const useGame = () => useSyncExternalStore(subscribe, () => state);
export const useCatalog = () => useSyncExternalStore(subscribe, () => catalog);
export const useShell = () => useSyncExternalStore(subscribe, () => shell);

/** Öffnet die öffentliche Ansicht und macht dieses Fenster zur Spielleiteransicht. */
export function openTv(): boolean {
  const url = `${location.href.split('#')[0]}#fernseher`;
  const w = window.open(url, 'zids-fernseher', 'popup,width=1280,height=720');
  if (!w) return false;
  tvWindow = w;
  lastTv = Date.now() + 6000;
  setShell({ role: 'leiter', tvAlive: true });
  return true;
}
export function closeTv() {
  try { tvWindow?.close(); } catch { /* bereits geschlossen */ }
  tvWindow = null;
  lastTv = 0;
  ignoreTvUntil = Date.now() + 2500;
  setShell({ role: 'einzel', tvAlive: false });
}

export function setCatalog(c: Catalog): boolean {
  catalog = c;
  const ok = saveCatalog(c);
  send({ kind: 'catalog' });
  emit();
  return ok;
}

// Liegt eine Excel-Datei im Ordner data/, wird sie beim Bauen eingebettet.
const bundled = import.meta.glob<string>('../../data/*.xlsx', { query: '?url', import: 'default', eager: true });
export const hasBundledCatalog = Object.keys(bundled).length > 0;

export async function loadBundledCatalog(): Promise<Catalog | null> {
  const [path, url] = Object.entries(bundled)[0] ?? [];
  if (!path || !url) return null;
  setShell({ catalogLoading: true, catalogError: null });
  try {
    const res = await fetch(url);
    const parsed = parseWorkbook(await res.arrayBuffer(), path.split('/').pop()!);
    if (parsed.questions.length) setCatalog(parsed);
    setShell({ catalogLoading: false, catalogError: parsed.questions.length ? null : parsed.issues[0]?.message ?? null });
    return parsed;
  } catch {
    setShell({ catalogLoading: false, catalogError: 'Der mitgelieferte Fragenkatalog konnte nicht gelesen werden.' });
    return null;
  }
}
if (!catalog && shell.role !== 'fernseher') void loadBundledCatalog();
