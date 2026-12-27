import type { Talk } from "./smalltalk.ts";
/** Alles, was Leute schreiben, solange du verletzt bist. Keiner tut hier so, als hättest du trainiert oder gespielt.
 *  {what} Verletzung, {days} noch so viele Tage, {back} Tag der Rückkehr, {opp} Gegner, {s} Ergebnis. */
const s = (t: string, a: [string, string], b: [string, string], plan?: Talk["plan"]): Talk => ({ t, a, b, plan });
export type HurtVoice = "partner" | "parent" | "sibling" | "friend" | "family" | "mate";
type By<T> = Record<HurtVoice, T>;
/** Kurz nachdem es passiert ist. */
export const HURT_NEWS: By<Talk[]> & { coach: Talk[] } = {
  partner: [
    s("Was ist mit dir passiert?? Ruf mich an sobald du kannst", ["Mach ich gleich", "Ich hab das Handy in der Hand"], ["Ist nicht so wild", "Das entscheide ich, wenn ich dich gesehen hab"]),
    s("Tut es sehr weh? Und sag jetzt nicht nein", ["Ja, schon", "Danke für die ehrliche Antwort. Ich bin da ❤️"], ["Nur beim Atmen", "Das ist NICHT lustig. Bisschen vielleicht"]),
    s("{what}. Ich hab schon alles gegoogelt und bereue es", ["Hör auf zu googeln", "Zu spät, ich bin jetzt Ärztin"], ["Und, werd ich wieder?", "Ja. Aber nur, wenn du auf mich hörst"]),
    s("Ok. Erst der Arzt, dann ich, dann alle anderen. In der Reihenfolge meldest du dich", ["Du bist Nummer zwei", "Knapp, aber ich akzeptier das"], ["Weiß noch nichts Genaues", "Dann warten wir zusammen"]),
    s("Mir ist kurz das Herz stehen geblieben", ["Wird alles wieder", "Weiß ich. Trotzdem"], ["Mir auch", "Komm her, wenn du kannst ❤️"]),
  ],
  parent: [
    s("Was ist passiert? Hast du Schmerzen?", ["Geht schon", "Das sagst du immer. Kühl es bitte."], ["Ein bisschen", "Leg es hoch und ruf mich an, wenn du kannst."]),
    s("Ich hab es gerade gehört. {what}, ist das schlimm?", ["Braucht ein paar Tage", "Dann nimm dir die auch."], ["Der Arzt schaut noch", "Gib mir bitte sofort Bescheid."]),
    s("Brauchst du etwas? Ich kann auch vorbeikommen.", ["Musst du nicht, danke", "Ich hab die Jacke schon an."], ["Das wär schön", "Dann bringe ich Suppe mit."]),
  ],
  sibling: [
    s("ey was ist mit dir?? alles ok", ["geht so", "mist. meld dich wenn du mehr weißt"], ["wird schon", "ok aber mach keinen auf hart"]),
    s("{what}?? seit wann bist du aus glas", ["seit heute", "gute besserung du vase"], ["sehr witzig", "ein bisschen. im ernst, gute besserung"]),
  ],
  friend: [
    s("Hab’s gerade gehört. {what}? Mann, das tut mir leid", ["Danke dir", "Sag, wenn du was brauchst. Außer Umzugshelfer"], ["Könnte schlimmer sein", "So gefällst du mir"]),
    s("Sag mir bitte, dass das schlimmer klang, als es ist", ["Halb so wild", "Gut. Ich hab schon geschwitzt"], ["Leider nicht", "Dann komm ich mit Chips vorbei"]),
  ],
  family: [s("Wir haben es gerade gehört. Gute Besserung von allen hier!", ["Danke euch", "Melde dich, wenn du was brauchst."], ["Wird schon wieder", "Ganz bestimmt."])],
  mate: [
    s("Alter, was sagt der Doc?", ["{days} Tage raus", "Scheiße. Wir halten dir den Platz warm"], ["Wird noch geschaut", "Drück dir die Daumen"]),
    s("Gute Besserung. Die Jungs fragen alle nach dir", ["Grüß sie", "Mach ich. Einer hat dir Kekse in den Spind gelegt"], ["Sag, ich komm bald", "Nicht zu bald. Aber bald"]),
    s("Mist mit der Verletzung. Wer lacht jetzt über meine Witze", ["Hat vorher auch keiner", "Autsch. Dir geht’s wohl schon besser"], ["Schick sie mir halt", "Du hast es so gewollt"]),
  ],
  coach: [
    s("Hab mit dem Arzt gesprochen. Werd in Ruhe gesund, dein Platz läuft nicht weg.", ["Danke, Trainer", "Reha ernst nehmen, das reicht mir."], ["Ich will schnell zurück", "Schnell ist mir egal. Richtig will ich."]),
    s("{what}. Ärgerlich, für dich und für uns. Rückkehr ist für den {back} geplant, nicht früher.", ["Verstanden", "Gut. Melde dich, wenn was ist."], ["Vielleicht geht’s eher", "Das entscheidet der Arzt, nicht du."]),
    s("Kopf hoch, {first}. Du machst jetzt dein Programm, wir machen unseres.", ["Mach ich", "Ich schau morgen kurz bei dir rein."], ["Nervt mich", "Mich auch. Hilft nichts."]),
  ],
};
/** Spieltag ohne dich, vor dem Anpfiff. */
export const HURT_WATCH: By<Talk[]> = {
  partner: [
    s("Heute {opp} und du musst zuschauen. Schauen wir zusammen und schimpfen?", ["Ja bitte", "Ich mach Popcorn, du machst Kommentare"], ["Ich kann das nicht mit ansehen", "Dann halt ich dir die Augen zu"]),
    s("Wie geht’s dir damit, dass die heute ohne dich spielen", ["Kribbelt schon", "Glaub ich. Du kommst ja wieder"], ["Geht", "Du hast gerade dreimal auf die Uhr geguckt"]),
    s("Fußball heute ohne dich ist ja quasi nur ein Spaziergang mit Ball", ["Sag das den Jungs", "Lieber nicht"], ["Danke ❤️", "Ist so"]),
    s("Fernseher an oder Handy weg und so tun, als wär heute kein Spiel?", ["Fernseher an", "Dachte ich mir"], ["Handy weg", "Wow. Wer bist du"]),
  ],
  parent: [
    s("Heute spielen sie gegen {opp}. Ohne dich schau ich nur mit halbem Auge.", ["Schau ruhig ganz", "Na gut. Für deine Kollegen."], ["Ich auch", "Dann telefonieren wir in der Halbzeit."]),
    s("Fährst du heute mit ins Stadion oder schonst du dich?", ["Ich schone mich", "Sehr vernünftig."], ["Mal sehen", "Dann zieh dich warm an, sitzen ist kalt."]),
  ],
  sibling: [
    s("heute {opp} ohne dich. darf ich dann jetzt offiziell motzen", ["heute ja", "endlich"], ["niemals", "ich machs trotzdem leise"]),
    s("schaust du heute oder tust du dir das nicht an", ["schau natürlich", "ok ich ruf in der halbzeit an"], ["weiß noch nicht", "sonst zocken"], "zuhause"),
  ],
  friend: [
    s("Heute kein Spiel für dich. Dann schau halt mal mit uns, wie ein normaler Mensch", ["Klingt gut", "Mit Chips. Du darfst ja jetzt"], ["Ich bleib liegen", "Auch das ist Fan sein"]),
    s("Wie hältst du das aus, bei {opp} nur zuzuschauen? Ich würd durchdrehen", ["Ich dreh durch", "Dann schreib mir, ich dreh mit"], ["Man gewöhnt sich dran", "Glaub ich dir kein Wort"]),
  ],
  family: [s("Heute ohne dich gegen {opp}. Schade, aber Gesundheit geht vor!", ["Genau so", "Wir denken an dich."], ["Fällt mir schwer", "Verstehen wir gut."])],
  mate: [s("Heute ohne dich gegen {opp}. Fühlt sich falsch an", ["Macht das für mich mit", "Ehrensache"], ["Haut rein", "Machen wir. Schreib, was du von draußen siehst"])],
};
/** Nach einem Spiel, bei dem du verletzt gefehlt hast. */
export const HURT_AFTER: Record<"win" | "draw" | "loss", By<Talk[]> & { coach: Talk[] }> = {
  win: {
    partner: [s("Gewonnen ohne dich. Freust du dich oder ist das komisch", ["Beides", "Darf es auch"], ["Freu mich echt", "Süß. Nächstes Mal wieder mit dir"]), s("{s}. Du hast vom Zuschauen bestimmt mehr Puls gehabt als die da unten", ["Viel mehr", "Und morgen erzählst du mir jeden Fehlpass"], ["Ich war ganz ruhig", "Du hast das Kissen erwürgt"]), s("Siehst du, die schaffen das kurz auch so. Also keine Eile bitte", ["Das macht mir ja Sorgen", "Quatsch. Du fehlst denen trotzdem"], ["Ok ok, keine Eile", "Das hab ich jetzt schriftlich"])],
    parent: [s("Schön, dass sie gewonnen haben. Und du ruhst dich jetzt bitte aus.", ["Mach ich doch", "Ich frage morgen nach."], ["Ich lieg schon", "Sehr gut."]), s("Ein Sieg, und du konntest dich ausruhen. Das ist doch auch was.", ["Ich wär lieber dabei gewesen", "Das weiß ich doch."], ["Stimmt schon", "Siehst du."])],
    sibling: [s("{s} ohne dich. sag ich jetzt nichts zu 😂", ["besser so", "ich platze gleich"], ["ich komm zurück und dann", "jaja werd erst mal gesund"])],
    friend: [s("Gewonnen haben sie. Schöner wär’s mit dir gewesen", ["Danke, Mann", "Mein ich ernst. Einmalig"], ["Bald wieder", "Ich halt den Platz auf der Couch solange frei"])],
    family: [s("Gewonnen! Und du bist bald auch wieder dabei.", ["Kann’s kaum erwarten", "Wir auch nicht."], ["Schritt für Schritt", "Genau richtig."])],
    mate: [s("Hab beim Schlusspfiff für dich mitgejubelt", ["Hab’s gesehen", "Gut. War peinlich genug"], ["Stark gemacht", "Komm bald wieder, ohne dich ist die Kabine zu leise"]), s("{s}. Wir haben dir dein Trikot in die Kabine gehängt", ["Ihr seid verrückt", "Ein bisschen"], ["Das tut gut", "Dafür war’s da"])],
    coach: [s("Gewonnen. Die Jungs haben in der Kabine nach dir gefragt. Und jetzt weiter Reha.", ["Mach ich", "Gut."], ["Ich will wieder rein", "Am {back}. Vorher nicht."])],
  },
  draw: {
    partner: [s("Hättest du da mitgespielt, wär das nicht so ausgegangen. Sag ich ganz neutral", ["Total neutral", "Ich bin Schweiz"], ["Wer weiß", "Ich weiß"])],
    parent: [s("Unentschieden. Ärgere dich nicht, du kannst ja gerade nichts dafür.", ["Ist schwer", "Ich weiß."], ["Alles gut", "Dann schlaf schön."])],
    sibling: [s("{s}. ohne dich fehlt da halt einer", ["wer könnte das sein", "komm nicht drauf"], ["wird wieder", "will ich hoffen"])],
    friend: [s("{s}. Du hast denen gefehlt, das hat sogar mein Hund gesehen", ["Grüß den Hund", "Er wedelt"], ["Knapp war’s", "Mit dir wär’s nicht knapp gewesen"])],
    family: [s("Ein Punkt immerhin. Mit dir wären es drei gewesen.", ["Ihr seid lieb", "Nur ehrlich."], ["Vielleicht", "Ganz sicher."])],
    mate: [s("{s}. Du hast heute gefehlt, ganz ehrlich", ["Ich beeil mich", "Aber mach’s richtig"], ["Tut mir leid", "Quatsch, kannst nix dafür"])],
    coach: [s("Ein Punkt. Du hast uns gefehlt, das sag ich ganz offen. Trotzdem: Lass dir Zeit.", ["Ich geb Gas in der Reha", "Mit Verstand, bitte."], ["Am {back} bin ich da", "Steht im Plan."])],
  },
  loss: {
    partner: [s("Zuschauen und nichts tun können. Das war heute gemein für dich, oder", ["Richtig gemein", "Komm, wir reden über was anderes"], ["Ich hab den Ton ausgemacht", "Ich hab trotzdem alles gehört, von dir"]), s("Nicht deine Schuld heute. Ich sag’s nur, weil ich dich kenne", ["Fühlt sich trotzdem so an", "Dann sag ich’s nochmal. Nicht deine Schuld ❤️"], ["Danke", "Immer"])],
    parent: [s("Verloren, und du sitzt daneben. Das ist bestimmt schwer.", ["Ja, ist es", "Werd in Ruhe gesund, dann hilfst du ihnen wieder."], ["Geht schon", "So kenne ich dich."])],
    sibling: [s("ok ohne dich ist das nix. {s}, autsch", ["hab gelitten", "ich auch. pizza?"], ["wird wieder", "wenn du wieder da bist, ja"])],
    friend: [s("{s}. Ich hab in der Kneipe laut deinen Namen gesagt und alle haben genickt", ["Haha danke", "Werd gesund, wir brauchen dich da"], ["Tut schon weh", "Mir auch, und ich saß nur"])],
    family: [s("Schade heute. Du fehlst denen, das sieht jeder.", ["Bald wieder", "Darauf freuen wir uns."], ["War schwer anzuschauen", "Für uns auch."])],
    mate: [s("Sag nix. Werd einfach schnell fit", ["Bin dran", "Gut"], ["Kopf hoch, Jungs", "Danke, Alter"])],
    coach: [s("Das war heute nichts. Betrifft dich aber nicht, du kümmerst dich nur um dich.", ["Schwer mit anzusehen", "Glaub ich dir."], ["Ich komm bald zurück", "Am {back}. Darauf bau ich."])],
  },
};
/** Reha-Alltag an Tagen ohne Spiel. Ergänzt PLANTALK. */
export const HURT_DAILY: By<Talk[]> = {
  partner: [
    s("Noch {days} Tage. Ich streich die am Kühlschrank durch", ["Mit Edding?", "Mit Herzchen. Frag nicht"], ["Zähl leiser", "Nö"]),
    s("Was hast du heute in der Reha gemacht? Ich will alle langweiligen Einzelheiten", ["Gummiband. Eine Stunde lang", "Klingt wie mein Bürojob"], ["Fahrrad ohne vom Fleck zu kommen", "Sinnbild unserer Urlaubsplanung"]),
    s("Der eine Vorteil: Ich hab dich mal öfter für mich", ["Endlich sagt’s einer", "Ich schäm mich nur ein bisschen"], ["Ich bin aber schlecht gelaunt", "Bin ich gewohnt"]),
    s("Kühlst du auch? Ich frag nur einmal am Tag. Das war’s für heute", ["Ja, Chefin", "Brav"], ["Gleich", "GLEICH ist kein Kühlen"]),
    s("Heute Couch, Decke, Kühlpack und ich such den Film aus. Verletzte haben kein Stimmrecht", ["Das steht nirgends", "Doch, hab’s gerade aufgeschrieben"], ["Aber nichts Trauriges", "Mal sehen"], "zuhause"),
    s("Du warst heute so tapfer, du kriegst einen Aufkleber", ["Einen mit Dino?", "Natürlich mit Dino"], ["Ich bin keine fünf", "Dann behalt ich ihn"]),
  ],
  parent: [
    s("Wie geht es dir heute? Und bitte ehrlich.", ["Besser als gestern", "Das hör ich gern."], ["So mittel", "Morgen ist es ein bisschen besser. Ganz sicher."]),
    s("Hältst du dich auch an das, was der Arzt sagt?", ["Ja, versprochen", "Dann bin ich beruhigt."], ["Meistens", "Meistens reicht mir nicht."]),
    s("Noch {days} Tage, hab ich mir notiert. Danach fragst du trotzdem erst den Arzt.", ["Mach ich", "Gut."], ["Du notierst dir das?", "In den Kalender in der Küche."]),
  ],
  sibling: [
    s("reha fertig? ich brauch wen zum zocken und du hast ja jetzt zeit", ["sehr einfühlsam", "ich weiß"], ["gib mir zehn minuten", "läuft"], "zuhause"),
    s("noch {days} tage. was machst du die ganze zeit", ["gummibänder ziehen", "hört sich an wie strafe"], ["schlafen", "leben des jahres"]),
  ],
  friend: [
    s("Wie geht’s dem Patienten? Musst du bemitleidet werden oder reicht Pizza", ["Pizza reicht", "Kluge Wahl"], ["Beides", "Du Armer. So, und jetzt Pizza"], "essen"),
    s("Noch {days} Tage frei, sag ich mal vorsichtig", ["Reha ist nicht frei", "Sagt der, der um zehn anfängt"], ["Fühlt sich länger an", "Ich komm dich ablenken"]),
  ],
  family: [s("Wie läuft die Reha? Wir denken an dich.", ["Geht voran", "Das ist schön zu hören."], ["Zieht sich", "Geduld, das wird."]), s("Alles Gute weiterhin! Bis zum {back} ist es ja nicht mehr ewig.", ["Zum Glück", "Dann gucken wir wieder alle."], ["Fühlt sich ewig an", "Glauben wir dir."])],
  mate: [
    s("Ohne dich gewinnt hier jeden Tag derselbe beim Kicker. Es nervt", ["Ich räche euch", "Bitte bald"], ["Lass mich raten, wer", "Er hört nicht auf, davon zu reden"]),
    s("Wie läuft’s in der Reha? Ist der Physio immer noch so gesprächig", ["Er redet nur vom Angeln", "Mein Beileid"], ["Geht voran", "Stark. Wir warten"]),
    s("Noch {days} Tage, oder? Ich hab’s dem halben Team falsch gesagt", ["Stimmt genau", "Dann hatte ausnahmsweise ich recht"], ["Fühlt sich nach hundert an", "Halt durch"]),
  ],
};
/** Nach einem Endspiel, das du verletzt erlebt hast. */
export const HURT_FINALE: Record<"won" | "lost", Record<"partner" | "parent" | "near" | "mate" | "coach", Talk[]>> = {
  won: {
    partner: [s("IHR HABT DAS DING. Verletzt und trotzdem am lautesten, ich kann nicht mehr 😭❤️", ["Komm runter zu mir", "Bin unterwegs. Und mach langsam!"], ["Ich hab kurz nichts gespürt", "Morgen dann doppelt"])],
    parent: [s("Ihr habt gewonnen! Verletzt oder nicht, das gehört auch dir.", ["Danke. Das bedeutet mir viel", "Und jetzt setz dich bitte hin."], ["Ich heul gleich", "Ich bin schon dabei."])],
    near: [s("GEWONNEN. verletzt aber GEWONNEN", ["zählt trotzdem", "zählt doppelt"], ["ich glaub’s noch nicht", "glaub’s. ich hab geschrien für zwei"])],
    mate: [s("Der ist auch für dich. Du hältst ihn als Erster, haben wir so beschlossen", ["Ihr macht mich fertig", "Muss so sein"], ["Hauptsache, ich lass ihn nicht fallen", "Wehe"])],
    coach: [s("Der gehört auch dir, {first}. Feier mit, aber tanz bitte nicht.", ["Nur mit den Armen", "Das erlaub ich."], ["Danke, Trainer", "Werd gesund. Dann holen wir den nächsten."])],
  },
  lost: {
    partner: [s("Verloren, und du konntest nichts machen. Ich nehm dich jetzt einfach in den Arm ❤️", ["Das brauch ich", "Ich weiß"], ["Ich hätte helfen wollen", "Das wissen alle"])],
    parent: [s("Das tut mir so leid. Erst die Verletzung und dann das.", ["Ist gerade viel", "Ruf an, egal wie spät."], ["Geht schon wieder", "Heute muss es das noch nicht."])],
    near: [s("doppelt mies. verletzt und dann das. ich bring morgen essen vorbei", ["bitte ja", "abgemacht"], ["lieber übermorgen", "auch gut"])],
    mate: [s("Wir wollten den für dich holen. Tut mir leid, Alter", ["Kein Wort. Nächstes Jahr", "Mit dir"], ["Ihr habt alles gegeben", "Hat nicht gereicht"])],
    coach: [s("Bitter heute. Für dich zweimal. Werd in Ruhe gesund, dann greifen wir neu an.", ["Bin dabei", "Darauf verlass ich mich."], ["Ich hätte gern geholfen", "Ich weiß. Hätte ich auch gebraucht."])],
  },
};
/** „Hab gleich Reha“. */
export const HURT_HEARD: Record<string, string[]> = {
  partner: ["Sei brav und mach, was der Physio sagt", "Ok. Schreib mir danach, wie’s war", "Dann los. Jeden Tag ein bisschen besser ❤️"], parent: ["Gut. Und nicht übertreiben.", "Dann will ich nicht stören. Gute Besserung."],
  near: ["ok mach langsam", "viel spaß mit dem gummiband", "hau rein, aber vorsichtig"], work: ["Alles klar. Gute Besserung."],
};
export const HURT_ADVICE = { near: ["Werd erst mal gesund. Alles andere läuft nicht weg", "Nichts überstürzen. Ehrlich, das ist gerade dein ganzer Job"], work: ["Gesund werden. Danach reden wir über den Rest.", "Geduld haben. Zu früh zurück ist der teuerste Fehler."] };
/** Der Trainer auf die Frage, wann du wieder dabei bist. */
export const HURT_BACK = ["Am {back}, wenn der Arzt nickt. Keinen Tag früher.", "Noch {days} Tage. Bis dahin nur Reha, dann schauen wir.", "Geplant ist der {back}. Ich brauch dich ganz, nicht halb."];
/** Der Tag, an dem du wieder darfst. */
export const FIT_AGAIN: Record<string, Talk[]> = {
  partner: [s("WIEDER FIT!! Ich bin so froh. Und jetzt pass bitte trotzdem auf dich auf", ["Versprochen ❤️", "Ich nehm dich beim Wort"], ["Hab schon ganz vergessen, wie das geht", "Du lernst schnell"]), s("Darfst du wirklich wieder? So ganz offiziell?", ["Ganz offiziell", "Dann verzeih ich dem Kühlschrank die Striche"], ["Ab heute", "Ich freu mich so für dich ❤️"])],
  coach: [s("Der Arzt gibt grünes Licht. Willkommen zurück, {first}.", ["Endlich", "Schritt für Schritt. Aber ja, endlich."], ["Ich bin bereit", "Zeig’s mir auf dem Platz."]), s("Du bist wieder dabei. Übertreib es am Anfang nicht.", ["Mach ich nicht", "Ich hab ein Auge drauf."], ["Ich hab was aufzuholen", "Hast du. Aber nicht alles heute."])],
};
