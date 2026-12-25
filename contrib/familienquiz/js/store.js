/* Lokale Speicherung (Einstellungen, Fragen, Verlauf, Spielstand) und Verbindung der beiden Fenster. */
(function () {
  "use strict";
  const HH = (globalThis.HH = globalThis.HH || {});
  const P = "hallohalo.";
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

  // ---- Einstellungen -----------------------------------------------------
  const KEYS = {
    wrong: "x", timer: " ", confirm: "enter", next: "n", undo: "z", full: "f", lang: "l", mute: "m",
    search: "s", buzzA: "q", buzzB: "p", pass: "a",
    reveal1: "1", reveal2: "2", reveal3: "3", reveal4: "4", reveal5: "5", reveal6: "6", reveal7: "7", reveal8: "8",
  };
  const DEFAULTS = { ui: "de", host: "de", stage: "auto", volume: 0.7, muted: false, out: "host", calm: false, keys: KEYS, shelf: [], setup: null };
  const settings = Object.assign({}, DEFAULTS, read("settings", {}));
  settings.keys = Object.assign({}, KEYS, settings.keys);
  const saveSettings = () => write("settings", settings);

  // ---- Fragen: mitgelieferte + eigene/geänderte − ausgeschaltete ----------
  const lib = Object.assign({ custom: {}, off: {} }, read("library", {}));
  const builtin = () => HH.library.builtin;
  function allQuestions() {
    const out = builtin().map((q) => lib.custom[q.id] || q);
    const ids = new Set(builtin().map((q) => q.id));
    for (const id in lib.custom) if (!ids.has(id)) out.push(lib.custom[id]);
    return out;
  }
  const questions = {
    all: allQuestions,
    active: () => allQuestions().filter((q) => !lib.off[q.id]),
    isBuiltin: (id) => builtin().some((q) => q.id === id),
    isEdited: (id) => !!lib.custom[id],
    isOff: (id) => !!lib.off[id],
    put(list) {
      for (const q of [].concat(list)) lib.custom[q.id] = q;
      return write("library", lib);
    },
    remove(id) {
      delete lib.custom[id];
      delete lib.off[id];
      return write("library", lib);
    },
    setOff(id, off) {
      if (off) lib.off[id] = 1;
      else delete lib.off[id];
      return write("library", lib);
    },
  };

  // ---- Verlauf gespielter Fragen ------------------------------------------
  let played = read("history", {});
  const history = {
    get: () => played,
    mark(ids) {
      played = read("history", {});
      for (const id of ids) played[id] = Date.now();
      write("history", played);
    },
    reset() {
      played = {};
      write("history", played);
    },
  };

  /* ---- Verbindung zwischen Moderation und Leinwand ------------------------
     Drei Wege gleichzeitig, weil je nach Browser und Start (Datei, Server) mal einer fehlt:
     BroadcastChannel, storage-Ereignis und postMessage. Doppelte werden an der Nummer erkannt. */
  function link(role, onMessage) {
    const TAG = "hallohalo-1";
    const me = role + Date.now().toString(36) + Math.random().toString(36).slice(2);
    const seen = new Set();
    let n = 0, peer = role === "stage" ? window.opener : null, bc = null;
    function receive(m, source) {
      if (!m || m.tag !== TAG || m.from === me || (m.to !== role && m.to !== "all")) return;
      const id = m.from + ":" + m.n;
      if (seen.has(id)) return;
      seen.add(id);
      if (seen.size > 400) seen.clear();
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
        try { receive(JSON.parse(e.newValue)); } catch (err) { /* unvollständiger Eintrag: der nächste Herzschlag gleicht ab */ }
      }
    });
    addEventListener("message", (e) => receive(e.data, e.source));
    return {
      send(to, body) {
        const m = { tag: TAG, role, from: me, to, n: ++n, body };
        if (bc) bc.postMessage(m);
        write("msg." + to, m);
        if (peer && peer !== window) try { peer.postMessage(m, "*"); } catch (e) { peer = null; }
      },
      setPeer(w) { peer = w; },
      get peer() { return peer; },
    };
  }

  // ---- Dateien sichern -----------------------------------------------------
  async function saveFile(filename, data, type) {
    if (window.claude && window.claude.use) {
      const d = await window.claude.use("downloads");
      if (!d) return false;
      try {
        await d.save({ filename, data });
        return true;
      } catch (e) {
        return false; // vom Nutzer abgelehnt
      }
    }
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  }

  HH.store = { read, write, settings, saveSettings, KEYS, questions, history, link, saveFile, get failed() { return failed; }, embedded: !!(window.claude && window.claude.use) };
})();
