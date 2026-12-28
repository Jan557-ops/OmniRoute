import { blockedBy, type Day, dayMeant, dayText, missedTraining, within } from "../../shared/schedule.ts";
import { useMemo, useState } from "react";
import { CalendarHeart, X } from "lucide-react";
import { PLAN_KINDS, PLAN_LABEL, type PlanKind } from "../../server/data/outings.ts";
import { addDays, fmtDate, weekday } from "../../shared/dates.ts";
import { useGame, type Any } from "../api.tsx";
import { Ask, Btn, cx, money, Sel } from "../ui.tsx";

const DAY = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const cost = (n: number) => (n ? money(n, true) : "kostenlos");
const dayName = (today: string, d: string) => (d === today ? "Heute" : d === addDays(today, 1) ? "Morgen" : `${DAY[weekday(d) - 1]}, ${fmtDate(d).slice(0, 6)}`);

/** Auswahl unter dem Chat: Was, wo, wann und was es kostet. Erst der Knopf unten verabredet wirklich. */
const SHORT: Partial<Record<Day["kind"], string>> = { match: "Spieltag", travel: "Abreise", final: "Tag vor dem Spiel", training: "Training", double: "zweimal Training", recovery: "Auslaufen", free: "frei", vacation: "Urlaub", rehab: "Reha", trip: "verreist" };
const tag = (x?: Day) => (x && SHORT[x.kind] ? ` (${SHORT[x.kind]})` : "");
export function Planner({ d, p, start, said = "", pre = "", ai, onClose, onWait }: { d: Any; p: Any; start: PlanKind; said?: string; /** Schon angetippt, zum Beispiel auf der Karte. */ pre?: string; ai: boolean; onClose: () => void; onWait: (b: boolean) => void }) {
  const g = useGame(), [picked, setKind] = useState<PlanKind>(start), [pick, setPick] = useState(pre), [date, setDate] = useState<string>(() => { const from = p.far && start !== "zuhause" && dayMeant(said, d.date) === d.date ? addDays(d.date, 1) : dayMeant(said, d.date), one = d.plan.find((x: Day) => x.date >= from && !blockedBy(x, { id: "", kind: start })); return start === "trip" || !one || one.date > addDays(d.date, 9) ? from : one.date; }), balance = d.bank.balance as number;
  const all: Any[] = useMemo(() => d.outings.filter((o: Any) => p.outings.includes(o.id)), [d, p]), kinds = PLAN_KINDS.filter((k) => all.some((o) => o.kind === k)), kind = kinds.includes(picked) ? picked : kinds[0]!, month = +date.slice(5, 7);
  const planned = d.matches.filter((m: Any) => m.status === "planned" && !d.plan.find((x: Day) => x.date === m.date)?.missed), game = (from: string, days: number) => planned.find((m: Any) => m.date >= from && m.date < addDays(from, days));
  const why = (o: Any) => (p.far && !o.remote && date === d.date ? "Muss erst anreisen, geht ab morgen" : o.price > balance ? "Dafür reicht dein Konto nicht" : (o.days ?? 1) > 1 && game(date, o.days) ? `Da spielst du gegen ${game(date, o.days).opponent}` : blockedBy(d.plan.find((x: Day) => x.date === date), o));
  const lose = (o: Any) => ((o.days ?? 1) > 1 ? missedTraining(within(d.plan, date, addDays(date, o.days - 1))) : 0), today: Day | undefined = d.plan.find((x: Day) => x.date === date);
  const list = all.filter((o) => o.kind === kind && (!o.months || o.months.includes(month))), chosen = list.find((o) => o.id === pick && !why(o)), busy = p.dates.some((a: Any) => a.date === date);
  const days = Array.from({ length: kind === "trip" ? 45 : 10 }, (_, i) => addDays(d.date, i)), day = days.includes(date) ? date : d.date;
  const go = async () => {
    if (!chosen) return; const i = { person_id: p.id, outing: chosen.id, date: day }; onWait(ai);
    const r = ai ? await g.run("", i, { path: `/careers/${g.id}/ai/outing` }) : await g.run("chat.outing", i); onWait(false); if (r) onClose();
  };
  return <section aria-label="Was unternehmen" className="mb-3 flex min-h-[250px] flex-col rounded-xl border border-edge bg-deep p-3">
    <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-[15px]">Was machen wir?</h3><button type="button" aria-label="Auswahl schließen" onClick={onClose} className="rounded p-1 text-mute hover:text-ink"><X size={17} /></button></div>
    <div role="radiogroup" aria-label="Art" className="mb-2 flex shrink-0 gap-1.5 overflow-x-auto pb-1">{kinds.map((k) => <button key={k} type="button" role="radio" aria-checked={k === kind} onClick={() => { setKind(k); setPick(""); if (!(k === "trip")) setDate((x) => (x > addDays(d.date, 9) ? d.date : x)); }} className={cx("rounded-full border px-3 py-1 text-[13px] font-semibold whitespace-nowrap", k === kind ? "border-lamp bg-lamp/15 text-ink" : "border-edge text-soft hover:border-mute")}>{PLAN_LABEL[k]}</button>)}</div>
    <ul role="radiogroup" aria-label="Wohin" className="min-h-[96px] flex-1 divide-y divide-line overflow-y-auto rounded-lg border border-line">{list.map((o) => { const no = why(o); return <li key={o.id}><button type="button" role="radio" aria-checked={pick === o.id} disabled={!!no} onClick={() => setPick(o.id)} className={cx("flex w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50", pick === o.id ? "bg-lamp/15" : "enabled:hover:bg-raised")}><span aria-hidden className={cx("size-4 shrink-0 rounded-full border-2", pick === o.id ? "border-lamp bg-lamp" : "border-edge")} /><span className="min-w-0 flex-1"><span className="block font-semibold">{o.name}{o.days > 1 && <span className="font-normal text-mute">, {o.days} Tage</span>}</span><span className={cx("block text-[13px]", no ? "text-warn" : "text-mute")}>{no || o.hint}{!no && lose(o) > 1 && <span className="text-warn">{`. Du verpasst ${lose(o)} Trainingseinheiten`}</span>}</span></span><span className="num shrink-0 font-semibold">{cost(o.price)}</span></button></li>; })}</ul>
    <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2"><Sel aria-label="Wann" className="!w-auto" value={day} onChange={setDate} options={days.map((x) => [x, `${dayName(d.date, x)}${tag(d.plan.find((y: Day) => y.date === x))}`] as [string, string])} /><Btn type="button" tone="main" disabled={!chosen || busy || g.busy} onClick={go}>{chosen ? `Ausmachen, ${cost(chosen.price)}` : "Ausmachen"}</Btn></div>
    {today && <p className="num mt-2 text-[12.5px] text-soft">An dem Tag: {dayText(today)}</p>}<p className="num mt-1 text-[12.5px] text-mute">{busy ? "Für den Tag seid ihr schon verabredet." : `Preise für euch beide. Auf deinem Konto: ${money(balance, true)}`}</p>{p.far && <p className="mt-1 text-[12.5px] text-mute">{chosen?.remote ? (chosen.id === "heimat" ? `Du fährst hin, ${p.name} wohnt in ${p.far}.` : "Das geht auch online.") : `${p.name} wohnt in ${p.far} und kommt dafür zu dir.`}</p>}
  </section>;
}
/** Was mit dieser Person schon ausgemacht ist. */
export function Dates({ d, p }: { d: Any; p: Any }) {
  const g = useGame(); if (!p.dates.length) return null;
  return <ul className="mb-2 shrink-0 space-y-1.5">{p.dates.map((a: Any) => { const o = d.outings.find((x: Any) => x.id === a.plan), due = a.date <= d.date; return <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line px-3 py-2"><CalendarHeart size={17} className="shrink-0 text-lamp" /><span className="min-w-0 flex-1 text-[14px]"><b>{o?.name}</b><span className="num text-mute">, {due ? "heute" : dayName(d.date, a.date)}, {cost(o?.price ?? 0)}</span></span><span className="flex gap-2">{due && <Btn small tone="main" disabled={g.busy || (o?.price ?? 0) > d.bank.balance} title={(o?.price ?? 0) > d.bank.balance ? "Dafür reicht dein Konto nicht" : undefined} onClick={() => g.run("calendar.attend", { id: a.id, yes: true })}>Los geht’s</Btn>}<Ask small title="Absagen?" text={`${p.name} wird enttäuscht sein.`} action="Absagen" bad onYes={() => void g.run("calendar.attend", { id: a.id, yes: false }, { ok: "Abgesagt." })}>Absagen</Ask></span></li>; })}</ul>;
}
