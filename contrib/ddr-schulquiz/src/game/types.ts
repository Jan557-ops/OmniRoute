import type { SubjectId } from './subjects';

export interface Question {
  id: string;
  grade: number;
  subject: SubjectId;
  text: string;
  answer: string;
}

export interface PassedGrade { grade: number; subject: SubjectId; correct: number }
export interface FailedExam { grade: number; subject: SubjectId; correct: number }

export interface Player {
  id: string;
  name: string;
  grade: number;
  graduated: boolean;
  passed: PassedGrade[];
  failed: FailedExam[];
  correct: number;
  wrong: number;
  skipped: number;
  /** Abgeschlossene Prüfungen je Fach. */
  subjectsPlayed: Partial<Record<SubjectId, number>>;
  usedQuestionIds: string[];
  /** In der laufenden Klassenrunde verbrauchte Fächer, je Klassenstufe. */
  usedSubjects: Record<number, SubjectId[]>;
  /** Klassenstufen, die schon einmal betreten wurden (Eingangsklingel). */
  gradesEntered: number[];
}

export type Verdict = 'correct' | 'wrong';

export interface Exam {
  id: string;
  playerId: string;
  grade: number;
  subject: SubjectId;
  /** Bewertungen der bisherigen Fragen (0–3). */
  results: Verdict[];
  question: Question;
  /** Alle in dieser Prüfung gezeigten Fragen, auch übersprungene. */
  asked: string[];
  /** Ist die aktuelle Frage bereits bewertet? */
  judged: boolean;
  solutionShown: boolean;
}

export interface ExamResult {
  playerId: string;
  name: string;
  grade: number;
  subject: SubjectId;
  correct: number;
  total: number;
  passed: boolean;
}

export type Phase = 'players' | 'board' | 'exam' | 'certificate' | 'graduation' | 'end';

export type FxType = 'none' | 'bell' | 'correct' | 'wrong' | 'certificate' | 'graduation';
export type WrongVariant = 'keys' | 'ruler' | 'plain';
export interface Fx { id: number; type: FxType; variant?: WrongVariant }

export type PoolReason = 'subject' | 'skip' | 'missing' | 'exhausted';
export interface PoolRequest { reason: PoolReason; subject: SubjectId }

export type Channel =
  | 'musik' | 'glocke' | 'kreide' | 'schwamm' | 'schluessel' | 'glas' | 'lineal' | 'stempel' | 'richtig';

export interface Settings {
  muted: boolean;
  channels: Record<Channel, { on: boolean; volume: number }>;
  animations: boolean;
  intensity: 'voll' | 'reduziert';
  keys: boolean;
  ruler: boolean;
  tempo: 'langsam' | 'normal' | 'schnell';
  /** true: ein Fach ist pro Klasse nur einmal für alle Spieler verfügbar. */
  sharedSubjects: boolean;
}

export interface Snapshot {
  players: Player[];
  exam: Exam | null;
  phase: Phase;
  currentPlayerId: string | null;
  result: ExamResult | null;
  winnerId: string | null;
}

export interface GameState extends Snapshot {
  version: 1;
  /** Steigt mit jeder Änderung; dient zum Abgleich mehrerer Fenster. */
  rev: number;
  /** Titelbildschirm sichtbar (Spielstand bleibt erhalten). */
  title: boolean;
  /** Mindestens ein Spiel wurde begonnen. */
  started: boolean;
  paused: boolean;
  /** Klassenbuch auf dem Fernseher einblenden. */
  showBook: boolean;
  /** Zähler für das Tafelbild eines Zuges. */
  turn: number;
  fx: Fx;
  /** Zähler: laufende Animationen überspringen. */
  skipAnim: number;
  poolRequest: PoolRequest | null;
  undo: Snapshot[];
  settings: Settings;
}

export type Action =
  | { type: 'newGame' }
  | { type: 'title'; show: boolean }
  | { type: 'addPlayer'; name: string }
  | { type: 'renamePlayer'; id: string; name: string }
  | { type: 'removePlayer'; id: string }
  | { type: 'start' }
  | { type: 'selectPlayer'; id: string }
  | { type: 'chooseSubject'; subject: SubjectId }
  | { type: 'releasePool' }
  | { type: 'dismissPool' }
  | { type: 'judge'; verdict: Verdict }
  | { type: 'solution' }
  | { type: 'next' }
  | { type: 'skipQuestion' }
  | { type: 'undo' }
  | { type: 'abortExam' }
  | { type: 'continue' }
  | { type: 'endGame' }
  | { type: 'setGrade'; id: string; grade: number }
  | { type: 'pause'; on: boolean }
  | { type: 'book'; on: boolean }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'channel'; channel: Channel; patch: Partial<{ on: boolean; volume: number }> }
  | { type: 'skipAnim' }
  | { type: 'load'; state: GameState }
  | { type: 'reset' };
