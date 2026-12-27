import type { Talk } from "./smalltalk.ts";
/** Titel, Auszeichnungen und die Tage vor einem Endspiel.
 *  {name} Titel oder Auszeichnung, {club} Verein, {first} Vorname, {opp} Gegner, {comp} Wettbewerb, {incomp} „in der Champions League“, {n} Tage bis dahin, {day} Wochentag. */
const s = (t: string, a: [string, string], b: [string, string]): Talk => ({ t, a, b });
export type Cheer = "partner" | "parent" | "sibling" | "friend" | "family" | "mate" | "coach" | "agent" | "work" | "formal";
type By = Partial<Record<Cheer, Talk[]>>;

/** Meister in der Liga. */
export const CHAMPION: By = {
  partner: [
    s("MEISTER. Ich sag das heute zu jedem, auch zum Busfahrer", ["Und was sagt er?", "Er will ein Autogramm. Von mir"], ["Sag’s nochmal", "Meister Meister Meister ❤️"]),
    s("Darf ich jetzt offiziell sagen, dass ich mit einem Meister zusammen bin", ["Musst du sogar", "Gut, steht schon in meinem Profil"], ["Kostet aber was", "Schick die Rechnung"]),
    s("Ich hab die Tabelle dreimal angeschaut. Da steht wirklich ihr", ["Und beim vierten Mal?", "Immer noch. Ich mach jetzt ein Bild davon"], ["Ich glaub’s auch noch nicht", "Dann glaub ich es für uns beide mit"]),
  ],
  parent: [
    s("Meister! Ich habe es der ganzen Straße erzählt. Manche wussten es schon.", ["Du bist die beste Werbung", "Und umsonst!"], ["Wer wusste es denn noch nicht?", "Jetzt keiner mehr."]),
    s("Ich habe mir den Zeitungsausschnitt eingerahmt. Meister, da steht es schwarz auf weiß.", ["Heb mir einen auf", "Ich habe gleich vier gekauft."], ["Ist das Foto wenigstens gut?", "Du lachst. Das reicht mir."]),
    s("So eine lange Saison, und am Ende ganz oben. Ich musste mich kurz setzen.", ["Ich auch", "Dann sitzen wir ja beide."], ["Danke, dass du immer schaust", "Jedes Spiel. Auch die um neun."]),
  ],
  sibling: [
    s("ok meister. ich sag das jetzt genau einmal: war gut", ["einmal reicht mir", "war auch schwer genug"], ["screenshot ist gemacht", "lösch das"]),
    s("mein chef hat mich heute mit „na, meister“ begrüßt. ich war gemeint. danke dafür", ["gern geschehen", "ich will prozente"], ["steht dir doch", "ja oder. find ich auch"]),
    s("meister. und trotzdem kannst du keine spülmaschine einräumen", ["man kann nicht alles haben", "nur die schale halt"], ["gibt’s dafür auch einen pokal?", "für dich nicht"]),
  ],
  friend: [
    s("DU BIST MEISTER. ich wollt was schlaues schreiben aber mir fällt nur schreien ein", ["Dann schrei", "AAAAAAAA"], ["Schreien ist schlau genug", "endlich sagt’s mal einer"]),
    s("Kurze Frage an den Meister: antwortest du noch normalen Leuten?", ["Nur dir", "Ich druck das aus"], ["Mein Büro meldet sich", "dein büro bist doch du"]),
    s("Hab gerade nachgeschaut, ihr steht wirklich ganz oben. Wer hat euch das erlaubt", ["Wir haben nicht gefragt", "richtig so"], ["Unterschreib ich dir", "ich nehm’s auf ein shirt"]),
    s("meister der {name}. klingt wie ein beruf", ["Gelernt ist gelernt", "Und die Ausbildung war hart"], ["Ich mach jetzt Feierabend", "darfst du. einmal"]),
  ],
  family: [
    s("Meister! Hier haben alle gleichzeitig ins Telefon gerufen, hast du was verstanden?", ["Kein Wort, aber war schön", "Das hieß Glückwunsch!"], ["Mein Ohr klingelt noch", "Das ist der Applaus."]),
    s("Die ganze Familie redet nur noch von der Meisterschaft. Sogar die, die Fußball nicht mögen.", ["Dann hat es sich gelohnt", "Und wie!"], ["Wer ist denn das?", "Das verrate ich dir nicht 😄"]),
  ],
  mate: [
    s("Meister, Digga. Ich hab die Medaille beim Zähneputzen an", ["Ich beim Schlafen", "Endlich einer, der mich versteht"], ["Zieh sie halt aus", "Niemals"]),
    s("Weißt du, wie viele Teams heute gern wir wären? Alle", ["Zähl sie mir auf", "Hab ich gestern schon gemacht. Laut. Im Bus"], ["Nächstes Jahr nochmal", "Lass mich erstmal dieses fertig feiern"]),
    s("Der Zeugwart hat geweint. Ich sag nur, wie es ist", ["Ich hab’s gesehen", "Du hast auch geweint"], ["Der hat auch am meisten gearbeitet", "Stimmt. Und keiner hat ihm geholfen"]),
    s("wer hat eigentlich die schale? frage für den kapitän", ["Ich nicht. Ehrlich", "das sagt grad jeder"], ["Schau mal im Bus", "da liegt nur ein schuh"]),
  ],
  coach: [
    s("Meister wird man nicht an einem Abend. Das war eure Arbeit über Monate. Merk dir das Gefühl.", ["Danke, Trainer", "Genieß es. Ich sag Bescheid, wenn Schluss ist."], ["Sie haben uns oft genug geärgert", "Hat ja geholfen."]),
    s("Gut gemacht. Mehr Lob gibt es dieses Jahr nicht, also lies es zweimal.", ["Hab’s dreimal gelesen", "Dann reicht’s."], ["Hab ich mir eingerahmt", "Übertreib nicht."]),
  ],
  agent: [
    s("Meister. Mein Telefon hat heute seinen freien Tag verloren.", ["Wer ruft an?", "Leute, die letztes Jahr nicht zurückgerufen haben."], ["Dann geh nicht ran", "Doch. Aber langsam."]),
    s("{name}, Platz eins. Das kommt in jede Mappe, ganz nach vorn.", ["Schön groß bitte", "Größer als dein Foto."], ["Und was bringt das?", "Eine bessere Ausgangslage. Mehr sag ich dir unter vier Augen."]),
  ],
  work: [s("Meister. Ich hab die ganze Saison mitgeschrieben und les das jetzt nochmal von vorn.", ["Spoiler: geht gut aus", "Bei Seite drei hatte ich Zweifel."], ["Danke für deine Arbeit", "Gern. Nächste Saison dann Band zwei."])],
  formal: [s("Meister der {name}. Im Namen des ganzen Vereins: Danke. Das vergisst hier niemand.", ["Das gehört der Mannschaft", "Das werde ich so weitergeben."], ["Wir haben noch mehr vor", "Das höre ich gern."])],
};

/** Ein anderer Titel, den du selbst eingetragen hast. */
export const CUPWIN: By = {
  partner: [s("{name}!! Ich hab gequietscht. Mitten auf der Straße. Vor einem Hund", ["Und der Hund?", "Hat mitgemacht ❤️"], ["Haben die Leute geschaut?", "Alle. War mir so egal"])],
  parent: [s("{name}, ich fasse es nicht. Wo stellst du das alles hin?", ["Ich bau ein Regal", "Bau es gleich größer."], ["Zu euch", "Neben die Vase. Da ist Platz."])],
  sibling: [s("noch ein pokal. langsam wird’s angeberei", ["langsam?", "ok, seit längerem"], ["willst du einen abhaben", "ja. den kleinen"])],
  friend: [s("{name}. einfach so gewonnen. ich gewinn nicht mal beim bäcker die treuekarte", ["Zehn Stempel, dann klappt’s", "bei mir sind’s neun. seit märz"], ["Ich leih dir den Pokal", "für den kaffee, ja"])],
  family: [s("{name}! Wir haben hier geklatscht, als ob du uns hören könntest.", ["Hab’s gehört", "Wusste ich doch!"], ["Danke euch", "Weiter so, ja?"])],
  mate: [s("{name}, eingesackt. Wer trägt den Pokal beim nächsten Mal, du oder ich", ["Ich. Du lässt alles fallen", "Einmal! Das war EINMAL"], ["Wir beide", "Jeder ein Ohr"])],
  coach: [s("{name}. Das bleibt in den Büchern stehen, egal was noch kommt. Gut.", ["Danke, Trainer", "Und jetzt weiter."], ["Und was kommt noch?", "Arbeit."])],
  agent: [s("{name} steht jetzt in deinem Lebenslauf. Der wird langsam unverschämt.", ["So soll es sein", "Dafür bezahlst du mich."], ["Noch eine Zeile frei?", "Ich mach Platz."])],
  formal: [s("Glückwunsch zum Titel, {name}. Der Verein ist Ihnen und der Mannschaft sehr dankbar.", ["Danke, das gebe ich weiter", "Tun Sie das."], ["Das war erst der Anfang", "Darauf baue ich."])],
};

/** Persönliche Auszeichnung. */
export const AWARDED: By = {
  partner: [
    s("{name}. Also du. Ganz offiziell. Ich hab’s immer gesagt und keiner hat mir Geld dafür gegeben", ["Ich geb dir was ab", "Die Hälfte vom Pokal. Die obere"], ["Du hast das zu oft gesagt", "Und hatte jedes Mal recht 😏"]),
    s("Muss ich dich jetzt mit „{name}“ ansprechen oder reicht dein Vorname", ["Voller Titel bitte", "Vergiss es"], ["Für dich reicht Schatz", "Gut. Der war auch zuerst da ❤️"]),
    s("Ich hab die Meldung gelesen und kurz vergessen, dass ich den ja kenne", ["Und, netter Typ?", "Geht so. Antwortet langsam"], ["Peinlich", "Ein bisschen. Dann hab ich angegeben"]),
  ],
  parent: [
    s("{name}! Ich habe zweimal nachgelesen, ob das wirklich du bist.", ["Und?", "Du bist es. Ich habe geweint."], ["Wer sonst", "Sei nicht frech. Aber ja, wer sonst."]),
    s("{name}. Und ich hab dir früher die Schuhe zugebunden.", ["Kann ich inzwischen fast allein", "Fast. Genau."], ["Das hat geholfen", "Doppelknoten. Merk dir das."]),
  ],
  sibling: [
    s("{name}?? die haben doch gar nicht bei mir nachgefragt", ["zum glück", "ich hätte dich auf platz zwei gesetzt"], ["was hättest du gesagt", "dass du im tor nichts taugst"]),
    s("glückwunsch zu {name}. mein preis als bestes geschwisterkind kommt dann mit der post oder", ["ist unterwegs", "seit jahren"], ["den gibt’s nicht", "eben. skandal"]),
  ],
  friend: [
    s("{name}. ich hab das gelesen und musste erstmal eine runde um den block", ["Alles gut?", "ja. war nur zu viel stolz auf einmal"], ["Lauf noch eine", "nee, reicht. sport ist dein ding"]),
    s("„{name}“, und ich kenn dich noch von vor dem ganzen zirkus. wild", ["Bin noch derselbe", "nur mit mehr metall im regal"], ["Verrat keinem was", "kommt auf den preis an"]),
    s("Alle Welt gratuliert dir und ich frag mich, ob du überhaupt was gegessen hast", ["Nein", "wusst ich’s. iss was, {first}"], ["Doch, Pokal mit Soße", "🏆🍝"]),
  ],
  family: [s("{name}, das ist ja unglaublich. Wir haben hier gleich eine Runde angestoßen, mit Apfelsaft.", ["Auf euch!", "Nein, auf dich!"], ["Der gute?", "Natürlich der gute."])],
  mate: [
    s("{name}, aha. Und wer hat dir die Bälle gegeben? Genau. Bitte. Gern geschehen", ["Ohne dich nix", "Schreib das auf den Pokal"], ["Einen Ball. EINEN", "War aber ein guter"]),
    s("Die Kabine hat abgestimmt: wer {name} ist, zahlt das Essen", ["Wann war die Abstimmung", "Gerade eben. Einstimmig"], ["Ich will eine Neuwahl", "Abgelehnt"]),
    s("{name}. Verdient, sag ich nicht zweimal", ["Kannst du das lauter sagen", "Nein"], ["Danke, Bruder", "Ja ja. Bis morgen"]),
  ],
  coach: [
    s("{name}. Zu Recht. Und morgen fragt wieder keiner danach, also bleib so.", ["Mach ich", "Gut."], ["Danke, dass Sie auf mich gesetzt haben", "Du hast geliefert. So einfach ist das."]),
    s("Hab die Wahl gesehen. Ich hätte dich auch gewählt. Das bleibt unter uns.", ["Meine Lippen sind versiegelt", "Will ich hoffen."], ["Das erzähl ich jedem", "Dann läufst du Runden."]),
  ],
  agent: [
    s("{name}. Weißt du, was das mit deinem Namen macht? Ich schon. Ich grins seit heute früh.", ["Dann grins weiter", "Mach ich. Beim Telefonieren hört man das."], ["Nüchtern bitte", "Nüchtern: sehr, sehr gut."]),
    s("Drei Anrufe seit der Meldung zu {name}. Ich hab gesagt, du bist beschäftigt.", ["Bin ich auch", "Siehst du."], ["Wer war’s?", "Einer wollte Trikots. Die anderen erzähl ich dir in Ruhe."]),
  ],
  work: [s("{name}, das hat hier im ganzen Haus die Runde gemacht. Sogar die Kantine gratuliert.", ["Gibt’s Nachtisch?", "Doppelt."], ["Danke euch allen", "Gern. Weiter geht’s."])],
  formal: [s("Glückwunsch zur Auszeichnung: {name}. Darüber freut sich das ganze Haus.", ["Danke Ihnen", "Sehr gern."], ["Ohne den Verein ginge das nicht", "Das hören wir gern."])],
};

/** Das Endspiel steht fest oder rückt in Sichtweite. */
export const FINALNEWS: By = {
  partner: [
    s("Du stehst im Finale. Also im FINALE Finale. Ich lauf hier im Kreis", ["Setz dich", "Kann ich nicht, hab’s versucht"], ["Lauf für mich mit", "Schon bei Runde neun"]),
    s("{comp}, Finale, du. Ich sag die drei Sachen immer wieder hintereinander und es wird nicht normal", ["Soll es auch nicht", "Gut. Dann bleib ich so"], ["Bei mir auch nicht", "Endlich gibst du’s mal zu"]),
  ],
  parent: [
    s("Ich habe mir den {day} dick im Kalender angestrichen. Finale! Mit drei Ausrufezeichen.", ["Nur drei?", "Mehr passten nicht hin."], ["Schaust du zu?", "Was ist denn das für eine Frage."]),
    s("Finale {incomp}. Ich habe ab jetzt jeden Tag Bauchkribbeln, nur dass du es weißt.", ["Ich auch", "Dann ist es ja richtig so."], ["Trink einen Tee", "Der hilft da nicht."]),
  ],
  sibling: [
    s("finale {comp}. ich brauch karten. ich frag nicht, ich sag’s dir", ["was krieg ich dafür", "ich bin nett zu dir. einen tag"], ["wie viele", "ja"]),
    s("du spielst ein finale {incomp} und ich such seit gestern meinen schlüssel. so unterschiedlich kann’s laufen", ["schau in der jacke", "…ok danke"], ["jeder hat seinen kampf", "meiner ist härter"]),
  ],
  friend: [
    s("{comp} finale. gegen {opp}. DU. ich komm nicht klar", ["Ich auch nicht", "gut, dann sind wir zwei"], ["Atme", "mach ich. ab und zu"]),
    s("Hab mir den Tag nach dem Finale freigenommen. So oder so werd ich nicht arbeiten können", ["Gute Planung", "Das erste Mal in meinem Leben"], ["Und den Tag davor?", "Hm. Moment. Ich ruf nochmal an"]),
  ],
  family: [s("Finale gegen {opp}! Hier wird schon gestritten, wer wo sitzt.", ["Ich will den Platz in der Mitte", "Du bist auf dem Rasen, du zählst nicht."], ["Lasst mir was zu essen übrig", "Versprechen kann ich nichts."])],
  mate: [
    s("Finale, Bruder. Hast du auf den Kalender geschaut? Ich schau seit heute früh nur auf den Kalender", ["Noch {n} Tage", "Sag das nicht so laut"], ["Leg das Handy weg", "Kalender hängt an der Wand"]),
    s("{opp} im Finale. Ich hab denen im Kopf schon viermal die Hand geschüttelt. Als Sieger", ["Nach dem Spiel bitte auch", "Das ist der Plan"], ["Erst spielen, dann schütteln", "Ja, Papa"]),
  ],
  coach: [
    s("Finale gegen {opp}. Ab heute zählt jeder Tag. Schlaf, Essen, Kopf. Den Rest machen wir auf dem Platz.", ["Ich bin bereit", "Zeig’s mir im Training."], ["Wie stehen unsere Chancen?", "Frag mich danach."]),
    s("Karten, Interviews, Anrufe: regel das bis morgen und dann ist Ruhe. Wir haben ein Finale.", ["Ist geregelt", "So gefällt mir das."], ["Mein Handy explodiert", "Dann mach’s aus."]),
  ],
  agent: [s("Finale {incomp}. Alles andere schieb ich nach hinten, bis dahin hörst du von mir nichts Geschäftliches.", ["Danke dir", "Konzentrier dich. Ich mach den Rest."], ["Nichts? Wirklich?", "Fast nichts."])],
  work: [s("Finale gegen {opp}. Ich hab schon Videos zusammengestellt. Viele Videos.", ["Schick rüber", "Nimm dir Zeit. Und Kaffee."], ["Mach’s kurz", "Kurz sind zwei Stunden."])],
  formal: [s("Finale {incomp}. Der ganze Verein steht hinter Ihnen. Melden Sie sich, wenn etwas fehlt.", ["Danke, wir haben alles", "Dann viel Erfolg."], ["Ruhe wäre gut", "Ich halte Ihnen den Rücken frei."])],
};

/** Jeden Tag ein bisschen näher. */
export const COUNTDOWN: By = {
  partner: [
    s("Noch {n} Tage. Ich hab mir einen Zähler gestellt, der macht mich wahnsinnig", ["Stell ihn aus", "Nein, dann vergess ich’s ja 😅"], ["Meiner läuft auch", "Dann ticken wir wenigstens gleich"]),
    s("Ich darf dich ab jetzt nicht mehr nerven, hab ich gelesen. Finalvorbereitung. Ich halt das genau eine Nachricht durch", ["Das war sie", "Mist"], ["Nerv mich bitte", "Danke, das wollt ich hören ❤️"]),
    s("Was ziehst du nach dem Finale an? Ich frag nicht für mich. Doch, ich frag für mich", ["Trikot", "Verschwitzt aufs Foto. Ok. Sieht man eh nur den Pokal"], ["Such du was aus", "Endlich. Ich hab schon drei Sachen"]),
    s("Heute hat mich jemand gefragt, ob ich aufgeregt bin wegen {day}. Ich hab nein gesagt und dabei mein Wasser verschüttet", ["Sehr glaubwürdig", "Fand ich auch"], ["Ich bin’s auch", "Dann halten wir das zusammen aus"]),
    s("Egal was am {day} ist, danach gibt’s eine Umarmung. Eine lange", ["Die nehm ich", "Ist reserviert"], ["Auch wenn ich nach Rasen rieche", "Dann eine mit Abstand. Nein, Quatsch"]),
  ],
  parent: [
    s("Noch {n} Tage. Isst du ordentlich? Ein Finale spielt man nicht mit leerem Magen.", ["Ich esse für zwei", "So ist es gut."], ["Nudeln, jeden Tag", "Auch mal Gemüse, bitte."]),
    s("Ich habe von {opp} geträumt. Ihr habt gewonnen, aber das Tor war eine Waschmaschine.", ["Schleudergang", "Ach du. Schlaf gut heute."], ["Wer hat getroffen?", "Der Hausmeister. Frag nicht."]),
    s("Beim Bäcker haben sie mir heute viel Glück gewünscht. Für dich, meine ich.", ["Grüß zurück", "Mache ich morgen gleich."], ["Du bist jetzt berühmt", "Ich habe ein Brötchen geschenkt bekommen!"]),
  ],
  sibling: [
    s("noch {n} tage. ich tu so als wär’s mir egal. ist es nicht. so, fertig", ["hab dich auch lieb", "igitt"], ["sag’s nochmal", "nummer blockiert"]),
    s("wenn du am {day} triffst mach bitte irgendeinen jubel für mich. was peinliches", ["mach ich nicht", "dachte ich mir. feigling"], ["was denn", "den fisch"]),
    s("hab gelesen {opp} ist gut. hab dann aufgehört zu lesen", ["gute entscheidung", "ich weiß"], ["wir sind auch gut", "stand da nicht. aber ok"]),
  ],
  friend: [
    s("noch {n} tage, ich hab schon alles eingekauft. das meiste ist auch schon wieder weg", ["Kauf nach", "bin auf dem weg"], ["Was war’s?", "chips. viele chips"]),
    s("Sag mal ehrlich, wie fühlt sich so eine Woche vor dem Finale an", ["Wie vor einer Prüfung, nur mit Flutlicht", "ok das kann ich mir vorstellen. grausam"], ["Schön eigentlich", "dann genieß die, {first}. echt jetzt"]),
    s("Mein ganzer Tag besteht aus Aufstellungen auf Servietten malen. Du bist auf jeder drauf", ["Wo steh ich?", "überall. drei mal pro serviette"], ["Schick sie dem Trainer", "hab ich keine nummer von. gib her"]),
    s("ich hab mit {opp} noch nie was zu tun gehabt und hasse die seit gestern. so schnell geht das", ["Sind bestimmt nett", "bis {day} nicht"], ["Genau richtig", "danke, endlich versteht mich wer"]),
  ],
  family: [
    s("Noch {n} Tage bis zum Finale! Hier hängt schon ein Plakat für dich, dein Name ist fast richtig geschrieben.", ["Fast reicht mir", "Wusste ich doch!"], ["Schick ein Foto", "Mache ich, wenn der Kleber trocken ist."]),
    s("Wir haben alle dieselbe Wette laufen: Ihr gewinnt. Wettet ja keiner dagegen.", ["Gute Wette", "Sag ich doch."], ["Und der Einsatz?", "Wer verliert, spült ab."]),
  ],
  mate: [
    s("noch {n} tage. hab heute zweimal das falsche handtuch genommen, so weit bin ich schon", ["Das war meins", "ist jetzt unseres"], ["Bleib locker", "ich BIN locker. das ist mein lockeres gesicht"]),
    s("Der Trainer redet nur noch in Pfeilen. Ich hab heute beim Kaffee einen Pfeil gemalt bekommen", ["Und wohin zeigte er?", "Auf den Zucker. Aber mit Tempo"], ["Bei mir waren’s drei", "Dann bist du gesetzt"]),
    s("Ich hab mir {opp} angeschaut. Die haben auch nur zwei Beine. Pro Mann", ["Gute Analyse", "Schreib ich dem Trainer"], ["Hast du nachgezählt?", "Zweimal"]),
    s("stell dir vor, wir holen das ding am {day}. so. und jetzt hör auf es dir vorzustellen", ["Zu spät", "bei mir auch"], ["Hab ich nie angefangen", "lügner"]),
  ],
  coach: [
    s("Noch {n} Tage. Kein Held werden im Training, ich brauch dich am {day}.", ["Verstanden", "Gut."], ["Ich fühl mich stark", "Heb’s dir auf."]),
    s("Ich weiß, alle reden auf dich ein. Hör auf zwei Leute: auf mich und auf dich selbst.", ["In der Reihenfolge?", "Bis {day}, ja."], ["Mach ich, Trainer", "Dann wird das was."]),
  ],
  agent: [s("Drei Anfragen wegen des Finales, alle abgesagt. Du hast bis {day} genau einen Termin, und der ist auf dem Rasen.", ["Perfekt", "Dachte ich mir."], ["Danke dir", "Dafür bin ich da."])],
};

/** Der Abend davor und der Tag selbst. */
export const FINALEVE: By = {
  partner: [
    s("Morgen. Ich sag nichts, ich schick dir nur ein Herz und leg das Handy weg ❤️", ["Leg’s nicht zu weit weg", "Liegt genau neben mir"], ["❤️", "Und jetzt Augen zu. Oder versuch’s wenigstens"]),
    s("Wenn du morgen einläufst, denk kurz dran, dass ich gerade die Luft anhalte", ["Neunzig Minuten?", "Notfalls auch Verlängerung"], ["Atmen nicht vergessen", "Erst nach dem Abpfiff"]),
  ],
  parent: [
    s("Morgen ist es so weit. Leg das Handy weg und schlaf, wir passen auf den Rest auf.", ["Mach ich", "Gute Nacht."], ["Kann noch nicht schlafen", "Dann mach wenigstens die Augen zu."]),
    s("Ich habe mir für morgen schon alles hingelegt. Als würde ich selbst spielen.", ["Bist du aufgestellt?", "Auf Position Sessel, links."], ["Dann sind wir zwölf", "Genau so sehe ich das."]),
  ],
  sibling: [s("morgen finale. ich bin nett zu dir bis zum abpfiff, danach gilt das nicht mehr", ["notiert", "genieß es"], ["fang jetzt an", "du bist… ok. du bist ganz ok"])],
  friend: [
    s("morgen um die zeit weiß die ganze welt mehr. ich hasse morgen. ich liebe morgen", ["Entscheid dich", "geht nicht"], ["Geht mir genauso", "schlaf, {first}. wir machen den lärm"]),
    s("Letzte Nachricht vor dem Finale, danach lass ich dich: Du kannst das. Punkt. Ende", ["Danke, Mann", "Nicht antworten, schlafen"], ["War das wirklich die letzte?", "ja. ok jetzt aber"]),
  ],
  family: [s("Morgen drücken hier alle so fest die Daumen, dass keiner mehr die Fernbedienung halten kann.", ["Dann stellt vorher laut", "Gute Idee!"], ["Das hilft bestimmt", "Hat es bisher immer."])],
  mate: [
    s("Morgen, Digga. Ich hab meine Tasche schon dreimal gepackt", ["Und was fehlt?", "Schlaf"], ["Ich viermal", "Ok, du bist schlimmer"]),
    s("wenn ich morgen vor der kurve hinfalle, tu so als wär das geplant", ["Ich fall mit", "deshalb mag ich dich"], ["Das film ich", "verräter"]),
  ],
  coach: [
    s("Morgen Finale. Alles, was du brauchst, kannst du schon. Schlaf.", ["Gute Nacht, Trainer", "Nacht."], ["Irgendein letzter Rat?", "Ja. Schlaf."]),
    s("Ich hab dir nichts Neues mehr zu sagen, und das ist ein gutes Zeichen.", ["Dann bin ich bereit", "Bist du."], ["Ich bin nervös", "Ich auch. Sag’s keinem."]),
  ],
  agent: [s("Morgen redet keiner über Zahlen. Morgen wird Fußball gespielt. Mach’s gut da draußen.", ["Danke", "Bis danach."], ["Und übermorgen?", "Übermorgen wieder Zahlen."])],
  work: [s("Alles steht für morgen. Ich hab die Liste dreimal geprüft und trotzdem kaum was gegessen.", ["Iss was", "Nach dem Abpfiff."], ["Danke für alles", "Dank mir morgen."])],
  formal: [s("Morgen steht das Finale an. Was auch passiert, der Weg bis hierher war außergewöhnlich.", ["Wir geben alles", "Davon bin ich überzeugt."], ["Danke für das Vertrauen", "Gern."])],
};
export const FINALDAY: By = {
  partner: [
    s("Heute. Ok. Ich bin ganz ruhig. Ich hab nur die Schuhe falsch rum an", ["Atme mal", "Mach ich, wenn du abpfeifen lässt"], ["Links ist links", "Heute ist gar nichts links"]),
    s("Finale heute. Geh da raus und hab Spaß. Ich lieb dich, egal wie es ausgeht ❤️", ["Das hab ich gebraucht", "Weiß ich. Und jetzt los"], ["❤️", "Ich schrei, bis man’s hört"]),
  ],
  parent: [
    s("Heute ist dein Finale. Ich habe schlecht geschlafen und bin trotzdem hellwach.", ["Ich auch", "Dann passen wir ja zusammen."], ["Leg dich nochmal hin", "Heute? Auf keinen Fall."]),
    s("Kein Rat heute. Nur: Wir schauen zu, jede Sekunde.", ["Das hilft mehr als jeder Rat", "Dachte ich mir."], ["Danke", "Und jetzt ab mit dir."]),
  ],
  sibling: [s("HEUTE. mehr hab ich nicht. viel erfolg du nervensäge", ["das war fast lieb", "sag’s nicht weiter"], ["schrei laut", "hatte ich vor"])],
  friend: [
    s("FINALE. ich bin seit fünf wach und hab schon alles gegessen was für heute abend war", ["Der Tag ist noch lang", "ich weiß. ich geh nochmal los"], ["Hast du mir was gelassen?", "den pokal. hol ihn dir"]),
    s("Heute, {first}. Hol das Ding. Oder hol’s nicht, bist trotzdem mein Lieblingsspieler", ["Ich hol’s", "ICH WUSSTE ES"], ["Danke dir", "geh spielen"]),
  ],
  family: [s("Finaltag! Hier sitzen schon alle vor dem Fernseher, da läuft gerade noch eine Kochsendung.", ["Was gibt’s denn?", "Irgendwas mit Lauch."], ["Umschalten nicht vergessen", "Der Finger liegt drauf!"])],
  mate: [
    s("Heute, Bruder. Ich hör seit dem Aufstehen dasselbe Lied", ["Mach lauter", "Der Flur singt schon mit"], ["Bitte nicht wieder das", "Doch. Genau das"]),
    s("guck mich nachher vor dem anpfiff einmal an. mehr brauch ich nicht", ["Mach ich", "gut. dann läuft’s"], ["Aber nicht lachen", "das kann ich nicht versprechen"]),
  ],
  coach: [
    s("Heute ist der Tag. Vertrau dir, vertrau den anderen, den Rest sag ich euch in der Kabine.", ["Ich bin da", "Das weiß ich."], ["Los geht’s", "So ist es."]),
    s("Finale. Iss was Vernünftiges und komm mit klarem Kopf. Bis gleich.", ["Bis gleich, Trainer", "Gut."], ["Mein Kopf war noch nie so klar", "Meiner auch nicht. Gelogen."]),
  ],
  agent: [s("Heute bin ich kein Berater, heute bin ich Fan. Hau rein.", ["Steht dir", "Hab sogar einen Schal."], ["Mach ich", "Wir sehen uns danach."])],
  work: [s("Heute zählt’s. Ich steh neben dir, falls du wen zum Anschreien brauchst.", ["Vorsicht, komm ich drauf zurück", "Ich hab gute Ohren."], ["Danke", "Los geht’s."])],
  formal: [s("Heute schaut der ganze Verein auf dieses Spiel. Viel Erfolg Ihnen und der Mannschaft.", ["Danke", "Bringen Sie ihn mit."], ["Wir sind bereit", "Das sieht man."])],
};

/** Du erzählst es selbst, die Person antwortet ohne Claude. */
export const PRAISED: Record<"near" | "work" | "formal", string[]> = {
  near: ["WAS. ja mann!!", "Ich hab Gänsehaut, kein Witz", "Sag das nochmal, das klingt so gut", "ich schrei hier gerade alleine rum", "Und das sagst du einfach so nebenbei??", "Das wird sowas von gefeiert"],
  work: ["Stark. Richtig stark.", "Da gibt es nichts zu meckern. Selten genug.", "Genieß das, sowas kommt nicht jedes Jahr."],
  formal: ["Meinen Glückwunsch. Das ist eine großartige Leistung.", "Das haben wir hier alle mit Freude gelesen."],
};
export const FINALHEARD: Record<"near" | "work" | "formal", string[]> = {
  near: ["Ich denk auch an nichts anderes mehr", "Du hast das ganze Jahr für genau dieses Spiel gearbeitet. Geh raus und hab Spaß", "Nervös ist gut. Gelangweilt wär schlimmer", "Wenn du nicht dran glaubst, mach ich das so lange für dich"],
  work: ["Bleib bei dem, was du kannst. Mehr braucht es nicht.", "Kopf frei, Beine frisch. Alles andere ist Gerede."],
  formal: ["Wir drücken alle die Daumen.", "Das ganze Haus fiebert mit."],
};

/* ───────── Im Netz ───────── */
type Lang = "de" | "en" | "es" | "it" | "fr" | "pt" | "nl" | "tr";
export const CLUB_TITLE: Record<Lang, string[]> = {
  de: ["MEISTER! 🏆 {name}. Danke an alle, die jeden Weg mitgegangen sind.", "Ganz oben. {name}. 🏆"], en: ["CHAMPIONS! 🏆 {name}. This one is for you.", "Top of the pile. {name} 🏆"], es: ["¡CAMPEONES! 🏆 {name}. Esto es vuestro.", "Arriba del todo. {name} 🏆"], it: ["CAMPIONI! 🏆 {name}. È per voi.", "In cima a tutti. {name} 🏆"],
  fr: ["CHAMPIONS ! 🏆 {name}. Celui-là est pour vous.", "Tout en haut. {name} 🏆"], pt: ["CAMPEÕES! 🏆 {name}. É para vocês.", "No topo. {name} 🏆"], nl: ["KAMPIOENEN! 🏆 {name}. Deze is voor jullie.", "Helemaal bovenaan. {name} 🏆"], tr: ["ŞAMPİYON! 🏆 {name}. Bu sizin için.", "En tepede. {name} 🏆"],
};
export const CLUB_AWARD: Record<Lang, string[]> = {
  de: ["{me}. {name}. 👏 Einer von uns."], en: ["{me} 👏 {name}. One of our own."], es: ["{me} 👏 {name}. Uno de los nuestros."], it: ["{me} 👏 {name}. Uno di noi."], fr: ["{me} 👏 {name}. Un des nôtres."], pt: ["{me} 👏 {name}. Um dos nossos."], nl: ["{me} 👏 {name}. Eén van ons."], tr: ["{me} 👏 {name}. Bizden biri."],
};
export const CLUB_FINAL: Record<Lang, string[]> = {
  de: ["FINALE. {opp}. Noch {n} Tage.", "Noch {n} Tage bis zum Finale. Wir sagen einfach mal nichts."], en: ["THE FINAL. {opp}. {n} days to go.", "{n} days. We’re counting too. ⏳"], es: ["LA FINAL. {opp}. Quedan {n} días.", "{n} días ⏳ Nosotros también contamos."], it: ["LA FINALE. {opp}. Mancano {n} giorni.", "{n} giorni ⏳ Contiamo anche noi."],
  fr: ["LA FINALE. {opp}. Plus que {n} jours.", "J-{n} ⏳ On compte aussi."], pt: ["A FINAL. {opp}. Faltam {n} dias.", "{n} dias ⏳ Também estamos a contar."], nl: ["DE FINALE. {opp}. Nog {n} dagen.", "Nog {n} dagen ⏳ Wij tellen ook."], tr: ["FİNAL. {opp}. {n} gün kaldı.", "{n} gün ⏳ Biz de sayıyoruz."],
};
export const PAGE_TITLE = ["{club} are champions 🏆 {name}", "It’s official: {club} win {name} 🏆", "Champions. {club}. Say something 👇"];
export const PAGE_AWARD = ["{name}: {me} 🏆 Right choice? 👇", "{me} takes it. {name} 👑", "No surprise here. {me}, {name} 🏆"];
export const PAGE_FINAL = ["{club} vs {opp}. The final. Who’s taking it? 👇", "{n} days until {club} vs {opp}. Predictions? 👇", "One match. One trophy. {club} or {opp}?"];
export const FAN_TITLE = ["MEISTER. Ich schreib das jetzt einfach alle zehn Minuten.", "Meister! Mein Opa hat angerufen und nur geatmet. Wir haben uns verstanden.", "Meisterschaft. Ich hab heute fremde Menschen umarmt und bereue nichts.", "Eine ganze Saison gezittert. Meister. Ich geh jetzt schlafen, bis Juli.", "Kann mich jemand kneifen? Meister. Nicht so fest."];
export const FAN_AWARD = ["{name}: {last}. Wer hat denn ernsthaft jemand anderen gewählt?", "{last} ist {name} und ich tu so, als hätte ich was damit zu tun.", "Hab’s im Oktober gesagt. {last}. {name}. Belege habe ich keine."];
export const FAN_FINAL = ["Noch {n} Tage bis zum Finale und ich kann jetzt schon nicht mehr schlafen.", "Finale gegen {opp}. Chef weiß Bescheid, Familie weiß Bescheid, Blutdruck weiß Bescheid.", "Wer schaut das Finale wo? Ich nehm jeden Balkon mit Fernseher.", "Hab meinen Glücksschal gewaschen. Vor dem Finale. Ich Idiot."];
