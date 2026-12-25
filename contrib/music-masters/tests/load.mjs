// Lädt die Browser-Skripte ohne DOM in Node
import { readFileSync } from "node:fs";
import vm from "node:vm";
const root = new URL("../", import.meta.url);
for (const f of [
  "data/songs-int.js",
  "data/songs-de.js",
  "data/songs-pl.js",
  "data/demo.js",
  "js/text.js",
  "js/tags.js",
  "js/catalog.js",
  "js/synth.js",
  "js/engine.js",
])
  vm.runInThisContext(readFileSync(new URL(f, root), "utf8"), { filename: f });
export const MM = globalThis.MM;
