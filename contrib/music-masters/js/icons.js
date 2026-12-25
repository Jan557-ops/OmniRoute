/* Eigene Symbole und das Logo als SVG */
(function () {
  "use strict";
  const MM = (globalThis.MM = globalThis.MM || {});
  const I = {
    mic: '<rect x="17" y="5" width="14" height="23" rx="7"/><path d="M10 22v2a14 14 0 0 0 28 0v-2M24 38v6M16 44h16"/>',
    tape: '<rect x="4" y="10" width="40" height="28" rx="4"/><circle cx="16" cy="23" r="5"/><circle cx="32" cy="23" r="5"/><path d="M21 23h6M13 38l3-6h16l3 6"/>',
    cd: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="6"/><path d="M24 11a13 13 0 0 1 13 13M24 37a13 13 0 0 1-13-13"/>',
    globe:
      '<circle cx="24" cy="24" r="19"/><path d="M5 24h38M24 5c7 6 9 12 9 19s-2 13-9 19c-7-6-9-12-9-19s2-13 9-19z"/>',
    heart: '<path d="M24 42S5 30 5 17a10 10 0 0 1 19-5 10 10 0 0 1 19 5c0 13-19 25-19 25z"/>',
    guitar:
      '<path d="M43 5l-8 8M38 4l6 6M35 13L25 23"/><path d="M27 21c-3-3-8-3-10 1-1 3-3 3-6 4-6 2-8 9-3 14s12 3 14-3c1-3 1-5 4-6 4-2 4-7 1-10z"/><circle cx="17" cy="31" r="3"/>',
    sun: '<circle cx="24" cy="24" r="9"/><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M39 9l-4 4M13 35l-4 4"/>',
    film: '<rect x="5" y="16" width="38" height="26" rx="3"/><path d="M5 16l3-9 35 5-1 4M15 8l-3 8M26 9l-3 7M36 11l-3 5"/>',
    vinyl:
      '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="12"/><circle cx="24" cy="24" r="5"/>',
    disco:
      '<circle cx="24" cy="28" r="16"/><path d="M24 3v9M8 28h32M11 19h26M11 37h26M24 12c-9 9-9 23 0 32M24 12c9 9 9 23 0 32"/>',
    phones:
      '<path d="M7 32v-7a17 17 0 0 1 34 0v7"/><rect x="5" y="29" width="8" height="14" rx="3"/><rect x="35" y="29" width="8" height="14" rx="3"/>',
    wave: '<path d="M5 20v8M12 13v22M19 6v36M26 15v18M33 9v30M40 18v12"/>',
    star: '<path d="M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z"/>',
    snow: '<path d="M24 4v40M7 14l34 20M41 14L7 34M18 7l6 6 6-6M18 41l6-6 6 6M8 21l8-2-2-8M40 27l-8 2 2 8M40 21l-8-2 2-8M8 27l8 2-2 8"/>',
    mask: '<path d="M6 9c12 4 24 4 36 0 2 16-5 33-18 33S4 25 6 9z"/><path d="M13 20c3-2 6-2 8 0M27 20c2-2 5-2 8 0M15 29c5 6 13 6 18 0"/>',
    note: '<path d="M18 37V9l22-5v28"/><circle cx="12" cy="37" r="6"/><circle cx="34" cy="32" r="6"/><path d="M18 17l22-5"/>',
    crown: '<path d="M5 37h38l3-24-12 10L24 6 14 23 2 13z"/><path d="M6 43h36"/>',
    bolt: '<path d="M27 3L9 27h13l-3 18 20-26H25z"/>',
    target:
      '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="11"/><circle cx="24" cy="24" r="3"/>',
    up: '<path d="M5 38l13-14 8 8L43 12M31 11h12v12"/>',
    calendar:
      '<rect x="5" y="9" width="38" height="34" rx="4"/><path d="M5 19h38M15 4v9M33 4v9M14 28h4M30 28h4M14 36h4M30 36h4"/>',
    versus: '<path d="M4 12l9 24 9-24M44 16c-2-6-14-6-14 1s14 5 14 12-13 8-15 1"/>',
  };
  const icon = (n, cls) =>
    `<svg class="ic ${cls || ""}" viewBox="0 0 48 48" aria-hidden="true">${I[n] || I.note}</svg>`;
  // Logo: Schallplatte, aus der ein M aus Equalizer-Balken wächst
  const bars = [
    [-26, 40],
    [-15.6, 26],
    [-5.2, 14],
    [5.2, 14],
    [15.6, 26],
    [26, 40],
  ];
  const mark = (
    id
  ) => `<svg class="mark" viewBox="-60 -60 120 120" aria-hidden="true"><defs><linearGradient id="${id}g" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f6c445"/><stop offset="1" stop-color="#b5730f"/></linearGradient></defs>
<circle r="57" fill="#0b0820" stroke="url(#${id}g)" stroke-width="3"/><g fill="none" stroke="#5b4bb0" stroke-opacity=".55">${[50, 46, 42, 38].map((r) => `<circle r="${r}"/>`).join("")}</g>
<g fill="url(#${id}g)">${bars.map(([x, h]) => `<rect x="${x - 4}" y="${-h / 2 - (40 - h) / 2 + (40 - h) * 0.5}" width="8" height="${h}" rx="2" transform="translate(0 ${x < -20 || x > 20 ? 0 : (h - 40) * -0.18})"/>`).join("")}</g></svg>`;
  MM.icons = { icon, mark, names: Object.keys(I) };
})();
