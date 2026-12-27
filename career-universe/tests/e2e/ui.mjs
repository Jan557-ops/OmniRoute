/** Oberflächentest im echten Browser. Aufruf: npm run build && npm run test:ui [-- ablauf|klicks]
 *  ablauf: legt Karrieren an und prüft die wichtigsten Wege samt Gerätewechsel, Foto, KI, PDF und Zeitmaschine.
 *  klicks: betätigt jede sichtbare Schaltfläche jeder Seite und meldet Fehler und wirkungslose Knöpfe. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Account, chromium, serve, watch } from "./harness.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url)), only = process.argv[2], dir = mkdtempSync(join(tmpdir(), "cu-ui-")), site = await serve(join(root, "dist")), browser = await chromium.launch(), errors = []; let checks = 0;
execFileSync("node", ["--no-warnings", join(root, "tests/e2e/seed.ts"), dir]);
const ok = (c, text) => { checks++; if (!c) errors.push(`Erwartung verfehlt: ${text}`); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
async function open(account, viewport, name) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 800, locale: "de-DE" }); if (account) await account.attach(ctx);
  const page = await ctx.newPage(); page.where = name; page.setDefaultTimeout(8000); watch(page, errors, () => `${name} · ${page.where}`); await page.goto(site.url);
  page.route_ = () => page.evaluate(() => localStorage.getItem("cu-route") ?? "");
  page.go = async (to) => { page.where = to; const c = (await page.route_()).split("/")[2]; await page.evaluate(([r, h]) => { localStorage.setItem("cu-route", r); location.hash = h; }, [`/c/${c}/${to}`, `t-${Math.random().toString(36).slice(2, 9)}`]); await page.waitForTimeout(130); };
  page.btn = (n, o) => page.getByRole("button", { name: n, exact: true, ...o }).first(); page.fld = (l) => page.locator("input,textarea,select").and(page.getByLabel(new RegExp(`^${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`))).first();
  page.toast = (t) => page.getByRole("status").getByText(t).first().waitFor();
  page.stored = () => page.waitForFunction(() => !/Speichert …/.test(document.querySelector("header")?.textContent ?? "") && /Gespeichert|Lokal/.test(document.querySelector("header")?.textContent ?? ""), null, { timeout: 15000 });
  return page;
}
const DLG = "dialog[open]";
async function closeAll(p) { for (let i = 0; i < 4 && (await p.locator(DLG).count()); i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(40); } }

async function playerFlow() {
  const acc = new Account(), p = await open(acc, { width: 390, height: 844 }, "Handy");
  await p.getByText("Noch keine Karriere gespeichert").waitFor(); await p.btn("Neue Karriere").click();
  await p.fld("Name").fill("Kim Beispiel"); await p.fld("Geburtstag").fill("2005-04-12"); await p.btn("Weiter").click();
  await p.fld("Aktuelles Datum im Spielstand").fill("2026-08-10"); await p.getByRole("combobox", { name: "Verein" }).selectOption("SC Freiburg"); await p.btn("Weiter").click();
  for (const [l, v] of [["Gehalt pro Woche in €", "25000"], ["Vertrag bis", "2030-06-30"], ["Gesamtbewertung", "74"], ["Potenzial", "86"], ["Marktwert in €", "9000000"], ["Startvermögen in €", "40000"]]) { const f = p.fld(l); if (await f.count()) await f.fill(v); }
  for (let i = 0; i < 6 && !(await p.locator("#inhalt").count()); i++) { await p.locator("button").filter({ hasText: /^(Weiter|Karriere (starten|beginnen|anlegen))$/ }).last().click(); await p.waitForTimeout(400); }
  await p.locator("#inhalt").getByText(/Kim|SC Freiburg/).first().waitFor(); await p.stored(); ok([...acc.docs.keys()].some((k) => k.includes("/parts/")), "Spielstand liegt im Konto");
  // Ergebnis von Hand
  await p.go("matchday"); await p.fld("Datum").fill("2026-08-22"); await p.fld("Gegner").fill("FC Augsburg");
  const plus = p.getByRole("button", { name: /erhöhen$/ }); for (const i of [0, 0, 1, 2]) await plus.nth(i).click(); await p.fld("Bewertung").fill("8,2"); await p.btn("Spieltag speichern").click(); await p.waitForTimeout(400); await closeAll(p);
  await p.go("statistik"); await p.getByText("Einsätze").first().waitFor(); const stat = await p.locator("#inhalt").innerText(); ok(/Einsätze\s*1\b/.test(stat) && /Tore\s*1\b/.test(stat), "Statistik zählt Spiel und Tor");
  // Foto vom Fernseher
  acc.answer = () => '{"kind":"matches","rows":[{"date":"2026-08-29","opponent":"RB Leipzig","competition":"Bundesliga","venue":"A","gf":1,"ga":3,"goals":1,"rating":7.4}],"note":""}';
  await p.go("sync?k=foto"); await p.getByLabel("Fotos", { exact: true }).setInputFiles({ name: "tv.png", mimeType: "image/png", buffer: PNG }); await p.btn("Foto auslesen").click(); await p.getByText("Deine Einsatzminuten fehlen noch.").waitFor(); ok(acc.asked.at(-1).images === 1, "Foto ging an Claude"); ok(await p.btn("1 übernehmen").isDisabled(), "ohne Minuten keine Übernahme");
  await p.getByLabel("Minuten Zeile 1").fill("90"); await p.btn("1 übernehmen").click(); await p.toast("1 Eintrag übernommen."); await closeAll(p);
  acc.answer = () => '{"kind":"matches","rows":[],"note":"Nur ein Menü."}'; await p.getByLabel("Fotos", { exact: true }).setInputFiles({ name: "tv.png", mimeType: "image/png", buffer: PNG }); await p.btn("Foto auslesen").click(); await p.getByText("Nur ein Menü.").waitFor();
  // Eigene Bilder auf Social Media
  await p.go("smartphone?app=social"); const jpg = async (w, h) => Buffer.from(await p.evaluate(([w, h]) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#2a6f97"); g.addColorStop(1, "#e9b44c"); x.fillStyle = g; x.fillRect(0, 0, w, h); return c.toDataURL("image/jpeg").split(",")[1]; }, [w, h]), "base64"), add = p.getByLabel("Bilder für den Beitrag");
  await add.setInputFiles({ name: "notiz.txt", mimeType: "text/plain", buffer: Buffer.from("x") }); await p.toast("Das ist kein Bild."); await add.setInputFiles({ name: "kaputt.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") }); await p.toast(/kann ich nicht lesen/); ok(await p.btn("Posten").isDisabled(), "leerer Beitrag geht nicht");
  await add.setInputFiles([{ name: "a.jpg", mimeType: "image/jpeg", buffer: await jpg(3200, 2400) }, { name: "b.png", mimeType: "image/png", buffer: PNG }]); await p.getByAltText("Vorschau 2").waitFor(); await p.btn("Bild 2 entfernen").click(); await p.btn("Posten").click(); await p.toast("Bild gepostet."); ok(acc.files.size === 1 && [...acc.files.values()][0].type === "image/jpeg", "Bild liegt im Bildspeicher");
  const shot_ = p.locator("#inhalt img[alt^='Bild von']").first(); await shot_.waitFor(); ok((await shot_.evaluate(async (i) => { await i.decode(); return i.naturalWidth; })) === 1600, "großes Foto wurde verkleinert"); await p.btn("Bild vergrößern").click(); await p.locator(`${DLG} img`).waitFor(); await closeAll(p); ok(![...acc.docs.values()].some((d) => /data:image/.test(d)), "kein Bild im Spielstand");
  if (process.env.CU_SHOTS) await p.screenshot({ path: `${process.env.CU_SHOTS}/feed-handy.png`, fullPage: true });
  await p.getByRole("radio", { name: "Vereine" }).click(); await p.locator("#inhalt li").first().waitFor(); ok((await p.locator("#inhalt li").count()) > 3, "internationale Beiträge vorhanden");
  if (process.env.CU_SHOTS) await p.screenshot({ path: `${process.env.CU_SHOTS}/feed-welt.png`, fullPage: true });
  await p.getByRole("radio", { name: "Eigene" }).click(); await p.btn("Beitrag löschen").click(); await p.locator(DLG).getByRole("button", { name: "Löschen", exact: true }).click(); await p.toast("Beitrag gelöscht."); await p.waitForTimeout(500); ok(acc.files.size === 0, "gelöschtes Bild ist wirklich weg");
  // „Lass was essen gehen“: Auswahl unter dem Chat, Preis, Kontostand
  acc.answer = () => '{"messages":["ja bitte. such du aus"]}'; await p.go("smartphone"); const priv = p.locator("#inhalt button").filter({ hasText: /Beispiel/ }).first(); await priv.click(); await p.fld("Nachricht").fill("lass was essen gehen"); await p.locator("form button[type=submit]").click();
  const plan = p.getByRole("region", { name: "Was unternehmen" }); await plan.waitFor(); await p.getByText("ja bitte. such du aus").last().waitFor(); ok(/Sushi-Bar[\s\S]*96/.test(await plan.innerText()), "Auswahl zeigt Orte mit Preis"); ok(await plan.getByRole("button", { name: "Ausmachen" }).isDisabled(), "ohne Auswahl kein Ausmachen");
  await plan.getByRole("radio", { name: /Sushi-Bar/ }).click(); await p.waitForTimeout(150); const fits = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); ok(fits, "Auswahl passt aufs Handy"); if (process.env.CU_SHOTS) await p.screenshot({ path: `${process.env.CU_SHOTS}/chat-auswahl.png` });
  await plan.getByRole("button", { name: /^Ausmachen, 96/ }).click(); await plan.waitFor({ state: "detached" }); if (process.env.CU_SHOTS) await p.screenshot({ path: `${process.env.CU_SHOTS}/chat-danach.png` }); await p.btn("Absagen").waitFor(); ok(/Sushi-Bar\s*, Morgen/.test(await p.locator("#inhalt").innerText()), "am Auswärtsspieltag wird der nächste Tag vorgeschlagen"); await p.btn("Tag").click(); await p.waitForTimeout(500); await closeAll(p); await p.btn("Los geht’s").click(); await p.waitForTimeout(300); await closeAll(p); await p.go("smartphone?app=bank"); await p.getByText(/^Sushi-Bar mit/).first().waitFor(); ok(/−96/.test(await p.locator("#inhalt").innerText()), "Essen ist vom Konto abgebucht");
  // KI-Rolle
  acc.answer = () => '{"text":"Bleib ruhig und spiel weiter."}'; await p.go("ki"); await p.btn("Einschätzung holen").click(); await p.getByText("Bleib ruhig und spiel weiter.").first().waitFor();
  acc.answer = () => "kaputt"; await p.btn("Einschätzung holen").click(); await p.getByText(/gültige strukturierte/).first().waitFor();
  // Zweites Gerät sieht denselben Stand; Änderungen erscheinen gegenseitig
  await p.stored(); const l = await open(acc, { width: 1366, height: 768 }, "Laptop"); await l.getByText("Kim Beispiel").first().waitFor(); await l.btn("Fortsetzen").click(); await l.locator("#inhalt").waitFor(); await l.go("statistik"); await l.getByText("Einsätze").first().waitFor(); ok(/Einsätze\s*2\b/.test(await l.locator("#inhalt").innerText()), "Laptop zeigt beide Spiele");
  await p.go("dashboard"); await l.btn("Woche").click(); await l.waitForTimeout(300); await closeAll(l); await l.stored(); const d = await l.locator("header .num").first().innerText(); await p.toast(/anderen Gerät/); await p.waitForTimeout(400); await p.locator("header .num").getByText("06.09.2026").waitFor().catch(() => {}); const pd = await p.locator("header .num").nth(1).innerText(); ok(/6\. September 2026/.test(d) && pd === "06.09.2026", `Handy übernimmt den Stand (${d} / ${pd})`);
  // Checkpoint, Zeitmaschine, Exporte
  await l.go("spielstaende"); await l.fld("Neuer Checkpoint").fill("Testpunkt"); await l.btn("Anlegen").click(); await l.toast("Checkpoint angelegt."); await l.btn("Woche").click(); await l.waitForTimeout(300); await closeAll(l); await l.stored(); await l.reload(); await l.locator("#inhalt").waitFor(); await l.getByText("Testpunkt").waitFor();
  await l.getByRole("listitem").filter({ hasText: "Testpunkt" }).getByRole("button", { name: "Laden" }).click(); await l.locator(DLG).getByRole("button", { name: "Laden" }).click(); await l.toast("Checkpoint geladen."); await l.getByText("6. September 2026").first().waitFor();
  await l.btn("Tag").click(); await l.getByText("7. September 2026").first().waitFor(); await closeAll(l); await l.getByRole("button", { name: "Zurück bis hier" }).first().click(); await l.locator(DLG).getByRole("button", { name: "Zurückspulen" }).click(); await l.toast("Zurückgespult."); await l.getByText("6. September 2026").first().waitFor();
  await l.stored(); await l.waitForTimeout(900); const calm = acc.log.length; await l.waitForTimeout(1500); ok(!acc.log.slice(calm).some((x) => / set /.test(x)), "zwei offene Geräte schreiben im Ruhezustand nichts");
  await l.btn("Spielstand exportieren").click(); await l.toast("Datei übergeben."); await l.go("chronik"); await l.btn("Karrierebuch (PDF)").click(); await l.waitForTimeout(100); await l.getByText("Karrierebuch (PDF)").waitFor({ timeout: 20000 }); ok(acc.saved.some((x) => x.name.endsWith(".pdf") && x.head === "%PDF-" && x.size > 8000), "PDF erzeugt"); ok(acc.saved.some((x) => x.name.endsWith(".cusave.json")), "Spielstand exportiert");
  // Löschen räumt den Kontospeicher auf
  await l.stored(); await l.go("spielstaende"); await l.btn("Alle Karrieren").click(); await l.getByRole("button", { name: /löschen/ }).first().click(); await l.locator(DLG).getByRole("button", { name: /löschen/i }).last().click(); await l.getByText("Noch keine Karriere gespeichert").waitFor(); await l.waitForTimeout(300); ok(![...acc.docs.keys()].some((k) => /car-/.test(k)), "Löschen entfernt alle Dokumente");
}
/** Internet: suchen, Flug zu zweit buchen, Hotel, verhandeln, Geschenk, stornieren. */
async function webFlow() {
  const acc = new Account(), p = await open(acc, { width: 412, height: 860 }, "Internet"); await p.getByLabel("Spielstand-Datei").setInputFiles(join(dir, "player.json")); await p.locator("#inhalt").waitFor(); await p.btn("Tag").click(); await p.waitForTimeout(700); await closeAll(p); const yes = (n) => p.locator(DLG).getByRole("button", { name: n, exact: true }).click(), shot = async (n) => { if (process.env.CU_SHOTS) await p.screenshot({ path: join(process.env.CU_SHOTS, `web-${n}.png`), fullPage: true }); };
  await p.go("internet"); await p.fld("Im Internet suchen").fill("rom"); await shot("suche"); ok(!/Promenade/i.test(await p.locator("#inhalt section").first().innerText()), "Suche trifft Wortanfänge"); await p.getByRole("button", { name: /Flüge nach Rom/ }).click(); await p.btn("Toni Beispiel").click(); await shot("vergleich"); await p.getByRole("listitem").filter({ hasText: "HardJet" }).getByRole("button", { name: "Zum Angebot" }).click();
  ok(await p.btn("Toni Beispiel").getAttribute("aria-pressed") === "true", "Begleitung bleibt beim Wechsel der Seite gewählt"); await p.getByRole("checkbox").first().click(); await shot("hardjet"); await p.btn("Jetzt buchen").click(); await yes("Buchen"); await p.getByText("Rom, 4 Nächte").waitFor(); await shot("hotel"); await p.btn("Buchen").click(); await yes("Buchen"); await p.getByText("Alles gebucht").waitFor();
  await p.go("internet?s=sechst"); await p.btn("Mieten").click(); await yes("Mieten"); await p.getByText("Schon gebucht").waitFor(); await p.go("internet?s=mobileh"); await p.btn("5 % weniger?").click(); await p.getByText(/^Verkäufer: /).first().waitFor(); await shot("handeln");
  await p.go("internet?s=amazonien"); await p.fld("Für wen?").selectOption({ label: "Geschenk für Toni Beispiel" }); await p.btn("Bestellen").click(); await yes("Bestellen"); await p.getByText("Deine Bestellungen").waitFor(); await shot("shop");
  await p.go("internet"); await p.getByText("Deine Reisen").waitFor(); await shot("start"); await p.btn("Stornieren").click(); await yes("Stornieren"); await p.getByText("Deine Reisen").waitFor({ state: "detached" }); await p.go("smartphone"); await p.locator("#inhalt").getByRole("button", { name: /Toni Beispiel/ }).first().click(); await p.getByText(/Rom wird leider nichts/).first().waitFor(); await shot("chat");
  await p.go("smartphone?app=social"); await p.getByRole("button", { name: /Alle \d+ Kommentare ansehen/ }).first().waitFor(); await shot("social"); const n0 = await p.getByRole("button", { name: / antworten$/ }).count(); await p.getByRole("button", { name: /Alle \d+ Kommentare ansehen/ }).first().click(); ok(await p.getByRole("button", { name: / antworten$/ }).count() > n0, "weitere Kommentare klappen auf"); await p.getByRole("radio", { name: "Stars" }).click(); await p.locator('[aria-label="Verifiziert"]').first().waitFor(); await p.getByRole("button", { name: /Alle \d+ Kommentare ansehen/ }).first().click(); await shot("stars");
  await p.getByRole("button", { name: / antworten$/ }).first().click(); await p.fld("Kommentar").fill("Grüße zurück!"); await p.btn("Senden").click(); await p.getByText(/^@.+Grüße zurück!/).first().waitFor(); await shot("antwort"); await p.stored(); await p.context().close();
}
async function coachFlow() {
  const p = await open(null, { width: 1440, height: 900 }, "Trainer ohne Konto"); await p.getByLabel("Spielstand-Datei").setInputFiles(join(dir, "coach.json")); await p.locator("#inhalt").waitFor(); await p.stored();
  await p.go("taktik"); await p.btn("Vorschlag").click(); await p.btn("Matchplan speichern").click(); await p.waitForTimeout(200);
  await p.go("saison"); await p.fld("Abschlussplatz 2. Bundesliga").fill("3"); await p.btn("Saison abschließen").click(); await p.locator(DLG).getByRole("button").last().click(); await p.waitForTimeout(2500); await closeAll(p); ok(/2028\/29/.test(await p.locator("body").innerText()), "neue Saison läuft"); await p.stored();
  await p.reload(); await p.locator("#inhalt").waitFor(); ok(/2028\/29|Juli 2028/.test(await p.locator("body").innerText()), "Stand bleibt nach Neuladen");
}
const PAGES = { player: "dashboard matchday statistik nationalmannschaft transfers story smartphone smartphone?app=social smartphone?app=bank smartphone?app=kalender smartphone?app=mail internet internet?s=hardjet internet?s=lifthansa&d=rom internet?s=flugwurst&d=dubai internet?s=buchding internet?s=mobileh internet?s=bengel internet?s=casablank internet?s=amazonien news interviews beziehungen finanzen sponsoren lifestyle saison chronik sync sync?k=matches sync?k=foto ki spielstaende einstellungen".split(" "), coach: "dashboard matchday statistik kader taktik transfers vorstand verein story smartphone internet internet?s=privatjetzt&d=kreta internet?s=autoscheuch internet?s=karat news interviews beziehungen finanzen sponsoren lifestyle saison chronik sync ki spielstaende einstellungen".split(" ") };
let clicks = 0; const dead = [];
/** Jede Schaltfläche einmal drücken; danach muss sich etwas geändert haben. */
async function crawl(mode, pages, n) {
  const acc = new Account(); acc.answer = () => '{"text":"Antwort"}'; const p = await open(acc, { width: n % 2 ? 1280 : 412, height: 860 }, `Klicks ${mode}`), boot = async () => { await p.getByLabel("Spielstand-Datei").setInputFiles(join(dir, `${mode}.json`)); await p.locator("#inhalt").waitFor(); }; await boot(); await p.addStyleTag({ content: ".toast-in{pointer-events:none!important}" }); const home = await p.route_();
  const snap = () => p.evaluate(() => document.body.innerHTML + location.hash + [...document.querySelectorAll("input,textarea,select")].map((e) => `${e.value}${e.checked}`).join("|") + (document.activeElement?.outerHTML ?? "").slice(0, 200) + document.querySelectorAll("dialog[open]").length + scrollY);
  const list = () => p.evaluate(() => { const top = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector("#inhalt"); return [...top.querySelectorAll("button:not([disabled]), summary, [role=tab]")].filter((b) => b.getClientRects().length).map((b, i) => { b.dataset.t = String(i); return { i, on: b.getAttribute("aria-selected") === "true" || b.getAttribute("aria-checked") === "true" || b.getAttribute("aria-pressed") === "true", key: `${(b.closest("dialog")?.querySelector("h2")?.textContent ?? "").slice(0, 20)}>${(b.getAttribute("aria-label") || b.textContent || b.title).replace(/[\d.,%€]+/g, "#").trim().slice(0, 34)}` }; }); });
  for (const pg of pages) {
    const seen = new Set(), kinds = new Map();
    for (let k = 0; k < 46; k++) {
      if (!(await p.locator(DLG).count())) { if ((await p.route_()).replace(/\?.*/, "") !== `${home.replace(/\/[^/]*$/, "")}/${pg}`.replace(/\?.*/, "")) { if (!(await p.route_()).startsWith(home.replace(/\/[^/]*$/, ""))) await p.evaluate((h) => localStorage.setItem("cu-route", h), home); await p.go(pg); await p.locator("#inhalt :is(h1,h2):visible").first().waitFor({ timeout: 4000 }).catch(async () => { await p.screenshot({ path: join(tmpdir(), "cu-stuck.png") }); throw new Error(`${mode} ${pg}: Seite bleibt leer, Route ${await p.route_()} ${p.url()}`); }); } }
      const b = (await list()).find((x) => { if (seen.has(x.key) || /Spielstand-Datei/.test(x.key)) return false; const kind = x.key.split(" ")[0]; return (kinds.get(kind) ?? 0) < 4; }); if (!b) { if (await p.locator(DLG).count()) { await closeAll(p); continue; } break; }
      seen.add(b.key); const kind = b.key.split(" ")[0]; kinds.set(kind, (kinds.get(kind) ?? 0) + 1); p.where = `${pg} → ${b.key}`; const before = await snap(), files = acc.saved.length; let chooser = false; const fc = () => { chooser = true; }; p.once("filechooser", fc);
      const press = (i) => p.locator(`[data-t="${i}"]:visible`).last().click({ timeout: 2500 });
      try { await press(b.i).catch(async () => { const again = (await list()).find((x) => x.key === b.key); if (again) await press(again.i); }); } catch (e) { errors.push(`${mode} ${p.where}: nicht klickbar (${String(e).split("\n")[0].slice(0, 100)})`); await closeAll(p); continue; }
      clicks++; let changed = false; for (let t = 0; t < 12 && !changed; t++) { await p.waitForTimeout(t ? 60 : 25); changed = chooser || acc.saved.length > files || (await snap()) !== before; } p.off("filechooser", fc); if (!changed && !b.on) dead.push(`${mode} ${p.where}`);
      const bad = await p.getByRole("status").getByText(/Unerwarteter Fehler|undefined|NaN/).count(); if (bad) errors.push(`${mode} ${p.where}: unerwartete Fehlermeldung`);
    }
    await closeAll(p);
  }
  await p.context().close();
}
const jobs = []; if (only !== "klicks") jobs.push(playerFlow(), coachFlow(), webFlow());
if (only !== "ablauf") for (const m of ["player", "coach"]) { const l = PAGES[m]; for (let i = 0; i < 3; i++) jobs.push(crawl(m, l.filter((_x, j) => j % 3 === i), i)); }
for (const j of jobs) j.catch(() => {});
for (const r of await Promise.allSettled(jobs)) if (r.status === "rejected") errors.push(String(r.reason?.stack ?? r.reason).slice(0, 700));
await browser.close(); site.close(); rmSync(dir, { recursive: true, force: true });
console.log(`${checks} Prüfungen, ${clicks} Schaltflächen betätigt`); if (dead.length) console.log(`Ohne sichtbare Wirkung:\n  ${dead.join("\n  ")}`); if (errors.length) { console.log(`Fehler:\n  ${[...new Set(errors)].join("\n  ")}`); process.exit(1); } console.log(dead.length ? "" : "Alles in Ordnung");
