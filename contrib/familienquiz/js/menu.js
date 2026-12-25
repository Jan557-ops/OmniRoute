/* Hauptmenü, Spielvorbereitung, Regeln, Fragenverwaltung, Einstellungen, Moderationsblatt. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  const { engine: E, store: S, library: Lib } = HH;
  const { tx, teamName, esc, RULES } = HH.i18n;
  const root = () => document.getElementById("app");
  const L = () => S.settings.ui;
  const t = (k, v) => tx(k, L(), v);
  let acts = {}, ro = null;

  const btn = (act, label, o) => {
    o = o || {};
    return `<button type="button" class="btn ${o.cls || ""}" data-m="${act}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ""}${o.off ? " disabled" : ""}${o.on != null ? ` aria-pressed="${o.on}"` : ""}${o.title ? ` title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ""}>${label}</button>`;
  };
  function mount(html, handlers) {
    if (ro) { ro.disconnect(); ro = null; }
    const r = root();
    r.innerHTML = html;
    acts = handlers || {};
    r.onclick = (e) => {
      const b = e.target.closest("[data-m]");
      if (b && !b.disabled && acts[b.dataset.m]) acts[b.dataset.m](b.dataset.arg, b);
    };
    r.onchange = r.oninput = null;
    return r;
  }
  const page = (title, body, extra) => `<div class="page"><header class="p-head">${btn("back", "← " + t("menu"))}<h1>${title}</h1><div class="row">${extra || ""}</div></header>${body}</div>`;
  const back = () => HH.app.show("menu");

  // ================================================================ Hauptmenü
  let items = [];
  function menu() {
    const saved = HH.app.load(), s = saved && saved.state;
    const info = s ? `${teamName(s.teams[0], L())} ${s.scores[0]} : ${s.scores[1]} ${teamName(s.teams[1], L())}` : t("m.nogame");
    items = [
      { a: "setup", k: "m.new" },
      { a: "resume", k: "m.resume", sub: info, off: !s },
      { a: "rules", k: "m.rules" },
      { a: "questions", k: "m.questions" },
      { a: "settings", k: "m.settings" },
      { a: "lang", k: "m.lang", sub: L() === "de" ? "Deutsch → Polski" : "Polski → Deutsch" },
    ];
    if (S.settings.shelf.length) items.push({ a: "shelf", k: "m.shelf", sub: S.settings.shelf.map((x) => x.name).join(", ") });
    const rows = Math.ceil(items.length / 2);
    const other = L() === "de" ? "pl" : "de";
    const tile = (it, i) => `<button type="button" class="tile open mtile" data-m="go" data-arg="${i}" style="--i:${i}"${it.off ? " disabled" : ""}><span class="num">${i + 1}</span><span class="ans">${HH.led.html(t(it.k), { width: 660, max: rows > 3 ? 5.6 : 6.4 })}<small>${esc(it.sub || tx(it.k, other))}</small></span></button>`;
    const r = mount(`<div class="stage menu" id="menustage"><div class="bg" aria-hidden="true"><div class="bg-wall"></div><div class="bg-halo"></div><div class="beam b1"></div><div class="beam b2"></div><div class="beam b3"></div><div class="beam b4"></div><div class="bg-floor"></div></div>
      <div class="frame"><h1 class="sr">Hallo Halo</h1>${HH.art.logo("mid")}<div class="sub"><div class="pair"><span class="pr">${t("st.sub")}</span><span class="se" lang="${other}">${tx("st.sub", other)}</span></div></div>
      <nav class="board mboard"><div class="matrix"><div class="tiles" style="--rows:${rows}">${items.map(tile).join("")}</div></div></nav></div></div>`, { go: (i) => pick(+i) });
    const el = r.querySelector("#menustage");
    el.classList.toggle("calm", S.settings.calm);
    const size = () => el.style.setProperty("--u", Math.min(el.clientWidth / 1920, el.clientHeight / 1080) + "px");
    size();
    ro = new ResizeObserver(size);
    ro.observe(el);
  }
  function pick(i) {
    const it = items[i];
    if (!it || it.off) return;
    if (it.a === "resume") HH.app.resume();
    else if (it.a === "lang") { S.settings.ui = L() === "de" ? "pl" : "de"; S.settings.host = S.settings.ui; HH.app.applySettings(); menu(); }
    else HH.app.show(it.a);
  }

  // ================================================================ Neues Spiel
  let draft = null;
  function freshDraft() {
    return { teams: JSON.parse(JSON.stringify(E.DEFAULT_TEAMS)), config: Object.assign({}, E.DEFAULT_CONFIG, { multipliers: E.DEFAULT_CONFIG.multipliers.slice(), finalTimes: E.DEFAULT_CONFIG.finalTimes.slice() }), display: "dual" };
  }
  const COLORS = ["#f0b400", "#e5344b", "#2f8fe0", "#1fa67a", "#8b5bd6", "#f07a28", "#e05aa8", "#c9d3da"];
  function setup() {
    if (!draft) {
      draft = freshDraft();
      const s = S.settings.setup;
      if (s && Array.isArray(s.teams) && s.teams.length === 2) { draft.teams = s.teams; Object.assign(draft.config, s.config); draft.display = s.display || "dual"; }
    }
    const d = draft, c = d.config, custom = c.mode === "custom";
    const num = (id, label, path, min, max, hint) => `<label class="fld" for="${id}"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" data-p="${path}" value="${esc(path.split(".").reduce((o, k) => o[k], c))}">${hint ? `<small>${hint}</small>` : ""}</label>`;
    const chk = (id, label, path) => `<label class="chk" for="${id}"><input id="${id}" type="checkbox" data-p="${path}"${c[path] ? " checked" : ""}><span>${label}</span></label>`;
    const team = (tm, i) => `<fieldset class="card team" style="--team:${esc(tm.color)}"><legend>${HH.art.FLAGS[tm.lang]} ${t("s.team", { n: i + 1 })}</legend>
      <label class="fld" for="tn${i}"><span>${t("s.name")}</span><input id="tn${i}" type="text" maxlength="20" data-team="${i}" data-f="name" value="${esc(tm.name)}"></label>
      <div class="row"><div class="fld"><span>${t("s.lang")}</span><div class="seg">${["de", "pl"].map((l) => btn("tlang", HH.art.FLAGS[l] + (l === "de" ? "Deutsch" : "Polski"), { arg: i + ":" + l, on: tm.lang === l })).join("")}</div></div>
      <div class="fld"><span>${t("s.color")}</span><div class="sw">${COLORS.map((k) => `<button type="button" data-m="color" data-arg="${i}:${k}" style="background:${k}" aria-pressed="${tm.color === k}" aria-label="${t("s.color")} ${k}"></button>`).join("")}</div></div></div>
      <div class="fld"><span>${t("s.players")}</span><ol class="plist">${tm.players.map((p, k) => `<li><input id="p${i}-${k}" type="text" maxlength="18" data-team="${i}" data-pl="${k}" value="${esc(p)}" aria-label="${t("s.player")} ${k + 1}">${btn("move", "↑", { arg: `${i}:${k}:-1`, cls: "sm", off: !k, title: t("s.up") })}${btn("move", "↓", { arg: `${i}:${k}:1`, cls: "sm", off: k === tm.players.length - 1, title: t("s.down") })}${btn("del", "✕", { arg: `${i}:${k}`, cls: "sm", off: tm.players.length < 2, title: t("s.remove") })}</li>`).join("")}</ol>${btn("addp", "+ " + t("s.addPlayer"), { arg: i, off: tm.players.length > 5 })}</div></fieldset>`;
    const mode = (m) => `<button type="button" class="pickc" data-m="mode" data-arg="${m}" aria-pressed="${c.mode === m}"><b>${t("s." + m)}</b><span>${t("s." + m + "D")}</span></button>`;
    const act = S.questions.active().filter((q) => q.kind === "main" && (!c.categories.length || c.categories.includes(q.category))), hist = S.history.get();
    const r = mount(page(t("s.title"), `<div class="setup">
      <section><h2>${t("s.teams")}</h2><div class="two-c">${d.teams.map(team).join("")}</div></section>
      <section><h2>${t("s.mode")}</h2><div class="picks">${["classic", "quick", "marathon", "custom"].map(mode).join("")}</div></section>
      <section><h2>${t("s.rules")}</h2><div class="card grid">
        <div class="fld"><span>${t("s.answerTime")}</span><div class="seg">${[3, 5, 10, 0].map((n) => btn("atime", n ? n + " s" : t("s.noLimit"), { arg: n, on: c.answerTime === n })).join("")}</div></div>
        ${chk("autoTimer", t("s.autoTimer"), "autoTimer")}${chk("autoWrong", t("s.autoWrong"), "autoWrong")}
        ${custom ? num("target", t("s.target"), "target", 0, 9999, t("s.targetH")) + num("rounds", t("s.rounds"), "rounds", 0, 30, t("s.roundsH")) + num("strikes", t("s.strikes"), "strikes", 1, 5) + num("atimeN", t("s.answerTime") + " (s)", "answerTime", 0, 120) + num("steal", t("s.stealTime"), "stealTime", 0, 180) + chk("final", t("s.final"), "final") + num("ftarget", t("s.finalTarget"), "finalTarget", 1, 999) + num("ft0", t("s.finalTime", { n: 1 }), "finalTimes.0", 5, 180) + num("ft1", t("s.finalTime", { n: 2 }), "finalTimes.1", 5, 180) : ""}
        <div class="fld wide"><span>${t("s.mult")}</span><div class="mults">${c.multipliers.slice(0, 6).map((m, i) => `<input id="mu${i}" type="number" min="1" max="9" data-p="multipliers.${i}" value="${m}" aria-label="${t("st.round")} ${i + 1}">`).join("")}</div></div>
      </div></section>
      <section><h2>${t("s.cats")}</h2><div class="chips">${btn("cat", t("s.allCats"), { arg: "", on: !c.categories.length })}${Lib.CATEGORIES.map((k) => btn("cat", esc(k[L()]), { arg: k.id, on: c.categories.includes(k.id) })).join("")}</div><p class="muted">${t("s.catsInfo", { n: act.length, m: act.filter((q) => !hist[q.id]).length })}</p></section>
      <section><h2>${t("s.display")}</h2><div class="picks">${["dual", "single"].map((m) => `<button type="button" class="pickc" data-m="display" data-arg="${m}" aria-pressed="${d.display === m}"><b>${t("s." + m)}</b><span>${t("s." + m + "D")}</span></button>`).join("")}</div></section>
      <div class="go">${btn("start", t("s.start"), { cls: "hot xl" })}</div></div>`), {
      back,
      tlang: (a) => { const [i, l] = a.split(":"); d.teams[i].lang = l; redraw(); },
      color: (a) => { const i = a[0]; d.teams[i].color = a.slice(2); redraw(); },
      move: (a) => { const [i, k, dir] = a.split(":").map(Number), p = d.teams[i].players; [p[k], p[k + dir]] = [p[k + dir], p[k]]; redraw(); },
      del: (a) => { const [i, k] = a.split(":").map(Number); d.teams[i].players.splice(k, 1); redraw(); },
      addp: (i) => { const p = d.teams[i].players; p.push((d.teams[i].lang === "de" ? "Spieler " : "Gracz ") + (p.length + 1)); redraw(); document.getElementById(`p${i}-${p.length - 1}`).select(); },
      mode: (m) => { c.mode = m; if (m !== "custom") Object.assign(c, { strikes: 3, stealTime: 20, finalTarget: 200, finalTimes: [15, 20] }, E.MODES[m]); redraw(); },
      atime: (n) => { c.answerTime = +n; redraw(); },
      cat: (id) => { c.categories = !id ? [] : c.categories.includes(id) ? c.categories.filter((x) => x !== id) : c.categories.concat(id); redraw(); },
      display: (m) => { d.display = m; redraw(); },
      start: () => {
        const run = () => {
          const teams = d.teams.map((tm, i) => Object.assign({}, tm, { name: tm.name.trim() || E.DEFAULT_TEAMS[i].name, players: tm.players.map((p, k) => p.trim() || (tm.lang === "de" ? "Spieler " : "Gracz ") + (k + 1)) }));
          const cfg = E.normalizeConfig(c);
          S.settings.setup = { teams, config: cfg, display: d.display };
          S.saveSettings();
          draft = null;
          HH.app.startGame(cfg, teams, S.settings.stage, d.display);
        };
        const old = HH.app.load();
        if (old && old.state.phase !== "winner") HH.app.confirmBox(t("s.overwrite"), run);
        else run();
      },
    });
    r.oninput = (e) => {
      const el = e.target, D = el.dataset;
      if (D.f === "name") d.teams[D.team].name = el.value;
      else if (D.pl != null) d.teams[D.team].players[D.pl] = el.value;
      else if (D.p) {
        const ks = D.p.split("."), v = el.type === "checkbox" ? el.checked : +el.value;
        if (ks.length === 2) c[ks[0]][ks[1]] = v;
        else c[ks[0]] = v;
      }
    };
  }
  function redraw() {
    const y = scrollY, a = document.activeElement, m = a && a.dataset.m, arg = a && a.dataset.arg;
    setup();
    scrollTo(0, y);
    if (m) { const n = [...root().querySelectorAll(`[data-m="${m}"]`)].find((x) => x.dataset.arg === arg); if (n) n.focus({ preventScroll: true }); }
  }

  // ================================================================ Regeln
  function rules() {
    mount(page(t("r.title"), `<ol class="rules">${RULES[L()].map(([h, p]) => `<li><h2>${h}</h2><p>${p}</p></li>`).join("")}</ol>
      <section class="card"><h2>${t("e.keys")}</h2><dl class="keys">${keyRows().map(([n, k]) => `<div><dt>${n}</dt><dd><kbd>${esc(k)}</kbd></dd></div>`).join("")}</dl></section>`), { back });
  }
  const KEY_ORDER = ["confirm", "wrong", "timer", "next", "undo", "buzzA", "buzzB", "pass", "search", "lang", "mute", "full"];
  const keyName = (v) => (v === " " ? t("k.space") : v === "enter" ? "Enter" : v.toUpperCase());
  function keyRows() {
    const K = S.settings.keys;
    return [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [t("k.reveal", { n }), keyName(K["reveal" + n]), "reveal" + n]).concat(KEY_ORDER.map((k) => [t("k." + k), keyName(K[k]), k]));
  }

  // ================================================================ Einstellungen
  function settings() {
    const s = S.settings, seg = (act, val, opts) => `<div class="seg">${opts.map(([v, label]) => btn(act, label, { arg: v, on: val === v })).join("")}</div>`;
    const F = HH.art.FLAGS, langs = [["de", F.de + "Deutsch"], ["pl", F.pl + "Polski"]];
    const n = Object.keys(S.history.get()).length;
    const save = () => { HH.app.applySettings(); const y = scrollY; settings(); scrollTo(0, y); };
    const r = mount(page(t("e.title"), `<div class="sets">
      <section class="card"><h2>${t("e.langs")}</h2><div class="fld"><span>${t("e.uiLang")}</span>${seg("ui", s.ui, langs)}</div><div class="fld"><span>${t("e.hostLang")}</span>${seg("host", s.host, langs)}</div><div class="fld"><span>${t("e.stageLang")}</span>${seg("stage", s.stage, [["auto", t("h.auto")], ...langs, ["both", t("h.both")]])}</div></section>
      <section class="card"><h2>${t("e.sound")}</h2><label class="fld" for="vol"><span>${t("e.volume")}</span><input id="vol" type="range" min="0" max="100" value="${Math.round(s.volume * 100)}"></label>
        <label class="chk" for="mu"><input id="mu" type="checkbox"${s.muted ? " checked" : ""}><span>${t("e.mute")}</span></label>
        <div class="fld"><span>${t("e.out")}</span>${seg("out", s.out, [["host", t("e.outHost")], ["stage", t("e.outStage")]])}${s.out === "stage" ? `<small>${t("e.outStageH")}</small>` : ""}</div>
        <div class="fld"><span>${t("e.test")}</span><div class="chips">${[["intro", "Intro"], ["correct", t("k.reveal", { n: 1 })], ["wrong", t("b.wrong")], ["steal", t("st.stealBig")], ["finalIntro", t("st.final")], ["winner", t("st.winner")]].map(([k, l]) => btn("test", l, { arg: k })).join("")}</div></div></section>
      <section class="card"><h2>${t("s.display")}</h2><label class="chk" for="calm"><input id="calm" type="checkbox"${s.calm ? " checked" : ""}><span>${t("e.motion")}</span></label>
        <h2>${t("e.history")}</h2><p>${t("e.historyD", { n })}</p>${btn("hist", t("e.historyReset"), { off: !n })}</section>
      <section class="card"><h2>${t("e.shelf")}</h2><p>${t("e.shelfD")}</p><ul class="shelf">${s.shelf.map((g, i) => `<li><b>${esc(g.name)}</b><span>${esc(g.url)}</span>${btn("unshelf", "✕", { arg: i, cls: "sm", title: t("s.remove") })}</li>`).join("")}</ul>
        <div class="row"><input id="sh-n" type="text" placeholder="${t("e.shelfName")}" aria-label="${t("e.shelfName")}"><input id="sh-u" type="text" placeholder="${t("e.shelfUrl")}" aria-label="${t("e.shelfUrl")}">${btn("shelve", t("e.add"))}</div></section>
      <section class="card wide"><h2>${t("e.keys")}</h2><p>${t("e.keysH")}</p><dl class="keys">${keyRows().map(([n2, k, id]) => `<div><dt>${n2}</dt><dd>${btn("key", `<kbd>${esc(k)}</kbd>`, { arg: id, title: n2 + ": " + k })}</dd></div>`).join("")}</dl>${btn("keyreset", t("e.reset"))}</section></div>`), {
      back,
      ui: (v) => { s.ui = v; save(); }, host: (v) => { s.host = v; save(); }, stage: (v) => { s.stage = v; save(); }, out: (v) => { s.out = v; save(); },
      test: (k) => { HH.sound.set(s.volume, s.muted); HH.sound.play(k, k === "correct" ? { top: true } : null); },
      hist: () => HH.app.confirmBox(t("e.historyQ"), () => { S.history.reset(); save(); }),
      unshelf: (i) => { s.shelf.splice(+i, 1); save(); },
      shelve: () => {
        const name = document.getElementById("sh-n").value.trim(), url = document.getElementById("sh-u").value.trim();
        if (!name || !safeUrl(url)) { HH.app.toast(t("e.badUrl"), "bad"); return; }
        s.shelf.push({ name: name.slice(0, 40), url });
        save();
      },
      keyreset: () => { s.keys = Object.assign({}, S.KEYS); save(); },
      key: (id, b) => {
        HH.app.capture = true;
        b.innerHTML = `<kbd>${t("e.press")}</kbd>`;
        const done = () => { removeEventListener("keydown", on, true); removeEventListener("pointerdown", stop, true); setTimeout(() => { HH.app.capture = false; }, 0); save(); };
        const stop = () => done();
        const on = (e) => {
          if (["Shift", "Control", "Alt", "Meta", "Tab", "AltGraph"].includes(e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key !== "Escape") {
            const k = e.key.toLowerCase(), clash = Object.keys(s.keys).find((x) => s.keys[x] === k);
            if (clash) s.keys[clash] = s.keys[id]; // doppelt belegte Taste: tauschen
            s.keys[id] = k;
          }
          done();
        };
        addEventListener("keydown", on, true);
        addEventListener("pointerdown", stop, true);
      },
    });
    r.onchange = (e) => {
      if (e.target.id === "vol") { s.volume = +e.target.value / 100; HH.app.applySettings(); HH.sound.play("correct"); }
      if (e.target.id === "mu") { s.muted = e.target.checked; HH.app.applySettings(); }
      if (e.target.id === "calm") { s.calm = e.target.checked; HH.app.applySettings(); }
    };
  }

  // ================================================================ Gameshow-Regal
  // Nur Links, die eine Seite öffnen; javascript: und Ähnliches bleibt draußen
  function safeUrl(u) {
    if (/^(https?|file):\/\//i.test(u)) return true;
    return !/^[a-z][a-z0-9+.-]*:/i.test(u) && /\.html?([#?].*)?$/i.test(u);
  }
  function shelf() {
    mount(page(t("m.shelf"), `<div class="picks">${S.settings.shelf.filter((g) => safeUrl(g.url)).map((g) => `<a class="pickc" href="${esc(g.url)}" target="_blank" rel="noopener"><b>${esc(g.name)}</b><span>${esc(g.url)}</span></a>`).join("")}</div>`), { back });
  }

  // ================================================================ Fragenverwaltung
  const flt = { text: "", cat: "", kind: "" };
  let edit = null, panel = null, imported = null, tally = null, surveyMeta = { text: "", source: "" };
  function questions() {
    mount(page(t("q.title"), `<div class="qm"><div class="qm-l"><div class="qm-f"><input id="qf-t" type="search" placeholder="${t("q.find")}" aria-label="${t("q.find")}" value="${esc(flt.text)}">
        <select id="qf-c" aria-label="${t("q.cat")}"><option value="">${t("q.all")}</option>${Lib.CATEGORIES.map((c) => `<option value="${c.id}"${flt.cat === c.id ? " selected" : ""}>${esc(c[L()])}</option>`).join("")}</select>
        <select id="qf-k" aria-label="${t("q.kind")}"><option value="">${t("q.both")}</option>${["main", "final"].map((k) => `<option value="${k}"${flt.kind === k ? " selected" : ""}>${t("q." + k)}</option>`).join("")}</select></div><p class="muted" id="q-n"></p><div class="qm-list"></div></div><div class="qm-r"></div></div>`,
      btn("new", t("q.new"), { cls: "hot" }) + btn("import", t("q.import")) + btn("export", t("q.export")) + btn("check", t("q.check"))), handlersQ);
    const r = root();
    r.oninput = (e) => {
      const el = e.target;
      if (el.id === "qf-t") { flt.text = el.value; qlist(); }
      else if (el.closest(".ed")) readEdit();
      else if (el.id === "sv-t") surveyMeta.text = el.value;
      else if (el.id === "sv-s") surveyMeta.source = el.value;
    };
    r.onchange = (e) => {
      const el = e.target;
      if (el.id === "qf-c") { flt.cat = el.value; qlist(); }
      if (el.id === "qf-k") { flt.kind = el.value; qlist(); }
      if (el.id === "im-f" && el.files[0]) el.files[0].text().then((x) => { document.getElementById("im-t").value = x; handlersQ.imcheck(); });
    };
    qlist();
    qpanel();
  }
  function qlist() {
    const nt = HH.search.normalize(flt.text);
    const list = S.questions.all().filter((q) => (!flt.cat || q.category === flt.cat) && (!flt.kind || q.kind === flt.kind) && (!nt || HH.search.normalize([q.id, q.de, q.pl, ...q.answers.flatMap((a) => [a.de, a.pl])].join(" ")).includes(nt)));
    document.getElementById("q-n").textContent = t("q.count", { n: list.length });
    const l = L(), o = l === "de" ? "pl" : "de";
    root().querySelector(".qm-list").innerHTML = list.map((q) => {
      const tags = [q.kind === "final" ? t("q.final") : "", !S.questions.isBuiltin(q.id) ? t("q.own") : S.questions.isEdited(q.id) ? t("q.edited") : "", S.questions.isOff(q.id) ? t("q.off") : ""].filter(Boolean);
      return `<button type="button" class="qi${S.questions.isOff(q.id) ? " off" : ""}" data-m="open" data-arg="${esc(q.id)}" aria-pressed="${!!edit && edit.id === q.id}"><b>${esc(q[l])}</b><span>${esc(q[o])}</span>${tags.length ? `<em>${tags.join(" · ")}</em>` : ""}</button>`;
    }).join("");
  }
  const errText = (codes, dup) => codes.map((c) => `<li>${t("x." + c)}${c === "duplicate" && dup ? `: ${esc(dup[L()])}` : ""}</li>`).join("");
  function qpanel(note) {
    const r = root().querySelector(".qm-r");
    if (panel === "import") {
      const res = imported && `<p><b>${t("q.importRes", { a: imported.accepted.length, b: imported.rejected.length })}</b></p>${imported.accepted.length ? btn("imgo", t("q.importGo", { a: imported.accepted.length }), { cls: "hot" }) : ""}<ul class="rej">${imported.rejected.slice(0, 60).map((x) => `<li><b>${esc(x.question.de || x.question.pl || x.question.id)}</b><ul>${errText(x.errors, x.dup)}</ul></li>`).join("")}</ul>`;
      r.innerHTML = `<div class="card"><h2>${t("q.import")}</h2><p>${t("q.importD")}</p><label class="fld" for="im-f"><span>${t("q.file")}</span><input id="im-f" type="file" accept=".json,.csv,.txt"></label><label class="fld" for="im-t"><span>${t("q.paste")}</span><textarea id="im-t" rows="8">${esc(imported ? imported.text : "")}</textarea></label>${btn("imcheck", t("q.importCheck"))}<div class="res">${note ? `<p class="bad">${note}</p>` : res || ""}</div></div>`;
      return;
    }
    if (panel === "export") {
      r.innerHTML = `<div class="card"><h2>${t("q.export")}</h2><div class="row">${btn("exjson", "JSON", { cls: "hot" })}${btn("excsv", "CSV (Excel)", { cls: "hot" })}</div></div>`;
      return;
    }
    if (panel === "check") {
      r.innerHTML = `<div class="card"><h2>${t("q.check")}</h2>${note}</div>`;
      return;
    }
    if (!edit) { r.innerHTML = `<p class="muted empty">${t("q.pick")}</p>`; return; }
    const q = edit, h = S.history.get()[q.id], b = S.questions.isBuiltin(q.id), exists = S.questions.all().some((x) => x.id === q.id);
    const origin = q.origin.type === "survey" ? t("q.originSurvey", { n: q.origin.n, s: [q.origin.source, q.origin.date].filter(Boolean).join(", ") || "–" }) : t("q.originSim");
    r.innerHTML = `<div class="card ed"><p class="muted">${esc(q.id)} · ${esc(origin)}${h ? " · " + t("q.played", { d: new Date(h).toLocaleDateString(L() === "de" ? "de-DE" : "pl-PL") }) : ""}</p>
      <label class="fld" for="e-de"><span>${t("q.de")}</span><input id="e-de" lang="de" type="text" maxlength="140" value="${esc(q.de)}"></label><label class="fld" for="e-pl"><span>${t("q.pl")}</span><input id="e-pl" lang="pl" type="text" maxlength="140" value="${esc(q.pl)}"></label>
      <div class="row"><label class="fld" for="e-c"><span>${t("q.cat")}</span><select id="e-c">${Lib.CATEGORIES.map((c) => `<option value="${c.id}"${q.category === c.id ? " selected" : ""}>${esc(c[L()])}</option>`).join("")}</select></label><label class="fld" for="e-k"><span>${t("q.kind")}</span><select id="e-k">${["main", "final"].map((k) => `<option value="${k}"${q.kind === k ? " selected" : ""}>${t("q." + k)}</option>`).join("")}</select></label></div>
      <ol class="ea">${q.answers.map((a, i) => `<li data-i="${i}"><input id="a${i}p" class="ep" type="number" min="1" max="100" value="${a.points}" aria-label="${t("q.pts")} ${i + 1}"><input id="a${i}d" lang="de" type="text" maxlength="40" value="${esc(a.de)}" placeholder="${t("q.ansDe")}" aria-label="${t("q.ansDe")} ${i + 1}"><input id="a${i}l" lang="pl" type="text" maxlength="40" value="${esc(a.pl)}" placeholder="${t("q.ansPl")}" aria-label="${t("q.ansPl")} ${i + 1}">${btn("adel", "✕", { arg: i, cls: "sm", off: q.answers.length < 4, title: t("s.remove") })}<input id="a${i}sd" class="sy" type="text" value="${esc(a.synDe.join(", "))}" placeholder="${t("q.synDe")}" aria-label="${t("q.synDe")} ${i + 1}"><input id="a${i}sl" class="sy" type="text" value="${esc(a.synPl.join(", "))}" placeholder="${t("q.synPl")}" aria-label="${t("q.synPl")} ${i + 1}"></li>`).join("")}</ol>
      ${btn("aadd", "+ " + t("q.addAns"), { off: q.answers.length > 7 })}<ul class="errs">${note || ""}</ul>
      <div class="row">${btn("qsave", t("save"), { cls: "hot" })}${exists && b && S.questions.isEdited(q.id) ? btn("qrestore", t("q.restore")) : ""}${exists && !b ? btn("qdel", t("q.delete")) : ""}${exists ? btn("qoff", t(S.questions.isOff(q.id) ? "q.enable" : "q.disable")) : ""}</div></div>
      <div class="card"><h2>${t("q.survey")}</h2><p>${t("q.surveyD")}</p><textarea id="sv-t" rows="5" aria-label="${t("q.survey")}">${esc(surveyMeta.text)}</textarea><div class="row"><input id="sv-s" type="text" value="${esc(surveyMeta.source)}" placeholder="${t("q.surveySrc")}" aria-label="${t("q.surveySrc")}">${btn("svcount", t("q.surveyCount"))}</div><div class="sv"></div></div>`;
    if (tally) drawTally();
  }
  function drawTally() {
    const q = edit, box = root().querySelector(".sv"), l = L();
    box.innerHTML = `<p><b>${t("q.surveyN", { n: tally.n })}</b></p><ul class="tally">${tally.known.map((k) => `<li>${esc(q.answers.find((a) => a.id === k.id)[l])} <b>${k.count}</b></li>`).join("")}</ul>
      ${tally.groups.length ? `<p>${t("q.surveyNew")}</p><ul class="tally new">${tally.groups.slice(0, 12).map((g, i) => `<li><b>${g.count}</b><input id="g${i}d" type="text" lang="de" value="${esc(g.label)}" aria-label="${t("q.ansDe")}"><input id="g${i}l" type="text" lang="pl" placeholder="${t("q.ansPl")}" aria-label="${t("q.ansPl")}"></li>`).join("")}</ul>` : ""}${btn("svapply", t("q.surveyApply"), { cls: "hot" })}`;
  }
  function readEdit() {
    const v = (id) => document.getElementById(id).value, split = (x) => x.split(",").map((y) => y.trim()).filter(Boolean);
    edit.de = v("e-de"); edit.pl = v("e-pl"); edit.category = v("e-c"); edit.kind = v("e-k");
    edit.answers.forEach((a, i) => { a.points = +v(`a${i}p`); a.de = v(`a${i}d`); a.pl = v(`a${i}l`); a.synDe = split(v(`a${i}sd`)); a.synPl = split(v(`a${i}sl`)); });
  }
  const blank = () => ({ de: "", pl: "", synDe: [], synPl: [], points: 10 });
  const resetPanel = () => { panel = null; tally = null; imported = null; surveyMeta = { text: "", source: surveyMeta.source }; };
  function stay() { const y = scrollY; qlist(); qpanel(); scrollTo(0, y); }
  const handlersQ = {
    back,
    open(id) {
      resetPanel();
      edit = JSON.parse(JSON.stringify(S.questions.all().find((q) => q.id === id)));
      root().querySelectorAll(".qi").forEach((x) => x.setAttribute("aria-pressed", x.dataset.arg === id));
      qpanel();
      const r = root().querySelector(".qm-r");
      if (r.getBoundingClientRect().top > innerHeight - 80) r.scrollIntoView();
    },
    new() { resetPanel(); edit = { id: Lib.newId(), kind: "main", category: flt.cat || "alltag", de: "", pl: "", answers: [30, 25, 20, 15].map((p) => Object.assign(blank(), { points: p })), origin: { type: "simulated" } }; qlist(); qpanel(); document.getElementById("e-de").focus(); },
    aadd() { edit.answers.push(blank()); qpanel(); document.getElementById(`a${edit.answers.length - 1}d`).focus(); },
    adel(i) { edit.answers.splice(+i, 1); qpanel(); },
    qsave() {
      const { question, errors } = Lib.sanitize(edit);
      const dup = HH.search.findDuplicates(question, S.questions.all())[0];
      if (dup) errors.push("duplicate");
      if (errors.length) { root().querySelector(".errs").innerHTML = errText(errors, dup && dup.question); return; }
      if (!S.questions.put(question)) { HH.app.toast(tx("h.saveFail", L()), "bad"); return; }
      edit = question;
      stay();
      HH.app.toast(t("q.saved"));
    },
    qrestore() { const id = edit.id; S.questions.remove(id); edit = JSON.parse(JSON.stringify(S.questions.all().find((q) => q.id === id))); stay(); },
    qdel() { HH.app.confirmBox(t("q.deleteQ"), () => { S.questions.remove(edit.id); edit = null; stay(); }); },
    qoff() { S.questions.setOff(edit.id, !S.questions.isOff(edit.id)); stay(); },
    svcount() {
      const x = Lib.tallySurvey(edit, surveyMeta.text);
      if (!x.n) return;
      tally = x;
      drawTally();
    },
    svapply() {
      const extra = tally.groups.slice(0, 12).map((g, i) => ({ de: document.getElementById(`g${i}d`).value.trim(), pl: document.getElementById(`g${i}l`).value.trim(), count: g.count })).filter((x) => x.de && x.pl);
      const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const q = Lib.applySurvey(edit, tally, extra, { source: surveyMeta.source, date });
      if (q.answers.length < 3) { HH.app.toast(t("q.surveyFew"), "bad"); return; }
      edit = q;
      tally = null;
      surveyMeta.text = "";
      qpanel();
      handlersQ.qsave();
    },
    import() { edit = null; resetPanel(); panel = "import"; qlist(); qpanel(); },
    imcheck() {
      const text = document.getElementById("im-t").value;
      let list;
      try { list = Lib.parseImport(text); } catch (e) { imported = { text, accepted: [], rejected: [] }; qpanel(t("q.importBad")); return; }
      imported = Object.assign({ text }, Lib.checkImport(list, S.questions.all()));
      qpanel();
    },
    imgo() { const n = imported.accepted.length; if (S.questions.put(imported.accepted)) HH.app.toast(t("q.saved") + ": " + t("q.count", { n })); imported = null; panel = null; stay(); },
    export() { edit = null; resetPanel(); panel = "export"; qlist(); qpanel(); },
    exjson: () => S.saveFile("familienquiz-fragen.json", JSON.stringify({ format: "familienquiz-1", questions: S.questions.all() }, null, 1), "application/json"),
    excsv: () => S.saveFile("familienquiz-fragen.csv", Lib.toCsv(S.questions.all()), "text/csv"),
    check() {
      edit = null; resetPanel(); panel = "check"; qlist();
      const all = S.questions.all(), hits = [];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (HH.search.compare(all[i], all[j])) hits.push([all[i], all[j]]);
      qpanel(hits.length ? `<ul class="rej">${hits.map(([a, b]) => `<li><b>${esc(a[L()])}</b> (${esc(a.id)})<br>${esc(b[L()])} (${esc(b.id)})</li>`).join("")}</ul>` : `<p>${t("q.checkOk")}</p>`);
    },
  };

  // ================================================================ Moderationsblatt
  function sheetHtml(l) {
    const { state: s, qs } = HH.app.session, o = l === "de" ? "pl" : "de";
    const block = (id, head) => {
      const q = qs[id];
      return `<article><h3>${esc(head)}</h3><p class="q1">${esc(q[l])}</p><p class="q2">${esc(q[o])}</p><table>${q.answers.map((a, i) => `<tr><td>${i + 1}</td><td><b>${esc(a[l])}</b> / ${esc(a[o])}<br><small>${esc([...a.synDe, ...a.synPl].join(", "))}</small></td><td>${a.points}</td></tr>`).join("")}</table></article>`;
    };
    const from = Math.max(0, s.round - 1), fq = s.final ? s.final.qids : s.finalQueue.slice(0, 5);
    return `<h1>Hallo Halo: ${tx("p.title", l)}</h1><p>${tx("p.warn", l)}</p><section>${s.final ? "" : s.queue.slice(from).map((id, i) => block(id, `${tx("st.round", l)} ${from + i + 1} (×${E.multiplier(s, from + i + 1)})`)).join("")}</section><h2>${tx("st.final", l)}</h2><section>${fq.map((id, i) => block(id, `${tx("st.final", l)} ${i + 1}`)).join("")}</section>`;
  }
  const SHEET_CSS = `body{font:13px/1.35 "Saira Condensed","Arial Narrow",Arial,sans-serif;color:#000;background:#fff;margin:12mm}h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:14px 0 4px}section{columns:2;column-gap:8mm}article{break-inside:avoid;border:1px solid #000;padding:6px 8px;margin:0 0 8px}h3{font-size:12px;margin:0}p{margin:2px 0}.q1{font-size:16px;font-weight:bold}table{width:100%;border-collapse:collapse}td{border-top:1px solid #bbb;padding:2px 4px;vertical-align:top}td:first-child{font-weight:bold;width:16px}td:last-child{text-align:right;font-weight:bold}small{color:#444}`;
  function printSheet() {
    const l = S.settings.host, d = document.createElement("dialog");
    d.className = "sheet";
    d.innerHTML = `<div class="sh-bar">${S.embedded ? "" : `<button class="btn hot" value="print">${tx("p.print", l)}</button>`}<button class="btn" value="save">${tx("p.save", l)}</button><button class="btn" value="x">${tx("close", l)}</button>${HH.app.session.display === "single" ? `<span>${tx("p.single", l)}</span>` : ""}</div><div class="sh-page">${sheetHtml(l)}</div>`;
    d.addEventListener("click", (e) => {
      const v = e.target.tagName === "BUTTON" && e.target.value;
      if (v === "x") d.close();
      if (v === "save") S.saveFile("moderationsblatt.html", `<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><title>${tx("p.title", l)}</title><style>${SHEET_CSS}</style></head><body>${sheetHtml(l)}</body></html>`, "text/html");
      if (v === "print") window.print();
    });
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
  }

  const PAGES = { menu, setup, rules, settings, questions, shelf };
  HH.menu = { show: (n) => (PAGES[n] || menu)(), pick, printSheet, safeUrl };
})();
