/* Prüft die Spielauswahl im Browser: node tests/e2e.mjs [Startseite]. Braucht Playwright mit Chromium. */
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { open } from "../../music-masters/tests/browser.mjs";

const file = path.resolve(
    process.argv[2] || fileURLToPath(new URL("../index.html", import.meta.url))
  ),
  url = pathToFileURL(file).href;
const t = await open({ viewport: { width: 1920, height: 1080 } }),
  p = t.page;
await p.goto(url);
await p.waitForSelector(".card");
await p.waitForTimeout(900);
if (process.env.MM_SHOTS)
  await p.screenshot({ path: path.join(process.env.MM_SHOTS, "platform.png") });
const cards = await p.$$eval(".card", (l) =>
  l.map((c) => [c.querySelector("b").textContent, !c.classList.contains("off")])
);
console.log(cards.map(([n, on]) => `${on ? "✓" : "–"} ${n}`).join("  "));
assert.equal(cards.length, 4);
assert.equal(cards[0][1], true, "Music Masters vorhanden");
// jede Karte passt in ihren Rahmen
assert.deepEqual(
  await p.$$eval(".play", (l) =>
    l.filter((b) => b.scrollHeight > b.clientHeight + 2).map((b) => b.textContent)
  ),
  []
);
// Sprache
await p.click('[data-l="pl"]');
assert.equal(await p.innerText("h1"), "W co gramy?");
await p.reload();
assert.equal(await p.innerText("h1"), "W co gramy?", "Sprache bleibt");
await p.click('[data-l="de"]');
// vorhandene Spiele starten; danach ist die Auswahl unverändert
await p.waitForTimeout(400);
for (let i = 1; i < 3; i++)
  if (cards[i][1]) {
    await p.click(`.play[data-i="${i}"]`);
    await p.waitForLoadState();
    await p.waitForTimeout(900);
    assert.ok((await p.innerText("body")).length > 20, cards[i][0]);
    assert.notEqual(p.url(), url);
    console.log(`startet: ${await p.title()}`);
    await p.goBack();
    await p.waitForSelector(".card");
  }
// Music Masters mit den Tasten starten und über das Hauptmenü zurück
await p.keyboard.press("ArrowRight");
await p.keyboard.press("Enter");
await p.waitForSelector(".mm");
await p.click('[data-do="nav"][data-x=\'"games"\']');
await p.waitForSelector(".card");
assert.equal(p.url(), url, "Rückweg");
// Fehlendes Spiel einbinden: falsche Angaben werden abgelehnt, richtige gemerkt
const own = path.join(mkdtempSync(path.join(tmpdir(), "mm-own ")), "mein jeopardy ä.html");
writeFileSync(
  own,
  "<!doctype html><meta charset=utf-8><title>Mein Jeopardy</title><h1>Jeopardy</h1>"
);
assert.ok(existsSync(own));
await p.click('.play[data-i="3"]');
for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "/tmp/bild.png"]) {
  await p.fill("dialog input", bad);
  await p.click('dialog [value="ok"]');
  assert.ok(await p.isVisible("dialog"), "abgelehnt: " + bad);
}
await p.fill("dialog input", own);
await p.keyboard.press("Enter");
await p.click('.play[data-i="3"]');
await p.waitForFunction(() => document.title === "Mein Jeopardy");
await p.goBack();
await p.click('.set[data-e="3"]');
await p.click('dialog [value="clear"]');
assert.ok(await p.$eval('.play[data-i="3"]', (b) => b.parentElement.classList.contains("off")));
// Beim Nachsehen, welche Spiele da sind, meldet der Browser fehlende Dateien; alles andere ist ein Fehler
if (cards.some(([, on]) => !on))
  t.errors.splice(0, 99, ...t.errors.filter((e) => !/ERR_FILE_NOT_FOUND/.test(e)));
await t.close();
console.log("Spielauswahl: alle Prüfungen bestanden");
process.exit(0);
