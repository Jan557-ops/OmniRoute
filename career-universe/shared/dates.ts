/** Spielstand-Datumsarithmetik auf ISO-Strings (YYYY-MM-DD), vollständig unabhängig von der Systemuhr. */
const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(iso + "T00:00:00Z");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export const isIsoDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(ms(s)) && iso(ms(s)) === s;
export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY);
export const diffDays = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
export const daysInMonth = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
export const monthOf = (d: string) => d.slice(0, 7);
export const monthStart = (d: string) => d.slice(0, 7) + "-01";
export const monthEnd = (d: string) => d.slice(0, 8) + String(daysInMonth(d)).padStart(2, "0");
export const isMonthEnd = (d: string) => +d.slice(8) === daysInMonth(d);
/** 1 = Montag … 7 = Sonntag */
export const weekday = (d: string) => new Date(ms(d)).getUTCDay() || 7;
export function addMonths(d: string, n: number): string {
  const total = +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1) + n;
  const first = `${String(Math.floor(total / 12)).padStart(4, "0")}-${String((total % 12) + 1).padStart(2, "0")}-01`;
  return first.slice(0, 8) + String(Math.min(+d.slice(8), daysInMonth(first))).padStart(2, "0");
}
export const addYears = (d: string, n: number) => addMonths(d, n * 12);
export function ageAt(birth: string, on: string): number {
  return +on.slice(0, 4) - +birth.slice(0, 4) - (on.slice(5) < birth.slice(5) ? 1 : 0);
}
export const monthsBetween = (a: string, b: string) => Math.round((diffDays(a, b) / 30.4375) * 10) / 10;
export const minDate = (a: string, b: string) => (a < b ? a : b);
export const maxDate = (a: string, b: string) => (a > b ? a : b);
const MONTHS = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
export const fmtDate = (d?: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : "–");
export const fmtLong = (d?: string | null) => (d ? `${+d.slice(8, 10)}. ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "–");
export const fmtMonth = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]!.slice(0, 3)} ${d.slice(2, 4)}`;
export function seasonLabelFor(d: string, startMonth = 7): string {
  const y = +d.slice(0, 4) - (+d.slice(5, 7) < startMonth ? 1 : 0);
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}
