import type { Talk } from "./smalltalk.ts";
/** Nachrichten von Leuten, die nicht am Ort des Vereins wohnen. {home} ist ihr Wohnort. Keine erfundene gemeinsame Vergangenheit. */
const s = (t: string, a: [string, string], b: [string, string], plan?: Talk["plan"]): Talk => ({ t, a, b, plan });
export const FARTALK: Record<"partner" | "parent" | "sibling" | "friend" | "family", Talk[]> = {
  partner: [
    s("Ich hab gerade nach Verbindungen zu dir geschaut. Nur so", ["Buch einfach", "Sag das nicht zweimal"], ["Und?", "Drei gute und eine um fünf Uhr früh"], "trip"),
    s("Videoanruf später? Ich will dein Gesicht sehen, nicht deine Tippfehler", ["Um neun", "Ich bin pünktlich. Du?"], ["Meine Tippfehler sind super", "Beweist du gerade"]),
    s("Wie weit bist du eigentlich weg. Nein, sag's nicht", ["Zu weit", "Ich hab gesagt, sag's nicht"], ["Nicht mehr lang", "Das hilft"]),
    s("Erzähl mir deinen Tag. Von vorne, mit allem", ["Aufgestanden, Kaffee", "Welche Tasse"], ["Später am Telefon", "Ich warte drauf"]),
    s("Wann sehen wir uns endlich wieder", ["Bald, versprochen", "Ich schreib's mir auf"], ["Ich schau in den Plan", "Schau schnell"], "trip"),
    s("Liebe Grüße aus {home}. Hier fehlt einer", ["Wer denn 😄", "Rate mal"], ["Mir fehlt auch wer", "Gut ❤️"]),
  ],
  parent: [
    s("Hier in {home} ist es ganz ruhig ohne dich. Fast zu ruhig.", ["Genießt es", "Machen wir. Ein bisschen."], ["Ich komm bald mal", "Sag nur vorher Bescheid, dann kaufe ich ein."]),
    s("Wann hast du mal zwei freie Tage am Stück? Dann koche ich.", ["Ich schau in den Plan", "Schau bald."], ["Erst nach der Saison", "So lange hält sich kein Braten."], "trip"),
    s("Soll ich dir etwas von hier schicken? In so ein Paket passt viel rein.", ["Ja, gerne", "Schon halb gepackt."], ["Brauchst du nicht", "Zu spät, ich war schon bei der Post."]),
    s("Ruf am Wochenende mal mit Bild an. Ich will sehen, ob du isst.", ["Mach ich", "Und bitte nicht wieder nur die Zimmerdecke filmen."], ["Ich esse gut", "Das will ich sehen."]),
    s("Ich habe nachgesehen, wie lange man von {home} zu dir fährt. Das ist ja eine Weltreise.", ["Nimm den Flieger", "Da muss ich mich erst mal hinsetzen."], ["Ich komm lieber zu euch", "Das wollte ich hören."]),
    s("Beim Einkaufen hat mich wieder jemand auf dich angesprochen.", ["Was hast du gesagt", "Dass du öfter anrufen könntest."], ["Liebe Grüße zurück", "Habe ich ausgerichtet."]),
    s("Wie ist das Wetter bei dir? Hier in {home} ziehe ich gerade die Jacke wieder an.", ["Bei mir geht's", "Nimm trotzdem eine mit."], ["Ähnlich", "Dann haben wir ja was gemeinsam."]),
    s("Ich gucke jetzt immer auch den Wetterbericht für deine Stadt. Nur damit du es weißt.", ["Und, wie wird's?", "Regen am Donnerstag. Schirm!"], ["Das ist lieb", "Das ist Gewohnheit."]),
  ],
  sibling: [
    s("in {home} nix neues. du fehlst nicht mal. bisschen", ["du mir auch. bisschen", "ok kitsch ende"], ["lüg nicht", "ok doch"]),
    s("wann bist du mal wieder in {home}. ich brauch wen der zahlt", ["bald", "definiere bald"], ["wenn du kochst", "dann wohl nie"], "trip"),
    s("was kostet nochmal der weg zu dir. frage für mich", ["buch, ich zahl", "SCREENSHOT"], ["zu viel", "geizig UND weit weg. stark"]),
    s("lass mal videocall machen. ich will deine bude sehen und lästern", ["heute abend", "räum vorher auf"], ["nein", "also ist es unordentlich"]),
    s("hier redet schon wieder jeder über dich. ich tu so als kenn ich dich nicht", ["richtig so", "bringt nix. wir haben die gleiche nase"], ["was sagen sie", "erstaunlich nette sachen. langweilig"]),
    s("schick mal foto wie es bei dir gerade aussieht. hier ist alles grau", ["hier auch", "ok dann gleichstand"], ["sonne pur", "blockiert"]),
  ],
  friend: [
    s("Wann bist du das nächste Mal in {home}? Dann trommel ich alle zusammen", ["Sobald ich frei hab", "Sag zwei Tage vorher Bescheid"], ["Schwierig gerade", "Ich frag in einem Monat nochmal"], "trip"),
    s("Ich komm dich irgendwann besuchen. Hab schon nach Flügen geschaut und den Laptop wieder zugemacht", ["Ich zahl den Flug", "Laptop ist wieder offen"], ["Couch ist frei", "Merk ich mir"]),
    s("Döner kostet hier jetzt fast zehn Euro. Du bist genau rechtzeitig weg", ["ZEHN?", "Mit Käse elf"], ["Hier ist er schlimmer", "Will ich gar nicht wissen"]),
    s("{home} steht noch, wollt ich nur mal durchgeben", ["Sehr beruhigend", "Gern. Nächster Lagebericht folgt"], ["Und du?", "Ich auch. Halbwegs"]),
    s("Wir schauen eure Spiele hier jetzt immer zusammen. Fehlst eigentlich nur du", ["Ich bin doch im Bild", "Zu klein"], ["Grüß alle", "Mach ich"]),
    s("Lass die Tage mal telefonieren, Tippen ist doch nix", ["Morgen Abend", "Ich nagel dich drauf fest"], ["Ich ruf dich an", "Sagen sie alle"]),
    s("Bahn steht mal wieder. Und bei dir so?", ["Training", "Tausch sofort"], ["Stau", "Ok, überall das Gleiche"]),
    s("Wie sagt man bei euch eigentlich zu Feierabend", ["Regeneration", "Du Glückspilz"], ["Gibt's hier nicht", "Dann komm zurück nach {home}"]),
  ],
  family: [
    s("Liebe Grüße aus {home}! Hier ist alles gut.", ["Grüße zurück!", "Richte ich allen aus."], ["Schön zu hören", "Und bei dir hoffentlich auch."]),
    s("Wenn du das nächste Mal hier bist, essen wir alle zusammen, ja?", ["Unbedingt", "Dann such dir schon mal was aus."], ["Kann dauern", "Der Tisch läuft nicht weg."], "trip"),
    s("Wir haben ein Zeitungsfoto von dir an den Kühlschrank gehängt.", ["Hoffentlich ein gutes", "Du schaust ein bisschen streng."], ["Oh nein", "Oh doch."]),
    s("Lebst du dich gut ein da, wo du bist? Wir reden oft drüber.", ["Ja, passt", "Das hören wir gern."], ["Manchmal fehlt mir {home}", "{home} läuft nicht weg."]),
  ],
};
/** Wer weiter weg wohnt, kann heute nicht mehr kommen. */
export const NOTTODAY: Record<string, string[]> = { partner: ["Heute schaff ich's nicht mehr zu dir, ich bin in {home}. {when}?", "Wenn das so einfach wär. Ich sitz in {home} 😩 {when}?"], parent: ["Heute schaffe ich es nicht mehr, ich bin doch in {home}. {when} vielleicht?"], near: ["heute wird nix, ich sitz in {home} 😂 {when}?", "bis ich da bin ist morgen. {when}?", "ich wohn in {home}, schon vergessen? {when} kann ich da sein"] };
export const COMING: Record<string, string[]> = { partner: ["Ja! Ich buch mir gleich was zu dir ❤️", "Endlich. Ich pack schon im Kopf"], parent: ["Wie schön. Dann schaue ich gleich nach einer Verbindung.", "Da freue ich mich. Ich bringe etwas von zu Hause mit."], near: ["ok bin dabei, ich guck nach verbindungen", "stark, dann seh ich mal deine stadt", "deal. holst du mich dann vom bahnhof ab"] };
export const VISIT: Record<string, string[]> = { partner: ["Oh ja, ab nach Hause. Alle freuen sich", "Endlich mal wieder {home}. Ich pack gleich"], parent: ["Wirklich? Das ist die schönste Nachricht der Woche.", "Wie schön! Ich kaufe gleich ein."], near: ["ENDLICH. ich sag allen bescheid", "du in {home}, das wird gut"] };
/** Sätze, die nur stimmen, wenn man am selben Ort wohnt. */
const HERE = /\bkomm(t|st|e)? (einfach |doch |mal |morgen |später |gleich |dann |sofort )*(heim|her|runter|vorbei)\b|vorbeikomm|bin (gleich da|unterwegs)$|hol(st|e) du mich ab|losziehen|umzugshelfer|kopfhörer mit|ich bin im stadion/i;
const HOUSEHOLD = /\b(heim|heimweg|couch|küche|kühlschrank|bett|decke|wanne|licht|socken|wecker|nachbarn?|schlaf|schläfst|schnarch\w*|regal|müll|müsli|shirts?|trainingsshirts|schublade|ladekabel|lasagne|curry|suppe|risotto|einkaufst|eis|serie|abos|supermarkt|packungen|aufgehoben|mitbringen|mitbringst|brot|pizza|sofa|spielerausgang|warten|zu hause|gekühlt|fenster|tee|lichterkette|regnet's|paket|kerze|kopfhörer|nachtisch|kuchen|ohne dich|heute da|heute abend|heut|gibt's (pfannkuchen|gnocchi|tacos)|ofengemüse|ohne handy|winkst|kauf zwei|gewischt|waschmaschine|rausgehen|in die tasche|teppich|salz|komm morgen mit|steh danach|dann koch)\b/i;
export const fitsFar = (t: Pick<Talk, "t" | "a" | "b" | "plan"> | string, partner = false) => { const x = typeof t === "string" ? [t] : [t.t, ...t.a, ...t.b]; return (typeof t === "string" || !t.plan || t.plan === "trip" || (t.plan === "zuhause" && !partner)) && !x.some((y) => HERE.test(y) || (partner && HOUSEHOLD.test(y))); };
