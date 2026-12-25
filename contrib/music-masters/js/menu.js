/* Hauptmenü, Spielvorbereitung, Regeln, Einstellungen, Bestenliste. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const ST = MM.store,
    L = ST.library,
    C = MM.catalog,
    E = MM.engine,
    { esc } = MM.text,
    { icon } = MM.icons,
    { T, H, btn, seg, cap, keyName, genre, decName, langSeg, hostSeg, slider } = MM.host;
  const set = ST.settings,
    act = (MM.act = MM.act || {}),
    on = (MM.on = MM.on || {});
  const render = () => MM.app.render();

  // ---- Vorbereitung --------------------------------------------------------------------
  const PRESETS = {
    short: (r) => {
      r.buzz.n = 6;
      r.category.n = 1;
      r.seconds.n = 3;
      r.challenge.n = 1;
      r.challenge.blitz = 4;
      Object.assign(r.challenge.formats, {
        artist: true,
        title: false,
        decade: true,
        year: false,
        film: true,
        duel: false,
        blitz: true,
      });
      r.final.k = 2;
    },
    standard: (r) => {
      r.buzz.n = 10;
      r.category.n = 1;
      r.seconds.n = 5;
      r.challenge.n = 2;
      r.challenge.blitz = 5;
      for (const f of E.FORMATS) r.challenge.formats[f] = true;
      r.final.k = 3;
    },
    long: (r) => {
      r.buzz.n = 15;
      r.category.n = 2;
      r.seconds.n = 8;
      r.challenge.n = 3;
      r.challenge.blitz = 8;
      for (const f of E.FORMATS) r.challenge.formats[f] = true;
      r.final.k = 3;
    },
  };
  let su = null,
    plan = null,
    planKey = "";
  const ownReady = () => L.playable().filter((s) => !s.demo).length;
  function freshPlayer(list) {
    const used = list.map((p) => p.color),
      n = list.length + 1;
    return {
      name: T("s.player", { n }),
      color: E.COLORS.find((c) => !used.includes(c)) || E.COLORS[n % 10],
      lang: "de",
    };
  }
  function setup() {
    if (su) return su;
    const old = set.setup,
      cfg = E.defaults();
    if (old && old.cfg) {
      // Gespeicherte Angaben übernehmen, neue Felder aus den Vorgaben ergänzen
      const o = old.cfg,
        r = cfg.rounds;
      Object.assign(cfg, o, { mix: Object.assign(cfg.mix, o.mix), rounds: r });
      for (const k in r)
        Object.assign(
          r[k],
          o.rounds[k],
          k === "challenge" ? { formats: Object.assign(r[k].formats, o.rounds[k].formats) } : {}
        );
      su = { cfg, players: old.players.map((p) => Object.assign({}, p)), preset: old.preset || "" };
    } else {
      cfg.demo = ownReady() < 120;
      const players = [];
      for (let i = 0; i < 6; i++) players.push(freshPlayer(players));
      su = { cfg, players, preset: "standard" };
      // Erster Start: Die Show passt sich der vorhandenen Musik an
      if (E.plan(cfg, 6, L.playable(), {}, 1).error) {
        const c = E.fit(cfg, 6, L.playable(), {}, 1);
        if (c) {
          su.cfg = c;
          su.preset = "";
        }
      }
    }
    return su;
  }
  function keep(preset) {
    if (preset !== undefined) su.preset = preset;
    set.setup = su;
    ST.saveSettings();
  }
  function check() {
    const key = JSON.stringify([su.cfg, su.players.length, L.playable().length]);
    if (key !== planKey) {
      planKey = key;
      plan = E.activeRounds(su.cfg).length
        ? E.plan(su.cfg, su.players.length, L.playable(), ST.history.get(), 1)
        : { error: "songs", have: 0, need: { total: 0 } };
    }
    return plan;
  }
  function nameError() {
    const n = su.players.map((p) => p.name.trim().toLowerCase());
    return su.players.length < 2
      ? "s.min"
      : n.some((x) => !x) || new Set(n).size < n.length
        ? "s.dup"
        : "";
  }
  const minutes = (cfg, n) => {
    const r = cfg.rounds,
      d = E.need(cfg, n);
    return Math.max(
      5,
      Math.round(
        (5 +
          d.buzz * 0.9 +
          (r.category.on ? n * r.category.n * 1.1 : 0) +
          d.seconds * 1.3 +
          d.challenge * 0.8 +
          (d.final / 7) * 2) /
          5
      ) * 5
    );
  };
  const step = (path, v, min, max, label) =>
    `<div class="stepper"><span>${label}</span><button type="button" data-do="step" data-x='${JSON.stringify([path, -1, min, max])}' ${v <= min ? "disabled" : ""} aria-label="−">−</button><b>${v}</b><button type="button" data-do="step" data-x='${JSON.stringify([path, 1, min, max])}' ${v >= max ? "disabled" : ""} aria-label="+">+</button></div>`;
  const tog = (path, v, label) =>
    `<label class="chipbox"><input type="checkbox" data-on="cfgTog" data-x="${path}" ${v ? "checked" : ""}><span>${label}</span></label>`;
  function setupPage() {
    const { cfg, players } = setup(),
      r = cfg.rounds,
      p = check(),
      err = nameError(),
      nd = E.need(cfg, players.length),
      have = L.playable().filter((s) => C.allowed(s, cfg)).length,
      ch = r.challenge;
    const why = p.error
      ? p.error === "format"
        ? T("s.fewformat", { f: T("f." + p.format) })
        : p.error === "categories"
          ? T("s.fewcats")
          : T("s.few")
      : T("s.enough");
    const round = (k, body) =>
      `<div class="rnd ${r[k].on ? "" : "offr"}"><label class="switch"><input type="checkbox" data-on="cfgTog" data-x="rounds.${k}.on" ${r[k].on ? "checked" : ""}><i></i><b>${H("rs." + k)}</b></label><div class="rbody">${r[k].on ? body : ""}</div></div>`;
    return `<div class="setup"><section class="card players"><div class="hrow between"><h2>${H("s.players")}</h2>${btn(H("s.shuffle"), "shuffle", {})}</div>
      <ol>${players
        .map(
          (
            x,
            i
          ) => `<li data-k="pl${i}" style="--c:${esc(x.color)}"><i class="nr">${i + 1}</i><input type="color" value="${esc(x.color)}" data-on="plColor" data-x="${i}" aria-label="${H("s.color")} ${i + 1}"><input class="nm" maxlength="18" value="${esc(x.name)}" data-on="plName" data-x="${i}" aria-label="${H("s.name")} ${i + 1}" autocomplete="off" spellcheck="false">
        <button type="button" class="lng" data-do="plLang" data-x="${i}" title="${H("s.lang")}">${x.lang === "pl" ? "🇵🇱 PL" : "🇩🇪 DE"}</button><button type="button" class="mv" data-do="plMove" data-x="[${i},-1]" ${i ? "" : "disabled"} aria-label="${H("s.up")}">↑</button><button type="button" class="mv" data-do="plMove" data-x="[${i},1]" ${i < players.length - 1 ? "" : "disabled"} aria-label="${H("s.down")}">↓</button><button type="button" class="mv del" data-do="plDel" data-x="${i}" ${players.length > 2 ? "" : "disabled"} aria-label="${H("del")}">✕</button></li>`
        )
        .join("")}</ol>
      ${players.length < 10 ? btn(H("s.add"), "plAdd", {}) : ""}${err ? `<p class="warn">${H(err)}</p>` : ""}
      ${
        ST.embedded
          ? ""
          : `<h3>${H("s.mode")}</h3>${seg(
              "s.mode",
              [
                ["two", H("s.two"), "mode"],
                ["one", H("s.one"), "mode"],
              ],
              set.mode,
              "stack"
            )}`
      }</section>
      <section class="card"><div class="hrow between"><h2>${H("s.rounds")}</h2><span class="dim">${H("s.minutes", { n: minutes(cfg, players.length) })}</span></div>${seg(
        "s.preset",
        ["short", "standard", "long"].map((k) => [k, H("s." + k), "preset"]),
        su.preset
      )}
        ${round("buzz", step("rounds.buzz.n", r.buzz.n, 1, 30, H("s.songs")))}${round("category", step("rounds.category.n", r.category.n, 1, 4, H("s.picks")))}${round("seconds", step("rounds.seconds.n", r.seconds.n, 1, 15, H("s.songs")))}
        ${round("challenge", `${step("rounds.challenge.n", ch.n, 1, 6, H("s.performat"))}${ch.formats.blitz ? step("rounds.challenge.blitz", ch.blitz, 3, 15, H("f.blitz")) : ""}<div class="hchips">${E.FORMATS.map((f) => tog("rounds.challenge.formats." + f, ch.formats[f], H("f." + f))).join("")}</div>`)}
        ${round(
          "final",
          `${step("rounds.final.k", r.final.k, 1, 5, H("s.finalk"))}<div class="stepper"><span>${H("s.finaltime")}</span>${seg(
            "s.finaltime",
            [30, 45, 60].map((x) => [x, x + " s", "finalTime"]),
            r.final.time
          )}</div>`
        )}</section>
      <section class="card"><h2>${H("s.music")}</h2><div class="mix"><h3>${H("s.mix")}</h3><div class="mixbar">${["int", "de", "pl"].map((k) => `<i class="m-${k}" style="flex-grow:${cfg.mix[k]}"></i>`).join("")}</div>${["int", "de", "pl"].map((k) => `<label class="vol"><span>${H("s." + k)}</span><input type="range" min="0" max="100" step="5" value="${cfg.mix[k]}" data-on="mix" data-x="${k}"><b>${cfg.mix[k]} %</b></label>`).join("")}</div>
        <h3>${H("s.decades")}</h3><div class="hchips">${C.DECADES.map((d) => tog("decades." + d, cfg.decades.includes(d), esc(decName(d)))).join("")}</div>
        <h3>${H("s.genres")}</h3><div class="hchips">${Object.keys(C.GENRES)
          .map((g) => tog("genres." + g, cfg.genres.includes(g), esc(genre(g))))
          .join("")}</div>
        <h3>${H("s.diff")}</h3>${seg(
          "s.diff",
          ["easy", "normal", "hard"].map((d) => [d, H("s." + d), "diff"]),
          cfg.diff,
          "stack"
        )}
        <div class="pair2">${step("clip", cfg.clip, 3, 15, H("s.clip") + " (s)")}${step("answer", cfg.answer, 3, 20, H("s.answer") + " (s)")}</div>
        <label class="check"><input type="checkbox" data-on="cfgTog" data-x="demo" ${cfg.demo ? "checked" : ""}> <span>${H("s.demo")}</span></label><label class="check"><input type="checkbox" data-on="cfgTog" data-x="after" ${cfg.after ? "checked" : ""}> <span>${H("s.after")}</span></label></section></div>
      <footer class="startbar"><div class="${p.error ? "warn" : "fine"}"><b>${esc(why)}</b><span>${H("s.need", { n: nd.total, m: have })}</span></div>${p.error ? btn(H("s.fit"), "fit", { cls: "ok" }) + btn(H("m.library"), "nav", { x: "library" }) : ""}${set.mode === "two" && !ST.embedded ? btn(H(MM.app.connected ? "h.connected" : "s.stage"), "openStage", { on: MM.app.connected }) : ""}${btn(H("s.start"), "start", { cls: "go big", off: !!p.error || !!err })}</footer>`;
  }
  const at = (path) => {
    const k = path.split("."),
      last = k.pop();
    return [k.reduce((o, x) => o[x], su.cfg), last];
  };

  // ---- Hauptmenü --------------------------------------------------------------------------
  function mainMenu() {
    const g = MM.app.saved(),
      n = L.playable().length,
      items = [
        ["new", "note", "setup"],
        ["resume", "vinyl", "resume"],
        ["library", "disco", "library"],
        ["rules", "target", "rules"],
        ["settings", "wave", "settings"],
        ["board", "crown", "board"],
      ];
    if (set.games.home) items.push(["games", "star", "games"]);
    return `<nav class="mm" aria-label="Music Masters">${items.map(([k, ic, go], i) => `<button type="button" class="mi" data-do="nav" data-x='"${go}"' style="--i:${i}" ${k === "resume" && !g ? "disabled" : ""} ${(k === "resume" && g) || (k === "new" && !g) ? "data-main" : ""}>${icon(ic)}<span><b>${H("m." + k)}</b>${k === "resume" ? `<small>${g ? H("m.saved", { p: g.state.players.map((p) => p.name).join(", "), t: new Date(g.at).toLocaleString(set.host, { dateStyle: "short", timeStyle: "short" }) }) : H("m.none")}</small>` : k === "library" ? `<small>${H("m.ready", { n, m: L.songs().length })}</small>` : ""}</span></button>`).join("")}</nav>
      <div class="mlang">${hostSeg()}<button type="button" class="btn" data-do="mute">${set.muted ? "🔇" : "🔊"}</button><button type="button" class="btn" data-do="full"><span>${H("h.fullscreen")}</span></button></div>`;
  }

  // ---- Regeln --------------------------------------------------------------------------------
  function rules() {
    const P = E.PTS,
      pt = (l, v) => `<span class="pt"><b>${v}</b> ${H(l)}</span>`;
    const box = (k, i, pts) =>
      `<section class="card rule">${icon(MM.stage.R_ICON[k])}<div><h2>${i}. ${H("r." + k)}</h2><p>${H(`how.${k}1`, { n: 30 })} ${H(`how.${k}2`)} ${H("ru." + k)}</p><p class="pts">${pts}</p></div></section>`;
    return `<div class="rules">${box("buzz", 1, pt("p.title", "+100") + pt("p.artist", "+50") + pt("p.wrong", "−50"))}${box("category", 2, pt("p.solo", "+150") + pt("p.steal", "+100"))}${box("seconds", 3, E.BIDS.map((b) => `<span class="pt"><b>+${P.bid[b]}</b> ${b} s</span>`).join(""))}
      ${box("challenge", 4, "")}<section class="card rule fl"><ul>${E.FORMATS.map((f) => `<li>${icon(MM.stage.FMT_ICON[f])}<div><b>${H("f." + f)}</b><span>${H("fx." + f, { n: 5 })}</span></div><em>+${f === "duel" ? P.duel : f === "blitz" ? P.blitz : P.challenge}</em></li>`).join("")}</ul></section>${box("final", 5, pt("p.song", "+100") + pt("p.all7", "+500"))}
      <section class="card rule">${icon("star")}<div><h2>${H("ru.tiehead")}</h2><p>${H("ru.tie")}</p></div></section></div>`;
  }

  // ---- Einstellungen ---------------------------------------------------------------------------
  let capture = null;
  function settingsPage() {
    const hist = Object.keys(ST.history.get()).length;
    return `<div class="setts"><section class="card"><h2>${H("o.display")}</h2><h3>${H("lang.stage")}</h3>${langSeg()}<p class="dim">${H("o.autohint")}</p><h3>${H("lang.host")}</h3>${hostSeg()}
        ${
          ST.embedded
            ? ""
            : `<h3>${H("s.mode")}</h3>${seg(
                "s.mode",
                [
                  ["two", H("s.two"), "mode"],
                  ["one", H("s.one"), "mode"],
                ],
                set.mode,
                "stack"
              )}`
        }<label class="check"><input type="checkbox" data-on="calm" ${set.calm ? "checked" : ""}> <span>${H("o.calm")}</span></label></section>
      <section class="card"><h2>${H("o.sound")}</h2>${slider("vMusic", "h.vmusic")}${slider("vSfx", "h.vsfx")}${slider("vBed", "h.vbed")}<h3>${H("o.test")}</h3><div class="hrow wrap">${["round", "buzz", "pick", "right", "wrong", "gain", "loss", "bidwin", "timeout", "finalIntro", "winner"].map((x) => btn(H("snd." + x), "testSound", { x })).join("")}</div></section>
      <section class="card"><h2>${H("o.keys")}</h2><p class="dim">${H("o.keyhint")}</p><ul class="keys">${Object.keys(
        ST.KEYS
      )
        .map(
          (k) =>
            `<li><span>${H("k." + k)}</span><button type="button" class="keyb ${capture === k ? "wait" : ""}" data-do="setKey" data-x='"${k}"'>${capture === k ? "…" : esc(keyName(set.keys[k]))}</button></li>`
        )
        .join(
          ""
        )}<li><span>${H("k.digits")}</span><kbd>1–9, 0</kbd></li></ul>${btn(H("o.keyreset"), "keyReset", {})}</section>
      <section class="card"><h2>${H("o.history")}</h2><p>${H("o.historyn", { n: hist })}</p>${btn(H("o.historydel"), "historyDel", { off: !hist })}<h2>${H("m.games")}</h2><label class="fld"><span>${H("o.home")}</span><input value="${esc(set.games.home || "")}" data-on="gamesHome" placeholder="../gameshow/index.html"></label></section></div>`;
  }
  function boardPage() {
    const rows = ST.board.get();
    return rows.length
      ? `<section class="card"><table class="lb"><thead><tr><th></th><th>${H("s.name")}</th><th>${H("b.score")}</th><th>${H("known")}</th><th>${H("b.date")}</th></tr></thead><tbody>${rows.map((r, i) => `<tr style="--c:${esc(r.color)}"><td>${i + 1}</td><td><b>${esc(r.name)}</b></td><td class="num">${r.score}</td><td>${r.ok} / ${r.n}</td><td>${new Date(r.at).toLocaleDateString(set.host)}</td></tr>`).join("")}</tbody></table></section><div class="hrow">${btn(H("b.clear"), "boardClear", { cls: "bad" })}</div>`
      : `<section class="card emptyb">${icon("crown")}<p>${H("b.empty")}</p></section>`;
  }

  Object.assign(act, {
    shuffle() {
      su.players = E.shuffle(su.players, Math.random);
      keep();
      render();
    },
    plAdd() {
      su.players.push(freshPlayer(su.players));
      keep();
      render();
    },
    plDel(i) {
      if (su.players.length > 2) su.players.splice(i, 1);
      keep();
      render();
    },
    plMove([i, d]) {
      const p = su.players;
      [p[i], p[i + d]] = [p[i + d], p[i]];
      keep();
      render();
    },
    plLang(i) {
      su.players[i].lang = su.players[i].lang === "pl" ? "de" : "pl";
      keep();
      render();
    },
    step([path, d, min, max]) {
      const [o, k] = at(path);
      o[k] = Math.max(min, Math.min(max, o[k] + d));
      keep(path.startsWith("rounds") ? "" : undefined);
      render();
    },
    preset(k) {
      for (const r in su.cfg.rounds) su.cfg.rounds[r].on = true;
      PRESETS[k](su.cfg.rounds);
      keep(k);
      render();
    },
    finalTime(v) {
      su.cfg.rounds.final.time = v;
      keep();
      render();
    },
    diff(v) {
      su.cfg.diff = v;
      keep();
      render();
    },
    fit() {
      const c = E.fit(su.cfg, su.players.length, L.playable(), ST.history.get(), 1);
      if (!c) return void MM.app.toast(T("m.nomusic"));
      su.cfg = c;
      keep("");
      MM.app.toast(T("s.fitted"));
      render();
    },
    async start() {
      if (check().error || nameError()) return;
      if (MM.app.saved() && !(await MM.app.ask(T("s.overwrite"), T("m.new")))) return;
      const seed = (Math.random() * 4294967296) >>> 0;
      let st = E.create({
        cfg: su.cfg,
        players: su.players.map((p) => Object.assign({}, p, { name: p.name.trim() })),
        songs: L.playable(),
        history: ST.history.get(),
        seed,
        now: Date.now(),
      });
      // Knapper Bestand: Ein anderer Startwert geht eventuell doch auf
      for (let i = 1; st.error && i < 12; i++)
        st = E.create({
          cfg: su.cfg,
          players: su.players,
          songs: L.playable(),
          history: ST.history.get(),
          seed: seed + i,
          now: Date.now(),
        });
      if (st.error) return void MM.app.toast(T("s.few"));
      MM.app.begin(st);
    },
    testSound(k) {
      MM.audio.unlock();
      MM.sound.play(k, { d: 100, v: 1, ok: true });
    },
    setKey(k) {
      capture = k;
      render();
    },
    keyReset() {
      set.keys = Object.assign({}, ST.KEYS);
      ST.saveSettings();
      render();
    },
    async historyDel() {
      if (await MM.app.ask(T("o.historyask"), T("o.historydel"))) {
        ST.history.reset();
        render();
      }
    },
    async boardClear() {
      if (await MM.app.ask(T("b.clearask"), T("del"))) {
        ST.board.clear();
        render();
      }
    },
  });
  Object.assign(on, {
    plName(v, i) {
      su.players[i].name = v.slice(0, 18);
      keep();
      MM.app.renderSoon();
    },
    plColor(v, i) {
      su.players[i].color = v;
      keep();
      MM.app.renderSoon();
    },
    mix(v, k) {
      // Die beiden anderen Anteile gleichen sich im bisherigen Verhältnis an, zusammen immer 100 %
      const m = su.cfg.mix,
        rest = ["int", "de", "pl"].filter((x) => x !== k),
        sum = rest.reduce((a, x) => a + m[x], 0),
        left = 100 - +v;
      m[k] = +v;
      const first = sum ? Math.round((left * m[rest[0]]) / sum / 5) * 5 : Math.round(left / 10) * 5;
      m[rest[0]] = Math.min(left, first);
      m[rest[1]] = left - m[rest[0]];
      keep();
      MM.app.renderSoon();
    },
    cfgTog(_, path, el) {
      const [head, key] = path.split(".");
      if (head === "decades" || head === "genres") {
        const v = head === "decades" ? +key : key,
          l = su.cfg[head];
        su.cfg[head] = el.checked ? l.concat(v) : l.filter((x) => x !== v);
        keep();
      } else {
        const [o, k] = at(path);
        o[k] = el.checked;
        keep(head === "rounds" ? "" : undefined);
      }
      render();
    },
    calm(_, x, el) {
      set.calm = el.checked;
      ST.saveSettings();
      render();
    },
    gamesHome(v) {
      set.games.home = v.trim();
      ST.saveSettings();
    },
  });
  // Neue Tastenbelegung; Ziffern bleiben den Spielern vorbehalten
  function captureKey(e) {
    if (!capture) return false;
    e.preventDefault();
    const k = e.key.toLowerCase(),
      used = Object.keys(set.keys).find((x) => set.keys[x] === k && x !== capture);
    if (["shift", "control", "alt", "meta", "tab", "altgraph"].includes(k)) return true;
    if (k !== "escape") {
      if (used || /^\d$/.test(k)) {
        MM.app.toast(T("o.keytaken", { a: used ? T("k." + used) : T("k.digits") }));
        return true;
      }
      set.keys[capture] = k;
      ST.saveSettings();
    }
    capture = null;
    render();
    return true;
  }
  MM.menu = {
    mainMenu,
    setupPage,
    rules,
    settingsPage,
    boardPage,
    captureKey,
    resetSetup() {
      su = null;
    },
  };
})();
