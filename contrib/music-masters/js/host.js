/* Regiepult der Moderation: Lösung, Bedienfelder je Spielphase, Spieler, Ton. Im Einzelbildschirm als schmale Leiste ohne Lösungen. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const E = MM.engine,
    C = MM.catalog,
    { esc } = MM.text,
    { icon, mark } = MM.icons,
    ST = MM.store;
  const set = ST.settings;
  const T = (k, p) => MM.i18n.t(k, set.host, p);
  const H = (k, p) => esc(T(k, p));
  const at = () => (set.host === "pl" ? 1 : 0);
  const song = (id) => ST.library.song(id);
  const genre = (g) => (C.GENRES[g] || [g, g])[at()];
  const catName = (id) => {
    const c = C.cat(id);
    return set.host === "pl" ? c.pl : c.de;
  };
  const decName = (d) => T("dec." + d);
  const keyName = (k) =>
    k === " "
      ? T("key.space")
      : k === "enter"
        ? "Enter"
        : k === "escape"
          ? "Esc"
          : k.length === 1
            ? k.toUpperCase()
            : k.replace(/^arrow/, "");
  const cap = (id) => `<kbd>${esc(keyName(set.keys[id]))}</kbd>`;
  const digit = (i) => (i === 9 ? "0" : String(i + 1));
  const btn = (label, act, o) => {
    o = o || {};
    return `<button type="button" class="btn ${o.cls || ""}" data-do="${act}" ${o.x != null ? `data-x="${esc(JSON.stringify(o.x))}"` : ""} ${o.off ? "disabled" : ""} ${o.title ? `title="${esc(o.title)}"` : ""} ${o.on != null ? `aria-pressed="${!!o.on}"` : ""}>${o.icon ? icon(o.icon) : ""}<span>${label}</span>${o.key ? cap(o.key) : o.cap ? `<kbd>${o.cap}</kbd>` : ""}</button>`;
  };
  const seg = (name, opts, cur, cls) =>
    `<div class="seg ${cls || ""}" role="group" aria-label="${H(name)}">${opts.map(([v, label, act]) => `<button type="button" data-do="${act}" data-x="${esc(JSON.stringify(v))}" aria-pressed="${v === cur}">${label}</button>`).join("")}</div>`;
  const who = (s, id) => {
    const p = E.player(s, id);
    return p ? `<b class="who" style="--c:${esc(p.color)}">${esc(p.name)}</b>` : "";
  };
  // Satz mit farbigem Namen
  const say = (s, k, id) => H(k, { a: "\u0001" }).replace("\u0001", who(s, id));

  const isLast = (s) => {
    const r = E.round(s);
    return (
      !!r && r.type !== "final" && s.qi + 1 >= (r.type === "category" ? r.turns : r.items.length)
    );
  };
  // Beschriftung der Haupttaste (Enter)
  function goLabel(s) {
    const p = s.phase,
      q = s.q;
    if (p === "ready") return T("h.play");
    if (p === "play")
      return q.kind === "seconds"
        ? null
        : E.COLLECT.includes(q.kind)
          ? T("h.go.collect")
          : T("h.solve");
    if (p === "answer" || p === "frun" || p === "board") return null;
    if (p === "reveal")
      return q.kind === "tie"
        ? T("h.resume")
        : isLast(s)
          ? T("i.standings")
          : T(q.kind === "category" ? "h.go.revealcat" : "h.go.reveal");
    if (p === "standings" && s.ri + 1 >= s.rounds.length) return T("h.go.laststand");
    if (p === "fdone" && s.fin.fi + 1 >= s.fin.runs.length) return T("h.go.fdonelast");
    return T("h.go." + p);
  }
  const verdict = (s) => {
    const buzz = s.q && s.q.kind === "buzz";
    return `<div class="verdict">${buzz ? btn(H("h.rightboth"), "judge", { x: { ok: true, artist: true }, cls: "ok big", key: "bonus" }) : ""}${btn(H(buzz ? "h.titleonly" : "h.right"), "judge", { x: { ok: true }, cls: "ok big", key: "right" })}${btn(H("h.wrong"), "judge", { x: { ok: false }, cls: "bad big", key: "wrong" })}${btn(H("h.none"), "judge", { x: { ok: null }, cls: "", key: "none" })}</div>`;
  };
  const playerKeys = (s, list, act, o) =>
    `<div class="pkeys">${s.players
      .map((p, i) => {
        const ok = list.includes(p.id);
        return `<button type="button" class="pkey ${o && o.on && o.on.includes(p.id) ? "sel" : ""}" data-do="${act}" data-x='"${p.id}"' style="--c:${esc(p.color)}" ${ok ? "" : "disabled"}><kbd>${digit(i)}</kbd><span>${esc(p.name)}</span></button>`;
      })
      .join("")}</div>`;
  const decShort = (d) => (d >= 2000 ? d : String(d).slice(2)) + (set.host === "pl" ? "" : "er");

  // ---- Bedienfeld in der Mitte -------------------------------------------------------
  function controls(s, a) {
    const p = s.phase,
      q = s.q,
      m = s.music;
    let say_ = "",
      body = "",
      more = [];
    if (p === "board") {
      say_ = say(s, "h.pick", s.turn);
      body = `<div class="cats">${E.round(s)
        .boards[s.board.bi].map((x, i) =>
          btn(
            `${esc(catName(x.c))}<small>${esc(song(x.s) ? song(x.s).title : "")}</small>`,
            "pickCat",
            { x: i, icon: C.cat(x.c).icon, off: s.board.used.includes(i), cap: digit(i) }
          )
        )
        .join("")}</div>`;
    } else if (p === "bid") {
      say_ = H("h.bidhow");
      body = `<div class="matrix">${s.players.map((pl, i) => `<div class="mrow ${s.sel === pl.id ? "sel" : ""}" style="--c:${esc(pl.color)}"><button type="button" class="pkey" data-do="press" data-x='"${pl.id}"'><kbd>${digit(i)}</kbd><span>${esc(pl.name)}</span></button>${E.BIDS.map((b) => `<button type="button" class="cell" data-do="bid" data-x='${JSON.stringify({ p: pl.id, v: b })}' aria-pressed="${q.bids[pl.id] === b}">${b} s</button>`).join("")}</div>`).join("")}</div>`;
      more.push(btn(H("h.skip"), "skip", { key: "skip" }));
    } else if (p === "pair") {
      say_ = H("h.pairhow");
      body = playerKeys(
        s,
        s.players.map((x) => x.id),
        "press",
        { on: q.pair }
      );
    } else if ((p === "ready" || p === "play") && E.COLLECT.includes(q.kind)) {
      say_ = H("h.guesshow");
      body = `<div class="matrix ${q.kind}">${s.players
        .map(
          (pl, i) =>
            `<div class="mrow ${s.sel === pl.id ? "sel" : ""}" style="--c:${esc(pl.color)}"><button type="button" class="pkey" data-do="press" data-x='"${pl.id}"'><kbd>${digit(i)}</kbd><span>${esc(pl.name)}</span></button>${
              q.kind === "decade"
                ? C.DECADES.slice(1)
                    .map(
                      (d) =>
                        `<button type="button" class="cell" data-do="guess" data-x='${JSON.stringify({ p: pl.id, v: d })}' aria-pressed="${q.guesses[pl.id] === d}">${decShort(d)}</button>`
                    )
                    .join("")
                : `<input class="yearin" data-year="${pl.id}" inputmode="numeric" maxlength="4" placeholder="${H("b.year")}" aria-label="${esc(pl.name)}" value="${q.guesses[pl.id] || ""}">`
            }</div>`
        )
        .join("")}</div>`;
    } else if (p === "play") {
      const solo = q.kind === "seconds" ? q.who : q.solo;
      say_ = solo ? say(s, "h.solo", solo) : H(m.st === "done" ? "h.last" : "h.who");
      body = solo ? verdict(s) : playerKeys(s, E.openPlayers(s), "press");
    } else if (p === "answer") {
      say_ = q.over ? H("h.timeup") : say(s, "h.answering", q.who);
      body = verdict(s);
    } else if (p === "frun") {
      say_ = say(s, "h.answering", E.run(s).p);
      body = `<div class="verdict">${btn(H("h.right"), "judge", { x: { ok: true }, cls: "ok big", key: "right" })}${btn(H("h.skipf"), "skip", { cls: "big", key: "skip" })}${btn(H("h.wrong"), "judge", { x: { ok: false }, cls: "bad big", key: "wrong" })}</div>`;
    } else if (
      p === "fdone" &&
      s.timer &&
      s.timer.left <= 0 &&
      ["open", "skip"].includes(E.run(s).slots[E.run(s).cur].st)
    ) {
      say_ = H("h.last");
      more.push(btn(H("h.right"), "judge", { x: { ok: true }, cls: "ok", key: "right" }));
    } else if (p === "fdone") {
      const r = E.run(s),
        ok = r.slots.filter((x) => x.st === "ok").length,
        all = ok === r.slots.length;
      body = `<div class="won"><div>${who(s, r.p)}<em>+${ok * E.PTS.final + (all ? E.PTS.finalAll : 0)}</em></div><small>${H("known")}: ${ok} / ${r.slots.length}</small></div>`;
    } else if (p === "title") say_ = H(a.connected ? "h.start2" : "h.start1");
    else if (p === "standings") say_ = H("i.standings");
    else if (p === "bidshow")
      say_ = say(s, "h.pick2", q.who) + ` <b>${esc(T("sec" + q.bids[q.who]))}</b>`;
    else if (p === "intro")
      say_ = H("how." + E.round(s).type + "1", { n: s.cfg.rounds.final.time });
    else if (p === "format") say_ = H("fx." + s.fmt, { n: E.round(s).items[s.qi].of });
    else if (p === "lot") say_ = H("i.lot");
    else if (p === "fready") say_ = say(s, "i.fready", E.run(s).p);
    else if (["winner", "awards", "stats"].includes(p))
      more.push(
        btn(H(a.saved ? "b.saved" : "b.save"), "saveBoard", { off: a.saved, icon: "crown" })
      );
    if (p === "reveal") {
      const got = Object.entries(q.gained).filter(([, d]) => d);
      body = `<div class="won ${got.length > 3 ? "many" : ""}">${got.length ? got.map(([id, d]) => `<div>${who(s, id)}<em>${d > 0 ? "+" : "−"}${Math.abs(d)}</em></div>`).join("") : q.winner ? who(s, q.winner) : H("i.nobody")}</div>`;
      if (q.kind === "buzz" && q.winner && !q.artistOk)
        more.push(btn(H("h.bonus"), "bonus", { cls: "ok", key: "bonus" }));
      more.push(btn(H(m.st === "play" ? "h.pause" : "h.afteron"), "play", { key: "play" }));
    }
    if (p === "play" || p === "frun")
      more.unshift(
        btn(H(m.st === "play" ? "h.pause" : m.st === "done" ? "h.again" : "h.resume"), "play", {
          key: "play",
          off: q && q.kind === "seconds" && m.st === "done",
        })
      );
    if (["ready", "play", "answer", "bidshow", "pair"].includes(p))
      more.push(btn(H("h.skip"), "skip", { key: "skip" }));
    if (["ready", "answer", "bidshow"].includes(p) || (p === "play" && q.kind === "seconds"))
      more.push(btn(H("h.solve"), "solve", { key: "solve" }));
    const go = goLabel(s),
      loading = a.loading,
      bad = a.broken;
    const main = go
      ? btn(esc(loading ? T("h.loading") : go), "go", {
          cls: "go huge",
          key: p === "ready" ? "play" : "go",
          off: loading,
          icon: p === "ready" ? "vinyl" : "",
        })
      : "";
    return `<section class="ctl" data-k="ctl${p}${q ? q.kind : ""}"><p class="say">${say_ || "&nbsp;"}</p>${bad ? `<p class="warn">${H("h.broken")}</p>` : ""}${body}<div class="gorow">${main}<div class="more">${more.join("")}</div></div></section>`;
  }

  // ---- Lösung ----------------------------------------------------------------------------
  function songLine(x, s) {
    if (!x) return "";
    return `<li><b>${esc(x.title)}</b><span>${esc(x.artist)}${x.year ? ", " + x.year : ""}</span></li>`;
  }
  function solution(s) {
    const p = s.phase;
    if (s.fin && ["fready", "frun", "fdone"].includes(p)) {
      const r = E.run(s),
        cur = song(r.slots[r.cur].s);
      return `<section class="sol fin"><h2>${H("h.solution")}</h2>${p !== "fdone" && cur ? `<div class="ttl">${esc(cur.title)}</div><div class="art">${esc(cur.artist)}</div>${alts(cur)}` : ""}<ol class="hslots">${r.slots
        .map((x, i) => {
          const y = song(x.s) || { title: "–", artist: "" };
          return `<li class="${x.st} ${p === "frun" && i === r.cur ? "cur" : ""}"><i>${i + 1}</i><b>${esc(y.title)}</b><span>${esc(y.artist)}</span></li>`;
        })
        .join("")}</ol></section>`;
    }
    const x = s.q && song(s.q.s);
    if (!x) return "";
    const kind = s.q.kind,
      film = x.film
        ? set.host === "pl"
          ? `${x.film.pl} / ${x.film.de}`
          : `${x.film.de} / ${x.film.pl}`
        : "";
    const ask = { artist: "art", film: "flm", decade: "yr", year: "yr" }[kind] || "ttl";
    return `<section class="sol ask-${ask}"><h2>${H("h.solution")}<em>${H("h.nr", { n: s.no[x.id] || "–" })}</em></h2><div class="ttl">${esc(x.title)}</div><div class="art">${esc(x.artist)}</div>
      <div class="facts"><b class="yr">${x.year || "–"}</b><span>${x.genres.map((g) => esc(genre(g))).join(", ")}</span>${film ? `<span class="flm">${icon("film")} ${esc(film)}</span>` : ""}</div>${alts(x)}
      <p class="file">${H("h.file")}: ${esc(x.file ? x.file.name : "–")}${x.file ? `, ${H("l.start")} ${MM.library.clock(x.file.start)}` : ""} <button type="button" class="link" data-do="editSong" data-x='"${x.id}"'>${H("l.edit")}</button></p></section>`;
  }
  const alts = (x) => {
    const l = [...x.alts, ...x.artistAlts].filter(Boolean);
    return l.length
      ? `<p class="alts">${H("h.accept")}: ${l.map((y) => `<q>${esc(y)}</q>`).join(" ")}</p>`
      : "";
  };
  function nextUp(s) {
    const cur = s.q ? s.q.s : null,
      r = E.round(s);
    let head = T("h.next"),
      ids = [];
    if (s.phase === "board" || (r && r.type === "category" && !isLast(s))) ids = [];
    else if (r && r.items)
      ids = r.items
        .slice(s.qi + (s.q || s.phase === "standings" ? 1 : 0))
        .map((x) => x.s)
        .filter((x) => x !== cur);
    const nr = s.rounds[s.ri + 1];
    let list = ids
      .slice(0, 4)
      .map((id) => songLine(song(id), s))
      .join("");
    if (!list && nr) {
      const n = nr.items ? nr.items.map((x) => x.s) : nr.boards ? [] : [];
      head = T("h.nextround") + ": " + T("rs." + nr.type);
      list = nr.boards
        ? `<li><span>${[...new Set(nr.boards.flat().map((x) => catName(x.c)))].map(esc).join(", ")}</span></li>`
        : n
            .slice(0, 4)
            .map((id) => songLine(song(id), s))
            .join("");
      if (nr.type === "final") list = `<li><span>${H("how.final1", { n: nr.time })}</span></li>`;
    }
    return list ? `<section class="nextup"><h2>${esc(head)}</h2><ul>${list}</ul></section>` : "";
  }

  function players(s) {
    const pl = E.places(s),
      q = s.q;
    return `<section class="plist"><h2>${H("h.players")}</h2>${s.players
      .map((p, i) => {
        const locked = q && q.locked.includes(p.id),
          on =
            s.phase === "answer"
              ? q.who === p.id
              : s.phase === "board"
                ? s.turn === p.id
                : ["fready", "frun", "fdone"].includes(s.phase)
                  ? E.run(s).p === p.id
                  : q && (q.solo === p.id || (q.kind === "seconds" && q.who === p.id));
        return `<div class="prow ${on ? "on" : ""}" style="--c:${esc(p.color)}" data-k="${p.id}"><kbd>${digit(i)}</kbd><b>${esc(p.name)}</b>${locked ? `<i class="lock">${H("h.locked")}</i>` : ""}<span class="plc">${pl[p.id]}.</span><span class="sc">${p.score}</span><span class="adj"><button type="button" data-do="adjust" data-x='${JSON.stringify({ p: p.id, d: -50 })}' aria-label="${esc(p.name)} −50">−</button><button type="button" data-do="adjust" data-x='${JSON.stringify({ p: p.id, d: 50 })}' aria-label="${esc(p.name)} +50">+</button></span></div>`;
      })
      .join("")}</section>`;
  }
  const slider = (k, label) =>
    `<label class="vol"><span>${H(label)}</span><input type="range" min="0" max="1" step="0.05" value="${set[k]}" data-on="vol" data-x="${k}"></label>`;
  const LANGS = [
    ["de", "🇩🇪 Deutsch", "stageLang"],
    ["pl", "🇵🇱 Polski", "stageLang"],
    ["both", "🇩🇪🇵🇱 ", "stageLang"],
    ["auto", "🔄 ", "stageLang"],
  ];
  const langSeg = () =>
    seg(
      "lang.stage",
      LANGS.map(([v, l, a]) => [v, l + (v === "both" || v === "auto" ? H("lang." + v) : ""), a]),
      set.stage,
      "langs"
    );
  const hostSeg = () =>
    seg(
      "lang.host",
      [
        ["de", "DE", "hostLang"],
        ["pl", "PL", "hostLang"],
      ],
      set.host
    );
  const hasTimer = (s) => s.timer && ["answer", "frun", "fready"].includes(s.phase);

  // ---- Regiepult (zwei Fenster) -------------------------------------------------------------
  function desk(s, a) {
    const r = E.round(s),
      clock = hasTimer(s) || (s.phase === "play" && s.music.len);
    return `<div class="desk2" data-k="desk"><header class="topbar">${mark("dk")}<div class="where"><b>${r ? `${H("round", { n: s.ri + 1 })}: ${H("rs." + r.type)}` : "Music Masters"}</b><span>${s.q ? H(s.q.kind === "category" ? "turn" : s.q.kind === "tie" ? "rs.tie" : "song", { n: s.q.i + 1, m: s.q.of }) + (r && r.type === "challenge" && s.q.kind !== "tie" ? `, ${H("f." + s.q.kind)}` : "") : ""}</span></div>
      <button type="button" class="conn ${a.connected ? "yes" : ""}" data-do="openStage"><i></i>${H(a.connected ? "h.connected" : "h.open")}</button><div class="langbox"><small>${H("lang.stage")} ${cap("lang")}</small>${langSeg()}</div><div class="langbox"><small>${H("lang.host")}</small>${hostSeg()}</div>
      <div class="barbtns">${ST.embedded ? "" : btn(H("h.sheet"), "print", {})}${btn(H("s.modeone"), "modeOne", {})}${btn(H("h.menu"), "quit", {})}</div></header>
      <main class="cols"><div class="col left">${solution(s) || `<section class="sol empty"><h2>${H("h.solution")}</h2><p>${H("h.nosong")}</p></section>`}${nextUp(s)}</div>
      <div class="col mid"><div class="clockrow"><div class="clock ${clock ? "" : "off"}" data-keep></div><div class="clockbtns">${btn(H(s.timer && s.timer.run ? "h.tstop" : "h.tgo"), "timer", { x: { op: "toggle" }, off: !hasTimer(s), key: "timer" })}${btn("+5 s", "timer", { x: { op: "add", d: 5 }, off: !hasTimer(s) })}${btn(H("h.treset"), "timer", { x: { op: "reset" }, off: !hasTimer(s) })}</div>${btn(H("h.undo"), "undo", { key: "undo", off: !a.undo, cls: "undo" })}</div>${controls(s, a)}</div>
      <div class="col right"><section class="pv"><div class="pvbox" data-keep></div></section>${players(s)}<section class="vols">${slider("vMusic", "h.vmusic")}${slider("vSfx", "h.vsfx")}${slider("vBed", "h.vbed")}${btn(H(set.muted ? "h.unmute" : "h.mute"), "mute", { key: "mute", on: set.muted })}</section></div></main></div>`;
  }

  // ---- Leiste im Einzelbildschirm: nichts, was die Lösung verrät ----------------------------------
  function dock(s, a) {
    const p = s.phase,
      q = s.q,
      m = s.music,
      no =
        q && s.no[q.s] && p !== "reveal"
          ? s.no[q.s]
          : p === "frun" || p === "fready"
            ? s.no[E.run(s).slots[E.run(s).cur].s]
            : 0;
    let mid = "";
    const chip = (pl, i, o) =>
      `<button type="button" class="pkey ${o.sel ? "sel" : ""} ${o.done ? "done" : ""}" data-do="press" data-x='"${pl.id}"' style="--c:${esc(pl.color)}" ${o.off ? "disabled" : ""}><kbd>${digit(i)}</kbd><span>${esc(pl.name)}</span></button>`;
    if (p === "board")
      mid = `<div class="pkeys">${E.round(s)
        .boards[s.board.bi].map((x, i) =>
          btn(esc(catName(x.c)), "pickCat", {
            x: i,
            off: s.board.used.includes(i),
            cap: digit(i),
            cls: "slim",
          })
        )
        .join("")}</div>`;
    else if (p === "bid")
      mid = `<div class="pkeys">${s.players.map((pl, i) => chip(pl, i, { sel: s.sel === pl.id, done: q.bids[pl.id] })).join("")}</div><div class="cells">${E.BIDS.map((b) => btn(b + " s", "bidSel", { x: b, off: !s.sel, cls: "slim" })).join("")}</div>`;
    else if (p === "pair")
      mid = `<div class="pkeys">${s.players.map((pl, i) => chip(pl, i, { sel: q.pair.includes(pl.id) })).join("")}</div>`;
    else if ((p === "ready" || p === "play") && E.COLLECT.includes(q.kind))
      mid = `<div class="pkeys">${s.players.map((pl, i) => chip(pl, i, { sel: s.sel === pl.id, done: q.guesses[pl.id] })).join("")}</div>${
        q.kind === "decade"
          ? `<div class="cells">${C.DECADES.slice(1)
              .map((d) => btn(decShort(d), "guessSel", { x: d, off: !s.sel, cls: "slim" }))
              .join("")}</div>`
          : s.sel
            ? `<input class="yearin" data-year="${s.sel}" data-k="y${s.sel}" inputmode="numeric" maxlength="4" placeholder="${H("b.year")}" value="">`
            : ""
      }`;
    else if (p === "play" && !(q.solo || q.kind === "seconds"))
      mid = `<div class="pkeys">${s.players.map((pl, i) => chip(pl, i, { off: !E.canBuzz(s, pl.id) })).join("")}</div>`;
    else if (p === "play" || p === "answer") mid = verdict(s);
    else if (p === "frun")
      mid = `<div class="verdict">${btn(H("h.right"), "judge", { x: { ok: true }, cls: "ok", key: "right" })}${btn(H("h.skipf"), "skip", { key: "skip" })}${btn(H("h.wrong"), "judge", { x: { ok: false }, cls: "bad", key: "wrong" })}</div>`;
    else if (p === "fdone" && s.timer && s.timer.left <= 0)
      mid = btn(H("h.last"), "judge", { x: { ok: true }, cls: "ok", key: "right" });
    else if (p === "reveal" && q.kind === "buzz" && q.winner && !q.artistOk)
      mid = btn(H("h.bonus"), "bonus", { cls: "ok", key: "bonus" });
    else if (["winner", "awards", "stats"].includes(p))
      mid = btn(H(a.saved ? "b.saved" : "b.save"), "saveBoard", { off: a.saved });
    const go = goLabel(s),
      ic = (label, act, t) =>
        `<button type="button" class="ico" data-do="${act}" title="${esc(t)}" aria-label="${esc(t)}">${label}</button>`;
    return `<div class="dock" data-k="dock"><div class="dl">${no ? `<b class="no">${H("h.nr", { n: no })}</b>` : ""}${ic(icon("disco"), "dockMenu", T("h.menu"))}${ic("↶", "undo", T("h.undo"))}${ic(set.muted ? "🔇" : "🔊", "mute", T("h.mute"))}${ic({ de: "🇩🇪", pl: "🇵🇱", both: "🇩🇪🇵🇱", auto: "🔄" }[set.stage], "lang", T("lang.stage"))}</div>
      <div class="dm">${a.broken ? `<p class="warn">${H("h.broken")}</p>` : ""}${mid}</div><div class="dr">${p === "play" || p === "frun" || p === "reveal" ? btn(H(m.st === "play" ? "h.pause" : m.st === "done" ? "h.again" : "h.resume"), "play", { key: "play", off: q && q.kind === "seconds" && p === "play" }) : ""}${["ready", "play", "answer", "bid", "bidshow", "pair"].includes(p) ? btn(H("h.skipf"), "skip", { key: "skip" }) : ""}${["answer"].includes(p) ? btn(H("h.solve"), "solve", { key: "solve" }) : ""}${go ? btn(esc(a.loading ? T("h.loading") : go), "go", { cls: "go", key: p === "ready" ? "play" : "go", off: a.loading }) : ""}</div></div>`;
  }
  function dockMenu() {
    return `<h2>${H("h.menu")}</h2><div class="menugrid"><div><h3>${H("lang.stage")}</h3>${langSeg()}</div><div><h3>${H("lang.host")}</h3>${hostSeg()}</div><div><h3>${H("h.volume")}</h3>${slider("vMusic", "h.vmusic")}${slider("vSfx", "h.vsfx")}${slider("vBed", "h.vbed")}</div></div><div class="gorow">${btn(H("h.fullscreen"), "full", { key: "full" })}${ST.embedded ? "" : btn(H("h.sheet"), "print", {})}${ST.embedded ? "" : btn(H("s.modetwo"), "modeTwo", {})}${btn(H("m.menu"), "quit", {})}${btn(H("close"), "closeDialog", { cls: "go" })}</div>`;
  }

  // Druckbares Moderationsblatt: Songs nach Nummer, für das Spielen an einem einzigen Bildschirm
  function sheet(s) {
    const used = new Set(),
      row = (id, extra) => {
        const x = song(id);
        used.add(id);
        return x
          ? `<tr><td>${s.no[id]}</td><td><b>${esc(x.title)}</b>${x.alts.length ? `<br><small>${x.alts.map(esc).join("; ")}</small>` : ""}</td><td>${esc(x.artist)}</td><td>${x.year || ""}</td><td>${esc(extra || "")}</td></tr>`
          : "";
      };
    const table = (head, rows) =>
      `<h2>${esc(head)}</h2><table><thead><tr><th>Nr.</th><th>${H("l.title")}</th><th>${H("l.artist")}</th><th>${H("b.year")}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
    const parts = s.rounds.map((r, i) => {
      const head = `${T("round", { n: i + 1 })}: ${T("rs." + r.type)}`;
      if (r.items)
        return table(
          head,
          r.items
            .map((x) => {
              const y = song(x.s);
              return row(
                x.s,
                r.type === "challenge"
                  ? T("f." + x.f) +
                      (x.f === "film" && y && y.film
                        ? ": " + (set.host === "pl" ? y.film.pl : y.film.de)
                        : "")
                  : ""
              );
            })
            .join("")
        );
      if (r.boards)
        return table(
          head,
          r.boards
            .flat()
            .map((x) => row(x.s, catName(x.c)))
            .join("")
        );
      return table(
        head,
        r.sets
          .map((ids, k) =>
            ids.map((id, j) => row(id, `${T("h.set", { n: k + 1 })}, ${j + 1}`)).join("")
          )
          .join("")
      );
    });
    return `<h1>Music Masters, ${H("h.sheet")}</h1><p>${H("h.sheetnote")}</p>${parts.join("")}${s.spare.length ? table(T("h.spare"), s.spare.map((id) => row(id)).join("")) : ""}`;
  }
  MM.host = {
    desk,
    dock,
    dockMenu,
    sheet,
    T,
    H,
    btn,
    seg,
    cap,
    keyName,
    digit,
    genre,
    decName,
    langSeg,
    hostSeg,
    slider,
    goLabel,
    hasTimer,
  };
})();
