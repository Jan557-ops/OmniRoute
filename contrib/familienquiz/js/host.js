/* Private Moderation (Zweifenster) und verdeckte Steuerleiste (Einzelbildschirm). */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  const { engine: E, store: S } = HH;
  const { tx, teamName, esc } = HH.i18n;
  let root = null, mini = null, single = null, query = "", clockId = null, lastCur = null, barTimer = null;

  const L = () => S.settings.host;
  const t = (k, v) => tx(k, L(), v);
  const second = () => (L() === "de" ? "pl" : "de");
  const keyLabel = (k) => { const v = S.settings.keys[k]; return v === " " ? t("k.space") : v === "enter" ? "Enter" : v.toUpperCase(); };
  const kbd = (k) => `<kbd>${esc(keyLabel(k))}</kbd>`;
  const btn = (act, label, o) => {
    o = o || {};
    return `<button type="button" class="btn ${o.cls || ""}" data-act="${act}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ""}${o.off ? " disabled" : ""}${o.primary ? " data-primary=1" : ""}${o.title ? ` title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ""}>${label}${o.key ? kbd(o.key) : ""}</button>`;
  };
  function patch(sel, html) {
    const el = root.querySelector(sel);
    if (!el || el._h === html) return el;
    el._h = html;
    const a = document.activeElement, id = a && el.contains(a) && a.id ? a.id : null, act = !id && a && el.contains(a) ? [a.dataset.act, a.dataset.arg] : null;
    el.innerHTML = html;
    if (id) { const n = document.getElementById(id); if (n) n.focus(); }
    else if (act && act[0]) { const n = [...el.querySelectorAll(`[data-act="${act[0]}"]`)].find((x) => (x.dataset.arg || undefined) === act[1]); if (n) n.focus(); }
    return el;
  }
  const st = () => HH.app.session.state;
  const qs = () => HH.app.session.qs;
  const tn = (i) => teamName(st().teams[i], L());

  // ---- Aufbau ---------------------------------------------------------------------
  function open() {
    try { sessionStorage.setItem("hallohalo.live", "1"); } catch (e) { /* dann führt Neuladen ins Menü */ }
    root = document.getElementById("app");
    query = "";
    lastCur = null;
    single = HH.app.session.display === "single";
    if (single) openSingle();
    else {
      root.innerHTML = `<div class="host">
        <header class="h-top"></header>
        <main class="h-main">
          <section class="h-answers"><div class="h-q"></div>
            <div class="h-search"><input id="search" type="text" autocomplete="off" spellcheck="false" autocapitalize="off"><span class="h-hit" role="status"></span></div>
            <div class="h-list"></div></section>
          <section class="h-now"><div class="h-card"></div><div class="h-clock"></div><div class="h-tools"></div></section>
          <aside class="h-side"><div class="h-prev"><div class="h-stage"></div></div><div class="h-teams"></div><div class="h-next"></div></aside>
        </main><div class="h-pass"></div></div>`;
      mini = new HH.Stage(root.querySelector(".h-stage"), { mini: true });
      root.querySelector(".h-stage").classList.add("mini");
      const inp = root.querySelector("#search");
      inp.addEventListener("input", () => { query = inp.value; renderAnswers(); });
      inp.addEventListener("keydown", onSearchKey);
    }
    root.onclick = onClick;
    root.onchange = onChange;
    clearInterval(clockId);
    clockId = setInterval(paintClock, 100);
  }
  function close() {
    clearInterval(clockId);
    clearTimeout(barTimer);
    if (mini) mini.destroy();
    mini = null;
    HH.app.stage = null;
    try { sessionStorage.removeItem("hallohalo.live"); } catch (e) { /* ohne Belang */ }
    if (root) { root.onclick = root.onchange = root.onmousemove = null; root.innerHTML = ""; }
    document.body.classList.remove("cursor");
  }

  // ---- Suche ------------------------------------------------------------------------
  function curQuestion() {
    const s = st();
    if (s.phase === "finalRun") return qs()[s.final.qids[s.final.cur]];
    return s.qid ? qs()[s.qid] : null;
  }
  function hits() {
    const q = curQuestion();
    return q && query.trim() ? HH.search.findAnswers(q, query) : [];
  }
  function clearSearch() {
    query = "";
    const i = document.getElementById("search");
    if (i) i.value = "";
  }
  function onSearchKey(e) {
    if (e.key === "Escape") { clearSearch(); e.target.blur(); render(); return; }
    if (e.key !== "Enter" || e.repeat) return;
    e.preventDefault();
    const s = st(), A = HH.app.actions, h = hits(), best = h[0] && h[0].level !== "maybe" ? h[0] : null;
    if (s.phase === "finalRun") {
      if (!query.trim()) { A.primary(); return; }
      const text = query.trim();
      const before = st().fxn;
      A.finalAnswer(best ? { id: best.answer.id } : { text });
      if (st().fxn !== before && single) HH.app.toast(t("h.noted"));
      clearSearch();
      render();
      return;
    }
    if (!query.trim()) { e.target.blur(); A.primary(); return; }
    if (best && !s.revealed[best.answer.id]) {
      if (HH.app.dispatch("REVEAL", { id: best.answer.id })) { clearSearch(); e.target.blur(); render(); }
    } else if (single) {
      HH.app.toast(t(best ? "h.taken" : "h.noHit"), "bad");
      e.target.select();
    }
  }

  // ---- Klicks ------------------------------------------------------------------------
  function onClick(e) {
    const b = e.target.closest("[data-act]");
    if (!b || b.disabled) return;
    const a = b.dataset.act, arg = b.dataset.arg, A = HH.app.actions, D = HH.app.dispatch;
    const n = Number(arg);
    const map = {
      primary: A.primary, wrong: A.wrong, undo: A.undo, timer: A.timer, timerReset: A.timerReset, next: A.next, mute: A.mute, full: A.full,
      reveal: () => { A.reveal(n); clearSearch(); render(); },
      buzz: () => A.buzz(n),
      play: () => D("CHOOSE", { play: true }),
      pass: A.pass,
      lang: () => A.lang(arg),
      hostLang: () => { S.settings.host = S.settings.host === "de" ? "pl" : "de"; HH.app.applySettings(); },
      stage: HH.app.openStage,
      menu: () => HH.app.show("menu"),
      print: () => HH.menu.printSheet(),
      voidRound: () => HH.app.confirmBox(t("b.voidQ"), A.voidRound),
      swapQuestion: A.swapQuestion, swapNext: A.swapNext, swapFinal: () => A.swapFinal(n),
      turn: () => { const [team, i] = arg.split(":").map(Number); if (st().phase === "play" && st().active === team) D("SET_TURN", { index: i }); },
      order: () => { const [team, index, dir] = arg.split(":").map(Number); D("SET_ORDER", { team, index, dir }); },
      strike: () => D("SET_STRIKES", { value: st().strikes === n + 1 ? n : n + 1 }),
      score: () => { const [team, d] = arg.split(":").map(Number); D("SET_SCORE", { team, value: st().scores[team] + d }); },
      fplayer: () => { const [slot, id] = arg.split(":"); D("FINAL_PLAYER", { slot: +slot, id }); },
      fgoto: () => D("FINAL_GOTO", { i: n }),
      fzero: () => { if (query.trim()) { A.finalAnswer({ text: query.trim() }); clearSearch(); render(); } },
      fend: () => D("FINAL_END_RUN"),
      ftop: () => D("FINAL_TOP"),
      confetti: () => D("FX", { kind: "winner", data: { again: true, team: st().winner } }),
      setup: () => HH.app.show("setup"),
      takeover: HH.app.takeOver,
      pin: () => { root.querySelector(".sbar").classList.toggle("pin"); },
    };
    if (map[a]) map[a]();
    if (st() && st().phase === "finalRun" && ["reveal", "fgoto", "primary", "pass", "fzero"].includes(a)) HH.app.actions.search();
    else if (b.isConnected && document.activeElement === b && a !== "pin") b.blur();
  }
  function onChange(e) {
    const el = e.target;
    if (el.dataset.score != null) { HH.app.dispatch("SET_SCORE", { team: +el.dataset.score, value: parseInt(el.value, 10) }); render(); }
    if (el.id === "h-time") { HH.app.dispatch("SET_ANSWER_TIME", { value: +el.value }); el.blur(); }
    if (el.id === "h-vol") { S.settings.volume = +el.value / 100; HH.app.applySettings(); }
  }

  // ---- Zeichnen -----------------------------------------------------------------------
  function render() {
    if (!root || !HH.app.session) return;
    if (single) { renderSingle(); return; }
    if (HH.app.passive) { patch(".h-pass", `<div><p>${t("h.passive")}</p>${btn("takeover", t("h.takeover"), { cls: "hot" })}</div>`); root.querySelector(".h-pass").classList.add("on"); return; }
    root.querySelector(".h-pass").classList.remove("on");
    const inp = root.querySelector("#search");
    inp.placeholder = `${t("h.search")} (${keyLabel("search")})`;
    inp.setAttribute("aria-label", t("h.search"));
    const s = st(), f = s.phase === "finalRun" ? s.final.run + ":" + s.final.cur : null;
    if (f !== lastCur) { if (f) { clearSearch(); setTimeout(HH.app.actions.search, 0); } lastCur = f; }
    renderTop();
    renderAnswers();
    renderNow();
    renderTeams();
    renderNext();
    mini.update(HH.app.view());
  }
  function status() { if (root && !single && HH.app.screen === "game" && HH.app.session) renderTop(); }

  const phaseName = () => { const s = st(); return s.final ? tx("st.final", L()) : s.round ? `${t("st.round")} ${s.round}${s.config.rounds ? " / " + s.config.rounds : ""}` : t("m.new"); };
  function renderTop() {
    const s = st(), c = HH.app.connected, lang = (v, label) => `<button type="button" data-act="lang" data-arg="${v}" aria-pressed="${s.lang === v}">${label}</button>`;
    const F = HH.art.FLAGS;
    patch(".h-top", `<strong class="h-ph">${phaseName()}${s.round && !s.final && E.multiplier(s) > 1 ? ` <em>×${E.multiplier(s)}</em>` : ""}</strong>
      <div class="h-grp"><span>${t("h.langStage")}</span><div class="seg">${lang("auto", t("h.auto"))}${lang("de", F.de + "Deutsch")}${lang("pl", F.pl + "Polski")}${lang("both", F.de + F.pl + t("h.both"))}</div></div>
      <div class="h-grp"><span>${t("h.langHost")}</span>${btn("hostLang", F[L()] + (L() === "de" ? "Deutsch" : "Polski"))}</div>
      <div class="h-grp">${btn("mute", (S.settings.muted ? t("h.muted") : t("h.unmuted")), { cls: S.settings.muted ? "warn" : "" })}<input id="h-vol" type="range" min="0" max="100" value="${Math.round(S.settings.volume * 100)}" aria-label="${t("e.volume")}"></div>
      <div class="h-grp right"><span class="dot ${c ? "ok" : ""}">${t(c ? "h.connected" : "h.disconnected")}</span>${btn("stage", t("h.openStage"), { cls: c ? "" : "hot" })}${btn("full", t("h.fullscreen"))}${btn("print", t("h.print"))}${btn("menu", t("menu"))}</div>`);
  }

  function renderAnswers() {
    const s = st(), q = curQuestion(), l = L(), l2 = second();
    root.querySelector(".h-search").style.visibility = q ? "" : "hidden";
    if (!q) {
      if (s.final) return renderFinalList();
      patch(".h-q", `<p class="big">${s.phase === "opening" ? t("h.opening") : t("h.winner", { t: s.winner != null ? tn(s.winner) : "" })}</p>`);
      patch(".h-list", "");
      patch(".h-hit", "");
      return;
    }
    const cat = HH.library.CATEGORIES.find((c) => c.id === q.category);
    const origin = q.origin.type === "survey" ? t("h.survey", { n: q.origin.n }) : t("h.simulated");
    patch(".h-q", `<p class="big">${esc(q[l])}</p><p class="mid">${esc(q[l2])}</p><p class="tiny">${esc(q.id)} · ${esc(cat ? cat[l] : "")} · ${origin}</p>`);
    const h = hits(), rank = new Map(h.map((x) => [x.answer.id, x])), fin = s.phase === "finalRun";
    const first = fin && s.final.run === 1 ? s.final.runs[0][s.final.cur] : null;
    const mine = fin ? s.final.runs[s.final.run][s.final.cur] : null;
    const usable = fin || ["play", "steal", "roundEnd"].includes(s.phase) || (s.phase === "duel" && s.duel.turn != null);
    patch(".h-list", q.answers.map((a, i) => {
      const r = rank.get(a.id), open = !fin && s.revealed[a.id], taken = first && first.id === a.id, sel = mine && mine.id === a.id;
      const syn = [...a["syn" + (l === "de" ? "De" : "Pl")], ...a["syn" + (l === "de" ? "Pl" : "De")]].join(", ");
      return `<button type="button" class="ansrow${open ? " open" : ""}${r ? " hit " + r.level : query.trim().length > 1 ? " dim" : ""}${r && r === h[0] ? " best" : ""}${taken ? " taken" : ""}${sel ? " sel" : ""}" data-act="reveal" data-arg="${i}"${open || !usable ? " disabled" : ""}>
        <span class="k">${i + 1}</span><span class="w"><b>${esc(a[l])}</b><span class="w2">${esc(a[l2])}</span><small>${esc(syn)}</small></span><span class="pt">${a.points}</span>${open ? `<span class="tag">${t("h.open")}</span>` : taken ? `<span class="tag">${t("h.taken")}</span>` : ""}</button>`;
    }).join(""));
    const best = h[0] && h[0].level !== "maybe" ? h[0] : null;
    let msg = "";
    if (query.trim().length > 1) {
      if (best) msg = fin ? t("h.enterTakes") + `: ${esc(best.answer[l])}` : s.revealed[best.answer.id] ? t("h.taken") : t("h.enterReveals", { n: best.index + 1 });
      else msg = fin ? btn("fzero", t("b.noScore")) : `<span class="bad">${t("h.noHit")}</span>`;
    }
    patch(".h-hit", msg);
  }
  function renderFinalList() {
    const s = st(), f = s.final, l = L();
    patch(".h-q", `<p class="big">${s.phase === "winner" ? t("h.winner", { t: tn(s.winner) }) : t("h.finalQs")}</p>`);
    patch(".h-hit", "");
    const canSwap = s.phase === "finalIntro" || (s.phase === "finalReady" && f.run === 0);
    patch(".h-list", `<ol class="fqs">${f.qids.map((id, i) => {
      const q = qs()[id], cell = (r) => { const c = f.runs[r][i]; return c ? `${esc(c.id ? q.answers.find((a) => a.id === c.id)[l] : c.text)} <b>${c.points}</b>` : "–"; };
      return `<li><div><b>${esc(q[l])}</b><span>${esc(q[second()])}</span>${canSwap ? "" : `<p>1: ${cell(0)} &nbsp; 2: ${cell(1)}</p>`}</div>${canSwap ? btn("swapFinal", t("h.swap"), { arg: i }) : ""}</li>`;
    }).join("")}</ol>`);
  }

  function nowText() {
    const s = st(), cur = E.currentPlayer(s), p = cur ? cur.name : "";
    switch (s.phase) {
      case "opening": return t("h.opening");
      case "roundIntro": { const d = E.duelPlayers(s); return t("h.roundIntro", { a: s.teams[0].players[d[0]].name, b: s.teams[1].players[d[1]].name }); }
      case "duel": return s.duel.turn == null ? t("h.duelWait") : s.duel.best ? t("h.duelSecond", { p, n: s.duel.best.rank + 1 }) : t("h.duelTurn", { p });
      case "choice": return t("h.choice", { t: tn(s.active) });
      case "play": return t("h.play", { p });
      case "steal": return t("h.steal", { t: tn(s.active) });
      case "roundEnd": return s.result.winner == null ? t("h.roundVoid") : t("h.roundEnd", { n: s.result.amount, t: tn(s.result.winner) });
      case "finalIntro": return t("h.finalIntro", { t: tn(s.final.team) });
      case "finalReady": {
        const pl = s.teams[s.final.team].players, nm = (i) => pl.find((x) => x.id === s.final.players[i]).name, solo = s.final.players[0] === s.final.players[1];
        return s.final.run === 0 ? t(solo ? "h.finalReady1solo" : "h.finalReady1", { p: nm(0), q: nm(1) }) : t(solo ? "h.finalReady1solo" : "h.finalReady2", { p: nm(1) });
      }
      case "finalRun": return E.primaryAction(s, qs()) ? t("h.finalRunEnd") : t("h.finalRun");
      case "finalReveal": return t("h.finalReveal");
      default: return t("h.winner", { t: tn(s.winner) });
    }
  }
  function phaseButtons() {
    const s = st(), pr = (label) => btn("primary", label, { cls: "hot xl", key: "confirm", primary: true });
    switch (s.phase) {
      case "opening": return pr(t("b.start"));
      case "roundIntro": return pr(t("b.showQ")) + btn("swapQuestion", t("h.swapNow"));
      case "duel":
        if (s.duel.turn == null) return `<div class="two-b">${[0, 1].map((i) => `<button type="button" class="btn buzz" style="--team:${esc(s.teams[i].color)}" data-act="buzz" data-arg="${i}">${HH.art.FLAGS[s.teams[i].lang]}<b>${esc(s.teams[i].players[E.duelPlayers(s)[i]].name)}</b>${kbd(i ? "buzzB" : "buzzA")}</button>`).join("")}</div>${btn("swapQuestion", t("h.swapNow"))}`;
        return btn("wrong", "✕ " + t("b.wrong"), { cls: "bad xl", key: "wrong" });
      case "choice": return pr(t("b.play")) + btn("pass", t("b.pass"), { cls: "xl", key: "pass" });
      case "play": case "steal": return btn("wrong", "✕ " + t("b.wrong"), { cls: "bad xl", key: "wrong" });
      case "roundEnd": {
        const hid = E.hiddenIds(s, qs()[s.qid]).length, nx = E.decided(s) != null ? t(s.config.final ? "b.toFinal" : "b.toWinner") : t("b.next");
        return hid ? pr(t("b.rest")) + btn("next", nx, { cls: "xl", key: "next" }) : pr(nx);
      }
      case "finalIntro": case "finalReady": {
        const f = s.final, pl = s.teams[f.team].players;
        const pickers = [0, 1].map((k) => `<div class="fpick"><span>${t("h.finalPlayer", { n: k + 1 })}</span><div>${pl.map((p) => `<button type="button" class="btn sm" data-act="fplayer" data-arg="${k}:${esc(p.id)}" aria-pressed="${f.players[k] === p.id}"${k < f.run ? " disabled" : ""}>${esc(p.name)}</button>`).join("")}</div></div>`).join("");
        return pickers + pr(s.phase === "finalIntro" ? t("b.finalReady") : t("b.finalGo", { n: s.config.finalTimes[f.run] }));
      }
      case "finalRun": {
        const f = s.final, end = E.primaryAction(s, qs());
        const list = f.qids.map((id, i) => { const c = f.runs[f.run][i], q = qs()[id]; return `<button type="button" class="frow${i === f.cur ? " cur" : ""}" data-act="fgoto" data-arg="${i}"><span>${i + 1}</span><b>${esc(q[L()])}</b><em>${c ? esc(c.id ? q.answers.find((a) => a.id === c.id)[L()] : c.text) + " · " + c.points : t("h.empty")}</em></button>`; }).join("");
        return `<div class="frows">${list}</div>` + (end ? pr(t("b.finalEnd")) : btn("pass", t("b.finalPass"), { cls: "xl" }) + btn("fend", t("b.finalEnd")));
      }
      case "finalReveal": return pr(s.final.step >= E.REVEAL_STEPS ? t("b.toWinner") : t("b.finalStep")) + (s.final.step >= E.REVEAL_STEPS ? btn("ftop", t("b.finalTop")) : `<p class="big num">${E.finalTotal(s)} / ${s.config.finalTarget}</p>`);
      default: return btn("confetti", t("b.confetti"), { cls: "xl" }) + btn("setup", t("b.newGame"), { cls: "hot xl" });
    }
  }
  function renderNow() {
    const s = st();
    patch(".h-card", `<h2>${t("h.now")}</h2><p class="say">${esc(nowText())}</p><div class="acts">${phaseButtons()}</div>`);
    const live = ["duel", "play", "steal"].includes(s.phase);
    patch(".h-clock", s.timer || live
      ? `<div class="ck"><output class="ck-n"></output><div class="ck-b"><i></i></div></div>${s.phase === "finalRun" ? btn("timer", t("b.timer")) : btn("timer", s.timer && s.timer.since != null ? t("b.timerPause") : t("b.timerStart"), { key: "timer", off: !s.timer }) + btn("timerReset", t("b.timerReset"), { off: !s.timer })}
        ${s.phase === "play" || s.phase === "duel" ? `<select id="h-time" aria-label="${t("s.answerTime")}">${[...new Set([3, 5, 10, 0, s.config.answerTime])].map((n) => `<option value="${n}"${n === s.config.answerTime ? " selected" : ""}>${n ? n + " s" : t("s.noLimit")}</option>`).join("")}</select>` : ""}`
      : "");
    patch(".h-tools", `${btn("undo", t("b.undo"), { key: "undo", off: !HH.app.session.past.length })}${live || s.phase === "choice" ? btn("voidRound", t("b.void")) : ""}`);
    paintClock();
  }
  function paintClock() {
    if (!root || !HH.app.session) return;
    const el = root.querySelector(".ck-n"), tm = st().timer;
    if (!el) return;
    if (!tm) { if (el.textContent !== "–") el.textContent = "–"; return; }
    const left = E.timerLeft(tm, Date.now());
    const txt = tm.expired ? "0" : tm.since == null ? String(Math.ceil(left / 1000)) : (left / 1000).toFixed(1).replace(".", ",");
    if (el.textContent !== txt) el.textContent = txt;
    const bar = root.querySelector(".ck-b i");
    if (bar) bar.style.transform = `scaleX(${left / tm.total})`;
  }
  function renderTeams() {
    const s = st(), duel = s.duel && ["roundIntro", "duel"].includes(s.phase) ? E.duelPlayers(s) : null, cur = E.currentPlayer(s);
    patch(".h-teams", s.teams.map((tm, i) => {
      const strikes = s.phase === "play" && s.active === i ? `<span class="strk" title="${t("h.strikes")}">${Array.from({ length: s.config.strikes }, (_, k) => `<button type="button" class="x${k < s.strikes ? " on" : ""}" data-act="strike" data-arg="${k}"${k === s.config.strikes - 1 ? " disabled" : ""} aria-label="${t("h.strikes")} ${k + 1}">✕</button>`).join("")}</span>` : "";
      return `<div class="tm${s.active === i ? " on" : ""}" style="--team:${esc(tm.color)}"><div class="tm-h">${HH.art.FLAGS[tm.lang]}<b>${esc(teamName(tm, L()))}</b>${strikes}
        <span class="sc-ed">${btn("score", "−5", { arg: i + ":-5", cls: "sm", title: t("h.score") + " −5" })}<input id="h-score-${i}" data-score="${i}" type="number" min="0" value="${s.scores[i]}" aria-label="${t("h.score")} ${esc(tm.name)}">${btn("score", "+5", { arg: i + ":5", cls: "sm", title: t("h.score") + " +5" })}</span></div>
        <ol>${tm.players.map((p, k) => `<li class="${cur && cur.id === p.id ? "now" : duel && duel[i] === k ? "duel" : ""}"><button type="button" class="pl" data-act="turn" data-arg="${i}:${k}"${s.phase === "play" && s.active === i ? "" : " disabled"}>${k + 1}. ${esc(p.name)}</button>${tm.players.length > 1 ? btn("order", "↑", { arg: `${i}:${k}:-1`, cls: "sm", off: !k, title: tx("s.up", L()) }) + btn("order", "↓", { arg: `${i}:${k}:1`, cls: "sm", off: k === tm.players.length - 1, title: tx("s.down", L()) }) : ""}</li>`).join("")}</ol></div>`;
    }).join("") + `<p class="tiny">${t("h.order")}</p>`);
  }
  function renderNext() {
    const s = st(), id = s.final || s.phase === "winner" ? null : s.queue[s.round], q = id && qs()[id];
    patch(".h-next", q ? `<h3>${t("h.next")} <em>×${E.multiplier(s, s.round + 1)}</em></h3><p><b>${esc(q[L()])}</b></p><p class="tiny">${esc(q[second()])}</p>${btn("swapNext", t("h.swap"), { cls: "sm" })}` : "");
  }

  function popupHelp(url) {
    const online = S.embedded || location.protocol.startsWith("http") && window.top !== window;
    const d = document.createElement("dialog"), text = online ? "#leinwand" : url;
    d.className = "box";
    d.innerHTML = `<p>${t(online ? "h.popupOnline" : "h.popup")}</p><input type="text" readonly class="wide"><div class="row end"><button class="btn" value="copy">${t("h.copy")}</button><button class="btn hot" value="x">${t("close")}</button></div>`;
    d.querySelector("input").value = text;
    d.addEventListener("click", (e) => {
      if (e.target.value === "x" && e.target.tagName === "BUTTON") d.close();
      if (e.target.value === "copy") navigator.clipboard.writeText(text).then(() => (e.target.textContent = t("h.copied")), () => d.querySelector("input").select());
    });
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
  }

  // ---- Einzelbildschirm: nichts Geheimes sichtbar, Leiste blendet sich aus --------------
  function openSingle() {
    root.innerHTML = `<div class="single"><div id="stage"></div><div class="sbar"></div></div><div class="h-pass"></div>`;
    HH.app.stage = mini = new HH.Stage(root.querySelector("#stage"));
    root.querySelector(".sbar").innerHTML = `<div class="sb-a"></div><form class="sb-s" onsubmit="return false"><input id="search" type="text" autocomplete="off" spellcheck="false" autocapitalize="off"></form><div class="sb-b"></div>`;
    const inp = root.querySelector("#search");
    inp.addEventListener("input", () => { query = inp.value; });
    inp.addEventListener("keydown", onSearchKey);
    root.onmousemove = wake;
    root.addEventListener("focusin", wake);
    wake();
  }
  function wake() {
    if (!single || !root) return;
    const bar = root.querySelector(".sbar");
    if (!bar) return;
    bar.classList.add("on");
    document.body.classList.add("cursor");
    clearTimeout(barTimer);
    barTimer = setTimeout(() => {
      if (document.activeElement && document.activeElement.id === "search") return wake();
      if (!bar.classList.contains("pin")) { bar.classList.remove("on"); document.body.classList.remove("cursor"); }
    }, 3500);
  }
  function renderSingle() {
    const pass = root.querySelector(".h-pass");
    pass.classList.toggle("on", HH.app.passive);
    if (HH.app.passive) { patch(".h-pass", `<div><p>${t("h.passive")}</p>${btn("takeover", t("h.takeover"), { cls: "hot" })}</div>`); return; }
    const s = st(), q = curQuestion(), v = HH.app.view();
    mini.root.classList.toggle("calm", S.settings.calm);
    mini.update(v);
    const pr = (label) => btn("primary", label, { cls: "hot", key: "confirm", primary: true });
    let a = "";
    const nums = () => q.answers.map((x, i) => btn("reveal", String(i + 1), { arg: i, cls: "nr", off: !!s.revealed[x.id] })).join("");
    if (s.phase === "opening") a = pr(t("b.start"));
    else if (s.phase === "roundIntro") a = pr(t("b.showQ")) + btn("swapQuestion", t("h.swapNow"));
    else if (s.phase === "duel" && s.duel.turn == null) a = [0, 1].map((i) => btn("buzz", esc(t("b.buzz", { t: tn(i) })), { arg: i, key: i ? "buzzB" : "buzzA" })).join("");
    else if (["duel", "play", "steal"].includes(s.phase)) a = nums() + btn("wrong", "✕", { cls: "bad", key: "wrong", title: t("b.wrong") }) + btn("timer", t("b.timer"), { key: "timer", off: !s.timer });
    else if (s.phase === "choice") a = pr(t("b.play")) + btn("pass", t("b.pass"), { key: "pass" });
    else if (s.phase === "roundEnd") { const nx = E.decided(s) != null ? t(s.config.final ? "b.toFinal" : "b.toWinner") : t("b.next"); a = E.hiddenIds(s, q).length ? pr(t("b.rest")) + btn("next", nx, { key: "next" }) : pr(nx); }
    else if (s.phase === "finalIntro" || s.phase === "finalReady") a = phaseButtons();
    else if (s.phase === "finalRun") a = E.primaryAction(s, qs()) ? pr(t("b.finalEnd")) : btn("pass", t("b.finalPass"));
    else if (s.phase === "finalReveal") a = pr(s.final.step >= E.REVEAL_STEPS ? t("b.toWinner") : t("b.finalStep"));
    else a = btn("confetti", t("b.confetti")) + btn("setup", t("b.newGame"), { cls: "hot" });
    patch(".sb-a", a);
    const can = s.phase === "finalRun" || ["play", "steal"].includes(s.phase) || (s.phase === "duel" && s.duel.turn != null);
    const form = root.querySelector(".sb-s"), inp = root.querySelector("#search");
    form.hidden = !can;
    inp.placeholder = t("h.singleSearch");
    inp.setAttribute("aria-label", t("h.singleSearch"));
    const f = s.phase === "finalRun" ? s.final.run + ":" + s.final.cur : null;
    if (f !== lastCur) { if (f) { clearSearch(); setTimeout(HH.app.actions.search, 0); } lastCur = f; }
    patch(".sb-b", btn("undo", t("b.undo"), { key: "undo", off: !HH.app.session.past.length }) + btn("lang", { auto: t("h.auto"), de: "DE", pl: "PL", both: "DE + PL" }[s.lang], { key: "lang" }) + btn("mute", t("h.sound"), { cls: S.settings.muted ? "warn" : "", key: "mute" }) + btn("full", t("h.fullscreen"), { key: "full" }) + btn("print", t("h.print")) + btn("menu", t("menu")));
  }

  HH.host = { open, close, render, status, popupHelp, wake };
})();
