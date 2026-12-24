import { defaultSettings, initialState } from '../game/engine';
import { MAX_GRADE, SUBJECTS } from '../game/subjects';
import type { GameState, Player } from '../game/types';
import type { Catalog } from '../importer/excel';

const KEY = { state: 'zids.spielstand', catalog: 'zids.katalog', saves: 'zids.staende' };

export interface SaveSlot { id: string; label: string; savedAt: string; state: GameState }

let storageOk = true;
export const storageWorks = () => storageOk;

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    storageOk = true;
  } catch {
    storageOk = false;
  }
  return storageOk;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const SUBJECT_IDS = new Set<string>(SUBJECTS.map((s) => s.id));

function validPlayer(v: unknown): v is Player {
  return isObj(v) && typeof v.id === 'string' && typeof v.name === 'string'
    && isNum(v.grade) && v.grade >= 1 && v.grade <= MAX_GRADE
    && isNum(v.correct) && isNum(v.wrong) && isNum(v.skipped)
    && Array.isArray(v.passed) && Array.isArray(v.failed) && Array.isArray(v.gradesEntered)
    && strings(v.usedQuestionIds) && isObj(v.usedSubjects) && Object.values(v.usedSubjects).every(strings)
    && isObj(v.subjectsPlayed);
}

const PHASES = ['players', 'board', 'exam', 'certificate', 'graduation', 'end'];

/** Prüft einen geladenen Spielstand; beschädigte Daten ergeben null statt eines Absturzes. */
export function parseState(v: unknown): GameState | null {
  if (!isObj(v) || v.version !== 1 || !Array.isArray(v.players) || !v.players.every(validPlayer)) return null;
  if (!PHASES.includes(v.phase as string) || !isNum(v.rev) || !isNum(v.turn)) return null;
  const base = initialState();
  const s = v as unknown as GameState;
  const def = defaultSettings();
  const channels = { ...def.channels };
  for (const c of Object.keys(channels) as (keyof typeof channels)[]) {
    const x = s.settings?.channels?.[c];
    if (x && typeof x.on === 'boolean' && isNum(x.volume)) channels[c] = { on: x.on, volume: Math.min(1, Math.max(0, x.volume)) };
  }
  const state: GameState = { ...base, ...s, undo: Array.isArray(s.undo) ? s.undo : [], settings: { ...def, ...s.settings, channels } };
  const has = (id: unknown) => state.players.some((p) => p.id === id);
  const q = state.exam?.question;
  if (state.phase === 'exam' && !(state.exam && has(state.exam.playerId) && q?.text && q.answer && SUBJECT_IDS.has(state.exam.subject))) return null;
  if ((state.phase === 'certificate' || state.phase === 'graduation') && !state.result) return null;
  if (state.phase === 'board' && !has(state.currentPlayerId)) return null;
  return state;
}

export const loadState = () => parseState(readJson(KEY.state));
export const saveState = (s: GameState) => writeJson(KEY.state, s);

export function loadCatalog(): Catalog | null {
  const c = readJson(KEY.catalog);
  return isObj(c) && Array.isArray(c.questions) && Array.isArray(c.issues) ? (c as unknown as Catalog) : null;
}
export const saveCatalog = (c: Catalog) => writeJson(KEY.catalog, c);

export function loadSlots(): SaveSlot[] {
  const v = readJson(KEY.saves);
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const state = isObj(x) ? parseState(x.state) : null;
    return state ? [{ ...(x as SaveSlot), state }] : [];
  });
}
export const saveSlots = (slots: SaveSlot[]) => writeJson(KEY.saves, slots);
export const STATE_KEY = KEY.state;
export const CATALOG_KEY = KEY.catalog;
