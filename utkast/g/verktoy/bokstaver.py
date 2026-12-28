"""Lager bokstaver.js, skrift/tittel.woff2 og ikon.svg fra Anybody.

    pip install fonttools brotli uharfbuzz
    npm pack @fontsource-variable/anybody     (og pakk ut)
    python3 bokstaver.py package

bokstaver.js er omrissene av hver bokstav ved noen faste vekter og bredder. Siden regner ut alt mellom dem selv,
så hver bokstav kan endre seg for seg. Kjøres bare på nytt hvis skriften byttes.
"""
import base64, io, json, struct, sys
from pathlib import Path
import uharfbuzz as hb
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

BOKST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅabcdefghijklmnopqrstuvwxyzæøåéü'
TEGN = BOKST + '0123456789 -–.,&'
# Vektene og breddene som tas med (smal, vanlig, bred), vekten til navnet og til titlene, og hvor tett bokstavene står (tusendeler av skriftstørrelsen)
S = dict(heter='Anybody', fil='anybody-latin-standard-normal.woff2', vekt=[100, 400, 900], bredde=[50, 100, 150], navn=850, tittel=850, tett=0)
ut = Path(__file__).resolve().parent.parent

kilde = TTFont(Path(sys.argv[1]) / 'files' / S['fil'])
kilde.flavor = None
def mester(v, b):
    f = TTFont(io.BytesIO(raa))
    return instancer.instantiateVariableFont(f, dict(wght=v, wdth=b), overlap=False)

b = io.BytesIO(); kilde.save(b); hel = b.getvalue()
# Bare bokstavene vi trenger
f = TTFont(io.BytesIO(hel))
u = subset.Subsetter(subset.Options(layout_features=[], notdef_outline=True, hinting=False)); u.populate(text=TEGN); u.subset(f)
b = io.BytesIO(); f.save(b); raa = b.getvalue()

mastere = [mester(v, w) for v in S['vekt'] for w in S['bredde']]
em = mastere[0]['head'].unitsPerEm
kart, tabell, tall = mastere[0].getBestCmap(), {}, []

def punkter(font, g):
    gl = font['glyf'][g]
    if not gl.numberOfContours: return [], [], []
    k, ender, flagg = gl.getCoordinates(font['glyf'])
    return list(k), list(ender), [x & 1 for x in flagg]

for c in TEGN:
    g = kart[ord(c)]
    k, ender, flagg = punkter(mastere[0], g)
    tabell[c] = [len(tall), ender, ''.join(map(str, flagg))]
    for m in mastere:
        km, endm, _ = punkter(m, g)
        assert len(km) == len(k) and endm == ender, c
        tall.append(m['hmtx'][g][0])
        for x, y in km: tall += [round(x), round(y)]

# Hvor tykk stammen i l er ved hver vekt, i em, så siden vet hvor tynn en bokstav kan bli
def stamme(font):
    pen = DecomposingRecordingPen(font.getGlyphSet()); font.getGlyphSet()[kart[ord('l')]].draw(pen)
    y, x, forrige, start = font['OS/2'].sCapHeight * .45, [], None, None
    for hva, p in pen.value:
        if hva == 'moveTo': forrige = start = p[0]; continue
        for q in (p if p else [start]):
            if q and (forrige[1] - y) * (q[1] - y) < 0: x.append(forrige[0] + (q[0] - forrige[0]) * (y - forrige[1]) / (q[1] - forrige[1]))
            forrige = q or forrige
    return round((max(x) - min(x)) / em, 4)

# Skriftens egen knipning ved vekten navnet har
font = hb.Font(hb.Face(hel)); font.set_variations({'wght': S['navn']})
def bredde(t, kern):
    b = hb.Buffer(); b.add_str(t); b.guess_segment_properties(); hb.shape(font, b, {'kern': kern, 'liga': False, 'clig': False, 'calt': False}); return sum(p.x_advance for p in b.glyph_positions)
knip = {}
for a in BOKST:
    for c in BOKST:
        k = round((bredde(a + c, True) - bredde(a + c, False)) / font.face.upem * 1000)
        if abs(k) > 3: knip[a + c] = k

os2 = mastere[0]['OS/2']
n = len(S['bredde'])
data = dict(navn=S['navn'], tittel=S['tittel'], tett=S['tett'], em=em, vekt=S['vekt'], bredde=[25, 100, 151], stor=os2.sCapHeight,
            stamme=[stamme(mastere[i * n + 1]) for i in range(len(S['vekt']))], knip=knip, tegn=tabell,
            tall=base64.b64encode(struct.pack(f'<{len(tall)}h', *tall)).decode())
fil = ut / 'bokstaver.js'
fil.write_text(f'// Laget av verktoy/bokstaver.py fra {S["heter"]} (SIL Open Font License, se skrift/).\nvar BOKSTAVER = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(fil.stat().st_size // 1024, 'kB', em, data['stor'], data['stamme'], len(knip))


# For sider uten JavaScript: vanlig bredde og navnets vekt
f = TTFont(io.BytesIO(hel))
u = subset.Subsetter(subset.Options(layout_features=['kern'], hinting=False)); u.populate(text=TEGN); u.subset(f)
f = instancer.instantiateVariableFont(f, dict(wght=S['navn'], wdth=100))
f.flavor = 'woff2'; f.save(ut / 'skrift/tittel.woff2')

# Ikonet: T-en, stående på streken
pen, topp, bunn = SVGPathPen(f.getGlyphSet(), ntos=lambda x: f'{x:.1f}'.removesuffix('.0')), 9, 47
maal = BoundsPen(f.getGlyphSet()); f.getGlyphSet()['T'].draw(maal); x0, _, x1, hoy = maal.bounds
k = (bunn - topp) / hoy
f.getGlyphSet()['T'].draw(TransformPen(pen, (k, 0, 0, -k, 32 - (x0 + x1) / 2 * k, bunn)))
(ut / 'ikon.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="#f7efd8" d="M0 0h64v64H0z"/><path fill="#15120c" d="{pen.getCommands()}"/><path d="M0 54H64" stroke="#15120c" stroke-width="2.4"/></svg>\n')
