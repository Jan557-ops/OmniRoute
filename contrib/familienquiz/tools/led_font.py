"""Erzeugt die LED-Punktmatrix-Schrift "Halo LED" (assets/fonts/halo-led.woff2).

Eigenes Raster: 5 Punkte breit, 7 hoch, dazu 2 Reihen für Akzente oben und
2 für Ogonek/Unterlängen unten. Aufruf: python tools/led_font.py  (braucht fonttools + brotli)
"""
import json, os, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

P = 100          # Punktabstand in Font-Einheiten
R = 43           # Punktradius
ROWS = 11        # 2 Akzent + 7 Buchstabe + 2 unten
EM = P * ROWS

G = {
 "A": ".###. #...# #...# ##### #...# #...# #...#", "B": "####. #...# #...# ####. #...# #...# ####.",
 "C": ".###. #...# #.... #.... #.... #...# .###.", "D": "####. #...# #...# #...# #...# #...# ####.",
 "E": "##### #.... #.... ####. #.... #.... #####", "F": "##### #.... #.... ####. #.... #.... #....",
 "G": ".###. #...# #.... #.### #...# #...# .###.", "H": "#...# #...# #...# ##### #...# #...# #...#",
 "I": "### .#. .#. .#. .#. .#. ###", "J": "..### ...#. ...#. ...#. ...#. #..#. .##..",
 "K": "#...# #..#. #.#.. ##... #.#.. #..#. #...#", "L": "#... #... #... #... #... #... ####",
 "M": "#...# ##.## #.#.# #.#.# #...# #...# #...#", "N": "#...# ##..# ##..# #.#.# #..## #..## #...#",
 "O": ".###. #...# #...# #...# #...# #...# .###.", "P": "####. #...# #...# ####. #.... #.... #....",
 "Q": ".###. #...# #...# #...# #.#.# #..#. .##.#", "R": "####. #...# #...# ####. #.#.. #..#. #...#",
 "S": ".#### #.... #.... .###. ....# ....# ####.", "T": "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
 "U": "#...# #...# #...# #...# #...# #...# .###.", "V": "#...# #...# #...# #...# #...# .#.#. ..#..",
 "W": "#...# #...# #...# #.#.# #.#.# ##.## #...#", "X": "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
 "Y": "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..", "Z": "##### ....# ...#. ..#.. .#... #.... #####",
 "Ł": ".#... .#... .#.#. .##.. ##... .#... .####", "ß": ".##.. #..#. #..#. #.##. #...# #...# #.##.",
 "0": ".###. #...# #...# #...# #...# #...# .###.", "1": "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
 "2": ".###. #...# ....# ...#. ..#.. .#... #####", "3": "##### ...#. ..#.. ...#. ....# #...# .###.",
 "4": "...#. ..##. .#.#. #..#. ##### ...#. ...#.", "5": "##### #.... ####. ....# ....# #...# .###.",
 "6": "..##. .#... #.... ####. #...# #...# .###.", "7": "##### ....# ...#. ..#.. .#... .#... .#...",
 "8": ".###. #...# #...# .###. #...# #...# .###.", "9": ".###. #...# #...# .#### ....# ...#. .##..",
 ".": ". . . . . . #", ",": ".. .. .. .. .. .# .# #.", ":": ". . # . . # .", ";": ".. .. .# .. .. .# .# #.",
 "!": "# # # # # . #", "?": ".###. #...# ....# ...#. ..#.. ..... ..#..", "-": "... ... ... ### ... ... ...",
 "+": "..... ..#.. ..#.. ##### ..#.. ..#.. .....", "=": ".... .... #### .... #### .... ....",
 "/": "....# ....# ...#. ..#.. .#... #.... #....", "(": "..# .#. #.. #.. #.. .#. ..#", ")": "#.. .#. ..# ..# ..# .#. #..",
 "&": ".##.. #..#. #.#.. .#... #.#.# #..#. .##.#", "'": "# # . . . . .", '"': "#.# #.# ... ... ... ... ...",
 "%": "##..# ##..# ...#. ..#.. .#... #..## #..##", "€": "..### .#... ##### .#... ##### .#... ..###",
 "×": "..... ..... #...# .#.#. ..#.. .#.#. #...#", "·": ". . . # . . .", "•": ".. .. ## ## .. .. ..",
 "…": "..... ..... ..... ..... ..... ..... #.#.#", "→": "..... ..#.. ...#. ##### ...#. ..#.. .....",
 "←": "..... ..#.. .#... ##### .#... ..#.. .....", "_": "..... ..... ..... ..... ..... ..... #####",
 "✕": "#...# #...# .#.#. ..#.. .#.#. #...# #...#", "*": "..... #.#.# .###. ##### .###. #.#.# .....",
 "–": ".... .... .... #### .... .... ....", "’": "# # . . . . .", "„": "... ... ... ... ... #.# #.#", "“": "#.# #.# ... ... ... ... ...", "”": "#.# #.# ... ... ... ... ...",
}
# Zusammengesetzte Zeichen: Zusatzpunkte als (Spalte, Reihe); Reihe -2/-1 oben, 7/8 unten
ACUTE = [(3, -2), (2, -1)]
UML = [(1, -2), (3, -2)]
OGO = [(3, 7), (4, 8)]
C = {"Ä": ("A", UML), "Ö": ("O", UML), "Ü": ("U", UML), "Ą": ("A", [(4, 7), (5, 8)]), "Ę": ("E", [(3, 7), (4, 8)]),
     "Ć": ("C", ACUTE), "Ń": ("N", ACUTE), "Ó": ("O", ACUTE), "Ś": ("S", ACUTE), "Ź": ("Z", ACUTE), "Ż": ("Z", [(2, -2)]), "É": ("E", ACUTE)}

def dots(ch):
    if ch in C:
        base, extra = C[ch]
        d, w = dots(base)
        d = d + extra
        return d, max(w, max(x for x, _ in extra) + 1)
    rows = G[ch].split()
    w = len(rows[0])
    return [(x, y) for y, r in enumerate(rows) for x, c in enumerate(r) if c == "#"], w

K = 0.4142 * R
def circle(pen, cx, cy):
    # Achteck aus quadratischen Kurven, im Uhrzeigersinn
    pen.moveTo((cx, cy + R))
    pen.qCurveTo((cx + K, cy + R), (cx + R, cy + K), (cx + R, cy))
    pen.qCurveTo((cx + R, cy - K), (cx + K, cy - R), (cx, cy - R))
    pen.qCurveTo((cx - K, cy - R), (cx - R, cy - K), (cx - R, cy))
    pen.qCurveTo((cx - R, cy + K), (cx - K, cy + R), (cx, cy + R))
    pen.closePath()

DESC = 2 * P
def y_of(row): return EM - DESC - (row + 2) * P - P / 2   # Reihe -2 ganz oben, 8 ganz unten

glyphs, adv, cmap, widths = {}, {}, {}, {}
def add(name, ds, w, codes):
    pen = TTGlyphPen(None)
    for x, y in ds: circle(pen, x * P + P / 2, y_of(y))
    glyphs[name] = pen.glyph(); adv[name] = (w * P, 0)
    for c in codes: cmap[c] = name

add(".notdef", [(x, y) for x in range(5) for y in range(7)], 6, [])
add("space", [], 4, [0x20, 0xA0]); widths[" "] = 4
add("column", [(0, y) for y in range(-2, 9)], 1, [0x2588])   # unbeleuchtete Matrixspalte
for ch in list(G) + list(C):
    ds, w = dots(ch)
    codes = {ord(ch)}
    if ch == "ß": codes.add(0x1E9E)
    elif len(ch.lower()) == 1: codes.add(ord(ch.lower()))
    add("u%04X" % ord(ch), ds, w + 1, codes); widths[ch] = w + 1

fb = FontBuilder(EM, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(adv)
fb.setupHorizontalHeader(ascent=EM - DESC, descent=-DESC)
fb.setupNameTable({"familyName": "Halo LED", "styleName": "Regular", "licenseDescription": "Eigenes Werk, frei verwendbar (CC0)."})
fb.setupOS2(sTypoAscender=EM - DESC, sTypoDescender=-DESC, sTypoLineGap=0, usWinAscent=EM - DESC, usWinDescent=DESC, fsSelection=0x40 | 0x80)
fb.setupPost()
fb.font.flavor = "woff2"
here = os.path.dirname(os.path.abspath(__file__))
fb.save(os.path.join(here, "../assets/fonts/halo-led.woff2"))
with open(os.path.join(here, "../js/led-widths.js"), "w", encoding="utf-8") as f:
    f.write("/* Erzeugt von tools/led_font.py: Zeichenbreiten in Matrixpunkten (Zeichenhöhe: 11 Punkte). */\n(globalThis.HH = globalThis.HH || {}).ledWidths = " + json.dumps(widths, ensure_ascii=False) + ";\n")
