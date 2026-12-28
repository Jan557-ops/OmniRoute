/** Zeichnet die Karte: Dateien laden, Linien entpacken, Ausschnitt auf eine Leinwand bringen. Kein Kartendienst, alles liegt in der Seite. */
type Ring = string[];
export interface RegionFile { id: string; name: string; c: [number, number]; b: [w: number, s: number, e: number, n: number]; q: number; water: Ring[]; stream: string[]; green: Ring[]; sand: Ring[]; field: Ring[]; reef?: Ring[]; roads: Record<string, string[]>; names: [string, number, number, number, string][]; spots: [string, number, number, number][]; peaks: [string, number, number, number][] }
interface WorldFile { q: number; land: Ring[]; lakes: Ring[]; border: string[]; rivers: string[]; lands: [string, number, number, number][]; cities: [string, number, number, number][] }
export interface View { x: number; y: number; z: number }

const RAD = Math.PI / 180;
export const mx = (lon: number) => (lon + 180) / 360;
export const my = (lat: number) => { const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * RAD); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const toLon = (x: number) => x * 360 - 180;
export const toLat = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD;
export const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };

/** Eine Linie steht als Folge kleiner Schritte da, je Punkt erst Breite, dann Länge. */
export function decode(s: string, q: number, w: number, so: number): [lon: number, lat: number][] {
  let i = 0, x = Math.round(w / q), y = Math.round(so / q); const out: [number, number][] = [], next = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { y += next(); x += next(); out.push([x * q, y * q]); }
  return out;
}
interface Shape { fill: Record<string, Path2D>; line: Record<string, Path2D>; x: number; y: number; u: number }
export interface Region extends Shape { f: RegionFile; w: number; h: number; streets: [number, number][]; coast: [number, number][] }
interface World extends Shape { f: WorldFile }
const path = () => new Path2D();
function trace(p: Path2D, pts: [number, number][], x: number, y: number, u: number, close: boolean) { pts.forEach(([lo, la], i) => (i ? p.lineTo((mx(lo) - x) / u, (my(la) - y) / u) : p.moveTo((mx(lo) - x) / u, (my(la) - y) / u))); if (close) p.closePath(); }

const files = new Map<string, Promise<unknown>>(), regions = new Map<string, Region>(); let world: World | null = null;
async function read<T>(name: string): Promise<T> { const r = await fetch(new URL(`karte/${name}.json`, document.baseURI)); if (!r.ok) throw new Error(`Karte ${name}: ${r.status}`); return r.json() as Promise<T>; }
const once = <T>(k: string, f: () => Promise<T>): Promise<T> => { if (!files.has(k)) files.set(k, f().catch((e) => { files.delete(k); throw e; })); return files.get(k) as Promise<T>; };
export const loadWorld = () => once("welt", async () => {
  const f = await read<WorldFile>("welt"), u = 2 ** -20, s: World = { f, x: 0, y: 0, u, fill: { land: path(), lakes: path() }, line: { border: path(), rivers: path() } };
  for (const k of ["land", "lakes"] as const) for (const g of f[k]) for (const r of g) trace(s.fill[k]!, decode(r, f.q, -180, -90), 0, 0, u, true);
  for (const k of ["border", "rivers"] as const) for (const l of f[k]) trace(s.line[k]!, decode(l, f.q, -180, -90), 0, 0, u, false);
  return (world = s);
});
export const loadRegion = (id: string) => once(id, async () => {
  const f = await read<RegionFile>(id), [w, s, e, n] = f.b, u = 2 ** -26, x = mx(w), y = my(n), r: Region = { f, x, y, u, w: (mx(e) - x) / u, h: (my(s) - y) / u, fill: {}, line: {}, streets: [], coast: [] };
  for (const k of ["water", "green", "sand", "field", "reef"] as const) { const p = (r.fill[k] = path()); for (const g of f[k] ?? []) for (const l of g) { const pts = decode(l, f.q, w, s); trace(p, pts, x, y, u, true); if (k === "water") r.coast.push(...pts); } }
  r.line.stream = path(); for (const l of f.stream) trace(r.line.stream, decode(l, f.q, w, s), x, y, u, false);
  for (const [k, l] of Object.entries(f.roads)) { const p = (r.line[k] = path()); for (const o of l) { const pts = decode(o, f.q, w, s); trace(p, pts, x, y, u, false); if ("cde".includes(k)) r.streets.push(...pts); } }
  if (!r.streets.length) for (const o of f.roads.b ?? []) r.streets.push(...decode(o, f.q, w, s));
  regions.set(id, r); return r;
});
export const regionOf = (id: string) => regions.get(id);

/** Stelle an einer Straße im Umkreis. Gleicher Startwert, gleiche Stelle. `shore`: möglichst nah ans Wasser. */
export function settle(r: Region, at: { lat: number; lon: number }, [lo, hi]: [number, number], seed: number, shore = false): { lat: number; lon: number } {
  let s = seed || 1; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return ((s ^ (s >>> 15)) >>> 0) / 2 ** 32; };
  const [w, so, e, n] = r.f.b, mw = (e - w) * 0.03, mh = (n - so) * 0.03, inside = ([x, y]: [number, number]) => x > w + mw && x < e - mw && y > so + mh && y < n - mh, dist = (p: [number, number]) => km(at, { lat: p[1], lon: p[0] });
  // Auf Inseln ohne Straßen bleibt das Ufer selbst, zum Beispiel für einen Bungalow auf dem Wasser.
  const thin = shore && r.streets.length < 400, pool = thin && r.coast.some(inside) ? r.coast : r.streets.length ? r.streets : r.coast; if (!pool.length) return at;
  let best: [number, number] | null = null, off = Infinity; const good: [number, number][] = [];
  for (let i = 0; i < 700 && good.length < (shore && !thin ? 24 : 1); i++) { const p = pool[Math.floor(rnd() * pool.length)]!; if (!inside(p)) continue; const d = dist(p), o = d < lo ? lo - d : d > hi ? d - hi : 0; if (!o) good.push(p); else if (o < off) { off = o; best = p; } }
  if (good.length > 1 && r.coast.length) { const c = Math.cos(at.lat * RAD), wet = (p: [number, number]) => { let m = Infinity; for (let i = 0; i < r.coast.length; i += 2) { const q = r.coast[i]!, d = (q[1] - p[1]) ** 2 + ((q[0] - p[0]) * c) ** 2; if (d < m && inside(q)) m = d; } return m; }; let m = Infinity; for (const p of good) { const d = wet(p); if (d < m) { m = d; best = p; } } } else if (good[0]) best = good[0];
  return best ? { lat: best[1], lon: best[0] } : at;
}

const INK = { sea: "#0f2231", land: "#1b232c", lake: "#12293a", green: "#1d3029", sand: "#38331f", field: "#27463a", reef: "#1f5a66", border: "#4a5866", stream: "#1a3a50", rail: "#404b57", a: "#a87d35", b: "#667381", c: "#4c5966", d: "#3d4853", e: "#313b45" } as const;
/** Ab welcher Stufe eine Straße zu sehen ist und wie breit sie bei Stufe 12 ist. */
const ROADS: [k: "e" | "d" | "c" | "b" | "a", from: number, px: number, max: number][] = [["e", 12.7, 0.75, 9], ["d", 11.2, 1.1, 11], ["c", 10, 1.5, 13], ["b", 9, 1.9, 15], ["a", 7.5, 2.3, 17]];
export const DETAIL = 8.4, MINZ = 1.2, MAXZ = 17.5;
export interface Box { x: number; y: number; w: number; h: number }
const hits = (a: Box, l: Box[]) => l.some((b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y);

/** `taken`: Flächen, die Pins schon belegen. Beschriftung weicht ihnen aus. */
export function paint(c: CanvasRenderingContext2D, W: number, H: number, ratio: number, v: View, shown: Region[], taken: Box[]) {
  const size = 256 * 2 ** v.z, sx = (x: number) => (x - v.x) * size + W / 2, sy = (y: number) => (y - v.y) * size + H / 2, font = (px: number, bold = false) => { c.font = `${bold ? 650 : 520} ${px}px "Archivo Variable", system-ui, sans-serif`; };
  c.setTransform(ratio, 0, 0, ratio, 0, 0); c.fillStyle = INK.sea; c.fillRect(0, 0, W, H); c.lineJoin = c.lineCap = "round";
  const enter = (s: Shape) => { const k = size * s.u; c.save(); c.translate(sx(s.x), sy(s.y)); c.scale(k, k); return k; }, line = (s: Shape, n: string, color: string, px: number, k: number, dash: number[] = []) => { const p = s.line[n]; if (!p) return; c.strokeStyle = color; c.lineWidth = px / k; c.setLineDash(dash.map((d) => d / k)); c.stroke(p); c.setLineDash([]); };
  if (world) {
    const k = enter(world); c.fillStyle = INK.land; c.fill(world.fill.land!, "evenodd"); c.fillStyle = INK.lake; c.fill(world.fill.lakes!, "evenodd");
    if (v.z > 3) line(world, "rivers", INK.stream, Math.min(2, 0.5 + (v.z - 3) * 0.3), k); line(world, "border", INK.border, v.z < 4 ? 0.7 : 1.1, k, v.z > 6 ? [6, 4] : []); c.restore();
  }
  for (const r of shown) {
    const k = enter(r); c.beginPath(); c.rect(0, 0, r.w, r.h); c.clip(); c.fillStyle = INK.land; c.fillRect(0, 0, r.w, r.h);
    for (const [n, col] of [["green", INK.green], ["sand", INK.sand], ["field", INK.field], ["water", INK.sea], ["reef", INK.reef]] as const) { c.fillStyle = col; c.fill(r.fill[n]!, "evenodd"); }
    line(r, "stream", INK.stream, Math.max(0.8, Math.min(5, 1.7 ** (v.z - 12.5))), k); if (v.z > 11) line(r, "z", INK.rail, 1.2, k, [7, 4]);
    for (const [n, from, px, max] of ROADS) if (v.z >= from) line(r, n, INK[n], Math.max(0.6, Math.min(max, px * 1.62 ** (v.z - 12))), k);
    c.restore();
  }

  // Beschriftung. Was zuerst kommt, ist wichtiger; der Rest bleibt weg, wenn kein Platz mehr ist.
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 3; c.strokeStyle = "#12181f"; const boxes = [...taken], covered = (lat: number, lon: number) => shown.some(({ f: { b } }) => lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3]);
  const text = (t: string, x: number, y: number, px: number, color: string, bold = false, angle = 0) => {
    if (x < -60 || x > W + 60 || y < -20 || y > H + 20) return; font(px, bold); const w = c.measureText(t).width, a = Math.abs(Math.cos(angle)), b = Math.abs(Math.sin(angle)), bw = w * a + px * b, bh = w * b + px * a, box = { x: x - bw / 2 - 4, y: y - bh / 2 - 3, w: bw + 8, h: bh + 6 }; if (hits(box, boxes)) return;
    boxes.push(box); c.save(); c.translate(x, y); if (angle) c.rotate(angle); c.strokeText(t, 0, 0); c.fillStyle = color; c.fillText(t, 0, 0); c.restore();
  };
  if (world && v.z < 6.4) for (const [n, la, lo, rank] of world.f.lands) if (rank <= v.z + 0.6) text(n.toUpperCase(), sx(mx(lo)), sy(my(la)), v.z < 3 ? 10 : 11.5, "#7f8fa0", true);
  const dot = (x: number, y: number) => { c.fillStyle = "#93a3b2"; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); };
  if (world && v.z > 3) for (const [n, la, lo, rank] of world.f.cities) { if (rank > (v.z - 2.6) * 1.55) break; const x = sx(mx(lo)), y = sy(my(la)); if (x < 0 || y < 0 || x > W || y > H || covered(la, lo)) continue; const l = boxes.length; text(n, x, y - 9, rank < 3 ? 13 : 12, "#c3ced8", rank < 3); if (boxes.length > l) dot(x, y); }
  for (const { f } of shown) {
    for (const [n, la, lo, rank] of f.spots) if (rank <= (v.z < 10 ? 0 : v.z < 11 ? 1 : v.z < 12.3 ? 2 : v.z < 13.4 ? 3 : 4) && !(rank === 0 && v.z > 14)) text(n, sx(mx(lo)), sy(my(la)), [16, 13.5, 13, 12.5, 12][rank] ?? 12, rank < 2 ? "#e6edf2" : "#a9b8c5", rank < 2);
    if (v.z > 9.5) for (const [n, la, lo, e] of f.peaks) text(`▲ ${n}${e ? ` ${e} m` : ""}`, sx(mx(lo)), sy(my(la)), 11.5, "#b5a98c");
    if (v.z > 13) for (const [n, la, lo, ang, k] of f.names) if ("ab".includes(k) || v.z > (k === "c" ? 13.5 : k === "d" ? 14 : 14.4)) text(n, sx(mx(lo)), sy(my(la)), v.z > 15.5 ? 12.5 : 11, "#93a2b0", false, ang * RAD);
  }
}
