import { useEffect, useRef, useState } from "react";
import { Copy, Download, Plus, Trash2, Upload } from "lucide-react";
import { fmtDate } from "../../shared/dates.ts";
import { api, nav, useDownload, useToast, type Any } from "../api.tsx";
import { accentOf, Ask, Btn, Crest } from "../ui.tsx";
import { Logo } from "../app.tsx";

export function StartPage() {
  const [list, set] = useState<Any[] | null>(null), [err, setErr] = useState(""), toast = useToast(), dl = useDownload(), file = useRef<HTMLInputElement>(null);
  const load = () => api("/careers").then((l) => { set(l); setErr(""); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); document.title = "Career Universe"; }, []);
  const upload = async (f?: File) => { if (!f) return; try { let dump: Any; try { dump = JSON.parse(await f.text()); } catch { throw new Error("Die Datei enthält keinen lesbaren Spielstand."); } const r = await api("/import", { dump }); toast("ok", "Spielstand importiert."); nav(`/c/${r.id}/dashboard`); } catch (e) { toast("bad", (e as Error).message); } };
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-8 sm:px-10">
      <Logo size={32} />
      <div className="my-10 max-w-3xl sm:my-14"><h1 className="wide text-4xl leading-[1.08] font-bold sm:text-[56px]">Your career.<br />Your decisions.<br /><span className="text-lamp">Your legacy.</span></h1><p className="mt-5 max-w-[58ch] text-base text-soft">Spiele in EA SPORTS FC 27, erlebe hier den Rest: Verträge, Medien, Geld, Beziehungen und die Folgen jeder Entscheidung. Leg das Handy oder Tablet einfach neben den Controller.</p></div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">Deine Karrieren</h2><div className="flex flex-wrap gap-2"><Btn onClick={() => file.current?.click()}><Upload size={16} />Spielstand importieren</Btn><Btn tone="main" onClick={() => nav("/neu")}><Plus size={17} />Neue Karriere</Btn><input ref={file} type="file" accept=".json,application/json" hidden aria-label="Spielstand-Datei" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></div></div>
      {err ? <div className="rounded-xl border border-bad/50 bg-panel p-5"><p>{err}</p><Btn className="mt-3" onClick={load}>Erneut versuchen</Btn></div> : !list ? <p className="text-mute">Wird geladen …</p> : !list.length ? <div className="rounded-xl border border-dashed border-edge px-6 py-12 text-center text-soft">Noch keine Karriere gespeichert. Leg mit „Neue Karriere“ los – auch mitten in einer laufenden Saison.</div> : (
        <ul className="grid gap-3">
          {list.map((c) => (
            <li key={c.id} className="panel-in group flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-panel p-4 hover:border-edge" style={{ boxShadow: `inset 3px 0 0 ${accentOf(c.color1, c.color2)}` }}>
              <button onClick={() => nav(`/c/${c.id}/dashboard`)} className="flex min-w-0 flex-1 basis-72 items-center gap-4 text-left"><Crest c={{ short: c.club?.replace(/[^A-Za-zÄÖÜ]/g, "").slice(0, 3).toUpperCase(), color1: c.color1, color2: c.color2 }} size={40} /><span className="min-w-0"><span className="block truncate text-lg font-semibold group-hover:text-lamp">{c.name}</span><span className="num block truncate text-soft">{c.person} · {c.mode === "player" ? "Spielerkarriere" : "Trainerkarriere"} · {c.club ?? "vereinslos"}</span></span></button>
              <div className="num text-[13px] text-mute sm:text-right"><div>Saison {c.season}, Stand {fmtDate(c.game_date)}</div><div>{c.matches} {c.matches === 1 ? "Spiel" : "Spiele"} in {c.seasons} {c.seasons === 1 ? "Saison" : "Saisons"}</div></div>
              <div className="flex gap-1"><Btn tone="main" small onClick={() => nav(`/c/${c.id}/dashboard`)}>Fortsetzen</Btn><Btn small tone="ghost" title="Kopie anlegen" aria-label={`${c.name} kopieren`} onClick={async () => { try { await api(`/careers/${c.id}/duplicate`, {}); toast("ok", "Kopie angelegt."); load(); } catch (e) { toast("bad", (e as Error).message); } }}><Copy size={16} /></Btn><Btn small tone="ghost" title="Als Datei exportieren" aria-label={`${c.name} exportieren`} disabled={dl.busy} onClick={() => dl.save(`/careers/${c.id}/export.json`)}><Download size={16} /></Btn>
                <Ask small tone="ghost" bad title="Karriere löschen?" text={`„${c.name}“ wird mit allen Spielen, Checkpoints und dem Verlauf endgültig gelöscht. Exportiere sie vorher, wenn du sie behalten möchtest.`} action="Endgültig löschen" onYes={async () => { try { await api(`/careers/${c.id}`, undefined, "DELETE"); toast("ok", "Karriere gelöscht."); load(); } catch (e) { toast("bad", (e as Error).message); } }}><Trash2 size={16} aria-label={`${c.name} löschen`} /></Ask></div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto pt-12 text-[13px] text-mute">Inoffizielles Fanprojekt. Nicht verbunden mit EA SPORTS, Vereinen oder Verbänden. Medien, Finanzen und Nebenfiguren sind frei erfunden.</p>
    </div>
  );
}
