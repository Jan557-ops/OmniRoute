import { readFileSync } from 'node:fs';
import { utils, write } from 'xlsx';
import { describe, expect, it } from 'vitest';
import { blockedSubjects, currentPlayer, initialState, reduce, standings, type Ctx } from '../src/game/engine';
import { EXPECTED_QUESTIONS, GRADES, SUBJECTS, subjectsForGrade } from '../src/game/subjects';
import type { Action, GameState, Verdict } from '../src/game/types';
import { isComplete, parseWorkbook } from '../src/importer/excel';
import { DECOR, safeSketches } from '../src/stage/decor';
import { parseState } from '../src/store/persist';

const FILE = 'Zurueck_in_die_Schule_DDR_Quiz.xlsx';
const catalog = parseWorkbook(readFileSync(new URL(`../data/${FILE}`, import.meta.url)), FILE);

function rng(seed: number) {
  let a = seed;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) | 0; return (a >>> 0) / 4294967296; };
}
/** Führt Aktionen wie der Store aus (inklusive Revisionszähler). */
class Game {
  s: GameState = initialState();
  bells = 0;
  private lastFx = 0;
  ctx: Ctx;
  constructor(seed = 1, questions = catalog.questions) { this.ctx = { questions, rng: rng(seed) }; }
  do(a: Action) {
    const n = reduce(this.s, a, this.ctx);
    if (n === this.s) return false;
    this.s = { ...n, rev: this.s.rev + 1 };
    if (this.s.fx.id > this.lastFx) {
      this.lastFx = this.s.fx.id;
      if (['bell', 'certificate', 'graduation'].includes(this.s.fx.type)) this.bells++;
    }
    return true;
  }
  begin(...names: string[]) { this.do({ type: 'newGame' }); names.forEach((name) => this.do({ type: 'addPlayer', name })); this.do({ type: 'start' }); return this; }
  get p() { return currentPlayer(this.s)!; }
  pick() {
    const free = subjectsForGrade(this.p.grade).filter((x) => !blockedSubjects(this.s, this.p).includes(x.id));
    expect(free.length).toBeGreaterThan(0);
    this.do({ type: 'chooseSubject', subject: free[Math.floor(this.ctx.rng() * free.length)].id });
    if (this.s.poolRequest) this.do({ type: 'releasePool' });
    expect(this.s.phase).toBe('exam');
  }
  exam(...v: Verdict[]) { this.pick(); v.forEach((verdict) => { this.do({ type: 'judge', verdict }); this.do({ type: 'next' }); }); }
}
const OK = 'correct' as const; const NO = 'wrong' as const;

describe('Fragenkatalog', () => {
  it('enthält genau 705 Fragen in 141 Kombinationen ohne Beanstandung', () => {
    expect(EXPECTED_QUESTIONS).toBe(705);
    expect(catalog.issues).toEqual([]);
    expect(isComplete(catalog)).toBe(true);
    for (const g of GRADES) for (const s of subjectsForGrade(g))
      expect(catalog.questions.filter((q) => q.grade === g && q.subject === s.id)).toHaveLength(5);
  });
  it('liest Blätter je Klasse mit Zwischenüberschriften', () => {
    const wb = utils.book_new();
    utils.book_append_sheet(wb, utils.aoa_to_sheet([['Klasse 5 (Fortsetzung)'], ['Mathematik'], ['Nr.', 'Frage', 'Lösung'], [1, 'A?', 12], [2, 'B?', '3'], ['Russisch'], ['Nr.', 'Frage', 'Lösung'], [1, 'C?', 'x']]), 'Klasse 5');
    const r = parseWorkbook(write(wb, { type: 'buffer', bookType: 'xlsx' }), 'a.xlsx');
    expect(r.questions.map((q) => [q.grade, q.subject, q.text, q.answer])).toEqual([[5, 'mathematik', 'A?', '12'], [5, 'mathematik', 'B?', '3'], [5, 'russisch', 'C?', 'x']]);
  });
  it('meldet Fehler mit Blatt und Zeile', () => {
    const wb = utils.book_new();
    utils.book_append_sheet(wb, utils.aoa_to_sheet([['Klasse', 'Fach', 'Frage', 'Lösung'], [1, 'Mathe', 'Gut?', 'ja'], [13, 'Mathe', 'X?', 'y'], [2, 'Informatik', 'X?', 'y'], [2, 'Physik', 'X?', 'y'], [2, 'Mathe', 'Ohne?', '']]), 'T');
    const r = parseWorkbook(write(wb, { type: 'buffer', bookType: 'xlsx' }), 'a.xlsx');
    expect(r.questions).toHaveLength(1);
    const rows = r.issues.filter((i) => i.where.startsWith('Blatt'));
    expect(rows.map((i) => i.where)).toEqual([3, 4, 5, 6].map((n) => `Blatt „T“, Zeile ${n}`));
    expect(rows[2].message).toContain('erst ab Klasse 7');
  });
  it('lehnt fremde und kaputte Dateien verständlich ab', () => {
    expect(parseWorkbook(new TextEncoder().encode('Hallo Welt'), 'x.txt').issues[0].message).toContain('keine Excel-Datei');
    expect(parseWorkbook(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2]), 'x.xlsx').questions).toEqual([]);
  });
});

describe('Prüfungsablauf', () => {
  it.each([[[OK, OK, OK], true], [[OK, OK, NO], true], [[NO, OK, NO], false], [[NO, NO, NO], false]])('%j ergibt bestanden=%s', (v, passed) => {
    const g = new Game().begin('Anna', 'Bernd');
    g.exam(...(v as Verdict[]));
    expect(g.s.phase).toBe('certificate');
    expect(g.s.result?.passed).toBe(passed);
    expect(g.s.players[0].grade).toBe(passed ? 2 : 1);
    expect(g.s.players[0].failed).toHaveLength(passed ? 0 : 1);
    g.do({ type: 'continue' });
    expect(g.p.name).toBe('Bernd');
  });
  it('klingelt beim ersten Betreten und bei Prüfungsende, aber nie doppelt', () => {
    const g = new Game().begin('Anna');
    expect(g.bells).toBe(1);
    g.exam(NO, NO, NO); expect(g.bells).toBe(2);
    g.do({ type: 'continue' }); expect(g.bells).toBe(2);
    g.exam(OK, OK, OK); expect(g.bells).toBe(3);
    g.do({ type: 'continue' }); expect(g.p.grade).toBe(2); expect(g.bells).toBe(3);
  });
  it('macht Bewertungen rückgängig, auch nach dem Zeugnis', () => {
    const g = new Game().begin('Anna', 'Bernd');
    g.exam(OK, NO, NO);
    g.do({ type: 'undo' });
    expect(g.s.phase).toBe('exam');
    expect(g.s.players[0]).toMatchObject({ correct: 1, wrong: 1, grade: 1, failed: [] });
    g.do({ type: 'judge', verdict: OK }); g.do({ type: 'next' });
    expect(g.s.result?.passed).toBe(true);
    expect(g.s.players[0].grade).toBe(2);
  });
  it('ignoriert doppelte Bewertungen und Weiter ohne Bewertung', () => {
    const g = new Game().begin('Anna'); g.pick();
    expect(g.do({ type: 'next' })).toBe(false);
    g.do({ type: 'judge', verdict: OK });
    expect(g.do({ type: 'judge', verdict: OK })).toBe(false);
    expect(g.p.correct).toBe(1);
  });
  it('erlaubt zwei Ersatzfragen, wiederholt nichts und meldet danach das Ende', () => {
    const g = new Game().begin('Anna'); g.pick();
    g.do({ type: 'skipQuestion' }); g.do({ type: 'skipQuestion' });
    expect(new Set(g.s.exam!.asked).size).toBe(3);
    g.do({ type: 'skipQuestion' });
    expect(g.s.poolRequest?.reason).toBe('exhausted');
    for (const verdict of [OK, OK, NO]) { g.do({ type: 'judge', verdict }); g.do({ type: 'next' }); }
    expect(g.s.phase).toBe('certificate');
  });
  it('fragt den Spielleiter, wenn der Vorrat aufgebraucht ist', () => {
    const g = new Game().begin('Anna');
    g.do({ type: 'chooseSubject', subject: 'musik' });
    for (let i = 0; i < 3; i++) { g.do({ type: 'judge', verdict: NO }); g.do({ type: 'next' }); }
    g.do({ type: 'continue' });
    expect(g.do({ type: 'chooseSubject', subject: 'musik' })).toBe(false);
    for (const s of subjectsForGrade(1).filter((x) => x.id !== 'musik')) {
      g.do({ type: 'chooseSubject', subject: s.id });
      for (let i = 0; i < 3; i++) { g.do({ type: 'judge', verdict: NO }); g.do({ type: 'next' }); }
      g.do({ type: 'continue' });
    }
    // Alle sieben Fächer verbraucht: neue Klassenrunde, aber zu wenige frische Fragen.
    expect(blockedSubjects(g.s, g.p)).toEqual([]);
    g.do({ type: 'chooseSubject', subject: 'musik' });
    expect(g.s.poolRequest?.reason).toBe('subject');
    expect(g.s.phase).toBe('board');
    g.do({ type: 'releasePool' });
    expect(g.s.phase).toBe('exam');
  });
  it('streicht beim Abbruch die Teilbewertungen', () => {
    const g = new Game().begin('Anna'); g.pick(); g.do({ type: 'judge', verdict: NO }); g.do({ type: 'abortExam' });
    expect(g.s.phase).toBe('board');
    expect(g.p).toMatchObject({ correct: 0, wrong: 0, failed: [] });
    expect(blockedSubjects(g.s, g.p)).toEqual([]);
  });
  it('sperrt Spielzüge in der Pause', () => {
    const g = new Game().begin('Anna'); g.do({ type: 'pause', on: true });
    expect(g.do({ type: 'chooseSubject', subject: 'musik' })).toBe(false);
  });
  it('sperrt Fächer wahlweise für alle oder nur für den Spieler', () => {
    const g = new Game().begin('Anna', 'Bernd');
    g.exam(NO, NO, NO); const used = g.s.result!.subject; g.do({ type: 'continue' });
    expect(blockedSubjects(g.s, g.p)).toEqual([used]);
    g.do({ type: 'settings', patch: { sharedSubjects: false } });
    expect(blockedSubjects(g.s, g.p)).toEqual([]);
  });
  it('übersteht Entfernen des aktiven Schülers und Klassenwechsel', () => {
    const g = new Game().begin('Anna', 'Bernd'); g.pick();
    g.do({ type: 'removePlayer', id: g.p.id });
    expect(g.p.name).toBe('Bernd'); expect(g.s.exam).toBeNull();
    g.do({ type: 'setGrade', id: g.p.id, grade: 12 });
    expect(g.p.grade).toBe(12);
    g.exam(OK, OK, OK);
    expect(g.s.phase).toBe('graduation');
    g.do({ type: 'continue' }); expect(g.s.phase).toBe('end');
  });
});

describe('Vier Spieler bis zum Abitur', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))('Spielabend %i', (seed) => {
    const g = new Game(seed).begin('Anna', 'Bernd', 'Claudia', 'Dieter');
    const skill = [0.85, 0.7, 0.55, 0.4];
    const subjects = new Set<string>(); let exams = 0; let fails = 0;
    for (let guard = 0; g.s.phase !== 'end'; guard++) {
      expect(guard).toBeLessThan(4000);
      const i = g.s.players.findIndex((p) => p.id === g.p.id);
      const before = g.p;
      g.pick(); subjects.add(g.s.exam!.subject);
      expect(g.s.exam!.question.grade).toBe(before.grade);
      const asked: string[] = [];
      while (g.s.phase === 'exam') {
        if (g.ctx.rng() < 0.08) { g.do({ type: 'skipQuestion' }); if (g.s.poolRequest) g.do({ type: g.s.poolRequest.reason === 'skip' ? 'releasePool' : 'dismissPool' }); }
        asked.push(g.s.exam!.question.id);
        g.do({ type: 'judge', verdict: g.ctx.rng() < skill[i] ? OK : NO });
        g.do({ type: 'next' });
        expect(g.s.poolRequest).toBeNull();
      }
      expect(new Set(asked).size).toBe(3);
      exams++;
      const r = g.s.result!; const after = g.s.players[i];
      expect(r.passed).toBe(r.correct >= 2);
      if (!r.passed) { fails++; expect(after.grade).toBe(before.grade); } else if (before.grade < 12) expect(after.grade).toBe(before.grade + 1); else expect(after.graduated).toBe(true);
      expect(parseState(JSON.parse(JSON.stringify(g.s)))).toEqual(g.s);
      g.do({ type: 'continue' });
    }
    expect(g.s.players.every((p) => p.graduated && p.passed.length === 12)).toBe(true);
    expect(standings(g.s)[0].id).toBe(g.s.winnerId);
    expect(g.bells).toBe(exams + 4);
    expect(fails).toBe(g.s.players.reduce((n, p) => n + p.failed.length, 0));
    expect(subjects.size).toBeGreaterThan(10);
  });
});

describe('Dekoration und Spielstand', () => {
  it('zeigt bei keiner der 705 Fragen Beschriftungen aus Frage oder Lösung', () => {
    for (const q of catalog.questions) for (const s of safeSketches(q.subject, q.text, q.answer))
      for (const [, , t] of s?.labels ?? []) if (t.length > 1) expect(`${q.text} ${q.answer}`.toLowerCase()).not.toContain(t.toLowerCase());
  });
  it('hat für jedes Fach Zeichnungen', () => { for (const s of SUBJECTS) expect(DECOR[s.id].length).toBeGreaterThanOrEqual(4); });
  it('verwirft beschädigte Spielstände', () => {
    for (const bad of [null, 1, {}, { version: 1 }, { ...initialState(), phase: 'exam' }, { ...initialState(), players: [{}] }]) expect(parseState(bad)).toBeNull();
  });
});
