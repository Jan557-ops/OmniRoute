/* Ablauf: verbindet Spielregeln, Ton, Leinwand, Moderation und Speicher. Ein Fenster führt, das Leinwandfenster zeigt nur an. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const ST = MM.store,
    L = ST.library,
    E = MM.engine,
    A = MM.audio,
    SND = MM.sound,
    { esc } = MM.text,
    { T, H, btn } = MM.host;
  const set = ST.settings,
    act = (MM.act = MM.act || {}),
    on = (MM.on = MM.on || {});
  const root = document.getElementById("app");
  const base = location.href.replace(/[?#].*$/, "");
  const fullscreen = () =>
    (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => {}); // manche Browser erlauben es nur nach einem Klick

  // ======================= Leinwandfenster =======================
  function stageWindow() {
    document.body.className = "is-stage";
    document.title = "Music Masters, " + T("lang.screen");
    root.className = "";
    const st = MM.stage.create(root, {}),
      link = ST.link("stage", (m) => {
        if (m.t === "view") {
          st.render(m.v, { lang: m.lang, calm: m.calm });
          hint.textContent = MM.i18n.t("h.clickfull", m.host || "de");
        } else if (m.t === "lv") st.levels(m.a);
      });
    const hint = document.createElement("div");
    hint.className = "fullhint";
    hint.textContent = T("h.clickfull");
    document.body.append(hint);
    st.render(null, { lang: set.stage });
    const hello = () => link.send("host", { t: "hello" });
    hello();
    setInterval(hello, 1000);
    addEventListener("pagehide", () => link.send("host", { t: "bye" }));
    addEventListener("click", () => {
      if (!document.fullscreenElement) fullscreen();
    });
    let idle = 0;
    const moved = () => {
      document.body.classList.add("moved");
      clearTimeout(idle);
      idle = setTimeout(() => document.body.classList.remove("moved"), 2500);
    };
    addEventListener("pointermove", moved);
    moved();
    // Tasten gelten auch, wenn gerade das Leinwandfenster den Fokus hat
    addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === set.keys.full) {
        fullscreen();
        return;
      }
      if (k === " ") e.preventDefault();
      link.send("host", { t: "key", key: k });
    });
    MM.app = { stage: st };
  }
  if (location.hash === "#stage") return stageWindow();

  // ======================= Moderation =======================
  root.className = "host";
  root.innerHTML = '<div class="bigstage"></div><div class="ui"></div>';
  const ui = root.querySelector(".ui"),
    big = root.querySelector(".bigstage");
  let S = null,
    screen = "menu",
    bigStage = null,
    pvStage = null,
    lastHello = 0,
    connected = false,
    passive = false,
    dlg = null,
    dlgFn = null,
    dlgDone = null,
    soon = 0,
    tickSec = -1,
    autoAt = 0,
    autoFor = "";
  const ctx = {
    get now() {
      return Date.now();
    },
    song: (id) => L.song(id),
  };
  const one = () => ST.embedded || set.mode === "one";
  const view = () => (S ? E.view(S.state, ctx) : null);

  // ---- Verbindung ------------------------------------------------------------------------
  const link = ST.link("host", (m, env) => {
    if (m.t === "hello") {
      lastHello = Date.now();
      if (!connected) {
        connected = true;
        push();
        render();
      }
    } else if (m.t === "bye") {
      connected = false;
      lastHello = 0;
      renderSoon();
    } else if (m.t === "key" && env.role === "stage") key(m.key);
    else if (m.t === "who" && S && !passive) link.send("host", { t: "alive" });
    else if ((m.t === "alive" && !S) || (m.t === "takeover" && S)) {
      if (m.t === "takeover") {
        A.stop();
        SND.bed(null);
        S = null;
      }
      passive = true;
      render();
    }
  });
  const push = () => {
    if (!passive)
      link.send("stage", { t: "view", v: view(), lang: set.stage, calm: set.calm, host: set.host });
  };
  function openStage() {
    if (ST.embedded) return;
    const w = window.open(base + "#stage", "musicmasters-stage", "popup,width=1280,height=720");
    if (!w) return void toast(T("h.blocked"));
    link.setPeer(w);
    try {
      w.focus();
    } catch (e) {
      /* anderes Fenster, Fokus ist nur Komfort */
    }
  }

  // ---- Zeichnen ------------------------------------------------------------------------------
  const PAGES = {
    setup: ["m.new", () => MM.menu.setupPage()],
    library: ["m.library", () => MM.library.page()],
    rules: ["m.rules", () => MM.menu.rules()],
    settings: ["m.settings", () => MM.menu.settingsPage()],
    board: ["m.board", () => MM.menu.boardPage()],
  };
  const needStage = () => screen === "menu" || (screen === "game" && one());
  function render() {
    cancelAnimationFrame(soon);
    soon = 0;
    document.documentElement.lang = set.host;
    let html;
    if (passive)
      html = `<div class="passive"><p>${H("h.paused")}</p>${btn(H("h.takeover"), "takeover", { cls: "go big" })}</div>`;
    else if (screen === "game") {
      const s = S.state,
        a = {
          connected,
          undo: S.undo.length > 0,
          loading: S.loading,
          broken: s.music.s && A.broken(s.music.s) && s.phase !== "reveal",
          saved: S.saved,
        };
      html = one() ? MM.host.dock(s, a) : MM.host.desk(s, a);
    } else if (screen === "menu") html = MM.menu.mainMenu();
    else
      html = `<div class="page p-${screen}" data-k="pg${screen}"><header class="phead"><button type="button" class="btn" data-do="nav" data-x='"menu"'><span>← ${H("m.menu")}</span></button><h1>${H(PAGES[screen][0])}</h1>${MM.host.hostSeg()}</header>${PAGES[screen][1]()}</div>`;
    root.dataset.screen = passive
      ? "passive"
      : screen === "game"
        ? one()
          ? "one"
          : "desk"
        : screen === "menu"
          ? "menu"
          : "page";
    MM.morph(ui, html);
    if (needStage() && !passive) {
      if (!bigStage) bigStage = MM.stage.create(big, {});
      if (screen === "menu") bigStage.render(null, { lang: set.host, calm: set.calm, menu: true });
      else bigStage.render(view(), { lang: set.stage, calm: set.calm });
    } else if (bigStage) {
      bigStage.destroy();
      bigStage = null;
    }
    const box = ui.querySelector(".pvbox");
    if (pvStage && pvStage.box !== box) {
      pvStage.destroy();
      pvStage = null;
    }
    if (box && !pvStage) {
      pvStage = MM.stage.create(box, { lite: true });
      pvStage.box = box;
    }
    if (pvStage) pvStage.render(view(), { lang: set.stage, calm: set.calm });
    if (dlg && dlgFn) MM.morph(dlg, dlgFn());
    clock();
  }
  const renderSoon = () => {
    if (!soon) soon = requestAnimationFrame(render);
  };

  // ---- Hinweise und Rückfragen ---------------------------------------------------------------
  const toasts = document.createElement("div");
  toasts.className = "toasts";
  toasts.setAttribute("role", "status");
  document.body.append(toasts);
  function toast(text) {
    const d = document.createElement("div");
    d.textContent = text;
    toasts.append(d);
    setTimeout(() => d.remove(), 5200);
    while (toasts.children.length > 3) toasts.firstChild.remove();
  }
  function dialog(content, cls, done) {
    closeDialog();
    dlg = document.createElement("dialog");
    dlg.className = cls || "";
    dlgFn = typeof content === "function" ? content : null;
    dlgDone = done || null;
    dlg.innerHTML = dlgFn ? dlgFn() : content;
    const mine = dlg;
    dlg.addEventListener("close", () => {
      if (dlg === mine) {
        dlg = null;
        dlgFn = null;
        const f = dlgDone;
        dlgDone = null;
        if (f) f();
      }
      mine.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
  }
  function closeDialog() {
    if (!dlg) return;
    const d = dlg,
      f = dlgDone;
    dlg = null;
    dlgFn = null;
    dlgDone = null;
    d.close();
    d.remove();
    if (f) f();
  }
  // Rückfrage vor Endgültigem; liegt über einem offenen Dialog
  function ask(text, yes) {
    return new Promise((ok) => {
      const d = document.createElement("dialog");
      let answer = false;
      d.className = "ask";
      d.innerHTML = `<p>${esc(text)}</p><div class="gorow"><button type="button" class="btn" value="no"><span>${H("cancel")}</span></button><button type="button" class="btn go" value="yes"><span>${esc(yes || T("yes"))}</span></button></div>`;
      d.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (b) {
          answer = b.value === "yes";
          d.close();
        }
      });
      d.addEventListener("close", () => {
        d.remove();
        ok(answer);
      });
      document.body.append(d);
      d.showModal();
    });
  }

  // ---- Partie -----------------------------------------------------------------------------------
  const saved = () => {
    const g = ST.read("game", null);
    return g && g.state && g.state.v === 1 ? g : null;
  };
  let warned = false;
  function save() {
    if (!S || passive) return;
    if (
      !ST.write("game", { at: Date.now(), state: E.freeze(S.state, Date.now()), saved: S.saved }) &&
      !warned
    ) {
      warned = true;
      toast(T("h.nosave"));
    }
  }
  const SILENT = ["select", "musicEnd", "timeUp"];
  function dispatch(a) {
    if (!S || passive) return false;
    const old = S.state,
      next = E.reduce(old, a, ctx);
    if (next === old) return false;
    if (!SILENT.includes(a.t)) {
      S.undo.push(old);
      if (S.undo.length > 60) S.undo.shift();
      S.hold = false;
    }
    S.state = next;
    after(old);
    return true;
  }
  function after(old) {
    const s = S.state;
    if (s.heard.length > (old ? old.heard.length : 0))
      ST.history.mark(s.heard.slice(old ? old.heard.length : 0));
    A.sync(s.music, Date.now);
    SND.playFx(s.fx);
    ambience();
    push();
    save();
    render();
    A.prepare(E.upcoming(s, 9)).then(() => {
      if (S && S.state.music.s && A.broken(S.state.music.s)) renderSoon();
    });
  }
  function ambience() {
    if (screen !== "game" || !S) return void (SND.duck(false), SND.bed(passive ? null : "lounge"));
    const p = S.state.phase,
      playing = S.state.music.st === "play";
    SND.duck(playing || p === "ready" || p === "frun");
    SND.bed(
      ["bid", "answer", "fready", "board"].includes(p)
        ? "tension"
        : p === "winner"
          ? null
          : "lounge"
    );
  }
  function begin(state, resumed, wasSaved) {
    link.send("host", { t: "takeover" });
    S = { state, undo: [], loading: false, saved: !!wasSaved, hold: !!resumed };
    screen = "game";
    passive = false;
    A.unlock();
    MM.library.leave();
    if (!resumed) SND.play("intro");
    if (!one() && !connected) openStage();
    after(null);
  }
  function resume() {
    const g = saved();
    if (!g) return;
    let st = g.state;
    const gone = E.planIds(st)
      .concat(st.q ? st.q.s : [])
      .filter((id) => {
        const x = L.song(id);
        return !x || !x.playable;
      });
    if (gone.length) {
      st = E.reduce(st, { t: "repair", ids: gone }, ctx);
      toast(T("h.repaired", { n: gone.length }));
    }
    begin(E.freeze(st, Date.now()), true, g.saved);
  }
  async function play() {
    const s = S.state,
      starts = ["ready", "bidshow", "fready"].includes(s.phase);
    A.unlock();
    if (starts && !S.loading) {
      const ids = s.phase === "fready" ? E.run(s).slots.map((x) => x.s) : [s.music.s];
      if (!ids.every((id) => A.ready(id))) {
        S.loading = true;
        render();
        await Promise.allSettled(ids.map((id) => A.load(id)));
        if (!S) return;
        S.loading = false;
        if (S.state !== s) return render();
        if (s.phase !== "fready" && !A.ready(s.music.s)) {
          await A.prepare([s.music.s]);
          return render();
        }
      }
    }
    if (!S.loading) dispatch({ t: "play" });
  }
  function go() {
    const s = S.state;
    if (["ready", "bidshow", "fready"].includes(s.phase)) return play();
    if (s.phase === "stats") return finish();
    if (MM.host.goLabel(s)) dispatch({ t: "next" });
  }
  function leave() {
    save();
    A.stop();
    S = null;
    closeDialog();
    screen = "menu";
    ambience();
    push();
    render();
  }
  function finish() {
    leave();
    ST.write("game", undefined);
    render();
  }
  function press(p) {
    const s = S.state,
      k = s.q && s.q.kind;
    if (s.phase === "pair") return dispatch({ t: "pair", a: s.q.pair[1], b: p }) || true;
    if (s.phase === "bid" || (["ready", "play"].includes(s.phase) && E.COLLECT.includes(k))) {
      dispatch({ t: "select", p });
      if (k === "year") {
        const i = document.querySelector(`[data-year="${p}"]`);
        if (i) {
          i.focus();
          i.select();
        }
      }
      return true;
    }
    return dispatch({ t: "buzz", p });
  }
  function digit(i) {
    const s = S.state,
      n = i === 9 ? 0 : i + 1,
      k = s.q && s.q.kind;
    if (s.phase === "board") return dispatch({ t: "pickCat", i });
    if (s.sel && s.phase === "bid" && E.BIDS.includes(n))
      return dispatch({ t: "bid", p: s.sel, v: n });
    if (s.sel && k === "decade" && ["ready", "play"].includes(s.phase) && n >= 1 && n <= 7)
      return dispatch({ t: "guess", p: s.sel, v: 1950 + n * 10 });
    if (s.players[i]) press(s.players[i].id);
  }

  // ---- Taktgeber: Songende, Uhr, Ticken, Blitzrunde, Verbindung --------------------------------------
  function clock() {
    const c = ui.querySelector(".clock");
    if (!c || !S) return;
    const s = S.state,
      now = Date.now(),
      m = s.music;
    let txt = "",
      low = false;
    if (MM.host.hasTimer(s)) {
      const l = E.timeLeft(s.timer, now);
      txt = l.toFixed(1);
      low = l <= (s.phase === "answer" ? 2 : 10);
    } else if (s.phase === "play" && m.len)
      txt = Math.max(0, m.len - E.musicPos(m, now)).toFixed(1);
    if (c.textContent !== txt) c.textContent = txt;
    c.classList.toggle("low", low);
  }
  function tick() {
    const now = Date.now();
    if (connected && now - lastHello > 3500) {
      connected = false;
      renderSoon();
    }
    if (!S || passive) return;
    const s = S.state,
      m = s.music;
    if (m.st === "play" && !m.loop && E.musicPos(m, now) >= m.len - 0.004)
      return void dispatch({ t: "musicEnd" });
    if (s.timer && s.timer.run) {
      const left = E.timeLeft(s.timer, now),
        sec = Math.ceil(left);
      if (left <= 0) {
        if (dispatch({ t: "timeUp" })) return;
      } else if (sec !== tickSec) {
        tickSec = sec;
        if (s.phase === "answer" || (s.phase === "frun" && sec <= 10)) SND.play("tick");
      }
    } else tickSec = -1;
    // Blitzrunde läuft nach dem ersten Song von selbst weiter
    const q = s.q,
      key = q && q.kind === "blitz" && !S.hold ? `${s.phase}${s.qi}${m.st}` : "";
    if (key !== autoFor) {
      autoFor = key;
      autoAt = now + (s.phase === "ready" ? 900 : s.phase === "reveal" ? 2600 : 3000);
    }
    if (key && now >= autoAt) {
      if (s.phase === "ready" && q.i > 0) {
        autoAt = now + 1e9;
        play();
      } else if (s.phase === "play" && m.st === "done") dispatch({ t: "reveal" });
      else if (s.phase === "reveal" && q.i + 1 < q.of) dispatch({ t: "next" });
    }
    clock();
  }
  setInterval(tick, 40);
  setInterval(() => {
    const a = A.levels();
    if (!a) return;
    if (connected) link.send("stage", { t: "lv", a }, true);
    if (bigStage) bigStage.levels(a);
    if (pvStage) pvStage.levels(a);
  }, 60);
  setInterval(() => {
    if (connected) push();
    if (S && (S.state.timer || S.state.music.st === "play")) save();
    if (ST.failed && !warned) {
      warned = true;
      toast(T("h.nosave"));
    }
  }, 2000);
  addEventListener("pagehide", save);

  // ---- Schaltflächen ------------------------------------------------------------------------------
  Object.assign(act, {
    nav(x) {
      if (x === "resume") return resume();
      if (x === "games") {
        const u = set.games.home;
        if (u && !/^\s*(javascript|data):/i.test(u)) location.href = u;
        return;
      }
      MM.library.leave();
      A.unlock();
      screen = x;
      ambience();
      render();
      const pg = ui.querySelector(".page");
      if (pg) pg.scrollTop = 0;
    },
    openStage,
    go,
    play: () => play(),
    press,
    judge: (x) => dispatch(Object.assign({ t: "judge" }, x)),
    bonus: () => dispatch({ t: "bonus" }),
    pickCat: (i) => dispatch({ t: "pickCat", i }),
    bid: (x) => dispatch(Object.assign({ t: "bid" }, x)),
    bidSel: (v) => dispatch({ t: "bid", p: S.state.sel, v }),
    guess: (x) =>
      dispatch(Object.assign({ t: "guess" }, x, S.state.q.guesses[x.p] === x.v ? { v: null } : {})),
    guessSel: (v) => dispatch({ t: "guess", p: S.state.sel, v }),
    skip: () => dispatch({ t: "skip" }),
    solve: () => dispatch({ t: "reveal" }),
    adjust: (x) => dispatch(Object.assign({ t: "adjust" }, x)),
    timer: (x) => dispatch(Object.assign({ t: "timer" }, x)),
    undo() {
      if (!S || !S.undo.length) return;
      S.state = E.freeze(S.undo.pop(), Date.now());
      S.hold = true;
      A.stop();
      after(S.state);
    },
    stageLang(v) {
      set.stage = v;
      ST.saveSettings();
      push();
      render();
    },
    lang() {
      const l = ["de", "pl", "both", "auto"];
      act.stageLang(l[(l.indexOf(set.stage) + 1) % 4]);
      toast(`${T("lang.stage")}: ${T("lang." + set.stage)}`);
    },
    hostLang(v) {
      set.host = v;
      ST.saveSettings();
      push();
      render();
    },
    mute() {
      set.muted = !set.muted;
      ST.saveSettings();
      volumes();
      render();
    },
    full: fullscreen,
    mode(v) {
      set.mode = v;
      ST.saveSettings();
      render();
    },
    modeOne() {
      set.mode = "one";
      ST.saveSettings();
      render();
    },
    modeTwo() {
      set.mode = "two";
      ST.saveSettings();
      closeDialog();
      render();
      if (!connected) openStage();
    },
    dockMenu: () => dialog(MM.host.dockMenu, "wide"),
    closeDialog,
    async quit() {
      if (await ask(T("h.quit"), T("m.menu"))) leave();
    },
    takeover() {
      passive = false;
      const g = saved();
      if (g) resume();
      else render();
    },
    saveBoard() {
      if (!S || S.saved) return;
      const st = E.stats(S.state);
      ST.board.add(
        S.state.players.map((p) => {
          const x = st.find((y) => y.id === p.id);
          return { name: p.name, color: p.color, score: p.score, ok: x.ok, n: x.n, at: Date.now() };
        })
      );
      S.saved = true;
      save();
      toast(T("b.saved"));
      render();
    },
    print() {
      if (!S) return;
      const d = document.createElement("div");
      d.className = "print";
      d.innerHTML = MM.host.sheet(S.state);
      document.body.append(d);
      window.print();
      d.remove();
    },
  });
  const volumes = () => {
    A.set(set.vMusic, set.muted);
    SND.set(set.vSfx, set.vBed, set.muted);
  };
  Object.assign(on, {
    vol(v, k) {
      set[k] = +v;
      ST.saveSettings();
      volumes();
    },
  });

  // ---- Eingaben ----------------------------------------------------------------------------------------
  addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) {
      // Einzelbildschirm: Pulte und Kategorien auf der Bühne sind selbst anklickbar
      if (S && one() && big.contains(e.target)) {
        const d = e.target.closest(".desk"),
          t = e.target.closest(".tile");
        if (d) press(d.dataset.p);
        else if (t) dispatch({ t: "pickCat", i: [...t.parentElement.children].indexOf(t) });
      }
      return;
    }
    if (b.disabled) return;
    A.unlock();
    if (screen === "game" && !b.matches(":focus-visible")) b.blur();
    act[b.dataset.do](b.dataset.x ? JSON.parse(b.dataset.x) : undefined, b);
  });
  const LIVE = ["libq", "vol", "mix", "plName", "plColor", "edStart", "edLen"];
  const field = (e) => {
    const el = e.target,
      name = el.dataset && el.dataset.on;
    if (!name || (e.type === "input") !== LIVE.includes(name)) return;
    on[name](el.value, el.dataset.x, el);
  };
  addEventListener("input", field);
  addEventListener("change", (e) => {
    field(e);
    if (e.target.dataset.year && S) guessYear(e.target);
    if (e.target.type === "range") e.target.blur();
  });
  function guessYear(i) {
    const v = +i.value;
    if (/^\d{4}$/.test(i.value)) dispatch({ t: "guess", p: i.dataset.year, v });
    else if (!i.value) dispatch({ t: "guess", p: i.dataset.year, v: null });
  }
  addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.dataset.form === "saveSong") MM.library.saveSong(e.target);
  });

  function key(k) {
    const K = set.keys,
      is = (n) => K[n] === k;
    if (is("full")) return fullscreen();
    if (is("lang")) return act.lang();
    if (is("mute")) return act.mute();
    if (!S || passive || document.querySelector("dialog[open]")) return;
    if (/^\d$/.test(k)) return digit(k === "0" ? 9 : +k - 1);
    if (k === "escape") return S.state.sel ? dispatch({ t: "select", p: S.state.sel }) : undefined;
    if (is("play")) return play();
    if (is("go") || is("next")) return go();
    if (is("right")) return act.judge({ ok: true });
    if (is("bonus")) return act.bonus();
    if (is("wrong")) return act.judge({ ok: false });
    if (is("none")) return act.judge({ ok: null });
    if (is("skip")) return act.skip();
    if (is("solve")) return act.solve();
    if (is("undo")) return act.undo();
    if (is("timer")) return act.timer({ op: "toggle" });
  }
  addEventListener("keydown", (e) => {
    if (MM.menu.captureKey(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const el = document.activeElement,
      k = e.key.toLowerCase(),
      typing =
        el &&
        el.matches(
          'input:not([type="checkbox"]):not([type="range"]):not([type="color"]), select, textarea'
        );
    if (typing) {
      if (el.dataset.year && k === "enter") {
        e.preventDefault();
        el.blur();
      } else if (el.dataset.year && k === "escape") {
        el.value = "";
        el.blur();
      }
      return;
    }
    if (e.repeat) return;
    if (document.querySelector("dialog[open]")) return;
    if (screen === "menu" && /^arrow(up|down)$/.test(k)) {
      const l = [...ui.querySelectorAll(".mi:not(:disabled)")],
        i = l.indexOf(el);
      e.preventDefault();
      return l[
        (i + (k === "arrowdown" ? 1 : l.length - 1) + (i < 0 && k !== "arrowdown" ? 1 : 0)) %
          l.length
      ].focus();
    }
    if (screen !== "game" && k === "escape" && screen !== "menu") return act.nav("menu");
    if (
      el &&
      el.matches("button, a, summary, input") &&
      el.matches(":focus-visible") &&
      (k === "enter" || k === " ")
    )
      return; // bewusst angesteuerte Taste
    if (S && /^(\d| |enter)$/.test(k)) e.preventDefault(); // auch Ziffern: sonst landet die Spielertaste im Jahresfeld, das sie öffnet
    A.unlock();
    key(k);
  });

  // Dateien und Ordner hineinziehen
  const dropping = (e) =>
    screen === "library" && e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  addEventListener("dragover", (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) {
      e.preventDefault();
      root.classList.toggle("over", dropping(e));
    }
  });
  addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) root.classList.remove("over");
  });
  addEventListener("drop", async (e) => {
    if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault(); // sonst öffnet der Browser die Datei und verlässt das Spiel
    root.classList.remove("over");
    if (!dropping(e)) return;
    const entries = [...e.dataTransfer.items]
        .map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry())
        .filter(Boolean),
      plain = [...e.dataTransfer.files],
      files = [];
    async function walk(x) {
      if (x.isFile) files.push(await new Promise((ok, no) => x.file(ok, no)));
      else {
        const r = x.createReader();
        for (let l; (l = await new Promise((ok, no) => r.readEntries(ok, no))).length;)
          for (const y of l) await walk(y);
      }
    }
    try {
      for (const x of entries) await walk(x);
    } catch (err) {
      files.length = 0;
    } // Ordner nicht lesbar: einzelne Dateien nehmen
    MM.library.importFiles(files.length ? files : plain);
  });

  // ---- Start ------------------------------------------------------------------------------------------------
  const home = new URLSearchParams(location.search).get("home");
  if (home && !/^\s*(javascript|data):/i.test(home)) {
    set.games.home = home;
    ST.saveSettings();
  }
  if (L.data.demo === undefined) L.setDemo(true);
  volumes();
  MM.app = {
    render,
    renderSoon,
    toast,
    ask,
    dialog,
    closeDialog,
    begin,
    saved,
    dispatch,
    act,
    get connected() {
      return connected;
    },
    get session() {
      return S;
    },
    get screen() {
      return screen;
    },
  };
  render();
  L.scan().then(() => {
    render();
    link.send("host", { t: "who" });
  });
  addEventListener("pointerdown", () => {
    A.unlock();
    if (screen === "menu") setTimeout(ambience, 60);
  });
})();
