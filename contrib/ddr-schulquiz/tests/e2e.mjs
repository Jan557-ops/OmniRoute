// Browsertest gegen dist/index.html, geöffnet als Datei wie per Doppelklick.
// Aufruf: node tests/e2e.mjs [spiel|fenster]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const GAME = pathToFileURL(fileURLToPath(new URL('../dist/index.html', import.meta.url))).href;
const NAMES = ['Thomas', 'Sabine', 'Jürgen', 'Petra'];
const only = process.argv[2];
const browser = await chromium.launch();
const errors = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text())); return p; };
const read = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('zids.spielstand')));

async function begin(p) {
  await p.goto(GAME);
  await p.getByRole('button', { name: 'Einstellungen' }).last().click();
  await p.getByLabel('Animationen eingeschaltet').uncheck();
  await p.getByLabel('Schließen').click();
  await p.getByRole('button', { name: 'Neues Schuljahr beginnen' }).click();
  for (const n of NAMES) { await p.getByLabel('Name des Schülers').fill(n); await p.keyboard.press('Enter'); }
  await p.getByRole('button', { name: 'Unterricht beginnen' }).click();
}

/** Vier Schüler spielen über die Oberfläche von Klasse 1 bis zum letzten Abitur. */
async function fullGame() {
  const p = watch(await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage());
  await begin(p);
  let exams = 0; let failed = 0; let reloads = 0;
  for (;;) {
    let s = await read(p);
    if (s.phase === 'end') break;
    assert.equal(s.phase, 'board');
    const i = s.players.findIndex((x) => x.id === s.currentPlayerId);
    const grade = s.players[i].grade;
    await p.locator('.words .chalk-word:not(:disabled)').first().click();
    if (await p.getByRole('button', { name: 'Fragen freigeben' }).isVisible()) await p.getByRole('button', { name: 'Fragen freigeben' }).click();
    const pass = (exams * 7 + i) % 5 !== 0;
    for (let k = 0; k < 3; k++) {
      await p.keyboard.press(pass ? (k === 1 ? 'f' : 'r') : (k === 1 ? 'r' : 'f'));
      if (exams % 25 === 3 && k === 1) { await p.reload(); await p.getByRole('button', { name: 'Nächste Frage' }).waitFor(); reloads++; }
      await p.keyboard.press('n');
    }
    s = await read(p);
    const after = s.players[i];
    if (pass && grade === 12) { assert.equal(s.phase, 'graduation'); assert.ok(after.graduated); await p.getByText('SCHULABSCHLUSS BESTANDEN').waitFor(); await p.getByRole('button', { name: exams >= 0 && s.players.some((x) => !x.graduated) ? 'Die anderen spielen weiter' : 'Spiel beenden' }).click(); }
    else { assert.equal(s.phase, 'certificate'); assert.equal(after.grade, pass ? grade + 1 : grade); await p.getByText(pass ? 'BESTANDEN' : 'NICHT BESTANDEN', { exact: true }).waitFor(); await p.keyboard.press('n'); }
    if (!pass) failed++;
    exams++;
  }
  const s = await read(p);
  assert.ok(s.players.every((x) => x.graduated && x.passed.length === 12));
  assert.equal(s.players.reduce((n, x) => n + x.failed.length, 0), failed);
  console.log(`Spiel: ${exams} Prüfungen, ${failed} nicht bestanden, ${reloads} Neuladevorgänge, 4 Schüler mit Abitur`);
}

/** Spielleiter und Fernseher in getrennten Fenstern: Die Lösung bleibt privat. */
async function twoWindows() {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const host = watch(await ctx.newPage());
  await begin(host);
  const [tv] = await Promise.all([ctx.waitForEvent('page'), host.getByRole('button', { name: 'Zwei Bildschirme' }).click()]);
  watch(tv);
  await host.getByRole('heading', { name: 'Lehrerpult' }).waitFor();
  await tv.getByRole('button', { name: /Fernsehansicht/ }).click();
  await host.getByRole('button', { name: /^Musik/ }).click();
  await tv.locator('.question').waitFor();
  const { question } = (await read(host)).exam;
  assert.match(await host.locator('.desk-answer').innerText(), new RegExp(question.answer.slice(0, 1).replace(/\W/, '.')));
  assert.equal(await tv.locator('.solution').innerText(), '');
  assert.ok(!(await tv.content()).split('<div id="root">')[1].split('<script')[0].includes('desk-answer'));
  assert.equal(await tv.locator('.dock').count(), 0);
  await host.reload();
  await host.getByRole('heading', { name: 'Lehrerpult' }).waitFor({ timeout: 5000 });
  await host.getByRole('button', { name: 'Lösung an die Tafel' }).click();
  assert.equal(await tv.locator('.solution').innerText(), '');
  await host.getByRole('button', { name: 'Wirklich zeigen?' }).click();
  await tv.locator('.solution-text').waitFor();
  await host.getByRole('button', { name: 'Richtig', exact: true }).click();
  await tv.locator('.big-check').waitFor();
  await tv.reload();
  await tv.locator('.big-check').waitFor();
  await host.getByRole('button', { name: 'Nächste Frage' }).click();
  await tv.getByText('Frage 2 von 3').waitFor();
  await host.getByRole('button', { name: /Klassenbuch auf dem Fernseher/ }).click();
  await tv.locator('.tv-book').waitFor();
  await host.getByRole('button', { name: 'Ein Bildschirm' }).click();
  await host.locator('.dock').waitFor();
  assert.ok(tv.isClosed());
  console.log('Fenster: Abgleich, private Lösung, Neuladen und Rückkehr in Ordnung');
}

if (only !== 'fenster') await fullGame();
if (only !== 'spiel') await twoWindows();
await browser.close();
assert.deepEqual(errors, []);
