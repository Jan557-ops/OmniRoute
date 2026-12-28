import type { Row } from "./db/store.ts";
import { INFO_CLASS_LABEL } from "../shared/constants.ts";
import { fmtDate, fmtLong } from "../shared/dates.ts";
import { aggregate } from "../shared/stats.ts";
import { Ctx } from "./engine/context.ts";
import { money } from "./engine/fmt.ts";
import { seasonReview } from "./engine/season.ts";
import { currentRank } from "./engine/coach.ts";

type Block = { t: "h1" | "h2" | "p" | "li" | "meta"; s: string } | { t: "table"; head: string[]; rows: string[][] };
/** Gemeinsame Inhaltsstruktur für Markdown und PDF. */
function blocks(c: Ctx): { title: string; sub: string; blocks: Block[] } {
  const b: Block[] = [], me = c.self(), n = (v: number | null) => (v == null ? "–" : v.toLocaleString("de-DE")), seasons = c.all("SELECT s.*, cl.name club FROM season s LEFT JOIN club cl ON cl.id=s.club_id WHERE s.career_id=? ORDER BY s.start_date");
  const base = c.all("SELECT * FROM baseline_stat WHERE career_id=? ORDER BY season_label"), t = aggregate(c.all("SELECT * FROM match WHERE career_id=? AND status='played' AND info_class<>'simulated' AND team='club' AND competition_id NOT IN (SELECT id FROM competition WHERE type='friendly')") as any, c.career.mode, base as any);
  b.push({ t: "h1", s: "Überblick" }, { t: "p", s: `${me.name}${me.birth_date ? `, geboren am ${fmtLong(me.birth_date)}` : ""}${me.nationality ? `, ${me.nationality}` : ""}. Dokumentiert seit ${fmtLong(c.career.start_date)}, Stand ${fmtLong(c.date)}.` });
  b.push({ t: "table", head: ["Spiele", "S", "U", "N", ...(c.isPlayer ? ["Tore", "Vorlagen", "Ø Note"] : ["Tore", "Punkte/Spiel"])], rows: [[String(t.apps), String(t.wins), String(t.draws), String(t.losses), ...(c.isPlayer ? [String(t.goals), String(t.assists), n(t.rating)] : [`${t.gf}:${t.ga}`, n(t.pointsPerGame)])]] });
  const aw = c.all("SELECT a.*, s.label FROM award a LEFT JOIN season s ON s.id=a.season_id WHERE a.career_id=? ORDER BY a.date");
  if (aw.length) { b.push({ t: "h2", s: "Titel und Auszeichnungen" }); for (const a of aw) b.push({ t: "li", s: `${a.name} (${a.label ?? fmtDate(a.date)})` }); }
  if (base.length) { b.push({ t: "h2", s: "Vor Beginn der Dokumentation" }, { t: "table", head: ["Saison", "Verein", "Wettbewerb", "Spiele", "Tore", "Vorlagen"], rows: base.map((x) => [x.season_label, x.club_name, x.competition, String(x.apps), String(x.goals), String(x.assists)]) }); }
  for (const s of seasons) {
    const r = s.review ?? seasonReview(c, { ...s, final_rank: s.final_rank ?? currentRank(c, s.id) });
    b.push({ t: "h1", s: `Saison ${s.label}` }, { t: "meta", s: `${s.club ?? "Ohne Verein"}${s.final_rank ? ` · Platz ${s.final_rank}` : ""}${s.status === "active" ? " · laufend" : ""}` });
    for (const p of r.text) b.push({ t: "p", s: p });
    if (r.competitions?.length) b.push({ t: "table", head: ["Wettbewerb", "Spiele", "S/U/N", ...(c.isPlayer ? ["Tore", "Vorlagen", "Ø Note"] : ["Tore", "Punkte/Spiel"])], rows: r.competitions.map((x: Row) => x.open && !x.apps ? [x.name, String(x.open), x.openRecord, "–", "–", "–"] : [x.name, String(x.apps), `${x.wins}/${x.draws}/${x.losses}`, ...(c.isPlayer ? [String(x.goals), String(x.assists), n(x.rating)] : [`${x.gf}:${x.ga}`, n(x.pointsPerGame)])]) });
    const ch = c.all("SELECT * FROM chronicle WHERE career_id=? AND season_id=? AND kind NOT IN ('season') ORDER BY date, rowid", s.id);
    if (ch.length) { b.push({ t: "h2", s: "Chronik" }); for (const e of ch) b.push({ t: "li", s: `${fmtDate(e.date)}: ${e.title}${e.body ? ` – ${e.body}` : ""}${e.info_class === "confirmed" ? "" : ` [${INFO_CLASS_LABEL[e.info_class as keyof typeof INFO_CLASS_LABEL]}]`}` }); }
  }
  const mv = c.all("SELECT date,value FROM metric WHERE career_id=? AND name='market_value' ORDER BY date");
  if (mv.length > 1) { const peak = mv.reduce((a, x) => (x.value > a.value ? x : a)); b.push({ t: "h1", s: "Entwicklung" }, { t: "p", s: `Marktwert von ${money(mv[0]!.value)} (${fmtDate(mv[0]!.date)}) auf ${money(mv.at(-1)!.value)}; Höchstwert ${money(peak.value)} am ${fmtDate(peak.date)}.` }); }
  b.push({ t: "meta", s: "Ergebnisse stammen aus den Eingaben des Nutzers. Medienberichte, Finanzen, Beziehungen und Ereignisse sind simulierte Inhalte von Career Universe. Kein offizielles Produkt von EA SPORTS, Vereinen oder Verbänden." });
  return { title: me.name, sub: `Das Karrierebuch · ${c.isPlayer ? "Spieler" : "Trainer"} · ${seasons[0]?.label ?? ""}${seasons.length > 1 ? ` bis ${seasons.at(-1)!.label}` : ""}`, blocks: b };
}
export function bookMarkdown(c: Ctx): string {
  const d = blocks(c), esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " "), out = [`# ${d.title}`, "", `*${d.sub}*`];
  let prev = "";
  for (const x of d.blocks) {
    if (x.t === "table") out.push("", `| ${x.head.join(" | ")} |`, `|${x.head.map(() => " --- |").join("")}`, ...x.rows.map((r) => `| ${r.map(esc).join(" | ")} |`));
    else { if (!(x.t === "li" && prev === "li")) out.push(""); out.push({ h1: `## ${x.s}`, h2: `### ${x.s}`, p: x.s, li: `- ${esc(x.s)}`, meta: `*${x.s}*` }[x.t]); }
    prev = x.t;
  }
  return out.join("\n") + "\n";
}
const joinBytes = (l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
/** PDF-Bibliothek und Schriften kommen von außen, damit sie erst beim Export geladen werden. */
export interface PdfKit { Document: new (o: object) => any; regular: Uint8Array; bold: Uint8Array }
export function bookPdf(c: Ctx, kit: PdfKit): Promise<Uint8Array> {
  const d = blocks(c), accent = c.club()?.color1 ?? "#c98a1b", ink = "#1a2027", soft = "#5b6875", doc = new kit.Document({ size: "A4", margins: { top: 64, bottom: 64, left: 62, right: 62 }, bufferPages: true, info: { Title: `${d.title} – Karrierebuch`, Creator: "Career Universe" } });
  const parts: Uint8Array[] = [], W = doc.page.width - 124;
  const done = new Promise<Uint8Array>((ok, no) => { doc.on("data", (x: Uint8Array) => parts.push(x)); doc.on("end", () => ok(joinBytes(parts))); doc.on("error", no); });
  // Eingebettete Schrift statt der PDF-Standardschriften, damit auch Namen wie „Łukasz“ oder „Şahin“ korrekt erscheinen.
  doc.registerFont("r", kit.regular); doc.registerFont("b", kit.bold);
  const room = (h: number) => { if (doc.y + h > doc.page.height - 64) doc.addPage(); };
  doc.rect(0, 0, doc.page.width, doc.page.height).fill("#0e1217"); doc.rect(62, 250, 64, 6).fill(accent);
  doc.fillColor("#eef2f5").font("b").fontSize(38).text(d.title, 62, 280, { width: W }); doc.moveDown(0.4).font("r").fontSize(13).fillColor("#b3c0cb").text(d.sub, { width: W });
  doc.fontSize(9).text("CAREER UNIVERSE", 62, doc.page.height - 100, { characterSpacing: 2 });
  doc.addPage(); let first = true;
  for (const x of d.blocks) {
    if (x.t === "h1") { if (!first) { if (doc.y > 430) doc.addPage(); else doc.moveDown(1.6); } first = false; const y = doc.y; doc.rect(62, y + 4, 4, 18).fill(accent); doc.fillColor(ink).font("b").fontSize(18).text(x.s, 76, y, { width: W - 14 }); doc.x = 62; doc.moveDown(0.5); }
    else if (x.t === "h2") { room(50); doc.moveDown(0.6).fillColor(ink).font("b").fontSize(11.5).text(x.s, 62).moveDown(0.3); }
    else if (x.t === "p") doc.fillColor(ink).font("r").fontSize(9.8).text(x.s, 62, undefined, { width: W, lineGap: 3 }).moveDown(0.6);
    else if (x.t === "meta") doc.fillColor(soft).font("r").fontSize(8.6).text(x.s, 62, undefined, { width: W, lineGap: 2 }).moveDown(0.6);
    else if (x.t === "li") { room(24); const y = doc.y; doc.circle(66, y + 6, 1.6).fill(accent); doc.fillColor(ink).font("r").fontSize(9).text(x.s, 76, y, { width: W - 14, lineGap: 2 }); doc.x = 62; doc.moveDown(0.25); }
    else if (x.t === "table") {
      const w = x.head.map((_h, i) => Math.max(...[x.head[i]!, ...x.rows.map((r) => r[i] ?? "")].map((s) => Math.min(s.length, 30))) + 3), sum = w.reduce((a, v) => a + v, 0), cw = w.map((v) => (v / sum) * W);
      const row = (r: string[], head: boolean) => { room(22); const y = doc.y; let xx = 62; r.forEach((s, i) => { doc.fillColor(head ? soft : ink).font(head ? "b" : "r").fontSize(8.4).text(s, xx + 2, y + 4, { width: cw[i]! - 6, height: 11, ellipsis: true, lineBreak: false }); xx += cw[i]!; }); doc.moveTo(62, y + 19).lineTo(62 + W, y + 19).lineWidth(0.5).strokeColor("#d5dbe1").stroke(); doc.x = 62; doc.y = y + 20; };
      row(x.head, true); for (const r of x.rows) row(r, false); doc.moveDown(0.8);
    }
  }
  const range = doc.bufferedPageRange();
  for (let i = 1; i < range.count; i++) { doc.switchToPage(i); doc.page.margins.bottom = 0; doc.fillColor(soft).font("r").fontSize(8).text(`${d.title} · Karrierebuch`, 62, doc.page.height - 42, { width: W / 2, lineBreak: false }).text(String(i + 1), 62 + W / 2, doc.page.height - 42, { width: W / 2, align: "right", lineBreak: false }); }
  doc.end();
  return done;
}
