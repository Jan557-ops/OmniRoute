import { read, utils } from 'xlsx';
import {
  EXPECTED_QUESTIONS, GRADES, MAX_GRADE, QUESTIONS_PER_EXAM, QUESTIONS_PER_POOL, findSubject, subjectById, subjectsForGrade, type SubjectId,
} from '../game/subjects';
import type { Question } from '../game/types';

export interface Issue { level: 'fehler' | 'hinweis'; where: string; message: string }

export interface Catalog {
  fileName: string;
  importedAt: string;
  questions: Question[];
  issues: Issue[];
}

type Column = 'grade' | 'subject' | 'question' | 'answer';
const HEADERS: Record<Column, RegExp> = {
  grade: /^(klasse|klassenstufe|stufe|jahrgang|schuljahr)$/,
  subject: /^(fach|schulfach|unterrichtsfach)$/,
  question: /^(frage|aufgabe|fragen|fragestellung|pruefungsfrage|fragetext)$/,
  answer: /^(loesung|antwort|loesungen|antworten|richtige antwort|musterloesung|loesung antwort)$/,
};

const text = (v: unknown) => (v == null ? '' : String(v)).replace(/[\u00a0\s]+/g, ' ').trim();
const plain = (s: string) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function parseGrade(raw: string): number | undefined {
  const m = /^(?:klasse|klassenstufe|kl|stufe)?\.? ?(\d{1,2})(?:\. ?(?:klasse|klassenstufe|kl)?)?(?: \(?fortsetzung\)?)?$/i.exec(raw.trim());
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= MAX_GRADE ? n : undefined;
}

function headerOf(cells: string[]): Partial<Record<Column, number>> | null {
  const map: Partial<Record<Column, number>> = {};
  cells.forEach((c, i) => {
    for (const key of Object.keys(HEADERS) as Column[])
      if (map[key] === undefined && HEADERS[key].test(plain(c))) map[key] = i;
  });
  return map.question !== undefined && map.answer !== undefined ? map : null;
}

/**
 * Liest den Fragenkatalog. Unterstützt eine durchgehende Tabelle (Klasse | Fach | Frage | Lösung)
 * ebenso wie Blätter je Klasse oder Fach mit Zwischenüberschriften.
 */
export function parseWorkbook(data: ArrayBuffer | Uint8Array, fileName: string): Catalog {
  const issues: Issue[] = [];
  const questions: Question[] = [];
  const fail = (message: string): Catalog => ({
    fileName, importedAt: new Date().toISOString(), questions: [], issues: [{ level: 'fehler', where: fileName, message }],
  });

  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  // xlsx/xlsm = ZIP ("PK"), xls = OLE. Alles andere würde SheetJS als Text deuten.
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  if (!zip && !ole) return fail('Das ist keine Excel-Datei. Bitte eine Datei im Format .xlsx oder .xls wählen.');

  let book;
  try {
    book = read(bytes, { type: 'array', cellFormula: false, cellHTML: false });
  } catch {
    return fail('Die Datei lässt sich nicht öffnen. Vielleicht ist sie beschädigt oder mit einem Kennwort geschützt.');
  }

  const counters = new Map<string, number>();
  const seen = new Set<string>();
  let sawHeader = false;

  for (const sheet of book.SheetNames) {
    const rows = utils.sheet_to_json<unknown[]>(book.Sheets[sheet], { header: 1, raw: false, defval: '', blankrows: true });
    let grade = parseGrade(sheet);
    let subject: SubjectId | undefined = findSubject(sheet);
    let cols: Partial<Record<Column, number>> | null = null;

    rows.forEach((row, i) => {
      const cells = Array.from(row, text);
      const filled = cells.filter(Boolean);
      if (!filled.length) return;
      const header = headerOf(cells);
      if (header) { cols = header; sawHeader = true; return; }

      const q = cols ? cells[cols.question!] ?? '' : '';
      const a = cols ? cells[cols.answer!] ?? '' : '';

      if (!cols || (!q && !a) || filled.length === 1) {
        // Zwischenüberschrift wie „Klasse 5“ oder „Mathematik“
        let heading = false;
        for (const c of filled) {
          const g = parseGrade(c);
          const f = findSubject(c);
          if (g && (/[a-z]/i.test(c) || cols?.grade !== undefined)) { grade = g; heading = true; }
          if (f) { subject = f; heading = true; }
        }
        if (heading || !cols || filled.length === 1 && !q) return;
        if (!q && !a) return;
      }

      const where = `Blatt „${sheet}“, Zeile ${i + 1}`;
      const rawGrade = cols!.grade !== undefined ? cells[cols!.grade] ?? '' : '';
      const rawSubject = cols!.subject !== undefined ? cells[cols!.subject] ?? '' : '';
      const g = rawGrade ? parseGrade(rawGrade) : grade;
      const f = rawSubject ? findSubject(rawSubject) : subject;
      const bad = (message: string) => { issues.push({ level: 'fehler', where, message }); };

      if (!g) return bad(rawGrade ? `„${rawGrade}“ ist keine gültige Klassenstufe (1 bis 12).` : 'Die Klassenstufe fehlt.');
      if (!f) return bad(rawSubject ? `Das Fach „${rawSubject}“ ist unbekannt.` : 'Das Schulfach fehlt.');
      grade = g;
      subject = f;
      if (!q) return bad('Die Frage fehlt.');
      if (!a) return bad(`Die Lösung fehlt zu „${q}“.`);
      if (subjectById(f).from > g)
        return bad(`${subjectById(f).name} gibt es erst ab Klasse ${subjectById(f).from}, nicht in Klasse ${g}.`);

      const key = `${g}|${f}|${plain(q) || q}|${q}`;
      if (seen.has(key)) {
        issues.push({ level: 'hinweis', where, message: `Doppelte Frage übersprungen: „${q}“` });
        return;
      }
      seen.add(key);
      const pool = `${g}-${f}`;
      const n = (counters.get(pool) ?? 0) + 1;
      counters.set(pool, n);
      questions.push({ id: `${pool}-${n}`, grade: g, subject: f, text: q, answer: a });
    });
  }

  if (!sawHeader)
    return fail('Es wurden keine Spalten „Frage“ und „Lösung“ gefunden. Die erste Tabellenzeile muss die Überschriften Klasse, Fach, Frage und Lösung enthalten.');

  for (const g of GRADES)
    for (const s of subjectsForGrade(g)) {
      const n = counters.get(`${g}-${s.id}`) ?? 0;
      if (n === QUESTIONS_PER_POOL) continue;
      issues.push({
        level: n < QUESTIONS_PER_EXAM ? 'fehler' : 'hinweis',
        where: `Klasse ${g}, ${s.name}`,
        message: n === 0 ? 'Keine Fragen vorhanden. Das Fach ist nicht spielbar.'
          : n < QUESTIONS_PER_EXAM ? `Nur ${n} Fragen vorhanden. Für eine Prüfung sind ${QUESTIONS_PER_EXAM} nötig.`
            : `${n} statt ${QUESTIONS_PER_POOL} Fragen vorhanden.`,
      });
    }
  return { fileName, importedAt: new Date().toISOString(), questions, issues };
}

export const isComplete = (c: Catalog) => c.questions.length === EXPECTED_QUESTIONS && !c.issues.length;
