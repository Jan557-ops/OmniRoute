/* Stellt einen Ordner zusammen, der ohne alles andere läuft: node tools/build.mjs [id=pfad.html ...]
   dist/Spieleabend/Start.html + dist/Spieleabend/spiele/*.html
   Ohne Angabe nimmt es die Nachbarordner. Diese werden nur gelesen; einzig ihr eigener Build-Befehl läuft. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)),
  side = path.join(root, ".."),
  out = path.join(root, "dist", "Spieleabend");
const win = {};
vm.runInNewContext(readFileSync(path.join(root, "games.js"), "utf8"), { window: win });
const given = Object.fromEntries(
  process.argv
    .slice(2)
    .map((a) => [a.slice(0, a.indexOf("=")), path.resolve(a.slice(a.indexOf("=") + 1))])
);
const SOURCES = {
  music: ["music-masters", "dist/music-masters.html", true],
  family: ["familienquiz", "dist/familienquiz.html", true],
  school: ["ddr-schulquiz", "dist/index.html", false],
};
mkdirSync(path.join(out, "spiele"), { recursive: true });
const games = win.GAMES.map((g) => {
  const src = SOURCES[g.id];
  let file = given[g.id];
  if (!file && src) {
    const dir = path.join(side, src[0]);
    if (src[2] && existsSync(path.join(dir, "tools/build.mjs")))
      execFileSync(process.execPath, ["tools/build.mjs"], { cwd: dir, stdio: "inherit" });
    file = path.join(dir, src[1]);
  }
  const copy = { ...g, probe: "", path: "" };
  if (file && existsSync(file)) {
    copyFileSync(file, path.join(out, "spiele", `${g.id}.html`));
    Object.assign(copy, { path: `spiele/${g.id}.html`, ready: true });
    console.log(`enthalten: ${g.name}`);
  } else console.log(`fehlt:     ${g.name}${given[g.id] ? " (" + file + ")" : ""}`);
  return copy;
});
const music = path.join(side, "music-masters");
const fonts = readFileSync(path.join(music, "css/fonts.css"), "utf8").replace(
  /url\(["']?\.\.\/(assets\/fonts\/[\w-]+\.woff2)["']?\)/g,
  (_, p) => `url(data:font/woff2;base64,${readFileSync(path.join(music, p), "base64")})`
);
const html = readFileSync(path.join(root, "index.html"), "utf8")
  .replace(/<link rel="stylesheet" href="[^"]+">/, () => `<style>\n${fonts}</style>`)
  .replace(
    '<script src="games.js"></script>',
    () => `<script>window.GAMES = ${JSON.stringify(games).replace(/</g, "\\u003c")};</script>`
  );
if (/(src|href)="(\.\.|games)/.test(html)) throw new Error("Es sind noch externe Verweise übrig");
writeFileSync(path.join(out, "Start.html"), html);
console.log("dist/Spieleabend/Start.html");
