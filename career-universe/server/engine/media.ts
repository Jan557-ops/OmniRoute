import type { Row } from "../db/store.ts";
import type { InfoClass } from "../../shared/constants.ts";
import { diffDays } from "../../shared/dates.ts";
import { fresh } from "./voices.ts";
import { byComp, worldReplies } from "./world.ts";
import { FAN_HANDLES, OUTLETS } from "../data/names.ts";
import { clamp, Ctx, type Source } from "./context.ts";
import { fill } from "./fmt.ts";
import type { Rng } from "./rng.ts";
import { discuss } from "./social.ts";

export interface NewsInput { category: string; headline: string; body: string; info: InfoClass; persons?: string[]; importance?: number; src?: Source; style?: string; outlet?: { name: string; author: string; credibility: number } }
export function publish(ctx: Ctx, n: NewsInput): Row {
  const rng = ctx.rng("news", ctx.date, n.headline);
  const journalists = ctx.people("journalist");
  let outlet = n.outlet;
  if (!outlet) {
    const pool = n.style ? OUTLETS.filter((o) => o.style === n.style) : n.info === "rumor" ? OUTLETS.filter((o) => ["insider", "boulevard", "international"].includes(o.style)) : OUTLETS.filter((o) => o.style !== "insider");
    const o = rng.pick(pool.length ? pool : OUTLETS);
    outlet = { name: o.name, credibility: clamp(o.credibility + rng.int(-6, 6), 5, 98), author: journalists.find((j) => j.outlet === o.name)?.name ?? "Redaktion" };
  }
  return ctx.add("news", { date: ctx.date, category: n.category, headline: n.headline, body: n.body, outlet: outlet.name, author: outlet.author, credibility: outlet.credibility, info_class: n.info, persons: n.persons ?? [], importance: n.importance ?? 1, source_type: n.src?.type, source_id: n.src?.id });
}

/* ───────── Spielberichte ───────── */
const V = (rng: Rng, ...a: string[]) => rng.pick(a);
export function matchNews(ctx: Ctx, m: Row, info: { comp: string; club: string; records: string[] }) {
  const rng = ctx.rng("matchnews", m.id, m.revision);
  const me = ctx.self().name, last = me.split(" ").slice(1).join(" ") || me;
  const res = m.gf > m.ga ? "W" : m.gf < m.ga ? "L" : "D";
  const v = { me, last, opp: m.opponent, club: m.team === "national" ? ctx.one("SELECT country FROM national_status WHERE career_id=?")?.country : info.club, s: `${m.gf}:${m.ga}`, comp: info.comp, g: m.goals, a: m.assists, min: m.minutes, r: m.rating?.toLocaleString("de-DE") };
  const src = { type: "match", id: m.id };
  const diff = Math.abs(m.gf - m.ga);
  const p1 = res === "W" ? V(rng, "{club} hat die Begegnung gegen {opp} ({comp}) mit {s} für sich entschieden.", "{s} gegen {opp}: {club} nimmt den Sieg im Wettbewerb {comp} mit.")
    : res === "L" ? V(rng, "{club} muss sich {opp} in der {comp} mit {s} geschlagen geben.", "Rückschlag für {club}: Gegen {opp} steht am Ende ein {s}.")
    : V(rng, "{club} und {opp} trennen sich {s}.", "Keinen Sieger gab es zwischen {club} und {opp}: {s}.");
  let headline: string, p2: string, imp = 1;
  if (ctx.isPlayer) {
    if (!m.minutes) return;
    const good = (m.rating ?? 6.5) >= 8, bad = m.rating != null && m.rating < 6;
    if (m.goals >= 3) { headline = V(rng, "{last} schnürt den {g}er-Pack gegen {opp}", "{g} Tore! {last} überragt gegen {opp}"); imp = 3; }
    else if (m.goals && res === "W") { headline = V(rng, "{last} trifft beim {s} gegen {opp}", "{last} bringt {club} auf Kurs", "Torschütze {last}: {club} schlägt {opp}"); imp = 2; }
    else if (m.goals) headline = V(rng, "{last} trifft, {club} verpasst den Sieg", "Tor von {last} reicht {club} nicht");
    else if (m.red) { headline = V(rng, "Rot für {last}: {club} spielt {s} gegen {opp}", "Platzverweis! {last} sieht Rot"); imp = 2; }
    else if (good) headline = V(rng, "{last} zieht gegen {opp} die Fäden", "Starker Auftritt von {last} beim {s}");
    else if (bad) headline = V(rng, "{last} findet gegen {opp} nicht ins Spiel", "Schwieriger Abend für {last}");
    else headline = res === "W" ? "{club} schlägt {opp} {s}" : res === "D" ? "{club} und {opp} teilen die Punkte" : "{club} unterliegt {opp} {s}";
    const facts = [`${m.minutes} Minuten`, m.goals ? `${m.goals} ${m.goals === 1 ? "Tor" : "Tore"}` : "", m.assists ? `${m.assists} ${m.assists === 1 ? "Vorlage" : "Vorlagen"}` : "", m.rating ? `Note ${v.r}` : ""].filter(Boolean).join(", ");
    p2 = `Die Bilanz von {me}: ${facts}. ` + (good ? V(rng, "In dieser Form führt an {last} kaum ein Weg vorbei.", "Die Leistung unterstreicht die Ansprüche von {last}.") : bad ? V(rng, "Für {last} geht es nun darum, schnell eine Antwort zu geben.", "Auch solche Tage gehören dazu; der nächste Auftritt wird genau beobachtet werden.") : V(rng, "Ein solider Auftritt, ohne die ganz großen Ausschläge.", "{last} erfüllte die Aufgabe unaufgeregt.")) + (m.injury && m.injury_days ? ` Danach kam die schlechte Nachricht: ${m.injury}. {last} fällt voraussichtlich ${m.injury_days} Tage aus.` : "");
  } else {
    headline = res === "W" ? (diff >= 3 ? "{club} überrollt {opp}" : V(rng, "{club} schlägt {opp} {s}", "{last}s Plan geht auf: {s} gegen {opp}")) : res === "L" ? (diff >= 3 ? "Debakel für {club} gegen {opp}" : V(rng, "{club} verliert gegen {opp}", "{last} mit {club} ohne Punkte gegen {opp}")) : "{club} kommt gegen {opp} nicht über ein {s} hinaus";
    if (diff >= 3) imp = 2;
    const stat = m.possession != null ? ` ${m.possession} % Ballbesitz${m.shots != null ? `, ${m.shots} Abschlüsse` : ""} stehen in der Statistik.` : "";
    p2 = `Trainer {me} setzte auf ${m.formation ? `ein ${m.formation}` : "seine gewohnte Ordnung"}${m.tactic ? ` mit der Ausrichtung „${m.tactic}“` : ""}.${stat}`;
  }
  const rec = info.records.length ? ` ${info.records.join(" ")}` : "";
  publish(ctx, { category: "Leistung", headline: fill(headline, v), body: fill(`${p1} ${p2}`, v) + rec + (m.special ? ` Besonderes Ereignis: ${m.special}` : ""), info: "confirmed", persons: [me], importance: m.derby ? Math.max(2, imp) : imp, src });
}

/* ───────── Social Media ───────── */
export function fanPost(ctx: Ctx, text: string, kind: string, rng: Rng, src?: Source) {
  const h = rng.pick(FAN_HANDLES), f = ctx.state().followers;
  return ctx.add("social_post", { date: ctx.date, author: h.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), handle: h, kind, text, likes: Math.round(Math.sqrt(f) * rng.range(0.2, 2.4)), source_type: src?.type, source_id: src?.id });
}
export function matchSocial(ctx: Ctx, m: Row, club: string) {
  const rng = ctx.rng("social", m.id, m.revision), src = { type: "match", id: m.id };
  const last = ctx.self().name.split(" ").slice(1).join(" ") || ctx.self().name;
  const v = { last, opp: m.opponent, s: `${m.gf}:${m.ga}`, club };
  const win = m.gf > m.ga, loss = m.gf < m.ga;
  let pool: string[] = [];
  if (ctx.isPlayer && m.minutes) {
    if (m.injury && m.injury_days) pool.push("Gute Besserung, {last}. Komm stark zurück!", "Sieg oder nicht, mir macht gerade nur die Verletzung von {last} Sorgen.", "Ohne {last} werden das lange Wochen. Gute Besserung!");
    if (m.goals >= 2) pool.push("{last} war heute nicht zu halten. Einfach nur genießen.", "Mehrfachtorschütze {last}. Rahmt das Trikot ein.", "{last} schon wieder. Mir gehen die Worte aus.", "Kann bitte jemand {last} zudecken, dem ist heute heiß.", "Mein Sohn will jetzt ein {last}-Trikot. Danke auch, teuer.", "{opp} träumt heute Nacht von {last}.");
    else if (m.goals) pool.push("{last} trifft, wenn es darauf ankommt!", "Tor {last}. Mehr muss ich nicht sagen.", "Und wer war’s? {last}. Natürlich.", "Hab {last} vor dem Anpfiff getippt. Screenshot auf Anfrage.", "Typisches {last}-Tor.");
    if (m.rating >= 8) pool.push("Beste Leistung auf dem Platz: {last}.", "Wer {last} heute kritisiert, hat ein anderes Spiel gesehen.", "{last} war heute überall.", "Was {last} heute für Wege gegangen ist, sieht im Fernsehen keiner.", "Ohne {last} geht das heute anders aus.");
    if (m.rating != null && m.rating < 6) pool.push("Von {last} muss mehr kommen.", "Heute nichts zu sehen von {last}. Kopf hoch, nächstes Spiel.");
    if (m.red) pool.push("Diese Rote Karte war so unnötig, {last} …");
  }
  if (win) pool.push("{s} gegen {opp}! Genau so.", "Sieg ist Sieg. Weiter geht’s.", "Kurve heiser, alles richtig gemacht.", "{s}. Heimweg wird schön heute.", "Drei Punkte und das Bier war kalt. Mehr will ich nicht.", "War nicht hübsch, ist mir aber völlig egal.", "{opp} hatte heute nichts zu melden.", "Meine Nerven. Aber gewonnen.", "Wer hat eigentlich behauptet, {opp} wird schwer?", "Montag im Büro wird gut.", "Schlaf jetzt auf jeden Fall besser.", "{s}, nehm ich.");
  if (loss) pool.push("{s} gegen {opp}. Das tut weh.", "So kann man nicht auftreten. {club}, wacht auf.", "Vier Stunden Fahrt für das.", "Redet mich heute bitte keiner an.", "{opp} hat’s einfach mehr gewollt.", "Hab nach 70 Minuten abgeschaltet.", "Nächste Woche bin ich trotzdem wieder da. Leider.");
  if (!win && !loss) pool.push("{s} gegen {opp}. Zu wenig oder ein Punkt gewonnen? Diskutiert.");
  if (m.derby && win) pool.push("DERBYSIEGER! Diese Stadt schläft heute nicht.");
  if (!ctx.isPlayer) pool.push(win ? "Der Matchplan von {last} hat heute gesessen." : "Die Aufstellung von {last} verstehe, wer will.");
  pool = byComp(pool, ctx.get("competition", m.competition_id).type);
  for (let i = m.derby || m.goals >= 2 ? 3 : 2; i-- > 0 && pool.length; ) { const t = fresh(ctx, "fans", pool, rng); pool.splice(pool.indexOf(t), 1); discuss(ctx, fanPost(ctx, fill(t, v), "fan", rng, src).id); }
}

export interface Picture { id: string; w: number; h: number }
export function userPost(ctx: Ctx, text: string, kind: string, dealId?: string, pictures: Picture[] = []) {
  const s = ctx.state(), rng = ctx.rng("post", ctx.date, text, pictures.length);
  const likes = Math.round(s.followers * rng.range(0.015, 0.06) * (0.6 + s.fans / 125) * (dealId ? 0.45 : 1) * (pictures.length ? 1.35 : 1));
  const post = ctx.add("social_post", { date: ctx.date, author: ctx.self().name, handle: handleOf(ctx.self().name), own_post: 1, kind, text, likes, deal_id: dealId, pictures: pictures.length ? pictures : null });
  const src = { type: "post", id: post.id };
  const recent = ctx.one("SELECT COUNT(*) n FROM social_post WHERE career_id=? AND own_post=1 AND parent_id IS NULL AND date>=date(?,'-7 day')", ctx.date)!.n;
  // Gelöschte Beiträge zählen mit, sonst ließe sich die Grenze umgehen.
  const paid = ctx.one("SELECT COUNT(*) n FROM effect_log WHERE career_id=? AND target='followers' AND reason='Reichweite eigener Beitrag' AND date>=date(?,'-7 day')", ctx.date)!.n;
  const tone = analyzeTone(text);
  // Mehr als drei Beiträge pro Woche bringen nichts mehr – verhindert Follower-Farming.
  const reach = recent <= 3 && paid < 3 ? 1 : 0;
  const tonal: Record<string, [number, number, string]> = { humble: [0.6, 0.4, "Sympathischer Beitrag"], confident: [0.4, 0, "Selbstbewusster Beitrag"], critical: [-0.8, -1, "Kritischer Beitrag sorgt für Diskussionen"], emotional: [0.6, -0.2, "Emotionaler Beitrag"], evasive: [0, 0, ""], neutral: [0.2, 0.1, "Beitrag kam an"] };
  const [f, md, why] = tonal[tone]!;
  if (reach && why) {
    ctx.adjust("fans", f, why, src);
    ctx.adjust("media", md, why, src);
    ctx.adjust("followers", Math.round(s.followers * 0.0012 * rng.range(0.4, 1.6) * ctx.cfg.followerGrowth), "Reichweite eigener Beitrag", src);
  }
  const replies: Record<string, string[]> = {
    humble: ["Genau diese Einstellung lieben wir.", "Bodenständig wie immer.", "Vorbild!", "Bleib so.", "Deswegen mag man dich."], confident: ["Große Worte. Jetzt liefern!", "So will ich das hören.", "Übermut tut selten gut …", "Screenshot ist gemacht.", "Mutig 😂"],
    critical: ["Endlich sagt’s mal einer.", "Interna gehören nicht hierher.", "Da brodelt es wohl.", "Oha.", "Popcorn steht bereit."], emotional: ["Gänsehaut.", "Danke für die ehrlichen Worte.", "Kopf hoch, wir stehen hinter dir.", "Kurz geschluckt.", "❤️"],
    evasive: ["Und was heißt das jetzt?", "Häh?", "Klartext bitte 😅"], neutral: ["Immer weiter!", "Stark.", "Wann gibt’s das Trikot zu gewinnen?", "Grüße aus Block C.", "Unterschreibst du mir am Samstag was?", "Läuft."],
  };
  const pool = dealId ? ["Wie viel haben sie dir dafür gezahlt?", "Hab ich schon bestellt.", "Werbung, aber wenigstens gut gemacht.", "Rabattcode?", "Und nächste Woche dann Zahnpasta 😂"] : pictures.length ? [] : replies[tone]!;
  if (pictures.length) worldReplies(ctx, post, rng.int(2, 4), rng, { src, photo: true }); else if (s.reputation > 40 && rng.chance(0.6)) worldReplies(ctx, post, 1, rng, { src });
  const left = [...pool];
  for (let i = rng.int(1, 3); i-- > 0 && left.length; ) { const t = fresh(ctx, "fans", left, rng); left.splice(left.indexOf(t), 1); ctx.store.update("social_post", fanPost(ctx, t, "comment", rng, src).id, { parent_id: post.id, likes: rng.int(0, 60) }); }
  discuss(ctx, post.id);
  return post;
}
export const handleOf = (name: string) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/* ───────── Tonalitätsanalyse (regelbasiert) ───────── */
const TONES: [string, RegExp][] = [
  ["critical", /\b(schlecht|enttäusch\w*|kritik|kritisier\w*|unfair|schuld|wütend|sauer|frech\w*|lächerlich|schande|versag\w*|katastroph\w*|inakzeptabel|respektlos\w*|unzufrieden)\b/i],
  ["humble", /\b(team|mannschaft|gemeinsam|danke?|dankbar|demut|demütig|arbeit\w*|lernen|kollegen|jungs|bescheiden|respekt)\b/i],
  ["confident", /\b(bester?|beste|titel|gewinnen|ich werde|niemand|überragend|weltklasse|anspruch|selbstbewusst|liefern|angreifen|meister\w*)\b/i],
  ["evasive", /\b(kein kommentar|dazu (sage|möchte) ich|abwarten|schauen wir|mal sehen|intern|später|weiß (ich )?nicht)\b/i],
  ["emotional", /\b(stolz|liebe|herz|traum|tränen|glücklich|überglücklich|traurig|unglaublich|wahnsinn|familie|emotional)\b|!!/i],
];
export function analyzeTone(text: string): string {
  const scored = TONES.map(([t, r]) => [t, (text.match(new RegExp(r.source, "gi")) ?? []).length] as const).filter((x) => x[1] > 0);
  return scored.sort((a, b) => b[1] - a[1])[0]?.[0] ?? "neutral";
}
