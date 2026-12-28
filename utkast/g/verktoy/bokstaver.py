"""Lager bokstaver.js og skrift/google-sans-flex.woff2 fra den fulle skriften.

    pip install fonttools brotli
    python3 bokstaver.py google-sans-flex-latin-full-normal.woff2

bokstaver.js er omrissene av hver bokstav ved noen faste vekter og bredder.
Siden regner ut alt mellom dem selv, så hver bokstav kan endre seg for seg.
Kjøres bare på nytt hvis skriften byttes.
"""
import base64, json, struct, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

TEGN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅabcdefghijklmnopqrstuvwxyzæøåéü0123456789 -–.,&'
VEKT = [1, 400, 1000]
BREDDE = [25, 100, 151]
ut = Path(__file__).resolve().parent.parent
kilde = sys.argv[1]


def utsnitt(tegn, **akser):
    f = TTFont(kilde)
    s = subset.Subsetter(subset.Options(layout_features=['kern', 'mark'], notdef_outline=True, hinting=False))
    s.populate(text=tegn)
    s.subset(f)
    return instancer.instantiateVariableFont(f, akser)


# Omrissene
grunn = utsnitt(TEGN, opsz=144, ROND=0, slnt=0)
kart = grunn.getBestCmap()
navn = {c: kart[ord(c)] for c in TEGN}
tabell, tall = {}, []


def punkter(font, g):
    gl = font['glyf'][g]
    if gl.isComposite():
        k, ender, flagg = gl.getCoordinates(font['glyf'])
    elif gl.numberOfContours > 0:
        k, ender, flagg = gl.coordinates, gl.endPtsOfContours, gl.flags
    else:
        k, ender, flagg = [], [], []
    return list(k), list(ender), [x & 1 for x in flagg]


mastere = []
for v in VEKT:
    for b in BREDDE:
        mastere.append(utsnitt(TEGN, opsz=144, ROND=0, slnt=0, wght=v, wdth=b))

for c, g in navn.items():
    k, ender, flagg = punkter(mastere[0], g)
    tabell[c] = [len(tall), ender, ''.join(map(str, flagg))]
    for m in mastere:
        km, em, _ = punkter(m, g)
        assert len(km) == len(k) and em == ender, c
        tall.append(m['hmtx'][g][0])
        for x, y in km:
            tall += [round(x), round(y)]

os2 = mastere[0]['OS/2']
data = dict(em=mastere[0]['head'].unitsPerEm, vekt=VEKT, bredde=BREDDE, stor=os2.sCapHeight, liten=os2.sxHeight, tegn=tabell,
            tall=base64.b64encode(struct.pack(f'<{len(tall)}h', *tall)).decode())
(ut / 'bokstaver.js').write_text('// Laget av verktoy/bokstaver.py fra Google Sans Flex (SIL Open Font License, se skrift/).\nconst BOKSTAVER = '
                                 + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')

# Skriften til vanlig tekst
f = utsnitt(TEGN + ':;!?«»’()/', opsz=18, ROND=0, slnt=0, wdth=100, wght=(300, 700))
f.flavor = 'woff2'
f.save(ut / 'skrift/google-sans-flex.woff2')
print({k: data[k] for k in ('em', 'stor', 'liten')}, len(tall))
