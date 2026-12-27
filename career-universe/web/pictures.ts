/** Bilder liegen außerhalb des Spielstands: in Claude als Upload des Artefakts, in der lokalen Vorschau im Browser. Der Spielstand merkt sich nur die Kennung. */
import type { Drive } from "./cloud.ts";
import { insideClaude, use } from "./claude.ts";

export interface Pictures { add(b: Blob): Promise<string>; url(id: string): Promise<string | null>; remove(id: string): Promise<void> }
const WHY: Record<string, string> = { quota_exceeded: "Der Bildspeicher ist voll. Lösche ältere Beiträge mit Bildern.", unsupported_type: "Dieses Bildformat geht hier nicht.", too_large: "Das Bild ist zu groß." };

export async function findPictures(drive: Drive): Promise<Pictures | null> {
  if (insideClaude) {
    const a = await use("assets");
    return a && {
      add: async (b) => { try { return (await a.upload(b)).id as string; } catch (e: any) { throw new Error(WHY[e?.code] ?? "Das Bild konnte nicht hochgeladen werden. Versuch es gleich noch mal."); } },
      url: async (id) => `/_blob/${encodeURIComponent(id)}`,
      remove: async (id) => { await a.delete(id); },
    };
  }
  const urls = new Map<string, string>();
  return {
    add: async (b) => { const id = `pic-${crypto.randomUUID()}`; await drive.set(id, { b }); return id; },
    url: async (id) => { if (!urls.has(id)) { const d = await drive.get(id); if (!d?.b) return null; urls.set(id, URL.createObjectURL(d.b)); } return urls.get(id)!; },
    remove: async (id) => { await drive.del(id); const u = urls.get(id); if (u) URL.revokeObjectURL(u); urls.delete(id); },
  };
}

const MAX = 1600;
/** Verkleinert ein Foto und schreibt es neu. Dabei fallen auch Aufnahmeort und Kameradaten weg. */
export async function shrink(f: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  let b: ImageBitmap;
  try { b = await createImageBitmap(f, { imageOrientation: "from-image" }); } catch { throw new Error("Dieses Bild kann ich nicht lesen. Nimm am besten JPG oder PNG."); }
  const k = Math.min(1, MAX / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k)), c = document.createElement("canvas");
  c.width = w; c.height = h; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, w, h); b.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("Das Bild konnte nicht vorbereitet werden.");
  return { blob, w, h };
}
