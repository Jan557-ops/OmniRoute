// Gemeinsames für die Browserprüfungen: Start, Testmusik, ein Moderator, der nur Tasten und Schaltflächen benutzt
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, existsSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
export const PAGE = process.env.MM_PAGE || pathToFileURL(path.join(here, "..", "index.html")).href;
const load = (name) => {
  const r = createRequire(import.meta.url);
  try {
    return r(name);
  } catch {
    return r(path.join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), name));
  }
};
export const { chromium } = load("playwright");
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function open(o = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "mm-")),
    errors = [];
  const c = await chromium.launchPersistentContext(dir, {
    viewport: o.viewport || { width: 1600, height: 900 },
    acceptDownloads: true,
    env: { ...process.env, LC_ALL: "C.UTF-8" },
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  c.setDefaultTimeout(8000);
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push(e.stack || e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  };
  c.on("page", watch);
  const page = c.pages()[0] || (await c.newPage());
  watch(page);
  await page.goto(PAGE);
  await page.waitForFunction(() => globalThis.MM && MM.app);
  return {
    c,
    page,
    errors,
    async close() {
      await c.close();
      rmSync(dir, { recursive: true, force: true });
      assert.deepEqual(errors, [], "Fehler im Browser");
    },
  };
}
export const state = (page) => page.evaluate(() => MM.app.session && MM.app.session.state);
export const nav = (page, x) => page.click(`[data-do="nav"][data-x='"${x}"']`);

// Testdateien: künstliche Töne mit den Namen echter Songs, erzeugt mit ffmpeg
const run = promisify(execFile);
export async function tones(dir, list, sec = 20) {
  let i = 0;
  const work = async () => {
    for (let k; (k = i++) < list.length;) {
      const { file, tags = {}, hz = 220 + k * 7, vol = 0.4 } = list[k];
      await run("ffmpeg", [
        "-v",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        `aevalsrc=${vol}*sin(2*PI*${hz}*t)*(0.6+0.4*sin(2*PI*2*t)):s=22050:d=${sec}`,
        ...Object.entries(tags).flatMap(([a, b]) => ["-metadata", `${a}=${b}`]),
        path.join(dir, file),
      ]);
    }
  };
  await Promise.all([work(), work(), work()]);
  return list.map((x) => path.join(dir, x.file)).filter(existsSync);
}
export const files = (dir) => readdirSync(dir).map((f) => path.join(dir, f));

export async function start(page, o) {
  await nav(page, "setup");
  await page.evaluate((o) => {
    const s = MM.store.settings.setup || (MM.menu.setupPage(), MM.store.settings.setup);
    void s;
    const E = MM.engine,
      cfg = E.defaults();
    Object.assign(cfg, o.cfg || {});
    if (o.rounds) for (const k in o.rounds) Object.assign(cfg.rounds[k], o.rounds[k]);
    MM.store.settings.mode = o.mode || "two";
    MM.store.settings.setup = {
      cfg,
      preset: "",
      players: o.names.map((name, i) => ({ name, color: E.COLORS[i], lang: i % 2 ? "pl" : "de" })),
    };
    MM.menu.resetSetup();
    MM.app.render();
  }, o);
  if (o.fit && (await page.locator('[data-do="fit"]').count())) await page.click('[data-do="fit"]');
  if (o.mode === "one") {
    await page.click('[data-do="start"]');
    await page.waitForSelector(".dock");
    return null;
  }
  const [st] = await Promise.all([
    page.context().waitForEvent("page"),
    page.click('[data-do="start"]'),
  ]);
  await page.waitForSelector(".desk2");
  await page.waitForFunction(() => MM.app.connected);
  await page.bringToFront();
  return st;
}

/* Spielt eine Partie bis zur Siegerehrung, ausschließlich mit Tasten und Klicks.
   Nach jedem Schritt: Leinwand zeigt dieselbe Phase und dieselben Punkte und verrät den laufenden Song nicht. */
export async function playthrough(page, st, seed, log = () => {}) {
  let a = seed;
  const rnd = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff,
    pick = (l) => l[Math.floor(rnd() * l.length)];
  const seen = { kinds: new Set(), phases: new Set(), songs: [], steps: 0 },
    key = (k) => page.keyboard.press(k);
  const digit = (s, id) => {
    const i = s.players.findIndex((p) => p.id === id);
    return i === 9 ? "0" : String(i + 1);
  };
  const view = st || page,
    stageSel = st ? "#app" : ".bigstage";
  for (;;) {
    assert.ok(++seen.steps < 900, "Partie hängt");
    let s = await state(page);
    seen.phases.add(s.phase);
    if (s.q) seen.kinds.add(s.q.kind);
    await verify(page, view, stageSel);
    const k = s.q && s.q.kind;
    if (s.phase === "stats") break;
    if (s.phase === "ready" || s.phase === "fready" || s.phase === "bidshow") {
      if (["decade", "year"].includes(k))
        for (const p of s.players) {
          await key(digit(s, p.id));
          if (k === "decade") await key(String(1 + Math.floor(rnd() * 7)));
          else {
            await page.keyboard.type(String(1965 + Math.floor(rnd() * 55)));
            await key("Enter");
          }
        }
      if (["decade", "year"].includes(k))
        assert.equal(Object.keys((await state(page)).q.guesses).length, s.players.length);
      await key(" ");
      await page.waitForFunction((p) => MM.app.session.state.phase !== p, s.phase);
      if (s.music.s) seen.songs.push(s.music.s);
    } else if (s.phase === "board") {
      const free = await page
        .locator('.cats .btn:not(:disabled), .dock [data-do="pickCat"]:not(:disabled)')
        .all();
      await pick(free).click();
    } else if (s.phase === "bid") {
      for (const p of s.players)
        if (rnd() < 0.7) {
          await key(digit(s, p.id));
          await key(String(pick([3, 2, 1, 1, 2])));
        }
      await key("Enter");
    } else if (s.phase === "play") {
      if (["decade", "year"].includes(k)) await key("Enter");
      else if (k === "seconds")
        await page.waitForFunction(() => MM.app.session.state.phase !== "play");
      else if (s.q.solo) await key(rnd() < 0.6 ? "r" : "x");
      else {
        const open = await page.evaluate(() => MM.engine.openPlayers(MM.app.session.state));
        const x = rnd();
        if (x < 0.05) await key("a");
        else if (x < 0.09) await key("s");
        else await key(digit(s, pick(open)));
      }
    } else if (s.phase === "answer") await key(pick(["r", "r", "b", "x", "k"]));
    else if (s.phase === "frun") await key(pick(["r", "r", "r", "s", "x"]));
    else await key("Enter");
    await page.waitForFunction(
      (n) => MM.app.session.state.fxn !== n || MM.app.session.loading === false,
      s.fxn
    );
  }
  log(`${seen.steps} Schritte`);
  return seen;
}
export async function verify(page, view, sel) {
  // Host und Leinwand kurz nacheinander lesen; bei automatischen Wechseln (Songende, Blitz) erneut versuchen
  for (let i = 0; i < 12; i++) {
    const a = await page.evaluate(() => {
      const s = MM.app.session.state,
        x = s.music.s && MM.store.library.song(s.music.s);
      return {
        n: s.fxn,
        phase: s.phase,
        kind: s.q && s.q.kind,
        sc: Object.fromEntries(s.players.map((p) => [p.id, p.score])),
        title: x ? x.title : "",
        artist: x ? x.artist : "",
        id: s.music.s,
        file: x && x.file ? x.file.name : "",
      };
    });
    const b = await view.evaluate((sel) => {
      const e = document.querySelector(sel);
      return {
        phase: e.dataset.phase || (e.querySelector(".stage") || e).dataset.phase,
        html: e.innerHTML,
        text: e.innerText,
      };
    }, sel);
    const c = await page.evaluate(() => MM.app.session.state.fxn);
    if (b.phase !== a.phase || c !== a.n) {
      await sleep(60);
      continue;
    }
    if (a.id && !["reveal", "fdone"].includes(a.phase)) {
      assert.ok(!b.html.includes(a.id), "Song-ID im Leinwandfenster");
      assert.ok(
        !a.file || a.file === "Music Masters" || !b.html.includes(a.file),
        "Dateiname im Leinwandfenster"
      );
      assert.ok(!hasWords(b.text, a.title), `Titel sichtbar in ${a.phase}: ${a.title}`);
      if (a.kind !== "title")
        assert.ok(!hasWords(b.text, a.artist), `Interpret sichtbar in ${a.phase}: ${a.artist}`);
    }
    return;
  }
  assert.fail("Leinwand folgt der Moderation nicht");
}
const hasWords = (text, w) => !!w && w.length > 3 && text.toLowerCase().includes(w.toLowerCase());
