/* Titel, Interpret und Jahr aus Audiodateien lesen: ID3 (MP3), iTunes-Angaben (M4A), Vorbis/Opus (OGG), INFO (WAV). */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const str = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));
  const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  const syn = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const dec = (bytes, enc) =>
    new TextDecoder(enc).decode(bytes).replace(/\0+$/, "").split("\0")[0].trim();
  // Als Latin-1 deklarierte Texte sind oft UTF-8
  const loose = (bytes) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\0+$/, "").trim();
    } catch (e) {
      return dec(bytes, "windows-1252");
    }
  };
  const read = async (file, a, n) => new Uint8Array(await file.slice(a, a + n).arrayBuffer());

  function id3Text(b) {
    const e = b[0],
      t = b.subarray(1);
    if (e === 1) return dec(t.subarray(2), t[0] === 0xfe ? "utf-16be" : "utf-16le");
    if (e === 2) return dec(t, "utf-16be");
    if (e === 3) return dec(t, "utf-8");
    return loose(t);
  }
  async function id3(file, head) {
    const v = head[3],
      size = syn(head, 6) + 10,
      b = await read(file, 0, Math.min(size, 4e6)),
      out = {};
    const old = v === 2,
      map = {
        TIT2: "title",
        TT2: "title",
        TPE1: "artist",
        TP1: "artist",
        TYER: "year",
        TYE: "year",
        TDRC: "year",
        TDOR: "orig",
        TORY: "orig",
        TCON: "genre",
        TCO: "genre",
      };
    let i = 10;
    if (head[5] & 0x40) i += v === 4 ? syn(b, 10) : u32(b, 10) + 4;
    while (i + 10 < b.length) {
      const id = str(b, i, old ? 3 : 4);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      const n = old
          ? (b[i + 3] << 16) | (b[i + 4] << 8) | b[i + 5]
          : v === 4
            ? syn(b, i + 4)
            : u32(b, i + 4),
        h = old ? 6 : 10;
      if (n <= 0 || i + h + n > b.length) break;
      if (map[id]) out[map[id]] = id3Text(b.subarray(i + h, i + h + n));
      i += h + n;
    }
    return out;
  }
  async function id3v1(file) {
    if (file.size < 128) return {};
    const b = await read(file, file.size - 128, 128);
    if (str(b, 0, 3) !== "TAG") return {};
    return {
      title: loose(b.subarray(3, 33)),
      artist: loose(b.subarray(33, 63)),
      year: loose(b.subarray(93, 97)),
    };
  }
  async function mp4(file) {
    const out = {},
      names = {
        "\u00a9nam": "title",
        "\u00a9ART": "artist",
        "\u00a9day": "year",
        "\u00a9gen": "genre",
      };
    async function walk(a, end, path) {
      while (a + 8 <= end) {
        const h = await read(file, a, 16);
        if (h.length < 8) return;
        let n = u32(h, 0),
          skip = 8;
        const id = str(h, 4, 4);
        if (n === 1) {
          n = u32(h, 8) * 4294967296 + u32(h, 12);
          skip = 16;
        }
        if (n === 0) n = end - a;
        if (n < 8) return;
        if (path === "ilst" && names[id]) {
          const d = await read(file, a + 8, Math.min(n - 8, 2000));
          out[names[id]] = dec(d.subarray(16, u32(d, 0)), "utf-8");
        } else if (["moov", "udta", "ilst"].includes(id)) await walk(a + skip, a + n, id);
        else if (id === "meta") await walk(a + skip + 4, a + n, id);
        a += n;
      }
    }
    await walk(0, file.size, "");
    return out;
  }
  async function ogg(file) {
    const raw = await read(file, 0, 200000),
      out = {};
    const s = new TextDecoder("latin1").decode(raw);
    let i = s.indexOf("\x03vorbis");
    i = i >= 0 ? i + 7 : s.indexOf("OpusTags") >= 0 ? s.indexOf("OpusTags") + 8 : -1;
    if (i < 0) return out;
    i += 4 + u32le(raw, i);
    let n = u32le(raw, i);
    for (i += 4; n-- > 0 && i + 4 < raw.length;) {
      const l = u32le(raw, i),
        t = dec(raw.subarray(i + 4, i + 4 + l), "utf-8"),
        k = t.indexOf("=");
      const key = {
        title: "title",
        artist: "artist",
        date: "year",
        originaldate: "orig",
        genre: "genre",
      }[t.slice(0, k).toLowerCase()];
      if (key) out[key] = t.slice(k + 1);
      i += 4 + l;
    }
    return out;
  }
  async function wav(file) {
    const out = {};
    for (let a = 12; a + 8 < file.size;) {
      const h = await read(file, a, 12),
        id = str(h, 0, 4),
        n = u32le(h, 4);
      if (id === "LIST" && str(h, 8, 4) === "INFO") {
        const b = await read(file, a + 12, Math.min(n - 4, 100000));
        for (let i = 0; i + 8 <= b.length;) {
          const k = { INAM: "title", IART: "artist", ICRD: "year", IGNR: "genre" }[str(b, i, 4)],
            l = u32le(b, i + 4);
          if (k) out[k] = loose(b.subarray(i + 8, i + 8 + l));
          i += 8 + l + (l & 1);
        }
      }
      a += 8 + n + (n & 1);
    }
    return out;
  }
  async function readTags(file) {
    let t = {};
    try {
      const h = await read(file, 0, 12);
      if (str(h, 0, 3) === "ID3") t = await id3(file, h);
      else if (str(h, 4, 4) === "ftyp") t = await mp4(file);
      else if (str(h, 0, 4) === "OggS") t = await ogg(file);
      else if (str(h, 0, 4) === "RIFF") t = await wav(file);
      if (!t.title) t = Object.assign(await id3v1(file), t);
    } catch (e) {
      t = {}; // beschädigte Angaben: dann zählt der Dateiname
    }
    const y = String(t.orig || t.year || "").match(/(1[5-9]|20)\d\d/);
    return {
      title: t.title || "",
      artist: t.artist || "",
      genre: t.genre || "",
      year: y ? +y[0] : 0,
    };
  }
  MM.tags = { readTags };
})();
