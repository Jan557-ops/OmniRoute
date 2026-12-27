import { useState } from "react";
import { HeartPulse } from "lucide-react";
import { addDays, fmtDate } from "../shared/dates.ts";
import { useGame } from "./api.tsx";
import { Btn, Combo, cx, Field, Modal, Num } from "./ui.tsx";

export const INJURIES = ["Verstauchter Knöchel", "Muskelfaserriss", "Zerrung", "Prellung", "Wadenprobleme", "Oberschenkelverletzung", "Leistenprobleme", "Knieverletzung", "Bänderriss", "Kreuzbandriss", "Rippenprellung", "Schulterverletzung", "Knochenbruch", "Gehirnerschütterung", "Rückenprobleme", "Krank"];
const QUICK: [number, string][] = [[3, "3 Tage"], [7, "1 Woche"], [14, "2 Wochen"], [28, "4 Wochen"], [60, "2 Monate"], [180, "6 Monate"]];
export const daysText = (n: number) => (n === 1 ? "noch 1 Tag" : `noch ${n} Tage`);

/** Verletzung eintragen oder die Prognose ändern. Danach weiß es die ganze App. */
export function InjuryDialog({ onClose }: { onClose: () => void }) {
  const g = useGame(), cur = g.shell.injury, [name, setName] = useState<string>(cur?.name ?? ""), [days, setDays] = useState<number | null>(cur?.days ?? null), ok = name.trim().length > 1 && !!days && !(cur && cur.name === name.trim() && cur.days === days);
  const save = async () => { if (ok && await g.run("health.injury", { injury: name.trim(), days })) onClose(); };
  return <Modal title={cur ? "Verletzung ändern" : "Verletzung eintragen"} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="text-soft">Einmal eintragen reicht. Bis du zurück bist, steht im Kalender Reha, Spiele laufen ohne dich, und niemand fragt dich nach Training oder Einsatz.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]"><Field label="Was ist es?"><Combo value={name} onChange={(v) => setName(v.slice(0, 80))} options={INJURIES} placeholder="z. B. Verstauchter Knöchel" /></Field><Field label="Tage bis zur Rückkehr"><Num value={days} onChange={setDays} min={1} max={500} placeholder="10" /></Field></div>
      <div className="mt-3 flex flex-wrap gap-1.5">{QUICK.map(([n, l]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={cx("rounded-md border px-2.5 py-1.5 text-[13px] font-semibold", days === n ? "border-lamp bg-lamp/12 text-lamp" : "border-line text-soft hover:text-ink")}>{l}</button>)}</div>
      <p className="num mt-3 min-h-6 text-soft">{days ? <>Zurück am <b className="text-ink">{fmtDate(addDays(g.date, days))}</b></> : "So lange, wie EA FC es anzeigt."}</p>
      <div className="mt-4 flex flex-wrap gap-2"><Btn type="submit" tone="main" disabled={!ok || g.busy}>{cur ? "Änderung speichern" : "Verletzung speichern"}</Btn>{cur && <Btn type="button" disabled={g.busy} onClick={async () => { if (await g.run("health.fit", {})) onClose(); }}>Ich bin wieder fit</Btn>}</div>
    </form>
  </Modal>;
}
/** Knopf samt Fenster, für jede Seite, auf der man es brauchen könnte. */
export function InjuryButton({ children, small, ghost }: { children: string; small?: boolean; ghost?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><Btn type="button" small={small} tone={ghost ? "ghost" : undefined} onClick={() => setOpen(true)}><HeartPulse size={small ? 14 : 16} />{children}</Btn>{open && <InjuryDialog onClose={() => setOpen(false)} />}</>;
}
/** Steht auf jeder Seite oben, solange du ausfällst. */
export function HurtStrip() {
  const h = useGame().shell.injury; if (!h) return null;
  return <div className="border-b border-bad/40 bg-bad/10"><div className="mx-auto flex w-full max-w-[1500px] items-center gap-3 px-3 py-1.5 sm:px-6"><HeartPulse size={17} className="shrink-0 text-bad" /><span className="min-w-0 flex-1 leading-snug"><b>{h.name}</b> <span className="num text-soft">{daysText(h.days)}, zurück am {fmtDate(h.until)}</span></span><InjuryButton small>Ändern</InjuryButton></div></div>;
}
/** Du schreibst im Chat, dass du verletzt bist. Eingetragen wird es trotzdem erst, wenn du es bestätigst. */
export const saysHurt = (t: string) => /\b(bin|hab|habe|mich)\b.{0,40}\b(verletzt|verletzung|gezerrt|zerrung|gebrochen|verstaucht|muskelfaserriss|bänderriss|kreuzbandriss)\b|\bverletzt\b.{0,24}\b(bin ich|falle? aus|ausfallen)\b/i.test(t) && !/\b(nicht|nie|kein\w*|war)\b.{0,14}\b(verletz|gezerrt|zerrung|gebrochen|verstaucht)|wieder fit/i.test(t);
