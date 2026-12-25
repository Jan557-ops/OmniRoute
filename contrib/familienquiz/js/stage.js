/* Leinwand. Zeichnet ausschließlich die öffentliche Sicht aus engine.publicView().
   Entwurfsraster 1920×1080; --u ist ein Rasterpunkt in Bildschirmpixeln, dadurch scharf bis 4K. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  const { tx, teamName, esc } = HH.i18n;
  const W = HH.ledWidths;

  // ---- LED-Text ------------------------------------------------------------
  const led = {
    units(text) {
      let n = 0;
      for (const c of text.toUpperCase().replace(/ẞ/g, "ß")) n += W[c] || W[c.normalize("NFD")[0]] || 6;
      return Math.max(1, n - 1);
    },
    // Nicht darstellbare Zeichen auf Grundbuchstaben zurückführen, damit die Matrix einheitlich bleibt
    clean: (text) => [...String(text)].map((c) => (W[c.toUpperCase()] || c === "ß" ? c : W[c.normalize("NFD")[0].toUpperCase()] ? c.normalize("NFD")[0] : c)).join(""),
    /* o: width (Rasterpunkte), max (größter Punktabstand), align, lines, min */
    html(text, o) {
      text = led.clean(text);
      const min = o.min || 4.6;
      let rows = [text];
      if (o.lines === 2 && text.includes(" ") && o.width / led.units(text) < min) {
        // möglichst gleich lange Zeilen
        const parts = text.split(" ");
        let best = null;
        for (let i = 1; i < parts.length; i++) {
          const r = [parts.slice(0, i).join(" "), parts.slice(i).join(" ")], m = Math.max(...r.map(led.units));
          if (!best || m < best.m) best = { r, m };
        }
        rows = best.r;
      }
      const p = Math.min(rows.length > 1 ? o.max2 || o.max * 0.72 : o.max, ...rows.map((r) => o.width / led.units(r)));
      const cols = Math.floor(o.width / p + 0.001);
      return rows
        .map((r) => {
          const free = Math.max(0, cols - led.units(r));
          const pad = o.align === "right" ? free : o.align === "center" ? Math.floor(free / 2) : 0;
          return `<span class="led" style="--p:${p.toFixed(3)};width:calc(${(cols * p).toFixed(2)}*var(--u))"><i>${"█".repeat(cols)}</i><b style="margin-left:calc(${(pad * p).toFixed(2)}*var(--u))">${esc(r)}</b></span>`;
        })
        .join("");
    },
  };

  // ---- Lichterring aus Glühpunkten (Uhr, Runde, Logo) -------------------------
  function ring(n, cls, r) {
    r = r || 46;
    const c = 2 * Math.PI * r, gap = c / n, w = Math.min(gap * 0.62, 6);
    return `<svg class="ring ${cls || ""}" viewBox="0 0 100 100" data-n="${n}" data-gap="${gap}" aria-hidden="true">
      <circle class="ring-off" cx="50" cy="50" r="${r}" stroke-width="${w}" stroke-dasharray="0 ${gap}"/>
      <circle class="ring-glow" cx="50" cy="50" r="${r}" stroke-width="${w * 1.9}" stroke-dasharray="0 ${gap}"/>
      <circle class="ring-on" cx="50" cy="50" r="${r}" stroke-width="${w}" stroke-dasharray="0 ${gap}"/></svg>`;
  }
  function setRing(svg, lit) {
    const n = +svg.dataset.n, gap = +svg.dataset.gap;
    const k = Math.max(0, Math.min(n, lit));
    if (svg._lit === k) return;
    svg._lit = k;
    const dash = k ? Array(k - 1).fill(`0 ${gap}`).concat("0 9999").join(" ") : "0 9999";
    for (const c of svg.querySelectorAll(".ring-on,.ring-glow")) {
      c.setAttribute("stroke-dasharray", dash);
      c.style.visibility = k ? "" : "hidden";
    }
  }

  const FLAGS = {
    de: `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#111" d="M0 0h30v7H0z"/><path fill="#d00" d="M0 6.67h30v6.67H0z"/><path fill="#ffce00" d="M0 13.33h30V20H0z"/></svg>`,
    pl: `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#fff" d="M0 0h30v10H0z"/><path fill="#dc143c" d="M0 10h30v10H0z"/></svg>`,
  };
  const logo = (cls) => `<div class="logo ${cls || ""}" role="img" aria-label="Hallo Halo"><div class="logo-w" aria-hidden="true"><span>HALL</span><span>HAL</span></div><div class="logo-o" aria-hidden="true">${ring(30, "chase", 43)}<em></em></div></div>`;

  const STAGE_HTML = `
  <div class="bg" aria-hidden="true"><div class="bg-wall"></div><div class="bg-halo"></div><div class="beam b1"></div><div class="beam b2"></div><div class="beam b3"></div><div class="beam b4"></div><div class="bg-floor"></div><div class="bg-alarm"></div></div>
  <div class="frame">
    <section class="sc sc-title"></section>
    <section class="sc sc-round"></section>
    <section class="sc sc-game">
      <header class="qbar">
        <div class="badge">${ring(24, "", 45)}<div class="badge-t"></div></div>
        <div class="q"><p class="q-l" data-l="de" lang="de"></p><p class="q-l" data-l="pl" lang="pl"></p></div>
        <div class="clock">${ring(40, "", 45)}<div class="clock-t"></div></div>
      </header>
      <div class="board">
        <div class="lamps" data-t="0"></div>
        <div class="matrix"><div class="lip"><div class="msg"></div><div class="left"></div></div><div class="tiles"></div></div>
        <div class="lamps" data-t="1"></div>
      </div>
      <footer class="desks"><div class="desk" data-t="0"></div><div class="bank"></div><div class="desk" data-t="1"></div></footer>
    </section>
    <section class="sc sc-fintro"></section>
    <section class="sc sc-frun">
      <div class="fr-top"><div class="fr-who"></div><div class="clock big">${ring(60, "", 46)}<div class="clock-t"></div></div><div class="fr-dots"></div></div>
      <div class="fr-q"><div class="q"><p class="q-l" data-l="de" lang="de"></p><p class="q-l" data-l="pl" lang="pl"></p></div></div>
    </section>
    <section class="sc sc-fboard"></section>
    <section class="sc sc-win"></section>
    <div class="fx" aria-hidden="true"></div>
    <div class="wipe" aria-hidden="true">${"<i></i>".repeat(12)}</div>
  </div>
  <canvas class="confetti" aria-hidden="true"></canvas>`;

  // Großes X aus einzelnen Leuchtpunkten
  const BIG_X = (() => {
    const n = 15;
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.abs(x - y) < 2 || Math.abs(x + y - n + 1) < 2) d += `M${x} ${y}h0`;
    return `<svg class="bigx" viewBox="-1 -1 ${n + 1} ${n + 1}"><path d="${d}"/></svg>`;
  })();

  /* Namensschilder: eine Zeile, solange die Schrift groß genug bleibt, sonst zwei.
     Breite je Name: 0,84 em Polster plus rund 0,42 em je Zeichen. */
  function chips(ps) {
    const w = ps.map((p) => 0.84 + 0.42 * [...p.name].length), fit = (list) => (396 - 8 * (list.length - 1)) / list.reduce((a, b) => a + b, 0);
    if (fit(w) >= 26 || ps.length < 2) return { rows: [ps], f: Math.min(36, Math.max(22, fit(w))) };
    const h = Math.ceil(ps.length / 2);
    return { rows: [ps.slice(0, h), ps.slice(h)], f: Math.min(30, Math.max(20, Math.min(fit(w.slice(0, h)), fit(w.slice(h))))) };
  }

  const SCENE = { opening: "title", roundIntro: "round", duel: "game", choice: "game", play: "game", steal: "game", roundEnd: "game", finalIntro: "fintro", finalReady: "fintro", finalRun: "frun", finalReveal: "fboard", winner: "win" };

  class Stage {
    constructor(root, opt) {
      this.root = root;
      this.opt = opt || {};
      this.view = null;
      this.scene = null;
      this.shownScores = [0, 0];
      this.shownBank = 0;
      this.timers = new Set();
      root.classList.add("stage");
      root.innerHTML = STAGE_HTML;
      this.$ = (s) => root.querySelector(s);
      this.$$ = (s) => [...root.querySelectorAll(s)];
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(root);
      this.resize();
      this.clockId = setInterval(() => this.tickClock(), 80);
      this.renderTitle(null);
      this.setScene("title", true);
      if (document.fonts) document.fonts.ready.then(() => this.fitQuestions());
    }
    destroy() {
      this.ro.disconnect();
      clearInterval(this.clockId);
      this.timers.forEach(clearTimeout);
      this.stopConfetti();
      this.root.innerHTML = "";
    }
    resize() {
      const w = this.root.clientWidth, h = this.root.clientHeight;
      if (!w || !h) return;
      this.u = Math.min(w / 1920, h / 1080);
      this.root.style.setProperty("--u", this.u + "px");
      this.fitQuestions();
    }
    later(fn, ms) {
      const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
      this.timers.add(id);
    }
    set(el, html) {
      if (typeof el === "string") el = this.$(el);
      if (el._h === html) return false;
      el._h = html;
      el.innerHTML = html;
      return true;
    }

    // Hauptzeile groß, Übersetzung kleiner; im gleichwertigen Modus beide gleich
    pair(key, vars, tag) {
      const L = this.view ? this.view.lang : { both: true, primary: "de", secondary: "pl" };
      const v = (l) => (typeof vars === "function" ? vars(l) : vars);
      const a = `<span class="pr" lang="${L.primary}">${esc(tx(key, L.primary, v(L.primary)))}</span>`;
      const b = L.secondary ? `<span class="${L.both ? "pr" : "se"}" lang="${L.secondary}">${esc(tx(key, L.secondary, v(L.secondary)))}</span>` : "";
      return `<${tag || "div"} class="pair${L.both ? " both" : ""}">${a}${b}</${tag || "div"}>`;
    }

    // ---- Aktualisieren -------------------------------------------------------
    update(view) {
      const old = this.view;
      const same = old && view && old.id === view.id;
      const fresh = view && (!same || view.fxn !== old.fxn) && this.started;
      this.view = view;
      const fx = fresh && same ? view.fx : [];
      const langChanged = same && JSON.stringify(old.lang) !== JSON.stringify(view.lang);
      const scene = view ? SCENE[view.phase] : "title";
      this.started = true;
      const draw = () => this.draw(old, view, scene, fx, langChanged);
      if (scene !== this.scene) {
        this.wipeTo(scene, draw);
      } else draw();
      this.root.classList.toggle("alarm", !!view && view.phase === "steal");
      this.runFx(fx, view);
    }
    draw(old, view, scene, fx, langChanged) {
      if (this.view !== view) return; // inzwischen überholt
      if (scene !== "win") this.stopConfetti();
      if (scene === "title") this.renderTitle(view);
      else if (scene === "round") this.renderRound(view);
      else if (scene === "game") this.renderGame(old, view, fx, langChanged);
      else if (scene === "fintro") this.renderFinalIntro(view);
      else if (scene === "frun") this.renderFinalRun(old, view, langChanged);
      else if (scene === "fboard") this.renderFinalBoard(view, fx);
      else if (scene === "win") this.renderWinner(view);
      this.tickClock();
    }
    setScene(name) {
      this.scene = name;
      for (const s of this.$$(".sc")) s.classList.toggle("on", s.classList.contains("sc-" + name));
    }
    wipeTo(name, draw) {
      const w = this.$(".wipe");
      const calm = this.root.classList.contains("calm");
      this.scene = name;
      if (calm || this.opt.mini || document.hidden) { this.setScene(name); draw(); return; }
      w.classList.remove("go");
      void w.offsetWidth;
      w.classList.add("go");
      const run = (this.wipeRun = (this.wipeRun || 0) + 1);
      this.later(() => {
        if (run !== this.wipeRun) return; // eine neuere Blende läuft schon
        this.setScene(name);
        this.$(".fx").replaceChildren();
        draw();
        this.fitQuestions(); // falls der Inhalt schon vor dem Bildwechsel gezeichnet wurde
      }, 380);
      this.later(() => w.classList.remove("go"), 1100);
    }

    // ---- Szenen ----------------------------------------------------------------
    renderTitle(v) {
      const teams = v
        ? `<div class="tt">${v.teams.map((t, i) => `<div class="tt-team" style="--team:${esc(t.color)};--i:${i}">${FLAGS[t.lang]}<h2>${esc(teamName(t))}</h2><ul>${t.players.map((p) => `<li>${esc(p.name)}</li>`).join("")}</ul></div>`).join(`<div class="tt-vs">${this.pair("st.versus")}</div>`)}</div>`
        : "";
      this.set(".sc-title", `${logo(v ? "small" : "")}<div class="sub">${this.pair("st.sub")}</div>${teams}`);
    }
    renderRound(v) {
      const m = v.mult;
      const key = m <= 3 ? "st.mult" + m : "st.multN";
      const extra = v.rounds && v.round > v.rounds ? `<div class="rd-extra">${this.pair("st.sudden")}</div>` : "";
      const duel = v.teams.map((t, i) => `<div class="rd-p" style="--team:${esc(t.color)};--i:${i}">${FLAGS[t.lang]}<b>${esc(t.players[t.duel] ? t.players[t.duel].name : "")}</b></div>`).join(`<div class="rd-vs">${led.html("×", { width: 60, max: 9, align: "center" })}</div>`);
      this.set(".sc-round", `<div class="rd-ring">${ring(48, "chase", 46)}<div class="rd-n">${this.pair("st.round")}${led.html(String(v.round), { width: 220, max: 21, align: "center" })}</div></div>${extra}
        <div class="rd-mult m${Math.min(m, 3)}">${m > 1 ? `<div class="rd-x">${led.html("×" + m, { width: 170, max: 13, align: "center" })}</div>` : ""}${this.pair(key, { n: m })}</div><div class="rd-duel">${duel}</div>`);
    }

    renderGame(old, v, fx, langChanged) {
      const L = v.lang, box = this.$(".sc-game .q");
      this.set(".badge-t", `<small>${esc(tx("st.round", L.primary))}</small><strong>${v.round}</strong>`);
      setRing(this.$(".badge .ring"), v.rounds ? Math.round((24 * Math.min(v.round, v.rounds)) / v.rounds) : 24);
      this.question(box, v.question, L, langChanged);
      // Antwortfelder
      const n = v.slots.length, tiles = this.$(".tiles");
      const one = n <= 4, rows = one ? n : Math.ceil(n / 2);
      const key = v.id + v.round + v.question.de;
      if (tiles._key !== key) {
        tiles._key = key;
        tiles.className = "tiles" + (one ? " one" : "");
        tiles.style.setProperty("--rows", rows);
        tiles.innerHTML = v.slots.map((_, i) => `<div class="tile" style="--i:${i}"><div class="num">${i + 1}</div><div class="ans"></div><div class="pts"></div><div class="cover"><span>${i + 1}</span></div></div>`).join("");
        this.rows = rows;
        this.one = one;
      }
      const newly = new Set(fx.filter((f) => f.slot != null).map((f) => f.slot));
      [...tiles.children].forEach((el, i) => {
        const a = v.slots[i];
        el.classList.toggle("open", !!a);
        el.classList.toggle("late", !!a && !a.scored);
        if (!a) { el.classList.remove("flash"); this.set(el.querySelector(".ans"), ""); this.set(el.querySelector(".pts"), ""); return; }
        const changed = this.set(el.querySelector(".ans"), this.answer(a, L, one ? 1036 : 520, rows));
        this.set(el.querySelector(".pts"), led.html(String(a.points), { width: 108, max: rows > 3 ? 7.6 : 8.6, align: "right" }));
        if (newly.has(i)) { el.classList.remove("flash", "turn"); void el.offsetWidth; el.classList.add("flash"); }
        else if (changed && langChanged) { el.classList.remove("flash", "turn"); void el.offsetWidth; el.classList.add("turn"); }
      });
      const hidden = v.slots.filter((s) => !s).length;
      this.set(".sc-game .left", this.pair(hidden ? "st.left" : "st.all", { n: hidden }));
      this.set(".sc-game .msg", this.message(v));
      // Fehlerlampen am Rand des Teams, das spielt
      const striker = v.phase === "steal" ? 1 - v.active : v.phase === "play" ? v.active : null;
      for (const el of this.$$(".lamps")) {
        const t = +el.dataset.t, lit = striker === t ? v.strikes : 0;
        this.set(el, Array.from({ length: v.maxStrikes }, (_, i) => `<div class="lamp${i < lit ? " on" : ""}">${led.html("✕", { width: 60, max: 12, align: "center" })}</div>`).join(""));
        el.style.setProperty("--k", v.maxStrikes);
      }
      this.desks(v);
      const showResult = v.phase === "roundEnd" && v.result;
      const bankVal = showResult && v.result.winner != null ? v.result.amount : v.bank;
      this.set(".bank", `<div class="bank-l">${this.pair("st.bank")}</div><div class="bank-n"></div>${v.mult > 1 ? `<div class="bank-x m${Math.min(3, v.mult)}">×${v.mult}</div>` : ""}`);
      this.count(this.$(".bank-n"), "shownBank", null, bankVal, 9.4, 330, old && old.id === v.id && old.round === v.round && fx.length > 0);
    }
    answer(a, L, width, rows) {
      const h = 600 / rows;
      if (L.both) return `<div class="two">${led.html(a.de, { width, max: Math.min(5.4, h / 27) })}${led.html(a.pl, { width, max: Math.min(5.4, h / 27) })}</div>`;
      const main = led.html(a[L.primary], { width, max: L.secondary ? Math.min(7.4, h / 21) : Math.min(8.6, h / 17), max2: Math.min(5.2, h / 30), lines: 2, min: 4.3 });
      return main + (L.secondary ? `<small lang="${L.secondary}">${esc(a[L.secondary])}</small>` : "");
    }
    message(v) {
      const name = (l) => (v.active == null ? "" : teamName(v.teams[v.active], l));
      const pl = v.player ? v.teams.flatMap((t) => t.players).find((p) => p.id === v.player) : null;
      let key = null, vars = {};
      if (v.phase === "duel") { key = v.buzzed == null ? "st.duel" : "st.answers"; vars = { p: pl && pl.name }; }
      else if (v.phase === "choice") { key = "st.choice"; vars = (l) => ({ t: name(l) }); }
      else if (v.phase === "play") { key = "st.turn"; vars = { p: pl && pl.name }; }
      else if (v.phase === "steal") { key = "st.steal"; vars = (l) => ({ t: name(l) }); }
      else if (v.result) {
        key = { void: "st.void", stolen: "st.stolen", defended: "st.defended", cleared: "st.won" }[v.result.reason];
        vars = (l) => ({ t: v.result.winner == null ? "" : teamName(v.teams[v.result.winner], l), n: v.result.amount });
      }
      if (!key) return "";
      const L = v.lang, val = (l) => tx(key, l, typeof vars === "function" ? vars(l) : vars);
      if (L.both) return `<div class="msg2">${led.html(val("de"), { width: 590, max: 3.6 })}${led.html(val("pl"), { width: 590, max: 3.6 })}</div>`;
      return led.html(val(L.primary), { width: L.secondary ? 820 : 1380, max: 4.3 }) + (L.secondary ? `<small lang="${L.secondary}">${esc(val(L.secondary))}</small>` : "");
    }
    desks(v) {
      v.teams.forEach((t, i) => {
        const el = this.$(`.desk[data-t="${i}"]`);
        const on = v.active === i && v.phase !== "roundEnd";
        el.style.setProperty("--team", t.color);
        el.classList.toggle("on", on);
        el.classList.toggle("won", v.phase === "roundEnd" && !!v.result && v.result.winner === i);
        const c = chips(t.players), chip = (p) => `<li class="${v.player === p.id ? "now" : v.phase === "duel" && t.duel === t.players.indexOf(p) ? "duel" : ""}">${esc(p.name)}</li>`;
        const list = c.rows.map((r) => `<ul>${r.map(chip).join("")}</ul>`).join("");
        if (this.set(el, `<div class="desk-h">${FLAGS[t.lang]}<h2>${esc(teamName(t))}</h2></div><div class="chips2" style="--f:${c.f.toFixed(1)}">${list}</div><div class="score"></div>`)) el.querySelector(".score")._v = null;
        this.count(el.querySelector(".score"), "shownScores", i, t.score, 8.6, 206, true);
      });
    }
    // Zählwerk
    count(el, store, i, target, max, width, animate) {
      const get = () => (i == null ? this[store] : this[store][i]);
      const put = (n) => { if (i == null) this[store] = n; else this[store][i] = n; };
      const paint = (n) => { el._v = n; el.innerHTML = led.html(String(n), { width, max, align: i == null ? "center" : "right" }); };
      const from = get();
      clearInterval(el._t);
      if (!animate || from === target || this.opt.mini || this.root.classList.contains("calm") || document.hidden) { put(target); if (el._v !== target) paint(target); return; }
      const t0 = performance.now(), dur = Math.min(1500, 350 + Math.abs(target - from) * 12);
      paint(from);
      el._t = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / dur), n = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
        put(n);
        if (el._v !== n) paint(n);
        if (k === 1) clearInterval(el._t);
      }, 45);
    }

    // ---- Frage mit gleitendem Sprachwechsel ----------------------------------------
    question(box, q, L, animate) {
      const ps = [...box.querySelectorAll(".q-l")];
      const before = animate && !this.opt.mini && !this.root.classList.contains("calm") ? ps.map((p) => (p.offsetParent ? p.getBoundingClientRect() : null)) : null;
      for (const p of ps) {
        const l = p.dataset.l;
        p.textContent = q ? q[l] : "";
        p.className = "q-l " + (L.both ? "eq" : l === L.primary ? "pr" : l === L.secondary ? "se" : "off");
      }
      box.classList.toggle("both", L.both);
      this.fit(box);
      if (before)
        ps.forEach((p, i) => {
          const a = before[i], b = p.offsetParent ? p.getBoundingClientRect() : null;
          if (!b) return;
          if (!a) { p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); return; }
          const s = parseFloat(p._fs0 || 1);
          p.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${s})`, opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: 650, easing: "cubic-bezier(.3,.9,.3,1)" });
        });
    }
    fit(box) {
      if (!box || !box.clientHeight || !this.u) return;
      const big = !!box.closest(".fr-q"), both = box.classList.contains("both");
      const top = big ? 128 : both ? 66 : 84, floor = 30;
      // Eine noch laufende Umschaltbewegung verfälscht die Messung
      const ps = [...box.querySelectorAll(".q-l")];
      ps.forEach((p) => p.getAnimations().forEach((a) => a.cancel()));
      const old = ps.map((p) => p._size || 0);
      const apply = (fs) => ps.forEach((p) => {
        const size = p.classList.contains("se") ? Math.max(38, fs * 0.56) : fs;
        p._size = size;
        p.style.fontSize = (size * this.u).toFixed(2) + "px";
      });
      for (let fs = top; fs >= floor; fs -= 2) {
        apply(fs);
        if (box.scrollHeight <= box.clientHeight + 1 && ps.every((p) => p.scrollWidth <= p.clientWidth + 1)) break;
      }
      ps.forEach((p, i) => (p._fs0 = old[i] && p._size ? old[i] / p._size : 1));
    }
    fitQuestions() {
      if (this.$) for (const b of this.$$(".q")) this.fit(b);
    }

    // ---- Uhr ----------------------------------------------------------------------
    tickClock() {
      const v = this.view;
      for (const el of this.$$(".clock")) {
        const t = v && v.timer;
        el.classList.toggle("on", !!t);
        if (!t) continue;
        const left = HH.engine.timerLeft(t, Date.now()), n = +el.querySelector(".ring").dataset.n;
        const secs = Math.ceil(left / 1000);
        setRing(el.querySelector(".ring"), Math.ceil((n * left) / t.total));
        el.classList.toggle("hot", left <= Math.min(3000, t.total / 2) && (t.since != null || t.expired));
        el.classList.toggle("idle", t.since == null && !t.expired);
        const txt = el.querySelector(".clock-t");
        if (txt._v !== secs) { txt._v = secs; txt.innerHTML = led.html(String(secs), { width: 90, max: 9, align: "center" }); }
      }
    }

    // ---- Finale ----------------------------------------------------------------------
    renderFinalIntro(v) {
      const f = v.final, t = v.teams[f.team], who = (id) => (t.players.find((p) => p.id === id) || {}).name || "";
      const solo = f.players[0] === f.players[1];
      const p = (i) => `<div class="fi-p${v.phase === "finalReady" && f.run === i ? " now" : ""}"><span>${i + 1}</span><b>${esc(who(f.players[i]))}</b></div>`;
      let line;
      if (v.phase === "finalIntro") line = this.pair("st.finalists", { n: f.target });
      else if (f.run === 0) line = this.pair("st.ready1", { p: who(f.players[0]) }) + (solo ? "" : `<div class="fi-out">${this.pair("st.out", { p: who(f.players[1]) })}</div>`);
      else line = solo ? this.pair("st.ready1", { p: who(f.players[1]) }) : this.pair("st.ready2", { p: who(f.players[1]) });
      this.set(".sc-fintro", `<div class="fi-title">${ring(56, "chase", 47)}${this.pair("st.final", null, "h1")}</div>
        <div class="fi-team" style="--team:${esc(t.color)}">${FLAGS[t.lang]}<h2>${esc(teamName(t))}</h2></div>
        <div class="fi-players">${solo ? p(0) : p(0) + p(1)}</div><div class="fi-line">${line}</div>`);
    }
    renderFinalRun(old, v, langChanged) {
      const f = v.final, t = v.teams[f.team], p = t.players.find((x) => x.id === f.players[f.run]);
      this.set(".fr-who", `${FLAGS[t.lang]}<b>${esc(p ? p.name : "")}</b>`);
      this.set(".fr-dots", f.done.map((d, i) => `<i class="${d ? "done" : ""}${i === f.cur && f.question ? " cur" : ""}">${i + 1}</i>`).join(""));
      const box = this.$(".fr-q .q");
      const q = f.question || { de: tx("st.doneRun", "de"), pl: tx("st.doneRun", "pl") };
      const changed = box._q !== q.de;
      box._q = q.de;
      this.question(box, q, v.lang, langChanged);
      if (changed && !this.opt.mini) box.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 160 });
    }
    renderFinalBoard(v, fx) {
      const f = v.final, L = v.lang, t = v.teams[f.team], who = (id) => (t.players.find((p) => p.id === id) || {}).name || "";
      const el = this.$(".sc-fboard");
      const cell = (c, i, r) => {
        const last = f.step > 0 && Math.floor((f.step - 1) / 10) === r && Math.floor(((f.step - 1) % 10) / 2) === i;
        const second = L.secondary && c ? `<small>${esc(L.both ? c.pl : c[L.secondary])}</small>` : "";
        return `<div class="fc${c ? " open" : ""}${last && f.step % 2 && fx.length ? " in" : ""}">${c ? led.html(c[L.primary], { width: 430, max: 4.7, lines: 2, min: 3.6, max2: 3.4 }) + second : ""}</div>
          <div class="fp${c && c.points != null ? " open" : ""}${last && f.step % 2 === 0 && fx.length ? " in" : ""}">${led.html(c && c.points != null ? String(c.points) : "", { width: 92, max: 6.6, align: "right" })}</div>`;
      };
      const rows = f.rows.map((r, i) => {
        const q = L.both ? `<b>${esc(r.de)}</b><b>${esc(r.pl)}</b>` : `<b>${esc(r[L.primary])}</b>${L.secondary ? `<small>${esc(r[L.secondary])}</small>` : ""}`;
        const top = r.top ? `<div class="ft">${this.pair("st.top")}<span>${esc(r.top[L.primary])}${L.secondary ? " / " + esc(r.top[L.secondary]) : ""}: ${r.top.points}</span></div>` : "";
        return `<div class="fq">${top || q}</div>${cell(r.cells[0], i, 0)}${cell(r.cells[1], i, 1)}`;
      });
      this.set(el, `<div class="fb-head"><div class="fb-title">${FLAGS[t.lang]}${this.pair("st.final")}</div><h3>${esc(who(f.players[0]))}</h3><h3>${esc(who(f.players[1]))}</h3></div>
        <div class="fb-grid">${rows.join("")}</div>
        <div class="fb-foot${f.total >= f.target ? " hit" : ""}"><div class="fb-bar">${Array.from({ length: 40 }, (_, k) => `<i class="${f.total >= ((k + 1) / 40) * f.target ? "on" : ""}"></i>`).join("")}</div>
        <div class="fb-goal">${this.pair("st.goal", { n: f.target })}</div><div class="fb-total">${led.html(String(f.total), { width: 250, max: 12, align: "right" })}</div></div>`);
    }
    renderWinner(v) {
      const t = v.teams[v.winner], f = v.final, who = (id) => (t.players.find((p) => p.id === id) || {}).name || "";
      const line = f ? this.pair(f.won ? "st.jackpot" : "st.nojackpot", { n: f.total }) : this.pair("st.congrats");
      const names = f && f.won ? [...new Set(f.players)].map(who) : t.players.map((p) => p.name);
      this.set(".sc-win", `<div class="wn-ring">${ring(64, "chase", 47)}<div class="wn-flag">${FLAGS[t.lang]}</div></div>
        <div class="wn-l">${this.pair("st.winner")}</div>
        <div class="wn-t">${led.html(teamName(t, v.lang.both ? t.lang : v.lang.primary), { width: 1500, max: 18, align: "center" })}</div>
        <div class="wn-n" style="--team:${esc(t.color)}">${names.map((n) => `<b>${esc(n)}</b>`).join("")}</div><div class="wn-j">${line}</div>
        <div class="wn-s">${v.teams.map((x) => `<span>${esc(teamName(x))} <b>${x.score}</b></span>`).join("")}</div>`);
      if (!f || f.won !== false) this.startConfetti(v.teams.map((x) => x.color));
    }

    // ---- Effekte -----------------------------------------------------------------------
    runFx(list, v) {
      if (v && v.phase !== "steal") this.$$(".ov-steal").forEach((x) => x.remove());
      let at = 0;
      for (const fx of list) {
        this.later(() => this.oneFx(fx, v), at);
        at += HH.sound.GAP[fx.type] || 0;
      }
    }
    overlay(cls, html, ms) {
      const el = document.createElement("div");
      el.className = "ov " + cls;
      el.innerHTML = html;
      this.$(".fx").append(el);
      this.later(() => el.remove(), ms);
    }
    oneFx(fx, v) {
      if (fx.type === "wrong") this.overlay("ov-x", BIG_X, 1050);
      else if (fx.type === "steal")
        this.overlay("ov-steal", `<div class="ov-bar">${this.pair("st.stealBig")}<div class="ov-sub">${this.pair("st.stealSub", { n: v.bank * v.mult })}</div></div>`, 2500);
      else if (fx.type === "buzz") {
        const t = v.teams[fx.team], p = t.players[t.duel];
        this.overlay("ov-buzz " + (fx.team ? "r" : "l"), `<div style="--team:${esc(t.color)}">${FLAGS[t.lang]}<b>${esc(p ? p.name : "")}</b></div>`, 1300);
      } else if (fx.type === "timeout") this.overlay("ov-time", this.pair("st.timeup"), 1200);
      else if (fx.type === "duplicate") { this.root.classList.remove("dup"); void this.root.offsetWidth; this.root.classList.add("dup"); }
      else if (fx.type === "finalPoints" && fx.reached) { this.startConfetti(v.teams.map((x) => x.color), 3500); }
      else if (fx.type === "winner" && fx.again) this.startConfetti(v.teams.map((x) => x.color));
    }

    startConfetti(colors, ms) {
      if (this.opt.mini || this.root.classList.contains("calm")) return;
      this.stopConfetti();
      const c = this.$(".confetti"), g = c.getContext("2d");
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = (c.width = this.root.clientWidth * dpr), h = (c.height = this.root.clientHeight * dpr), s = h / 1080;
      const pal = colors.concat("#ffb52e", "#fff4dc", "#ffd986", "#2fb3b0"), end = ms ? performance.now() + ms : Infinity;
      const mk = (y) => ({ x: Math.random() * w, y: y == null ? -Math.random() * h : y, r: (5 + Math.random() * 8) * s, vx: (Math.random() - 0.5) * 2 * s, vy: (2.2 + Math.random() * 3.4) * s, a: Math.random() * 6.3, va: (Math.random() - 0.5) * 0.22, c: pal[Math.floor(Math.random() * pal.length)] });
      const ps = Array.from({ length: 230 }, () => mk());
      c.style.display = "block";
      let last = performance.now();
      const loop = (now) => {
        const k = Math.min(3, (now - last) / 16.7);
        last = now;
        g.clearRect(0, 0, w, h);
        let alive = 0;
        for (const p of ps) {
          p.x += (p.vx + Math.sin(p.a) * s) * k;
          p.y += p.vy * k;
          p.a += p.va * k;
          if (p.y > h + 20) { if (now < end) Object.assign(p, mk(-20)); else continue; }
          alive++;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.a);
          g.scale(1, Math.cos(p.a * 2));
          g.fillStyle = p.c;
          g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
          g.restore();
        }
        if (alive) this.raf = requestAnimationFrame(loop);
        else this.stopConfetti();
      };
      this.raf = requestAnimationFrame(loop);
    }
    stopConfetti() {
      cancelAnimationFrame(this.raf);
      const c = this.$ && this.$(".confetti");
      if (c) c.style.display = "none";
    }
  }

  HH.Stage = Stage;
  HH.led = led;
  HH.art = { ring, setRing, logo, FLAGS };
})();
