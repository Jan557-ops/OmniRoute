import { diffDays, weekday } from "../../shared/dates.ts";
import { hash, Rng } from "../engine/rng.ts";
/** Das Internet im Spiel: ausschließlich erfundene Parodie-Seiten. Preise werden hier berechnet, damit Anzeige und Buchung nie auseinanderlaufen. */
export type SiteKind = "suche" | "air" | "vergleich" | "stay" | "ride" | "auto" | "immo" | "shop";
export interface Site { id: string; name: string; url: string; kind: SiteKind; group: string; slogan: string; about: string; look: [bg: string, card: string, ink: string, soft: string, line: string, acc: string, on: string]; stars: [who: string, n: number, text: string][] }
const S = (id: string, name: string, kind: SiteKind, group: string, slogan: string, about: string, look: string, ...stars: [string, number, string][]): Site => ({ id, name, url: `www.${name.toLowerCase().replaceAll("ö", "oe").replaceAll("ä", "ae").replace(/ & /g, "-und-").replace(/\s/g, "-")}.fc`, kind, group, slogan, about, look: look.split(" ") as Site["look"], stars });
export const SITES: Site[] = [
  S("hardjet", "HardJet", "air", "Flüge", "Fliegen muss wehtun.", "Billig hin, billig zurück. Alles andere kostet extra.", "#17150f #242118 #fff8dc #cfc6a4 #4a442f #ffd21f #17150f", ["Bernd aus Reihe 34", 2, "Reihe 34 gab es nicht. Ich stand."], ["Sabine", 3, "Für 40 Euro nach Rom. Mein Rücken ist noch dort."], ["Uwe K.", 1, "Habe fürs Ausatmen bezahlt."]),
  S("lifthansa", "Lifthansa", "air", "Flüge", "Nach oben geht’s immer.", "Pünktlich wie ein Aufzug. Also meistens.", "#eef3f5 #ffffff #10293b #526878 #c9d6dd #0f4c5c #ffffff", ["Dr. Hollerbach", 5, "Der Tomatensaft hatte Zimmertemperatur. So muss das."], ["Marlene", 4, "Musik im Flugzeug war die gleiche wie im Aufzug."], ["Jens", 3, "Wir hielten kurz im dritten Stock."]),
  S("emiratlos", "Emiratlos", "air", "Flüge", "So viel Luxus, da ist man ratlos.", "Fernflüge mit Dusche, Bar und sehr viel Gold.", "#2a1016 #3a1820 #fbeedd #d3b7a6 #5d303a #dcb26a #2a1016", ["Familie Behrens", 5, "Unser Sohn will jetzt nicht mehr nach Hause."], ["Torsten", 5, "Habe im Flugzeug geduscht. Wusste nicht, wohin mit mir."], ["Ilse", 4, "Zu viele Kissen. Man sieht den Nachbarn nicht."]),
  S("privatjetzt", "PrivatJetzt", "air", "Flüge", "Warten ist was für andere.", "Ganzer Jet nur für euch. Preis pro Flugzeug, nicht pro Kopf.", "#0c0d10 #17191e #f3f5f7 #a7aeb8 #30343c #b9f04b #10140a", ["Ein Spieler", 5, "Pilot wusste, wie ich heiße. Ich wusste nicht, wie er heißt. Peinlich."], ["Berater M.", 5, "Setze ich ab."], ["Greta", 1, "Schämt euch."]),
  S("ryanaeh", "Ryanäh", "air", "Flüge", "Äh, doch, wir fliegen.", "Landet in der Nähe der Stadt. Nähe ist Ansichtssache.", "#e9effb #ffffff #0c1c44 #52608a #c3cfec #14328a #ffd84a", ["Mandy", 2, "Gebucht war Paris. Paris war zwei Busse entfernt."], ["Olaf", 3, "Beim Landen Applaus vom Band. Ich war gerührt."], ["Dagmar", 1, "Bordkarte vergessen. Kostete mehr als mein erstes Auto."]),
  S("eurowinzig", "Eurowinzig", "air", "Flüge", "Klein, aber fliegt.", "Kurze Strecken, kleine Flieger, winzige Kekse.", "#f6edf5 #ffffff #351632 #7c5a78 #e6cfe3 #8d1d6e #ffffff", ["Peer", 4, "Der Keks war so klein, ich habe ihn aus Versehen eingeatmet."], ["Yvonne", 4, "Alle sehr nett. Alle sehr nah."], ["Karsten, 1,96 m", 2, "Meine Knie sind einzeln geflogen."]),
  S("condorsch", "Condorsch", "air", "Flüge", "Ab in die Sonne, der Rest ist egal.", "Ferienflieger mit Streifen, Sangria-Laune und Kinderchor.", "#fdf6df #ffffff #3a2a06 #7d6a3b #efdfae #a35c00 #ffffff", ["Familie Krause", 5, "Die Kinder haben gesungen. Alle. Vier Stunden."], ["Gudrun", 4, "Schon im Flieger braun geworden. Es war Kakao."], ["Sven", 3, "Streifen, so weit das Auge reicht."]),
  S("singerpur", "Singerpur Airlines", "air", "Flüge", "Hier singt der Pilot noch selbst.", "Fernflüge mit Livemusik und den besten Nudeln über den Wolken.", "#0f1a33 #182646 #f4eedd #b6bbcb #34456b #e3b95f #131c33", ["Annegret", 5, "Durchsage in drei Strophen. Refrain war die Flughöhe."], ["Bao", 5, "Die Nudeln. Ich fliege nur noch wegen der Nudeln."], ["Lutz", 3, "Neben mir ein Bariton. Elf Stunden."]),
  S("flugwurst", "FlugWurst", "vergleich", "Flüge", "Uns ist wurst, womit du fliegst.", "Alle Airlines auf einen Blick, der Günstigste zuerst.", "#fff4e8 #ffffff #35190f #7d5b4c #ecd3bf #b8321f #ffffff", ["Kalle", 5, "Drei Euro gespart, zwei Stunden gesucht."], ["Mina", 4, "Warum ist da eine Wurst."]),
  S("buchding", "Buchding", "stay", "Unterkunft", "Zimmer mit fast allem.", "Hotels für jede Reise. Nur noch 1 Zimmer frei, seit 2019.", "#eef0fb #ffffff #1b1a3a #5b5b82 #cfd1ee #3a2bc4 #ffffff", ["Petra", 3, "Meerblick stimmt, wenn man sich weit genug rauslehnt."], ["Ömer", 5, "Frühstück bis elf. Mehr brauche ich nicht im Leben."], ["Gast 4471", 2, "17 andere Leute schauten sich angeblich mein Bett an."]),
  S("luftbude", "Luftbude", "stay", "Unterkunft", "Wohnen bei Leuten, die gerade weg sind.", "Ganze Häuser und seltsame Zimmer von echten Gastgebern.", "#fdf3ee #ffffff #3b211b #826259 #efd3c8 #a8412f #ffffff", ["Lena", 5, "Der Kater war der beste Gastgeber."], ["Pascal", 4, "Reinigungsgebühr höher als die Miete, aber sauber."], ["Heike", 3, "Opa Toni war doch da."]),
  S("trivialgo", "Trivialgo", "stay", "Unterkunft", "Hotel? Trivial.", "Die Unterkünfte, die sonst keiner zeigt. Manchmal aus gutem Grund.", "#e9f3f7 #ffffff #0c2b36 #4d6b77 #c1dbe5 #a83a1c #ffffff", ["Frederik", 5, "Baumhaus gebucht, Baum bekommen. Haus war auch dabei."], ["Swetlana", 4, "Der Mann aus der Werbung war nicht da."], ["Ingo", 3, "Kapselhotel. Ich bin jetzt eine Tablette."]),
  S("sechst", "Sechst", "ride", "Unterwegs", "Mietwagen. Der fünfte war schon weg.", "Leihwagen für deine Reise. Tank voll, Aschenbecher auch.", "#15171b #20242a #f4f5f6 #aab1ba #373d46 #ff8a2b #1a0f05", ["Rolf", 4, "Kleinwagen gebucht, Cabrio bekommen. Es regnete."], ["Aylin", 3, "Sie haben den Kratzer gefunden. Er war von 2008."]),
  S("hertzlich", "Hertzlich", "ride", "Unterwegs", "Wir vermieten mit Gefühl.", "Leihwagen mit Umarmung am Schalter. Wer nicht will, bekommt Handschlag.", "#fff6d6 #ffffff #2b2206 #75683a #ecdca2 #2b2206 #ffdf55", ["Birte", 5, "Der Mann am Schalter hat beim Abschied gewunken. Lange."], ["Cem", 4, "Wohnmobil gemietet. Jetzt will ich keine Wohnung mehr."]),
  S("mobileh", "mobil.eh", "auto", "Autos", "Gebraucht? Eh.", "Privatverkäufe mit Charakter. Verhandeln erwünscht.", "#eaf2ec #ffffff #14291c #55705f #c6d8cb #1c6b3b #ffffff", ["Kevin", 4, "Habe gefragt, was letzte Preis. Er hat aufgelegt."], ["Dieter", 5, "Nichtraucherauto. Der Verkäufer hat dabei geraucht."]),
  S("autoscheuch", "AutoScheuch24", "auto", "Autos", "Wir scheuchen dir den Richtigen auf.", "Gebrauchtwagen vom Händler. Fast alle fahren.", "#fff8d9 #ffffff #2a2508 #716a3c #e7dca4 #2a2508 #ffe34d", ["Jutta", 3, "Der Wagen kam. Von allein. Bergab."], ["Marc", 5, "TÜV neu, Radio alt, alles gut."]),
  S("vollgas", "Autohaus Vollgas", "auto", "Autos", "Riecht neu. Kostet neu.", "Neuwagen direkt vom Hof, inklusive Handschlag.", "#e9eef6 #ffffff #131d31 #56627b #c5cfe0 #1f4ea8 #ffffff", ["Familie Rau", 5, "Es gab Sekt. Alkoholfrei, wegen der Probefahrt."], ["Nadja", 4, "Fußmatten waren angeblich ein Geschenk."]),
  S("protz", "Protz & Söhne", "auto", "Autos", "Leise ist was für Fahrräder.", "Sportwagen und Klassiker. Bitte nichts anfassen.", "#120f12 #1e191e #f7f1ea #b7a9a4 #3d343a #d8a657 #17100a", ["Anonym", 5, "Meine Nachbarn grüßen nicht mehr. Herrlich."], ["V. Protz", 5, "Bester Laden der Welt. (Ich bin der Inhaber.)"]),
  S("stromer", "Stromer & Stecker", "auto", "Autos", "Leise fährt, wer lädt.", "Alles mit Kabel. Der Rasierer im Handschuhfach auch.", "#e4f6ee #ffffff #08291c #4a6d5e #b8dfcd #0b6b4f #ffffff", ["Elke", 5, "Endlich ein Auto, das leiser ist als mein Mann."], ["Robin", 3, "Kabel zu kurz für den dritten Stock."]),
  S("lustwagen", "Tante Rosis Garage", "auto", "Autos", "Früher war mehr Chrom.", "Klassiker, Cabrios und Kuriositäten. Kuchen gibt es auch.", "#f9ece6 #ffffff #3a1810 #855c50 #ecccc0 #9a2f1f #ffffff", ["Heiner", 5, "Kam wegen der Zündkerze, blieb wegen dem Käsekuchen."], ["Mona", 5, "Rosi verkauft nur an Leute, die sie mag. Ich durfte."]),
  S("immowelpe", "ImmoWelpe", "immo", "Immobilien", "Treue Objekte suchen ein Zuhause.", "Wohnungen und Häuser in der Nähe. Alle stubenrein.", "#fbf5ea #ffffff #33260f #7a694b #e6d9bd #8a5a12 #ffffff", ["Tanja", 4, "Süßes Logo. Deswegen habe ich gekauft."], ["Holger", 3, "Das Haus hat nicht gebellt, aber die Rohre."]),
  S("wgbesucht", "WG-Besucht", "immo", "Immobilien", "Zimmer frei. Nerven nicht.", "Kleine Wohnungen zum Mieten, auch ohne Putzplan.", "#e8f5f3 #ffffff #0f2b28 #4f6d69 #bfdcd7 #0f766e #ffffff", ["Finn", 2, "Casting mit 80 Leuten. Ich musste singen."], ["Jule", 4, "Endlich eine Küche ohne Zettel."]),
  S("bengel", "Bengel & Völlers", "immo", "Immobilien", "Wer nach dem Preis fragt, darf trotzdem schauen.", "Villen, Penthouses und Auffahrten, auf denen man sich verläuft.", "#f1efeb #ffffff #1f1d1a #6a655d #d7d1c6 #7b1e22 #ffffff", ["C. von A.", 5, "Der Makler trug Handschuhe. Beim Telefonieren."], ["Mehmet", 4, "Das Gästehaus hat ein Gästehaus."]),
  S("casablank", "CasaBlank", "immo", "Immobilien", "Ferienhäuser. Danach bist du blank.", "Häuser im Ausland. Wer eins hat, schläft auf Reisen umsonst.", "#e6f4fa #ffffff #0e2a38 #4e6b7a #bcdbe8 #a63d14 #ffffff", ["Gisela", 5, "Meerblick! Und eine Ziege, die nicht im Prospekt stand."], ["Ralf", 4, "Bin jetzt braun und pleite."]),
  S("immoschaut", "ImmoSchaut24", "immo", "Immobilien", "Nur mal schauen.", "Häuser für Menschen, die sonntags fremde Küchen ansehen.", "#eaf0ea #ffffff #17261a #57695a #c9d6ca #24613a #ffffff", ["Ehepaar Wimmer", 4, "41 Besichtigungen. Wir wollen gar nicht umziehen."], ["Dilan", 5, "Makler pünktlich, Haus krumm, gekauft."]),
  S("amazonien", "Amazonien", "shop", "Shoppen", "Kommt morgen. Oder übermorgen.", "Von allem etwas, auch als Geschenk verpackt.", "#eef3e8 #ffffff #1c2a12 #5f6f53 #cddabf #3f6b12 #ffffff", ["Karin", 4, "Karton so groß wie ein Kühlschrank. Drin war ein Ladekabel."], ["Timo", 5, "Paket beim Nachbarn. Nachbar jetzt mein bester Freund."]),
  S("karat", "Karat & Kitsch", "shop", "Shoppen", "Glänzt. Mehr muss es nicht.", "Uhren, Schmuck und Dinge, die keiner braucht.", "#1b1424 #281e35 #f6effb #bcaacb #453656 #e0b04f #1b1206", ["Lorenzo", 5, "Uhr geht vor. Aber wie sie das tut."], ["Britta", 4, "Er hat geweint. Ich auch, wegen der Rechnung."]),
  S("zalandnein", "ZalandNein", "shop", "Shoppen", "Passt nicht? Doch.", "Mode, Schuhe und 14 Tage Zeit, es zu bereuen.", "#fdeee6 #ffffff #33170b #80594a #f0d0c0 #b4400f #ffffff", ["Jacqueline", 5, "Drei Größen bestellt. Alle behalten. Man weiß nie."], ["Horst", 2, "Bin im Pullover stecken geblieben. Tippe mit der Nase."]),
  S("marktschreier", "Media Marktschreier", "shop", "Shoppen", "LAUT IST DAS NEUE GÜNSTIG!", "Technik zum Anfassen. Wir rufen den Preis quer durch den Laden.", "#1a0f10 #281719 #fff3f0 #cdb0ab #4b2c2f #ff5a45 #210a07", ["Ralf-Peter", 4, "Der Verkäufer hat mich angebrüllt. Aber mit Rabatt."], ["Tamara", 3, "Suche immer noch den Ausgang."]),
  S("ikeha", "Ikehaha", "shop", "Shoppen", "Wohnst du schon oder schraubst du noch?", "Möbel mit Umlauten. Eine Schraube bleibt immer übrig.", "#e5eefa #ffffff #0b2347 #4d6386 #bccfe9 #0f4aa0 #ffe04a", ["Lasse", 4, "Das Regal steht. Es ist eigentlich ein Bett."], ["Marion", 5, "Wollte Teelichter. Habe jetzt eine Küche."]),
  S("tierischgut", "Tierisch & Gut", "shop", "Shoppen", "Für alle mit und ohne Fell.", "Alles fürs Tier und für Leute, die gern Garten hätten.", "#eff4e2 #ffffff #232c0c #65704a #d5dfb6 #56700f #ffffff", ["Waltraud", 5, "Mein Dackel hat jetzt mehr Mäntel als ich."], ["Nick", 4, "Kratzbaum bestellt. Habe keine Katze. Gemütlich."]),
];
export const siteOf = (id: string | null | undefined) => SITES.find((s) => s.id === id);

/* ───────── Reiseziele ───────── */
export type Ground = "strand" | "stadt" | "berg";
export interface Dest { id: string; name: string; land: string; lat: number; lon: number; kind: Ground; lux: number; text: string; home?: number }
const D = (id: string, name: string, land: string, lat: number, lon: number, kind: Ground, lux: number, text: string, home?: number): Dest => ({ id, name, land, lat, lon, kind, lux, text, home });
export const DESTS: Dest[] = [
  D("mallorca", "Mallorca", "Spanien", 39.55, 2.74, "strand", 1.1, "Buchten, Berge und überraschend viele Bekannte.", 1.15), D("ibiza", "Ibiza", "Spanien", 38.87, 1.37, "strand", 1.5, "Tagsüber still, nachts eher nicht.", 1.6),
  D("barcelona", "Barcelona", "Spanien", 41.3, 2.08, "stadt", 1.1, "Tapas, Strand und eine Kirche, die nie fertig wird."), D("teneriffa", "Teneriffa", "Spanien", 28.04, -16.57, "strand", 0.9, "Sonne im Januar. Mehr Argumente braucht es nicht.", 0.8),
  D("lissabon", "Lissabon", "Portugal", 38.77, -9.13, "stadt", 0.95, "Es geht immer bergauf. Auch zurück.", 0.95), D("rom", "Rom", "Italien", 41.8, 12.25, "stadt", 1.1, "Erst Kolosseum, dann drei Teller Pasta."),
  D("mailand", "Mailand", "Italien", 45.63, 8.72, "stadt", 1.2, "Alle sind besser angezogen als du."), D("kreta", "Kreta", "Griechenland", 35.34, 25.18, "strand", 0.85, "Man isst, bis jemand noch etwas hinstellt.", 0.75),
  D("santorin", "Santorin", "Griechenland", 36.4, 25.48, "strand", 1.6, "Weiße Häuser, blaue Dächer, tausend Fotos."), D("istanbul", "Istanbul", "Türkei", 41.26, 28.74, "stadt", 0.85, "Zwei Kontinente und mindestens fünf Frühstücke."),
  D("paris", "Paris", "Frankreich", 49.01, 2.55, "stadt", 1.35, "Der Turm ist wirklich so groß."), D("london", "London", "England", 51.47, -0.45, "stadt", 1.4, "Regen, Musicals und Pommes mit Essig."),
  D("amsterdam", "Amsterdam", "Niederlande", 52.31, 4.77, "stadt", 1.2, "Vorsicht, Fahrräder. Von überall."), D("berlin", "Berlin", "Deutschland", 52.36, 13.5, "stadt", 0.95, "Niemand schaut dich an. Das ist ein Kompliment."),
  D("wien", "Wien", "Österreich", 48.11, 16.57, "stadt", 1, "Schnitzel größer als der Teller."), D("tirol", "Tirol", "Österreich", 47.26, 11.34, "berg", 1.15, "Schnee, Hütte, Käse. In dieser Reihenfolge.", 1.1),
  D("zermatt", "Zermatt", "Schweiz", 46.02, 7.75, "berg", 1.9, "Ein Berg wie auf der Schokolade. Preise auch."), D("kopenhagen", "Kopenhagen", "Dänemark", 55.62, 12.65, "stadt", 1.35, "Alles ist schön, sogar die Müllverbrennung."),
  D("island", "Island", "Island", 63.98, -22.61, "berg", 1.5, "Heiße Quellen, kalter Wind, keine Bäume."), D("marrakesch", "Marrakesch", "Marokko", 31.61, -8.04, "stadt", 0.75, "Wer nicht verhandelt, zahlt doppelt."),
  D("dubai", "Dubai", "Emirate", 25.25, 55.36, "stadt", 1.6, "Drinnen Skipiste, draußen 40 Grad.", 1.9), D("malediven", "Malediven", "Malediven", 4.19, 73.53, "strand", 2.4, "Bungalow auf dem Wasser. Nachbarn sind Fische."),
  D("phuket", "Phuket", "Thailand", 8.11, 98.31, "strand", 0.75, "Traumstrand und Nudeln für zwei Euro."), D("bali", "Bali", "Indonesien", -8.75, 115.17, "strand", 0.8, "Reisfelder, Wellen, freche Affen.", 0.7),
  D("tokio", "Tokio", "Japan", 35.55, 139.78, "stadt", 1.3, "Die Toilette spricht mit dir. Sie meint es gut."), D("newyork", "New York", "USA", 40.64, -73.78, "stadt", 1.7, "Laut, teuer, großartig."),
  D("miami", "Miami", "USA", 25.79, -80.29, "strand", 1.6, "Klimaanlage auf Anschlag, Sonnenbrille auch.", 1.8), D("lasvegas", "Las Vegas", "USA", 36.08, -115.15, "stadt", 1.2, "Ein Eiffelturm, eine Pyramide, keine Uhren."),
  D("rio", "Rio de Janeiro", "Brasilien", -22.81, -43.25, "strand", 0.9, "Am Strand kickt jeder besser als dein Rechtsverteidiger."), D("kapstadt", "Kapstadt", "Südafrika", -33.97, 18.6, "strand", 0.9, "Berg, Meer und Pinguine. Ja, Pinguine."),
  D("sevilla", "Sevilla", "Spanien", 37.42, -5.89, "stadt", 0.9, "Orangen an jedem Baum. Bitte nicht probieren, die sind bitter.", 0.85),
  D("valencia", "Valencia", "Spanien", 39.49, -0.48, "strand", 0.85, "Paella, Palmen, ein Fluss aus Gras.", 0.85),
  D("marbella", "Marbella", "Spanien", 36.67, -4.49, "strand", 1.7, "Hier parken Boote besser als anderswo Autos.", 1.75),
  D("grancanaria", "Gran Canaria", "Spanien", 27.93, -15.39, "strand", 0.85, "Dünen wie in der Wüste, nur mit Eisdiele.", 0.8),
  D("porto", "Porto", "Portugal", 41.24, -8.68, "stadt", 0.8, "Brücken, Kacheln und ein Sandwich mit eigener Soße.", 0.75),
  D("algarve", "Algarve", "Portugal", 37.02, -7.97, "strand", 1, "Felsen, Höhlen und Fisch, der heute früh noch Pläne hatte.", 1),
  D("madeira", "Madeira", "Portugal", 32.69, -16.77, "berg", 0.95, "Ewiger Frühling. Die Landung ist eher Herbst.", 0.8),
  D("sardinien", "Sardinien", "Italien", 40.9, 9.52, "strand", 1.45, "Das Wasser sieht bearbeitet aus. Ist es nicht.", 1.4),
  D("sizilien", "Sizilien", "Italien", 37.47, 15.07, "strand", 0.9, "Ein Vulkan raucht, Oma kocht, alles normal.", 0.65),
  D("neapel", "Neapel", "Italien", 40.88, 14.29, "stadt", 0.8, "Pizza für fünf Euro und Hupen gratis."),
  D("venedig", "Venedig", "Italien", 45.5, 12.35, "stadt", 1.55, "Straßen sind hier nass. Das gehört so."),
  D("toskana", "Toskana", "Italien", 43.68, 10.39, "berg", 1.25, "Hügel, Zypressen, noch ein Teller.", 1.35),
  D("comersee", "Comer See", "Italien", 45.98, 9.25, "berg", 1.9, "Villen mit Bootsgarage. Man gewöhnt sich schnell.", 2.1),
  D("nizza", "Nizza", "Frankreich", 43.66, 7.21, "strand", 1.6, "Steine am Strand, Sterne im Restaurant.", 1.7),
  D("monaco", "Monaco", "Monaco", 43.73, 7.42, "stadt", 2.6, "Der Kreisverkehr hier ist teurer als dein Haus.", 3.2),
  D("korfu", "Korfu", "Griechenland", 39.6, 19.91, "strand", 0.85, "Olivenbäume bis zum Meer und Katzen bis zum Abwinken.", 0.75),
  D("mykonos", "Mykonos", "Griechenland", 37.44, 25.35, "strand", 1.9, "Windmühlen, Windböen, Rechnungen im Wind.", 1.8),
  D("athen", "Athen", "Griechenland", 37.94, 23.95, "stadt", 0.85, "Alte Säulen, junge Nächte."),
  D("antalya", "Antalya", "Türkei", 36.9, 30.8, "strand", 0.75, "Buffet mit eigener Postleitzahl.", 0.6),
  D("kappadokien", "Kappadokien", "Türkei", 38.77, 34.53, "berg", 1, "Hundert Ballons am Himmel. Um fünf Uhr früh."),
  D("dubrovnik", "Dubrovnik", "Kroatien", 42.56, 18.27, "strand", 1.2, "Mauern, Meer und sehr viele Treppen.", 1.2),
  D("split", "Split", "Kroatien", 43.54, 16.3, "strand", 0.95, "Ein Palast, in dem Leute Wäsche aufhängen.", 0.9),
  D("prag", "Prag", "Tschechien", 50.1, 14.26, "stadt", 0.8, "Eine Brücke, tausend Türme, warmer Kuchen am Spieß."),
  D("budapest", "Budapest", "Ungarn", 47.44, 19.26, "stadt", 0.75, "Schach im Thermalbad. Mit Badekappe."),
  D("krakau", "Krakau", "Polen", 50.08, 19.78, "stadt", 0.65, "Teigtaschen, Trompeter, Tauben."),
  D("dublin", "Dublin", "Irland", 53.42, -6.27, "stadt", 1.35, "Jeder erzählt dir sein Leben. Es ist immer gut."),
  D("edinburgh", "Edinburgh", "Schottland", 55.95, -3.37, "stadt", 1.25, "Ein Schloss, ein Dudelsack, vier Jahreszeiten vor dem Mittag."),
  D("stockholm", "Stockholm", "Schweden", 59.65, 17.92, "stadt", 1.35, "Vierzehn Inseln und überall Zimtschnecken.", 1.35),
  D("lofoten", "Lofoten", "Norwegen", 68.15, 13.61, "berg", 1.6, "Berge fallen ins Meer. Im Sommer wird es nicht dunkel.", 1.2),
  D("lappland", "Lappland", "Finnland", 67.7, 24.85, "berg", 1.5, "Rentiere, Nordlicht und ein Mann mit Bart."),
  D("stmoritz", "St. Moritz", "Schweiz", 46.53, 9.88, "berg", 2.5, "Pferde rennen auf dem gefrorenen See. Im Pelz schaut man zu.", 2.6),
  D("dolomiten", "Dolomiten", "Italien", 46.46, 11.33, "berg", 1.3, "Abends werden die Berge rosa. Echt jetzt.", 1.3),
  D("chamonix", "Chamonix", "Frankreich", 45.92, 6.87, "berg", 1.45, "Der höchste Berg der Alpen schaut dir beim Frühstück zu."),
  D("sansibar", "Sansibar", "Tansania", -6.22, 39.22, "strand", 0.95, "Gewürze, Delfine und keine Eile.", 0.7),
  D("safari", "Serengeti", "Tansania", -2.46, 34.82, "berg", 1.9, "Der Löwe hat Vorfahrt. Immer."),
  D("kairo", "Kairo", "Ägypten", 30.12, 31.4, "stadt", 0.65, "Pyramiden, direkt hinter dem Schnellrestaurant."),
  D("hurghada", "Hurghada", "Ägypten", 27.18, 33.8, "strand", 0.6, "Schnorcheln, schlafen, schnorcheln.", 0.5),
  D("mauritius", "Mauritius", "Mauritius", -20.43, 57.68, "strand", 1.8, "Ein Wasserfall unter Wasser. Google das.", 1.6),
  D("seychellen", "Seychellen", "Seychellen", -4.67, 55.52, "strand", 2.3, "Schildkröten, die älter sind als dein Verein."),
  D("singapur", "Singapur", "Singapur", 1.36, 103.99, "stadt", 1.5, "So sauber, dass du dich selbst abwischst."),
  D("bangkok", "Bangkok", "Thailand", 13.69, 100.75, "stadt", 0.7, "Drei Millionen Roller und eine Suppe, die dich verändert."),
  D("hongkong", "Hongkong", "China", 22.31, 113.91, "stadt", 1.4, "Hochhäuser, Dampfkörbchen, Rolltreppen ohne Ende."),
  D("seoul", "Seoul", "Südkorea", 37.46, 126.44, "stadt", 1.1, "Grillen am Tisch bis zwei Uhr nachts."),
  D("kyoto", "Kyoto", "Japan", 34.43, 135.24, "stadt", 1.35, "Tausend rote Tore und ein Reh, das sich verbeugt."),
  D("sydney", "Sydney", "Australien", -33.95, 151.18, "strand", 1.45, "Oper, Wellen, Spinnen. Du hast die Wahl.", 1.8),
  D("neuseeland", "Queenstown", "Neuseeland", -45.02, 168.74, "berg", 1.5, "Sieht aus wie im Film. War auch im Film.", 1.4),
  D("losangeles", "Los Angeles", "USA", 33.94, -118.41, "strand", 1.7, "Jeder Kellner hat ein Drehbuch.", 2.2),
  D("sanfrancisco", "San Francisco", "USA", 37.62, -122.38, "stadt", 1.7, "Eine Brücke im Nebel. Sie ist da, versprochen."),
  D("chicago", "Chicago", "USA", 41.97, -87.91, "stadt", 1.35, "Pizza so tief wie ein Schwimmbecken."),
  D("orlando", "Orlando", "USA", 28.43, -81.31, "stadt", 1.2, "Achterbahnen und Leute in Mauskostümen."),
  D("hawaii", "Hawaii", "USA", 21.32, -157.92, "strand", 1.9, "Hemd mit Blumen ist hier Dienstkleidung.", 2),
  D("aspen", "Aspen", "USA", 39.22, -106.87, "berg", 2.4, "Skipiste mit Champagnerkühler. Für die Ski.", 2.5),
  D("toronto", "Toronto", "Kanada", 43.68, -79.63, "stadt", 1.25, "Alle entschuldigen sich. Auch der Waschbär."),
  D("banff", "Banff", "Kanada", 51.13, -114.01, "berg", 1.5, "Seen in Türkis und Bären mit Ortskenntnis."),
  D("cancun", "Cancún", "Mexiko", 21.04, -86.87, "strand", 1, "Pyramiden am Vormittag, Hängematte am Nachmittag.", 0.9),
  D("havanna", "Havanna", "Kuba", 22.99, -82.41, "stadt", 0.75, "Autos aus den Fünfzigern, Musik aus jedem Fenster."),
  D("puntacana", "Punta Cana", "Dominikanische Republik", 18.57, -68.36, "strand", 0.95, "Palmen, die sich zum Fotografieren hinlegen.", 0.8),
  D("buenosaires", "Buenos Aires", "Argentinien", -34.82, -58.54, "stadt", 0.7, "Steak, Tango und Fußball an jeder Ecke."),
  D("patagonien", "Patagonien", "Argentinien", -50.28, -72.05, "berg", 1.2, "Ende der Welt, links am Gletscher vorbei."),
  D("machupicchu", "Cusco", "Peru", -13.54, -71.94, "berg", 0.85, "Ruinen in den Wolken und Lamas mit Meinung."),
];
export const destOf = (id: string) => DESTS.find((d) => d.id === id);
/** Abflughafen je nach Land des Vereins. */
export const ORIGINS: Record<string, [string, number, number]> = { Deutschland: ["Frankfurt", 50.03, 8.57], England: ["London", 51.47, -0.45], Spanien: ["Madrid", 40.47, -3.56], Italien: ["Mailand", 45.63, 8.72], Frankreich: ["Paris", 49.01, 2.55], Niederlande: ["Amsterdam", 52.31, 4.77], Österreich: ["Wien", 48.11, 16.57], Schweiz: ["Zürich", 47.46, 8.55], Portugal: ["Lissabon", 38.77, -9.13], Türkei: ["Istanbul", 41.26, 28.74], Belgien: ["Brüssel", 50.9, 4.48], Schottland: ["Glasgow", 55.87, -4.43], USA: ["New York", 40.64, -73.78], "Saudi-Arabien": ["Riad", 24.96, 46.7], Brasilien: ["São Paulo", -23.43, -46.47] };
export function distance(o: { lat: number; lon: number }, d: { lat: number; lon: number }): number {
  const r = Math.PI / 180, a = Math.sin(((d.lat - o.lat) * r) / 2) ** 2 + Math.cos(o.lat * r) * Math.cos(d.lat * r) * Math.sin(((d.lon - o.lon) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(a)));
}
export interface Origin { name: string; lat: number; lon: number }

/* ───────── Airlines ───────── */
export interface Cabin { id: string; name: string; x: number; joy: number; text: string; seats?: number }
export interface Extra { id: string; name: string; price: number; joy?: number }
export interface Airline { id: string; base: number; km: number; min: number; max: number; back: number; late: number; whole?: boolean; cabins: Cabin[]; extras: Extra[] }
export const AIRLINES: Airline[] = [
  { id: "hardjet", base: 24, km: 0.034, min: 0, max: 4200, back: 0, late: 0.35, cabins: [{ id: "holz", name: "Holzklasse", x: 1, joy: -1.5, text: "Sitz aus echtem Holz" }, { id: "holzplus", name: "Holzklasse Plus", x: 1.7, joy: -0.5, text: "Mit Lehne" }], extras: [{ id: "gepaeck", name: "Koffer, der auch mitfliegt", price: 38, joy: 0.5 }, { id: "wasser", name: "Wasser (still, weil leer)", price: 6 }, { id: "klo", name: "Toilette, Hin- und Rückflug", price: 9, joy: 0.3 }, { id: "landung", name: "Sanfte Landung", price: 15, joy: 0.4 }] },
  { id: "lifthansa", base: 82, km: 0.082, min: 0, max: 20000, back: 80, late: 0.12, cabins: [{ id: "eg", name: "Erdgeschoss", x: 1, joy: 0, text: "Solider Sitz, Tomatensaft" }, { id: "zwischen", name: "Zwischengeschoss", x: 2.1, joy: 1, text: "Mehr Beinfreiheit, warmes Essen" }, { id: "dach", name: "Dachterrasse", x: 4.6, joy: 2.2, text: "Bett, Pantoffeln, eigener Knopf" }], extras: [{ id: "fenster", name: "Fensterplatz", price: 18, joy: 0.2 }, { id: "musik", name: "Aufzugmusik in Dauerschleife", price: 5 }, { id: "tuer", name: "Tür hält 10 Sekunden länger auf", price: 12, joy: 0.2 }] },
  { id: "ryanaeh", base: 19, km: 0.031, min: 0, max: 3600, back: 0, late: 0.3, cabins: [{ id: "irgendwo", name: "Irgendwo", x: 1, joy: -1.5, text: "Platz wird vor Ort ausdiskutiert" }, { id: "vorn", name: "Fast vorn", x: 1.8, joy: -0.4, text: "Zuerst rein, zuletzt raus" }], extras: [{ id: "koffer", name: "Koffer mit Rollen", price: 42, joy: 0.5 }, { id: "nebeneinander", name: "Zusammen sitzen", price: 14, joy: 0.3 }, { id: "rubbel", name: "Rubbellos (Niete)", price: 3, joy: 0.1 }] },
  { id: "eurowinzig", base: 46, km: 0.055, min: 0, max: 3800, back: 40, late: 0.18, cabins: [{ id: "winzig", name: "Winzig", x: 1, joy: -0.5, text: "Knie bitte zusammenfalten" }, { id: "klein", name: "Klein", x: 1.6, joy: 0.3, text: "Mit freiem Mittelplatz und Keks" }, { id: "fastnormal", name: "Fast normal", x: 2.6, joy: 1.1, text: "Vorhang, zwei Kekse" }], extras: [{ id: "koffer", name: "Koffer in Normalgröße", price: 34, joy: 0.4 }, { id: "keks", name: "Dritter Keks", price: 4, joy: 0.2 }, { id: "netz", name: "WLAN, winzig", price: 9, joy: 0.2 }] },
  { id: "condorsch", base: 70, km: 0.052, min: 900, max: 12500, back: 50, late: 0.16, cabins: [{ id: "handtuch", name: "Handtuchklasse", x: 1, joy: 0, text: "Schon mit einem Handtuch reserviert" }, { id: "liege", name: "Liegestuhl", x: 2, joy: 1.2, text: "Mehr Platz, Saft mit Schirmchen" }, { id: "strandkorb", name: "Strandkorb", x: 4, joy: 2.3, text: "Liegt flach, riecht nach Sonnencreme" }], extras: [{ id: "koffer", name: "Zweiter Koffer für Schlappen", price: 45, joy: 0.3 }, { id: "chor", name: "Kinderchor weiter hinten", price: 18, joy: 0.5 }, { id: "brett", name: "Surfbrett mitnehmen", price: 80, joy: 0.4 }] },
  { id: "emiratlos", base: 190, km: 0.088, min: 2200, max: 20000, back: 60, late: 0.05, cabins: [{ id: "ratlos", name: "Ratlos", x: 1, joy: 0.8, text: "Economy mit heißem Tuch" }, { id: "sprachlos", name: "Sprachlos", x: 3.7, joy: 2.4, text: "Liegesitz und Bar an Bord" }, { id: "fassungslos", name: "Fassungslos", x: 8.5, joy: 3.6, text: "Eigene Suite mit Dusche" }], extras: [{ id: "kissen", name: "Noch ein Kissen", price: 25, joy: 0.1 }, { id: "datteln", name: "Goldene Datteln", price: 60, joy: 0.3 }, { id: "chauffeur", name: "Fahrer zum Flughafen", price: 140, joy: 0.5 }] },
  { id: "singerpur", base: 175, km: 0.081, min: 4500, max: 20000, back: 70, late: 0.05, cabins: [{ id: "chor", name: "Chor", x: 1, joy: 0.8, text: "Economy mit Nudeln und Refrain" }, { id: "duett", name: "Duett", x: 3.5, joy: 2.4, text: "Bett für zwei, wenn ihr euch mögt" }, { id: "solo", name: "Solo", x: 8.2, joy: 3.6, text: "Eigene Kabine mit eigener Tür" }], extras: [{ id: "nudeln", name: "Nachschlag Nudeln", price: 12, joy: 0.4 }, { id: "ohren", name: "Kopfhörer gegen den Bariton", price: 25, joy: 0.3 }, { id: "wunsch", name: "Wunschlied vom Piloten", price: 40, joy: 0.6 }] },
  { id: "privatjetzt", base: 6800, km: 7.4, min: 0, max: 20000, back: 30, late: 0.02, whole: true, cabins: [{ id: "klein", name: "Klein und weg", x: 1, joy: 3, text: "Bis zu 4 Leute", seats: 4 }, { id: "gross", name: "Groß und weg", x: 1.9, joy: 4, text: "Bis zu 8 Leute, mit Sofa", seats: 8 }], extras: [{ id: "sushi", name: "Sushi-Koch an Bord", price: 900, joy: 0.6 }, { id: "teppich", name: "Roter Teppich", price: 350, joy: 0.3 }, { id: "konsole", name: "Konsole mit großem Bildschirm", price: 200, joy: 0.5 }] },
];
export const airlineOf = (id: string) => AIRLINES.find((a) => a.id === id);
export const MAX_AHEAD = 200, MAX_NIGHTS = 21;
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const EARLY = ["hardjet", "ryanaeh"];
export interface Quote { price: number; perHead: number; dep: string; home: string; minutes: number; km: number }
/** Preis für alle Mitreisenden, hin und zurück. Null, wenn die Airline dort nicht hinfliegt. */
export function quote(seed: string, a: Airline, d: Dest, o: Origin, x: { start: string; end: string; today: string; people: number; cabin: string; extras?: string[] }): Quote | null {
  const km = distance(o, d), c = a.cabins.find((k) => k.id === x.cabin) ?? a.cabins[0]!; if (km < 150 || km < a.min || km > a.max || x.people > (c.seats ?? 6)) return null;
  const rng = new Rng(`${seed}|flug|${a.id}|${d.id}|${x.start}`), ahead = diffDays(x.today, x.start), rush = a.whole ? 1 : ahead <= 3 ? 1.5 : ahead <= 10 ? 1.2 : ahead >= 60 ? 0.88 : 1, week = [5, 6, 7].includes(weekday(x.start)) ? 1.12 : 1;
  const head = (a.base + km * a.km) * 2 * c.x * rush * week * rng.range(0.85, 1.2), seats = a.whole ? 1 : x.people, extra = a.extras.filter((e) => x.extras?.includes(e.id)).reduce((s, e) => s + e.price, 0), per = Math.max(19, Math.round(head)), minutes = Math.round(35 + km / 13.6);
  return { price: (per + extra) * seats, perHead: per, dep: clock(rng.int(EARLY.includes(a.id) ? 58 : 80, EARLY.includes(a.id) ? 84 : 220) * 5), home: clock(rng.int(130, 255) * 5), minutes, km };
}

/* ───────── Unterkünfte und Mietwagen ───────── */
export interface Stay { id: string; site: string; name: string; text: string; night: number; stars: number; joy: number; house?: boolean }
type Bed = [id: string, site: string, name: string, text: string, night: number, stars: number, joy: number, house?: boolean];
const BEDS: Record<Ground, Bed[]> = {
  strand: [["spar", "buchding", "Hotel Fast am Strand", "Zum Strand 40 Minuten, zum Kreisverkehr 2", 62, 2, 0.5], ["mitte", "buchding", "Hotel Meerblick mit Leiter", "Pool, Frühstück, Handtuchkrieg ab 6 Uhr", 165, 4, 2.5], ["lux", "buchding", "Palacio Überfluss", "Privatstrand, Butler, Eis in Kugelform", 690, 5, 4.5], ["bude", "luftbude", "Fischerhütte bei Opa Toni", "Opa Toni ist nicht da. Meistens", 78, 3, 2], ["haus", "luftbude", "Villa mit Pool und Ziege", "Ganzes Haus, die Ziege heißt Bernadette", 320, 5, 4]],
  stadt: [["spar", "buchding", "Pension Dünne Wand", "Nachbarn inklusive", 68, 2, 0.5], ["mitte", "buchding", "Hotel Zentral, sagen sie", "Drei Stationen, guter Kaffee", 155, 4, 2.2], ["lux", "buchding", "Grand Hotel Goldrand", "Der Portier hat einen Zylinder", 620, 5, 4.2], ["bude", "luftbude", "Dachzimmer bei einer Opernsängerin", "Sie übt ab neun. Sie ist gut", 84, 3, 2], ["haus", "luftbude", "Loft mit eigener Dachterrasse", "Schlüssel liegt unter dem Kaktus", 270, 5, 3.6]],
  berg: [["spar", "buchding", "Gasthof Zur Kalten Dusche", "Ehrlicher Name", 58, 2, 0.5], ["mitte", "buchding", "Hotel Gipfelglück", "Sauna, Halbpension, Akkordeon", 180, 4, 2.8], ["lux", "buchding", "Chalet Royal mit Butler", "Der Butler kann Ski fahren", 740, 5, 4.6], ["bude", "luftbude", "Almhütte ohne Empfang", "Kein Netz. Genau deshalb", 92, 3, 2.4], ["haus", "luftbude", "Chalet mit Kamin und Kater", "Der Kater entscheidet, wer auf dem Sofa sitzt", 340, 5, 4]],
};
/** Dazu kommen je Ziel ein paar wechselnde Angebote, damit nicht jeder Ort dieselben Betten hat. */
const MORE: Record<Ground, Bed[]> = {
  strand: [["kreisel", "buchding", "Hotel Möwenstreit", "Balkon inklusive, Pommes unbedingt festhalten", 96, 3, 1.4], ["allin", "buchding", "Club Alles Drin", "Buffet von 7 bis 23 Uhr. Die Hose muss es aushalten", 210, 4, 3], ["ruhig", "buchding", "Hotel Nur Erwachsene, Bitte", "Ruhe ab Kante Pool", 285, 5, 3.6], ["insel", "buchding", "Resort Letzte Palme", "Letzte Palme links, dann Meer", 480, 5, 4.2], ["surf", "buchding", "Surfhotel Kaltes Wasser", "Bretter im Flur, Sand im Bett", 88, 3, 1.7],
    ["boot", "luftbude", "Hausboot Schaukelbert", "Schaukelt nur, wenn du an Suppe denkst", 145, 4, 3, true], ["leucht", "luftbude", "Leuchtturm, 184 Stufen", "Das Bett ist oben. Der Kühlschrank unten", 190, 4, 3.4, true], ["finca", "luftbude", "Finca von Tante Pilar", "Orangen darf man pflücken. Pilar zählt sie", 235, 4, 3.6, true], ["klippe", "luftbude", "Villa an der Klippe", "Beim Grillen bitte nicht rückwärts gehen", 560, 5, 4.6, true],
    ["zelt", "trivialgo", "Zelt mit richtigem Bett", "Camping für Leute, die Camping hassen", 74, 3, 1.8], ["hostel", "trivialgo", "Hostel Sandige Füße", "Acht Betten, ein Ventilator, neue Freunde", 29, 1, 0.2], ["kugel", "trivialgo", "Glaskugel am Strand", "Sterne gucken im Schlafanzug. Vorhang extra", 260, 4, 3.7], ["wasser", "trivialgo", "Zimmer unter Wasser", "Ein Fisch schaut zu. Er heißt Manfred", 820, 5, 4.7], ["wohnwagen", "trivialgo", "Wohnwagen Herbert", "Baujahr 1974. Der Wagen auch", 48, 2, 1, true]],
  stadt: [["bahnhof", "buchding", "Hotel Gleis Drei", "Durchsagen inklusive", 79, 3, 1], ["design", "buchding", "Designhotel Wo Ist Der Lichtschalter", "Sehr schön. Sehr dunkel", 198, 4, 2.7], ["dach", "buchding", "Hotel Obendrauf", "Pool auf dem Dach, Tauben auf dem Pool", 255, 4, 3.1], ["palast", "buchding", "Stadtpalais von Und Zu", "Himmelbett mit Treppchen", 430, 5, 3.9], ["business", "buchding", "Hotel Konferenzkeks", "Bügelbrett, Schreibtisch, stille Wut", 128, 4, 1.6],
    ["atelier", "luftbude", "Atelier mit Farbflecken", "Der Fleck am Boden ist Kunst. Bitte nicht wischen", 118, 3, 2.4, true], ["altbau", "luftbude", "Altbau über dem Bäcker", "Aufwachen durch Croissant", 165, 4, 3.3, true], ["feuer", "luftbude", "Alte Feuerwache", "Mit Rutschstange. Mehr muss man nicht sagen", 240, 4, 3.8, true], ["glas", "luftbude", "Penthouse Glashaus", "Schön für alle. Auch für die Nachbarn gegenüber", 610, 5, 4.4, true],
    ["kapsel", "trivialgo", "Kapselhotel Sardine", "Zwei Quadratmeter Glück", 42, 2, 0.7], ["buecher", "trivialgo", "Zimmer in der Bibliothek", "Schnarchen wird mit Zischen bestraft", 112, 3, 2.3], ["knast", "trivialgo", "Hotel im alten Gefängnis", "Check-out ist garantiert", 134, 4, 2.5], ["kino", "trivialgo", "Kinohotel Letzte Reihe", "Leinwand statt Fenster, Popcorn statt Minibar", 168, 4, 3], ["hostel", "trivialgo", "Hostel Rucksack", "Jemand spielt immer Gitarre", 27, 1, 0.2]],
  berg: [["bett", "buchding", "Pension Kachelofen", "Frau Huber macht Frühstück. Frau Huber fragt nicht", 82, 3, 1.6], ["well", "buchding", "Wellnesshotel Schwitz und Sprung", "Sauna, Schnee, Schrei", 275, 5, 3.7], ["lodge", "buchding", "Lodge Murmeltier", "Pfeift es, ist Frühstück", 215, 4, 3.1], ["kloster", "buchding", "Klosterzimmer mit Aussicht", "Handy an der Pforte abgeben, Suppe mitnehmen", 70, 3, 2], ["gipfel", "buchding", "Berghotel Endlich Oben", "Letzte Gondel 16:30 Uhr. Danach bist du da", 340, 5, 4],
    ["block", "luftbude", "Blockhütte am See", "Boot liegt bereit, Paddel meistens auch", 175, 4, 3.3, true], ["stall", "luftbude", "Umgebauter Schafstall", "Schafe sind ausgezogen, eins kommt noch vorbei", 125, 3, 2.7, true], ["muehle", "luftbude", "Mühle am Bach", "Klappert nachts. Wie im Lied", 158, 4, 3, true], ["turm", "luftbude", "Chalet mit Turmzimmer", "Wer das Turmzimmer bekommt, spült", 520, 5, 4.4, true],
    ["baum", "trivialgo", "Baumhaus Eichhorn", "Aufstieg per Leiter, Kaffee per Seilzug", 148, 4, 3.5, true], ["iglu", "trivialgo", "Iglu mit Fellen", "Innen minus zwei. Fühlt sich an wie plus drei", 185, 4, 3.4], ["jurte", "trivialgo", "Jurte mit Ofen", "Rund. Man findet nie die Ecke", 95, 3, 2.5, true], ["lager", "trivialgo", "Matratzenlager Schnarchkogel", "Name ist Programm", 24, 1, 0.3], ["himmel", "trivialgo", "Bett unter freiem Himmel", "Bei Regen gibt es einen Hut", 130, 3, 2.8]],
};
export const NO_BED: Stay = { id: "notfall", site: "buchding", name: "Klappbett bei einem Bekannten", text: "Nichts gebucht, irgendwie ging es", night: 0, stars: 1, joy: -2 };
export const staysFor = (seed: string, d: Dest): Stay[] => {
  const rng = new Rng(`${seed}|haus|${d.id}`), more = (["buchding", "luftbude", "trivialgo"] as const).flatMap((x) => rng.sample(MORE[d.kind].filter((b) => b[1] === x), x === "trivialgo" ? 4 : 3));
  return [...BEDS[d.kind], ...more].map(([id, site, name, text, night, stars, joy, whole]) => ({ id, site, name, text, stars, joy, house: whole ?? site === "luftbude", night: Math.round(night * d.lux * new Rng(`${seed}|bett|${d.id}|${id}`).range(0.88, 1.18)) })).sort((a, b) => a.night - b.night);
};
/** Zwei Leute pro Hotelzimmer; ganze Häuser kosten immer gleich viel. */
export const stayPrice = (s: Stay, nights: number, people: number) => s.night * nights * (s.house ? 1 : Math.ceil(people / 2));
export interface Ride { id: string; site?: string; name: string; cls: string; color: string; day: number; joy: number; text: string }
export const RIDES: Ride[] = [
  { id: "pico", name: "Fiasko 500", cls: "Kleinwagen", color: "#c9ccd1", day: 34, joy: 0.3, text: "Passt in jede Lücke. Koffer nicht." }, { id: "tourer", name: "Rehberg Tourer", cls: "Kombi", color: "#2f6690", day: 72, joy: 0.5, text: "Platz für alle und einen Schrank" },
  { id: "cabrio", name: "Falk Roadster", cls: "Cabrio", color: "#b23a48", day: 148, joy: 1.2, text: "Frisur auf eigene Gefahr" }, { id: "suv", name: "Mörzedes G-Lände", cls: "SUV", color: "#0f1115", day: 260, joy: 1.2, text: "Parkt überall, notfalls oben drauf" }, { id: "super", name: "Lamborghetto Stiero", cls: "Supersportwagen", color: "#d08c27", day: 890, joy: 2.2, text: "Bodenwellen bitte vorher anrufen" },
  { id: "mini", site: "sechst", name: "Mini Kuper", cls: "Kleinwagen", color: "#b23a48", day: 48, joy: 0.5, text: "Kurven ja, Koffer nein" },
  { id: "gulf", site: "sechst", name: "Folkswagen Gulf", cls: "Kompakt", color: "#3a3f47", day: 55, joy: 0.3, text: "Fährt. Bremst. Reicht" },
  { id: "elch", site: "sechst", name: "Folfo V60 Elch", cls: "Kombi", color: "#2d6a4f", day: 88, joy: 0.6, text: "Weicht Elchen aus, auch wo keine sind" },
  { id: "blinker", site: "sechst", name: "PMW Blinkerlos", cls: "Limousine", color: "#0f1115", day: 165, joy: 1, text: "Blinker gegen Aufpreis, will aber nie jemand" },
  { id: "neunelf", site: "sechst", name: "Porschitz 9-Elfer", cls: "Sportwagen", color: "#d08c27", day: 420, joy: 1.9, text: "Rückbank für Handtaschen und Zwerge" },
  { id: "zwerg", site: "hertzlich", name: "Smarties Fortwenig", cls: "Kleinwagen", color: "#d08c27", day: 29, joy: 0.2, text: "Quer parken erlaubt, quer laden nicht" },
  { id: "priusnis", site: "hertzlich", name: "Toyoda Priusnis", cls: "Kompakt (Hybrid)", color: "#c9ccd1", day: 58, joy: 0.4, text: "Bitte nicht niesen, sonst wechselt er den Motor" },
  { id: "strom", site: "hertzlich", name: "Tesslar Model Ö", cls: "Limousine (elektrisch)", color: "#c9ccd1", day: 112, joy: 0.9, text: "Fährt fast allein, will aber gelobt werden" },
  { id: "jeep", site: "hertzlich", name: "Jiep Wrumms", cls: "SUV", color: "#2d6a4f", day: 138, joy: 1.2, text: "Für Feldwege und Leute, die gern Feldwege hätten" },
  { id: "bulli", site: "hertzlich", name: "Bulli Berta", cls: "Bus", color: "#2f6690", day: 125, joy: 1.3, text: "Neun Sitze, ein Kassettendeck, null Eile" },
  { id: "womo", site: "hertzlich", name: "Wohnmobil Schneckenhaus", cls: "Bus", color: "#c9ccd1", day: 210, joy: 1.6, text: "Dusche an Bord. Du duschst im Sitzen" },
  { id: "oldie", site: "hertzlich", name: "Cadillarg Rosalie 1959", cls: "Cabrio", color: "#b23a48", day: 295, joy: 1.9, text: "So lang, dass vorne schon Montag ist" },
  { id: "wueste", site: "hertzlich", name: "Land Räuber Defekter", cls: "SUV", color: "#6d597a", day: 175, joy: 1.3, text: "Kann alles. Tut manchmal nichts" },
  { id: "phantom", site: "hertzlich", name: "Rolls-Reuse mit Chauffeur Jürgen", cls: "Limousine", color: "#0f1115", day: 980, joy: 2.4, text: "Jürgen sagt nichts. Jürgen weiß alles" },
];
export const ridesFor = (site: string) => RIDES.filter((r) => (r.site ?? "sechst") === site).sort((a, b) => a.day - b.day);

/* ───────── Marktplätze: welche Anzeige auf welcher Seite steht und was der Verkäufer schreibt ───────── */
type Item = Record<string, any>;
export function siteOfItem(table: "property" | "vehicle", x: Item): string {
  const price = x.haggle?.from ?? x.price; // Ein Nachlass lässt die Anzeige nicht auf eine andere Seite wandern.
  if (table === "vehicle") return /elektrisch/.test(x.class ?? "") ? "stromer" : /Klassiker|Kurios/.test(x.class ?? "") ? "lustwagen" : price >= 100_000 ? "protz" : x.mileage < 100 ? "vollgas" : hash(`${x.name}${x.mileage}`) % 2 ? "mobileh" : "autoscheuch";
  return x.dest ? "casablank" : price >= 1_500_000 ? "bengel" : x.kind === "Apartment" || (x.kind === "Loft" && price < 700_000) ? "wgbesucht" : hash(`${x.name}${x.size}`) % 2 ? "immoschaut" : "immowelpe";
}
const ADS: Record<string, string[]> = {
  mobileh: ["Verkaufe wegen Nachwuchs. Der Wagen kann nichts dafür.", "Abholung nur sonntags, da ist der Hund ausgeglichen.", "Tausche auch gegen Trampolin.", "Fenster hinten rechts öffnet nur bei guter Laune.", "Mein Sohn hat ihn getunt. Entschuldigung.", "Nichtraucherauto. Nur der Hund hat geraucht. Spaß.", "Kratzer hinten links war meine Schwiegermutter. Sie sagt: der Pfosten.", "Bitte keine Anfragen wie „noch da?“. Ja. Noch da.", "Springt immer an. Außer montags, aber wer will da schon weg.", "Schweren Herzens. Meine Frau hat ein leichtes Herz und besteht darauf.", "Radio kennt nur einen Sender. Man gewöhnt sich.", "Fährt sich wie neu, sieht aus wie ich."],
  autoscheuch: ["Vom Rentnerpaar, nur sonntags zum Kuchen gefahren.", "Scheckheft gepflegt. Das Heft sieht top aus.", "Inklusive Duftbaum, Sorte „Fast Wald“.", "Kleiner Steinschlag, großer Charakter.", "Zwei Schlüssel, einer davon passt.", "TÜV neu. Der Prüfer hat gelächelt.", "Winterreifen gibt es dazu, der Kofferraum war eh voll.", "Hupe stärker als der Motor."],
  vollgas: ["Null Vorbesitzer, null Krümel.", "Folie noch auf dem Display. Wer sie abzieht, muss kaufen.", "Mit Sitzheizung, Lenkradheizung und Verkäufer Heiko.", "Lieferbar sofort. Heiko wäscht ihn noch.", "Kann allein einparken. Tut es auch, wenn er beleidigt ist."],
  stromer: ["Lädt schneller als dein Handy. Kommt auch weiter.", "Reichweite im Sommer: ja. Im Winter: Jacke mitnehmen.", "So leise, dass Fußgänger dich erst beim Einparken bemerken.", "Update über Nacht. Morgens kann er plötzlich Walzer.", "Kabel liegt im Kofferraum, Geduld bitte selbst mitbringen.", "Motorhaube auf, nichts drin. Das ist richtig so."],
  lustwagen: ["Rosi hat ihn Günther genannt. Bitte den Namen behalten.", "Rost nur dort, wo er hübsch ist.", "Startet mit Schlüssel, Kurbel oder gutem Zureden.", "Erstbesitzer trug Hut. Der Hut ist inklusive.", "Riecht nach Leder, Benzin und Käsekuchen.", "Heizung hat zwei Stufen: nein und Sauna.", "Radio spielt nur Lieder von vor 1970. Niemand weiß, wie."],
  protz: ["Bitte nur ernsthafte Anfragen und saubere Hände.", "Probefahrt nur mit Handschuhen. Den Händen zuliebe.", "Der Vorbesitzer hat jetzt drei davon.", "Bei Regen bitte tragen.", "Klingt morgens um sechs am besten. Sagen wir. Nicht die Nachbarn.", "Verbrauch: ja.", "Aus erster Hand. Die Hand trug eine sehr teure Uhr.", "Passt nicht in jede Garage, aber in jedes Gespräch.", "Kofferraum für eine Zahnbürste. Eine kurze."],
  immowelpe: ["Ruhige Lage, nur der Hahn hat eigene Pläne.", "Nachbarn nett. Vielleicht zu nett.", "Viel Licht, wenig Schrauben locker.", "Der Garten wächst. Mehr versprechen wir nicht.", "Vorbesitzer hat geweint beim Auszug. Vor Freude, sagt er.", "Sucht liebevolle Menschen mit Rasenmäher."],
  immoschaut: ["Bilder mit Weitwinkel. In echt bitte seitlich gehen.", "Küche von 2004, Gefühl von heute.", "Ihr dürft gern nur gucken. Machen alle.", "Kellerraum mit Potenzial. Wofür, müsst ihr sagen.", "Tapete auf Wunsch. Euer Wunsch, sie zu entfernen.", "Der Nachbar grillt gern. Er teilt auch.", "Teilweise Fernblick. Der andere Teil ist eine Garage."],
  wgbesucht: ["Keine Haustiere außer denen, die schon da sind.", "Küche wurde benutzt. Von wem, ist strittig.", "Vierter Stock ohne Ausreden, mit Aufzug.", "Besichtigung mit 60 anderen, du kommst als Erstes dran.", "Dusche und Waschmaschine nie gleichzeitig. Vertrau uns."],
  bengel: ["Auffahrt so lang, dass der Kuchen kalt wird.", "Sieben Bäder. Niemand weiß, warum.", "Diskrete Lage. Mehr dürfen wir nicht schreiben.", "Der Weinkeller ist leer, aber sehr stolz.", "Das Tor geht langsam auf. Das gehört so.", "Pool beheizt, Garage auch, Makler eher kühl."],
  berg: ["Aufwachen mit Kuhglocken. Ausschlafen ohne.", "Im Winter erreichbar. Meistens. Bitte Schaufel mitbringen.", "WLAN schwach, Käse stark.", "Der Kamin zieht. Die Verwandtschaft leider auch."],
  casablank: ["Aufwachen mit Meeresrauschen oder der Ziege.", "WLAN schwach, Sonnenuntergang stark.", "Der Nachbar bringt jeden Morgen Tomaten. Jeden.", "Schlüssel beim Bäcker, Bäcker beim Angeln.", "Terrasse groß genug für die ganze Kabine."],
};
export const adText = (x: Item, site: string) => { const l = ADS[site === "casablank" && destOf(x.dest)?.kind === "berg" ? "berg" : site] ?? ADS.immowelpe!; return l[hash(`${x.name}|${x.price > 0 ? x.size ?? x.mileage : 0}|${x.color ?? x.look}`) % l.length]!; };
export const SELLER = { yes: ["Na gut. Weil du nett fragst.", "Ok, Deal. Aber erzähl’s keinem.", "Meinetwegen. Hauptsache, er kommt in gute Hände.", "Hand drauf."], near: ["Hm. Nicht ganz, aber du bist nah dran.", "Leg noch was drauf, dann reden wir.", "Fast. Meine Schmerzgrenze ist da drüben."], far: ["Dafür kriegst du bei mir höchstens die Fußmatten.", "Netter Versuch.", "Ich hab laut gelacht. Danke dafür.", "Für den Preis verkauf ich dir ein Foto davon."], bye: ["So, jetzt reicht’s. Preis bleibt, wie er ist.", "Ich geh jetzt essen. Der Preis steht.", "Nein. Und nochmal nein. Schönen Tag."] };

/* ───────── Shops ───────── */
export type Who = "partner" | "parent" | "near" | "work";
export interface Good { id: string; site: "amazonien" | "karat" | "zalandnein" | "marktschreier" | "ikeha" | "tierischgut"; cat: string; name: string; text: string; price: number; joy: number; gift: number; for?: Who[]; icon: string }
const G = (site: Good["site"], cat: string, id: string, name: string, text: string, price: number, joy: number, gift: number, icon: string, who?: Who[]): Good => ({ site, cat, id, name, text, price, joy, gift, icon, for: who });
export const GOODS: Good[] = [
  G("amazonien", "Alltag", "tasse", "Tasse „Weltfußballer (fast)“", "Spülmaschinenfest, Ego nicht", 14, 0.5, 1.5, "cup"), G("amazonien", "Alltag", "socken", "Socken im Zehnerpack", "Neun davon wirst du wiedersehen", 19, 0.4, 0.8, "shirt"), G("amazonien", "Alltag", "decke", "Riesige Kuscheldecke", "Größer als das Sofa", 59, 1, 3, "sofa"),
  G("amazonien", "Alltag", "blumen", "Blumenstrauß", "Kommt frisch und ohne Tankstellenaufkleber", 45, 0.4, 3.2, "flower", ["partner", "parent"]), G("amazonien", "Alltag", "pralinen", "Pralinen, sehr große Schachtel", "Eine Lage fehlt meistens schon", 38, 0.6, 2.4, "gift"), G("amazonien", "Alltag", "massage", "Massagepistole", "Klingt wie ein Presslufthammer, tut aber gut", 129, 1.4, 2.6, "zap"),
  G("amazonien", "Technik", "kopfhoerer", "Kopfhörer Stille Max", "Blenden sogar den Trainer aus", 289, 1.6, 3.6, "headphones"), G("amazonien", "Technik", "konsole", "Konsole ZockStation 6", "Natürlich ausverkauft. Außer hier", 599, 2.4, 4.4, "gamepad", ["near", "partner"]), G("amazonien", "Technik", "handy", "Handy EiFon 27", "Noch eine Kamera mehr", 1399, 1.8, 4.6, "phone"),
  G("amazonien", "Technik", "tv", "Fernseher in Kinogröße", "Bitte vorher die Tür ausmessen", 2990, 2.6, 4.5, "tv", ["parent", "near"]), G("amazonien", "Technik", "kamera", "Kamera Knips 9", "Macht Urlaub schöner, als er war", 1150, 1.6, 4.3, "camera"), G("amazonien", "Technik", "kaffee", "Kaffeemaschine Barista Bernd", "Er kann nur Espresso, aber den mit Gefühl", 849, 1.8, 4, "coffee", ["parent", "partner", "work"]),
  G("amazonien", "Spaß", "tischkicker", "Tischkicker", "Endlich ein Sport, bei dem man sitzen darf. Theoretisch", 690, 2.2, 3.6, "trophy", ["near"]), G("amazonien", "Spaß", "ente", "Gummiente im Trikot", "Trifft das Tor nicht, hat aber Haltung", 9, 0.7, 1.6, "duck"), G("amazonien", "Spaß", "roller", "E-Roller Flitzi", "Ohne Helm guckt Mama böse", 549, 1.6, 3.4, "bike", ["near"]), G("amazonien", "Spaß", "teleskop", "Teleskop", "Für alle, die nach den Sternen greifen", 420, 1.4, 3.8, "star"),
  G("karat", "Schmuck", "armband", "Armband mit Gravur", "Zwei Wörter frei wählbar", 240, 0.6, 4.4, "gem", ["partner", "parent"]), G("karat", "Schmuck", "kette", "Goldkette, dezent", "Dezent für unsere Verhältnisse", 1250, 1, 5.2, "gem", ["partner", "parent"]), G("karat", "Schmuck", "ohrringe", "Ohrringe Sternschnuppe", "Funkeln auch bei Regen", 2900, 0.5, 5.8, "gem", ["partner", "parent"]), G("karat", "Schmuck", "panzer", "Kette, die man hört", "Klimpert beim Aufwärmen", 6800, 2, 3, "gem", ["near"]),
  G("karat", "Uhren", "quarz", "Uhr Ticktack Klassik", "Geht. Mehr kann sie nicht", 420, 1.2, 3.8, "watch"), G("karat", "Uhren", "rollecks", "Rollecks Submarino", "Wasserdicht bis Badewanne", 9400, 3, 5.6, "watch"), G("karat", "Uhren", "patsch", "Patsch Philipp Komplikation", "Zeigt Mondphase, Gezeiten und schlechtes Gewissen", 68000, 4.5, 6, "watch"),
  G("karat", "Mode", "sonnenbrille", "Sonnenbrille „Kein Kommentar“", "Ideal nach Niederlagen", 310, 1.2, 3.2, "glasses"), G("karat", "Mode", "gucki", "Tasche von Gucki", "Mit zwei Henkeln, falls einer beleidigt ist", 2400, 1, 5.4, "bag", ["partner", "parent"]), G("karat", "Mode", "sneaker", "Sneaker Limited Limited", "So limitiert, dass es nur den linken sofort gibt", 890, 2, 4.4, "shoe", ["near", "partner"]), G("karat", "Mode", "mantel", "Mantel mit sehr hohem Kragen", "Für Ankünfte am Stadion", 1700, 1.6, 4, "shirt"),
  G("karat", "Kitsch", "loewe", "Lebensgroßer Porzellanlöwe", "Er schaut dich an. Immer", 3900, 1.6, 2, "crown"), G("karat", "Kitsch", "portrait", "Ölgemälde von dir zu Pferd", "Pferd gegen Aufpreis freundlicher", 5200, 2.4, 1.4, "crown"),
  G("amazonien", "Alltag", "flasche", "Trinkflasche mit Uhrzeiten", "Erinnert dich ans Trinken. Vorwurfsvoll", 24, 0.5, 1.4, "cup"),
  G("amazonien", "Alltag", "schirm", "Regenschirm Sturmfest (fast)", "Bis Windstärke „ach komm“", 32, 0.4, 1.6, "gift"),
  G("amazonien", "Alltag", "kissen", "Nackenkissen in Donutform", "Bitte nicht reinbeißen", 29, 0.8, 2, "sofa"),
  G("amazonien", "Alltag", "kerze", "Duftkerze „Frisch gemähter Rasen“", "Riecht nach Anpfiff", 27, 0.7, 2.6, "flower", ["partner", "parent"]),
  G("amazonien", "Spaß", "puzzle", "Puzzle, 5000 Teile Himmel", "Alles blau. Viel Glück", 34, 1, 2.2, "star", ["parent", "partner"]),
  G("amazonien", "Spaß", "brettspiel", "Brettspiel „Wer räumt ab?“", "Hat schon Familien getrennt", 44, 1.2, 3, "gamepad", ["near", "parent"]),
  G("amazonien", "Spaß", "ballon", "Heißluftballonfahrt für zwei", "Landung ungefähr da, wo Platz ist", 460, 2.4, 5, "gift", ["partner", "parent"]),
  G("amazonien", "Spaß", "kochkurs", "Kochkurs bei Nonna Pina", "Wer Sahne nimmt, fliegt raus", 180, 1.8, 4, "coffee", ["partner", "near"]),
  G("amazonien", "Bücher", "roman", "Roman „Der letzte Einwurf“", "600 Seiten, ein Einwurf", 22, 0.8, 2.2, "gift"),
  G("amazonien", "Bücher", "kochbuch", "Kochbuch „Nudeln, aber anders“", "Es sind die gleichen Nudeln", 36, 0.7, 2.4, "gift", ["parent", "partner"]),
  G("amazonien", "Bücher", "fotobuch", "Fotobuch mit euren Bildern", "Auf Seite 12 schaut keiner in die Kamera", 69, 1, 4.4, "camera", ["partner", "parent"]),
  G("karat", "Schmuck", "ring", "Ring „Einfach so“", "Kein Antrag. Steht extra in der Schachtel", 1890, 0.8, 5.4, "gem", ["partner"]),
  G("karat", "Schmuck", "manschetten", "Manschettenknöpfe Eckfahne", "Wedeln bei Wind", 360, 1, 3.4, "gem", ["parent", "work"]),
  G("karat", "Schmuck", "grill", "Zahnschmuck, vergoldet", "Suppe geht. Äpfel nicht", 2600, 1.6, 1.8, "gem", ["near"]),
  G("karat", "Uhren", "sonnenuhr", "Armbandsonnenuhr", "Nachts leider defekt", 240, 1.1, 2.8, "watch"),
  G("karat", "Uhren", "omegga", "Omegga Seemeister", "War schon mal in einer Pfütze", 6900, 2.7, 5.2, "watch"),
  G("karat", "Uhren", "richard", "Richard Mühle RM-Hui", "Sieht billig aus. Ist es nicht", 240000, 5, 5.8, "watch"),
  G("karat", "Kitsch", "ball", "Fußball aus Kristall", "Bitte. Nicht. Schießen", 1700, 1.8, 3, "trophy"),
  G("karat", "Kitsch", "thron", "Thron fürs Wohnzimmer", "Mit Becherhalter", 7800, 2.6, 2.2, "crown", ["near"]),
  G("karat", "Kitsch", "brunnen", "Schokobrunnen mit Beleuchtung", "Reinigung dauert länger als die Party", 640, 1.8, 3, "cup", ["near", "partner"]),
  G("zalandnein", "Schuhe", "schlappen", "Badelatschen Premium", "Schlurfen auf hohem Niveau", 45, 0.8, 1.8, "shoe"),
  G("zalandnein", "Schuhe", "stiefel", "Stiefel „Waldspaziergang“", "Haben noch nie einen Wald gesehen", 230, 1.1, 3.2, "shoe"),
  G("zalandnein", "Schuhe", "hallen", "Hallenschuhe von früher", "Quietschen inklusive", 95, 1.4, 3, "shoe", ["near"]),
  G("zalandnein", "Schuhe", "lack", "Lackschuhe Spiegelglatt", "Bei Parkett bitte Helm", 390, 1.2, 2.8, "shoe"),
  G("zalandnein", "Jacken", "daune", "Daunenjacke Michelinmann", "Umfallen tut nicht mehr weh", 480, 1.6, 3.8, "shirt"),
  G("zalandnein", "Jacken", "leder", "Lederjacke „Midlife“", "Motorrad nicht enthalten", 690, 2, 4, "shirt", ["near", "partner"]),
  G("zalandnein", "Jacken", "mantel2", "Mantel, sehr erwachsen", "Man geht darin automatisch langsamer", 850, 1.8, 4.2, "shirt", ["parent", "partner"]),
  G("zalandnein", "Jacken", "regen", "Regenjacke in Warngelb", "Dich findet man wieder", 120, 0.7, 2, "shirt", ["parent"]),
  G("zalandnein", "Kleidung", "hoodie", "Hoodie in XXXL", "Zu zweit tragbar", 79, 1.1, 3.4, "shirt", ["partner", "near"]),
  G("zalandnein", "Kleidung", "pyjama", "Schlafanzug mit Avocados", "Reif fürs Bett", 59, 1, 2.8, "shirt"),
  G("zalandnein", "Kleidung", "anzug", "Anzug, maßgeschneidert", "Sitzt. Du dann bitte auch gerade", 2400, 2.4, 3, "shirt"),
  G("zalandnein", "Kleidung", "pulli", "Weihnachtspulli, blinkend", "Im Juli reduziert", 49, 1.2, 2.4, "shirt", ["near", "parent"]),
  G("zalandnein", "Kleidung", "schal", "Kaschmirschal", "Von einer Ziege, die es gern gegeben hat", 190, 0.9, 4, "shirt", ["partner", "parent"]),
  G("zalandnein", "Taschen", "rucksack", "Rucksack mit 31 Fächern", "Schlüssel ist in Fach 27", 140, 1, 2.6, "bag"),
  G("zalandnein", "Taschen", "koffer", "Koffer Rollt-von-allein", "Am Berg gefährlich", 320, 1.2, 3.4, "bag"),
  G("zalandnein", "Taschen", "luiwi", "Tasche von Lui Wieviel", "Der Name war die Frage an der Kasse", 3100, 1.2, 5.5, "bag", ["partner", "parent"]),
  G("marktschreier", "Konsolen & PC", "gamingpc", "Gaming-PC Lichtorgel", "Leuchtet in Farben, die es nicht gibt", 3400, 2.8, 4.4, "gamepad", ["near"]),
  G("marktschreier", "Konsolen & PC", "handheld", "Mini-Konsole für unterwegs", "Für den Mannschaftsbus", 379, 2, 4, "gamepad", ["near", "partner"]),
  G("marktschreier", "Konsolen & PC", "stuhl", "Zockerstuhl Rückenretter", "Mit Nackenkissen und Ausreden", 420, 1.8, 3.6, "sofa", ["near"]),
  G("marktschreier", "Konsolen & PC", "lenkrad", "Lenkrad mit Pedalen", "Blinker auch hier unbenutzt", 350, 1.9, 3.4, "gamepad", ["near"]),
  G("marktschreier", "Konsolen & PC", "laptop", "Laptop Birnenbook", "Angebissen geliefert", 2100, 1.7, 4.4, "tv"),
  G("marktschreier", "Ton & Bild", "box", "Partybox Abrissbirne", "Nachbarn kennen dann auch deine Playlist", 690, 2.2, 3.6, "headphones", ["near"]),
  G("marktschreier", "Ton & Bild", "beamer", "Beamer fürs Schlafzimmer", "Abspann siehst du nie", 880, 2.1, 4.2, "tv", ["partner", "near"]),
  G("marktschreier", "Ton & Bild", "ohrstoepsel", "Kopfhörer, sehr klein", "Schon beim Auspacken verloren", 179, 1.3, 3.2, "headphones"),
  G("marktschreier", "Ton & Bild", "platten", "Plattenspieler Knisterfix", "Knistert auch ohne Platte", 430, 1.9, 4, "headphones", ["parent", "partner"]),
  G("marktschreier", "Ton & Bild", "drohne", "Drohne Flieg-in-den-Baum", "Leiter separat erhältlich", 760, 2.2, 3.6, "camera", ["near"]),
  G("marktschreier", "Haushalt", "sauger", "Saugroboter Herr Krümel", "Frisst Socken, bereut nichts", 590, 1.7, 3.8, "zap", ["parent", "partner"]),
  G("marktschreier", "Haushalt", "airfryer", "Heißluftdings XXL", "Macht aus allem Pommes", 189, 1.6, 3.4, "zap"),
  G("marktschreier", "Haushalt", "eis", "Eismaschine Gelato Gerd", "Gerd braucht 40 Minuten. Es lohnt sich", 340, 2, 3.8, "cup", ["partner", "parent"]),
  G("marktschreier", "Haushalt", "toaster", "Toaster mit WLAN", "Schickt dir eine Nachricht, wenn es brennt", 129, 0.9, 2, "zap"),
  G("marktschreier", "Haushalt", "fuss", "Fußmassagegerät", "Kitzelt die ersten zehn Minuten", 210, 1.8, 3.6, "zap", ["parent", "partner"]),
  G("marktschreier", "Handys & Uhren", "klapp", "Klapphandy, wieder modern", "Auflegen macht endlich wieder Spaß", 990, 1.8, 4, "phone"),
  G("marktschreier", "Handys & Uhren", "smart", "Smartwatch Schrittverrat", "Sagt deinem Trainer alles", 430, 1.4, 3.8, "watch"),
  G("marktschreier", "Handys & Uhren", "huelle", "Handyhülle mit Schnur", "Für Leute, die es kennen", 24, 0.6, 1.8, "phone", ["near", "partner"]),
  G("ikeha", "Wohnzimmer", "sofa", "Sofa HÖNGABGÅ", "Aufstehen nicht vorgesehen", 1290, 2.4, 3.6, "sofa"),
  G("ikeha", "Wohnzimmer", "regal", "Regal BILLJARD", "Leicht schräg, wie alle", 89, 0.8, 1.6, "gift"),
  G("ikeha", "Wohnzimmer", "lampe", "Lampe FUNSEL", "Licht: ungefähr", 49, 0.8, 2.2, "zap"),
  G("ikeha", "Wohnzimmer", "teppich", "Teppich FLÜSIG", "Versteckt Krümel seit 1987", 240, 1.1, 2.4, "sofa", ["parent"]),
  G("ikeha", "Wohnzimmer", "sessel", "Ohrensessel OPÅ", "Schnarcht nach drei Minuten", 540, 2, 4, "sofa", ["parent"]),
  G("ikeha", "Schlafen", "bett", "Bett PLÅTT", "Eine Schraube zu viel. Oder zu wenig", 1190, 2.4, 3, "sofa"),
  G("ikeha", "Schlafen", "haenge", "Hängematte UMGEFALLN", "Einsteigen ist eine Sportart", 110, 1.7, 3, "sofa", ["near", "partner"]),
  G("ikeha", "Schlafen", "bettdecke", "Winterdecke BÄRFELL", "Man kommt da nicht mehr raus", 130, 1.2, 2.8, "sofa"),
  G("ikeha", "Küche", "kueche", "Küche SKNUSPER", "Aufbau in nur elf Wochenenden", 8900, 2.8, 2.6, "coffee", ["parent"]),
  G("ikeha", "Küche", "messer", "Messerset AUTSCH", "Pflaster liegen bei", 79, 0.8, 2.2, "gift", ["parent"]),
  G("ikeha", "Küche", "topf", "Topf BRODEL", "Deckel passt auf andere Töpfe", 45, 0.6, 2, "cup", ["parent"]),
  G("ikeha", "Deko", "pflanze", "Zimmerpflanze GIESSMICH", "Sie erinnert dich mit einem Blick", 39, 0.9, 2.8, "flower"),
  G("ikeha", "Deko", "spiegel", "Spiegel SCHICKK", "Lügt freundlich", 120, 0.8, 2.4, "star", ["partner"]),
  G("ikeha", "Deko", "teelichter", "Teelichter, 400 Stück", "Deswegen warst du eigentlich hier", 12, 0.5, 1.4, "star"),
  G("tierischgut", "Hund & Katze", "hundebett", "Hundebett Königsgröße", "Schöner als dein eigenes", 160, 1, 3, "sofa"),
  G("tierischgut", "Hund & Katze", "leine", "Leine mit Taschenlampe", "Zeigt dir, was er da frisst", 42, 0.6, 2, "zap"),
  G("tierischgut", "Hund & Katze", "quietsch", "Quietschhuhn Gertrud", "Du wirst es verstecken", 14, 0.7, 1.8, "duck"),
  G("tierischgut", "Hund & Katze", "trikothund", "Hundetrikot mit deiner Nummer", "Er läuft mehr als der Libero", 38, 1.4, 3.6, "shirt", ["partner", "parent", "near"]),
  G("tierischgut", "Hund & Katze", "kratzbaum", "Kratzbaum, vierstöckig", "Mit Aufzug wäre es ein Penthouse", 220, 1, 2.6, "gift"),
  G("tierischgut", "Garten", "feuerteufel", "Grill Feuerteufel 9000", "Bratwurst ab 400 Grad", 1450, 2.6, 4, "zap", ["parent", "near"]),
  G("tierischgut", "Garten", "zwerg", "Gartenzwerg im Torwartdress", "Hält alles. Bewegt sich nie", 35, 1, 2.4, "trophy", ["parent", "near"]),
  G("tierischgut", "Garten", "pool", "Aufblaspool Olympia", "Drei Züge, dann Rand", 390, 2, 3.2, "cup", ["near", "parent"]),
  G("tierischgut", "Garten", "trampolin", "Trampolin Bandscheibe", "Ab 30 nur noch zuschauen", 520, 2.1, 3.4, "star", ["near"]),
  G("tierischgut", "Garten", "maeher", "Mähroboter Schaf Bernd", "Mäht Muster, die keiner versteht", 1150, 1.8, 3.8, "zap", ["parent"]),
  G("tierischgut", "Garten", "vogel", "Vogelhaus mit Kamera", "Amsel, live und in Farbe", 99, 1.1, 3.4, "duck", ["parent"]),
  G("tierischgut", "Garten", "baum", "Apfelbaum zum Pflanzen", "Erste Ernte: irgendwann", 65, 1, 3.6, "flower", ["parent", "partner"]),
  G("tierischgut", "Draußen", "zelt", "Zelt Zwei Sekunden", "Aufbau zwei Sekunden, Abbau zwei Tage", 180, 1.5, 2.8, "gift", ["near"]),
  G("tierischgut", "Draußen", "ebike", "E-Bike Bergab-Bernhard", "Bergauf hilft er auch", 3900, 2.8, 4.6, "bike", ["parent", "near", "partner"]),
  G("tierischgut", "Draußen", "sup", "Stehpaddelbrett", "Stehen ist optional", 440, 2, 3.4, "bike", ["partner", "near"]),
  G("tierischgut", "Draußen", "angel", "Angel mit Fischfinder", "Er findet sie. Du fängst sie nicht", 260, 1.6, 3, "star", ["parent", "near"]),
];
export const goodOf = (id: string) => GOODS.find((g) => g.id === id);
