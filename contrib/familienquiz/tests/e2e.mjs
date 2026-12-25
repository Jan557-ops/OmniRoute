/* Spielt ganze Partien im echten Browser: Moderation und Leinwand in zwei Fenstern.
   Aufruf: node tests/e2e.mjs [Szenario …]   Bilder: SHOTS=/ordner node tests/e2e.mjs
   Playwright wird lokal, global oder über PLAYWRIGHT=/pfad/zu/playwright gefunden. */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

function playwright() {
  const req = createRequire(import.meta.url);
  for (const id of [process.env.PLAYWRIGHT, "playwright", execSync("npm root -g").toString().trim() + "/playwright"]) {
    if (!id) continue;
    try { return req(id); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; }
  }
  throw new Error("Playwright nicht gefunden (npm i -g playwright)");
}
const { chromium } = playwright();
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FILE = process.env.PAGE || "file://" + ROOT + "index.html";
const SEED = +(process.env.SEED || 1);
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(url = FILE, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...o });
  // gleiche Fragenauswahl bei gleichem SEED
  await ctx.addInitScript((seed) => { Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }, SEED * 7919);
  const errors = [];
  ctx.on("weberror", (e) => errors.push(String(e.error())));
  ctx.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const host = await ctx.newPage();
  await host.goto(url);
  const G = {
    ctx, host, errors, stage: null,
    st: () => host.evaluate(() => { const g = HH.app.session; return g && { ...g.state, q: g.state.qid && g.qs[g.state.qid], fq: g.state.final && g.state.final.qids.map((i) => g.qs[i]), primary: HH.engine.primaryAction(g.state, g.qs), decided: HH.engine.decided(g.state) }; }),
    key: (k) => host.keyboard.press(k),
    async openStage(size = { width: 1920, height: 1080 }) {
      const [p] = await Promise.all([ctx.waitForEvent("page"), host.click('[data-act="stage"]')]);
      G.stage = p;
      await p.setViewportSize(size);
      await p.waitForSelector(".stage");
      await host.bringToFront();
    },
    async shot(name) { if (SHOTS) { await wait(1300); await (G.stage || host).screenshot({ path: `${SHOTS}/${name}.png` }); } },
    // Leinwand zeigt denselben Stand und verrät nichts
    async sync() {
      const s = await G.st();
      const p = G.stage;
      await p.waitForFunction((n) => HH.app.stage.view && HH.app.stage.view.fxn === n, s.fxn, { timeout: 4000 });
      // Alles, was die Leinwand überhaupt geschickt bekommt
      const got = await p.evaluate(() => { const v = HH.app.stage.view; return { msg: JSON.stringify({ ...v, teams: 0, question: 0, final: v.final && { ...v.final, question: 0 } }).replace(/"\w+":/g, "").toLowerCase(), rows: v.final && v.final.rows, total: v.final && v.final.total }; });
      if (s.q && ["roundIntro", "duel", "choice", "play", "steal", "roundEnd"].includes(s.phase)) {
        const open = s.q.answers.filter((a) => s.revealed[a.id]).map((a) => (a.de + " " + a.pl).toLowerCase()).join(" ");
        const hidden = s.q.answers.filter((a) => !s.revealed[a.id]).flatMap((a) => [a.de.toLowerCase(), a.pl.toLowerCase()]).filter((w) => w.length > 3 && !open.includes(w));
        for (const w of hidden) assert.ok(!got.msg.includes(w), `Leinwand bekommt ${w} geschickt (${s.q.id}, ${s.phase})`);
        // Beim Szenenwechsel deckt erst die Blende zu, dann wechselt das Bild: bis dahin steht die vorige Frage da
        if (s.phase !== "roundIntro") {
          await p.waitForFunction((n) => document.querySelectorAll(".tile.open").length === n, Object.keys(s.revealed).length, { timeout: 3000 });
          const tiles = await p.evaluate(() => document.querySelector(".tiles").innerText.toLowerCase());
          for (const w of hidden) assert.ok(!tiles.includes(w), `Leinwand verrät ${w} (${s.q.id}, ${s.phase})`);
        }
      }
      if (s.phase === "finalReady" || s.phase === "finalRun") { assert.equal(got.rows, null); assert.equal(got.total, 0, "Finalpunkte zu früh sichtbar"); }
      return s;
    },
    async done() { assert.deepEqual(errors, []); await ctx.close(); },
  };
  return G;
}
async function setup(G, fn, o = {}) {
  await G.host.waitForSelector(".mtile");
  await G.key("1");
  await G.host.waitForSelector(".setup");
  if (fn) await fn(G.host);
  await G.host.click('[data-m="start"]');
  if (o.single) await G.host.click('.sheet [value="x"]');
  await G.host.waitForSelector(o.single ? ".single" : ".host");
}
const names = async (h, i, list) => {
  const have = () => h.$$eval(`[data-team="${i}"][data-pl]`, (x) => x.length);
  while ((await have()) > list.length) await h.locator(`[data-m="del"][data-arg^="${i}:"]`).last().click();
  while ((await have()) < list.length) await h.click(`[data-m="addp"][data-arg="${i}"]`);
  for (let k = 0; k < list.length; k++) await h.fill(`#p${i}-${k}`, list[k]);
};
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/* Spielt bis zum Sieger. Eigene Buchführung neben dem Spiel. skill = Trefferquote */
async function play(G, seed, { skill = 0.65, shots = false, onPhase } = {}) {
  const r = rng(seed + SEED * 1000), log = { rounds: 0, steals: 0, stolen: 0, phases: new Set(), dup: 0 };
  const check = () => (G.stage ? G.sync() : G.st());
  const seen = new Set();
  let score = [0, 0], bank = 0;
  for (let i = 0; i < 1500; i++) {
    const s = await check();
    log.phases.add(s.phase);
    if (onPhase) await onPhase(s);
    if (shots && !seen.has(s.phase + (s.final ? s.final.step : ""))) { seen.add(s.phase + (s.final ? s.final.step : "")); if (!s.final || ![1,2,3,5,6,7,9,11,12,13,15,16,17,18].includes(s.final.step)) await G.shot(`${shots}-${s.phase}${s.final ? s.final.step : ""}`); }
    const hid = s.q ? s.q.answers.map((a, k) => (s.revealed[a.id] ? 0 : k + 1)).filter(Boolean) : [];
    const guess = () => (r() < skill && hid.length ? hid[Math.floor(r() * hid.length)] : 0);
    if (s.phase === "winner") { log.score = s.scores; log.winner = s.winner; log.final = s.final; return log; }
    if (s.phase === "opening" || s.phase === "roundIntro") { if (s.phase === "opening") score = s.scores.slice(); bank = 0; await G.key("Enter"); }
    else if (s.phase === "duel" && s.duel.turn == null) { await G.key(r() < 0.5 ? "q" : "p"); }
    else if (["duel", "play", "steal"].includes(s.phase)) {
      const g = guess();
      if (g) bank += s.q.answers[g - 1].points;
      if (s.phase === "steal") log.steals++;
      let how = "Taste";
      if (g && r() < 0.3 && s.phase !== "duel") { // über die Suche, abwechselnd deutsch und polnisch
        await G.key("s");
        how = s.q.answers[g - 1][r() < 0.5 ? "de" : "pl"];
        await G.host.keyboard.type(how);
        await G.key("Enter");
      } else await G.key(g ? String(g) : "x");
      const n = await G.st();
      assert.notEqual(n.fxn, s.fxn, `Eingabe ohne Wirkung (${s.phase}, ${s.q.id}, ${g})`);
      if (g) assert.ok(n.revealed[s.q.answers[g - 1].id], `falsche Antwort offen (${s.q.id}, ${g}): ${n.fx.map((f) => JSON.stringify(f))} ${how}`);
      if (n.phase === "roundEnd") {
        const m = s.config.multipliers[Math.min(s.round, s.config.multipliers.length) - 1];
        const who = s.phase === "steal" ? (g ? s.active : 1 - s.active) : s.active;
        if (s.phase === "steal" && g) log.stolen++;
        score[who] += bank * m;
        assert.deepEqual(n.scores, score, `Punkte Runde ${s.round}`);
        log.rounds++;
      }
    } else if (s.phase === "choice") await G.key(r() < 0.7 ? "Enter" : "a");
    else if (s.phase === "roundEnd") { bank = 0; await G.key(s.decided != null || r() < 0.5 ? "Enter" : "n"); if (r() < 0.2) await G.key("l"); }
    else if (s.phase === "finalIntro" || s.phase === "finalReady") await G.key("Enter");
    else if (s.phase === "finalRun") {
      await G.host.waitForFunction(() => document.activeElement.id === "search");
      if (s.primary === "FINAL_END_RUN") { await G.key("Enter"); continue; }
      const q = s.fq[s.final.cur], first = s.final.run ? s.final.runs[0][s.final.cur] : null;
      const x = r();
      if (first && first.id && !log.dup) { // Doppelantwort muss abgewiesen werden
        log.dup++;
        await G.host.keyboard.type(q.answers.find((a) => a.id === first.id).pl);
        await G.key("Enter");
        const n = await G.st();
        assert.ok(!n.final.runs[1][s.final.cur], "Doppelantwort angenommen");
        assert.ok(n.fx.some((f) => f.type === "duplicate"));
        await G.host.fill("#search", "");
        continue;
      }
      if (x < 0.15 && s.final.runs[s.final.run].filter((c) => !c).length > 1) { await G.key("Enter"); assert.notEqual((await G.st()).final.cur, s.final.cur, "Weiter"); continue; }
      const opts = q.answers.filter((a) => !first || a.id !== first.id);
      await G.host.keyboard.type(x < 0.85 ? opts[Math.floor(r() * opts.length)][x < 0.5 ? "de" : "pl"] : "zzqq");
      await G.key("Enter");
    } else if (s.phase === "finalReveal") await G.key("Enter");
  }
  throw new Error("Partie endet nicht");
}

const S = {
  async klassisch() {
    const G = await open();
    await setup(G);
    await G.openStage();
    const log = await play(G, 11, { shots: "klassisch" });
    assert.ok(log.final && log.phases.has("finalReveal"));
    const sum = log.final.runs.flat().reduce((n, c) => n + (c ? c.points : 0), 0);
    assert.equal(log.final.won, sum >= 200);
    await G.done();
    return log;
  },
  async schnellspiel() {
    const G = await open();
    await setup(G, async (h) => { await names(h, 0, ["Jörg"]); await names(h, 1, ["Łucja"]); await h.click('[data-m="mode"][data-arg="quick"]'); });
    await G.openStage({ width: 1280, height: 720 });
    const log = await play(G, 5);
    assert.ok(!log.final && log.rounds >= 3);
    await G.done();
    return log;
  },
  async marathon() {
    const G = await open();
    await setup(G, async (h) => { await names(h, 0, ["Anna-Lena", "Maximilian"]); await names(h, 1, ["Agnieszka", "Małgorzata", "Krzysztof", "Zdzisław", "Świętosława", "Paweł"]); await h.click('[data-m="mode"][data-arg="marathon"]'); });
    await G.openStage();
    const log = await play(G, 23, { skill: 0.55, shots: "marathon" });
    assert.ok(log.score.some((x) => x >= 500));
    await G.done();
    return log;
  },
  async eigene() {
    const G = await open();
    await setup(G, async (h) => {
      await h.click('[data-m="mode"][data-arg="custom"]');
      for (const [id, v] of [["target", 0], ["rounds", 4], ["strikes", 2], ["mu0", 2], ["mu1", 3]]) await h.fill("#" + id, String(v));
      await h.uncheck("#final");
      await names(h, 0, ["A", "B", "C", "D"]);
      await h.click('[data-m="cat"][data-arg="tiere"]');
    });
    await G.openStage();
    const log = await play(G, 42, { skill: 0.45 });
    assert.ok(log.rounds >= 4 && !log.final);
    await G.done();
    return log;
  },
  async einBildschirm() {
    const G = await open(FILE, { viewport: { width: 1920, height: 1080 } });
    await setup(G, (h) => h.click('[data-m="display"][data-arg="single"]'), { single: true });
    const secret = async (s) => {
      if (!s.q || !["duel", "play", "steal"].includes(s.phase)) return;
      const text = (await G.host.evaluate(() => document.body.innerText)).toLowerCase();
      const pub = (s.q.de + s.q.pl + s.q.answers.filter((a) => s.revealed[a.id]).map((a) => a.de + a.pl).join(" ")).toLowerCase();
      for (const a of s.q.answers) if (!s.revealed[a.id] && a.de.length > 4 && !pub.includes(a.de.toLowerCase())) assert.ok(!text.includes(a.de.toLowerCase()), a.de);
    };
    // Suche muss auch greifen, wenn die Leiste gerade ausgeblendet ist
    for (const k of ["Enter", "Enter", "q", "1", "Enter"]) await G.key(k);
    await G.host.waitForSelector(".sbar:not(.on)", { state: "attached", timeout: 8000 });
    await wait(300);
    if (SHOTS) await G.host.screenshot({ path: SHOTS + "/single-ohne-leiste.png" });
    await G.key("s");
    assert.equal(await G.host.evaluate(() => document.activeElement.id), "search");
    await G.key("Escape"); for (let i = 0; i < 4; i++) await G.key("z");
    assert.equal((await G.st()).phase, "roundIntro");
    const log = await play(G, 77, { shots: "single", onPhase: secret });
    await G.done();
    return log;
  },
  async http() {
    const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
    const srv = createServer(async (q, a) => { try { const p = q.url.split("?")[0]; a.setHeader("content-type", type[extname(p)] || "text/plain"); a.end(await readFile(ROOT + p.slice(1))); } catch { a.statusCode = 404; a.end(); } });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${srv.address().port}/index.html`;
    try {
      const G = await open(url);
      await setup(G, (h) => h.click('[data-m="mode"][data-arg="quick"]'));
      // unabhängig geöffnetes Fenster, keine Verbindung über window.opener
      G.stage = await G.ctx.newPage();
      await G.stage.goto(url + "#leinwand");
      await G.host.bringToFront();
      const log = await play(G, 3);
      await G.done();
      return log;
    } finally { srv.close(); }
  },
  async bedienung() {
    const G = await open(), h = G.host;
    await setup(G);
    await G.openStage();
    const p = G.stage;
    await G.key("Enter"); await G.key("Enter"); await G.sync();
    // Tasten wirken nicht beim Tippen
    await G.key("s");
    await h.keyboard.type("qx1 zn");
    assert.equal((await G.st()).duel.turn, null);
    await G.key("Escape");
    await h.click("#h-score-0"); await h.keyboard.type("1"); await G.key("Escape");
    // Buzzer: der erste sperrt
    await G.key("p"); await G.key("q");
    assert.equal((await G.sync()).duel.first, 1);
    await G.key("1");
    let s = await G.sync();
    assert.equal(s.phase, "choice"); assert.equal(s.active, 1);
    // automatischer Sprachwechsel: Polnisch groß
    const prim = () => p.evaluate(() => HH.app.stage.view.lang);
    assert.equal((await prim()).primary, "pl");
    await G.key("a"); await G.sync();
    assert.equal((await prim()).primary, "de");
    await p.waitForSelector(".sc-game.on"); await wait(700);
    const [d, l] = await p.$$eval(".sc-game .q-l", (x) => x.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    assert.ok(d > l && l >= 38, `Schriftgrößen ${d}/${l}`);
    // vier Sprachmodi
    for (const [mode, vis] of [["de", 1], ["pl", 1], ["both", 2], ["auto", 2]]) {
      await G.key("l"); s = await G.sync();
      assert.equal(s.lang, mode);
      assert.equal(await p.$$eval(".sc-game .q-l", (x) => x.filter((e) => e.offsetHeight).length), vis);
      await G.shot("sprache-" + mode);
    }
    await h.click('[data-act="hostLang"]');
    assert.match(await h.textContent(".h-card"), /Teraz/);
    assert.equal((await prim()).primary, "de", "Moderationssprache ändert die Leinwand nicht");
    await h.click('[data-act="hostLang"]');
    // Synonymsuche, danach drei Fehler und Klau
    const before = (await G.st()).bank;
    await G.key("2"); await G.key("2");
    s = await G.sync();
    assert.equal(s.bank, before + s.q.answers[1].points, "keine Doppelwertung");
    await G.key("x"); await G.key("x"); s = await G.sync();
    assert.equal(s.strikes, 2);
    await G.key("z"); assert.equal((await G.sync()).strikes, 1);
    await G.key("x"); await G.key("x"); s = await G.sync();
    assert.equal(s.phase, "steal"); assert.equal(s.active, 1);
    assert.equal((await prim()).primary, "pl");
    await wait(600); if (SHOTS) await p.screenshot({ path: SHOTS + "/klau.png" });
    // Neuladen beider Fenster mitten im Klau
    await h.reload(); await h.waitForSelector(".host"); await p.reload(); await p.waitForSelector(".stage");
    s = await G.sync();
    assert.equal(s.phase, "steal"); assert.equal(s.strikes, 3);
    await G.key("z"); assert.equal((await G.sync()).phase, "play", "Rückgängig überlebt das Neuladen");
    await G.key("x");
    await G.key("3"); s = await G.sync();
    assert.equal(s.phase, "roundEnd"); assert.equal(s.result.reason, "stolen");
    await G.shot("rundenende");
    // Punkte von Hand, Reihenfolge ändern
    await h.fill("#h-score-1", "290"); await G.key("Enter"); await h.click(".h-q");
    assert.equal((await G.sync()).scores[1], 290);
    await h.click('[data-act="order"][data-arg="0:0:1"]');
    assert.equal((await G.sync()).teams[0].players[1].name, "Spieler 1");
    // Menü und fortsetzen
    await h.click('[data-act="menu"]'); await h.waitForSelector(".mtile");
    await p.waitForFunction(() => HH.app.stage.view === null);
    await G.key("2"); await h.waitForSelector(".host");
    assert.equal((await G.sync()).scores[1], 290);
    // Uhr: läuft ab, Start und Pause mit Leertaste
    await G.key("Enter"); await G.key("n"); await G.key("Enter"); await G.key("q"); await G.key("1"); await G.key("Enter");
    await h.selectOption("#h-time", "3");
    await G.key("Space"); assert.ok((await G.sync()).timer.since);
    await G.key("Space"); assert.equal((await G.sync()).timer.since, null);
    await G.key("Space");
    await h.waitForFunction(() => HH.app.session.state.timer.expired, null, { timeout: 5000 });
    assert.equal((await G.sync()).strikes, 0, "ohne Automatik zählt der Moderator");
    // Vollbild und Ton
    await G.key("m"); assert.equal(await h.evaluate(() => HH.store.settings.muted), true); await G.key("m");
    await G.key("f"); await h.waitForFunction(() => !!document.fullscreenElement); await G.key("f"); await h.waitForFunction(() => !document.fullscreenElement);
    await p.bringToFront(); await p.keyboard.press("f"); await p.waitForFunction(() => !!document.fullscreenElement); await p.keyboard.press("f");
    // Tasten im Leinwandfenster steuern mit
    const fx = (await G.st()).fxn; await p.keyboard.press("x"); await wait(150); assert.ok((await G.st()).fxn > fx);
    // zweites Moderatorfenster übernimmt, das erste sperrt sich
    const h2 = await G.ctx.newPage(); await h2.goto(FILE); await h2.waitForSelector(".mtile"); await h2.keyboard.press("2");
    await h.waitForSelector(".h-pass.on"); await h.bringToFront(); await h.click('[data-act="takeover"]'); await h2.waitForSelector(".h-pass.on");
    assert.ok(!(await h.$(".h-pass.on")));
    await G.done();
  },
  async finaluhr() {
    const G = await open(), h = G.host;
    await setup(G, async (x) => { await x.click('[data-m="mode"][data-arg="custom"]'); await x.fill("#target", "1"); });
    await G.openStage();
    for (const k of ["Enter", "Enter", "q", "1", "Enter"]) await G.key(k);
    for (let i = 0; i < 4; i++) await G.key("x");
    let s = await G.sync();
    if (s.phase !== "roundEnd") throw new Error(s.phase);
    while ((s = await G.sync()).phase === "roundEnd") await G.key("Enter");
    assert.equal(s.phase, "finalIntro");
    await G.key("Enter");
    const secs = [];
    for (const want of [15, 20]) {
      const t0 = Date.now();
      await G.key("Enter");
      await h.waitForFunction(() => document.activeElement.id === "search");
      await h.keyboard.type((await G.st()).fq[0].answers[want === 15 ? 0 : 1].de); await G.key("Enter");
      const q2 = await G.st(); assert.equal(q2.final.cur, 1);
      await G.key("Enter"); assert.equal((await G.st()).final.cur, 2);
      if (want === 20) assert.equal((await G.sync()).final.run, 1);
      await G.shot("finalrunde" + want);
      if (want === 15) { await G.key("Escape"); await G.key("z"); assert.ok((await G.st()).timer.since, "Rückgängig hält die Finaluhr nicht an"); }
      await h.waitForFunction(() => HH.app.session.state.timer.expired, null, { timeout: 25000, polling: 20 });
      const el = (Date.now() - t0) / 1000; secs.push(el);
      assert.ok(Math.abs(el - want) < 0.6, `${want} s, gemessen ${el}`);
      await h.evaluate(() => document.activeElement.blur());
      await G.key("Enter");
    }
    s = await G.sync(); assert.equal(s.phase, "finalReveal");
    await G.done();
    return { sekunden: secs };
  },
  // Jeder Klang ist hörbar, übersteuert nicht und verstummt wieder
  async klang() {
    const G = await open(FILE);
    await G.host.evaluate((t) => { window.soundSource = t; }, await readFile(ROOT + "js/sound.js", "utf8"));
    const r = await G.host.evaluate(async () => {
      const out = {};
      for (const name of Object.keys(HH.sound.SFX)) {
        const f = document.createElement("iframe");
        document.body.append(f);
        const w = f.contentWindow;
        w.AudioContext = function () { const c = new OfflineAudioContext(2, 44100 * 9, 44100); c.resume = () => {}; return (w.offline = c); };
        const s = f.contentDocument.createElement("script");
        s.textContent = window.soundSource;
        f.contentDocument.body.append(s);
        const A = w.HH.sound;
        A.unlock(); A.set(1, false); A.play(name, { top: true, n: 3 });
        const d = (await w.offline.startRendering()).getChannelData(0);
        let peak = 0, last = 0;
        for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; if (x > 0.004) last = i; }
        out[name] = [+peak.toFixed(2), +(last / 44100).toFixed(1)];
      }
      return out;
    });
    for (const [n, [peak, len]] of Object.entries(r)) assert.ok(peak > 0.03 && peak <= 1 && len < 8.9, `${n}: Spitze ${peak}, ${len} s`);
    await G.done();
    return r;
  },
  async verwaltung() {
    const G = await open(FILE, { acceptDownloads: true }), h = G.host;
    await h.waitForSelector(".mtile");
    await G.key("3"); assert.ok((await h.$$(".rules li")).length >= 6); await h.click('[data-m="back"]');
    await G.key("6"); assert.match(await h.innerText(".mboard"), /NOWA GRA|Nowa gra/i); await G.key("6");
    // Fragen
    await G.key("4"); await h.waitForSelector(".qi");
    const total = await h.evaluate(() => HH.library.builtin.length);
    assert.ok((await h.textContent("#q-n")).includes(String(total)));
    await h.fill("#qf-t", "sniadanie"); const nHit = (await h.$$(".qi")).length; assert.ok(nHit > 0 && nHit < total / 4, "Suche ohne Akzente " + nHit);
    await h.click(".qi"); await h.waitForSelector(".ed");
    if (SHOTS) await h.screenshot({ path: SHOTS + "/fragen.png" });
    await h.fill("#a0p", "5"); await h.click('[data-m="qsave"]'); await h.waitForSelector('[data-m="qrestore"]');
    await h.click('[data-m="qrestore"]'); assert.ok(!(await h.$('[data-m="qrestore"]')));
    await h.click('[data-m="qoff"]'); assert.ok(await h.$(".qi.off")); await h.click('[data-m="qoff"]');
    const fill = async (de, pl, ans) => { await h.click('[data-m="new"]'); await h.fill("#e-de", de); await h.fill("#e-pl", pl); for (let i = 0; i < 4; i++) { await h.fill(`#a${i}d`, ans[i][0]); await h.fill(`#a${i}l`, ans[i][1]); } await h.click('[data-m="qsave"]'); };
    const dupOf = await h.evaluate(() => HH.library.builtin[0]);
    await fill(dupOf.de, dupOf.pl, dupOf.answers.slice(0, 4).map((a) => [a.de, a.pl]));
    assert.ok((await h.$$(".errs li")).length, "Dublette erkannt");
    await fill("Was darf bei Oma Helga nie im Wohnzimmer fehlen?", "Czego u babci Helgi nigdy nie brakuje w salonie?", [["Häkeldecke", "serweta na szydełku"], ["Kuckucksuhr", "zegar z kukułką"], ["Kristallvase", "kryształowy wazon"], ["Porzellanpudel", "porcelanowy pudel"]]);
    assert.equal(await h.innerText(".errs"), "");
    // echte Umfrage
    await h.fill("#sv-t", "Kuckucksuhr\nzegar z kukułką\nHäkeldecke\nKuckucksuhr\nKristallvase\nkukułka z zegarem\nPorzellanpudel\nPorzellanpudel");
    await h.fill("#sv-s", "Familienchat"); await h.click('[data-m="svcount"]'); await h.click('[data-m="svapply"]');
    const own = await h.evaluate(() => HH.store.questions.all().find((q) => q.de.includes("Oma Helga")));
    assert.equal(own.origin.type, "survey"); assert.equal(own.origin.n, 8); assert.equal(own.answers[0].de, "Kuckucksuhr");
    // Export und Import
    const dl = async (m) => { await h.click('[data-m="export"]'); const [f] = await Promise.all([h.waitForEvent("download"), h.click(`[data-m="${m}"]`)]); return readFile(await f.path(), "utf8"); };
    const json = await dl("exjson"), csv = await dl("excsv");
    assert.equal(JSON.parse(json).questions.length, total + 1);
    await h.fill("#qf-t", "Helga"); await h.click(".qi");
    await h.click('[data-m="qdel"]'); await h.click('dialog [value="ok"]');
    for (const text of [json, csv]) {
      await h.click('[data-m="import"]'); await h.setInputFiles("#im-f", { name: "fragen.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
      await h.waitForSelector('[data-m="imgo"]', { timeout: 20000 });
      assert.match(await h.textContent(".res"), /1/); assert.ok((await h.$$(".rej > li")).length >= 60);
      if (text === json) { await h.click('[data-m="imgo"]'); assert.equal(await h.evaluate(() => HH.store.questions.all().length), total + 1); await h.fill("#qf-t", "Helga"); await h.click(".qi"); await h.click('[data-m="qdel"]'); await h.click('dialog [value="ok"]'); }
    }
    await h.fill("#im-t", "{kaputt"); await h.click('[data-m="imcheck"]'); assert.ok(await h.$(".res .bad"));
    await h.click('[data-m="check"]'); assert.ok(!(await h.$(".qm-r .rej")), "Bibliothek ohne Dubletten");
    await h.click('[data-m="back"]');
    // Einstellungen
    await G.key("5"); await h.waitForSelector(".sets");
    if (SHOTS) await h.screenshot({ path: SHOTS + "/einstellungen.png", fullPage: true });
    await h.click('[data-m="key"][data-arg="wrong"]'); await G.key("m");
    assert.deepEqual(await h.evaluate(() => [HH.store.settings.keys.wrong, HH.store.settings.keys.mute]), ["m", "x"]);
    await h.click('[data-m="keyreset"]');
    await h.fill("#sh-n", "Böse"); await h.fill("#sh-u", "javascript:alert(1)"); await h.click('[data-m="shelve"]');
    assert.equal(await h.evaluate(() => HH.store.settings.shelf.length), 0);
    await h.fill("#sh-n", "Jeopardy"); await h.fill("#sh-u", "https://example.com/jeopardy.html"); await h.click('[data-m="shelve"]');
    for (const b of await h.$$('[data-m="test"]')) await b.click();
    await h.click('[data-m="back"]'); await G.key("7"); assert.equal(await h.getAttribute(".picks a", "href"), "https://example.com/jeopardy.html");
    await h.click('[data-m="back"]');
    // Moderationsblatt
    await setup(G); await h.click('[data-act="print"]');
    assert.ok((await h.$$(".sheet article")).length >= 15);
    const [f] = await Promise.all([h.waitForEvent("download"), h.click('.sheet [value="save"]')]);
    assert.match(await readFile(await f.path(), "utf8"), /Moderationsblatt/);
    if (SHOTS) await h.emulateMedia({ media: "print" }), await h.screenshot({ path: SHOTS + "/druck.png" }), await h.emulateMedia({ media: "screen" });
    if (SHOTS) await h.pdf({ path: SHOTS + "/blatt.pdf" });
    await h.click('.sheet [value="x"]');
    // neues Spiel fragt vor dem Überschreiben
    await h.click('[data-act="menu"]'); await G.key("1"); await h.click('[data-m="start"]'); await h.click('dialog [value="no"]'); assert.ok(await h.$(".setup"));
    await G.done();
  },
  // Jede Frage in jeder Sprachansicht: nichts läuft über
  async darstellung() {
    const G = await open(FILE + "#leinwand", { viewport: { width: 1920, height: 1080 } }), p = G.host;
    await p.waitForSelector(".stage"); await p.evaluate(() => document.fonts.ready);
    const bad = await p.evaluate(() => {
      const E = HH.engine, out = [], stage = HH.app.stage;
      stage.root.classList.add("calm"); // ohne Blenden messen
      let n = 1;
      const over = (sel, tag, box) => { for (const el of document.querySelectorAll(sel)) { const a = el.getBoundingClientRect(), b = (box ? el.closest(box) : el.parentElement).getBoundingClientRect(); if (a.width && (a.right > b.right + 2 || a.bottom > b.bottom + 2 || a.top < b.top - 2)) out.push([tag, el.textContent.replace(/█/g, "").slice(0, 60), Math.round(a.right - b.right), Math.round(a.bottom - b.bottom)]); } };
      for (const q of HH.library.builtin) for (const lang of ["auto-de", "auto-pl", "both", "de", "pl"]) {
        const s = E.create({}, E.DEFAULT_TEAMS, [q.id, "x"], [], "t" + n);
        Object.assign(s, { phase: "play", round: 1, qid: q.id, active: lang === "auto-pl" ? 1 : 0, lang: lang.startsWith("auto") ? "auto" : lang, fxn: ++n, fx: [], timer: null, bank: 100, strikes: 1 });
        s.revealed = Object.fromEntries(q.answers.map((a) => [a.id, { scored: true }]));
        s.turn = s.turn || [0, 0];
        stage.update(E.publicView(s, { [q.id]: q }));
        if (q.kind === "main") { over(".tile .ans small, .tile .ans .led", q.id + " " + lang, ".ans"); over(".tile .ans", q.id + " " + lang, ".tile"); }
        const fs = [...document.querySelectorAll(".sc-game .q-l:not(.off)")].map((e) => e._size);
        if (Math.min(...fs) < 38 || (lang.startsWith("auto") && Math.max(...fs) < Math.min(...fs) * 1.2)) out.push(["Schrift " + q.id + " " + lang, fs.join("/")]);
        over(".sc-game .q-l:not(.off)", "Frage " + q.id + " " + lang, ".qbar");
      }
      return out;
    });
    assert.deepEqual(bad.slice(0, 20), []);
    await G.done();
  },
};

const pick = process.argv.slice(2), jobs = Object.entries(S).filter(([n]) => !pick.length || pick.includes(n));
let failed = 0;
const t0 = Date.now();
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let j; (j = jobs.shift()); ) {
    const [name, fn] = j, t = Date.now();
    try {
      const r = await fn();
      const info = r && r.score ? `${r.rounds} Runden, ${r.score.join(":")}, Klau ${r.stolen}/${r.steals}${r.final ? ", Finale " + (r.final.won ? "gewonnen" : "verloren") : ""}` : r ? JSON.stringify(r) : "";
      console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s) ${info}`);
    } catch (e) { failed++; console.log(`FEHLER ${name}: ${String(e.stack || e).slice(0, 1500)}`); }
  }
}));
await browser.close();
console.log(failed ? `${failed} fehlgeschlagen` : "alles bestanden", `${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(failed ? 1 : 0);
