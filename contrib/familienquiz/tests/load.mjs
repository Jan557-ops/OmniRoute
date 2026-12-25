// Lädt die Browser-Skripte ohne DOM in Node
import { readFileSync } from "node:fs";
import vm from "node:vm";
const root = new URL("../", import.meta.url);
for (const f of ["js/search.js", "js/library.js", "js/engine.js", "data/fragen-1.js", "data/fragen-2.js", "data/fragen-3.js", "data/fragen-4.js", "data/fragen-5.js", "data/fragen-6.js", "data/fragen-7.js", "data/fragen-8.js", "data/fragen-final.js"])
  vm.runInThisContext(readFileSync(new URL(f, root), "utf8"), { filename: f });
export const HH = globalThis.HH;
