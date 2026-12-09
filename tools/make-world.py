#!/usr/bin/env python3
"""Country shapes for the economy maps, from Natural Earth (public domain).

    python3 tools/make-world.py                 # data/world.json  ->  assets/world.json
    python3 tools/make-world.py --from DIR      # first rebuild data/world.json from Natural Earth's own files

DIR holds ne_110m_admin_0_countries.geojson and ne_50m_admin_0_countries.geojson
(https://github.com/nvkelso/natural-earth-vector, folder geojson).

The large-scale file (1:110 million) gives every sizeable country in about ten thousand points. The small states and
islands it leaves out are taken from the 1:50 million file and thinned. Uninhabited territories are left out.
data/world.json is the readable extract; assets/world.json packs every corner as two 16-bit numbers, fifty to a degree.
"""
import base64, json, os, struct, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PER_DEGREE = 50
SKIP = {'AQ', 'TF', 'GS', 'HM', 'BV', 'IO', 'UM', 'PN', 'SH'}             # no economy to map
ALIAS = {'N. Cyprus': 'CY', 'Somaliland': 'SO'}                         # shaded with the state they are counted in
SHORT = {'CD': 'DR Congo', 'CG': 'Congo', 'KP': 'North Korea', 'KR': 'South Korea', 'LA': 'Laos', 'RU': 'Russia', 'BN': 'Brunei', 'GB': 'United Kingdom', 'US': 'United States',
         'CZ': 'Czechia', 'MK': 'North Macedonia', 'BA': 'Bosnia and Herzegovina', 'DO': 'Dominican Republic', 'CF': 'Central African Republic', 'GQ': 'Equatorial Guinea',
         'TL': 'Timor-Leste', 'CI': 'Ivory Coast', 'SZ': 'Eswatini', 'PS': 'Palestine', 'FK': 'Falkland Islands', 'VC': 'St Vincent and the Grenadines', 'KN': 'St Kitts and Nevis',
         'TC': 'Turks and Caicos Islands', 'AG': 'Antigua and Barbuda', 'ST': 'São Tomé and Príncipe', 'FM': 'Micronesia', 'MO': 'Macao', 'HK': 'Hong Kong', 'TW': 'Taiwan'}

def code(p):
    c = ALIAS.get(p['NAME']) or p.get('ISO_A2_EH') or p.get('ISO_A2')
    return c if c and len(c) == 2 and c.isalpha() else None

def rings(g):
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    return [p[0] for p in polys]                                          # outer rings only: the holes are other countries, drawn over

def area(r):
    return abs(sum(r[i][0] * r[i - 1][1] - r[i - 1][0] * r[i][1] for i in range(len(r)))) / 2

def thin(r, eps):
    """Douglas and Peucker: drop corners that stand less than eps degrees off the line through their neighbours"""
    keep = [False] * len(r); keep[0] = keep[-1] = True; todo = [(0, len(r) - 1)]
    while todo:
        a, b = todo.pop()
        (x1, y1), (x2, y2) = r[a][:2], r[b][:2]; dx, dy = x2 - x1, y2 - y1; n = (dx * dx + dy * dy) ** 0.5 or 1e-12
        far, at = 0, -1
        for i in range(a + 1, b):
            d = abs(dy * (r[i][0] - x1) - dx * (r[i][1] - y1)) / n
            if d > far: far, at = d, i
        if far > eps: keep[at] = True; todo += [(a, at), (at, b)]
    return [p for p, k in zip(r, keep) if k]

def loop(r, eps):
    """a closed ring has no line from its first corner to its last, so thin it as two halves, split at the corner farthest from the start"""
    m = max(range(len(r)), key=lambda i: (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2)
    return thin(r[:m + 1], eps) + thin(r[m:], eps)[1:] if 0 < m < len(r) - 1 else r

def snap(r):
    out = []
    for p in r:
        q = [round(p[0] * PER_DEGREE) / PER_DEGREE, round(p[1] * PER_DEGREE) / PER_DEGREE]
        if not out or q != out[-1]: out.append(q)
    if len(out) > 1 and out[0] == out[-1]: out.pop()
    return out

def extract(src):
    big = json.load(open(os.path.join(src, 'ne_110m_admin_0_countries.geojson'), encoding='utf-8'))
    small = json.load(open(os.path.join(src, 'ne_50m_admin_0_countries.geojson'), encoding='utf-8'))
    out, order = {}, []
    def add(c, p, rs):
        rs = [x for x in (snap(r) for r in rs) if len(x) >= 3]
        if not rs: return
        if c not in out:
            out[c] = {'code': c, 'name': SHORT.get(c) or (p['NAME_LONG'] if len(p['NAME_LONG']) <= 24 else p['NAME']), 'at': [round(p['LABEL_X'], 2), round(p['LABEL_Y'], 2)], 'rings': []}; order.append(c)
        out[c]['rings'] += rs
    for f in big['features']:
        c = code(f['properties'])
        if c and c not in SKIP: add(c, f['properties'], rings(f['geometry']))
    have = set(out)
    for f in small['features']:
        c = code(f['properties'])
        if not c or c in SKIP or c in have or f['properties']['NAME'] in ALIAS: continue
        rs = sorted(rings(f['geometry']), key=area, reverse=True)
        rs = [loop(r, 0.03) for i, r in enumerate(rs[:8]) if i == 0 or area(r) >= 0.004]
        add(c, f['properties'], rs)
    rows = [out[c] for c in order]
    json.dump({'source': 'Natural Earth 1:110m and 1:50m Admin 0 Countries, public domain', 'countries': rows}, open(os.path.join(ROOT, 'data', 'world.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('data/world.json:', len(rows), 'countries,', len(have), 'from the large-scale file')

def pack():
    rows = json.load(open(os.path.join(ROOT, 'data', 'world.json'), encoding='utf-8'))['countries']
    raw, table = bytearray(), []
    for c in rows:
        table.append([c['code'], c['name'], c['at'][0], c['at'][1], [len(r) for r in c['rings']]])
        for r in c['rings']:
            for x, y in r: raw += struct.pack('<hh', round(x * PER_DEGREE), round(y * PER_DEGREE))
    text = json.dumps({'per': PER_DEGREE, 'countries': table, 'points': base64.b64encode(bytes(raw)).decode()}, ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(ROOT, 'assets', 'world.json'), 'w', encoding='utf-8').write(text)
    print('assets/world.json:', len(rows), 'countries,', len(raw) // 4, 'points,', len(text), 'bytes')

if __name__ == '__main__':
    if '--from' in sys.argv: extract(sys.argv[sys.argv.index('--from') + 1])
    pack()
