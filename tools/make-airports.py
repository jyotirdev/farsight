#!/usr/bin/env python3
"""Builds the embedded airport map from OurAirports (public domain, https://ourairports.com/data/):

   assets/airports.json   the large airports with scheduled flights, packed for the page

It works in two steps, so the page can be rebuilt without the 17 MB of source files:

   python3 tools/make-airports.py --from DIR   read OurAirports' own files in DIR, write the cut-down extract in data/, then pack it
   python3 tools/make-airports.py              pack the extract already in data/

DIR needs three files, exactly as OurAirports publishes them (data/README.md says where to get them):
   airports.csv, runways.csv, countries.csv
The extract, data/airports.csv, is the record of what is in the page.

What is kept: every airport OurAirports classes as large that has scheduled flights and a three-letter ticket code, with its
position, height, and the number and greatest length of its runways that are still open. Lengths and heights are kept in feet in
the extract, as published, and packed for the page in metres."""
import csv, datetime, json, os, re, sys

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = lambda *a: os.path.join(root, *a)
EXTRACT = P('data', 'airports.csv')
COLS = ['ident', 'icao', 'iata', 'name', 'town', 'country', 'country_name', 'lat', 'lon', 'elevation_ft', 'runways', 'longest_ft', 'taken']
ENDS = [' International Airport', ' Airport']          # the usual endings of names, packed as "~" and "^"
FT = 0.3048


def read(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def extract(src, taken):
    lands = {r['code']: r['name'] for r in read(os.path.join(src, 'countries.csv'))}
    strips = {}
    for r in read(os.path.join(src, 'runways.csv')):
        if r['closed'] == '1':
            continue
        try:
            ft = int(float(r['length_ft'] or 0))
        except ValueError:
            ft = 0
        n, longest = strips.get(r['airport_ident'], (0, 0))
        strips[r['airport_ident']] = (n + 1, max(longest, ft))
    out = []
    for r in read(os.path.join(src, 'airports.csv')):
        if r['type'] != 'large_airport' or r['scheduled_service'] != 'yes' or not re.fullmatch(r'[A-Z0-9]{3}', r['iata_code'] or ''):
            continue
        lat, lon = float(r['latitude_deg']), float(r['longitude_deg'])
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        n, longest = strips.get(r['ident'], (0, 0))
        out.append({'ident': r['ident'], 'icao': r['icao_code'], 'iata': r['iata_code'], 'name': ' '.join(r['name'].split()), 'town': ' '.join(r['municipality'].split()),
                    'country': r['iso_country'], 'country_name': lands.get(r['iso_country'], ''), 'lat': '%.4f' % lat, 'lon': '%.4f' % lon,
                    'elevation_ft': r['elevation_ft'], 'runways': n or '', 'longest_ft': longest or '', 'taken': taken})
    out.sort(key=lambda r: (r['country'], r['name']))
    with open(EXTRACT, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLS, lineterminator='\n')
        w.writeheader()
        w.writerows(out)
    print('data/airports.csv:', len(out), 'airports in', len({r['country'] for r in out}), 'countries and territories')


def page_names():
    """the page's own name for each country, so an airport card and a country card agree"""
    try:
        with open(P('assets', 'world.json'), encoding='utf-8') as f:
            w = json.load(f)
        return {c[0]: c[1] for c in w['countries']}
    except Exception:
        return {}


def pack():
    rows = read(EXTRACT)
    own = page_names()
    lands, index, out = [], {}, []
    for r in rows:
        land = own.get(r['country']) or r['country_name'] or r['country']
        if land not in index:
            index[land] = len(lands)
            lands.append(land)
        name = r['name']
        for mark, end in zip('~^', ENDS):
            if name.endswith(end) and not name.endswith(('~', '^')):
                name = name[:-len(end)] + mark
                break
        town = re.sub(r'\s*\(.*\)\s*$', '', r['town']).strip()
        rec = [name, round(float(r['lat']), 4), round(float(r['lon']), 4), round(int(float(r['elevation_ft'])) * FT) if r['elevation_ft'] not in ('', None) else None,
               index[land], town, r['iata'], r['ident'], int(r['runways'] or 0), round(int(r['longest_ft'] or 0) * FT)]
        if r['icao'] and r['icao'] != r['ident']:
            rec.append(r['icao'])
        out.append(rec)
    taken = max(r['taken'] for r in rows)
    with open(P('assets', 'airports.json'), 'w', encoding='utf-8') as f:
        json.dump({'taken': taken, 'ends': ENDS, 'countries': lands, 'list': out}, f, ensure_ascii=False, separators=(',', ':'))
    print('assets/airports.json:', len(out), 'airports,', len(lands), 'countries,', os.path.getsize(P('assets', 'airports.json')), 'bytes, taken', taken)


if __name__ == '__main__':
    if '--from' in sys.argv:
        extract(sys.argv[sys.argv.index('--from') + 1], datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d'))
    pack()
