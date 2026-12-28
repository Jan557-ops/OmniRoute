export interface Spot { lat: number; lon: number }
const RAD = Math.PI / 180;
/** Luftlinie in Kilometern. */
export const km = (a: Spot, b: Spot) => { const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
