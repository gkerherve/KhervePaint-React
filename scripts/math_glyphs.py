"""The letters of Latin Modern Math as outlines (src/math/glyphs.json), so an
equation is drawn from paths and needs no font in the SVG, the PDF or on the
computer that opens them. The font is under the GUST Font Licence.

    python3 scripts/math_glyphs.py path/to/latinmodern-math.otf
GPL-3.0-or-later: see LICENSE.
"""
import json, re, sys
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

here = Path(__file__).resolve().parent.parent
font = TTFont(sys.argv[1])
glyphs = font.getGlyphSet()
want = {int(n) for n in re.findall(r'(\d+):\[', (here / 'src/math/fontData.ts').read_text())}
out = {}
for code, name in sorted(font.getBestCmap().items()):
    if code not in want: continue
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyphs[name].draw(pen)
    d = pen.getCommands()
    if d: out[str(code)] = d
(here / 'src/math/glyphs.json').write_text(json.dumps(out, separators=(',', ':')))
print(len(out), 'glyphs')
