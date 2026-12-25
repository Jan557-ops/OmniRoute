/* Browserprüfungen mit echten Fenstern und echtem Ton. Start: node tests/e2e.mjs [Name ...]
   Ohne Namen laufen alle, drei gleichzeitig. Braucht Playwright mit Chromium und ffmpeg. */
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MM } from "./load.mjs";
import { open, state, nav, tones, start, playthrough, verify, sleep } from "./browser.mjs";

const NAMES = ["Anna", "Bartek", "Clara", "Dawid", "Emil", "Fela", "Gerd", "Hania", "Ingo", "Jola"];
const real = MM.catalog.builtin.filter((s) => !s.demo),
  tmp = () => mkdtempSync(path.join(tmpdir(), "mm-audio-"));
const full = (n, seed, mode, extra) => async (log) => {
  const t = await open();
  const st = await start(t.page, { names: NAMES.slice(0, n), mode, fit: true, ...extra });
  const seen = await playthrough(t.page, st, seed, log);
  const s = await state(t.page);
  assert.ok(
    seen.songs.every((id) => s.heard.includes(id)),
    "jeder gespielte Song im Verlauf"
  );
  assert.equal(new Set(s.heard).size, s.heard.length);
  const keys = s.heard.map((id) =>
    MM.text.squeeze(MM.catalog.builtin.find((x) => x.id === id).title)
  );
  assert.equal(new Set(keys).size, keys.length, "Song doppelt gespielt");
  const heard = await t.page.evaluate(() => Object.keys(MM.store.history.get()).length);
  assert.equal(heard, s.heard.length, "Verlauf vollständig");
  await t.page.click('[data-do="saveBoard"]');
  await t.page.keyboard.press("Enter");
  await t.page.waitForSelector(".mm");
  await nav(t.page, "board");
  assert.equal(await t.page.locator(".lb tbody tr").count(), n);
  log([...seen.kinds].join(" "));
  await t.close();
};
// Dateien für eine Partie nur mit importierter Musik: aus dem Katalog, mit allen Formaten
function catalogFiles(n) {
  const mix = (l, k) =>
    MM.engine
      .shuffle(
        real.filter(
          (s) => MM.catalog.pool(s) === l && s.diff < 3 && !/[/?:*"<>|]/.test(s.title + s.artist)
        ),
        MM.engine.rng(3)
      )
      .slice(0, k);
  const list = [
      ...mix("int", Math.round(n * 0.52)),
      ...mix("de", Math.round(n * 0.4)),
      ...mix("pl", Math.round(n * 0.08)),
    ],
    ext = ["mp3", "ogg", "m4a", "wav"];
  return {
    songs: list,
    files: list.map((s, i) => ({
      file: i % 3 ? `${s.artist} - ${s.title}.${ext[i % 4]}` : `track_${i}.${ext[i % 4]}`,
      tags: i % 3 ? {} : { title: s.title, artist: s.artist },
      vol: i % 2 ? 0.05 : 0.6,
    })),
  };
}
const T = {
  "partie-2": full(2, 11),
  "partie-4": full(4, 22),
  "partie-7": full(7, 33, "one"),
  "partie-10": full(10, 44),
  // Sechs Personen, Standardshow, ausschließlich importierte Dateien in vier Formaten
  async "partie-6-import"(log) {
    const dir = tmp(),
      { songs, files } = catalogFiles(130),
      t = await open(),
      made = await tones(dir, files, 18);
    await nav(t.page, "library");
    assert.equal(
      await t.page.locator('[data-on="importFiles"]:not(:disabled)').count(),
      0,
      "Import erst nach Bestätigung"
    );
    await t.page.check('[data-on="rights"]');
    await t.page.setInputFiles('[data-on="importFiles"] >> nth=0', made);
    await t.page.waitForSelector(".report", { timeout: 60000 });
    const r = await t.page.evaluate(() => ({
      ready: MM.store.library
        .playable()
        .filter((s) => !s.demo)
        .map((s) => s.id),
      own: Object.keys(MM.store.library.data.own).length,
    }));
    assert.deepEqual(
      r.ready.sort(),
      songs.map((s) => s.id).sort(),
      "jede Datei beim richtigen Song"
    );
    assert.equal(r.own, 0);
    await t.page.click('[data-do="nav"]');
    const st = await start(t.page, { names: NAMES.slice(0, 6), cfg: { demo: false } });
    // Gleiche Lautheit trotz sehr verschieden lauter Dateien
    const seen = await playthrough(t.page, st, 55, log);
    const g = await t.page.evaluate(() =>
      [...MM.audio.clips.values()].filter((c) => c.buf).map((c) => c.gain * c.rms)
    );
    assert.ok(
      Math.max(...g) / Math.min(...g) < 1.15,
      "Lautheit angeglichen: " + g.map((x) => x.toFixed(3))
    );
    for (const f of [
      "buzz",
      "category",
      "seconds",
      "artist",
      "title",
      "decade",
      "year",
      "film",
      "duel",
      "blitz",
    ])
      assert.ok(seen.kinds.has(f), f + " kam nicht vor");
    const s = await state(t.page),
      mix = { int: 0, de: 0, pl: 0 };
    s.heard.forEach((id) => mix[MM.catalog.pool(songs.find((x) => x.id === id))]++);
    log(JSON.stringify(mix));
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  },
  // Import im Detail: Zuordnung, neue Songs, Doppelte, Unlesbares, Startpunkt, Sicherung
  async import() {
    const dir = tmp(),
      t = await open(),
      p = t.page;
    const made = await tones(dir, [
      { file: "01 - ABBA - Dancing Queen.mp3" },
      { file: "ohne_namen.m4a", tags: { title: "99 Luftballons", artist: "Nena" } },
      { file: "Familienband - Omas Geburtstagslied.ogg", tags: {} },
      { file: "Dancing Queen (Live) - ABBA.wav" },
      {
        file: "Unser Lied.mp3",
        tags: { title: "Unser Lied", artist: "Tante Frieda", date: "1987", genre: "Schlager" },
      },
    ]);
    const bad = path.join(dir, "kaputt.mp3");
    writeFileSync(bad, "das ist keine Musik");
    await nav(p, "library");
    await p.check('[data-on="rights"]');
    await p.setInputFiles('[data-on="importFiles"] >> nth=0', [...made, bad]);
    await p.waitForSelector(".report");
    const count = async (c) =>
      +((await p.locator(`.report .${c} summary b`).count())
        ? await p.locator(`.report .${c} summary b`).innerText()
        : 0);
    assert.deepEqual(
      [await count("ok"), await count("new"), await count("dup"), await count("bad")],
      [2, 2, 1, 1]
    );
    const frieda = await p.evaluate(() =>
      MM.store.library.songs().find((s) => s.title === "Unser Lied")
    );
    assert.deepEqual(
      [
        frieda.artist,
        frieda.year,
        frieda.lang,
        frieda.genres.includes("schlager"),
        frieda.check,
        frieda.playable,
      ],
      ["Tante Frieda", 1987, "de", true, true, true]
    );
    // dieselben Dateien noch einmal: nichts Neues
    await p.setInputFiles('[data-on="importFiles"] >> nth=0', made);
    await p.waitForFunction(() => !MM.library.busy);
    await p.waitForFunction(() => document.querySelector(".report .dup b")?.textContent === "5");
    // Startpunkt setzen, per Klick in die Wellenform und als Zahl
    await p.click(
      `[data-do="editSong"][data-x='"${frieda.id}"'], [data-do="libStatus"][data-x='"own"']`
    );
    if (!(await p.locator("dialog").count()))
      await p.click(`[data-do="editSong"][data-x='"${frieda.id}"']`);
    await sleep(500);
    const box = await p.locator("canvas.wave").boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + 40);
    const mid = +(await p.inputValue('[data-on="edStart"]'));
    assert.ok(Math.abs(mid - 10) < 0.3, "Startpunkt aus der Wellenform: " + mid);
    await p.waitForFunction(() => MM.audio.previewPos > 10);
    await p.fill('[data-on="edStart"]', "4.5");
    await p.fill('[name="year"]', "1988");
    await p.click('dialog button[type="submit"]');
    const after = await p.evaluate((id) => MM.store.library.song(id), frieda.id);
    assert.deepEqual([after.file.start, after.year, after.check], [4.5, 1988, false]);
    // Fehlende Dateien sind sichtbar, spielen lässt sich nur Spielbereites
    await p.click(`[data-x='"missing"']`);
    assert.equal(await p.locator(".songs li:not(.missing)").count(), 0);
    // Sicherung hinaus und in einem frischen Browser wieder hinein; die Datei findet dann ihren Startpunkt wieder
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click('[data-do="metaOut"]')]);
    const json = path.join(dir, "sicherung.json");
    await dl.saveAs(json);
    const t2 = await open();
    await nav(t2.page, "library");
    await t2.page.setInputFiles('[data-on="metaIn"]', json);
    await t2.page.waitForSelector(".toasts div");
    await t2.page.check('[data-on="rights"]');
    await t2.page.setInputFiles('[data-on="importFiles"] >> nth=0', made);
    await t2.page.waitForSelector(".report");
    const back = await t2.page.evaluate((id) => MM.store.library.song(id), frieda.id);
    assert.deepEqual([back.file.start, back.year, back.playable], [4.5, 1988, true]);
    // Löschen mit Rückfrage
    await t2.page.click(`[data-x='"own"']`);
    await t2.page.click(`[data-do="editSong"][data-x='"${frieda.id}"']`);
    await t2.page.click('[data-do="delSong"]');
    await t2.page.click('dialog.ask button[value="yes"]');
    await t2.page.waitForFunction((id) => !MM.store.library.song(id), frieda.id);
    await t2.close();
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  },
  // Sekundenwette: Die Musik klingt wirklich genau so lange wie geboten
  async sekunden(log) {
    const t = await open(),
      p = t.page;
    await start(p, {
      names: NAMES.slice(0, 3),
      fit: true,
      rounds: {
        buzz: { on: false },
        category: { on: false },
        seconds: { on: true, n: 5 },
        challenge: { on: false },
        final: { on: false },
      },
    });
    // Messfühler: zählt am Ausgang der Musik die klingenden Abtastwerte
    await p.evaluate(() => {
      // AudioWorklet lässt sich aus einer lokalen Datei nicht laden, der ältere ScriptProcessor schon
      const ctx = MM.audio.ctx,
        n = ctx.createScriptProcessor(256, 2, 1),
        mute = ctx.createGain();
      window.loud = [];
      window.probe = n; // sonst räumt der Browser den Messfühler weg
      n.onaudioprocess = (e) => {
        let m = 0;
        for (const x of e.inputBuffer.getChannelData(0)) m = Math.max(m, Math.abs(x));
        if (m > 0.0015) window.loud.push(e.playbackTime);
      };
      mute.gain.value = 0;
      MM.audio.output.connect(n).connect(mute).connect(ctx.destination);
    });
    await p.keyboard.press("Enter");
    await p.keyboard.press("Enter");
    for (const b of [1, 2, 3, 5, 7]) {
      await p.keyboard.press("1");
      await p.keyboard.press(String(b));
      await p.keyboard.press("Enter");
      await p.waitForTimeout(150);
      await p.evaluate(() => (window.loud = []));
      await p.keyboard.press(" ");
      await p.waitForFunction(() => MM.app.session.state.phase === "answer", null, {
        timeout: 12000,
      });
      await sleep(150);
      const l = await p.evaluate(() => {
        const x = window.loud;
        return x[x.length - 1] - x[0];
      });
      log(`${b} s → ${l.toFixed(3)} s`);
      assert.ok(Math.abs(l - b) < 0.09, `Gebot ${b} s klang ${l.toFixed(3)} s`);
      const s = await state(p);
      assert.equal(s.timer.total, 5);
      await p.keyboard.press("r");
      assert.equal((await state(p)).q.gained.p1, MM.engine.PTS.bid[b]);
      await p.keyboard.press("Enter");
    }
    await t.close();
  },
  // Speichern, Laden, Rückgängig, Sprache, zweites Fenster, fehlende Datei
  async speichern() {
    const t = await open(),
      p = t.page,
      st = await start(p, { names: NAMES.slice(0, 4), fit: true });
    for (const k of ["Enter", "Enter", " "]) {
      await p.keyboard.press(k);
      await sleep(250);
    }
    await p.waitForFunction(() => MM.app.session.state.phase === "play");
    await sleep(700);
    // Sprache schalten verändert nichts am Spiel
    const before = await state(p);
    for (const [want, text] of [
      ["de", "Wie heißt der Song"],
      ["pl", "Jaki to tytuł"],
      ["both", "Jaki to tytuł"],
      ["auto", "Wie heißt der Song"],
    ]) {
      while ((await p.evaluate(() => MM.store.settings.stage)) !== want)
        await p.keyboard.press("l");
      await st.waitForFunction((x) => document.body.innerText.includes(x), text);
      const de = await st.evaluate(() => document.body.innerText.includes("Wie heißt"));
      assert.equal(de, want !== "pl");
    }
    await p.click('[data-do="hostLang"][data-x=\'"pl"\']');
    assert.match(await p.innerText(".say"), /Kto się zgłasza/);
    await p.click('[data-do="hostLang"][data-x=\'"de"\']');
    const now = await state(p);
    assert.deepEqual(
      [now.players, now.q, now.phase, now.music.at],
      [before.players, before.q, before.phase, before.music.at]
    );
    // Antwort, Uhr anhalten, neu laden, fortsetzen
    await p.keyboard.press("2");
    await st.waitForFunction(() => document.querySelector(".desk.on")?.dataset.p === "p2");
    assert.equal(
      await st.evaluate(() => document.querySelector(".main .lead span").lang),
      "pl",
      "Sprache der aktiven Person zuerst"
    );
    await p.keyboard.press("t");
    const left = (await state(p)).timer.left;
    await sleep(400);
    assert.equal((await state(p)).timer.left, left, "Uhr steht");
    await p.reload();
    await p.waitForSelector(".mm");
    await sleep(300);
    await nav(p, "resume");
    await p.waitForSelector(".desk2");
    let s = await state(p);
    assert.deepEqual(
      [s.phase, s.q.who, Math.abs(s.timer.left - left) < 0.05, s.timer.run],
      ["answer", "p2", true, false]
    );
    // Falsch, dann rückgängig, dann richtig
    await p.keyboard.press("x");
    assert.equal((await state(p)).players[1].score, -50);
    assert.equal((await state(p)).phase, "play");
    await p.keyboard.press("2");
    assert.equal((await state(p)).phase, "play", "nach falscher Antwort gesperrt");
    await p.keyboard.press("z");
    s = await state(p);
    assert.deepEqual([s.players[1].score, s.phase], [0, "answer"]);
    await p.keyboard.press("b");
    assert.equal((await state(p)).players[1].score, 150);
    // Weitere Tasten wirken auch im Leinwandfenster
    await p.waitForFunction(() => MM.app.connected);
    await st.keyboard.press("Enter");
    await p.waitForFunction(() => MM.app.session.state.phase === "ready");
    // Zweites Moderationsfenster übernimmt, das erste hält still
    const p2 = await t.c.newPage();
    await p2.goto(p.url());
    await p2.waitForSelector(".passive");
    await p2.click('[data-do="takeover"]');
    await p2.waitForSelector(".desk2");
    await p.waitForSelector(".passive");
    assert.equal((await state(p2)).players[1].score, 150);
    await p2.close();
    await p.reload();
    // Fehlt beim Fortsetzen eine Datei, springt ein Reservesong ein
    await p.waitForSelector(".mm");
    const gone = await p.evaluate(() => {
      const g = MM.app.saved().state,
        id = g.rounds[0].items[g.qi + 1].s;
      delete MM.store.library.data.files[id];
      MM.store.library.changed();
      return id;
    });
    await nav(p, "resume");
    s = await state(p);
    assert.ok(!MM.engine.planIds(s).includes(gone) || !s.spare.length, "Ersatz für fehlende Datei");
    // Neues Spiel fragt nach, bevor es das alte verwirft
    await p.click('[data-do="quit"]');
    await p.click('dialog.ask button[value="yes"]');
    await nav(p, "setup");
    await p.click('[data-do="start"]');
    await p.click('dialog.ask button[value="no"]');
    assert.ok(await p.evaluate(() => !!MM.app.saved()));
    await t.close();
  },
  // Finale: eine gemeinsame Uhr, Pause, Überspringen, Rückkehr, Sieben-Songs-Bonus, Zeitablauf, Entscheidungsfrage
  async finale() {
    const t = await open(),
      p = t.page;
    const st = await start(p, {
      names: NAMES.slice(0, 3),
      fit: true,
      rounds: {
        buzz: { on: true, n: 1 },
        category: { on: false },
        seconds: { on: false },
        challenge: { on: false },
        final: { on: true, k: 2, time: 30 },
      },
    });
    const phase = (x) =>
        p.waitForFunction((x) => MM.app.session.state.phase === x, x, { timeout: 9000 }),
      press = (k) => p.keyboard.press(k);
    await press("Enter");
    await press("Enter");
    await press(" ");
    await phase("play");
    await press("1");
    await press("r");
    await press("Enter");
    await phase("standings");
    await press("Enter");
    // Zwei Personen mit 0 Punkten kämpfen um den zweiten Finalplatz
    assert.equal((await state(p)).q.kind, "tie");
    await st.waitForFunction(() => document.body.innerText.includes("Gleichstand"));
    await press(" ");
    await phase("play");
    await press("1");
    assert.equal((await state(p)).phase, "play", "Unbeteiligte dürfen nicht antworten");
    await press("3");
    await press("r");
    await press("Enter");
    await phase("finalists");
    let s = await state(p);
    assert.deepEqual(s.fin.order, ["p3", "p1"]);
    await press("Enter");
    await phase("fready");
    await press(" ");
    await phase("frun");
    const t0 = Date.now();
    await press("r");
    await press("s");
    await press("r");
    s = await state(p);
    assert.deepEqual(
      s.fin.runs[0].slots.slice(0, 3).map((x) => x.st),
      ["ok", "skip", "ok"]
    );
    // Kein hörbares Loch zwischen den Songs: Der nächste startet innerhalb eines Augenblicks
    assert.equal(
      await p.evaluate(() => {
        const c = MM.audio.playing;
        return c && c.id === MM.app.session.state.music.s;
      }),
      true
    );
    await press("t");
    const a = await p.evaluate(() => MM.engine.timeLeft(MM.app.session.state.timer, Date.now()));
    await sleep(900);
    const b = await p.evaluate(() => MM.engine.timeLeft(MM.app.session.state.timer, Date.now()));
    assert.equal(a, b, "Uhr angehalten");
    assert.ok(Math.abs(30 - a - (Date.now() - t0 - 900) / 1000) < 0.6, "Uhr läuft in Echtzeit");
    await press("t");
    for (let i = 0; i < 4; i++) await press("r");
    s = await state(p);
    assert.equal(s.fin.runs[0].cur, 1, "zurück zum übersprungenen Song");
    await press("r");
    await phase("fdone");
    s = await state(p);
    assert.equal(s.players[2].score, 1200, "7 × 100 + 500");
    await press("Enter");
    await phase("fready");
    await press(" ");
    await phase("frun");
    await press("r");
    // Uhr ablaufen lassen
    await p.evaluate(() => MM.app.dispatch({ t: "timer", op: "add", d: -27 }));
    await phase("fdone");
    await press("r"); // letzte Antwort zählt noch
    assert.equal((await state(p)).players[0].score, 300);
    for (const x of ["winner", "awards", "stats"]) {
      await press("Enter");
      await phase(x);
      await verify(p, st, "#app");
    }
    assert.match(await st.innerText("#app"), /1200/);
    await t.close();
  },
  // Zehn lange Namen, 1080p und 4K: nichts läuft über, nichts überdeckt sich
  async leinwand() {
    const t = await open(),
      p = t.page,
      names = [
        "Maximilian-Alexan",
        "Wujek Krzysztof W.",
        "Oma Hannelore Sch.",
        "Małgorzata Kowal",
        "Opa Heinz-Dieter",
        "Ciocia Grażynka",
        "Jo",
        "Świętosława Nowa",
        "Familie Brzęczysz",
        "Der Nachbar Uwe",
      ];
    const st = await start(p, {
      names,
      fit: true,
      rounds: {
        buzz: { on: true, n: 1 },
        category: { on: true, n: 1 },
        seconds: { on: true, n: 1 },
        challenge: { on: false },
        final: { on: true, k: 2, time: 30 },
      },
    });
    const test = async (where) => {
      if (process.env.MM_SHOTS)
        await st.screenshot({ path: path.join(process.env.MM_SHOTS, `ten-${where}.png`) });
      for (const [width, height] of [
        [1920, 1080],
        [3840, 2160],
      ]) {
        await st.setViewportSize({ width, height });
        await sleep(150);
        const bad = await st.evaluate(() => {
          const out = [],
            W = innerWidth,
            H = innerHeight;
          for (const e of document.querySelectorAll(
            ".stage .bi, .stage .nm, .stage .tile b, .stage .plate, .stage .gotone, .stage .chip, .stage .face, .stage .row b, .stage td, .stage .stitle, .stage .main"
          )) {
            const r = e.getBoundingClientRect();
            if (r.width && (r.left < -2 || r.right > W + 2 || r.top < -2 || r.bottom > H + 2))
              out.push("außerhalb: " + e.className + " " + e.textContent.slice(0, 40));
            if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).display !== "inline")
              out.push(
                `abgeschnitten: ${e.className} ${e.textContent.slice(0, 40)} ${e.scrollWidth}>${e.clientWidth}`
              );
          }
          const s = document.querySelector(".scene > *"),
            d = document.querySelector(".desks");
          if (s && d)
            for (const e of s.children) {
              const r = e.getBoundingClientRect();
              if (r.height && !e.matches(".shock") && r.bottom > d.getBoundingClientRect().bottom)
                out.push("Szene ragt über die Pulte: " + e.className);
            }
          return out;
        });
        assert.deepEqual(bad, [], `${where} bei ${width} × ${height}`);
      }
      await st.setViewportSize({ width: 1920, height: 1080 });
    };
    const press = (k) => p.keyboard.press(k);
    await sleep(900);
    await test("Titel");
    await press("Enter");
    await sleep(1100);
    await test("Auftakt");
    await press("Enter");
    await press(" ");
    await p.waitForFunction(() => MM.app.session.state.phase === "play"); // Laden dauert unter Last länger
    await sleep(1100);
    await test("Musik");
    await press("8");
    await sleep(1700);
    await test("Antwort");
    await press("b");
    await sleep(3200);
    await test("Auflösung");
    await press("Enter");
    await sleep(2700);
    await test("Zwischenstand");
    await press("Enter");
    await press("Enter");
    await sleep(1700);
    await test("Kategorien");
    for (let i = 0; i < 10; i++) {
      await p.locator(".cats .btn:not(:disabled)").first().click();
      await press(" ");
      await p.waitForFunction(() => MM.app.session.state.phase === "play");
      await press("r");
      await press("Enter");
    }
    await press("Enter");
    await press("Enter");
    for (const [a, b] of [
      ["1", "5"],
      ["2", "5"],
      ["3", "5"],
      ["4", "3"],
      ["5", "7"],
      ["6", "5"],
      ["7", "1"],
      ["8", "2"],
      ["9", "7"],
      ["0", "5"],
    ]) {
      await press(a);
      await press(b);
    }
    await sleep(1200);
    await test("Gebote");
    await press("Enter");
    await sleep(1900);
    await test("Zuschlag");
    await press("a");
    await press("Enter");
    await press("Enter");
    await sleep(1500);
    for (let i = 0; i < 12 && (await state(p)).phase !== "finalists"; i++) {
      const s = await state(p);
      if (s.phase === "ready") {
        await press(" ");
        await sleep(200);
      } else if (s.phase === "play") {
        const id = await p.evaluate(() => MM.engine.openPlayers(MM.app.session.state)[0]);
        await p.evaluate((id) => MM.app.act.press(id), id);
        await press("r");
      } else await press("Enter");
    }
    await sleep(2300);
    await test("Finalisten");
    await press("Enter");
    await sleep(1100);
    await test("Finale bereit");
    await press(" ");
    await sleep(600);
    for (let i = 0; i < 7; i++) await press("r");
    await sleep(1100);
    await test("Finale fertig");
    await press("Enter");
    await press(" ");
    await p.waitForFunction(() => MM.app.session.state.phase === "frun");
    for (let i = 0; i < 7; i++) await press("x");
    await press("Enter");
    await sleep(3500);
    await test("Siegerehrung");
    await press("Enter");
    await sleep(3600);
    await test("Auszeichnungen");
    await press("Enter");
    await sleep(1800);
    await test("Bilanz");
    await t.close();
  },
};

const names = process.argv.slice(2);
if (names.length === 1 && T[names[0]]) {
  const out = [],
    at = Date.now();
  await T[names[0]]((x) => out.push(x));
  console.log(
    `ok   ${names[0]} (${((Date.now() - at) / 1000).toFixed(0)} s)${out.length ? " · " + out.join(" · ") : ""}`
  );
} else {
  const todo = names.length
    ? names
    : Object.keys(T).sort((a, b) => /import|10|leinwand/.test(b) - /import|10|leinwand/.test(a));
  let failed = 0;
  const work = async () => {
    for (let n; (n = todo.shift());)
      await new Promise((ok) => {
        const c = spawn(process.execPath, [fileURLToPath(import.meta.url), n], {
          stdio: ["ignore", "pipe", "pipe"],
        });
        let log = "";
        const kill = setTimeout(() => c.kill("SIGKILL"), 240000);
        c.stdout.on("data", (d) => (log += d));
        c.stderr.on("data", (d) => (log += d));
        c.on("close", (code) => {
          clearTimeout(kill);
          if (code) {
            failed++;
            console.log("FEHLER " + n);
          }
          console.log(log.trim());
          ok();
        });
      });
  };
  await Promise.all([work(), work(), work()]);
  console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : "Alle Browserprüfungen bestanden");
  process.exitCode = failed ? 1 : 0;
}
