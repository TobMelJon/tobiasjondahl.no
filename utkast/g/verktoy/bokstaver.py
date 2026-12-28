"""Lager bokstavfilene til de store ordene på siden.

    pip install fonttools brotli uharfbuzz
    python3 bokstaver.py <mappe med skriftene> [navn ...]

Skriftene hentes fra npm: @fontsource-variable/<navn>, pakket ut i <mappe>/<navn>/package.
En bokstavfil er omrissene av hver bokstav ved noen faste vekter og bredder. Siden regner ut alt mellom dem selv,
så hver bokstav kan endre seg for seg. Kjøres bare på nytt hvis en skrift byttes.
"""
import base64, io, json, struct, sys
from pathlib import Path
import uharfbuzz as hb
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

BOKST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅabcdefghijklmnopqrstuvwxyzæøåéü'
TEGN = BOKST + '0123456789 -–.,&'
# fil, faste akser, vektene som tas med, breddene (smal, vanlig, bred; ett tall er strekk for skrifter uten egen bredde),
# vekten til navnet og til titlene, og hvor tett bokstavene står (tusendeler av skriftstørrelsen)
SKRIFTER = json.loads((Path(__file__).parent / 'skrifter.json').read_text(encoding='utf-8'))
ut = Path(__file__).resolve().parent.parent


def lag(navn, mappe):
    s = SKRIFTER[navn]
    kilde = TTFont(mappe / navn / 'package/files' / s['fil'])
    kilde.flavor = None
    har = {a.axisTag for a in kilde['fvar'].axes}
    fast, breddeakse = s.get('fast', {}), 'wdth' in har

    def mester(v, b):
        f = TTFont(io.BytesIO(raa))
        return instancer.instantiateVariableFont(f, {**fast, 'wght': v, **({'wdth': b} if breddeakse else {})}, overlap=False)

    b = io.BytesIO(); kilde.save(b); hel = b.getvalue()
    # Bare bokstavene vi trenger
    f = TTFont(io.BytesIO(hel))
    u = subset.Subsetter(subset.Options(layout_features=[], notdef_outline=True, hinting=False)); u.populate(text=TEGN); u.subset(f)
    b = io.BytesIO(); f.save(b); raa = b.getvalue()

    mastere = [(mester(v, w), 1 if breddeakse else w) for v in s['vekt'] for w in s['bredde']]
    em = mastere[0][0]['head'].unitsPerEm
    kart, tabell, tall = mastere[0][0].getBestCmap(), {}, []

    def punkter(font, g):
        gl = font['glyf'][g]
        if not gl.numberOfContours: return [], [], []
        k, ender, flagg = gl.getCoordinates(font['glyf'])
        return list(k), list(ender), [x & 1 for x in flagg]

    for c in TEGN:
        g = kart[ord(c)]
        k, ender, flagg = punkter(mastere[0][0], g)
        tabell[c] = [len(tall), ender, ''.join(map(str, flagg))]
        for m, strekk in mastere:
            km, endm, _ = punkter(m, g)
            assert len(km) == len(k) and endm == ender, c
            tall.append(round(m['hmtx'][g][0] * strekk))
            for x, y in km: tall += [round(x * strekk), round(y)]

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
    font = hb.Font(hb.Face(hel)); font.set_variations({**fast, 'wght': s['navn']})
    def bredde(t, kern):
        b = hb.Buffer(); b.add_str(t); b.guess_segment_properties(); hb.shape(font, b, {'kern': kern, 'liga': False, 'clig': False, 'calt': False}); return sum(p.x_advance for p in b.glyph_positions)
    knip = {}
    for a in BOKST:
        for c in BOKST:
            k = round((bredde(a + c, True) - bredde(a + c, False)) / font.face.upem * 1000)
            if abs(k) > 3: knip[a + c] = k
    knip.update(s.get('knip', {}))

    os2 = mastere[0][0]['OS/2']
    n = len(s['bredde'])
    data = dict(navn=s['navn'], tittel=s['tittel'], tett=s.get('tett', 0), em=em, vekt=s['vekt'], bredde=[25, 100, 151], stor=os2.sCapHeight,
                stamme=[stamme(mastere[i * n + 1][0]) for i in range(len(s['vekt']))], knip=knip, tegn=tabell,
                tall=base64.b64encode(struct.pack(f'<{len(tall)}h', *tall)).decode())
    fil = ut / f'bokstaver-{navn}.js'
    fil.write_text(f'// Laget av verktoy/bokstaver.py fra {s["heter"]} (SIL Open Font License, se skrift/).\nvar BOKSTAVER = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    print(navn, fil.stat().st_size // 1024, 'kB', em, data['stor'], data['stamme'], len(knip))


for navn in sys.argv[2:] or SKRIFTER: lag(navn, Path(sys.argv[1]))

# Reserven for sider uten JavaScript: den første skriften i vanlig bredde og navnets vekt
navn, s = next(iter(SKRIFTER.items()))
f = TTFont(Path(sys.argv[1]) / navn / 'package/files' / s['fil'])
u = subset.Subsetter(subset.Options(layout_features=['kern'], hinting=False)); u.populate(text=TEGN); u.subset(f)
f = instancer.instantiateVariableFont(f, {**s.get('fast', {}), 'wght': s['navn'], 'wdth': 100})
f.flavor = 'woff2'; f.save(ut / 'skrift/tittel.woff2')
