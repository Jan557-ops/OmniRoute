/* Musikbibliothek: Import mit Zuordnung, Suche, Song bearbeiten, Startpunkt setzen, Sicherung. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const ST = MM.store,
    L = ST.library,
    C = MM.catalog,
    X = MM.text,
    A = MM.audio,
    { esc } = X,
    { icon } = MM.icons,
    { T, H, btn, genre, decName } = MM.host;
  const act = (MM.act = MM.act || {}),
    on = (MM.on = MM.on || {});
  const PAGE = 60,
    AUDIO = /\.(mp3|wav|m4a|mp4|aac|ogg|oga|opus|flac)$/i;
  const f = { q: "", status: "all", genre: "", dec: "", lang: "", limit: PAGE };
  let busy = null,
    report = null,
    playing = null,
    edit = null;
  const clock = (s) =>
    `${Math.floor(s / 60)}:${(s % 60 < 10 ? "0" : "") + (s % 60).toFixed(1)}`.replace(".", ",");
  const render = () => MM.app.render();
  const needsCheck = (s) => !!(s.check || (s.file && s.file.unsure));

  // ---- Import -------------------------------------------------------------------------------
  const GENRE_TAG = [
    [/schlager/i, "schlager"],
    [/rap|hip.?hop/i, "rap"],
    [/rock|metal|punk/i, "rock"],
    [/disco|funk/i, "disco"],
    [/dance|house|techno|edm|electro/i, "dance"],
    [/soundtrack|film/i, "film"],
    [/musical/i, "musical"],
    [/christmas|weihnacht|holiday|xmas/i, "xmas"],
    [/klassik|classical/i, "klassik"],
    [/folk|kinder|children/i, "folk"],
  ];
  function guessGenres(tag, lang, year) {
    const out = GENRE_TAG.filter(([r]) => r.test(tag || "")).map(([, g]) => g);
    if (lang !== "de")
      for (const g of ["rap", "schlager"]) if (out.includes(g)) out.splice(out.indexOf(g), 1);
    if (!out.length) out.push(lang === "de" ? "dpop" : "pop");
    if (lang === "en" && year && year < 1990) out.push("classic");
    return out;
  }
  async function importOne(file, r, target) {
    if (
      !target &&
      Object.values(L.data.files).some(
        (x) => x.name === file.name && x.size === file.size && !x.synth
      )
    ) {
      const id = Object.keys(L.data.files).find(
        (k) => L.data.files[k].name === file.name && L.data.files[k].size === file.size
      );
      if (!L.song(id) || !L.song(id).lost) return void r.dup.push(file.name);
      target = id; // Datei war aus dem Browserspeicher verschwunden
    }
    let info;
    try {
      info = await A.inspect(file);
    } catch (e) {
      return void r.bad.push(file.name);
    }
    if (info.dur < 1.5) return void r.bad.push(file.name);
    const meta = {
      name: file.name,
      size: file.size,
      type: file.type,
      dur: Math.round(info.dur * 100) / 100,
      start: info.first,
      len: 15,
      added: Date.now(),
    };
    if (target) {
      const old = L.data.files[target];
      if (old && old.name === file.name && old.start < info.dur - 1)
        Object.assign(meta, { start: old.start, len: old.len });
      await L.setFile(target, file, meta);
      return void r.ok.push([file.name, L.song(target)]);
    }
    let tags = {};
    try {
      tags = await MM.tags.readTags(file);
    } catch (e) {
      tags = {};
    } // ohne lesbare Angaben zählt der Dateiname
    const names = X.fromFilename(file.name),
      guesses = (tags.title ? [{ title: tags.title, artist: tags.artist || "" }] : []).concat(
        names
      ),
      hit = X.matchSong(guesses, L.songs());
    if (hit) {
      const s = L.song(hit.song.id);
      if (s.playable && !s.file.synth) return void r.dup.push(file.name);
      const old = s.file && !s.file.synth ? s.file : null;
      if (old && old.start < info.dur - 1) Object.assign(meta, { start: old.start, len: old.len });
      if (!hit.sure) meta.unsure = true;
      await L.setFile(s.id, file, meta);
      return void r.ok.push([file.name, s]);
    }
    const g = guesses[0],
      year = +(String(tags.orig || tags.year || "").match(/\d{4}/) || [0])[0],
      lang = X.guessLang(g.title, g.artist, tags.genre);
    const song = {
      id: "o" + X.hash(g.title + "|" + g.artist + "|" + file.size),
      title: g.title,
      artist: g.artist,
      year: year >= 1900 && year <= 2100 ? year : 0,
      lang,
      genres: guessGenres(tags.genre, lang, year),
      diff: 2,
      check: true,
    };
    if (L.data.own[song.id]) return void r.dup.push(file.name);
    await L.setFile(song.id, file, meta);
    L.add(song);
    r.fresh.push([file.name, song]);
  }
  async function importFiles(files, target) {
    if (!ST.settings.rights) return void MM.app.toast(T("l.rightsneed"));
    if (busy) return;
    const list = [...files].filter((x) => AUDIO.test(x.name) || /^audio\//.test(x.type));
    const r = {
      ok: [],
      fresh: [],
      dup: [],
      bad: [...files]
        .filter(
          (x) =>
            !list.includes(x) &&
            !/^\.|\.(jpe?g|png|gif|txt|m3u8?|cue|nfo|log|ini|db|pdf|webp)$/i.test(x.name)
        )
        .map((x) => x.name),
    };
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    busy = { n: 0, m: list.length };
    for (const file of list) {
      busy.n++;
      render();
      try {
        await importOne(file, r, target);
      } catch (e) {
        // Speicher voll: hier abbrechen, das bisher Eingelesene bleibt
        r.full = true;
        break;
      }
    }
    busy = null;
    report = r;
    if (r.full || ST.failed) MM.app.toast(T("l.full"));
    if (target && r.ok.length) report = null;
    render();
    return r;
  }

  // ---- Seite ----------------------------------------------------------------------------------
  function filtered() {
    const q = X.norm(f.q),
      test = {
        all: () => true,
        ready: (s) => s.playable,
        missing: (s) => !s.playable,
        check: needsCheck,
        own: (s) => s.own,
        demo: (s) => s.demo,
      }[f.status];
    return L.songs()
      .filter(
        (s) =>
          test(s) &&
          (!q || X.norm([s.title, s.artist, ...s.alts].join(" ")).includes(q)) &&
          (!f.genre || s.genres.includes(f.genre)) &&
          (!f.dec || C.decade(s) === +f.dec) &&
          (!f.lang || C.pool(s) === f.lang)
      )
      .sort((a, b) => X.norm(a.title).localeCompare(X.norm(b.title)));
  }
  const options = (list, cur) =>
    list
      .map(
        ([v, l]) =>
          `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`
      )
      .join("");
  function page() {
    const all = L.songs(),
      n = {
        all: all.length,
        ready: all.filter((s) => s.playable).length,
        check: all.filter(needsCheck).length,
        own: all.filter((s) => s.own).length,
        demo: all.filter((s) => s.demo).length,
      };
    n.missing = n.all - n.ready;
    const list = filtered(),
      lost = all.filter((s) => s.lost).length,
      hist = ST.history.get(),
      rights = ST.settings.rights;
    const demoOn = all.some((s) => s.file && s.file.synth);
    return `<div class="libtop">
      <section class="drop ${rights ? "" : "need"}" data-drop><div class="droptext">${icon("vinyl")}<b>${busy ? H("l.busy", busy) : H("l.drop")}</b>${busy ? `<progress max="${busy.m}" value="${busy.n}"></progress>` : ""}</div>
        <label class="check"><input type="checkbox" data-on="rights" ${rights ? "checked" : ""}> <span>${H("l.rights")}</span></label>
        <div class="hrow">${filebtn("l.import", "importFiles", 'multiple accept="audio/*,.mp3,.wav,.m4a,.ogg,.oga,.opus,.aac,.flac"', rights && !busy, "go")}${filebtn("l.folder", "importFiles", "webkitdirectory multiple", rights && !busy)}</div></section>
      <section class="libside"><p>${H("l.demohint")}</p>${btn(H(demoOn ? "l.demodel" : "l.demoload"), "demo", { x: !demoOn, icon: "note" })}
        <div class="hrow">${btn(H("l.new"), "newSong", {})}${btn(H("l.missinglist"), "missingList", {})}</div><div class="hrow">${btn(H("l.metaout"), "metaOut", { title: T("l.metahint") })}${filebtn("l.metain", "metaIn", 'accept=".json,application/json"', true)}</div></section></div>
      ${report ? reportBox() : ""}${lost ? `<p class="warn">${H("l.lost", { n: lost })}</p>` : ""}
      <div class="filters"><div class="seg">${["all", "ready", "missing", "check", "own", "demo"].map((k) => `<button type="button" data-do="libStatus" data-x='"${k}"' aria-pressed="${f.status === k}">${H("l." + k)} <i>${n[k]}</i></button>`).join("")}</div>
        <input type="search" placeholder="${H("l.search")}" aria-label="${H("l.search")}" data-on="libq" value="${esc(f.q)}">
        <select data-on="libf" data-x="genre" aria-label="${H("l.genre")}">${options([["", T("l.genre")], ...Object.keys(C.GENRES).map((g) => [g, genre(g)])], f.genre)}</select>
        <select data-on="libf" data-x="dec" aria-label="${H("s.decades")}">${options([["", T("s.decades")], ...C.DECADES.map((d) => [d, decName(d)])], f.dec)}</select>
        <select data-on="libf" data-x="lang" aria-label="${H("l.lang")}">${options(
          [
            ["", T("l.lang")],
            ["int", T("s.int")],
            ["de", T("s.de")],
            ["pl", T("s.pl")],
          ],
          f.lang
        )}</select></div>
      <p class="dim">${H("l.show", { n: list.length })}</p>
      <ul class="songs">${list
        .slice(0, f.limit)
        .map((s) => row(s, hist))
        .join(
          ""
        )}</ul>${list.length > f.limit ? `<div class="hrow center">${btn(H("l.more"), "libMore", {})}</div>` : ""}`;
  }
  const filebtn = (k, fn, attrs, ok, cls) =>
    `<label class="btn ${cls || ""} ${ok ? "" : "off"}"><span>${H(k)}</span><input type="file" data-on="${fn}" ${attrs} ${ok ? "" : "disabled"}></label>`;
  function row(s, hist) {
    const st = s.playable
      ? needsCheck(s)
        ? ["check", "l.check"]
        : ["ready", "l.ready"]
      : ["missing", "l.missing"];
    return `<li data-k="${s.id}" class="${st[0]}"><button type="button" class="ico" data-do="listen" data-x='"${s.id}"' ${s.playable ? "" : "disabled"} aria-label="${H(playing === s.id ? "l.stop" : "l.preview")}">${playing === s.id ? "■" : "▶"}</button><div class="st"><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div><span class="yr">${s.year || "–"}</span><span class="gn">${s.genres.map((g) => esc(genre(g))).join(", ")}</span><span class="df">${H("l.diff" + s.diff)}</span><span class="hs">${hist[s.id] ? H("l.used", { t: new Date(hist[s.id]).toLocaleDateString(ST.settings.host) }) : ""}</span><span class="badge ${st[0]}">${H(st[1])}</span>${s.playable ? btn(H("l.edit"), "editSong", { x: s.id }) : `<label class="btn"><span>${H("l.assign")}</span><input type="file" data-on="assign" data-x="${s.id}" accept="audio/*,.mp3,.wav,.m4a,.ogg,.oga,.opus"></label>${btn(H("l.edit"), "editSong", { x: s.id })}`}</li>`;
  }
  function reportBox() {
    const r = report,
      box = (k, list, cls) =>
        list.length
          ? `<details class="${cls}" ${cls === "bad" ? "open" : ""}><summary>${H(k)}: <b>${list.length}</b></summary><ul>${list
              .slice(0, 200)
              .map(
                (x) =>
                  `<li>${Array.isArray(x) ? `${esc(x[0])} → <b>${esc(x[1].title)}</b>, ${esc(x[1].artist)}` : esc(x)}</li>`
              )
              .join("")}</ul></details>`
          : "";
    return `<section class="report" data-k="report"><h2>${H("l.report")}</h2>${r.full ? `<p class="warn">${H("l.full")}</p>` : ""}${box("l.rmatched", r.ok, "ok")}${box("l.rnew", r.fresh, "new")}${box("l.rdup", r.dup, "dup")}${box("l.rbad", r.bad, "bad")}${r.fresh.length ? `<p>${H("l.rcheck")}</p>` : ""}${btn(H("close"), "closeReport", {})}</section>`;
  }

  // ---- Song bearbeiten ---------------------------------------------------------------------------
  function openEditor(id) {
    const s = id
      ? L.song(id)
      : {
          id: "",
          title: "",
          artist: "",
          year: 0,
          genres: ["pop"],
          lang: "de",
          diff: 2,
          alts: [],
          artistAlts: [],
          film: null,
          own: true,
        };
    if (!s) return;
    edit = {
      id: s.id,
      buf: null,
      start: s.file ? s.file.start : 0,
      len: s.file ? s.file.len || 15 : 15,
      dur: s.file ? s.file.dur : 0,
      isNew: !id,
    };
    MM.app.dialog(editor(s), "wide", () => {
      A.stopPreview();
      edit = null;
    });
    if (s.file && s.playable) loadWave(s);
  }
  async function loadWave(s) {
    const mine = edit;
    try {
      mine.buf = await A.source(s);
    } catch (e) {
      return;
    } // Status „Datei fehlt“ steht bereits im Dialog
    if (edit !== mine) return;
    mine.dur = mine.buf.duration;
    mine.peaks = A.peaks(mine.buf, 900);
    paintWave();
  }
  const field = (k, name, v, attrs) =>
    `<label class="fld"><span>${H(k)}</span><input name="${name}" value="${esc(v)}" ${attrs || ""}></label>`;
  function editor(s) {
    const film = s.film || { de: "", pl: "" };
    return `<form data-form="saveSong"><h2>${esc(s.title || T("l.new"))}</h2><div class="form2">${field("l.title", "title", s.title, "required")}${field("l.artist", "artist", s.artist)}${field("l.year", "year", s.year || "", 'inputmode="numeric" pattern="(19|20)[0-9]{2}" maxlength="4"')}
      <label class="fld"><span>${H("l.lang")}</span><select name="lang">${options(
        [
          ["en", "English"],
          ["de", "Deutsch"],
          ["pl", "Polski"],
          ["it", "Italiano"],
          ["es", "Español"],
          ["fr", "Français"],
          ["pt", "Português"],
          ["xx", T("l.otherlang")],
        ],
        s.lang
      )}</select></label>
      ${field("l.alts", "alts", s.alts.join("; "))}${field("l.aalts", "artistAlts", s.artistAlts.join("; "))}${field("l.filmde", "filmde", film.de)}${field("l.filmpl", "filmpl", film.pl)}
      <label class="fld"><span>${H("l.diff")}</span><select name="diff">${options(
        [1, 2, 3].map((d) => [d, T("l.diff" + d)]),
        s.diff
      )}</select></label></div>
      <fieldset class="hchips"><legend>${H("l.genre")}</legend>${Object.keys(C.GENRES)
        .map(
          (g) =>
            `<label class="chipbox"><input type="checkbox" name="genres" value="${g}" ${s.genres.includes(g) ? "checked" : ""}><span>${esc(genre(g))}</span></label>`
        )
        .join("")}</fieldset>
      ${
        s.file
          ? `<div class="wavebox"><div class="hrow between"><b>${esc(s.file.synth ? T("l.demo") : s.file.name)}</b><span>${s.lost ? H("l.missing") : ""}</span></div><canvas class="wave" width="900" height="120" title="${H("l.wave")}"></canvas><p class="dim">${H("l.wave")}</p>
        <div class="hrow"><label class="fld slim"><span>${H("l.start")} (s)</span><input type="number" step="0.1" min="0" data-on="edStart" value="${edit.start}"></label><label class="fld slim"><span>${H("l.len")} (s)</span><input type="number" step="1" min="3" max="15" data-on="edLen" value="${edit.len}"></label>${btn("▶ " + H("l.preview"), "edPlay", { cls: "ok" })}${btn("■ " + H("l.stop"), "edStop", {})}${btn(H("l.auto"), "edAuto", {})}</div></div>`
          : ""
      }
      <div class="gorow">${s.id ? `<label class="btn"><span>${H(s.file ? "l.replace" : "l.assign")}</span><input type="file" data-on="assign" data-x="${s.id}" accept="audio/*,.mp3,.wav,.m4a,.ogg,.oga,.opus"></label>` : ""}${s.file && !s.file.synth ? btn(H("l.unassign"), "unassign", { x: s.id }) : ""}${s.own && s.id ? btn(H("del"), "delSong", { x: s.id, cls: "bad" }) : ""}${s.edited ? btn(H("l.reset"), "resetSong", { x: s.id }) : ""}<span class="grow"></span>${btn(H("cancel"), "closeDialog", {})}<button type="submit" class="btn go"><span>${H("save")}</span></button></div></form>`;
  }
  function paintWave() {
    const cv = document.querySelector("canvas.wave");
    if (!cv || !edit || !edit.peaks) return;
    const g = cv.getContext("2d"),
      W = cv.width,
      Hh = cv.height,
      x0 = (edit.start / edit.dur) * W,
      x1 = ((edit.start + edit.len) / edit.dur) * W,
      pos = A.previewPos;
    g.clearRect(0, 0, W, Hh);
    g.fillStyle = "rgba(246,196,69,.18)";
    g.fillRect(x0, 0, Math.max(2, x1 - x0), Hh);
    for (let i = 0; i < W; i++) {
      const h = Math.max(1, edit.peaks[i] * Hh * 0.92);
      g.fillStyle = i >= x0 && i <= x1 ? "#f6c445" : "#6f5cf0";
      g.fillRect(i, (Hh - h) / 2, 1, h);
    }
    g.fillStyle = "#fff";
    g.fillRect(x0 - 1, 0, 3, Hh);
    if (pos != null) {
      g.fillStyle = "#5ce08a";
      g.fillRect((pos / edit.dur) * W, 0, 2, Hh);
      requestAnimationFrame(paintWave);
    }
  }
  function setStart(v) {
    edit.start = Math.max(0, Math.min(Math.max(0, edit.dur - 1), Math.round(v * 10) / 10));
    const i = document.querySelector('[data-on="edStart"]');
    if (i) i.value = edit.start;
    paintWave();
  }
  async function edPlay() {
    if (!edit || !edit.buf) return;
    await A.preview(edit.buf, edit.start, Math.min(edit.len, edit.dur - edit.start), paintWave);
    paintWave();
  }

  Object.assign(act, {
    libStatus(k) {
      f.status = k;
      f.limit = PAGE;
      render();
    },
    libMore() {
      f.limit += 200;
      render();
    },
    closeReport() {
      report = null;
      render();
    },
    demo(v) {
      L.setDemo(v);
      render();
    },
    async listen(id) {
      if (playing === id) {
        A.stopPreview();
        playing = null;
        return render();
      }
      const s = L.song(id);
      playing = id;
      render();
      try {
        await A.preview(id, s.file.start, s.len, () => {
          if (playing === id) {
            playing = null;
            render();
          }
        });
      } catch (e) {
        playing = null;
        MM.app.toast(T("h.broken"));
        render();
      }
    },
    editSong: openEditor,
    newSong: () => openEditor(""),
    edPlay,
    edStop() {
      A.stopPreview();
      paintWave();
    },
    async edAuto() {
      if (edit && edit.buf) {
        const i = await A.inspect(null, edit.buf);
        setStart(Math.abs(edit.start - i.best) < 0.15 ? i.first : i.best);
        edPlay();
      }
    },
    async unassign(id) {
      await L.dropFile(id);
      if (L.data.demo && (L.song(id) || {}).demo) L.setDemo(true);
      MM.app.closeDialog();
      render();
    },
    async delSong(id) {
      if (await MM.app.ask(T("l.delsong"), T("del"))) {
        await L.remove(id);
        MM.app.closeDialog();
        render();
      }
    },
    resetSong(id) {
      L.reset(id);
      MM.app.closeDialog();
      openEditor(id);
      render();
    },
    missingList() {
      const rows = L.songs().filter((s) => !s.playable && !s.demo),
        q = (x) => `"${String(x).replace(/"/g, '""')}"`;
      ST.saveFile(
        "music-masters-fehlende-songs.csv",
        "\ufeff" +
          [
            [T("l.title"), T("l.artist"), T("b.year")],
            ...rows.map((s) => [s.title, s.artist, s.year]),
          ]
            .map((r) => r.map(q).join(";"))
            .join("\r\n"),
        "text/csv"
      );
    },
    metaOut() {
      ST.saveFile(
        "music-masters-bibliothek.json",
        JSON.stringify(
          { app: "music-masters", v: 1, edits: L.data.edits, own: L.data.own, files: L.data.files },
          null,
          1
        ),
        "application/json"
      );
    },
  });
  Object.assign(on, {
    rights(_, x, el) {
      ST.settings.rights = el.checked;
      ST.saveSettings();
      render();
    },
    importFiles(_, x, el) {
      const l = [...el.files];
      el.value = "";
      importFiles(l);
    },
    async assign(_, id, el) {
      const file = el.files[0],
        again = !!edit;
      el.value = "";
      if (!file) return;
      if (!ST.settings.rights) return void MM.app.toast(T("l.rightsneed"));
      const r = await importFiles([file], id);
      if (r && r.bad.length) MM.app.toast(T("l.rbad") + ": " + file.name);
      else if (again) {
        MM.app.closeDialog();
        openEditor(id);
      }
    },
    libq(v) {
      f.q = v;
      f.limit = PAGE;
      render();
    },
    libf(v, k) {
      f[k] = v;
      f.limit = PAGE;
      render();
    },
    edStart(v) {
      if (edit) setStart(+v || 0);
    },
    edLen(v) {
      if (edit) {
        edit.len = Math.max(3, Math.min(15, +v || 15));
        paintWave();
      }
    },
    async metaIn(_, x, el) {
      const file = el.files[0];
      el.value = "";
      let d = null;
      try {
        d = JSON.parse(await file.text());
      } catch (e) {
        d = null;
      }
      if (!d || d.app !== "music-masters" || typeof d.files !== "object")
        return void MM.app.toast(T("l.badmeta"));
      restore(d);
      MM.app.toast(T("l.metadone"));
      render();
    },
  });
  // Sicherung einlesen; nur bekannte Felder mit erwarteten Typen übernehmen
  function restore(d) {
    const str = (v) => (typeof v === "string" ? v.slice(0, 300) : ""),
      strs = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 30) : []),
      num = (v, a, b, z) => (Number.isFinite(v) && v >= a && v <= b ? v : z),
      okId = (k) => /^[a-z][a-z0-9]{1,40}$/.test(k);
    const clean = (s) => ({
      title: str(s.title),
      artist: str(s.artist),
      year: num(s.year, 1900, 2100, 0),
      genres: strs(s.genres).filter((g) => C.GENRES[g]),
      lang: C.LANGS.includes(s.lang) ? s.lang : "xx",
      diff: num(s.diff, 1, 3, 2),
      alts: strs(s.alts),
      artistAlts: strs(s.artistAlts),
      film:
        s.film && str(s.film.de)
          ? { de: str(s.film.de), pl: str(s.film.pl) || str(s.film.de) }
          : null,
    });
    for (const [k, s] of Object.entries(d.own || {}))
      if (okId(k) && s && str(s.title))
        L.data.own[k] = Object.assign(clean(s), { id: k, own: true, check: !!s.check });
    for (const [k, s] of Object.entries(d.edits || {}))
      if (okId(k) && s && str(s.title)) L.data.edits[k] = clean(s);
    for (const s of [...Object.values(L.data.own), ...Object.values(L.data.edits)])
      if (!s.genres.length) s.genres = ["pop"];
    for (const [k, x] of Object.entries(d.files))
      if (okId(k) && x && !x.synth && !L.data.files[k])
        L.data.files[k] = {
          name: str(x.name),
          size: num(x.size, 0, 1e10, 0),
          type: str(x.type),
          dur: num(x.dur, 0, 1e5, 0),
          start: num(x.start, 0, 1e5, 0),
          len: num(x.len, 3, 15, 15),
          added: 0,
        };
    L.changed();
  }
  function saveSong(form) {
    const d = new FormData(form),
      list = (k) =>
        String(d.get(k) || "")
          .split(";")
          .map((x) => x.trim())
          .filter(Boolean),
      fde = String(d.get("filmde")).trim(),
      fpl = String(d.get("filmpl")).trim();
    const data = {
      title: String(d.get("title")).trim(),
      artist: String(d.get("artist")).trim(),
      year: +d.get("year") || 0,
      lang: d.get("lang"),
      diff: +d.get("diff"),
      genres: d.getAll("genres"),
      alts: list("alts"),
      artistAlts: list("artistAlts"),
      film: fde || fpl ? { de: fde || fpl, pl: fpl || fde } : null,
    };
    if (!data.title) return;
    if (!data.genres.length) data.genres = ["pop"];
    const id = edit.id || "o" + X.hash(data.title + "|" + data.artist + "|" + Date.now());
    if (edit.isNew) L.add(Object.assign({ id }, data));
    else {
      L.edit(id, data);
      if (L.data.files[id]) L.patchFile(id, { start: edit.start, len: edit.len });
    }
    if (edit.isNew) {
      f.status = "own";
      f.q = "";
    }
    MM.app.closeDialog();
    render();
  }
  document.addEventListener("pointerdown", (e) => {
    const cv = e.target.closest && e.target.closest("canvas.wave");
    if (!cv || !edit || !edit.peaks) return;
    const go = (ev) => {
      const r = cv.getBoundingClientRect();
      setStart(((ev.clientX - r.left) / r.width) * edit.dur);
    };
    go(e);
    const up = () => {
      removeEventListener("pointermove", go);
      removeEventListener("pointerup", up);
      edPlay();
    };
    addEventListener("pointermove", go);
    addEventListener("pointerup", up);
  });
  MM.library = {
    page,
    importFiles,
    saveSong,
    restore,
    clock,
    needsCheck,
    get busy() {
      return busy;
    },
    leave() {
      A.stopPreview();
      playing = null;
    },
  };
})();
