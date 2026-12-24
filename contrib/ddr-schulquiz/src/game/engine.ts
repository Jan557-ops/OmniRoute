import {
  MAX_GRADE, PASS_MARK, QUESTIONS_PER_EXAM, subjectsForGrade, type SubjectId,
} from './subjects';
import type {
  Action, Channel, Exam, Fx, GameState, Player, Question, Settings, Snapshot, WrongVariant,
} from './types';

export interface Ctx {
  questions: Question[];
  rng: () => number;
}

const CHANNELS: Channel[] = [
  'musik', 'glocke', 'kreide', 'schwamm', 'schluessel', 'glas', 'lineal', 'stempel', 'richtig',
];
const DEFAULT_VOLUME: Partial<Record<Channel, number>> = { musik: 0.35, kreide: 0.5, schwamm: 0.6 };

export const defaultSettings = (): Settings => ({
  muted: false,
  channels: Object.fromEntries(
    CHANNELS.map((c) => [c, { on: true, volume: DEFAULT_VOLUME[c] ?? 0.8 }]),
  ) as Settings['channels'],
  animations: true,
  intensity: 'voll',
  keys: true,
  ruler: true,
  tempo: 'normal',
  sharedSubjects: true,
});

export const initialState = (): GameState => ({
  version: 1, rev: 0, title: true, started: false, paused: false, showBook: false, turn: 0,
  phase: 'players', players: [], currentPlayerId: null, exam: null, result: null, winnerId: null,
  fx: { id: 0, type: 'none' }, skipAnim: 0, poolRequest: null, undo: [], settings: defaultSettings(),
});

const newPlayer = (id: string, name: string): Player => ({
  id, name, grade: 1, graduated: false, passed: [], failed: [], correct: 0, wrong: 0, skipped: 0,
  subjectsPlayed: {}, usedQuestionIds: [], usedSubjects: {}, gradesEntered: [],
});

export const currentPlayer = (s: GameState): Player | undefined =>
  s.players.find((p) => p.id === s.currentPlayerId);

export const poolOf = (questions: Question[], grade: number, subject: SubjectId): Question[] =>
  questions.filter((q) => q.grade === grade && q.subject === subject);

/** In der aktuellen Klassenrunde nicht mehr wählbare Fächer. */
export function blockedSubjects(s: GameState, player: Player): SubjectId[] {
  const own = player.usedSubjects[player.grade] ?? [];
  if (!s.settings.sharedSubjects) return own;
  return [...new Set(s.players.flatMap((p) => p.usedSubjects[player.grade] ?? []))];
}

const patchPlayer = (s: GameState, id: string, fn: (p: Player) => Player): GameState => ({
  ...s, players: s.players.map((p) => (p.id === id ? fn(p) : p)),
});

const withFx = (s: GameState, type: Fx['type'], variant?: WrongVariant): GameState => ({
  ...s, fx: { id: s.rev + 1, type, variant },
});

const snapshot = (s: GameState): Snapshot => ({
  players: s.players, exam: s.exam, phase: s.phase, currentPlayerId: s.currentPlayerId,
  result: s.result, winnerId: s.winnerId,
});

function pickQuestion(s: GameState, ctx: Ctx, player: Player, grade: number, subject: SubjectId, asked: string[]) {
  const free = poolOf(ctx.questions, grade, subject)
    .filter((q) => !player.usedQuestionIds.includes(q.id) && !asked.includes(q.id));
  // Fragen, die am Tisch noch niemand gehört hat, haben Vorrang.
  const fresh = free.filter((q) => !s.players.some((p) => p.usedQuestionIds.includes(q.id)));
  const from = fresh.length ? fresh : free;
  return { question: from[Math.floor(ctx.rng() * from.length)], free: free.length };
}

/** Setzt einen Spieler vor die Fächertafel; klingelt nur beim ersten Betreten der Klasse. */
function seat(s: GameState, id: string): GameState {
  const player = s.players.find((p) => p.id === id);
  if (!player || player.graduated) return s;
  let next: GameState = {
    ...s, phase: 'board', currentPlayerId: id, exam: null, result: null, poolRequest: null, turn: s.turn + 1,
  };
  // Klassenrunde aufgebraucht: alle Fächer wieder freigeben.
  const all = subjectsForGrade(player.grade).map((x) => x.id);
  const blocked = blockedSubjects(next, player);
  if (all.every((x) => blocked.includes(x))) {
    next = {
      ...next,
      players: next.players.map((p) =>
        p.id === id || s.settings.sharedSubjects
          ? { ...p, usedSubjects: { ...p.usedSubjects, [player.grade]: [] } }
          : p),
    };
  }
  if (!player.gradesEntered.includes(player.grade)) {
    next = patchPlayer(next, id, (p) => ({ ...p, gradesEntered: [...p.gradesEntered, p.grade] }));
    next = withFx(next, 'bell');
  }
  return next;
}

function nextInLine(s: GameState): string | null {
  const i = s.players.findIndex((p) => p.id === s.currentPlayerId);
  for (let k = 1; k <= s.players.length; k++) {
    const p = s.players[(i + k + s.players.length) % s.players.length];
    if (p && !p.graduated) return p.id;
  }
  return null;
}

function finishExam(s: GameState, exam: Exam): GameState {
  const correct = exam.results.filter((r) => r === 'correct').length;
  const passed = correct >= PASS_MARK;
  const graduated = passed && exam.grade >= MAX_GRADE;
  let next = patchPlayer(s, exam.playerId, (p) => {
    const used = p.usedSubjects[exam.grade] ?? [];
    const grade = passed && !graduated ? exam.grade + 1 : exam.grade;
    return {
      ...p,
      grade,
      graduated,
      passed: passed ? [...p.passed.filter((x) => x.grade !== exam.grade), { grade: exam.grade, subject: exam.subject, correct }] : p.passed,
      failed: passed ? p.failed : [...p.failed, { grade: exam.grade, subject: exam.subject, correct }],
      subjectsPlayed: { ...p.subjectsPlayed, [exam.subject]: (p.subjectsPlayed[exam.subject] ?? 0) + 1 },
      usedSubjects: { ...p.usedSubjects, [exam.grade]: [...used.filter((x) => x !== exam.subject), exam.subject] },
      // Die Zeugnisklingel gilt zugleich als Eingangsklingel der neuen Klasse.
      gradesEntered: p.gradesEntered.includes(grade) ? p.gradesEntered : [...p.gradesEntered, grade],
    };
  });
  const name = s.players.find((p) => p.id === exam.playerId)?.name ?? '';
  next = {
    ...next,
    phase: graduated ? 'graduation' : 'certificate',
    winnerId: graduated ? (s.winnerId ?? exam.playerId) : s.winnerId,
    result: { playerId: exam.playerId, name, grade: exam.grade, subject: exam.subject, correct, total: QUESTIONS_PER_EXAM, passed },
  };
  return withFx(next, graduated ? 'graduation' : 'certificate');
}

function wrongVariant(set: Settings, rng: () => number): WrongVariant {
  if (!set.animations) return 'plain';
  const options: WrongVariant[] = [];
  if (set.keys) options.push('keys');
  if (set.ruler) options.push('ruler');
  return options.length ? options[Math.floor(rng() * options.length)] : 'plain';
}

const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 28);
export const nameTaken = (s: GameState, name: string, except?: string) =>
  s.players.some((p) => p.id !== except && p.name.toLowerCase() === cleanName(name).toLowerCase());

/** Aktionen, die während einer Pause gesperrt sind. */
const PLAY_ACTIONS = new Set<Action['type']>([
  'selectPlayer', 'chooseSubject', 'judge', 'solution', 'next', 'skipQuestion', 'continue',
]);

/** Reine Spiellogik. Ungültige Aktionen geben den unveränderten Zustand zurück. */
export function reduce(s: GameState, a: Action, ctx: Ctx): GameState {
  if (s.paused && PLAY_ACTIONS.has(a.type)) return s;
  switch (a.type) {
    case 'newGame':
      return { ...initialState(), rev: s.rev, turn: s.turn + 1, title: false, settings: s.settings, fx: s.fx, skipAnim: s.skipAnim };
    case 'reset':
      return { ...initialState(), rev: s.rev, turn: s.turn + 1, settings: s.settings, fx: s.fx, skipAnim: s.skipAnim };
    case 'load':
      return { ...a.state, rev: s.rev, turn: Math.max(s.turn, a.state.turn) + 1, title: false, paused: false, showBook: false, poolRequest: null, fx: { id: s.rev + 1, type: 'none' }, skipAnim: s.skipAnim };
    case 'title':
      return { ...s, title: a.show, showBook: false };
    case 'addPlayer': {
      const name = cleanName(a.name);
      if (!name || nameTaken(s, name)) return s;
      const id = `s${s.rev + 1}-${Math.floor(ctx.rng() * 1e6)}`;
      const next = { ...s, players: [...s.players, newPlayer(id, name)], undo: [] };
      return next.phase === 'end' ? seat(next, id) : next;
    }
    case 'renamePlayer': {
      const name = cleanName(a.name);
      if (!name || nameTaken(s, name, a.id)) return s;
      const next = patchPlayer(s, a.id, (p) => ({ ...p, name }));
      return {
        ...next, undo: [],
        result: s.result?.playerId === a.id ? { ...s.result, name } : s.result,
      };
    }
    case 'removePlayer': {
      const players = s.players.filter((p) => p.id !== a.id);
      const base: GameState = { ...s, players, undo: [], winnerId: s.winnerId === a.id ? null : s.winnerId };
      if (s.currentPlayerId !== a.id || s.phase === 'players') return base;
      const heir = nextInLine(s);
      const cleared: GameState = { ...base, currentPlayerId: null, exam: null, result: null, poolRequest: null };
      if (heir && heir !== a.id) return seat(cleared, heir);
      return { ...cleared, phase: players.length ? 'end' : 'players' };
    }
    case 'start':
      if (s.phase !== 'players' || !s.players.length) return s;
      return seat({ ...s, started: true }, s.players[0].id);
    case 'selectPlayer':
      // Während einer laufenden Prüfung muss diese zuerst abgebrochen werden.
      if (s.phase !== 'board' && s.phase !== 'certificate' && s.phase !== 'end') return s;
      if (s.phase === 'board' && s.currentPlayerId === a.id) return s;
      return seat(s, a.id);
    case 'chooseSubject': {
      const player = currentPlayer(s);
      if (s.phase !== 'board' || !player) return s;
      const subject = a.subject;
      if (!subjectsForGrade(player.grade).some((x) => x.id === subject)) return s;
      if (blockedSubjects(s, player).includes(subject)) return s;
      if (poolOf(ctx.questions, player.grade, subject).length < QUESTIONS_PER_EXAM)
        return { ...s, poolRequest: { reason: 'missing', subject } };
      const { question, free } = pickQuestion(s, ctx, player, player.grade, subject, []);
      if (free < QUESTIONS_PER_EXAM) return { ...s, poolRequest: { reason: 'subject', subject } };
      const exam: Exam = {
        id: `e${s.rev + 1}`, playerId: player.id, grade: player.grade, subject, results: [],
        question, asked: [question.id], judged: false, solutionShown: false,
      };
      const next = patchPlayer(s, player.id, (p) => ({ ...p, usedQuestionIds: [...p.usedQuestionIds, question.id] }));
      return { ...next, phase: 'exam', exam, result: null, undo: [], poolRequest: null };
    }
    case 'releasePool': {
      const req = s.poolRequest;
      const player = currentPlayer(s);
      if (!req || !player || req.reason === 'missing' || req.reason === 'exhausted') return { ...s, poolRequest: null };
      const grade = s.exam?.grade ?? player.grade;
      const asked = s.exam?.asked ?? [];
      const ids = new Set(poolOf(ctx.questions, grade, req.subject).map((q) => q.id).filter((id) => !asked.includes(id)));
      const freed = patchPlayer({ ...s, poolRequest: null }, player.id, (p) => ({
        ...p, usedQuestionIds: p.usedQuestionIds.filter((id) => !ids.has(id)),
      }));
      return reduce(freed, req.reason === 'skip' ? { type: 'skipQuestion' } : { type: 'chooseSubject', subject: req.subject }, ctx);
    }
    case 'dismissPool':
      return s.poolRequest ? { ...s, poolRequest: null } : s;
    case 'solution':
      if (s.phase !== 'exam' || !s.exam || s.exam.solutionShown) return s;
      return { ...s, exam: { ...s.exam, solutionShown: true } };
    case 'judge': {
      const { exam } = s;
      if (s.phase !== 'exam' || !exam || exam.judged) return s;
      const ok = a.verdict === 'correct';
      const next = patchPlayer(s, exam.playerId, (p) => ({
        ...p, correct: p.correct + (ok ? 1 : 0), wrong: p.wrong + (ok ? 0 : 1),
      }));
      return withFx({
        ...next, poolRequest: null, undo: [...s.undo, snapshot(s)].slice(-6),
        exam: { ...exam, judged: true, results: [...exam.results, a.verdict] },
      }, ok ? 'correct' : 'wrong', ok ? undefined : wrongVariant(s.settings, ctx.rng));
    }
    case 'next': {
      const { exam } = s;
      const player = currentPlayer(s);
      if (s.phase !== 'exam' || !exam?.judged || !player) return s;
      if (exam.results.length >= QUESTIONS_PER_EXAM) return finishExam(s, exam);
      const { question } = pickQuestion(s, ctx, player, exam.grade, exam.subject, exam.asked);
      if (!question) {
        // Nur nach vielen übersprungenen Fragen möglich.
        const inExam = poolOf(ctx.questions, exam.grade, exam.subject).every((q) => exam.asked.includes(q.id));
        if (!inExam) {
          const ids = new Set(poolOf(ctx.questions, exam.grade, exam.subject).map((q) => q.id));
          return reduce(patchPlayer(s, player.id, (p) => ({
            ...p, usedQuestionIds: p.usedQuestionIds.filter((id) => !ids.has(id) || exam.asked.includes(id)),
          })), a, ctx);
        }
        return { ...s, poolRequest: { reason: 'exhausted', subject: exam.subject } };
      }
      const next = patchPlayer(s, player.id, (p) => ({ ...p, usedQuestionIds: [...p.usedQuestionIds, question.id] }));
      return { ...next, exam: { ...exam, question, asked: [...exam.asked, question.id], judged: false, solutionShown: false } };
    }
    case 'skipQuestion': {
      const { exam } = s;
      const player = currentPlayer(s);
      if (s.phase !== 'exam' || !exam || exam.judged || !player) return s;
      const pool = poolOf(ctx.questions, exam.grade, exam.subject);
      // Für die restlichen Pflichtfragen müssen genug ungestellte Fragen übrig bleiben.
      const remaining = QUESTIONS_PER_EXAM - exam.results.length;
      if (pool.filter((q) => !exam.asked.includes(q.id)).length < remaining)
        return { ...s, poolRequest: { reason: 'exhausted', subject: exam.subject } };
      const { question, free } = pickQuestion(s, ctx, player, exam.grade, exam.subject, exam.asked);
      if (free < remaining) return { ...s, poolRequest: { reason: 'skip', subject: exam.subject } };
      const next = patchPlayer(s, player.id, (p) => ({
        ...p, skipped: p.skipped + 1, usedQuestionIds: [...p.usedQuestionIds, question.id],
      }));
      return { ...next, exam: { ...exam, question, asked: [...exam.asked, question.id], solutionShown: false } };
    }
    case 'undo': {
      const last = s.undo.at(-1);
      if (!last) return s;
      return { ...s, ...last, undo: s.undo.slice(0, -1), poolRequest: null, turn: s.turn + 1, fx: { id: s.rev + 1, type: 'none' } };
    }
    case 'abortExam': {
      const { exam } = s;
      if (s.phase !== 'exam' || !exam) return s;
      const ok = exam.results.filter((r) => r === 'correct').length;
      const next = patchPlayer(s, exam.playerId, (p) => ({
        ...p, correct: p.correct - ok, wrong: p.wrong - (exam.results.length - ok),
      }));
      return { ...seat({ ...next, undo: [] }, exam.playerId), undo: [] };
    }
    case 'continue': {
      if (s.phase !== 'certificate' && s.phase !== 'graduation') return s;
      const id = nextInLine(s);
      return id ? seat(s, id) : { ...s, phase: 'end', exam: null, result: null };
    }
    case 'endGame':
      if (s.phase === 'players' || s.phase === 'exam') return s;
      return { ...s, phase: 'end', exam: null, result: null, poolRequest: null };
    case 'setGrade': {
      const player = s.players.find((p) => p.id === a.id);
      if (!player || a.grade < 1 || a.grade > MAX_GRADE || !Number.isInteger(a.grade)) return s;
      if (s.phase === 'exam' && s.currentPlayerId === a.id) return s;
      const next = patchPlayer({ ...s, undo: [], winnerId: s.winnerId === a.id ? null : s.winnerId }, a.id, (p) => ({
        ...p, grade: a.grade, graduated: false, passed: p.passed.filter((x) => x.grade < a.grade),
      }));
      const reseat = s.currentPlayerId === a.id && (s.phase === 'board' || s.phase === 'graduation' || s.phase === 'certificate');
      return reseat ? seat(next, a.id) : next;
    }
    case 'pause':
      return s.paused === a.on ? s : { ...s, paused: a.on };
    case 'book':
      return s.showBook === a.on ? s : { ...s, showBook: a.on };
    case 'settings':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'channel':
      return {
        ...s,
        settings: {
          ...s.settings,
          channels: { ...s.settings.channels, [a.channel]: { ...s.settings.channels[a.channel], ...a.patch } },
        },
      };
    case 'skipAnim':
      return { ...s, skipAnim: s.skipAnim + 1 };
  }
}

/** Fortschritt in bestandenen Stufen: 0 (Klasse 1) bis 12 (Abschluss). */
export const progress = (p: Player): number => (p.graduated ? MAX_GRADE : p.grade - 1);

export function standings(s: GameState): Player[] {
  const quote = (p: Player) => p.correct / Math.max(1, p.correct + p.wrong);
  return [...s.players].sort((a, b) =>
    Number(b.id === s.winnerId) - Number(a.id === s.winnerId)
    || progress(b) - progress(a)
    || a.failed.length - b.failed.length
    || quote(b) - quote(a)
    || a.name.localeCompare(b.name, 'de'));
}
