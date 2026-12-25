/* Steuerung: Spielsitzung, Speichern, Rückgängig, Tastatur, Fenster-Synchronisation, Seitenwechsel. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  const { engine: E, store: S, sound: A } = HH;
  const { tx } = HH.i18n;
  const UNDO_MAX = 60;

  const app = (HH.app = {
    session: null, // {state, qs, past, display}
    screen: "menu",
    stage: null,
    connected: false,
    passive: false,
    link: null,
  });

  // ---- Sitzung ---------------------------------------------------------------
  function persist() {
    const s = app.session;
    const ok = S.write("game", s || undefined);
    if (!ok && s && !app.warned) {
      app.warned = true;
      toast(tx("h.saveFail", S.settings.host));
    }
  }
  function load() {
    const g = S.read("game", null);
    if (!g || !g.state || g.state.v !== 1 || !g.qs) return null;
    g.past = Array.isArray(g.past) ? g.past : [];
    // Nach dem Laden steht die Uhr, sonst liefe sie während der Unterbrechung ab
    if (g.state.timer && g.state.timer.since != null) g.state.timer = Object.assign({}, g.state.timer, { since: null, left: g.state.phase === "finalRun" ? g.savedLeft || g.state.timer.left : g.state.timer.total });
    g.state.fx = [];
    return g;
  }
  const view = () => (app.session ? E.publicView(app.session.state, app.session.qs) : null);

  function startGame(config, teams, stageLang, display) {
    const all = S.questions.active(), hist = S.history.get();
    const mains = HH.library.pick(all, { n: Math.max(14, (config.rounds || 0) + 4), kind: "main", categories: config.categories, history: hist });
    const finals = HH.library.pick(all, { n: 10, kind: "final", history: hist });
    const qs = {};
    for (const q of mains.concat(finals)) qs[q.id] = q;
    const id = "g" + Date.now().toString(36);
    const state = E.create(config, teams, mains.map((q) => q.id), finals.map((q) => q.id), id);
    state.lang = stageLang || "auto";
    state.fxn = 1;
    app.session = { state, qs, past: [], display };
    claim();
    persist();
    show("game");
    A.playFx([{ type: "intro" }]);
    if (display === "single") HH.menu.printSheet(); // jetzt drucken, bevor das Publikum zusieht
  }

  // Aktionen, die nicht in die Rückgängig-Liste gehören
  const NO_UNDO = new Set(["TIMER_TOGGLE", "TIMER_RESET", "TIMER_EXPIRE", "SET_LANG", "FX", "ADD_QUEUE", "SET_NEXT"]);
  function dispatch(type, args) {
    const g = app.session;
    if (!g || app.passive) return false;
    const now = Date.now(), before = g.state;
    const next = E.reduce(before, Object.assign({ type, now }, args), g.qs);
    if (next === before) return false;
    if (!NO_UNDO.has(type)) {
      g.past.push(before);
      if (g.past.length > UNDO_MAX) g.past.shift();
    }
    g.state = next;
    if (type === "SHOW_QUESTION" || (type === "SWAP_QUESTION" && next.phase === "duel")) S.history.mark([next.qid]);
    if (type === "FINAL_START") g.savedLeft = null;
    if (type === "FINAL_START" && next.final.run === 0) S.history.mark(next.final.qids);
    if (type === "NEXT_ROUND" && next.queue.length < next.round + 3) extendQueue(6);
    after(before);
    return true;
  }
  function after(before) {
    const g = app.session;
    persist();
    render();
    const s = g.state;
    let at = A.playFx(s.fx);
    if (before && before.phase === "play" && s.phase === "play" && E.currentPlayer(before).id !== E.currentPlayer(s).id) A.play("playerSwitch", null, at + 250);
    A.bed(s.phase === "steal" ? "steal" : s.phase === "finalRun" && s.timer && s.timer.since != null ? "final" : null);
  }
  function undo() {
    const g = app.session;
    if (!g || app.passive) return;
    if (!g.past.length) { toast(tx("h.nothingUndo", S.settings.host)); return; }
    const cur = g.state, prev = Object.assign({}, g.past.pop());
    prev.fxn = cur.fxn + 1;
    prev.fx = [{ type: "undo" }];
    prev.lang = cur.lang;
    prev.queue = prev.queue.concat(cur.queue.filter((id) => !prev.queue.includes(id)));
    if (cur.phase === "finalRun" && prev.phase === "finalRun") prev.timer = cur.timer; // die Finaluhr läuft weiter
    else if (prev.timer && prev.timer.since != null) prev.timer = Object.assign({}, prev.timer, { since: null, left: prev.timer.total });
    g.state = prev;
    after(null);
    toast(tx("h.undone", S.settings.host));
  }

  // ---- Fragenvorrat während der Partie ------------------------------------------
  function fresh(kind) {
    const g = app.session, s = g.state;
    const used = kind === "final" ? s.finalQueue.concat(s.final ? s.final.qids : []) : s.queue;
    return HH.library.pick(S.questions.active(), { n: 1, kind, categories: kind === "main" ? s.config.categories : [], history: S.history.get(), exclude: used.concat(g.swapped || []) })[0] || null;
  }
  function extendQueue(n) {
    const g = app.session;
    const more = HH.library.pick(S.questions.active(), { n, kind: "main", categories: g.state.config.categories, history: S.history.get(), exclude: g.state.queue });
    for (const q of more) g.qs[q.id] = q;
    g.state = E.reduce(g.state, { type: "ADD_QUEUE", ids: more.map((q) => q.id) }, g.qs) === g.state ? g.state : Object.assign({}, g.state, { queue: g.state.queue.concat(more.map((q) => q.id)) });
  }
  function swap(type, kind, extra, old) {
    const q = fresh(kind);
    if (!q) { toast(tx("h.noMore", S.settings.host)); return; }
    app.session.qs[q.id] = q;
    app.session.swapped = (app.session.swapped || []).concat(old || []);
    dispatch(type, Object.assign({ id: q.id }, extra));
  }

  // ---- Alles, was Tasten und Knöpfe auslösen können ----------------------------------
  const actions = {
    primary() {
      const g = app.session;
      if (!g) return;
      const a = E.primaryAction(g.state, g.qs);
      if (a === "PLAY") dispatch("CHOOSE", { play: true });
      else if (a) dispatch(a);
      else if (g.state.phase === "finalRun") actions.pass();
    },
    reveal(n) {
      const g = app.session, s = g && g.state;
      if (!s) return;
      if (s.phase === "finalRun") {
        const q = g.qs[s.final.qids[s.final.cur]], a = q.answers[n];
        if (a) finalAnswer({ id: a.id });
        return;
      }
      const q = s.qid && g.qs[s.qid];
      if (q && q.answers[n]) dispatch("REVEAL", { id: q.answers[n].id });
    },
    wrong: () => dispatch("WRONG"),
    timer: () => dispatch("TIMER_TOGGLE"),
    timerReset: () => dispatch("TIMER_RESET"),
    next() {
      const g = app.session;
      if (g && ["opening", "roundEnd"].includes(g.state.phase)) dispatch("NEXT_ROUND");
    },
    undo,
    buzz: (team) => dispatch("BUZZ", { team }),
    pass() {
      const g = app.session;
      if (!g) return;
      if (g.state.phase === "choice") dispatch("CHOOSE", { play: false });
      else if (g.state.phase === "finalRun") dispatch("FINAL_PASS");
    },
    lang(l) {
      const g = app.session;
      if (!g) return;
      const order = ["auto", "de", "pl", "both"];
      dispatch("SET_LANG", { lang: l || order[(order.indexOf(g.state.lang) + 1) % 4] });
    },
    mute() {
      S.settings.muted = !S.settings.muted;
      applySettings();
      toast(tx(S.settings.muted ? "h.muted" : "h.unmuted", S.settings.host));
    },
    full() {
      const d = document;
      if (d.fullscreenElement) d.exitFullscreen();
      else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => {});
    },
    search() {
      const el = document.getElementById("search");
      HH.host.wake(); // eine ausgeblendete Leiste nähme den Fokus nicht an, das Getippte würde als Tasten wirken
      if (el && document.activeElement !== el) { el.focus(); el.select(); } // sonst ginge schon Getipptes verloren
    },
    voidRound: () => dispatch("VOID_ROUND"),
    swapQuestion() { const s = app.session.state; swap("SWAP_QUESTION", "main", null, s.qid); },
    swapNext() { const s = app.session.state; swap("SET_NEXT", "main", null, s.queue[s.round]); },
    swapFinal(i) { swap("FINAL_SWAP", "final", { i }, app.session.state.final.qids[i]); },
    finalAnswer,
    dispatch,
  };
  function finalAnswer(a) {
    const ok = dispatch("FINAL_ANSWER", a);
    if (ok && app.session.state.fx.some((f) => f.type === "duplicate")) toast(tx("h.dup", S.settings.host), "bad");
    return ok;
  }
  app.actions = actions;

  // ---- Tastatur ------------------------------------------------------------------------
  const typing = (el) => !!el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "color", "file"].includes(el.type)));
  function keyAction(key) {
    const k = key.toLowerCase();
    return Object.keys(S.settings.keys).find((a) => S.settings.keys[a] === k) || null;
  }
  function runKey(name, fromStage) {
    if (!name) return false;
    if (name === "full" || name === "mute") { if (!(fromStage && name === "full")) actions[name](); return true; }
    if (app.screen !== "game" || !app.session) return false;
    if (name.startsWith("reveal")) actions.reveal(+name.slice(6) - 1);
    else if (name === "confirm") actions.primary();
    else if (name === "buzzA") actions.buzz(0);
    else if (name === "buzzB") actions.buzz(1);
    else if (actions[name]) actions[name]();
    return true;
  }
  function onKey(e) {
    A.unlock();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
    if (app.capture) return;
    const el = document.activeElement;
    if (e.key === "Escape" && typing(el)) { el.blur(); return; }
    if (typing(e.target) || typing(el) || document.querySelector("dialog[open]")) return;
    if (app.screen === "menu" && /^[1-9]$/.test(e.key)) { HH.menu.pick(+e.key - 1); return; }
    const name = keyAction(e.key);
    // Enter auf einem fokussierten Knopf löst den Knopf aus, nicht zusätzlich die Taste
    if (name === "confirm" && el && (el.tagName === "BUTTON" || el.tagName === "A") && !el.dataset.primary) return;
    if (runKey(name)) e.preventDefault();
  }

  // ---- Uhr überwachen ------------------------------------------------------------------
  let lastSec = null;
  function watchClock() {
    const g = app.session, t = g && app.screen === "game" && !app.passive && g.state.timer;
    if (!t || t.since == null) { lastSec = null; return; }
    const left = E.timerLeft(t, Date.now()), sec = Math.ceil(left / 1000);
    if (left <= 0) {
      dispatch("TIMER_EXPIRE");
      if (t.kind === "answer" && g.state.config.autoWrong) {
        const fxn = g.state.fxn;
        setTimeout(() => { if (app.session === g && g.state.fxn === fxn) dispatch("WRONG"); }, 700);
      }
      return;
    }
    if (sec !== lastSec) {
      if (lastSec != null) A.play(sec <= 3 ? "tock" : "tick");
      lastSec = sec;
      if (t.kind === "final") { g.savedLeft = left; S.write("game", g); }
    }
  }

  // ---- Verbindung zur Leinwand -------------------------------------------------------------
  let lastSeen = 0, boot = Date.now();
  function broadcast() {
    if (!app.link || app.passive) return;
    app.link.send("stage", { t: "view", view: app.screen === "game" ? view() : null, volume: S.settings.volume, muted: S.settings.muted, out: S.settings.out, calm: S.settings.calm, ui: S.settings.ui, boot });
  }
  function onStageMessage(b) {
    if (b.t === "host") {
      // Ein zweites Moderatorfenster hat übernommen
      if (b.boot > boot && app.session && app.screen === "game" && !app.passive) { app.passive = true; A.bed(null); render(); }
      return;
    }
    if (app.passive) return;
    if (b.t === "hello") {
      lastSeen = Date.now();
      const s = app.session && app.screen === "game" ? app.session.state : null;
      if (!app.connected) { app.connected = true; HH.host.status(); }
      if (b.fxn !== (s ? s.fxn : null) || b.id !== (s ? s.id : null) || b.boot !== boot) broadcast();
    } else if (b.t === "key") runKey(keyAction(b.key), true);
  }
  function claim() {
    boot = Date.now();
    app.passive = false;
    app.link.send("all", { t: "host", boot });
  }
  function takeOver() {
    app.session = load();
    claim();
    app.session ? render() : show("menu");
  }
  async function openStage() {
    const url = location.href.split("#")[0] + "#leinwand";
    let place = "popup,width=1280,height=720";
    // Mit Erlaubnis direkt auf den zweiten Bildschirm legen (Chrome, Edge)
    try {
      if (screen.isExtended && window.getScreenDetails) {
        const d = await window.getScreenDetails(), o = d.screens.find((x) => x !== d.currentScreen);
        if (o) place = `popup,left=${o.availLeft},top=${o.availTop},width=${o.availWidth},height=${o.availHeight}`;
      }
    } catch (e) { /* Erlaubnis verweigert: Fenster öffnet auf diesem Bildschirm */ }
    let w = null;
    try { w = window.open(url, "hallohalo-leinwand", place); } catch (e) { w = null; }
    if (w) { app.link.setPeer(w); w.focus(); return; }
    HH.host.popupHelp(url);
  }
  app.openStage = openStage;
  app.takeOver = takeOver;

  // ---- Darstellung ---------------------------------------------------------------------------
  function applySettings() {
    S.saveSettings();
    A.set(S.settings.volume, S.settings.muted || S.settings.out === "stage");
    document.documentElement.classList.toggle("calm-ui", S.settings.calm);
    document.documentElement.lang = app.screen === "game" ? S.settings.host : S.settings.ui;
    broadcast();
    if (app.screen === "game") render();
  }
  app.applySettings = applySettings;
  function render() {
    if (app.screen !== "game") return;
    HH.host.render();
    broadcast();
  }
  function show(name) {
    if (app.screen === "game" && name !== "game") { A.bed(null); HH.host.close(); }
    app.screen = name;
    document.body.dataset.screen = name;
    document.documentElement.lang = name === "game" ? S.settings.host : S.settings.ui;
    if (name === "game") { HH.host.open(); render(); after0(); }
    else HH.menu.show(name);
    broadcast();
    scrollTo(0, 0);
  }
  function after0() {
    const s = app.session.state;
    A.bed(s.phase === "steal" ? "steal" : null);
  }
  function resume() {
    app.session = load();
    if (!app.session) return;
    claim();
    show("game");
  }
  function toast(text, cls) {
    let el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
    el.textContent = text;
    el.className = "on " + (cls || "");
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.className = ""), 2600);
  }
  function confirmBox(text, ok) {
    const l = app.screen === "game" ? S.settings.host : S.settings.ui;
    const d = document.createElement("dialog");
    d.className = "box";
    d.innerHTML = `<p></p><div class="row end"><button class="btn" value="no">${tx("cancel", l)}</button><button class="btn hot" value="ok">${tx("yes", l)}</button></div>`;
    d.querySelector("p").textContent = text;
    d.addEventListener("click", (e) => { const v = e.target.value; if (v) { d.close(); if (v === "ok") ok(); } });
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
  }
  Object.assign(app, { show, resume, startGame, toast, confirmBox, load, view, dispatch, hasSaved: () => !!load() });

  // ---- Start ------------------------------------------------------------------------------------
  function startStage() {
    document.body.dataset.role = "stage";
    document.title = "Hallo Halo – Leinwand";
    const root = document.getElementById("app");
    root.innerHTML = "<div id=stage></div><p class=fs-hint></p>";
    const stage = (app.stage = new HH.Stage(document.getElementById("stage")));
    let cur = null, meta = {}, tickSec = null, unlocked = false;
    const link = HH.store.link("stage", (b) => {
      if (b.t === "host") { hello(); return; }
      if (b.t !== "view") return;
      if (cur && b.boot < meta.boot) return; // altes Moderatorfenster
      const dup = b.view && cur && cur.id === b.view.id && cur.fxn === b.view.fxn && b.boot === meta.boot;
      const prev = cur;
      meta = b;
      cur = b.view;
      document.getElementById("stage").classList.toggle("calm", !!b.calm);
      A.set(b.volume, b.muted || b.out !== "stage" || !unlocked);
      if (dup) return;
      stage.update(cur);
      if (b.out === "stage" && unlocked && cur) {
        if (prev && prev.id === cur.id) A.playFx(cur.fx);
        A.bed(cur.phase === "steal" ? "steal" : cur.phase === "finalRun" && cur.timer && cur.timer.since != null ? "final" : null);
      }
    });
    const hello = () => link.send("host", { t: "hello", id: cur ? cur.id : null, fxn: cur ? cur.fxn : null, boot: meta.boot });
    hello();
    setInterval(hello, 1500);
    setInterval(() => {
      const t = cur && cur.timer;
      if (!t || t.since == null || meta.out !== "stage" || !unlocked) { tickSec = null; return; }
      const s = Math.ceil(E.timerLeft(t, Date.now()) / 1000);
      if (s !== tickSec) { if (tickSec != null && s > 0) A.play(s <= 3 ? "tock" : "tick"); tickSec = s; }
    }, 80);
    const hint = root.querySelector(".fs-hint");
    let ht = null;
    const showHint = () => {
      document.body.classList.add("cursor");
      hint.textContent = document.fullscreenElement ? "" : tx("st.fsHint", "de") + " · " + tx("st.fsHint", "pl");
      hint.classList.add("on");
      clearTimeout(ht);
      ht = setTimeout(() => { hint.classList.remove("on"); document.body.classList.remove("cursor"); }, 2500);
    };
    addEventListener("mousemove", showHint);
    addEventListener("pointerdown", () => { unlocked = true; A.unlock(); if (meta.boot) A.set(meta.volume, meta.muted || meta.out !== "stage"); });
    addEventListener("dblclick", actions.full);
    // Tasten im Leinwandfenster wirken genauso wie in der Moderation
    addEventListener("keydown", (e) => {
      unlocked = true;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (keyAction(e.key) === "full") actions.full();
      else if (e.key.length === 1 || e.key === "Enter") link.send("host", { t: "key", key: e.key });
      if (e.key === " ") e.preventDefault();
    });
  }
  function startHost() {
    document.body.dataset.role = "host";
    app.link = HH.store.link("host", onStageMessage);
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", () => A.unlock());
    setInterval(watchClock, 60);
    setInterval(() => {
      const c = Date.now() - lastSeen < 5000;
      if (c !== app.connected) { app.connected = c; HH.host.status(); }
    }, 1000);
    A.set(S.settings.volume, S.settings.muted || S.settings.out === "stage");
    document.documentElement.classList.toggle("calm-ui", S.settings.calm);
    // Nach versehentlichem Neuladen direkt zurück ins laufende Spiel
    let live = false;
    try { live = sessionStorage.getItem("hallohalo.live") === "1"; } catch (e) { live = false; }
    if (live && load()) resume();
    else show("menu");
  }
  addEventListener("DOMContentLoaded", () => {
    if (location.hash === "#leinwand") startStage();
    else startHost();
    addEventListener("hashchange", () => location.reload());
  });
})();
