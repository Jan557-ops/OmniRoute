/* Lokale Speicherung: Einstellungen, Bibliothek, Verlauf, Spielstand, Bestenliste, Audiodateien. Dazu die Verbindung der Fenster. */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const P = "musicmasters.";
  let failed = false;
  function read(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(P + key));
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      if (value === undefined) localStorage.removeItem(P + key);
      else localStorage.setItem(P + key, JSON.stringify(value));
      failed = false;
      return true;
    } catch (e) {
      failed = true;
      return false;
    }
  }

  const KEYS = {
    play: " ",
    go: "enter",
    right: "r",
    bonus: "b",
    wrong: "x",
    none: "k",
    next: "n",
    skip: "s",
    solve: "a",
    undo: "z",
    timer: "t",
    full: "f",
    lang: "l",
    mute: "m",
  };
  const DEFAULTS = {
    host: "de",
    stage: "auto",
    vMusic: 0.9,
    vSfx: 0.6,
    vBed: 0.35,
    muted: false,
    calm: false,
    mode: "two",
    rights: false,
    keys: KEYS,
    setup: null,
    games: {},
  };
  const settings = Object.assign({}, DEFAULTS, read("settings", {}));
  settings.keys = Object.assign({}, KEYS, settings.keys);
  const saveSettings = () => write("settings", settings);

  // ---- Audiodateien in IndexedDB --------------------------------------------
  let dbp = null;
  function db() {
    return (dbp =
      dbp ||
      new Promise((ok, no) => {
        const r = indexedDB.open("musicmasters", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("audio");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => {
          dbp = null;
          no(r.error);
        };
      }));
  }
  async function idb(mode, f) {
    const d = await db();
    return new Promise((ok, no) => {
      const tx = d.transaction("audio", mode),
        q = f(tx.objectStore("audio"));
      tx.oncomplete = () => ok(q && q.result);
      tx.onerror = tx.onabort = () => no(tx.error || new Error("IndexedDB"));
    });
  }
  const audio = {
    get: (id) => idb("readonly", (s) => s.get(id)),
    put: (id, blob) => idb("readwrite", (s) => s.put(blob, id)),
    del: (id) => idb("readwrite", (s) => s.delete(id)),
    keys: () => idb("readonly", (s) => s.getAllKeys()),
  };

  /* ---- Bibliothek ----
     edits: geänderte Angaben mitgelieferter Songs, own: eigene Songs, files: Audiodatei je Song samt Startpunkt */
  const lib = Object.assign({ edits: {}, own: {}, files: {} }, read("library", {}));
  let present = null,
    cache = null;
  const FIELDS = [
    "title",
    "artist",
    "year",
    "genres",
    "lang",
    "diff",
    "alts",
    "artistAlts",
    "film",
  ];
  function songs() {
    if (cache) return cache;
    const base = MM.catalog.builtin.map((s) =>
      lib.edits[s.id] ? Object.assign({}, s, lib.edits[s.id], { edited: true }) : s
    );
    cache = base.concat(Object.values(lib.own)).map((s) => {
      const f = lib.files[s.id];
      if (!f) return s;
      const avail = Math.max(0, f.dur - f.start),
        here = f.synth || !present || present.has(s.id),
        ok = here && avail >= 1;
      return Object.assign({}, s, {
        file: f,
        playable: ok,
        lost: !here,
        avail: Math.min(MM.audio ? MM.audio.CLIP : 45, avail),
        len: Math.min(f.len || 15, avail),
      });
    });
    cache.map = new Map(cache.map((s) => [s.id, s]));
    return cache;
  }
  const changed = () => {
    cache = null;
    return write("library", lib);
  };
  const library = {
    songs,
    changed,
    data: lib,
    song: (id) => songs().map.get(id),
    playable: () => songs().filter((s) => s.playable),
    async scan() {
      try {
        present = new Set(await audio.keys());
      } catch (e) {
        present = new Set();
      }
      cache = null;
    },
    async setFile(id, blob, info) {
      await audio.put(id, blob);
      if (present) present.add(id);
      lib.files[id] = Object.assign({ start: 0, len: 15 }, info);
      return changed();
    },
    patchFile(id, p) {
      if (lib.files[id]) Object.assign(lib.files[id], p);
      return changed();
    },
    async dropFile(id) {
      const f = lib.files[id];
      delete lib.files[id];
      if (present) present.delete(id);
      changed();
      if (f && !f.synth) await audio.del(id);
    },
    // Probemusik wird nicht gespeichert, sondern bei Bedarf aus Noten erzeugt
    setDemo(on) {
      for (const s of MM.catalog.builtin)
        if (s.demo) {
          const f = lib.files[s.id];
          if (on && !f)
            lib.files[s.id] = {
              name: "Music Masters",
              synth: true,
              dur: 40,
              start: 0,
              len: 15,
              added: 1,
            };
          else if (!on && f && f.synth) delete lib.files[s.id];
        }
      lib.demo = on;
      return changed();
    },
    edit(id, data) {
      const d = {};
      for (const k of FIELDS) if (data[k] !== undefined) d[k] = data[k];
      if (lib.own[id]) Object.assign(lib.own[id], d, { check: false });
      else lib.edits[id] = Object.assign({}, lib.edits[id], d);
      if (lib.files[id]) delete lib.files[id].unsure;
      return changed();
    },
    reset(id) {
      delete lib.edits[id];
      return changed();
    },
    add(song) {
      lib.own[song.id] = Object.assign(
        {
          genres: ["pop"],
          alts: [],
          artistAlts: [],
          film: null,
          diff: 2,
          lang: "en",
          year: 0,
          artist: "",
        },
        song,
        { own: true }
      );
      return changed();
    },
    checked(id) {
      if (lib.own[id]) lib.own[id].check = false;
      if (lib.files[id]) delete lib.files[id].unsure;
      return changed();
    },
    async remove(id) {
      delete lib.own[id];
      await library.dropFile(id);
    },
  };

  // ---- Verlauf gespielter Songs ------------------------------------------------
  const history = {
    get: () => read("history", {}),
    mark(ids) {
      const h = read("history", {});
      let n = 0;
      for (const id of ids) if (!h[id]) n++;
      for (const id of ids) h[id] = Date.now();
      if (ids.length) write("history", h);
      return n;
    },
    reset() {
      write("history", {});
    },
  };
  const board = {
    get: () => read("board", []),
    add(rows) {
      return write(
        "board",
        board
          .get()
          .concat(rows)
          .sort((a, b) => b.score - a.score)
          .slice(0, 50)
      );
    },
    clear() {
      write("board", []);
    },
  };

  /* ---- Verbindung zwischen Moderation und Leinwand ------------------------
     Drei Wege gleichzeitig, weil je nach Browser und Start (Datei, Server) mal einer fehlt:
     BroadcastChannel, storage-Ereignis und postMessage. Doppelte werden an der Nummer erkannt. */
  function link(role, onMessage) {
    const TAG = "musicmasters-1",
      me = role + Date.now().toString(36) + Math.random().toString(36).slice(2),
      seen = new Set();
    let n = 0,
      peer = role === "stage" ? window.opener : null,
      bc = null;
    function receive(m, source) {
      if (!m || m.tag !== TAG || m.from === me || (m.to !== role && m.to !== "all")) return;
      const id = m.from + ":" + m.n;
      if (seen.has(id)) return;
      seen.add(id);
      if (seen.size > 600) seen.clear();
      if (source && m.role !== role) peer = source;
      onMessage(m.body, m);
    }
    try {
      bc = new BroadcastChannel(TAG);
      bc.onmessage = (e) => receive(e.data);
    } catch (e) {
      bc = null; // dann genügen die beiden anderen Wege
    }
    addEventListener("storage", (e) => {
      if (e.key === P + "msg." + role || e.key === P + "msg.all") {
        try {
          receive(JSON.parse(e.newValue));
        } catch (err) {
          /* unvollständiger Eintrag: der nächste Herzschlag gleicht ab */
        }
      }
    });
    addEventListener("message", (e) => receive(e.data, e.source));
    return {
      send(to, body, light) {
        const m = { tag: TAG, role, from: me, to, n: ++n, body };
        if (bc) bc.postMessage(m);
        if (!light) write("msg." + to, m);
        if (peer && peer !== window)
          try {
            peer.postMessage(m, "*");
          } catch (e) {
            peer = null;
          }
      },
      setPeer(w) {
        peer = w;
      },
      get peer() {
        return peer;
      },
    };
  }

  const embedded = !!(window.claude && window.claude.use);
  async function saveFile(filename, data, type) {
    if (embedded) {
      try {
        const d = await window.claude.use("downloads");
        await d.save({ filename, data });
        return true;
      } catch (e) {
        return false;
      }
    }
    const url = URL.createObjectURL(new Blob([data], { type })),
      a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  }
  MM.store = {
    P,
    read,
    write,
    settings,
    saveSettings,
    KEYS,
    audio,
    library,
    history,
    board,
    link,
    saveFile,
    embedded,
    get failed() {
      return failed;
    },
  };
})();
