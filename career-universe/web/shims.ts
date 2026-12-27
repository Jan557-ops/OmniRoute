/** Ersatz für die drei Node-Bausteine der Spiellogik im Browser. Dateiformate bleiben identisch zu Node. */
import { gzipSync as gz, gunzipSync as gunz, strFromU8, strToU8 } from "fflate";

export const randomBytes = (n: number) => ({ toString: (_enc: "hex") => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("") });
export const gzipSync = (s: string) => gz(strToU8(s), { level: 6 });
export const gunzipSync = (b: Uint8Array) => { const t = strFromU8(gunz(b)); return { toString: () => t }; };
