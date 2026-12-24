export type SubjectId =
  | 'mathematik' | 'deutsch' | 'heimatkunde' | 'musik' | 'sport' | 'zeichnen' | 'werken'
  | 'russisch' | 'geschichte' | 'geografie' | 'biologie' | 'physik' | 'chemie'
  | 'staatsbuergerkunde' | 'polytechnik' | 'astronomie';

export interface Subject {
  id: SubjectId;
  name: string;
  /** Erste Klassenstufe, in der das Fach unterrichtet wird. */
  from: number;
  /** Farbton der Akzentkreide. */
  chalk: string;
  aliases: string[];
}

const YELLOW = '#f3e3a0';
const BLUE = '#b9dcec';
const PINK = '#f2c3bd';
const GREEN = '#c5e3b4';
const ORANGE = '#f1cb9a';

export const SUBJECTS: Subject[] = [
  { id: 'mathematik', name: 'Mathematik', from: 1, chalk: YELLOW, aliases: ['mathe', 'rechnen'] },
  { id: 'deutsch', name: 'Deutsch', from: 1, chalk: PINK, aliases: ['deutsche sprache'] },
  { id: 'heimatkunde', name: 'Heimatkunde', from: 1, chalk: GREEN, aliases: ['sachkunde'] },
  { id: 'musik', name: 'Musik', from: 1, chalk: BLUE, aliases: [] },
  { id: 'sport', name: 'Sport', from: 1, chalk: ORANGE, aliases: ['turnen'] },
  { id: 'zeichnen', name: 'Zeichnen', from: 1, chalk: PINK, aliases: ['kunst', 'kunsterziehung'] },
  { id: 'werken', name: 'Werken', from: 1, chalk: ORANGE, aliases: ['werkunterricht'] },
  { id: 'russisch', name: 'Russisch', from: 5, chalk: PINK, aliases: [] },
  { id: 'geschichte', name: 'Geschichte', from: 5, chalk: ORANGE, aliases: [] },
  { id: 'geografie', name: 'Geografie', from: 5, chalk: BLUE, aliases: ['geographie', 'erdkunde'] },
  { id: 'biologie', name: 'Biologie', from: 5, chalk: GREEN, aliases: ['bio'] },
  { id: 'physik', name: 'Physik', from: 7, chalk: BLUE, aliases: [] },
  { id: 'chemie', name: 'Chemie', from: 7, chalk: GREEN, aliases: [] },
  { id: 'staatsbuergerkunde', name: 'Staatsbürgerkunde', from: 8, chalk: PINK, aliases: ['stabü', 'stabue', 'stabi'] },
  { id: 'polytechnik', name: 'Polytechnischer Unterricht', from: 8, chalk: YELLOW, aliases: ['polytechnik', 'pa', 'esp', 'uTP', 'produktive arbeit'] },
  { id: 'astronomie', name: 'Astronomie', from: 10, chalk: YELLOW, aliases: [] },
];

export const MAX_GRADE = 12;
export const GRADES = Array.from({ length: MAX_GRADE }, (_, i) => i + 1);
export const QUESTIONS_PER_POOL = 5;
export const QUESTIONS_PER_EXAM = 3;
export const PASS_MARK = 2;

export const subjectById = (id: SubjectId): Subject => SUBJECTS.find((s) => s.id === id)!;
export const subjectsForGrade = (grade: number): Subject[] => SUBJECTS.filter((s) => s.from <= grade);

/** Anzahl Fragen eines vollständigen Katalogs (141 Fach-Klassen-Kombinationen × 5 = 705). */
export const EXPECTED_QUESTIONS =
  GRADES.reduce((n, g) => n + subjectsForGrade(g).length, 0) * QUESTIONS_PER_POOL;

const norm = (s: string) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '');

const LOOKUP = new Map<string, SubjectId>();
for (const s of SUBJECTS) for (const n of [s.name, s.id, ...s.aliases]) LOOKUP.set(norm(n), s.id);

export const findSubject = (raw: string): SubjectId | undefined => LOOKUP.get(norm(raw));
