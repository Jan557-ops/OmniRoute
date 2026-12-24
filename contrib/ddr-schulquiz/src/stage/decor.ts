import type { SubjectId } from '../game/subjects';

/**
 * Kreidezeichnungen je Fach. Alle Zeichnungen liegen auf einer Fläche von 200 × 200.
 * `tabu` prüft Frage und Lösung: Könnte eine Zeichnung einen Hinweis geben, wird sie ausgeblendet.
 */
export interface Sketch {
  paths: string[];
  labels?: [x: number, y: number, text: string, size?: number][];
  tabu: RegExp;
}

const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const e = (x: number, y: number, a: number, b: number) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0`;
const ticks = (n: number, x: number, y: number, dx: number, long: number, short: number) =>
  Array.from({ length: n }, (_, i) => `M${x + i * dx} ${y}v${i % 5 ? short : long}`).join('');
const gear = (x: number, y: number, r: number, n: number) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = (k: number, q: number) => {
      const a = ((i + k) / n) * Math.PI * 2;
      return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
    };
    d += `${i ? 'L' : 'M'}${p(0, r)}L${p(0.12, r * 1.2)}L${p(0.42, r * 1.2)}L${p(0.54, r)}`;
  }
  return `${d}Z`;
};
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}L${x + r * 0.25} ${y - r * 0.25}L${x + r} ${y}L${x + r * 0.25} ${y + r * 0.25}L${x} ${y + r}L${x - r * 0.25} ${y + r * 0.25}L${x - r} ${y}L${x - r * 0.25} ${y - r * 0.25}Z`;

export const DECOR: Record<SubjectId, Sketch[]> = {
  mathematik: [
    { tabu: /koordinat|gerade|parabel|funktion|f\(x\)|steigung|schnittpunkt|extrem|ableitung/i,
      paths: ['M20 180H188M180 174L190 180L180 186', 'M30 190V14M24 24L30 12L36 24', 'M48 52C62 190 118 190 136 40', ticks(6, 54, 176, 24, 8, 8), 'M26 156H34M26 132H34M26 108H34M26 84H34M26 60H34'],
      labels: [[184, 168, 'x', 22], [40, 26, 'y', 22]] },
    { tabu: /zirkel|kreis|radius|durchmesser|\bpi\b|π/i,
      paths: [c(100, 26, 9), 'M94 34L46 168L42 182L52 172L104 38', 'M106 34L152 160L156 176L146 164L98 40', 'M72 104L126 100', 'M42 182A80 80 0 0 0 176 150', 'M96 17V6H104V17'] },
    { tabu: /würfel|quader|volumen|kante|ecke|fläche|dreieck|körper|winkel|quadrat|rechteck/i,
      paths: ['M40 76H122V158H40Z', 'M40 76L78 40H160L122 76', 'M160 40V122L122 158', 'M78 40V122H160M78 122L40 158'] },
    { tabu: /lineal|zentimeter|\bcm\b|\bmm\b|länge|umfang/i,
      paths: ['M10 120L176 46L190 78L24 152Z', ...Array.from({ length: 13 }, (_, i) => `M${20 + i * 12.4} ${115.6 - i * 5.5}l${i % 4 ? 4 : 7} ${i % 4 ? 9 : 16}`)] },
  ],
  deutsch: [
    { tabu: /feder|\btinte|schreib(gerät|werkzeug)/i,
      paths: ['M40 176C70 120 110 60 178 18C176 70 136 126 66 150', 'M40 176L66 150C92 112 124 72 178 18', 'M88 116L82 134M108 92L104 118M130 68L130 94M150 46L154 66', 'M24 186H88'] },
    { tabu: /\bbuch|bücher|roman|lektüre/i,
      paths: ['M100 60C76 38 40 38 18 50V156C42 144 76 146 100 166C124 146 158 144 182 156V50C160 38 124 38 100 60V166', 'M34 72C54 64 72 68 86 78M34 94C54 86 72 90 86 100M34 116C54 108 72 112 86 122M166 72C146 64 128 68 114 78M166 94C146 86 128 90 114 100'] },
    { tabu: /subjekt|prädikat|objekt|satzglied|wortart|nomen|verb|grammat|adverb|fall|kasus|attribut/i,
      paths: ['M20 78H92M112 78H184', 'M56 90V126H148V90', 'M102 126V146'],
      labels: [[20, 64, 'Subjekt', 23], [112, 64, 'Prädikat', 23], [70, 172, 'Satzbau', 21]] },
    { tabu: /buchstabe|alphabet|vokal|konsonant|umlaut|silbe/i,
      paths: ['M8 44H192M8 84H192M8 124H192M8 164H192'], labels: [[22, 116, 'Aa Bb', 54]] },
  ],
  heimatkunde: [
    { tabu: /haus|dach|fachwerk|dorf/i,
      paths: ['M34 92L92 40L150 92', 'M46 84V160H138V84', 'M80 160V120H104V160', 'M58 98H74V114H58ZM112 98H128V114H112Z', 'M118 62V42H130V73', 'M12 160H190', 'M168 160V122', c(168, 102, 21)] },
    { tabu: /wegweiser|wander|richtung/i,
      paths: ['M96 186V18H106V186', 'M106 34H164L182 48L164 62H106Z', 'M96 74H38L20 88L38 102H96Z', 'M118 48H156M46 88H84', 'M70 186H134'] },
    { tabu: /berg|gebirge|gipfel|fichtel|brocken|harz|sonne|\bfluss|fließ|saale|elbe|spree|oder\b.*fluss/i,
      paths: ['M10 158L62 70L92 114L126 52L190 158Z', 'M48 94L62 88L76 94M112 78L126 70L142 80', c(162, 34, 15), 'M162 8V2M186 34H194M180 16L186 10M144 16L138 10', 'M10 172C50 160 90 184 190 168'] },
    { tabu: /blatt|baum|eiche|laub|wald|pflanze/i,
      paths: ['M100 188V60', 'M100 170C70 172 62 152 72 142C48 140 44 116 60 106C42 94 52 70 72 72C70 48 90 34 100 22C110 34 130 48 128 72C148 70 158 94 140 106C156 116 152 140 128 142C138 152 130 172 100 170', 'M100 142L76 122M100 112L74 92M100 142L124 122M100 112L126 92'] },
  ],
  musik: [
    { tabu: /linie|notensystem|violin|bassschl|schlüssel/i,
      paths: ['M6 62H194M6 80H194M6 98H194M6 116H194M6 134H194', 'M52 168C30 166 34 146 48 150M52 168C70 164 58 110 52 62C48 34 66 18 70 32C74 56 30 76 30 106C30 130 66 136 72 116C76 98 50 92 48 108C48 116 52 120 56 120', 'M110 122V70M146 104V52M110 70L146 52'] },
    { tabu: /\bnote|achtel|viertel|sechzehntel|takt|\bschlag|schläge/i,
      paths: [e(56, 150, 18, 13), 'M74 148V42L152 26V132', e(134, 134, 18, 13), 'M74 62L152 46'] },
    { tabu: /geige|gitarre|saite|instrument|cello|laute|streich/i,
      paths: ['M92 96C64 88 54 112 68 124C38 134 46 184 100 184C154 184 162 134 132 124C146 112 136 88 108 96', c(100, 138, 15), 'M92 96V26H108V96', 'M84 12H116V26H84Z', 'M96 26V166M104 26V166', 'M82 166H118'] },
    { tabu: /triangel|schlagzeug|trommel|pauke|instrument|schlaginstr/i,
      paths: [e(100, 74, 66, 22), 'M34 74V144C34 158 64 168 100 168C136 168 166 158 166 144V74', 'M34 92L56 156L78 98L100 168L122 98L144 156L166 92', 'M56 20L104 62M150 14L110 62'] },
  ],
  sport: [
    { tabu: /fußball|\bball|tor\b|elf\b/i,
      paths: [c(100, 100, 74), 'M100 70L128 91L117 124H83L72 91Z', 'M100 70V28M128 91L168 78M117 124L142 160M83 124L58 160M72 91L32 78'] },
    { tabu: /uhr|zeit|sekunde|minute|rekord/i,
      paths: [c(100, 114, 62), c(100, 114, 5), 'M100 114L130 82', 'M90 52V34H110V52M82 34H118V22H82Z', 'M148 66L160 54', 'M100 60V70M154 114H144M100 168V158M46 114H56'] },
    { tabu: /reck|turn|ringe|gerät|barren/i,
      paths: ['M20 20H180', 'M66 20V112M134 20V112', c(66, 130, 18), c(134, 130, 18), 'M36 178H164V190H36Z'] },
    { tabu: /medaille|olymp|gold|sieger|pokal/i,
      paths: ['M62 14L92 78M138 14L108 78M84 14L108 78M116 14L92 78', c(100, 126, 48), c(100, 126, 37), star(100, 126, 24)] },
  ],
  zeichnen: [
    { tabu: /palette|farb|mischen/i,
      paths: ['M100 28C46 28 16 62 16 102C16 146 52 172 92 172C116 172 108 148 120 138C136 126 184 146 184 98C184 56 150 28 100 28Z', c(58, 82, 12), c(92, 60, 12), c(134, 66, 12), c(48, 122, 12), c(82, 146, 9)] },
    { tabu: /pinsel|aquarell|malerei/i,
      paths: ['M166 16L88 112L76 100L150 10Z', 'M88 112C84 134 60 150 30 156C46 138 48 112 76 100', 'M96 90L104 98'] },
    { tabu: /staffelei|leinwand|bild|gemälde|landschaft|horizont/i,
      paths: ['M44 34H156V122H44Z', 'M56 46H144V110H56Z', 'M30 130H170', 'M66 130L38 190M134 130L162 190M100 130V182M100 34V14', 'M58 100C76 74 92 78 104 92C114 78 130 74 142 96'] },
    { tabu: /bleistift|graphit|grafit|stift|härte|skizz/i,
      paths: ['M28 172L44 124L142 26L174 58L76 156Z', 'M44 124L76 156M54 114L86 146', 'M128 40L160 72', 'M34 156L44 166'] },
  ],
  werken: [
    { tabu: /hammer|nagel|nägel|schlag/i,
      paths: ['M34 44H110C132 44 146 54 156 70C138 64 126 70 114 72V80H34Z', 'M66 80L74 186H94L90 80', 'M46 44V80'] },
    { tabu: /säge|sägen|fuchsschwanz|zahn|zähne/i,
      paths: ['M12 74L138 60V122L12 92Z', 'M12 92L20 100L26 95L34 103L40 98L48 106L54 101L62 109L68 104L76 112L82 108L90 115L96 111L104 118L110 114L118 121L124 117L130 123L138 122', 'M138 56C168 48 190 60 188 90C188 122 168 134 138 126Z', e(162, 92, 12, 18)] },
    { tabu: /schraub|gewinde|mutter|\bm8|\bm\d/i,
      paths: ['M100 14L142 38V86L100 110L58 86V38Z', c(100, 62, 22), 'M84 104V182H116V104', 'M84 120L116 128M84 134L116 142M84 148L116 156M84 162L116 170'] },
    { tabu: /hobel|holz|späne|zinken/i,
      paths: ['M18 124H182V154H18Z', 'M56 124L74 84L92 88L86 124', 'M112 124V84C112 66 150 62 154 88C156 104 146 108 144 124', 'M78 84L92 52L104 58L94 88', c(36, 112, 11), 'M8 166H192'] },
  ],
  russisch: [
    { tabu: /buchstabe|alphabet|kyrill/i, paths: ['M8 124H192M8 154H192M8 60H192'], labels: [[14, 112, 'Жж Фф', 50]] },
    { tabu: /matr[jy]oschka|puppe|матрёшка/i,
      paths: ['M100 16C66 16 58 42 62 64C38 88 40 178 62 184H138C160 178 162 88 138 64C142 42 134 16 100 16Z', c(100, 54, 24), 'M62 64C80 90 120 90 138 64', 'M92 52V54M108 52V54M94 64C98 68 102 68 106 64', c(100, 134, 15), 'M100 112V119M100 149V156M78 134H85M115 134H122M84 118L89 123M111 145L116 150M116 118L111 123M89 145L84 150'] },
    { tabu: /samowar|самовар|\btee|чай/i,
      paths: ['M62 62C40 84 48 130 76 140H124C152 130 160 84 138 62Z', 'M72 62H128M82 62V46H118V62M92 46C92 30 108 30 108 46', 'M76 140L66 160H134L124 140M58 160H142V172H58Z', 'M56 80C32 78 32 108 52 108M144 80C168 78 168 108 148 108', 'M100 112H112V126M96 104H116'] },
    { tabu: /\bbuch|книг|читать|lesen|словарь/i,
      paths: ['M40 26H150C160 26 164 32 164 40V176H54C44 176 40 170 40 162Z', 'M40 162C40 152 46 148 54 148H164', 'M62 52H142V92H62Z'], labels: [[74, 82, 'АБВ', 30]] },
  ],
  geschichte: [
    { tabu: /\d{3,4}|jahrhundert|wann|jahr/i,
      paths: ['M10 104H184M176 97L188 104L176 111', 'M34 90V118M76 90V118M118 90V118M160 90V118'],
      labels: [[14, 80, '1417', 22], [56, 146, '1683', 22], [98, 80, '1754', 22], [138, 146, '1826', 22]] },
    { tabu: /urkunde|vertrag|verfassung|gesetz|dokument|\bakte|frieden/i,
      paths: ['M48 30H156C172 30 172 52 156 52H146V160C146 176 130 180 122 170H34C24 170 24 152 38 152H48Z', 'M48 30C36 30 36 52 52 52H146', 'M64 74H130M64 90H130M64 106H118M64 122H126', c(124, 142, 11)] },
    { tabu: /säule|tempel|griech|röm|rom\b|athen|antik/i,
      paths: ['M18 66L100 20L182 66Z', 'M26 66H174V78H26Z', 'M40 78V154M56 78V154M92 78V154M108 78V154M144 78V154M160 78V154', 'M30 154H170V166H30ZM18 166H182V180H18Z'] },
    { tabu: /burg|ritter|mittelalter|schloss|wartburg|luther|mauer/i,
      paths: ['M30 180V64H40V54H50V64H60V54H70V64H80V180', 'M120 180V64H130V54H140V64H150V54H160V64H170V180', 'M80 112H90V102H100V112H110V102H120', 'M86 180V150C86 130 114 130 114 150V180', 'M55 84V102M145 84V102', 'M14 180H186'] },
  ],
  geografie: [
    { tabu: /kompass|himmelsrichtung|windrose|nord|süd|\bost|west/i,
      paths: [c(100, 100, 78), c(100, 100, 66), 'M100 30L114 86L170 100L114 114L100 170L86 114L30 100L86 86Z', 'M100 30V170M30 100H170'] },
    { tabu: /globus|erdkugel|äquator|breitengrad|längengrad|meridian|zeitzone|erdachse|wendekreis/i,
      paths: [c(98, 84, 60), e(98, 84, 26, 60), 'M38 84H158M47 54H149M47 114H149', 'M124 12C176 40 178 122 126 156L98 160V178', 'M62 188C70 176 126 176 134 188Z'] },
    { tabu: /insel|karte|maßstab|küste|legende/i,
      paths: ['M12 40L70 24L130 40L188 24V160L130 176L70 160L12 176Z', 'M70 24V160M130 40V176', 'M30 122C46 96 62 116 84 98C106 82 112 112 150 74', 'M146 62L162 78M162 62L146 78', 'M30 66C40 56 52 60 56 72C48 82 34 80 30 66'] },
    { tabu: /berg|gebirge|gipfel|höchst|vulkan|alpen|anden|himalaya|höhenlinie/i,
      paths: ['M20 150C24 92 74 48 124 58C172 66 188 120 164 154C126 182 50 184 20 150Z', 'M46 142C50 104 88 74 124 82C154 88 162 122 146 142C116 160 70 162 46 142Z', 'M74 134C78 112 100 98 120 104C138 110 138 128 126 136C110 144 88 146 74 134Z', 'M98 122L106 114L114 122Z'] },
  ],
  biologie: [
    { tabu: /blüte|blume|pflanz|stempel|staub|photosyn|fotosyn|bestäub|wurzel|spross/i,
      paths: ['M100 188V92', c(100, 62, 13), 'M100 49C90 24 110 24 100 49M112 56C136 44 138 62 113 64M108 73C126 92 110 102 101 76M92 73C74 92 90 102 99 76M88 56C64 44 62 62 87 64', 'M100 156C72 156 58 138 56 122C82 122 98 136 100 156M100 140C128 140 142 122 144 106C118 106 102 122 100 140', 'M100 188C90 192 82 188 76 194M100 188C110 192 118 188 124 194'] },
    { tabu: /mikroskop|zelle|bakteri|einzeller/i,
      paths: ['M88 20L112 10L144 86L120 96Z', 'M82 8L108 -2L112 10L88 20Z', 'M124 94L130 110L144 104L138 90', 'M112 30C176 40 184 128 130 156', 'M76 124H150V132H76Z', 'M112 132V156M52 156H166C172 156 172 174 166 174H52C46 174 46 156 52 156Z'] },
    { tabu: /schmetterling|insekt|raupe|falter|metamorph/i,
      paths: ['M100 60V150', 'M100 78C74 20 16 32 28 74C34 98 72 102 100 98C128 102 166 98 172 74C184 32 126 20 100 78', 'M100 100C62 102 42 126 58 148C74 168 96 142 100 118C104 142 126 168 142 148C158 126 138 102 100 100', 'M100 60C94 44 86 38 78 36M100 60C106 44 114 38 122 36', c(58, 66, 9), c(142, 66, 9)] },
    { tabu: /knochen|skelett|wirbel|gelenk|hand|finger/i,
      paths: ['M48 40C30 26 18 46 32 56C18 66 32 86 48 72L132 146C126 166 148 178 156 162C174 172 186 150 168 142C176 124 156 116 146 130L62 58C70 40 54 28 48 40Z'] },
  ],
  physik: [
    { tabu: /schalt|strom|spannung|widerstand|ohm|volt|ampere|batterie|elektr|ladung|lampe/i,
      paths: ['M30 50H84M116 50H170V150H122M78 150H30V50', c(100, 50, 16), 'M89 39L111 61M111 39L89 61', 'M92 134V166M108 142V158M92 150H78M108 150H122', 'M170 84L186 116', c(170, 82, 3), c(170, 118, 3)] },
    { tabu: /pendel|schwing|periode|frequenz|hertz/i,
      paths: ['M46 18H154M54 18L46 8M74 18L66 8M94 18L86 8M114 18L106 8M134 18L126 8', 'M100 18L146 140', c(152, 154, 16), 'M100 18V150', 'M56 146C80 166 118 168 134 160', 'M100 60C108 60 114 58 116 58'] },
    { tabu: /magnet|\bpol\b|feldlinie|kompass|tesla|induktion/i,
      paths: ['M48 176V96C48 28 152 28 152 96V176H118V98C118 70 82 70 82 98V176Z', 'M48 146H82M118 146H152', 'M64 188C64 198 136 198 136 188', 'M28 160C14 120 16 80 34 52M172 160C186 120 184 80 166 52'] },
    { tabu: /hebel|waage|gewicht|kraft|masse|gleichgewicht|drehmoment|newton/i,
      paths: ['M100 30V168M66 178H134L122 168H78Z', 'M28 58L172 46', c(100, 28, 7), 'M28 58L12 108H44ZM12 108C16 124 40 124 44 108', 'M172 46L156 96H188ZM156 96C160 112 184 112 188 96'] },
  ],
  chemie: [
    { tabu: /reagenz|glas|gefäß|labor/i,
      paths: ['M50 24H82M56 24V146C56 164 76 164 76 146V24M56 92H76', 'M90 24H122M96 24V146C96 164 116 164 116 146V24M96 70H116', 'M130 24H162M136 24V146C136 164 156 164 156 146V24M136 112H156', 'M36 48H176M36 178H176M36 48V178M176 48V178', c(106, 92, 3), c(108, 112, 4)] },
    { tabu: /periodensystem|element|ordnungszahl|hauptgruppe|\bgruppe|\bsymbol|halogen|edelgas|metall/i,
      paths: ['M14 34H32V160H14ZM14 52H50V160M32 52V160M50 88H158M50 88V160M68 88V160M86 88V160M104 88V160M122 88V160M140 52V160M140 52H194V160M158 52V160M176 34H194V160M176 34V160', 'M14 70H50M140 70H194M14 88H50M140 88H194M14 106H194M14 124H194M14 142H194M14 160H194'] },
    { tabu: /benzol|ring|molekül|organ|kohlenwasserstoff|bindung|alkan|alken|aromat|struktur|ethan|methan/i,
      paths: ['M70 52L106 72V114L70 134L34 114V72Z', 'M106 72L142 52L178 72V114L142 134L106 114', 'M70 134V168M178 114L194 124', c(70, 178, 9)] },
    { tabu: /kolben|erlenmeyer|destill|gefäß|lösung.*herstell|titr|indikator|säure|base/i,
      paths: ['M80 18H120M86 18V78L36 164C30 176 38 184 48 184H152C162 184 170 176 164 164L114 78V18', 'M56 130C76 120 92 140 112 130C126 124 138 130 145 132', c(84, 156, 6), c(112, 162, 9), c(102, 146, 4)] },
  ],
  staatsbuergerkunde: [
    { tabu: /zeitung|presse|neues deutschland|medien/i,
      paths: ['M24 34H156V168H34C28 168 24 164 24 158Z', 'M156 60H178V156C178 172 156 172 156 156', 'M40 50H140V72H40Z', 'M40 88H86V124H40ZM98 90H140M98 104H140M98 118H140M40 138H140M40 152H128'] },
    { tabu: /wahl|wähl|stimm/i,
      paths: ['M40 88H160V180H40Z', 'M78 88H122M78 96H122V88', 'M80 88L88 24H140L134 88', 'M100 46H126M98 60H124', 'M40 108H160'] },
    { tabu: /fahne|flagge|banner|staatssymbol|wappen/i,
      paths: ['M48 14V190M40 190H58', c(48, 10, 5), 'M48 26C84 8 112 48 172 26V104C112 126 84 86 48 104Z'] },
    { tabu: /recht|gesetz|verfassung|gericht|paragra|artikel|grundgesetz/i,
      paths: ['M20 30H180V176H20Z', 'M36 46H164V160H36Z'], labels: [[74, 138, '§', 92]] },
  ],
  polytechnik: [
    { tabu: /zahnrad|getriebe|übersetz|untersetz|drehzahl|reduziert|welle/i,
      paths: [gear(76, 82, 42, 12), c(76, 82, 12), gear(145, 139, 26, 8), c(145, 139, 8)] },
    { tabu: /schlüssel|schraub|mutter/i,
      paths: ['M40 30C22 42 22 70 42 82C52 88 62 86 70 84L128 142C124 162 140 180 160 176L142 158L154 142L174 154C178 136 162 120 144 124L86 66C92 44 74 24 52 26L68 44L58 58Z'] },
    { tabu: /messschieber|schieblehre|mess|toleranz|nonius|bohrung/i,
      paths: ['M20 58H186V78H60V128L42 104V78H20Z', 'M76 50H124V86H92V130L76 108Z', ticks(12, 70, 58, 9.5, 10, 6), 'M42 58V36L52 50V58M84 50V34L76 42V50'] },
    { tabu: /elektr|strom|stecker|schutz|spannung/i,
      paths: ['M62 74H138V104C138 136 118 148 100 148C82 148 62 136 62 104Z', 'M80 74V38M120 74V38', 'M100 148C100 178 134 164 134 192'] },
  ],
  astronomie: [
    { tabu: /sternbild|\bstern|polaris|wagen|orion|kassiopeia/i,
      paths: [star(24, 58, 9), star(66, 36, 7), star(104, 74, 10), star(150, 52, 7), star(170, 112, 9), star(122, 146, 8), 'M32 54L58 39M72 41L97 68M112 71L143 54M152 60L167 103M162 117L130 142M106 84L120 137'] },
    { tabu: /saturn|planet|\bring|jupiter|gasries/i,
      paths: [c(100, 96, 44), 'M58 110C6 144 14 158 82 126C150 94 206 50 184 44C176 40 160 48 140 62', 'M62 78C84 92 116 92 140 78M60 114C84 124 112 124 136 114'] },
    { tabu: /umlauf|bahn|planet|sonnensystem|kepler|sonne|ellip|heliozent/i,
      paths: [c(100, 100, 14), e(100, 100, 46, 24), e(100, 100, 88, 48), c(146, 100, 5), c(38, 66, 8), 'M100 78V70M100 122V130M78 100H70M122 100H130'] },
    { tabu: /rakete|sputnik|satellit|raumfahr|kosmonaut|gagarin|jähn|sojus|wostok|mond|apollo|raumschiff|all\b|raumstation/i,
      paths: ['M112 20C142 44 146 92 134 132H90C78 92 82 44 112 20Z', c(112, 72, 13), 'M90 100L66 134V156L92 132M134 100L158 134V156L132 132', 'M98 132L102 160L112 146L122 160L126 132', 'M40 180C70 168 90 186 112 178C140 168 160 184 184 176'] },
  ],
};

/** Zeichnungen, die zur aktuellen Frage keinerlei Hinweis enthalten. */
export function safeSketches(subject: SubjectId, question: string, answer: string): (Sketch | null)[] {
  const all = `${question} ${answer}`;
  const plain = all.toLowerCase();
  return DECOR[subject].map((s) =>
    s.tabu.test(all) || s.labels?.some(([, , t]) => t.length > 1 && plain.includes(t.toLowerCase())) ? null : s);
}
