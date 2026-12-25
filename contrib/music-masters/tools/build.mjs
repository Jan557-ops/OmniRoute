/* Packt alles in eine einzige HTML-Datei: node tools/build.mjs → dist/music-masters.html */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const root = new URL("../", import.meta.url);
const read = (f, enc = "utf8") => readFileSync(new URL(f, root), enc);
const css = (f) =>
  read(f).replace(
    /url\(["']?\.\.\/(assets\/fonts\/[\w-]+\.woff2)["']?\)/g,
    (_, p) => `url(data:font/woff2;base64,${read(p, "base64")})`
  );
const html = read("index.html")
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${css(f)}</style>`)
  .replace(
    /<script src="([^"]+)"><\/script>/g,
    (_, f) => `<script>\n${read(f).replace(/<\/script/gi, "<\\/script")}</script>`
  );
if (/(src|href)="(js|css|data)\/|url\(["']?\.\.\//.test(html))
  throw new Error("Es sind noch externe Verweise übrig");
mkdirSync(new URL("dist/", root), { recursive: true });
writeFileSync(new URL("dist/music-masters.html", root), html);
console.log(`dist/music-masters.html, ${Math.round(html.length / 1024)} KB`);
