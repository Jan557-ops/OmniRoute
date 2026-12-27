/** Zugang zu den Fähigkeiten der Claude-Umgebung. Fehlt eine, arbeitet die Anwendung ohne sie weiter. */
import { UserError } from "../server/engine/context.ts";
import type { Adapter } from "../server/ai.ts";

const runtime = (globalThis as any).claude as { use(n: string): Promise<any> } | undefined;
export const insideClaude = !!runtime?.use;
export const use = async (name: string): Promise<any | null> => { try { return (await runtime?.use(name)) ?? null; } catch { return null; } };

const WHY: Record<string, string> = {
  not_granted: "Du hast Claude für dieses Artefakt nicht erlaubt.", sampling_disabled: "Claude ist für dieses Konto hier nicht verfügbar.", rate_limited: "Dein Claude-Limit ist gerade erreicht. Versuche es später noch einmal.", session_expired: "Bitte melde dich neu bei Claude an.",
  image_rejected: "Dieses Bild kann nicht gelesen werden. Nutze ein Foto als JPG oder PNG.", images_unavailable: "Fotos lassen sich in dieser Ansicht nicht auslesen.", prompt_too_large: "Die Anfrage ist zu groß.", refused: "Claude hat diese Anfrage abgelehnt.", empty_completion: "Claude hat keine Antwort geliefert.",
};
const fail = (e: any): never => { throw new UserError(WHY[e?.code] ?? "Claude ist gerade nicht erreichbar."); };
export async function claudeModel(): Promise<Adapter | null> {
  const sample = await use("sample");
  if (!sample) return null;
  return {
    label: "Claude",
    chat: async (system, user) => { try { return (await sample([{ role: "user", content: system }, { role: "user", content: user }], { cache: false })).text; } catch (e) { return fail(e); } },
    look: async (images, prompt) => { try { return (await sample(prompt, { images, cache: false })).text; } catch (e) { return fail(e); } },
  };
}
/** Bietet eine Datei zum Speichern an. Rückgabe: ob sie übergeben wurde. */
export async function offerFile(name: string, data: string | Uint8Array): Promise<boolean> {
  if (!insideClaude) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data as BlobPart])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); return true; }
  const d = await use("downloads");
  if (!d) throw new Error("In dieser Ansicht lassen sich keine Dateien speichern.");
  try { await d.save({ filename: name, data }); return true; }
  catch (e: any) { if (e?.code === "declined") return false; throw new Error(e?.code === "host_unavailable" ? "Diese App kann keine Dateien speichern. Öffne das Artefakt im Browser." : "Die Datei konnte nicht gespeichert werden."); }
}
