import type { Talk } from "./smalltalk.ts";
/** Nachrichten, die zum Terminplan passen. {opp} Gegner, {time} Uhrzeit, {day} Wochentag des nächsten freien Tags. */
export type PlanMood = "home" | "away" | "travel" | "final" | "training" | "double" | "recovery" | "free" | "vacation" | "rehab" | "watch" | "busy";
const s = (t: string, a: [string, string], b: [string, string], plan?: Talk["plan"]): Talk => ({ t, a, b, plan });
export const PLANTALK: Record<"partner" | "parent" | "sibling" | "friend" | "family" | "mate", Partial<Record<PlanMood, Talk[]>>> = {
  partner: {
    home: [
      s("Heute {opp}. Ich hab dein Trikot an, also blamier mich nicht 😄", ["Steht dir eh besser", "Weiß ich"], ["Kein Druck, danke", "Doch. Ein bisschen"]), s("Iss noch was Vernünftiges vor dem Spiel. Schokolade zählt nicht", ["Nudeln stehen schon hier", "Brav"], ["Eine ganz kleine", "Ich wusste es"]),
      s("Ich schreib dir heute nicht mehr, du sollst dich konzentrieren. Außer jetzt. Viel Glück ❤️", ["Danke dir ❤️", "So, jetzt aber wirklich Ruhe"], ["Schreib ruhig weiter", "Nein! Fokus!"]), s("Wo soll ich später auf dich warten, am Spielerausgang wie immer?", ["Ja, wie immer", "Dann steh ich da und tu cool"], ["Komm gleich in den Familienraum", "Da gibt's Kekse. Überredet"]),
      s("Bin ich eigentlich nervöser als du?", ["Ganz sicher", "Einer muss ja"], ["Ich merk nix", "Du lügst so schlecht"]), s("Winkst du heute mal in meine Richtung? Block sagt sonst, ich denk mir das aus", ["Mach ich", "Jetzt hast du's versprochen"], ["Wenn ich dich finde", "Ich bin die, die am lautesten schreit"]),
      s("Hol dir heute was. Und dann Pizza auf der Couch, ja?", ["Deal", "Ich bestell schon mal"], ["Bei Sieg mit doppelt Käse", "Jetzt bin sogar ich motiviert"]), s("Handy weg, Schuhe an. {opp} wartet", ["Jawohl Chefin", "Hihi. Das darfst du öfter sagen"], ["Fünf Minuten noch", "Drei"]),
    ],
    away: [
      s("Heute {opp}. Ich schau von der Couch, der Platz neben mir bleibt frei", ["Bin heut Nacht wieder da", "Ich lass das Licht an"], ["Nicht vor Spannung einschlafen", "Das war EINMAL"]), s("Wie ist das Hotelfrühstück? Ehrlich", ["Rührei aus dem Eimer", "Mein armer Schatz"], ["Überraschend gut", "Und bringst du mir was mit? Nein? Ok"]),
      s("Hier ist es so ruhig, ich hab freiwillig geputzt. Hau {opp} weg, dann hat sich's gelohnt", ["Für die saubere Küche", "Endlich ein echter Grund"], ["Wer bist du und wo ist sie", "Lustig 😄"]), s("Schreib kurz, wenn ihr am Stadion seid. Dann weiß ich, dass du an die Schuhe gedacht hast", ["Schuhe sind dabei", "Fortschritt"], ["Schuhe?", "NEIN. Sag, dass das ein Witz war"]),
      s("Viel Glück bei {opp} ❤️ Und Schal an danach, ich kenn dich", ["Mach ich ❤️", "Beweisfoto erwünscht"], ["Ich hab gar keinen dabei", "Der ist in deiner Seitentasche. Gern geschehen"]), s("Wann seid ihr heut Nacht zurück? Ich versuch wach zu bleiben", ["Wird spät, schlaf ruhig", "Ok aber weck mich"], ["Sag ich dir nach dem Spiel", "Dann mach mal schnell fertig"]),
    ],
    travel: [
      s("Tasche gepackt? Zahnbürste? Ladekabel? Letztes Mal hast du alles drei vergessen", ["Alles drin", "Ich glaub dir zu 60 Prozent"], ["Ladekabel, Moment", "Jedes. Einzelne. Mal"]), s("Und heute schläfst du wieder im Hotel. Ich klau dir deine Bettseite", ["Lass mir ein Eck", "Nein"], ["Ich vermiss dich jetzt schon", "Ok, du kriegst sie morgen zurück"]),
      s("Ruf mich vom Hotel an, ja? Auch wenn du nur sagst, dass der Teppich hässlich ist", ["Mach ich nach dem Essen", "Freu mich"], ["Der Teppich ist bestimmt hässlich", "Ich will Details"]), s("Fahrt ihr oder fliegt ihr zu {opp}?", ["Wird eine lange Fahrt", "Dann spiel nicht wieder um Geld mit den anderen"], ["Sag ich dir, sobald ich sitz", "Ok. Fensterplatz!"]),
      s("Hab dir was in die Tasche gelegt. Erst im Hotel aufmachen", ["Du bist süß", "Ich weiß"], ["Ich hab schon geguckt", "Du bist unmöglich 😂"]), s("Ich hasse diese Abende, an denen du schon weg bist. So. Jetzt ist es raus", ["Ich auch", "Morgen dann doppelt lang kuscheln"], ["Morgen bin ich wieder da", "Ich hab die Stunden schon gezählt"]),
    ],
    final: [
      s("Du hast um {time} noch Training, oder? Dann koch ich so, dass es danach passt", ["Du bist die Beste", "Gibt nur Nudeln. Aber mit Liebe"], ["Kann später werden", "Dann halt ich's warm"]), s("Heute gehst du früh ins Bett. Das ist keine Frage", ["Zu Befehl", "Und Handy bleibt draußen"], ["Eine Folge noch", "Eine. Ich stopp die Zeit"]),
      s("Morgen {opp}, also heute kein Quatsch. Wir machen einfach gar nichts, ja?", ["Klingt perfekt", "Decke liegt bereit"], ["Gar nichts kann ich gut", "Weiß ich, ich wohn mit dir"]), s("Wollte dich heute fragen, ob wir rausgehen. Dann ist mir eingefallen, dass morgen Spiel ist", ["Holen wir nach", "Am {day}? Da hast du frei, hab geguckt"], ["Danke, dass du dran denkst", "Einer von uns hat den Plan im Kopf"]),
      s("Beine hochlegen, ich mach heut alles. Genieß es, das gibt's nur vor Spielen", ["Dann bitte öfter Spiele", "Haha. Nein"], ["Ich mach wenigstens den Tisch", "Sitz!"]),
    ],
    training: [
      s("Bist du schon beim Training? Dann liest du das eh erst später. Hallo später!", ["Hallo aus der Kabine", "Da bist du ja"], ["Fünf Minuten zu spät, psst", "Ich sag nix. Kostet dich ein Eis"]), s("Wie war Training?", ["Anstrengend. Bin platt", "Ich lass dir ein Bad ein"], ["Gut! Hab alles getroffen", "Und warum nicht letztes Spiel 😄"]),
      s("Bring nach dem Training Brot mit. Und Milch. Und dich", ["Alles dabei", "In der Reihenfolge?"], ["Nur mich ist auch ok?", "Nein. Brot."]), s("Wenn du heut vom Training kommst, bitte Schuhe VOR der Tür. Ich hab gewischt", ["Versprochen", "Ich vertrau dir da nur so mittel"], ["Welche Tür", "Ich warne dich"]),
      s("Hab gehört, es regnet bei euch auf dem Platz. Ich sitz im Trockenen und trink Kakao", ["Du bist gemein", "Ich heb dir einen auf"], ["Regen ist gut für die Haut", "Sag das deinen Haaren"]), s("Was habt ihr heut im Training gemacht? Und sag nicht wieder „laufen“", ["Laufen", "Ich frag nie wieder"], ["Torschüsse, eine Stunde", "Na endlich mal was mit Ball"]),
      s("Du hast doch heute nur vormittags Training. Lust, danach was zu machen?", ["Heute wird's eng", "Schade. Dann {day}?"], ["Ich schlaf nach dem Training ein, ehrlich", "Dann schlaf. Aber danach gehörst du mir"], "ausgehen"), s("Mittag nach dem Training zusammen essen? Ich hätt Zeit", ["Heute nicht, sorry", "Ok, dann ess ich deine Portion mit"], ["Ich ess heut im Verein", "Verrat"], "essen"),
    ],
    double: [
      s("Zweimal Training heute? Ihr armen Hasen", ["Meine Beine sind Pudding", "Pudding hab ich auch da"], ["Halb so wild", "Sag das nochmal heute Abend auf der Treppe"]), s("Zwischen den zwei Einheiten schläfst du bitte. Nicht zocken", ["Schlafen, klar", "Ich hör den Controller bis hier"], ["Zocken entspannt", "Mich auch. Wenn du verlierst"]),
      s("Heute frag ich gar nicht erst, ob wir was machen. Du hast ja zweimal Training", ["Du verstehst mich", "{day} hol ich mir dich zurück"], ["Couch schaff ich noch", "Couch nehm ich"]), s("Wie viel kann ein Mensch an einem Tag schwitzen, deine Waschmaschine will das wissen", ["Zwei Trikots", "Sie weint"], ["Ich wasch selbst", "Das letzte Mal war alles rosa"]),
    ],
    recovery: [
      s("Auslaufen ist doch nur ein anderes Wort für spazieren mit den Jungs, oder?", ["Psst", "Ich wusste es"], ["Das ist harte Arbeit", "Klaaar"]), s("Was machen die Beine nach gestern?", ["Schwer", "Leg sie auf mich, passt schon"], ["Geht erstaunlich gut", "Dann kannst du ja den Müll runterbringen 😇"]),
      s("Ich hab dich heut schlafen lassen, du hast gestern im Schlaf geschossen", ["Hab ich getroffen?", "Mein Schienbein"], ["Oh nein, sorry", "Schon ok. War ein guter Schuss"]), s("Nach dem Auslaufen Mittagsschlaf? Ich wär dabei", ["Ja bitte", "Beste Idee des Tages"], ["Ich schlaf hier gleich im Auto", "Bitte nicht, komm heim"]),
    ],
    free: [
      s("Du hast heute FREI. Ich wiederhole: FREI. Was machen wir?", ["Erstmal ausschlafen", "Bis zehn. Dann wecke ich dich"], ["Nichts. Gar nichts", "Romantisch. Nein. Los, anziehen"], "ausgehen"), s("Kein Training heute, kein Spiel. Du gehörst also mir", ["Ganz und gar", "Gut. Wir fangen mit Frühstück an"], ["Was hast du vor", "Hab eine Liste. Ist lang"], "essen"),
      s("Frei und Sonne. Oder frei und Regen. Mir egal, Hauptsache frei", ["Hauptsache wir", "Ok, das war süß"], ["Hauptsache Bett", "Das auch"]), s("Dein freier Tag. Darf ich ihn komplett verplanen?", ["Darfst du", "Du weißt nicht, was du da sagst"], ["Halb", "Dann die gute Hälfte"], "ausgehen"),
      s("Ich hab meinen Kram extra auf morgen geschoben, weil du heute frei hast", ["Dann lass uns raus", "Schuhe sind an"], ["Du bist die Beste", "Ich weiß. Und jetzt?"], "ausgehen"),
    ],
    vacation: [
      s("Kein Training, kein Spiel, kein Wecker. Wie heißt du nochmal und was machst du sonst so?", ["Ich lerne gerade Ausschlafen", "Du bist ein Naturtalent"], ["Ich weiß es selbst nicht mehr", "Gut so"]), s("Du hast Urlaub und ich hab Flüge offen. Nur so zum Gucken", ["Zeig her", "Es sind neunzehn Tabs"], ["Nur gucken, klar", "Mein Finger ist sehr nah am Buchen"], "trip"),
      s("Wenn du im Urlaub heimlich laufen gehst, merk ich das", ["Nur zehn Minuten", "Aha!"], ["Ich lauf nur zum Kühlschrank", "Das zählt nicht"]),
    ],
    rehab: [
      s("Wie war Reha? Und bitte die echte Antwort", ["Zäh, aber wird", "Ich bin stolz auf dich"], ["Langweilig ohne die anderen", "Ich komm morgen mit und feuere dich an"]), s("Nicht zu früh wieder anfangen, hörst du? Ich kenn dich", ["Ich hör auf die Ärzte", "Und auf mich"], ["Fühlt sich schon gut an", "Genau DAS mein ich"]),
      s("Ich weiß, zuschauen ist für dich schlimmer als die Verletzung", ["Viel schlimmer", "Dann schauen wir zusammen und schimpfen"], ["Geht schon", "Du bist ein schlechter Lügner"]),
    ],
    busy: [
      s("Drei Spiele in acht Tagen. Seh ich dich eigentlich auch mal", ["{day} gehör ich dir", "Steht im Kalender. Mit Herz"], ["Ich mich auch nicht", "Ok, das war traurig. Komm her"]), s("Musst nicht antworten, du hast grad Spiel um Spiel. Wollte nur Hallo sagen", ["Hallo ❤️", "So, jetzt darfst du weiter"], ["Danke, dass du das verstehst", "Klar. Aber ich führ eine Strichliste"]),
    ],
  },
  parent: {
    home: [s("Heute ist ja das Spiel gegen {opp}. Wir sitzen um halb schon vor dem Fernseher.", ["Früh dran wie immer", "Man weiß ja nie."], ["Grüß alle", "Mach ich. Sie winken."]), s("Hast du heute vor dem Spiel gut gegessen?", ["Ja, versprochen", "Dann bin ich beruhigt."], ["Noch nicht", "Dann aber jetzt!"]), s("Viel Glück heute gegen {opp}. Und pass auf deine Knie auf.", ["Mach ich", "Beide Knie."], ["Danke dir", "Ich zünde eine Kerze an."])],
    away: [s("Seid ihr gut angekommen? Heute ist doch das Spiel in der Fremde.", ["Ja, alles gut", "Dann kann ich jetzt frühstücken."], ["Gestern Abend schon", "Und du schreibst nicht. Na ja."]), s("Auswärts bei {opp}. Zieh dich danach warm an, der Bus ist immer so kalt.", ["Jacke liegt bereit", "Gut."], ["Der Bus hat Heizung", "Trotzdem."])],
    travel: [s("Du reist heute schon ab, oder? Meld dich kurz aus dem Hotel.", ["Mach ich", "Ich warte so lange."], ["Wird spät", "Ich bin wach."]), s("Hast du Unterwäsche für zwei Tage dabei? Man weiß nie.", ["Ja, alles dabei", "Und Socken?"], ["Ich bin erwachsen", "Das war nicht die Frage."])],
    final: [s("Morgen ist das Spiel. Schlaf bitte früh heute.", ["Mach ich", "Um zehn Licht aus."], ["Ich kann vorher nie schlafen", "Warme Milch. Hat immer geholfen."]), s("Ich ruf heute nicht an, du hast ja noch Abschlusstraining. Nur ein kurzes Hallo.", ["Hallo zurück", "Schön. Mehr wollte ich nicht."], ["Ruf ruhig an", "Morgen. Nach dem Spiel."])],
    training: [s("Du bist sicher gerade beim Training. Melde dich, wenn du Zeit hast.", ["Bin gerade fertig", "Und, war es anstrengend?"], ["Heute Abend, ja?", "Gerne. Ich bin da."]), s("War das Training heute hart? Du klangst letztens so müde.", ["War ok", "Trink genug."], ["Schon ein bisschen", "Dann leg dich hin, bevor du mir antwortest."]), s("Kommst du nach dem Training mal zum Kaffee vorbei?", ["Diese Woche ist voll", "Der Kaffee läuft nicht weg."], ["Ich schau, was geht", "Schau gut."], "essen")],
    double: [s("Zweimal Training an einem Tag, muss das denn sein?", ["Gehört dazu", "Ich rede mal mit deinem Trainer."], ["Bitte nicht den Trainer anrufen", "Ich habe die Nummer gar nicht. Noch nicht."])],
    recovery: [s("Heute ist nur Auslaufen, stimmt’s? Dann ruh dich danach aus.", ["Genau so", "Endlich hörst du mal."], ["Wer hat dir das erklärt", "Ich lese jetzt den Trainingsplan."])],
    free: [s("Hast du heute nicht frei? Es gibt Kuchen.", ["Ich schaff’s heute nicht", "Dann friere ich ein Stück ein."], ["Welcher Kuchen", "Käsekuchen. Aha, jetzt wirst du wach."], "essen"), s("Freier Tag heute. Was machst du Schönes?", ["Ausschlafen", "Sehr vernünftig."], ["Gar nichts", "Auch das muss man können."])],
    vacation: [s("Jetzt hast du endlich Urlaub. Bitte erhol dich auch wirklich.", ["Versprochen", "Und Sonnencreme."], ["Ich geb mir Mühe", "Das ist ja das Problem."])],
    rehab: [s("Was sagen die Ärzte? Und lass dir Zeit.", ["Sieht gut aus", "Gott sei Dank."], ["Dauert noch", "Das wird. Du warst schon immer ungeduldig."])],
  },
  sibling: {
    home: [s("heute {opp} oder. mach kein blödsinn ich hab leute da", ["dann schick ich nen gruß per tor", "sag das nicht zu laut"], ["ich geb mein bestes", "mehr können wir nicht verlangen 😂"]), s("bist du schon im stadion", ["ja gleich warmmachen", "ok dann handy weg du suchti"], ["noch nicht", "dann hast du ja zeit mir geld zu schicken"])],
    away: [s("auswärts heute. nehmt ihr {opp} auseinander?", ["ist der plan", "gut. hab nämlich was laufen mit papa"], ["wird schwer", "ausreden schon vor anpfiff, respekt"]), s("wie ist das hotel. gibts minibar", ["minibar ist leer geräumt", "profis halt"], ["gibt nur wasser", "traurig"])],
    travel: [s("ihr fahrt heute schon oder. nimm den guten kopfhörer mit nicht meinen", ["zu spät", "WUSSTE ICHS"], ["hab meinen", "der liegt hier. du hast meinen"])],
    final: [s("wollt fragen ob du zockst aber morgen ist ja spiel", ["eine runde geht", "ok eine. wirklich"], ["heute nicht", "respekt. profi durch und durch"]), s("morgen {opp}. schläfst du oder liegst du wieder wach", ["wach wahrscheinlich", "schreib mir dann"], ["schlafe wie ein stein", "beneidenswert"])],
    training: [s("training vorbei? bock online zu gehen", ["gib mir ne stunde", "stoppuhr läuft"], ["bin tot heute", "opa"], "zuhause"), s("wie wars training. hast du jemanden getunnelt", ["zwei leute", "namen!"], ["wurde getunnelt", "HAHAHA ok das rettet meinen tag"])],
    double: [s("zweimal training heute lol. ich war einmal einkaufen und bin fertig", ["hartes leben", "endlich sagt es einer"], ["tauschen?", "niemals"])],
    recovery: [s("auslaufen ist doch fake training oder", ["erzähl das keinem", "schweigegeld 20 euro"], ["voll", "traumjob"])],
    free: [s("du hast frei hab ich gesehen. keine ausreden mehr", ["erwischt", "also?"], ["ich schlaf", "seit wann stoppt mich das"], "ausgehen"), s("freier tag und du meldest dich nicht. notiert", ["wollte grad", "jaja"], ["wer bist du", "dein lieblingsmensch"])],
    vacation: [s("kein training wochenlang. du wirst so fett", ["neidisch?", "extrem"], ["ich lauf jeden tag", "zum kühlschrank"])],
    rehab: [s("wie gehts dem wehwehchen", ["wird besser", "gut. bist unerträglich wenn du nicht spielst"], ["nervt", "kann ich mir denken. komm zocken"])],
  },
  friend: {
    home: [s("Heute {opp}, ich bin im Stadion. Block 14, der Typ mit zwei Bratwürsten", ["Ich such dich", "Nicht mich, das Tor"], ["Eine davon für mich?", "Nach dem Spiel ist die kalt"]), s("Viel Erfolg heute. Mehr sag ich nicht, sonst bin ich schuld", ["Danke dir", "Ich hab nichts gesagt"], ["Du bist immer schuld", "Auch wieder wahr"])],
    away: [s("Ich schau euch heute in der Kneipe. Stimmung ist jetzt schon komisch", ["Dann geben wir uns Mühe", "Bitte. Für uns alle"], ["Trink einen für mich mit", "Schon passiert"])],
    travel: [s("Bist schon unterwegs zu {opp}? Dann stör ich nicht lang. Hau rein", ["Danke, sitze im Bus", "Hinten oder vorne bei den Strebern"], ["Störst nie", "Das merk ich mir"])],
    final: [s("Ich wollt eigentlich fragen, ob wir heut losziehen. Aber morgen ist Spiel, ich bin ja kein Unmensch", ["Danke, nächste Woche", "Hab {day} im Kopf, da hast du frei"], ["Bring mich nicht in Versuchung", "Bin schon weg"])],
    training: [s("Wann bist du heute mit Training durch?", ["Mittags", "Du hast ein Leben, ey"], ["Weiß noch nicht genau", "Sag Bescheid"]), s("Ich sitz im Büro und du trainierst in der Sonne. Wer von uns hat’s richtig gemacht", ["Heute regnet’s hier", "Gut. Danke. Hilft mir"], ["Wir beide nicht", "Doch, du. Du weißt es"]), s("Nach dem Training kurz auf ’nen Kaffee?", ["Heute nicht", "Alles gut, nächstes Mal"], ["Bin danach platt", "Du bist 24 Stunden am Tag platt"], "essen")],
    double: [s("Zwei Einheiten heute? Ich hab eine Treppe geschafft und brauch jetzt Pause", ["Respekt für die Treppe", "Es waren neun Stufen"], ["Willst du tauschen", "Mein Knie sagt nein"])],
    recovery: [s("Na, heute nur locker auslaufen? Dann leb ich mal meinen Neid aus", ["Leb ihn", "NEID"], ["Meine Beine sind Beton", "Das gibt sich beim ersten Bier. Alkoholfrei, ja ja"])],
    free: [s("Laut Plan hast du heute frei. Laut mir auch. Also?", ["Schlag was vor", "Rausgehen. Mehr hab ich nicht"], ["Couch", "Dann komm ich zur Couch"], "ausgehen")],
    vacation: [s("Urlaub! Jetzt hast du keine Ausrede mehr mit Training", ["Mist", "Ich mach einen Plan"], ["Ich find eine", "Ich bin gespannt"], "ausgehen")],
    rehab: [s("Wie läuft die Reha? Soll ich vorbeikommen und schlechte Witze machen", ["Bitte nicht", "Bin unterwegs"], ["Ja, unbedingt", "Was ist gelb und schießt durch den Wald… ach, erzähl ich dir dort"])],
  },
  family: {
    home: [s("Heute drücken alle die Daumen gegen {opp}!", ["Danke euch", "Wir sind laut, du hörst uns."], ["Wird schon", "Das denken wir auch."])], away: [s("Gutes Gelingen heute bei {opp}!", ["Danke!", "Wir schauen zu."], ["Drückt die Daumen", "Alle, die wir haben."])], travel: [s("Gute Fahrt heute!", ["Danke!", "Und gutes Spiel morgen."], ["Wird lang", "Buch mitnehmen."])],
    training: [s("Du hast bestimmt gerade Training, lies das einfach später. Wollte nur fragen, wie es dir geht.", ["Gut, danke!", "Das freut mich."], ["Viel los", "Pass auf dich auf."])], free: [s("Heute mal kein Training? Genieß den Tag.", ["Mach ich", "Recht so."], ["Endlich", "Hast du dir verdient."])],
  },
  mate: {
    final: [s("Abschlusstraining um {time}, oder? Mein Handy sagt was anderes", ["Ja, {time}", "Danke. Rettest mir die Kasse"], ["Schau in die Gruppe", "Da sind 200 Memes, ich find nix"])], travel: [s("Wer sitzt im Bus neben dir? Frag für mich", ["Du", "Snacks bring ich"], ["Meine Tasche", "Autsch"]), s("Karten hab ich dabei. Diesmal gewinn ich", ["Sagst du immer", "Diesmal wirklich"], ["Ich spiel nicht mehr gegen dich", "Angst"])],
    home: [s("Heute {opp}. Bereit?", ["Sowas von", "Dann los"], ["Frag mich nach dem Kaffee", "Ich hol zwei"])], double: [s("Zweite Einheit in zwei Stunden. Ich beweg mich keinen Meter vorher", ["Ich lieg auch schon", "Gut so"], ["Ich mach noch Dehnen", "Streber"])],
    recovery: [s("Meine Beine haben gekündigt. Deine?", ["Fristlos", "Haha"], ["Geht noch", "Angeber"])], free: [s("Freier Tag und ich wach um sieben auf. Körper ist kaputt", ["Meiner auch", "Willkommen im Club"], ["Schlaf weiter", "Geht nicht. Bring schon Müll raus"])], training: [s("Bist heut mit Bälle aufräumen dran, nur zur Erinnerung", ["Ich dachte du", "Netter Versuch"], ["Mist", "Ich helf dir. Vielleicht"])],
  },
};
/** Wenn du was vorschlägst, aber der Tag schon voll ist. {when} ist der nächste Tag, an dem es passt. */
export const DAYFULL: Record<string, Record<"match" | "away" | "travel" | "final" | "work", string[]>> = {
  partner: { match: ["Heute? Du spielst doch heute gegen {opp} 😅 Wie wär’s {when}?", "Schatz. {opp}. Heute. Du erinnerst dich? {when} aber gerne", "Erst {opp}, dann ich. {when}?"], away: ["Du bist doch bei {opp} heute. Oder kommst du kurz rübergebeamt? {when} dann", "Vom Hotel aus wird das schwierig 😄 {when}?"], travel: ["Ihr fahrt doch heute schon zu {opp}. {when}, ja?", "Heute bist du im Hotel, schon vergessen? {when} gehörst du mir"], final: ["Morgen ist {opp}, heute lieber ruhig. {when} dafür richtig?", "Vor dem Spiel gehst du mir nicht mehr groß raus. {when}!"], work: ["Du hast doch Training. {when}?", "Und das Training? {when} passt besser"] },
  parent: { match: ["Heute spielst du doch gegen {opp}. {when} vielleicht?"], away: ["Du bist doch unterwegs heute. {when} würde mir passen."], travel: ["Du musst doch heute los zu {opp}. {when}?"], final: ["Morgen ist Spiel, ruh dich lieber aus. {when} gern."], work: ["Hast du da nicht Training? {when} wäre schön."] },
  near: { match: ["bro du SPIELST heute 😂 {when}?", "heute ist {opp} du genie. {when} dann", "nach {opp} oder was. lieber {when}"], away: ["du bist doch auswärts?? {when} bin ich dabei", "komm erstmal heim von {opp}. {when}"], travel: ["ihr fahrt doch heute. {when}?", "der bus wartet nicht auf uns 😂 {when}"], final: ["morgen ist {opp}, ich will nicht schuld sein. {when}", "heute nicht, du brauchst deine beine. {when}?"], work: ["hast du nicht training? {when}", "nach zwei einheiten kippst du mir um. {when}?"] },
  work: { match: ["Heute ist Spieltag. {when} passt mir."], away: ["Sie warten doch auf dich bei {opp}. {when}?"], travel: ["Du bist auf Reisen. {when}?"], final: ["Morgen ist Spiel. {when} ist besser."], work: ["Du hast Training. {when}?"] },
};
/** Zusagen, die den Tag mitdenken. */
export const DAYFITS: Record<string, Record<"training" | "free" | "match", string[]>> = {
  partner: { training: ["Ja! Nach dem Training?", "Gerne. Du hast ja nur vormittags Training, dann bleibt uns der Rest", "Ok, aber erst duschen nach dem Training 😄", "Passt, dann hol ich dich vom Training ab"], free: ["Endlich, ein ganzer freier Tag mit dir", "Ja, du hast ja frei. Kein Wecker!", "Perfekt, kein Training, kein Garnichts"], match: ["Nach dem Spiel? Dann feiern wir oder ich tröste dich", "Ok, nach dem Abpfiff gehörst du mir"] },
  parent: { training: ["Schön. Nach deinem Training dann?", "Gerne. Komm in Ruhe vom Training."], free: ["Da hast du frei, wie schön!"], match: ["Nach dem Spiel, ja? Dann hast du sicher Hunger."] },
  near: { training: ["nach training? passt", "ok aber iss vorher nix im verein", "bin dabei, schreib wenn du fertig bist mit training"], free: ["du hast frei, ich mach frei. perfekt", "endlich mal ohne training im nacken"], match: ["nach dem spiel dann. gewinn halt", "ok nach abpfiff"] },
  work: { training: ["Passt. Nach dem Training."], free: ["Gut, da hast du ja frei."], match: ["Nach dem Spiel dann."] },
};
/** Antworten, wenn du von Terminen erzählst („hab gleich Training“, „bin im Hotel“). */
export const HEARD: Record<string, Record<"training" | "match" | "hotel", string[]>> = {
  partner: { training: ["Ok, dann viel Spaß. Und trink was", "Schreib, wenn du fertig bist", "Gut, ich lenk dich nicht ab. Bis später ❤️", "Na dann ab. Grüß die Jungs", "Komm heil zurück"], match: ["Dann Handy weg! Ich schau zu ❤️", "Viel Glück. Ich bin so aufgeregt, als würd ich spielen", "Los, geh. Wir reden danach"], hotel: ["Vermiss dich schon. Schlaf gut da", "Ist wenigstens das Bett ok?", "Ruf mich gleich an, ja?"] },
  parent: { training: ["Dann will ich nicht stören. Bis später.", "Viel Spaß, und danach warm duschen."], match: ["Viel Glück! Wir schauen alle.", "Pass auf dich auf da draußen."], hotel: ["Schlaf gut im Hotel.", "Schließ die Zimmertür ab."] },
  near: { training: ["ok hau rein", "ja mach, bis später", "lauf nicht zu viel, ist ungesund"], match: ["dann weg mit dem handy 😂 viel glück", "abfahrt. ich schau zu"], hotel: ["schick foto vom buffet", "ok penn gut"] },
  work: { training: ["Alles klar, dann später."], match: ["Viel Erfolg. Wir sprechen danach."], hotel: ["Gut. Meld dich morgen."] },
};
export const ASKTRAINING: Record<string, Record<"yes" | "no", string[]>> = {
  partner: { yes: ["{plan}. Steht am Kühlschrank, seit Wochen", "{plan}. Ohne mich wärst du verloren"], no: ["Nichts. {plan}. Und das weißt du genau 😄", "{plan}! Hast du gehofft, dass ich was anderes sag?"] },
  parent: { yes: ["{plan}, hast du mir gesagt."], no: ["{plan}, wenn ich das richtig im Kopf habe."] }, near: { yes: ["{plan}. warum weiß ICH das", "{plan} laut plan"], no: ["{plan} digga, genieß es"] }, work: { yes: ["{plan}."], no: ["{plan}."] },
};
export const UNDERSTANDING: Record<string, string[]> = { partner: ["Du hast gerade ein Spiel nach dem anderen, ich weiß. Ich bin nicht böse. Nur ein bisschen", "Meld dich, wenn mal kein Spiel und kein Training ist. Also nächstes Jahr 😅"], parent: ["Ihr habt gerade so viele Spiele. Melde dich, wenn es ruhiger wird."], near: ["kein stress wegen antworten, ihr habt ja alle drei tage spiel", "wenn der spielplan dich mal atmen lässt, sag bescheid"] };
/** Ein Spiel kam dazwischen, das beim Verabreden noch nicht im Kalender stand. */
export const CLASH: Record<string, string[]> = { partner: ["Hab grad gesehen, da ist jetzt {why}. Dann verschieben wir, ja?", "Spielplan 1, wir 0. {why}, also ein anderer Tag"], parent: ["Da habt ihr ja {why}. Dann holen wir das nach."], near: ["da habt ihr jetzt {why}, hab ich gesehen. verschieben wir", "{why}. dann halt danach, kein ding"], work: ["Da ist {why}. Wir finden einen anderen Termin."] };
export const COACH_AWAY = { ok: ["Hab gesehen, du fehlst bei {n}. Geht klar, aber du nimmst einen Laufplan mit.", "Du bist bei {n} nicht da. In Ordnung. Komm mir bloß fit zurück."], bad: ["Bei {n} willst du fehlen? Ich sag nicht nein, aber begeistert bin ich nicht.", "Urlaub, während wir trainieren. Du fehlst bei {n}. Ich merk mir das."] };
/** Das Spiel kommt überraschend in den Kalender: Für heute oder morgen eingetragen, und alle hatten was anderes im Kopf. */
export const LATE_FIXTURE: Record<string, Partial<Record<"today" | "home" | "away", Talk[]>>> = {
  partner: {
    today: [s("Moment. {opp} ist HEUTE?", ["Ja, heute", "Dann ess ich allein und schau dir zu"], ["Hab’s dir doch gesagt", "Hast du nicht"]), s("Wieso steht {opp} erst jetzt im Kalender, ich hatte für heute Abend gekocht 😅", ["Heb mir was auf", "Mach ich. Vielleicht"], ["Tut mir leid", "Schon gut. Hau sie weg"]), s("Ok heute ist also Spiel. Dann lass ich dich in Ruhe, viel Glück gegen {opp} ❤️", ["Danke dir ❤️", "Meld dich danach"], ["Bleib ruhig dran", "Nix da"])],
    away: [s("Du fährst heute schon los?? Seit wann ist morgen {opp}", ["Hab’s auch gerade erst eingetragen", "Super Kalender. Pack warme Sachen ein"], ["Bin übermorgen wieder da", "Ich zähl mit"]), s("Morgen {opp} auswärts, seh ich grad. Dann nehm ich mir heute Abend selbst was vor", ["Mach das", "Eis und eine Serie ohne dich"], ["Was denn", "Geheim"]), s("Ach, ihr müsst zu {opp}? Und ich hab für zwei eingekauft", ["Frier’s ein", "Oder ich ess für zwei"], ["Bin bald zurück", "Will ich hoffen"])],
    home: [s("Morgen ist {opp}? Dann früh ins Bett heute, keine Diskussion", ["Jawohl", "Gut erzogen"], ["Halb elf?", "Zehn"]), s("Seh gerade, morgen ist Spiel. Brauchst du noch was oder soll ich dich einfach in Ruhe lassen", ["Einfach da sein reicht", "Kann ich"], ["Nudeln wären gut", "Hab ich mir gedacht"])],
  },
  parent: { today: [s("Heute spielst du? Das hat mir niemand gesagt! Ich mach gleich den Fernseher an.", ["Hab’s dir gerade gesagt", "Fünf Minuten vorher zählt nicht."], ["Viel Spaß beim Schauen", "Daumen sind gedrückt."])], away: [s("Morgen schon bei {opp}? Dann bist du ja heute unterwegs. Pass auf dich auf.", ["Mach ich", "Und schreib, wenn du da bist."], ["Ist nicht weit", "Trotzdem."])], home: [s("Morgen gegen {opp}, lese ich gerade. Dann ruf ich heute nicht mehr an.", ["Kannst du ruhig", "Nein nein, ruh dich aus."], ["Danke dir", "Schlaf gut."])] },
  near: { today: [s("bro heute ist {opp}?? sag das doch", ["sag ich doch grade", "ok bin auf der couch, los"], ["hab’s selbst fast verpeilt", "stark. profi"])], away: [s("ihr müsst morgen zu {opp}? hab ich gar nicht mitbekommen", ["ich auch erst eben", "na dann gute reise"], ["bin schon am packen", "nimm snacks mit"])], home: [s("ach morgen ist {opp}. gut zu wissen, dann lass ich dich heute", ["ehrenmann", "weiß ich"], ["danach zocken", "deal"])] },
  coach: {
    today: [s("Heute gegen {opp}. Treffpunkt wie immer, Handy aus.", ["Bin da", "Gut."], ["Spiel ich?", "Siehst du auf der Tafel."]), s("Spieltag. {opp} läuft hoch an, erster Kontakt muss sitzen.", ["Verstanden", "Dann zeig’s."], ["Alles klar, Trainer", "Bis gleich."])],
    away: [s("Morgen {opp}. Abfahrt heute nach dem Training, pünktlich.", ["Bin pünktlich", "Bus wartet nicht."], ["Alles gepackt", "Sehr gut."]), s("Bus zu {opp} geht heute Mittag. Wer zu spät kommt, fährt Zug.", ["Ich sitz vorne", "Hinten ist eh laut."], ["Bin schon da", "Glaub ich erst, wenn ich dich seh."])],
    home: [s("Morgen gegen {opp}. Heute Abschlusstraining, danach Beine hoch.", ["Mach ich", "Gut."], ["Darf ich noch Freistöße machen?", "Zehn. Nicht elf."]), s("Morgen {opp}. Kurz und knackig heute, ich will dich frisch sehen.", ["Bin frisch", "Morgen auch noch, bitte."], ["Passt", "Bis nachher."])],
  },
};
/** Viertelfinale, Halbfinale, Finale: Da redet keiner über Wäsche. {round} heißt so wie eingetragen. */
export const BIGTALK: Record<"partner" | "parent" | "sibling" | "friend" | "family" | "mate", { day: Talk[]; eve: Talk[] }> = {
  partner: {
    day: [s("{round}. Ich kann seit sechs nicht mehr schlafen und ich spiel nicht mal mit", ["Leg dich nochmal hin", "Geht nicht. Bauchkribbeln"], ["Wenigstens einer von uns ist nervös", "Lüg nicht"]), s("Egal wie das {round} heute ausgeht, ich steh danach da wo ich immer steh ❤️", ["Das hilft wirklich ❤️", "Und jetzt los"], ["Aber wir gewinnen", "Ja. Aber falls nicht"]), s("Ich hab heute das Glücksshirt an. Das ungewaschene. Fürs {round} tu ich alles", ["Danke für dein Opfer", "Du hast keine Ahnung"], ["Halt Abstand zu den anderen", "Machen die schon von selbst"]), s("{round}!!! So, mehr Druck mach ich dir nicht", ["Haha danke", "Gerne"], ["Das war genug", "Hab noch drei Nachrichten gelöscht"])],
    eve: [s("Morgen {round}. Bist du nervös? Ehrlich", ["Bisschen", "Gut so. Dann ist es dir wichtig"], ["Kein Stück", "Du hast heute Salz in den Kaffee getan"]), s("Ich sag heute nur einmal {round} und dann reden wir über was anderes", ["Über was denn", "Über den Teppich. Der muss weg"], ["Danke", "Dafür bin ich da"]), s("Die halbe Verwandtschaft will wissen, ob ich Karten fürs {round} hab. Ich geh nicht mehr ran", ["Kluge Entscheidung", "Tante schreibt jetzt Mails"], ["Sag, ich bin schuld", "Hab ich schon"])],
  },
  parent: { day: [s("Heute ist das {round}. Ich hab seit gestern Bauchweh.", ["Ich auch ein bisschen", "Das ist gut. Dann bist du wach."], ["Trink einen Tee", "Den dritten schon."]), s("Das ganze Haus schaut heute dein {round}. Sogar die von oben.", ["Grüß alle", "Mache ich, mein Schatz."], ["Dann muss ich ja liefern", "Du musst gar nichts. Aber schön wär’s."])], eve: [s("Morgen das {round}. Egal was passiert, wir sind stolz. So, das war’s schon.", ["Danke. Das tut gut", "Schlaf gut."], ["Nicht jetzt schon weinen", "Zu spät."])] },
  sibling: { day: [s("{round} alter. ich hab der ganzen arbeit gesagt wir sind verwandt", ["jetzt auf einmal", "ab {round} schon"], ["blamier ich dich halt", "wag es"])], eve: [s("morgen {round}. ich schlaf heute für dich mit", ["bitte mach das", "bin schon dabei zzz"], ["bin tiefenentspannt", "du tippst mit zitternden fingern"])] },
  friend: { day: [s("{round}! Wir sind zu elft in der Kneipe und haben genau ein Trikot", ["Wer darf es tragen?", "Halbzeitwechsel"], ["Macht Lärm", "Der Wirt hat schon aufgegeben"])], eve: [s("Morgen {round}. Weißt du noch, Hinterhof, zwei Mülltonnen als Tor? Und jetzt das", ["Ich hab damals schon getroffen", "Die Mülltonne, ja"], ["Verrückt, oder", "Hol das Ding"])] },
  family: { day: [s("Heute das {round}! Hier ist alles vorbereitet, sogar die Tröte.", ["Bitte nicht die Tröte", "Doch."], ["Sehr gut", "Viel Glück!"])], eve: [s("Morgen {round}! Wir haben schon den Tisch vor den Fernseher geschoben.", ["Ihr seid die Besten", "Wissen wir."], ["Dann bis morgen", "Alles Gute!"])] },
  mate: { day: [s("{round}. Hast du geschlafen? Ich nicht", ["Drei Stunden", "Zusammen sind das fast sechs"], ["Wie ein Baby", "Hass"])], eve: [s("Morgen {round}. Wenn wir das ziehen, rasier ich mir den Schnurrbart", ["Du hast keinen Schnurrbart", "Eben. Sicherer Einsatz"], ["Deal", "Scheiße, du nimmst das ernst"])] },
};
/** Direkt nach dem Endspiel. */
export const FINALE: Record<"won" | "lost", Record<"partner" | "parent" | "near" | "mate" | "coach", Talk[]>> = {
  won: {
    partner: [s("ICH HEUL. Hier heulen alle. Ihr habt das wirklich geholt 😭❤️", ["Komm runter zu mir", "Bin schon über die Absperrung"], ["Ich kann’s nicht glauben", "Ich hab’s dir gesagt. Ich hab’s allen gesagt"]), s("Du mit dem Ding in der Hand. Ich hab 200 Fotos und auf keinem sieht man was, weil ich so gezittert hab", ["Behalt alle", "Natürlich"], ["Wo bist du??", "Da wo es am lautesten ist"])],
    parent: [s("Mein Kind hat einen Pokal gewonnen. Ich sag das jetzt einfach jedem.", ["Sag’s jedem ❤️", "Der Postbote weiß es schon."], ["Ohne euch wär ich nicht hier", "Jetzt weine ich schon wieder."])],
    near: [s("IHR HABT DAS DING. ich schrei seit zehn minuten, nachbar klopft", ["Schrei weiter", "MACH ICH"], ["Hast du alles gesehen?", "dreimal. in zeitlupe"])],
    mate: [s("Wo ist der Pokal, ich hatte ihn doch gerade noch", ["Der steht unter der Dusche", "Gut. Da ist er sicher"], ["Du hast ihn im Arm", "Ah. Stimmt"])],
    coach: [s("Das nimmt euch keiner mehr. Heute sag ich nichts zum Schlafengehen.", ["Danke, Trainer", "Dank dir selbst. Morgen dann."], ["Haben Sie geweint?", "Nein. Regen."])],
  },
  lost: {
    partner: [s("Ich steh am Ausgang. Lass dir Zeit, ich geh nicht weg ❤️", ["Bin gleich da", "Ok"], ["Brauch noch kurz", "So lang du willst"])],
    parent: [s("Ach, mein Schatz. Wir sind trotzdem so stolz. Ruf an oder ruf nicht an, wie du magst.", ["Morgen, ja?", "Morgen."], ["Danke", "Immer."])],
    near: [s("sag nix. ich ruf morgen an und wir reden über alles außer fußball", ["Bitte ja", "dann hol dir pizza und geh ran"], ["Gib mir zwei Tage", "ok. dann übermorgen"])],
    mate: [s("Sitz immer noch in der Kabine. Ein Finale verlieren ist das Dümmste, was es gibt", ["Wir stehen da wieder", "Ja. Nächstes Jahr"], ["Bleib nicht so lang", "Fünf Minuten noch"])],
    coach: [s("Tut weh, soll es auch. In ein paar Tagen reden wir. Kopf hoch.", ["Wir kommen wieder", "Das will ich hören. Nicht heute."], ["War mehr drin", "War es. Schlaf jetzt."])],
  },
};
