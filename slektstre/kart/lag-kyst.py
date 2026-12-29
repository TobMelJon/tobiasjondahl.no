# Lager kyst.json til kartet på Steder. Trengs bare når kystlinjen skal lages på nytt:
#   npm pack world-atlas && tar xzf world-atlas-*.tgz
#   pip download --no-deps basemap-data-hires && unzip basemap_data_hires-*.whl
#   pip install shapely && python3 slektstre/kart/lag-kyst.py package mpl_toolkits/basemap_data
# Verden er fra Natural Earth (fri bruk): globusen langt ute i 1:110 mill., resten i 1:50 mill. og Norge i 1:10 mill.
# Vestlandet, fra Jæren til Stad, er fra GSHHG (Wessel og Smith, LGPL), for i Natural Earth er ikke engang Askøy en øy.
import array, json, sys, pathlib
from shapely.geometry import Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union, linemerge

rot, gshhg = map(pathlib.Path, sys.argv[1:3])

def les(fil, navn):
    t = json.load(open(rot / fil)); (sx, sy), (tx, ty) = t['transform']['scale'], t['transform']['translate']
    buer = []
    for b in t['arcs']:
        x = y = 0; ut = []
        for dx, dy in b: x += dx; y += dy; ut.append((x * sx + tx, y * sy + ty))
        buer.append(ut)
    def ring(ider):
        ut = []
        for i in ider: b = buer[i] if i >= 0 else buer[~i][::-1]; ut += b[1:] if ut else b
        # Ringer over datolinjen skal henge sammen (190° i stedet for -170°), og den rundt Sydpolen lukkes ved polen
        for i in range(1, len(ut)): x, y = ut[i]; ut[i] = (x + 360 * round((ut[i - 1][0] - x) / 360), y)
        midt = 360 * round((min(x for x, _ in ut) + max(x for x, _ in ut)) / 720); ut = [(x - midt, y) for x, y in ut]
        return ut + [(ut[-1][0], -90), (ut[0][0], -90)] if abs(ut[-1][0] - ut[0][0]) > 180 else ut
    geo = []
    for g in t['objects'][navn]['geometries']:
        flater = [g['arcs']] if g['type'] == 'Polygon' else g.get('arcs', [])
        geo.append(unary_union([Polygon(ring(f[0])).buffer(0).difference(unary_union([Polygon(ring(h)).buffer(0) for h in f[1:]])) for f in flater]))
    return geo

def vestlandet(rute):
    ut = []
    with open(gshhg / 'gshhs_f.dat', 'rb') as data:
        for linje in open(gshhg / 'gshhsmeta_f.dat'):
            d = linje.split(); slag, areal, n, sor, nord, fra, lengde = int(d[0]), float(d[1]), int(d[2]), float(d[3]), float(d[4]), int(d[5]), int(d[6])
            if slag != 1 or nord < rute.bounds[1] or sor > rute.bounds[3] or 0 <= areal < .08: continue
            data.seek(fra); t = array.array('f', data.read(lengde)); p = list(zip(t[::2], t[1::2]))
            if n < 4 or max(x for x, _ in p) < rute.bounds[0] or min(x for x, _ in p) > rute.bounds[2]: continue
            ut.append(Polygon(p).buffer(0).intersection(rute))
    return unary_union(ut)

VEST, NORGE = box(4.3, 58.6, 7.9, 62.3), box(3.5, 57.7, 31.6, 71.6)
grov, fin = unary_union(les('land-50m.json', 'land')), unary_union(les('land-10m.json', 'land')).intersection(NORGE)
fin = unary_union([vestlandet(VEST).simplify(.0014), fin.difference(VEST).simplify(.008)])
land = unary_union([grov.difference(NORGE).simplify(.04), fin]).buffer(0)
lett = unary_union(les('land-110m.json', 'land'))

# Landegrensene: der to land møtes
folk = [g for g in les('countries-50m.json', 'countries') if not g.is_empty]
grenser = []
for i, a in enumerate(folk):
    for b in folk[i + 1:]:
        if a.intersects(b):
            f = a.boundary.intersection(b.boundary); biter = [x for x in getattr(f, 'geoms', [f]) if x.geom_type == 'LineString']
            if biter: m = linemerge(biter); grenser += list(getattr(m, 'geoms', [m]))
grenser = [g.simplify(.04) for g in grenser if g.length > .2]

def pakk(punkter, skala):
    ut = []; px = py = 0
    for x, y in punkter:
        if y < -89.9: continue
        x, y = round(x * skala), round(y * skala)
        if not ut or x != px or y != py: ut += [x - px, y - py]
        px, py = x, y
    return ut
def flater(g, skala, minst):
    ut = []
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        if p.area < minst and not p.centroid.within(NORGE): continue
        if p.area < 2.4e-5: continue
        for r in [p.exterior, *p.interiors]:
            q = pakk(r.coords, skala)
            if len(q) > 7: ut.append(q)
    return ut
ut = {'kilde': 'Natural Earth (fri bruk). Vestlandet: GSHHG, Wessel og Smith (LGPL). Laget med lag-kyst.py. Lengde og bredde som steg fra forrige punkt, delt på skala.',
      'lett': {'skala': 100, 'flater': flater(lett, 100, 0)}, 'land': {'skala': 1000, 'flater': flater(land, 1000, .02)}, 'grenser': {'skala': 100, 'linjer': [pakk(g.coords, 100) for g in grenser]}}
fil = pathlib.Path(__file__).parent / 'kyst.json'; fil.write_text(json.dumps(ut, ensure_ascii=False, separators=(',', ':')))
print({k: sum(len(r) // 2 for r in v.get('flater', v.get('linjer', []))) for k, v in ut.items() if k != 'kilde'})
