import { useEffect, useState } from "react";
import { fmtDate } from "../../shared/dates.ts";
import { useGame, useRoute, useView, type Any } from "../api.tsx";
import { Ask, Avatar, Back, Btn, Chip, cx, EffectList, Empty, Info, Loading, Meter, PageHead, Panel, Seg, Sel } from "../ui.tsx";

export function News() {
  const g = useGame(), d = useView("news"), r = useRoute(), id = r.query.get("n"), [cat, setCat] = useState(""), [kl, setKl] = useState(""), [n, setN] = useState(40);
  const l: Any[] = d?.news.filter((x: Any) => (!cat || x.category === cat) && (!kl || x.info_class === kl)) ?? [], sel = d?.news.find((x: Any) => x.id === id) ?? l[0];
  useEffect(() => { if (id && sel && !sel.is_read) g.run("news.read", { id: sel.id }, { quiet: true }); }, [id, sel?.id]);
  if (!d) return <Loading />;
  const src: Any = sel && { match: `matchday?id=${sel.source_id}`, event: `story?e=${sel.source_id}`, interview: `interviews?i=${sel.source_id}` };
  return (
    <>
      <PageHead title="News" text="Fiktive Medien berichten über deine echten Ergebnisse. Jede Meldung zeigt, ob sie auf EA-FC-Daten beruht, simuliert ist oder nur ein Gerücht."><Btn disabled={!g.shell.counts.news} onClick={() => g.run("news.read", {}, { quiet: true })}>Alle als gelesen markieren</Btn></PageHead>
      {!d.news.length ? <Empty>Sobald etwas passiert, wird darüber geschrieben.</Empty> : <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,1fr)_minmax(0,1.6fr)]">
        <div className={cx("min-w-0", id && "hidden lg:block")}><div className="mb-2 grid grid-cols-2 gap-2"><Sel aria-label="Rubrik" value={cat} onChange={setCat} placeholder="Alle Rubriken" options={[...new Set(d.news.map((x: Any) => x.category))].sort() as string[]} /><Sel aria-label="Herkunft" value={kl} onChange={setKl} placeholder="Jede Herkunft" options={[["confirmed", "Bestätigt"], ["simulated", "Simuliert"], ["rumor", "Gerücht"]]} /></div>
          <ul className="rounded-xl border border-line bg-panel lg:max-h-[74dvh] lg:overflow-y-auto">{l.slice(0, n).map((x) => <li key={x.id} className="border-b border-line last:border-0"><button onClick={() => { g.go(`news?n=${x.id}`); if (innerWidth < 1024) window.scrollTo(0, 0); }} className={cx("block w-full px-4 py-3 text-left hover:bg-raised", sel?.id === x.id && "bg-raised")}><span className={cx("flex items-start gap-2 leading-snug", x.is_read ? "text-soft" : "font-semibold")}>{!x.is_read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-lamp" aria-label="ungelesen" />}{x.headline}</span><span className="num mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-mute"><Info k={x.info_class} />{x.outlet}, {fmtDate(x.date)}</span></button></li>)}{l.length > n && <li className="p-3"><Btn small onClick={() => setN(n + 60)}>Ältere Meldungen</Btn></li>}{!l.length && <li className="p-4 text-mute">Keine Meldung passt zum Filter.</li>}</ul></div>
        {sel && <article id="artikel" key={sel.id} className={cx("panel-in rounded-xl border border-line bg-panel p-5 sm:p-8 lg:sticky lg:top-20", !id && "hidden lg:block")}><Back to="news">Alle Meldungen</Back><div className="flex flex-wrap items-center gap-3 text-[13px] text-mute"><span className="font-semibold text-ink">{sel.outlet}</span><span>{sel.category}</span><Info k={sel.info_class} /></div><h2 className="wide mt-4 text-2xl leading-tight sm:text-[34px]">{sel.headline}</h2><p className="num mt-3 text-mute">Von {sel.author}, {fmtDate(sel.date)}</p><div className="mt-5 max-w-[68ch] space-y-4 text-base leading-relaxed text-ink/90">{sel.body.split(/\n+/).map((p: string, i: number) => <p key={i}>{p}</p>)}</div><div className="mt-7 grid max-w-md gap-3 border-t border-line pt-4"><Meter label="Glaubwürdigkeit der Quelle" value={sel.credibility} />{sel.persons.length > 0 && <p className="text-[13px] text-soft">Beteiligt: {sel.persons.join(", ")}</p>}{src[sel.source_type] && <Btn small className="w-fit" onClick={() => g.go(src[sel.source_type])}>Zum auslösenden Ereignis</Btn>}</div></article>}
      </div>}
    </>
  );
}
const TONE: Record<string, string> = { humble: "bescheiden", confident: "selbstbewusst", critical: "kritisch", evasive: "ausweichend", emotional: "emotional", neutral: "sachlich" };
const IST: Record<string, string> = { open: "offen", done: "geführt", declined: "abgelehnt", expired: "verpasst" };
function Talk({ i }: { i: Any }) {
  const g = useGame(), [mode, setMode] = useState<"o" | "t">("o"), [text, setText] = useState(""), at = i.questions.findIndex((q: Any) => q.answer == null), open = i.status === "open", q = open && at >= 0 ? i.questions[at] : null;
  return (
    <article className="panel-in rounded-xl border border-line bg-panel p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-mute"><span className="num">{fmtDate(i.date)}</span>{i.outlet && <span>{i.outlet}</span>}<Chip tone={open ? "warn" : undefined}>{IST[i.status] ?? i.status}</Chip><Info k="simulated" /></div>
      <h2 className="mt-2 text-2xl">{i.title}</h2><p className="mt-1 max-w-[70ch] text-soft">{i.context}</p>
      <ol className="mt-6 space-y-6">{i.questions.filter((_: Any, k: number) => !open || k <= at || at < 0).map((x: Any) => <li key={x.id}><div className="flex gap-3"><Avatar name={x.asker} size={34} /><div><div className="text-[13px] text-mute">{x.asker}</div><p className="max-w-[65ch] text-base font-medium">{x.question}</p></div></div>{x.answer != null && <div className="mt-3 ml-11 border-l-2 border-club pl-4"><p className="max-w-[65ch]">{x.answer}</p>{x.reaction && <p className="mt-1 text-[13px] text-mute">{x.reaction}</p>}</div>}</li>)}</ol>
      {q && <div className="mt-6 border-t border-line pt-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><span className="num text-[13px] text-mute">Frage {at + 1} von {i.questions.length}</span><Seg label="Antwortart" value={mode} onChange={setMode} options={[["o", "Antwort wählen"], ["t", "Selbst formulieren"]]} /></div>
        {mode === "o" ? <ul className="grid gap-2">{q.options.map((o: Any, k: number) => <li key={k}><button disabled={g.busy} onClick={() => g.run("interview.answer", { question_id: q.id, option: k }, { quiet: at + 1 < i.questions.length })} className="w-full rounded-lg border border-edge bg-raised px-4 py-3 text-left enabled:hover:border-lamp"><span className="block">{o.text}</span><span className="mt-0.5 block text-[13px] text-mute">Tonfall: {TONE[o.tone] ?? o.tone}</span></button></li>)}</ul>
          : <form onSubmit={async (e) => { e.preventDefault(); if (text.trim().length > 2 && (await g.run("interview.answer", { question_id: q.id, text: text.trim() }, { quiet: at + 1 < i.questions.length }))) setText(""); }}><textarea aria-label="Eigene Antwort" className="field min-h-24" value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder="Deine Antwort" /><Btn type="submit" tone="main" className="mt-2" disabled={text.trim().length < 3 || g.busy}>Antworten</Btn></form>}
        {!i.questions.some((x: Any) => x.answer != null) && <div className="mt-4"><Ask bad small title="Interview absagen?" text={i.offer_id ? "Ohne Gespräch zieht der Verein sein Interesse zurück." : "Absagen kommen bei den Medien nicht gut an."} action="Absagen" onYes={() => g.run("interview.decline", { id: i.id }, { ok: "Abgesagt." })}>Interview absagen</Ask></div>}</div>}
      {!open && <div className="mt-6 border-t border-line pt-4">{i.summary && <p className="mb-3 font-medium">{i.summary}</p>}<EffectList items={i.effects} /></div>}
    </article>
  );
}
export function Interviews() {
  const g = useGame(), d = useView("interviews"), r = useRoute(), id = r.query.get("i");
  if (!d) return <Loading />;
  const sel = d.interviews.find((i: Any) => i.id === id) ?? d.interviews[0], open = d.interviews.filter((i: Any) => i.status === "open"), arch = d.interviews.filter((i: Any) => i.status !== "open");
  const L = ({ l }: { l: Any[] }) => <ul className="-mx-2">{l.map((i) => <li key={i.id}><button onClick={() => g.go(`interviews?i=${i.id}`)} className={cx("w-full rounded-md px-2 py-2 text-left hover:bg-raised", sel?.id === i.id && "bg-raised")}><span className="block font-medium">{i.title}</span><span className="num text-[12.5px] text-mute">{fmtDate(i.date)}{i.outlet ? `, ${i.outlet}` : ""}, {IST[i.status]}</span></button></li>)}</ul>;
  return <><PageHead title="Pressekonferenzen und Interviews" text="Was du sagst, lesen Trainer, Vorstand und Fans. Jede Antwort wird archiviert." />{!sel ? <Empty>Noch keine Anfragen. Medien melden sich nach auffälligen Spielen, bei Wechseln und Wendepunkten.</Empty> : <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]"><Talk key={sel.id} i={sel} /><div className="space-y-4"><Panel title={`Offen (${open.length})`}>{open.length ? <L l={open} /> : <p className="text-mute">Keine offenen Anfragen.</p>}</Panel><Panel title="Archiv">{arch.length ? <div className="max-h-[50dvh] overflow-y-auto"><L l={arch} /></div> : <p className="text-mute">Noch leer.</p>}</Panel></div></div>}</>;
}
