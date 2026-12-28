"""Lager kontakt/bokstaver-latin1.js og kontakt/bokstaver-resten.js: resten av de latinske bokstavene i Anybody, for navn med ä, ł, š, ễ og slikt.

Kontaktsiden henter dem først når noen skriver en slik bokstav. Kjøres som bokstaver.py:
    python3 flere.py package
"""
import base64, io, json, re, struct, sys, unicodedata
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROT = Path(__file__).resolve().parents[3]
harfra = re.search(r'var BOKSTAVER = (.*);', (ROT / 'forside/bokstaver.js').read_text('utf-8'))
har = set(json.loads(harfra[1])['tegn'])
tegn, tall = {}, []
for del_ in ['latin', 'latin-ext', 'vietnamese']:
    raa = (Path(sys.argv[1]) / f'files/anybody-{del_}-standard-normal.woff2').read_bytes()
    kart = TTFont(io.BytesIO(raa)).getBestCmap()
    vil = [c for c in map(chr, kart) if c not in har and c not in tegn and c not in 'ªºŉ' and (c in "'’()/" or (unicodedata.category(c) in ('Lu', 'Ll') and (ord(c) < 0x180 or c in 'ƠơƯưȘșȚțẞƏəǦǧ' or 0x1EA0 <= ord(c) < 0x1F00)))]
    if not vil: continue
    mastere = [instancer.instantiateVariableFont(TTFont(io.BytesIO(raa)), dict(wght=v, wdth=b), overlap=False) for v in [100, 400, 900] for b in [50, 100, 150]]
    assert mastere[0]['head'].unitsPerEm == 2000
    for c in vil:
        g = kart[ord(c)]
        k, ender, flagg = mastere[0]['glyf'][g].getCoordinates(mastere[0]['glyf'])
        tegn[c] = [len(tall), list(ender), ''.join(str(x & 1) for x in flagg)]
        for m in mastere:
            km, endm, _ = m['glyf'][g].getCoordinates(m['glyf'])
            assert len(km) == len(k) and list(endm) == list(ender), c
            tall.append(m['hmtx'][g][0])
            for x, y in km: tall += [round(x), round(y)]
for navn, med in [('bokstaver-latin1', lambda c: ord(c) < 256 or c == '’'), ('bokstaver-resten', lambda c: ord(c) > 255 and c != '’')]:
    ut, mine = [], {}
    for c, (fra, ender, flagg) in tegn.items():
        if not med(c): continue
        mine[c] = [len(ut), ender, flagg]; ut += tall[fra:fra + 9 * (1 + 2 * len(flagg))]
    fil = ROT / f'kontakt/{navn}.js'
    fil.parent.mkdir(exist_ok=True)
    fil.write_text('// Laget av verktoy/flere.py fra Anybody (SIL Open Font License, se forside/skrift/).\nSkrift.utvid(' + json.dumps(dict(tegn=mine, tall=base64.b64encode(struct.pack(f'<{len(ut)}h', *ut)).decode()), ensure_ascii=False, separators=(',', ':')) + ');\n', encoding='utf-8')
    print(len(mine), fil.stat().st_size // 1024, 'kB', max(len(x[2]) for x in mine.values()), 'punkter')
