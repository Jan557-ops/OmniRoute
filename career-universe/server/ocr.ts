import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { UserError } from "./engine/context.ts";

/** Texterkennung vollständig lokal: Sprachdaten kommen aus node_modules, es findet kein Upload statt. */
export async function recognize(image: Buffer, dataDir: string): Promise<{ text: string; confidence: number }> {
  if (image.length < 200) throw new UserError("Die Bilddatei ist leer.");
  const png = image.subarray(0, 4).toString("hex") === "89504e47", jpg = image.subarray(0, 2).toString("hex") === "ffd8", webp = image.subarray(8, 12).toString() === "WEBP";
  if (!png && !jpg && !webp) throw new UserError("Bitte einen Screenshot als PNG, JPG oder WebP auswählen.");
  const req = createRequire(import.meta.url), lang = join(dataDir, "ocr");
  mkdirSync(lang, { recursive: true });
  for (const l of ["deu", "eng"]) { const f = join(lang, `${l}.traineddata.gz`); if (!existsSync(f)) copyFileSync(join(dirname(req.resolve(`@tesseract.js-data/${l}/package.json`)), "4.0.0_best_int", `${l}.traineddata.gz`), f); }
  const { createWorker } = await import("tesseract.js");
  const w = await createWorker(["deu", "eng"], 1, { langPath: lang, cachePath: lang, gzip: true, cacheMethod: "none", errorHandler: () => {} });
  try { const r = await w.recognize(image); return { text: r.data.text, confidence: Math.round(r.data.confidence) }; }
  catch { throw new UserError("Der Screenshot konnte nicht gelesen werden."); }
  finally { await w.terminate(); }
}
