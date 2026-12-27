export function money(v: number | null | undefined): string {
  if (v === null || v === undefined) return "–";
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  const n = (x: number, d: number) => x.toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: d });
  if (a >= 1_000_000) return `${sign}${n(a / 1_000_000, a >= 10_000_000 ? 1 : 2)} Mio. €`;
  if (a >= 10_000) return `${sign}${n(a / 1000, 0)}.000 €`.replace(/(\d+)\.000 €/, (_, x) => `${x}.000 €`);
  return `${sign}${n(a, 0)} €`;
}
export const fill = (t: string, v: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined || v[k] === null ? m : String(v[k])));
export const list = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} und ${a.at(-1)}`);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
