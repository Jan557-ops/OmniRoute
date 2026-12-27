import { addDays, diffDays } from "../../shared/dates.ts";
import { aggregate } from "../../shared/stats.ts";
import type { Row } from "../db/store.ts";
import type { Ctx, Source } from "./context.ts";
import { fill } from "./fmt.ts";
import type { Rng } from "./rng.ts";
import { discuss, famousAfterMatch } from "./social.ts";
import { fresh } from "./voices.ts";

/** Internationale Accounts im simulierten Feed: Vereine schreiben in ihrer Sprache, dazu große Fußballseiten.
 *  Sie sprechen nur über gespeicherte Spiele des Nutzers. Über andere Vereine wird nie ein Ergebnis oder Transfer behauptet. */
type Lang = "de" | "en" | "es" | "it" | "fr" | "pt" | "nl" | "tr";
const LANG: Record<string, Lang> = { Deutschland: "de", Österreich: "de", Schweiz: "de", England: "en", USA: "en", "Saudi-Arabien": "en", Spanien: "es", Italien: "it", Frankreich: "fr", Portugal: "pt", Niederlande: "nl", Türkei: "tr" };
interface Talk { win: string[]; draw: string[]; loss: string[]; next: string[]; idle: string[]; hero: string[] }
const CLUB: Record<Lang, Talk> = {
  de: { win: ["Abpfiff! {s} gegen {opp}. 💪", "Drei Punkte, alle glücklich.", "SIEG! {s}.", "Feierabend. Und zwar ein schöner."], draw: ["Schluss. {s} gegen {opp}.", "Punkteteilung. Weiter geht’s."], loss: ["Schluss. {s} gegen {opp}. Mund abputzen.", "Heute nicht unser Tag. Danke für die Unterstützung."], next: ["Morgen. {opp}. Wer ist dabei?", "Noch einmal schlafen."], idle: ["Training. Sonne. Läuft.", "Guten Morgen, wer ist schon wach?", "Volle Hütte, gute Laune. So muss das.", "Zeigt uns euer liebstes Trikot aus dem Schrank 👇"], hero: ["{last}. Einfach {last}.", "Unser Mann des Abends: {me}."] },
  en: { win: ["FULL TIME. {s}. Get in! 👊", "Three points. Safe journey home.", "That winning feeling 😌", "Job done against {opp}."], draw: ["Full time: {s}. We go again.", "All square at the end."], loss: ["Full time: {s}. Not our day.", "Thank you for your support. We go again."], next: ["Tomorrow. {opp}. Are you ready?", "One more sleep 😴"], idle: ["Good morning 🌅", "Back to work.", "Coffee first. Then football.", "Caption this 👇", "Which kit was the best one ever? Wrong answers only."], hero: ["{last}. That’s the tweet.", "What a player. {me}."] },
  es: { win: ["¡FINAL! {s}. ¡Vamos! 💥", "Tres puntos más. ¡Qué noche!", "Victoria y a seguir.", "¡Así, así!"], draw: ["Final del partido: {s}.", "Reparto de puntos. Seguimos."], loss: ["Final: {s}. Toca levantarse.", "Hoy no pudo ser. Gracias, afición."], next: ["Mañana. {opp}. ¿Quién se apunta?", "Queda un día ⏳"], idle: ["Buenos días, familia ☀️", "A trabajar.", "Misma ilusión de siempre.", "¿Desde dónde nos seguís? 🌍"], hero: ["{last}. Sin palabras.", "Otra noche de {me} 👏"] },
  it: { win: ["FINITA! {s}! 🔥", "Tre punti pesantissimi.", "Vittoria! Buonanotte a tutti 😴", "Che serata!"], draw: ["Finisce {s}.", "Un punto a testa."], loss: ["Finisce {s}. Testa alla prossima.", "Non è bastato. Grazie ragazzi."], next: ["Domani. {opp}. Ci siete?", "Ancora un giorno."], idle: ["Buongiorno a tutti ☕", "Si lavora.", "Stessa fame di sempre.", "Da dove ci seguite? 🌍"], hero: ["{last}. Punto.", "Serata da {me} 👏"] },
  fr: { win: ["C’EST FINI ! {s} ! 🔥", "La victoire est à nous.", "Trois points de plus. Bonne nuit 😴", "Quelle soirée !"], draw: ["Fin du match : {s}.", "Un point chacun."], loss: ["Fin du match : {s}. On relève la tête.", "Pas ce soir. Merci à nos supporters."], next: ["Demain. {opp}. Vous êtes prêts ?", "Encore une nuit."], idle: ["Bonjour la famille ☀️", "Au travail.", "Toujours la même envie.", "Vous nous suivez d’où ? 🌍"], hero: ["{last}. Tout simplement.", "Encore lui. {me} 👏"] },
  pt: { win: ["FIM DE JOGO! {s}! 💪", "Mais três pontos.", "Vitória! Que noite."], draw: ["Fim de jogo: {s}.", "Um ponto para cada lado."], loss: ["Fim de jogo: {s}. Cabeça erguida.", "Hoje não deu. Obrigado, adeptos."], next: ["Amanhã. {opp}. Vamos!", "Falta um dia ⏳"], idle: ["Bom dia, família ☀️", "Ao trabalho.", "A mesma ambição de sempre.", "De onde nos seguem? 🌍"], hero: ["{last}. Craque.", "Que jogador. {me} 👏"] },
  nl: { win: ["AFGELOPEN! {s}! 🔥", "Drie punten in de tas.", "Lekker, zo’n avond."], draw: ["Afgelopen: {s}.", "Een punt. Door."], loss: ["Afgelopen: {s}. Kop op.", "Niet onze avond. Bedankt voor de steun."], next: ["Morgen. {opp}. Wie is erbij?", "Nog één nachtje slapen."], idle: ["Goedemorgen ☀️", "Aan het werk.", "Altijd hetzelfde doel.", "Waar volg jij ons vandaan? 🌍"], hero: ["{last}. Meer niet.", "Wat een speler. {me} 👏"] },
  tr: { win: ["MAÇ BİTTİ! {s}! 🔥", "Üç puan bizim!", "Kazandık! 💪"], draw: ["Maç bitti: {s}.", "Puanlar paylaşıldı."], loss: ["Maç bitti: {s}. Yola devam.", "Bugün olmadı. Teşekkürler."], next: ["Yarın. {opp}. Hazır mısınız?", "Son bir gece."], idle: ["Günaydın ☀️", "Çalışmaya devam.", "Hedef hep aynı.", "Bizi nereden takip ediyorsunuz? 🌍"], hero: ["{last}. Başka söze gerek yok.", "Ne oyuncu ama. {me} 👏"] },
};
const RIVAL_NOD = ["Too good tonight, {last}. Fair play 🤝", "We tried everything. {last} didn’t care.", "Can we just not talk about {last} today?", "Respect, {me} 👏"];
/** 433 auf Wunsch des Nutzers, die übrigen Seiten sind erfunden. Werte: Name, Handle, Reichweite. */
const MEDIA: [string, string, number][] = [["433", "433", 620_000], ["433", "433", 540_000], ["Goal Republic", "goalrepublic", 210_000], ["Tribuna Global", "tribunaglobal", 160_000], ["Samba do Gol", "sambadogol", 130_000], ["Curva Notte", "curvanotte", 85_000], ["The Stat Room", "thestatroom", 60_000]];
const PAGE = {
  three: ["{me}. HAT-TRICK. 🎩", "Three goals. One name. {last} 🔥", "Someone check on {opp} 😭", "{last} is taking the match ball home ⚽️", "How do you defend against {me}? Asking for {opp}."],
  more: ["{n} GOALS. {me} IS NOT REAL 🤯", "{last} scored {n}. Yes, {n}. In one match.", "{n} goals against {opp}. Delete the footage 😭"],
  two: ["{last} at the double ✌️", "Two more for {me} 🥶", "{last} doesn’t miss.", "Brace. {me}. Again."],
  one: ["{me} on the scoresheet 🎯", "{last} finds the net against {opp}.", "{last} doing {last} things 😮‍💨", "Guess who. {me} 👀"],
  assist: ["{last} sees passes nobody else sees 👁️", "Playmaker mode: {me} 🎁", "Find someone who looks at you like {last} looks at a through ball."],
  top: ["{r} rating for {me} 🤯", "On a mission: {last}.", "{me} tonight. Different level.", "Rate this {last} performance 1–10 👇"],
  team: ["{s}. {club} mean business 😤", "{club} 🤝 winning", "Who’s stopping {club}?"],
  lost: ["{opp} take it. Thoughts? 👇", "Rough one for {club}.", "{club} fans, how are we feeling?"],
  drew: ["{s}. Fair result? 👇", "{club} drop points. Thoughts? 👇", "Football, man."],
  coach: ["{me}’s {club} 🧠", "Tactics by {me}. Result: {s}.", "{last} deserves the flowers 💐"],
  stat: ["{g} goals in {a} games this season for {me} 📊", "{me} this season: {g} goals, {as} assists. Still going.", "{g} goals already. How many will {last} finish on? 👇"],
  idle: ["Best striker in the world right now. Go 👇", "Name a better feeling than a last-minute winner. We’ll wait.", "Pick one: Champions League or World Cup 🏆", "Your 5-a-side goalkeeper is the 7th letter of your name 😂", "Football without fans is nothing. RT if you agree.", "You can sign ONE player for your club. Who?", "Left foot or right foot? Be honest.", "Tag the mate who always arrives late to training 😂", "Name a player everyone forgot about 👇", "Which league has the best atmosphere? 🔊", "What’s the best goal you’ve ever seen live?", "Penalties: love them or hate them?", "Best away day in Europe? 🏟️", "Retro kits > modern kits. Change our mind."],
  watch: ["Is {me} already world class? 👇", "Would {me} start for your club? Be honest.", "Where does {me} rank in that position right now?", "Start, bench, sell. {last} is one of them. Go 👇"],
};
/** Wer kommentiert und wie: Name, Handle, Kommentare zu Spielen, Kommentare unter Fotos. */
const WORLD_FANS: [string, string, string[], string[]][] = [
  ["Thiago", "thiago.fut", ["craque demais", "come to brazil 🇧🇷", "vem pro meu time {last} 🙏"], ["linda foto 🙌", "come to brazil 🇧🇷"]], ["Giulia", "giulia_ultras", ["che giocatore 😍", "mamma mia {last}", "grande {last}"], ["bellissima", "foto dell’anno"]], ["Kwame", "kwame_fc", ["what a baller", "big fan from Ghana 🇬🇭", "my club could never 😭"], ["what a pic 🔥", "drip 🥶"]],
  ["Sofía", "sofi.gol", ["siempre {last} 💙", "qué jugador, madre mía", "vamos {last}!!"], ["que foto 😍", "nuevo fondo de pantalla"]], ["Yuki", "yuki_football", ["最高 🇯🇵", "すごい！", "watching from Tokyo at 4am, worth it"], ["かっこいい 🇯🇵", "nice photo!!"]], ["Amine", "amine.dz", ["quel joueur", "ça c’est du foot", "respect frérot"], ["la photo est folle", "trop propre"]],
  ["Liam", "liam_awaydays", ["overrated tbh", "fair play, proper player", "GOAT 🐐"], ["photographer deserves a raise 📸", "new wallpaper"]], ["Putri", "putri.bola", ["from Indonesia with love 🇮🇩", "please come to our club 🙏", "keren banget {last}"], ["keren 😍", "wow, fotonya bagus"]], ["Emre", "emre_tribun", ["seni seviyoruz {last}", "bir imza lütfen 🙏", "adam oynuyor"], ["efsane foto 👏", "çok iyi"]],
  ["Chidi", "chidi_baller", ["different breed", "from Nigeria 🇳🇬 big fan", "better than half my team"], ["clean 🔥", "ok this one goes hard"]], ["Camille", "camille.foot", ["encore lui 👏", "il est chaud en ce moment", "🔥🔥🔥"], ["j’adore", "magnifique"]], ["Mateo", "mateo10", ["te quiero en mi equipo", "crack total", "W player"], ["tremenda foto 🔥", "brutal"]],
  ["Sanne", "sanne_voetbal", ["ik ben fan", "wat een baas", "kom naar Nederland 🇳🇱"], ["mooie foto!", "deze gaat aan de muur"]], ["Omar", "omar.kora", ["عالمي 👏", "ما شاء الله", "best in the league, no debate"], ["صورة رائعة 😍", "🔥🔥"]], ["Inês", "ines_bola", ["que nível", "faz falta no meu clube", "obrigada por isto 😂"], ["que foto linda", "adoro"]], ["Jordan", "jordanfc", ["nah that’s crazy", "someone clip this", "I was there 😮‍💨"], ["who took this? unreal", "frame it"]],
];
const handle = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/ı/g, "i").replace(/[^a-z0-9]+/g, "");
const side = (c: Row | undefined, name: string) => ({ name, short: c?.short ?? name.replace(/^(FC|SC|SV|AS|AC|RC|VfL|VfB|TSG) /, "").slice(0, 3).toUpperCase(), color1: c?.color1 ?? "#3a4754", color2: c?.color2 ?? "#b4c0cb" });
const clubByName = (ctx: Ctx, n: string) => ctx.one("SELECT c.*, l.country FROM club c LEFT JOIN competition l ON l.id=c.league_id WHERE c.career_id=? AND c.name=? COLLATE NOCASE", n);
const lang = (c?: Row) => CLUB[LANG[c?.country] ?? "en"];
interface PostOpts { src?: Source; card?: Row; parent?: string }
const add = (ctx: Ctx, kind: string, author: string, h: string, text: string, likes: number, club: string | null, o: PostOpts) => ctx.add("social_post", { date: ctx.date, author, handle: h, kind, text, likes: Math.round(likes), club_id: club, card: o.card ?? null, parent_id: o.parent, source_type: o.src?.type, source_id: o.src?.id });
const talked = (ctx: Ctx, p: Row) => { discuss(ctx, p.id); return p; };
const clubPost = (ctx: Ctx, c: Row, text: string, rng: Rng, o: PostOpts = {}) => talked(ctx, add(ctx, "club", c.name, handle(c.name), text, 60 * Math.exp((c.prestige ?? 40) * 0.083) * rng.range(0.5, 1.7), c.id, o));
const pagePost = (ctx: Ctx, text: string, rng: Rng, o: PostOpts = {}, big = false) => { const [n, h, reach] = big ? MEDIA[0]! : rng.pick(MEDIA); return talked(ctx, add(ctx, "media", n, h, text, reach * rng.range(0.4, 1.8), null, o)); };
/** Der eigene Verein und eine große Seite zu Titeln, Auszeichnungen und Endspielen, jeder in seiner Sprache. Mit Spiel hängt die Paarung daran. */
const pairing = (ctx: Ctx, m?: Row) => { const own = ctx.club(); if (!m || !own) return undefined; const a = side(own, own.name), b = side(clubByName(ctx, m.opponent), m.opponent), away = m.venue === "A" && !m.venue_open; return { t: "next", a: away ? b : a, b: away ? a : b, comp: [m.comp, m.round].filter(Boolean).join(", ") }; };
export function clubSays(ctx: Ctx, pool: Record<Lang, string[]>, v: Row, rng: Rng, src: Source, m?: Row) { const c = clubByName(ctx, ctx.club()?.name ?? ""); if (c) clubPost(ctx, c, fill(fresh(ctx, "fans", pool[LANG[c.country] ?? "en"], rng), v), rng, { src, card: pairing(ctx, m) }); }
export const pageSays = (ctx: Ctx, pool: string[], v: Row, rng: Rng, src: Source, m?: Row) => pagePost(ctx, fill(fresh(ctx, "fans", pool, rng), v), rng, { src, card: pairing(ctx, m) }, true);
/** Kommentare aus aller Welt unter einem Beitrag: jede Person höchstens einmal, in ihrer Sprache. */
export function worldReplies(ctx: Ctx, post: Row, n: number, rng: Rng, o: { src?: Source; photo?: boolean } = {}) {
  const me = ctx.self().name, last = me.split(" ").slice(1).join(" ") || me, left = [...WORLD_FANS];
  while (n-- > 0 && left.length) { const t = fresh(ctx, "fans", left.flatMap((f) => f[o.photo ? 3 : 2]), rng), f = left.splice(left.findIndex((x) => x[o.photo ? 3 : 2].includes(t)), 1)[0]!; add(ctx, "comment", f[0], f[1], fill(t, { last, me }), rng.int(3, 900), null, { src: o.src, parent: post.id }); }
}
/** Punkte gibt es nur in der Liga. */
export const byComp = (pool: string[], type?: string) => (type === "league" ? pool : pool.filter((t) => !/punkt|points?\b|punt[io]\b|puntos|pontos?\b|puan|punten/i.test(t)));

export function worldAfterMatch(ctx: Ctx, m: Row) {
  if (diffDays(m.date, ctx.date) > 7) return; // Nachgetragene alte Spiele fluten den Feed nicht.
  const rng = ctx.rng("world", m.id, m.revision), src = { type: "match", id: m.id }, me = ctx.self().name, last = me.split(" ").slice(1).join(" ") || me;
  const own = m.club_id ? ctx.one("SELECT c.*, l.country FROM club c LEFT JOIN competition l ON l.id=c.league_id WHERE c.career_id=? AND c.id=?", m.club_id) : undefined, opp = clubByName(ctx, m.opponent), natl = m.team === "national";
  const mine = side(natl ? undefined : own, natl ? "Nationalteam" : (own?.name ?? "Team")), theirs = side(opp, m.opponent), away = m.venue === "A";
  const k = ctx.one("SELECT name, type FROM competition WHERE career_id=? AND id=?", m.competition_id), comp = k?.name, score = `${m.gf}:${m.ga}`, played = ctx.isPlayer && m.minutes > 0;
  const card = { t: "result", a: away ? theirs : mine, b: away ? mine : theirs, x: away ? m.ga : m.gf, y: away ? m.gf : m.ga, comp, line: played && m.goals ? `⚽ ${last}${m.goals > 1 ? ` ×${m.goals}` : ""}` : "" };
  const v = { me, last, opp: m.opponent, s: score, club: own?.name ?? "Team", r: String(m.rating ?? ""), n: m.goals }, res = m.gf > m.ga ? "win" : m.gf < m.ga ? "loss" : "draw";
  if (own && !natl) {
    const l = lang(own); clubPost(ctx, own, fill(fresh(ctx, "fans", byComp(l[res], k?.type), rng), v), rng, { src, card });
    if (played && (m.goals >= 2 || m.rating >= 9) && rng.chance(0.7)) clubPost(ctx, own, fill(fresh(ctx, "fans", l.hero, rng), v), rng, { src, card: heroCard(m, own, me, comp) });
    if (opp && rng.chance(0.6)) {
      const nod = played && res === "win" && m.goals >= 2 && rng.chance(0.6), back = res === "win" ? "loss" : res === "loss" ? "win" : "draw";
      clubPost(ctx, opp, fill(fresh(ctx, "fans", nod ? RIVAL_NOD : byComp(lang(opp)[back], k?.type), rng), { ...v, opp: own.name, s: `${m.ga}:${m.gf}` }), rng, { src, card: nod ? undefined : card });
    }
  }
  const star = played ? (m.goals > 3 ? PAGE.more : m.goals === 3 ? PAGE.three : m.goals === 2 ? PAGE.two : m.goals ? PAGE.one : m.assists >= 2 ? PAGE.assist : m.rating >= 8.8 ? PAGE.top : null) : null;
  const big = played && (m.goals >= 2 || m.assists >= 2 || m.rating >= 9);
  if (star && (big || rng.chance(0.55))) pagePost(ctx, fill(fresh(ctx, "fans", star, rng), v), rng, { src, card: heroCard(m, own, me, comp) }, big);
  else if (own && !natl && rng.chance(0.35)) pagePost(ctx, fill(fresh(ctx, "fans", !ctx.isPlayer && res === "win" ? PAGE.coach : res === "win" ? PAGE.team : res === "loss" ? PAGE.lost : byComp(PAGE.drew, k?.type), rng), v), rng, { src, card });
  if (big && m.season_id === ctx.season.id && rng.chance(0.45)) {
    const ms = ctx.all("SELECT * FROM match WHERE career_id=? AND season_id=? AND status='played' AND team='club' AND competition_id NOT IN (SELECT id FROM competition WHERE type='friendly')", ctx.season.id), t = aggregate(ms as any, "player", ctx.all("SELECT * FROM baseline_stat WHERE career_id=? AND season_label=?", ctx.season.label) as any);
    if (t.goals >= 5 && !natl) pagePost(ctx, fill(fresh(ctx, "fans", PAGE.stat, rng), { ...v, g: t.goals, a: t.apps, as: t.assists }), rng, { src, card: { t: "player", name: me, big: String(t.goals), label: "GOALS", sub: `${t.apps} games · ${ctx.season.label}`, color1: mine.color1, color2: mine.color2 } });
  }
  famousAfterMatch(ctx, m);
}
function heroCard(m: Row, own: Row | undefined, me: string, comp?: string): Row {
  const c = side(own, own?.name ?? "Team"), [big, label] = m.goals ? [String(m.goals), m.goals === 1 ? "GOAL" : "GOALS"] : m.assists >= 2 ? [String(m.assists), "ASSISTS"] : [String(m.rating ?? ""), "RATING"];
  return { t: "player", name: me, big, label, sub: `${m.gf}:${m.ga} vs ${m.opponent}${comp ? ` · ${comp}` : ""}`, color1: c.color1, color2: c.color2 };
}
/** Alltag im Feed: Vorschau auf das nächste Spiel, Fragen großer Seiten und Vereine aus aller Welt. */
export function dailyWorld(ctx: Ctx) {
  const rng = ctx.rng("worldday", ctx.date), own = ctx.club(), me = ctx.self().name, last = me.split(" ").slice(1).join(" ") || me;
  const next = own && ctx.one("SELECT m.*, k.name comp FROM match m JOIN competition k ON k.id=m.competition_id WHERE m.career_id=? AND m.status='planned' AND m.team='club' AND m.date=? LIMIT 1", addDays(ctx.date, 1));
  if (next && rng.chance(0.7)) {
    const opp = clubByName(ctx, next.opponent), home = clubByName(ctx, own.name)!, a = side(own, own.name), b = side(opp, next.opponent), card = { t: "next", a: next.venue === "A" ? b : a, b: next.venue === "A" ? a : b, comp: next.comp };
    if (opp && rng.chance(0.4)) clubPost(ctx, opp, fill(fresh(ctx, "fans", lang(opp).next, rng), { opp: own.name }), rng, { card }); else clubPost(ctx, home, fill(fresh(ctx, "fans", lang(home).next, rng), { opp: next.opponent }), rng, { card });
    return;
  }
  if (!rng.chance(0.38)) return;
  if (rng.chance(0.55)) { const known = ctx.isPlayer && ctx.state().reputation > 45 && rng.chance(0.3); pagePost(ctx, fill(fresh(ctx, "fans", known ? PAGE.watch : PAGE.idle, rng), { me, last }), rng); return; }
  const l = ctx.all("SELECT c.*, l.country FROM club c JOIN competition l ON l.id=c.league_id WHERE c.career_id=? AND c.prestige>=74 AND c.id<>? ORDER BY c.rowid", own?.id ?? "");
  if (l.length) { const c = rng.pick(l); clubPost(ctx, c, fresh(ctx, "fans", lang(c).idle, rng), rng); }
}
