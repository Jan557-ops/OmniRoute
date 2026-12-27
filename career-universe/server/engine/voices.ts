import type { Row } from "../db/store.ts";
import type { Ctx } from "./context.ts";
import type { Rng } from "./rng.ts";
import { fitsFar } from "../data/far.ts";
import { farFrom } from "./homes.ts";
import { fill } from "./fmt.ts";

/** Wer schreibt da? Bestimmt Ton, Wortschatz und worüber die Person überhaupt redet. */
export type Voice = "partner" | "parent" | "sibling" | "friend" | "family" | "coach" | "agent" | "mate" | "work" | "press" | "formal";
export const isPrivate = (v: Voice) => ["partner", "parent", "sibling", "friend", "family"].includes(v);
export function voiceOf(p: Row): Voice {
  const bio = String(p.bio ?? "");
  if (p.role === "family" || p.role === "friend") {
    // „Beste Freundin“ und „Freundin aus der Schule“ sind Freundschaften, keine Beziehung.
    if (p.role === "friend" && /\b(beste|gute|alte) freundin|freundin aus\b/i.test(bio)) return "friend";
    if (/freundin|partnerin|partner\b|verlobte|ehefrau|ehemann|ehepartner/i.test(bio)) return "partner";
    if (p.role === "friend") return "friend";
    return /mutter|vater|mama|papa|eltern/i.test(bio) ? "parent" : /bruder|schwester|geschwister/i.test(bio) ? "sibling" : "family";
  }
  if (p.role === "coach" || p.role === "national_coach") return "coach";
  if (p.role === "board" || p.role === "sponsor") return "formal";
  return p.role === "agent" ? "agent" : p.role === "teammate" ? "mate" : p.role === "journalist" ? "press" : "work";
}

export const pattern = (t: string) => new RegExp(`^${t.split(/\{\w+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`);
/** Nimmt nie einen Satz, den diese Person (oder die Fankurve) schon benutzt hat. Erst wenn alles gesagt ist, kommt der älteste wieder dran. */
export function fresh<T extends string | [string, string]>(ctx: Ctx, from: Row | "fans" | "press", pool: T[], rng: Rng): T {
  const said = (from === "fans" ? ctx.all("SELECT text t FROM social_post WHERE career_id=? AND own_post=0 ORDER BY date DESC, rowid DESC LIMIT 400") : from === "press" ? ctx.all("SELECT reaction t FROM interview_question WHERE career_id=? AND reaction IS NOT NULL ORDER BY rowid DESC LIMIT 60") : ctx.all("SELECT text t FROM message WHERE career_id=? AND person_id=? AND direction='in' ORDER BY date DESC, rowid DESC LIMIT 150", from.id)).map((x) => x.t as string);
  const age = pool.map((t) => { const r = pattern(typeof t === "string" ? t : t[1]), i = said.findIndex((s) => r.test(s)); return i < 0 ? Infinity : i; }), max = Math.max(...age);
  return rng.pick(pool.filter((_, i) => age[i] === max));
}

/* ───────── Privat, nach Spielen ───────── */
type Mood = "three" | "goal" | "win" | "draw" | "bad" | "bench";
const AFTER: Record<"partner" | "parent" | "sibling" | "friend" | "family", Record<Mood, string[]>> = {
  partner: {
    three: ["drei?? du spinnst doch 😂", "Ok, heute darfst du angeben. Aber nur heute.", "Den Ball bringst du aber mit, oder?", "Ich hab beim dritten so geschrien, ich hab jetzt keine Stimme mehr", "Und wer räumt trotzdem die Küche auf? Genau 😄", "Mein Handy hört nicht auf zu vibrieren wegen dir", "Muss ich jetzt anfangen, dich zu siezen?", "Kannst du auch mal einen Gang runterschalten, mein Puls macht das nicht mit"],
    goal: ["Hab beim Tor fast mein Glas umgeworfen", "Na, Torjäger. Schon was gegessen?", "Gesehen 😏", "Der Jubel war neu, oder?", "Ich tu so als wär ich ganz entspannt gewesen. War ich nicht", "Schönes Ding. Meld dich, wenn du raus bist", "Ich hab genau in dem Moment die Pizza aus dem Ofen geholt. Wiederholung gesehen", "Hast du zu mir geschaut oder bild ich mir das ein", "Der Nachbar hat durch die Wand gejubelt", "Popcorn überall. Deine Schuld"],
    win: ["Gewonnen, sehr gut. Dann hast du ja gute Laune heute", "Das war spannender als nötig 😅", "Ich hab nur die zweite Hälfte geschafft, erzähl mir später den Rest", "Schreib mir, wenn du unter der Dusche raus bist", "Fertig? Dann komm heim, hier ist es warm", "Sehr gut. Bringst du was zu trinken mit?", "Ich hab die letzten zehn Minuten hinter dem Kissen geschaut"],
    draw: ["Unentschieden also. Freust du dich oder nicht?", "Hm. Ist das jetzt gut oder schlecht 😅", "Weder feiern noch trösten. Und was mach ich jetzt mit dir", "Komm einfach heim"],
    bad: ["Ach Mann. ❤️", "Kein Wort über Fußball heute, versprochen", "Blöder Tag. Ich lass dich erstmal, meld dich wenn du magst", "Ich hab Schokolade. Nur so als Info", "Musst nichts sagen. Bin da", "Die Wanne läuft schon mal voll", "Fahr vorsichtig. Alles andere ist heute egal", "Ich bestell dir was. Du entscheidest gar nichts mehr heute"],
    bench: ["Gar nicht gespielt? Alles ok bei dir?", "Bist du sauer oder ist das ok für dich?", "Ich hab die ganze Zeit auf die Bank geschaut 😅", "Wenigstens bist du nicht verschwitzt", "Hey. Alles gut bei dir?"],
  },
  parent: {
    three: ["Drei Tore! Ich musste mich erstmal hinsetzen.", "Die Nachbarin hat schon geklingelt und gratuliert.", "Ich hab es extra aufgenommen. Das schauen wir an Weihnachten.", "Mein Kind. Drei Tore. Ich fass es nicht."],
    goal: ["Schönes Tor, mein Schatz. Isst du auch ordentlich?", "Ich hab es gesehen! Ruf mal wieder an.", "Beim Tor hab ich den Tee verschüttet.", "Gut gemacht. Und jetzt schlaf dich mal aus."],
    win: ["Gewonnen, wie schön. Hast du dich nicht verletzt?", "Ich hab die Daumen gedrückt, hat ja geklappt.", "Du sahst müde aus. Schläfst du genug?"],
    draw: ["Ein Punkt ist auch was.", "Unentschieden ist doch nicht schlimm, oder?"],
    bad: ["Das wird schon wieder. Iss was Ordentliches.", "Nicht zu viel grübeln, hörst du?", "Ärgere dich heute, morgen ist wieder gut.", "Ruf an, wenn du magst. Ich bin wach."],
    bench: ["Warum hast du denn nicht gespielt? Bist du krank?", "Ich hab dich nur kurz auf der Bank gesehen. Alles gut?"],
  },
  sibling: {
    three: ["3 buden alter was ist los mit dir 😂", "ich sag ab jetzt jedem dass du das alles von mir hast", "ok das war krank", "in meiner gruppe drehen grad alle durch wegen dir"],
    goal: ["saubere kiste", "den hätte ich auch gemacht. vielleicht", "der torwart tut mir leid 😂", "hab dich im managerspiel, danke dafür"],
    win: ["drei punkte sind drei punkte", "war jetzt kein leckerbissen aber gut", "gewonnen und ich hab halb verschlafen, sorry"],
    draw: ["unentschieden, naja", "da war mehr drin oder"],
    bad: ["boah war das zäh. später zocken?", "schwamm drüber", "schiri war auch ne katastrophe, sag ich mal", "hab nach ner stunde ausgemacht, tut mir leid 😂"],
    bench: ["wieso sitzt du draußen??", "hab extra eingeschaltet und du sitzt da mit jacke 😂"],
  },
  friend: {
    three: ["DREI. Ich hab in der Kneipe eine Runde ausgegeben, du kriegst die Rechnung", "Hättest mir ruhig vorher sagen können, dann hätt ich gewettet 😂", "Weißt du noch, wie du früher aus zwei Metern drüber geschossen hast", "Ey, was war das bitte"],
    goal: ["Alter, das Ding 🔥", "Ich kenn den. Hab ich allen am Tisch gesagt. Mehrfach.", "Tor gesehen, Bier verschüttet", "Stark. Wann bist du mal wieder hier?"],
    win: ["Gewonnen, passt. Wie geht's sonst?", "Läuft bei euch", "Hab nebenbei geschaut, sah ganz ordentlich aus"],
    draw: ["Unentschieden. Weder Fisch noch Fleisch", "Den Punkt nehmt ihr mit"],
    bad: ["Scheiß Spiel. Passiert.", "Ich sag jetzt nichts dazu. Bock zu telefonieren?", "Wenigstens musst du nicht montags ins Büro 😄", "Abhaken. Nächste Woche redet keiner mehr drüber"],
    bench: ["Haben die dich vergessen?", "Bank? Bist du angeschlagen oder was ist da los"],
  },
  family: {
    three: ["Drei Tore, das gibt's ja nicht!", "Hier hat das halbe Haus gejubelt."],
    goal: ["Schönes Tor heute!", "Haben wir gesehen, stark."],
    win: ["Glückwunsch zum Sieg!", "Lief ja gut heute."],
    draw: ["Ein Punkt immerhin.", "Knapp, da war mehr drin."],
    bad: ["Kopf hoch, kommt vor.", "Schade heute. Meld dich mal."],
    bench: ["Heute nicht gespielt? Alles in Ordnung?", "Haben dich vermisst auf dem Platz."],
  },
};
const PRIVATE_ANSWERS: Record<"up" | "down", { warm: Record<string, [string, string][]>; call: Record<string, [string, string][]> }> = {
  up: {
    warm: { partner: [["Danke dir ❤️", "😘"], ["Schön, dass du geschaut hast", "Klar schau ich. Einer muss ja aufpassen"], ["Hab an dich gedacht", "Schleimer 😄"], ["Heute war's echt gut", "Hat man gesehen. Genieß das mal kurz"]], parent: [["Freu mich auch", "Hast du dir verdient."], ["Danke dir!", "Gerne. Und zieh dich warm an."], ["Freut mich, dass du geschaut hast", "Ich schau doch jedes Spiel."]], other: [["Danke dir", "bild dir bloß nichts ein 😂"], ["Lief einfach heute", "merkt man"], ["Danke fürs Schauen", "logisch"], ["Einer muss es ja machen", "da ist er wieder 😂"]] },
    call: { partner: [["Meld mich gleich", "ok"], ["Erzähl ich dir später alles", "Will ich hoffen"], ["Muss noch zur Presse", "Uff. Viel Spaß"]], parent: [["Ich ruf morgen an", "Aber wirklich, ja?"], ["Melde mich am Wochenende", "Ich nehm dich beim Wort."]], other: [["Ich ruf morgen an", "sagst du immer"], ["Schreib dir später", "passt"], ["Bin noch in der Kabine", "ja dann feier mal"]] },
  },
  down: {
    warm: { partner: [["Danke. Tut gut.", "❤️"], ["Bin einfach nur müde", "Dann komm runter und mach das Handy aus"], ["Nervt mich gerade richtig", "Darf es auch"]], parent: [["Danke dir", "Schlaf gut."], ["Wird schon", "Eben."]], other: [["Danke dir", "kein ding"], ["Nervt mich richtig", "glaub ich dir"], ["Hak ich morgen ab", "so ist gut"]] },
    call: { partner: [["Brauch kurz Ruhe", "Alles gut. Bis später"], ["Lass uns später reden", "Mach dir keinen Stress"]], parent: [["Ich ruf morgen an", "Ja, mach das."], ["Bin noch unterwegs", "Fahr vorsichtig."]], other: [["Ich meld mich morgen", "ok"], ["Heute nicht mehr", "versteh ich"]] },
  },
};
/** Nachricht aus dem privaten Umfeld samt zwei passenden Antworten für den Nutzer. */
export function privateAfterMatch(ctx: Ctx, p: Row, m: Row, rng: Rng) {
  const v = voiceOf(p) as keyof typeof AFTER, loss = m.gf < m.ga, own = m.goals ?? 0;
  const mood: Mood = ctx.isPlayer && m.minutes === 0 ? "bench" : loss ? "bad" : own >= 3 ? "three" : own ? "goal" : m.gf > m.ga ? "win" : "draw";
  const a = PRIVATE_ANSWERS[mood === "bad" || mood === "bench" ? "down" : "up"], by = <T>(x: Record<string, T>) => x[v] ?? x.other!;
  const far = farFrom(ctx, p), all = AFTER[v][mood], fits = far ? all.filter((t) => fitsFar(t, v === "partner")) : all;
  const warm = fresh(ctx, p, by(a.warm), rng), call = fresh(ctx, p, by(a.call), rng);
  return { text: fresh(ctx, p, fits.length ? fits : all, rng), options: [{ id: "a", label: warm[0], effects: ["sympathy.p+3", "morale+1"], reply: warm[1] }, { id: "b", label: call[0], effects: ["sympathy.p+1"], reply: call[1] }] };
}

/* ───────── Verein, nach Spielen ───────── */
export const COACH = {
  three: ["Drei Tore. Gut. Gegen den Ball will ich trotzdem mehr sehen.", "Den Ball darfst du behalten. Morgen trainierst du wie alle anderen.", "So einen Abend hat man nicht oft. Genieß ihn, bis morgen früh."],
  good: ["Gut heute. Morgen geht's normal weiter.", "Hat mir gefallen, vor allem ohne Ball.", "So will ich dich sehen, {first}.", "Heute hast du gemacht, was wir besprochen haben.", "Das war erwachsen gespielt.", "Du warst heute immer anspielbar. Mach weiter so.", "Starke Partie. Ruh dich morgen aus."],
  bad: ["Heute zu wenig, {first}. Komm morgen kurz zu mir.", "Was war da los? Das bist nicht du.", "Ich hab dich heute kaum gesehen.", "Du warst einen Schritt zu spät, den ganzen Abend."],
  bench: ["Du hast heute nicht gespielt, ich weiß. Nimm es nicht persönlich.", "Heute war der Plan ein anderer. Du kommst wieder dran.", "Ich brauche dich frisch. Deshalb heute draußen."],
  thanks: [["Danke. Allein geht so was nicht", "Seh ich auch so."], ["Danke, hat Spaß gemacht", "Hat man gemerkt."], ["Die anderen haben mir den Rücken freigehalten", "Sag ihnen das ruhig mal."]] as [string, string][],
  more: [["Da geht noch mehr", "Gut. Dann zeig's."], ["Das war noch nicht alles", "Will ich hoffen."], ["Bin noch nicht zufrieden", "Ich auch nicht. Passt also."]] as [string, string][],
};
export const MATE = {
  assist: ["Was für ein Ball 😮‍💨 Essen geht auf mich", "Den Pass musst du mir mal erklären", "Den hätte meine Oma reingemacht so gut war der", "Ich lauf ab jetzt einfach immer los wenn du den Ball hast"],
  goal: ["Geile Bude", "Hab dir extra den Platz freigelaufen, gern geschehen 😂", "Kabine war laut heute wegen dir", "Den üben wir aber nicht im Training, oder?"],
  none: ["Mund abputzen", "Meine Beine sind tot. Deine auch?", "Morgen Sauna?", "Heute war zäh, oder kam mir das nur so vor"],
  a: [["Wir verstehen uns halt", "Safe. Bis morgen"], ["Immer gern", "Ehre"], ["Nächstes Mal machst du ihn", "Deal"]] as [string, string][],
  b: [["Dann zahlst du das Essen", "😂 ok aber nichts Teures"], ["Du schuldest mir was", "Schreib's auf die Liste"], ["Bin platt, bis morgen", "Schlaf gut Alter"]] as [string, string][],
};
export const BIRTHDAY: Record<string, string[]> = {
  partner: ["Alles Gute, du alter Mensch ❤️ {n}, wow", "Happy Birthday ❤️ Geschenk gibt's erst heute Abend"], parent: ["Alles Liebe zum Geburtstag! {n} Jahre, wo ist die Zeit hin.", "Herzlichen Glückwunsch, mein Schatz. Ich ruf dich nachher an."], sibling: ["{n}. langsam wirds kritisch 😂 alles gute!", "alles gute! geschenk kommt. irgendwann"], other: ["Alles Gute zum {n}.! Feier ordentlich", "Happy Birthday! Nächstes Bier geht auf mich", "Glückwunsch, {n} steht dir"],
};
export const birthday = (ctx: Ctx, p: Row, n: number, rng: Rng) => fill(fresh(ctx, p, BIRTHDAY[voiceOf(p)] ?? BIRTHDAY.other!, rng), { n: String(n) });

/* ───────── Antworten auf Gespräche und freie Nachrichten (ohne Claude) ───────── */
const g = (v: Voice) => (isPrivate(v) || v === "mate" ? "near" : v === "formal" ? "formal" : "work");
export const THANKS: Record<string, string[]> = {
  partner: ["Wofür denn ❤️", "Dafür musst du dich nicht bedanken", "Kannst du dich mit Frühstück revanchieren"], parent: ["Dafür bin ich doch da.", "Ach, Quatsch. Gerne."], near: ["Kein Ding", "Jederzeit", "Passt schon 😄", "Wirst du jetzt sentimental?"], coach: ["Bedank dich auf dem Platz.", "Schon gut.", "Ist mein Job."], work: ["Gern.", "Kein Problem.", "Dafür nicht."], formal: ["Sehr gerne.", "Das freut mich zu hören."],
};
export const MEET: Record<string, string[]> = { partner: ["Endlich. Was machen wir?", "Ja bitte. Aber ohne Handy", "Wenn du nicht wieder um neun einschläfst, gern 😄"], parent: ["Oh ja! Such du was aus.", "Sehr gerne. Sag nicht wieder ab, ja?"], near: ["Bin dabei", "Endlich, ich dachte schon du fragst nie", "Ja safe. Was genau?", "Klar. Du zahlst 😂"] };
export const ADVICE: Record<"new" | "hot" | "cold" | "mid", { near: string[]; work: string[] }> = {
  new: { near: ["Spiel doch erstmal. Dann reden wir", "Mach dir nicht jetzt schon einen Kopf"], work: ["Erst mal ankommen. Alles andere später."] },
  hot: { near: ["Läuft doch gerade. Mach einfach nichts anders", "Nicht drüber nachdenken, sonst ist es weg 😅"], work: ["Bleib bei dem, was du gerade machst.", "Nichts ändern. Früh ins Bett, das war's."] },
  cold: { near: ["Nimm dir mal einen Tag frei. Richtig frei", "Du denkst zu viel nach, merkt man sogar am Handy"], work: ["Einfache Sachen gut machen. Der Rest kommt.", "Einen Tag Kopf aus, dann schauen wir weiter."] },
  mid: { near: ["Du machst das schon", "Schlaf mal drüber, morgen siehst du's anders"], work: ["Nichts überstürzen.", "Bleib dran, das passt soweit."] },
};
export const REPLIES: Record<string, Record<"near" | "work" | "formal", [string[], string[], string[]]>> = {
  humble: { near: [["Ok"], ["Passt schon", "Kein Ding"], ["Ach du ❤️", "Jetzt werd nicht kitschig 😄"]], work: [["Ok."], ["Gut zu hören.", "Danke dir."], ["So kenn ich dich.", "Freut mich."]], formal: [["Ich nehme das zur Kenntnis."], ["Danke, das hört man gern."], ["Danke. Das weiß ich zu schätzen."]] },
  confident: { near: [["Na dann"], ["Große Klappe 😄", "Ich erinner dich dran"], ["Glaub ich dir sogar", "Das wollt ich hören"]], work: [["Abwarten."], ["Dann zeig's.", "Gut, ich nehm dich beim Wort."], ["Daran hab ich nie gezweifelt.", "Seh ich auch so."]], formal: [["Wir werden sehen."], ["Das höre ich gern. Jetzt müssen Ergebnisse her."], ["Davon bin ich überzeugt."]] },
  critical: { near: [["Wow. Ok."], ["Boah, komm mal runter", "Ok, du bist sauer. Hab's verstanden"], ["Na gut, vielleicht hast du recht", "Lass uns später in Ruhe reden, nicht so"]], work: [["Nicht in dem Ton."], ["Ich versteh, dass du sauer bist. Lass uns morgen reden.", "Schlaf eine Nacht drüber."], ["Hast nicht ganz unrecht.", "Komm vorbei, dann klären wir das."]], formal: [["Diesen Ton möchte ich hier nicht."], ["Lassen Sie uns das in Ruhe besprechen."], ["Offene Worte. Kommen Sie morgen kurz vorbei."]] },
  emotional: { near: [["Oh"], ["❤️", "Oh Mann"], ["Fühl dich gedrückt", "Jetzt hab ich Gänsehaut, danke auch"]], work: [["Verstehe."], ["Versteh ich.", "Danke, dass du's mir sagst."], ["Das bleibt unter uns.", "Meld dich, wenn was ist. Egal wann."]], formal: [["Verstehe."], ["Danke für Ihre Offenheit."], ["Das ehrt Sie."]] },
  evasive: { near: [["Ok?"], ["Du weichst aus 😏", "Na gut, dann halt nicht"], ["Sag's einfach, wenn du soweit bist"]], work: [["Gut."], ["Dann meld dich.", "Ok, aber nicht zu lange warten."], ["Kein Stress."]], formal: [["Gut, ich warte."], ["Melden Sie sich, wenn Sie so weit sind."], ["Nehmen Sie sich die Zeit."]] },
  neutral: { near: [["Ok"], ["Alles klar", "Ok 👍", "Passt"], ["Jo", "Mach das", "Ok, bis später"]], work: [["Ok."], ["Alles klar.", "Passt."], ["Alles klar, bis morgen.", "Gut."]], formal: [["In Ordnung."], ["Gut, danke für die Rückmeldung."], ["Alles klar, danke Ihnen."]] },
};
export const DUNNO: Record<"near" | "work" | "formal", string[]> = { near: ["Puh, keine Ahnung ehrlich gesagt", "Was meinst du denn?", "Frag mich was Leichteres 😄", "Weiß nicht. Entscheid du"], work: ["Kann ich dir gerade nicht sagen.", "Muss ich drüber nachdenken.", "Da frag ich nach."], formal: ["Das kann ich Ihnen heute nicht sagen.", "Dazu melde ich mich, sobald ich mehr weiß."] };
export const AGAIN: Record<"near" | "work" | "formal", string[]> = { near: ["Hatten wir das nicht gerade erst? 😄", "Du wiederholst dich"], work: ["Das hatten wir doch gerade erst.", "Da hat sich seit dem letzten Mal nichts geändert."], formal: ["Darüber haben wir erst kürzlich gesprochen."] };
export const group = g;
export const pickFor = <T>(m: Record<string, T>, v: Voice): T => m[v] ?? m[g(v)]!;
/** Ohne Claude erkennt die App einen Witz nur an typischen Mustern, die Reaktion passt dann auf jeden. */
export const JOKE = /\b(flach)?witz\b|\bwortspiel|\bbadumm?\b|\btreffen sich (zwei|2)\b|\bkennst du (den|schon den)\b|\bwas (macht|sagt|ist|liegt) (ein|eine|der|die|das) [^?]{3,60}\?\s*\S|\b(sagt|sagte|sprach) (der|die|das) \p{L}+[.!)😂🤣😄😏\s]*$/iu;
export const JOKED: Record<"near" | "work", string[]> = { near: ["Raus. Sofort raus", "Ok der war so schlecht, dass er schon wieder gut ist", "Ich hab gelacht und ich hasse es", "Den erzählst du aber keinem anderen, ja?", "Warte, ich such noch den Lacher. Ah da, unterm Sofa", "Dafür kochst du heute", "Der hatte schon einen Bart, als deine Oma jung war", "3 von 10. Der eine Punkt extra ist Mitleid", "Hast du den ganzen Tag dran gesessen? 😂", "Ich kann den überbieten, aber dann reden wir nie wieder miteinander"], work: ["Den lass ich mal so stehen.", "Bleib beim Fußball.", "Der war schwach. Weitermachen."] };
export const HEART = /^[\s<3❤️♥😘🥰😍💙💛💚🖤💋xX]+$/u;

/* ───────── Doppeltes erkennen ───────── */
const FOOTBALL_PRAISE = /(zwei|drei|vier|fünf|\d) (tore|buden|dinger|treffer|mal getroffen)|dreierpack|doppelpack|hattrick|stolz|glückwunsch|gratul|(dein|deine|deinem|das|die|der) (tor|tore|treffer|leistung|spiel)\b|überragend|wahnsinn|weltklasse|(stark|klasse|super|toll) (heute|gespielt|gemacht)/i;
const stems = (t: string) => new Set((t.toLowerCase().match(/[a-zäöüß]{4,}/g) ?? []).filter((w) => !/^(dann|dass|auch|aber|noch|schon|heute|morgen|mich|dich|dir|einfach|wirklich|haben|habe|hast|wird|wenn|oder|nicht|eine|einen)$/.test(w)).map((w) => w.slice(0, 6)));
/** Hat die Person das sinngemäß schon geschrieben? Lob zum selben Spiel zählt nur einmal, außer der Nutzer fragt danach. */
export function repeats(sentence: string, earlier: string[], userText: string): boolean {
  const praise = FOOTBALL_PRAISE.test(sentence) && !/\b(tor|tore|spiel|gespielt|dreierpack|doppelpack|hattrick|leistung)\b/i.test(userText);
  const s = stems(sentence);
  return earlier.some((e) => {
    if (praise && FOOTBALL_PRAISE.test(e)) return true;
    if (sentence.trim().length > 12 && e.toLowerCase().includes(sentence.trim().toLowerCase().replace(/[.!?]+$/, ""))) return true;
    const o = stems(e), hit = [...s].filter((w) => o.has(w)).length;
    return s.size >= 3 && hit / s.size >= 0.7;
  });
}
