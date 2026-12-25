/* Leinwand: zeichnet ausschließlich die Ansicht aus engine.view(). Kennt keine Lösungen, die dort nicht stehen. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const { t } = MM.i18n,
    { esc } = MM.text,
    { icon, mark } = MM.icons;
  const E = MM.engine,
    C = MM.catalog;
  const FMT_ICON = {
    artist: "mic",
    title: "note",
    decade: "calendar",
    year: "calendar",
    film: "film",
    duel: "versus",
    blitz: "bolt",
  };
  const AW_ICON = {
    legend: "crown",
    fast: "bolt",
    k80: "tape",
    schlager: "heart",
    world: "globe",
    comeback: "up",
    gambler: "target",
    polish: "star",
    sniper: "target",
    brave: "mic",
    fan: "star",
    expert: "note",
  };
  const R_ICON = {
    buzz: "vinyl",
    category: "disco",
    seconds: "bolt",
    challenge: "target",
    final: "crown",
  };

  // ---- Zweisprachige Texte ---------------------------------------------------
  let mode = "auto";
  function langs(who) {
    if (mode === "de" || mode === "pl") return ["one", [mode]];
    if (mode === "both" || !who) return ["eq", ["de", "pl"]];
    return ["lead", who.lang === "pl" ? ["pl", "de"] : ["de", "pl"]];
  }
  const bold = (s) => s.replace(/\u0001(.*?)\u0002/g, "<b>$1</b>");
  function bi(key, p, who, cls) {
    const [k, ls] = langs(who);
    const q = {};
    for (const x in p || {})
      q[x] = Array.isArray(p[x])
        ? p[x].map(esc)
        : x === "a" || x === "b"
          ? "\u0001" + esc(p[x]) + "\u0002"
          : esc(p[x]);
    return `<span class="bi ${k} ${cls || ""}">${ls.map((l) => `<span lang="${l}">${bold(t(key, l, q))}</span>`).join("")}</span>`;
  }
  // Kurze Beschriftung in einer Zeile
  function duo(key, p, who) {
    const [, ls] = langs(who),
      out = [...new Set(ls.map((l) => t(key, l, p)))];
    return out.map((x) => `<span>${esc(x)}</span>`).join('<i class="dot"></i>');
  }
  const pair = (de, pl, who) => {
    const [, ls] = langs(who);
    return [...new Set(ls.map((l) => (l === "de" ? de : pl)))];
  };
  // Schriftgröße nach echter Textbreite; „wrap“ erlaubt zwei Zeilen, bevor die Schrift klein wird
  const pen = document.createElement("canvas").getContext("2d"),
    widths = new Map();
  function widthOf(s, face) {
    const k = face + s;
    if (!widths.has(k)) {
      pen.font = face === "R" ? '400 100px "MM Righteous"' : '700 100px "MM Barlow"';
      widths.set(k, Math.max(1, pen.measureText(s).width) / 100);
    }
    return widths.get(k);
  }
  function fitText(s, wide, max, min, face, wrap) {
    const one = wide / widthOf(s, face || "B"),
      size = wrap && one < wrap ? Math.min(wrap * 1.1, one * 1.7) : one;
    return `font-size:calc(${Math.max(min, Math.min(max, size)).toFixed(1)} * var(--u))`;
  }

  // Name auf dem Pult: eine oder zwei Zeilen, je nachdem, was größer wird
  function deskName(name, wide, max) {
    let best = [name],
      size = Math.min(max, wide / widthOf(name, "B"));
    for (let i = 1; i < name.length - 1; i++)
      if (/[ -]/.test(name[i])) {
        const rows = [name.slice(0, i + 1).trim(), name.slice(i + 1)],
          z = Math.min(32, ...rows.map((x) => wide / widthOf(x, "B")));
        if (z > size) {
          best = rows;
          size = z;
        }
      }
    return `<span class="nm" style="font-size:calc(${Math.max(15, size * 0.97).toFixed(1)} * var(--u))">${best.map(esc).join("<br>")}</span>`;
  }

  // ---- Bausteine ---------------------------------------------------------------
  const TICKS = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2,
      c = Math.sin(a),
      s = -Math.cos(a);
    return `<line x1="${(c * 91).toFixed(2)}" y1="${(s * 91).toFixed(2)}" x2="${(c * 97.5).toFixed(2)}" y2="${(s * 97.5).toFixed(2)}"/>`;
  }).join("");
  const record = (label, cls) => `<div class="record ${cls || ""}" data-k="record">
    <svg class="ring" viewBox="-100 -100 200 200" data-keep>${TICKS}</svg>
    <div class="disc"><div class="grooves"></div><div class="label"><div class="labelprint">${mark("lb")}</div></div></div><div class="sheen"></div>
    <div class="center">${label || ""}</div>
    <svg class="arm" viewBox="0 0 120 260"><circle cx="86" cy="30" r="24"/><circle cx="86" cy="30" r="10" class="hub"/><path d="M86 30 L80 176 L46 222"/><path class="head" d="M52 210 L36 238 L50 246 L64 220z"/></svg></div>`;
  const plate = (label, value, cls) =>
    `<div class="plate ${cls || ""}"><b>${value}</b><span>${label}</span></div>`;
  const pts = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  const hintText = (h) => {
    const g = C.GENRES[h.gen] || ["", ""];
    return pair(`${t("dec." + h.dec, "de")}, ${g[0]}`, `${t("dec." + h.dec, "pl")}, ${g[1]}`);
  };

  function desks(v, o) {
    const n = v.players.length,
      q = v.q || {},
      gains = {};
    for (const f of v.fx || [])
      if (f.type === "gain" || f.type === "loss")
        gains[f.p] = { n: f.n, d: (gains[f.p] ? gains[f.p].d : 0) + f.d };
    const active = o.active;
    return `<footer class="desks n${n} ${active ? "focus" : ""}" data-k="desks">${v.players
      .map((p) => {
        const out =
          (q.locked || []).includes(p.id) ||
          (q.eligible && !q.eligible.includes(p.id)) ||
          (v.phase === "play" && q.solo && q.solo !== p.id);
        const tag =
          q.bids && q.bids[p.id] && ["bid", "bidshow", "play", "answer"].includes(v.phase)
            ? `<em class="tag bidtag" data-k="b${q.bids[p.id]}">${q.bids[p.id]} s</em>`
            : (q.in || []).includes(p.id) && v.phase !== "reveal"
              ? '<em class="tag intag" data-k="in">✓</em>'
              : v.phase === "reveal" && q.guesses && q.guesses[p.id] != null
                ? `<em class="tag ${q.gained[p.id] ? "hit" : ""}" data-k="g">${q.kind === "decade" ? esc(t("dec." + q.guesses[p.id], "de").replace("er", "")) : q.guesses[p.id]}</em>`
                : "";
        const g = gains[p.id];
        return `<div class="desk ${active === p.id ? "on" : ""} ${out ? "out" : ""} ${(q.locked || []).includes(p.id) ? "locked" : ""}" data-k="${p.id}" data-p="${p.id}" style="--c:${esc(p.color)}">
        ${tag}${g ? `<em class="delta ${g.d < 0 ? "minus" : ""}" data-k="d${g.n}">${pts(g.d)}</em>` : ""}
        <div class="lamp"></div><div class="dtop"><span class="pl">${p.place}</span>${deskName(p.name, Math.min(330, (1832 - 16 * (n - 1)) / n) - (n > 7 ? 69 : 85), n > 7 ? 36 : 44)}</div>
        <div class="dfront"><div class="led"><i>${"8".repeat(5)}</i><b data-keep data-score="${p.id}"></b></div><div class="strip"></div></div></div>`;
      })
      .join("")}</footer>`;
  }
  function hud(v) {
    const n = v.rounds.length,
      name =
        v.type && v.ri >= 0 && v.ri < n
          ? `<div class="hround"><span class="hn">${duo("round", { n: v.ri + 1 })}</span><span class="ht">${duo("rs." + v.type)}</span></div>`
          : "<div></div>";
    let count = "";
    const q = v.q;
    if (q && q.kind !== "tie")
      count = bi(q.kind === "category" ? "turn" : "song", { n: q.i + 1, m: q.of });
    else if (v.phase === "board") count = bi("turn", { n: v.qi + 1, m: v.turns || "" });
    return `<header class="hud" data-k="hud"><div class="brand">${mark("hd")}<span>Music Masters</span></div>${name}
      <div class="hright">${count ? `<span class="count">${count}</span>` : ""}<div class="bulbs">${v.rounds.map((r, i) => `<i class="${i < v.ri ? "done" : i === v.ri ? "now" : ""}"></i>`).join("")}</div></div></header>`;
  }

  // ---- Szenen --------------------------------------------------------------------
  const P = (v, id) => v.players.find((p) => p.id === id);
  const S = {
    wait: () =>
      `<div class="titlecard"><div class="bigmark">${record("", "spin")}</div><div class="logo"><h1>Music Masters</h1><h2>Mistrzowie Muzyki</h2><p>${bi("i.wait")}</p></div></div>`,
    menu: () =>
      `<div class="menucard"><div class="bigmark">${record("", "spin")}</div><div class="logo"><h1>Music Masters</h1><h2>Mistrzowie Muzyki</h2></div></div>`,
    title: () =>
      `<div class="titlecard"><div class="bigmark">${record("", "spin")}</div><div class="logo"><h1>Music Masters</h1><h2>Mistrzowie Muzyki</h2><p>${bi("ready.title")}</p></div></div>`,
    intro(v) {
      const r = v.type,
        X = E.PTS,
        plates = {
          buzz: [
            ["p.title", "+" + X.title],
            ["p.artist", "+" + X.artist],
            ["p.wrong", "−50"],
          ],
          category: [
            ["p.solo", "+" + X.cat],
            ["p.steal", "+" + X.steal],
          ],
          seconds: E.BIDS.map((b) => ["sec" + b, "+" + X.bid[b]]),
          challenge: [],
          final: [
            ["p.song", "+" + X.final],
            ["p.all7", "+" + X.finalAll],
          ],
        }[r];
      const two = r === "buzz" && v.answer !== 5 ? "how.buzz2n" : `how.${r}2`;
      return `<div class="intro"><div class="inum">${icon(R_ICON[r])}<span>${duo("round", { n: v.ri + 1 })}</span></div><h1>${bi("r." + r)}</h1><div class="how">${bi(`how.${r}1`)}${bi(two, { n: v.answer })}</div>${plates.length ? `<div class="plates">${plates.map(([k, x]) => plate(duo(k), x, x[0] === "−" ? "minus" : "")).join("")}</div>` : ""}</div>`;
    },
    format(v) {
      const f = v.format.f,
        X = E.PTS;
      return `<div class="intro fmt"><div class="inum big">${icon(FMT_ICON[f])}</div><h1>${bi("f." + f)}</h1><div class="how">${bi("fx." + f, { n: v.format.of })}</div><div class="plates">${plate(duo("p.right"), "+" + (f === "duel" ? X.duel : f === "blitz" ? X.blitz : X.challenge))}${["artist", "title", "film"].includes(f) ? plate(duo("p.wrong"), "−50", "minus") : ""}</div></div>`;
    },
    board(v) {
      const who = P(v, v.turn);
      return `<div class="board"><div class="ask" style="--c:${esc(who.color)}">${bi("i.pick", { a: who.name }, who)}</div><div class="tiles c${v.board.length}">${v.board
        .map((x, i) => {
          const c = C.cat(x.c),
            names = pair(c.de, c.pl, who);
          return `<div class="tile ${x.used ? "used" : ""}" data-k="${x.c}${i}" style="--h:${c.hue};--i:${i}"><span class="num">${i + 1}</span>${icon(c.icon)}<b>${esc(names[0])}</b>${names[1] ? `<small>${esc(names[1])}</small>` : ""}</div>`;
        })
        .join("")}</div></div>`;
    },
    song(v) {
      const q = v.q,
        k = q.kind,
        a = v.phase === "answer",
        who = q.who ? P(v, q.who) : q.solo ? P(v, q.solo) : null,
        m = v.music;
      let main,
        extra = "";
      if (a) main = bi(q.over ? "i.over" : "i.answer", { a: who.name }, who);
      else if (k === "category")
        main = q.steal ? bi("i.steal") : bi("i.solo", { a: who.name }, who);
      else if (k === "seconds") main = bi("i.solo", { a: who.name }, who);
      else if (k === "title") main = bi("i.title", { a: q.artist });
      else if (k === "duel")
        main = `<span class="vs"><b style="--c:${esc(P(v, q.pair[0]).color)}">${esc(P(v, q.pair[0]).name)}</b><i>${icon("versus")}</i><b style="--c:${esc(P(v, q.pair[1]).color)}">${esc(P(v, q.pair[1]).name)}</b></span>`;
      else
        main =
          v.phase === "ready"
            ? bi("i.ready")
            : m.st === "done" && !["decade", "year"].includes(k)
              ? bi("i.done")
              : bi("i." + k);
      if (v.phase === "pair")
        main = `<span class="vs"><b style="--c:${esc(P(v, q.pair[0]).color)}">${esc(P(v, q.pair[0]).name)}</b><i>${icon("versus")}</i><b style="--c:${esc(P(v, q.pair[1]).color)}">${esc(P(v, q.pair[1]).name)}</b></span>`;
      if (k === "decade" && !a)
        extra = `<div class="decs">${C.DECADES.slice(1)
          .map(
            (d) =>
              `<span>${esc(d === 2000 ? "2000er" : d >= 2010 ? d + "er" : String(d).slice(2) + "er")}</span>`
          )
          .join("")}</div>`;
      if (k === "seconds")
        extra = `<div class="plates">${plate(duo("sec" + q.bids[q.who]), "+" + E.PTS.bid[q.bids[q.who]], "hot")}</div>`;
      const cat = q.cat ? C.cat(q.cat) : null;
      const kick = cat
        ? `${icon(cat.icon)}<span>${pair(cat.de, cat.pl, who)
            .map((x) => `<span>${esc(x)}</span>`)
            .join('<i class="dot"></i>')}</span>`
        : k === "tie"
          ? `${icon("bolt")}<span>${duo("i.tietitle")}</span>`
          : `${icon(FMT_ICON[k] || R_ICON[k] || "vinyl")}<span>${duo(FMT_ICON[k] ? "f." + k : "rs." + k)}</span>`;
      const label = a
        ? '<b class="digits" data-keep data-clock="1"></b>'
        : v.phase === "play"
          ? '<div class="eq" data-keep>' + "<i></i>".repeat(9) + "</div>"
          : "";
      return `<div class="song ${a ? "ans" : ""}" style="${who ? `--c:${esc(who.color)}` : ""}">${record(label, `${m.st === "play" ? "spin" : ""} ${a ? "count" : ""} ${q.over ? "over" : ""}`)}<div class="txt"><div class="kick">${kick}</div><div class="main" data-k="m${v.phase}${q.who || ""}${q.steal}${m.st === "done"}">${main}</div>${extra}</div></div>`;
    },
    bid(v) {
      const q = v.q,
        by = {};
      for (const [p, b] of Object.entries(q.bids)) (by[b] = by[b] || []).push(P(v, p));
      return `<div class="bidding"><div class="bidtop"><div class="kick hint">${duo("i.hint")}<b>${hintText(q.hint).map(esc).join('<i class="dot"></i>')}</b></div><div class="main">${bi("i.bid")}</div></div><div class="ladder">${E.BIDS.map((b, i) => `<div class="rung r${b} ${by[b] ? "lit" : ""}" style="--n:${i}"><div class="chips">${(by[b] || []).map((p) => `<span class="chip" data-k="${p.id}" style="--c:${esc(p.color)}">${esc(p.name)}</span>`).join("")}</div><div class="bar"><b>${b}</b><small>${duo("sec" + b).replace(/\d+ /g, "")}</small></div><div class="worth">+${E.PTS.bid[b]}</div></div>`).join("")}</div></div>`;
    },
    bidshow(v) {
      const q = v.q,
        who = P(v, q.who),
        b = q.bids[q.who],
        rest = q.queue.filter((p) => !q.locked.includes(p) && p !== q.who);
      return `<div class="bidwin b${b}" data-k="bw${q.who}" style="--c:${esc(who.color)}"><div class="shock"></div><div class="shock two"></div><div class="huge">${b}</div><div class="main">${bi("i.bidwin", { a: who.name, n: MM.i18n.both("sec" + b) }, who)}</div><div class="plates">${plate(duo("points"), "+" + E.PTS.bid[b], "hot")}</div>${
        rest.length
          ? `<div class="queue">${rest
              .slice(0, 3)
              .map(
                (p) =>
                  `<span class="chip" style="--c:${esc(P(v, p).color)}">${esc(P(v, p).name)} ${q.bids[p]} s</span>`
              )
              .join("")}</div>`
          : ""
      }</div>`;
    },
    reveal(v) {
      const q = v.q,
        s = q.song,
        win = q.winner ? P(v, q.winner) : null,
        hits = Object.entries(q.gained || {})
          .filter(([, d]) => d > 0)
          .map(([p, d]) => [P(v, p), d]);
      const got =
        q.kind === "decade" || q.kind === "year" ? hits : win ? [[win, q.gained[win.id] || 0]] : [];
      const film = s.film ? pair(s.film.de, s.film.pl).join(" · ") : "";
      return `<div class="song solved" style="${win ? `--c:${esc(win.color)}` : ""}">${record(`<span class="yr">${s.year || ""}</span>`, `gold ${v.music.st === "play" ? "spin" : ""}`)}<div class="txt">
        <div class="stitle" style="${fitText(s.title, 1030, 124, 46, "R", 80)}">${esc(s.title)}</div><div class="sartist" style="${fitText(s.artist, 1030, 66, 34, "B", 48)}">${esc(s.artist)}</div>
        ${film && q.kind === "film" ? `<div class="sfilm">${icon("film")}<b>${esc(film)}</b></div>` : film ? `<div class="sfilm small">${icon("film")}<span>${esc(film)}</span></div>` : ""}
        <div class="got">${
          got.length
            ? got
                .slice(0, 10)
                .map(
                  ([p, d]) =>
                    `<div class="gotone ${got.length > 3 ? "tiny" : ""}" style="--c:${esc(p.color)}"><b>${esc(p.name)}</b>${d ? `<em>${pts(d)}</em>` : icon("star")}</div>`
                )
                .join("")
            : `<div class="nobody">${bi("i.nobody")}</div>`
        }</div></div></div>`;
    },
    standings(v) {
      const list = v.players.slice().sort((a, b) => a.place - b.place),
        max = Math.max(1, ...list.map((p) => p.score));
      return `<div class="stand"><h1>${bi("i.standings")}</h1><div class="rows n${list.length}">${list.map((p, i) => `<div class="row" data-k="${p.id}" style="--c:${esc(p.color)};--w:${Math.max(0.02, p.score / max)};--i:${list.length - i}"><span class="pl">${p.place}</span><b>${esc(p.name)}</b><div class="track"><i></i></div><span class="num">${p.score < 0 ? "-" : ""}${Math.abs(p.score)}</span></div>`).join("")}</div></div>`;
    },
    tie(v) {
      return `<div class="intro"><h1>${bi("i.tietitle")}</h1><div class="faces">${v.tie.ids.map((id) => `<span class="chip big" style="--c:${esc(P(v, id).color)}">${esc(P(v, id).name)}</span>`).join("")}</div><div class="how">${bi("i.lot")}</div></div>`;
    },
    finalists(v) {
      return `<div class="intro fin"><div class="inum">${icon("crown")}<span>${duo("i.finalists")}</span></div><h1>${bi("r.final")}</h1><div class="faces">${v.fin.order.map((id, i) => `<div class="face" style="--c:${esc(P(v, id).color)};--i:${i}"><b>${esc(P(v, id).name)}</b><span class="num">${P(v, id).score}</span></div>`).join("")}</div><div class="how">${bi("how.final1", { n: v.fin.time })}${bi("how.final2")}</div></div>`;
    },
    final(v) {
      const f = v.fin,
        p = P(v, f.p),
        ph = v.phase,
        ok = f.slots.filter((x) => x.st === "ok").length;
      return `<div class="finale ${ph}" style="--c:${esc(p.color)}"><div class="fhead">${ph === "fready" ? bi("i.fready", { a: p.name }, p) : ph === "fdone" ? `<b class="fname">${esc(p.name)}</b>${f.bonus ? bi("i.bonus", null, p) : ""}<em>${pts(f.pts + f.bonus)}</em>` : `<b class="fname">${esc(p.name)}</b>`}</div>
        ${ph === "fdone" ? "" : `<div class="fclock"><i>${"88"}</i><b data-keep data-clock="1"></b></div>`}
        <div class="slots">${f.slots.map((s, i) => `<div class="slot ${s.st} ${ph === "frun" && i === f.cur ? "cur" : ""}" data-k="s${i}" style="--i:${i}"><div class="sd"><span>${i + 1}</span><em>${s.st === "ok" ? "✓" : s.st === "bad" ? "✕" : s.st === "skip" ? "↻" : ""}</em></div>${s.title ? `<div class="sl"><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div>` : ""}</div>`).join("")}</div>
        <div class="fbar"><i data-bar="1"></i>${Array.from({ length: 7 }, (_, i) => `<u class="${i < ok ? "ok" : ""}"></u>`).join("")}</div></div>`;
    },
    winner(v) {
      const list = v.players.slice().sort((a, b) => a.place - b.place),
        top = list.slice(0, 3),
        st = (id) => v.stats.find((x) => x.id === id);
      const col = (p, i) =>
        p
          ? `<div class="pod p${i}" style="--c:${esc(p.color)}"><div class="podname">${i === 0 ? icon("crown") : ""}<b style="${fitText(p.name, i ? 410 : 500, i ? 62 : 90, 30, "R")}">${esc(p.name)}</b></div><div class="block"><span class="pl">${p.place}</span><span class="num">${p.score}</span><small>${duo("known")}: ${st(p.id).ok}</small></div></div>`
          : "";
      return `<div class="podium"><h1>${bi("i.winner", { a: list[0].name }, list[0])}</h1><div class="pods">${col(top[1], 1)}${col(top[0], 0)}${col(top[2], 2)}</div>${
        list.length > 3
          ? `<div class="others">${list
              .slice(3)
              .map(
                (p) =>
                  `<span style="--c:${esc(p.color)}"><i>${p.place}</i><b>${esc(p.name)}</b> ${p.score}</span>`
              )
              .join("")}</div>`
          : ""
      }</div>`;
    },
    awards(v) {
      const n = v.awards.length,
        cols = n <= 4 ? 2 : n <= 9 ? 3 : 4,
        rows = Math.ceil(n / cols),
        room = cols === 4 ? 290 : cols === 3 ? 425 : 700,
        tight = rows > 3;
      return `<div class="awards"><h1>${bi("i.awards")}</h1><div class="acards ${tight ? "tight" : ""}" style="--cols:${cols};--rows:${rows}">${v.awards
        .map((a, i) => {
          const p = P(v, a.p),
            names = pair(
              ...["de", "pl"].map((l) => t("a." + a.key, l, a.g && { g: C.GENRES[a.g] })),
              p
            );
          return `<div class="acard" style="--c:${esc(p.color)};--i:${i}">${icon(AW_ICON[a.key])}<div>${names.map((x, k) => (k ? `<small>${esc(x)}</small>` : `<strong style="${fitText(x, room, tight ? 32 : 40, 17)}">${esc(x)}</strong>`)).join("")}<b style="${fitText(p.name, room, tight ? 46 : 58, 24, "R")}">${esc(p.name)}</b><em>${esc(t("av." + a.key, langs(p)[1][0], { n: String(a.v).replace(".", ",") }))}</em></div></div>`;
        })
        .join("")}</div></div>`;
    },
    stats(v) {
      const list = v.players.slice().sort((a, b) => a.place - b.place),
        two = (de, pl) =>
          pair(de, pl)
            .map((x) => `<span>${esc(x)}</span>`)
            .join(""),
        none = "<span>–</span>";
      return `<div class="awards sum"><h1>${bi("i.stats")}</h1><table class="stats n${list.length}"><thead><tr><th></th><th></th>${["points", "known", "rate", "bestdec", "bestcat"].map((k) => `<th>${two(t(k, "de"), t(k, "pl"))}</th>`).join("")}</tr></thead><tbody>${list
        .map((p, i) => {
          const s = v.stats.find((x) => x.id === p.id);
          return `<tr style="--c:${esc(p.color)};--i:${i}"><td class="pl">${p.place}</td><td class="nm">${esc(p.name)}</td><td class="num">${p.score}</td><td>${s.ok}</td><td>${Math.round(s.rate * 100)} %</td><td class="two">${s.dec ? two(t("dec." + s.dec.key, "de"), t("dec." + s.dec.key, "pl")) : none}</td><td class="two">${s.gen ? two(...C.GENRES[s.gen.key]) : none}</td></tr>`;
        })
        .join("")}</tbody></table></div>`;
    },
  };
  function sceneOf(v) {
    const p = v.phase,
      q = v.q;
    if (["fready", "frun", "fdone"].includes(p)) return ["final", "final" + v.fin.fi];
    if (p === "lot") return ["tie", "tie"];
    if (p === "bid") return ["bid", "bid" + q.i];
    if (["ready", "play", "answer", "pair"].includes(p)) return ["song", "song" + v.ri + q.kind];
    if (p === "reveal") return ["reveal", "song" + v.ri + q.kind];
    if (p === "bidshow") return ["bidshow", "bidshow" + q.i];
    return [p, p + v.ri + (v.format ? v.format.f : "")];
  }
  const moodOf = (v) => {
    const p = v.phase;
    if (["winner", "awards", "stats"].includes(p)) return "win";
    if (["finalists", "fready", "frun", "fdone"].includes(p)) return "final";
    if (p === "answer") return "answer";
    if (["bid", "bidshow"].includes(p)) return "bid";
    if (p === "reveal")
      return v.q.winner || Object.values(v.q.gained).some((d) => d > 0) ? "gold" : "idle";
    return p === "play" ? "play" : "idle";
  };

  // ---- Studio im Hintergrund ---------------------------------------------------------
  const MOODS = {
    idle: {
      beams: ["#5b3df0", "#2f6bff", "#a13df0"],
      wall: [262, 226],
      sway: 0.5,
      power: 0.5,
      floor: "#2a1b7a",
    },
    play: {
      beams: ["#2f8bff", "#8f3df0", "#f6c445"],
      wall: [280, 210],
      sway: 1.1,
      power: 0.66,
      floor: "#27208a",
    },
    answer: {
      beams: ["#ffffff", "#cfd8ff"],
      wall: [230, 220],
      sway: 0.15,
      power: 0.55,
      floor: "#1c1f66",
    },
    bid: {
      beams: ["#ff3d8b", "#7a3df0", "#ff8a3d"],
      wall: [330, 285],
      sway: 0.9,
      power: 0.66,
      floor: "#4a1466",
    },
    gold: {
      beams: ["#ffd76a", "#f6a623", "#fff1c2"],
      wall: [44, 34],
      sway: 0.8,
      power: 0.85,
      floor: "#5b3b10",
    },
    final: {
      beams: ["#ffffff", "#ffd76a", "#8aa6ff"],
      wall: [198, 236],
      sway: 0.4,
      power: 0.75,
      floor: "#2b2470",
    },
    win: {
      beams: ["#ffd76a", "#ff5a8f", "#48c8ff", "#a46bff", "#7dff9b"],
      wall: [46, -70],
      sway: 1.6,
      power: 0.95,
      floor: "#5b3b10",
    },
  };
  function studio(canvas, front, o) {
    const W = 960,
      H = 540,
      g = canvas.getContext("2d"),
      fg = front.getContext("2d");
    canvas.width = W;
    canvas.height = H;
    front.width = W;
    front.height = H;
    const dust = Array.from({ length: 46 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 0.4 + Math.random() * 1.6,
      v: 3 + Math.random() * 9,
      p: i,
    }));
    let lv = new Array(24).fill(0),
      target = null,
      last = 0,
      mood = "idle",
      power = 0.5,
      spot = null,
      paper = [],
      rain = false,
      beamHue = {};
    const beam = (color) => {
      if (beamHue[color]) return beamHue[color];
      const c = document.createElement("canvas"),
        x = c.getContext("2d");
      c.width = 260;
      c.height = 620;
      const lg = x.createLinearGradient(0, 0, 0, 620);
      lg.addColorStop(0, color + "cc");
      lg.addColorStop(0.35, color + "44");
      lg.addColorStop(1, color + "00");
      x.filter = "blur(9px)";
      x.fillStyle = lg;
      x.beginPath();
      x.moveTo(122, 0);
      x.lineTo(138, 0);
      x.lineTo(222, 620);
      x.lineTo(38, 620);
      x.fill();
      return (beamHue[color] = c);
    };
    let back = null,
      backFor = "";
    function backdrop(m) {
      if (backFor === m.floor) return back;
      back = back || document.createElement("canvas");
      back.width = W;
      back.height = H;
      const b = back.getContext("2d"),
        r = b.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H * 0.45, W * 0.62);
      r.addColorStop(0, "#1c1560");
      r.addColorStop(0.55, "#0d0a38");
      r.addColorStop(1, "#050417");
      b.fillStyle = r;
      b.fillRect(0, 0, W, H);
      const f = b.createLinearGradient(0, H * 0.7, 0, H);
      f.addColorStop(0, "#050417");
      f.addColorStop(0.12, m.floor);
      f.addColorStop(1, "#07051d");
      b.fillStyle = f;
      b.fillRect(0, H * 0.7, W, H * 0.3);
      b.strokeStyle = "rgba(190,180,255,.10)";
      for (let i = -14; i <= 14; i++) {
        b.beginPath();
        b.moveTo(W / 2 + i * 26, H * 0.7);
        b.lineTo(W / 2 + i * 130, H);
        b.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const y = H * 0.7 + Math.pow(i / 7, 2) * H * 0.3;
        b.beginPath();
        b.moveTo(0, y);
        b.lineTo(W, y);
        b.stroke();
      }
      backFor = m.floor;
      return back;
    }
    function draw(now) {
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016),
        T = now / 1000,
        m = MOODS[mood],
        calm = o.calm();
      last = now;
      power += (m.power - power) * Math.min(1, dt * 3);
      const fake = target ? null : 1;
      for (let i = 0; i < 24; i++) {
        const goal = target
          ? target[i]
          : (calm
              ? 0.12
              : 0.14 + 0.1 * Math.sin(T * 1.1 + i * 0.55) * Math.sin(T * 0.37 + i * 0.2)) * fake;
        lv[i] += (goal - lv[i]) * Math.min(1, dt * (goal > lv[i] ? 26 : 9));
      }
      g.globalCompositeOperation = "source-over";
      g.drawImage(backdrop(m), 0, 0);
      // LED-Wand als Equalizer, von der Mitte nach außen
      const cols = 48,
        cw = W / cols,
        rows = 17,
        rh = (H * 0.66) / rows;
      for (let c = 0; c < cols; c++) {
        const k = Math.abs(c - (cols - 1) / 2) | 0,
          h = Math.min(rows, Math.round(lv[Math.min(23, k)] * rows * 1.05)),
          hue = m.wall[0] + ((m.wall[1] - m.wall[0]) * k) / 24;
        for (let r = 0; r < rows; r++) {
          const on = r < h;
          g.fillStyle = on
            ? `hsla(${hue},92%,${52 + r * 1.5}%,${0.2 + 0.32 * power})`
            : "rgba(120,110,230,.045)";
          g.fillRect(c * cw + 2, H * 0.7 - (r + 1) * rh + 1.5, cw - 4, rh - 3);
        }
        if (h) {
          g.fillStyle = `hsla(${hue},90%,55%,${0.07 * power})`;
          g.fillRect(c * cw + 2, H * 0.7, cw - 4, h * 6);
        }
      }
      // Scheinwerfer
      g.globalCompositeOperation = "lighter";
      const n = 8;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W,
          dir = i % 2 ? 1 : -1;
        let a = calm
          ? dir * 0.12
          : Math.sin(T * m.sway * (0.6 + (i % 3) * 0.17) + i * 1.7) * 0.42 * dir;
        if (spot != null && (mood === "answer" || mood === "final"))
          a = Math.atan2(x - spot * W, H * 0.82);
        g.save();
        g.globalAlpha =
          power *
          (0.55 + 0.3 * (lv[2 + (i % 4)] || 0)) *
          (spot != null && mood === "answer" && Math.abs(x - spot * W) > W * 0.3 ? 0.35 : 1);
        g.translate(x, -14);
        g.rotate(a);
        g.drawImage(beam(m.beams[i % m.beams.length]), -130, 0);
        g.restore();
      }
      for (const d of dust) {
        d.y -= d.v * dt * (calm ? 0.4 : 1);
        if (d.y < -4) {
          d.y = H;
          d.x = Math.random() * W;
        }
        g.fillStyle = `rgba(255,240,200,${0.1 + 0.16 * Math.abs(Math.sin(T * 0.8 + d.p))})`;
        g.fillRect(d.x + Math.sin(T * 0.4 + d.p) * 8, d.y, d.s, d.s);
      }
      // Konfetti
      if (rain && !calm) {
        if (paper.length < 130 && Math.random() < 0.6)
          paper.push({
            x: Math.random() * W,
            y: -10,
            vx: (Math.random() - 0.5) * 26,
            vy: 42 + Math.random() * 60,
            r: Math.random() * 6,
            w: 4 + Math.random() * 5,
            c: ["#ffd76a", "#ff5a8f", "#48c8ff", "#a46bff", "#fff"][(Math.random() * 5) | 0],
          });
      } else if (!paper.length)
        return void (fg.dirty && (fg.clearRect(0, 0, W, H), (fg.dirty = false)));
      fg.clearRect(0, 0, W, H);
      fg.dirty = true;
      paper = paper.filter((c) => c.y < H + 12);
      for (const c of paper) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.r += dt * 5;
        fg.save();
        fg.translate(c.x, c.y);
        fg.rotate(c.r * 0.6);
        fg.scale(1, Math.cos(c.r));
        fg.fillStyle = c.c;
        fg.fillRect(-c.w / 2, -c.w / 3, c.w, c.w * 0.66);
        fg.restore();
      }
    }
    return {
      draw,
      set(md, s, r) {
        mood = md;
        spot = s;
        rain = !!r;
        if (md !== "win") paper = [];
      },
      levels(a) {
        target = a;
      },
      get lv() {
        return lv;
      },
    };
  }

  // ---- Bühne -----------------------------------------------------------------------------
  function create(el, opt) {
    opt = opt || {};
    let v = null,
      last = null,
      scene = "",
      raf = 0,
      lastFx = 0,
      calm = false,
      shown = {},
      levelAt = 0,
      lastDraw = 0,
      gone = false;
    el.classList.add("stage");
    el.innerHTML =
      '<canvas class="bg"></canvas><div class="vig"></div><div class="cam"><div class="layer"></div></div><canvas class="fg"></canvas><div class="flash"></div><div class="wipe">' +
      "<i></i>".repeat(12) +
      "</div>";
    const $ = (s) => el.querySelector(s),
      layer = $(".layer"),
      cam = $(".cam"),
      st = studio($(".bg"), $(".fg"), { calm: () => calm });
    const size = () => {
      const r = el.getBoundingClientRect(),
        u = Math.min(r.width / 1920, r.height / 1080);
      el.style.setProperty("--u", u + "px");
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    function restart(node, cls) {
      node.classList.remove(cls);
      void node.offsetWidth;
      node.classList.add(cls);
    }
    function render(view, o) {
      o = last = o || {};
      v = view;
      mode = o.lang || "auto";
      calm = !!o.calm;
      el.classList.toggle("calm", calm);
      if (!v) {
        const w = o.menu ? "menu" : "wait";
        MM.morph(layer, `<main class="scene sc-${w}" data-k="${w}">${S[w]()}</main>`);
        el.dataset.mood = "idle";
        el.dataset.phase = "wait";
        st.set("idle", null);
        scene = "wait";
        return;
      }
      const [name, key] = sceneOf(v),
        q = v.q || {};
      const active =
        v.phase === "answer" || (["play", "ready"].includes(v.phase) && q.kind === "seconds")
          ? q.who
          : v.phase === "board"
            ? v.turn
            : ["ready", "play"].includes(v.phase) && q.solo
              ? q.solo
              : v.phase === "bidshow"
                ? q.who
                : ["fready", "frun", "fdone"].includes(v.phase)
                  ? v.fin.p
                  : v.phase === "reveal"
                    ? q.winner
                    : null;
      const noDesks = ["standings", "winner", "awards", "stats", "finalists"].includes(v.phase);
      const mood = moodOf(v);
      MM.morph(
        layer,
        `${hud(v)}<main class="scene sc-${name}" data-k="${key}">${S[name](v)}</main>${noDesks ? "" : desks(v, { active })}`
      );
      el.dataset.mood = mood;
      el.dataset.phase = v.phase;
      const idx = v.players.findIndex((p) => p.id === active),
        x = idx < 0 ? null : (idx + 0.5) / v.players.length;
      st.set(mood, x == null ? null : 0.06 + x * 0.88, v.phase === "winner");
      cam.style.setProperty("--cx", x == null ? 0 : x - 0.5);
      if (scene && scene !== key) restart($(".wipe"), "go");
      scene = key;
      for (const p of v.players) if (shown[p.id] == null) shown[p.id] = p.score;
      if (v.fxn > lastFx) {
        if (lastFx || v.fxn < 4)
          for (const f of v.fx) {
            if (
              f.type === "right" ||
              f.type === "wrong" ||
              f.type === "buzz" ||
              f.type === "bidwin" ||
              f.type === "timeout"
            ) {
              const fl = $(".flash"),
                p = f.p && P(v, f.p);
              fl.style.setProperty(
                "--fc",
                f.type === "right"
                  ? "#ffd76a"
                  : f.type === "wrong" || f.type === "timeout"
                    ? "#ff2d4d"
                    : p
                      ? p.color
                      : "#fff"
              );
              restart(fl, "go");
            }
          }
        lastFx = v.fxn;
      } else if (v.fxn < lastFx) lastFx = v.fxn; // nach Rückgängig
      paint(performance.now());
    }
    // Zeitabhängiges: Uhr, Ring, Punkte, Equalizer
    let ticks = null,
      lit = -1;
    function paint(now) {
      if (!v) return;
      const n = Date.now(),
        tm = v.timer,
        left = tm ? E.timeLeft(tm, n) : 0,
        m = v.music;
      for (const c of el.querySelectorAll("[data-clock]")) {
        const s =
          v.phase === "answer"
            ? String(Math.ceil(left - 0.02 < 0 ? 0 : left))
            : String(Math.ceil(left)).padStart(2, "0");
        if (c.textContent !== s) {
          c.textContent = s;
          c.parentElement.classList.toggle("low", left <= (v.phase === "answer" ? 2 : 10));
          if (left > 0 && left < 10.5) restart(c, "beat");
        }
      }
      const bar = $("[data-bar]");
      if (bar && tm) bar.style.transform = `scaleX(${Math.max(0, left / tm.total)})`;
      const ring = $(".ring");
      if (ring) {
        if (!ticks || ticks.ring !== ring) {
          ticks = [...ring.children];
          ticks.ring = ring;
          lit = -1;
        }
        let part = 0;
        if (v.phase === "answer" && tm) part = left / tm.total;
        else if (v.phase === "play" && m.len) part = 1 - E.musicPos(m, n) / m.len;
        else if (["ready", "title", "reveal"].includes(v.phase)) part = 1;
        const k = Math.ceil(part * 60 - 0.01);
        if (k !== lit) {
          ticks.forEach((l, i) => l.classList.toggle("on", i < k));
          lit = k;
        }
        ring.classList.toggle("low", v.phase === "answer" && left <= 2);
      }
      for (const b of el.querySelectorAll("[data-score]")) {
        const p = P(v, b.dataset.score),
          to = p.score;
        let c = shown[p.id];
        if (c !== to) {
          const d = to - c;
          c = Math.abs(d) < 3 || opt.still ? to : c + d * 0.13;
          shown[p.id] = c;
        }
        const s = String(Math.round(c)); // Minus wird von der Schrift dargestellt
        if (b.textContent !== s) b.textContent = s;
      }
      const eq = $(".center .eq");
      if (eq) {
        const lv = st.lv;
        for (let i = 0; i < 9; i++)
          eq.children[i].style.transform =
            `scaleY(${Math.max(0.08, Math.min(1, lv[Math.abs(i - 4) * 4] * 1.25)).toFixed(2)})`;
      }
      void now;
    }
    function loop(now) {
      if (gone) return;
      raf = requestAnimationFrame(loop);
      if (opt.lite && now - lastDraw < 120) return;
      lastDraw = now;
      if (levelAt && now - levelAt > 400) {
        st.levels(null);
        levelAt = 0;
      }
      st.draw(now);
      paint(now);
    }
    raf = requestAnimationFrame(loop);
    if (document.fonts)
      Promise.all(
        ['400 40px "MM Righteous"', '700 40px "MM Barlow"', '40px "MM Led"'].map((f) =>
          document.fonts.load(f, "aą8")
        )
      )
        .then(() => {
          widths.clear();
          if (!gone && last) render(v, last);
        })
        .catch(() => {});
    return {
      render,
      levels(a) {
        if (a) {
          st.levels(a);
          levelAt = performance.now();
        }
      },
      destroy() {
        gone = true;
        cancelAnimationFrame(raf);
        ro.disconnect();
        el.innerHTML = "";
        el.classList.remove("stage");
      },
      get view() {
        return v;
      },
    };
  }
  MM.stage = { create, bi, AW_ICON, FMT_ICON, R_ICON };
})();
