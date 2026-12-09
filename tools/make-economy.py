#!/usr/bin/env python3
"""The built-in copy of each country's figures (its economy, its people, how they live), used until the World Bank answers and whenever it does not.

    python3 tools/make-economy.py               # data/economy.csv  ->  assets/economy.json
    python3 tools/make-economy.py --from DIR    # first rebuild data/economy.csv

DIR holds the World Development Indicators as the Open Numbers project republishes them on GitHub, one file an
indicator (https://github.com/open-numbers/ddf--open_numbers--world_development_indicators, folder datapoints):
ddf--datapoints--ny_gdp_pcap_cd--by--geo--time.csv and so on. The figures are the World Bank's, CC BY 4.0.

Kept: for each country, the newest figure of each indicator below, if it is no older than OLDEST.
The page asks the World Bank itself for newer figures as it runs; this file is only the floor it stands on.
"""
import csv, datetime, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLDEST = 2019
# the page's name for each figure, and the World Bank's code for it
WANTED = [('income', 'NY.GDP.PCAP.CD'), ('gdp', 'NY.GDP.MKTP.CD'), ('growth', 'NY.GDP.MKTP.KD.ZG'), ('prices', 'FP.CPI.TOTL.ZG'),
          ('jobs', 'SL.UEM.TOTL.ZS'), ('trade', 'NE.TRD.GNFS.ZS'), ('people', 'SP.POP.TOTL'), ('ppp', 'NY.GDP.PCAP.PP.CD'), ('account', 'BN.CAB.XOKA.GD.ZS'),
          ('invest', 'BX.KLT.DINV.WD.GD.ZS'), ('remit', 'BX.TRF.PWKR.DT.GD.ZS'), ('reserves', 'FI.RES.TOTL.MO'), ('resusd', 'FI.RES.TOTL.CD'), ('credit', 'FS.AST.PRVT.GD.ZS'),
          ('saving', 'NY.GNS.ICTR.ZS'), ('gini', 'SI.POV.GINI'), ('lend', 'FR.INR.LEND'), ('tax', 'GC.TAX.TOTL.GD.ZS'),
          # people, how they live, and the planet: the maps outside Finance mode
          ('popgrow', 'SP.POP.GROW'), ('dense', 'EN.POP.DNST'), ('life', 'SP.DYN.LE00.IN'), ('births', 'SP.DYN.TFRT.IN'), ('old', 'SP.POP.65UP.TO.ZS'), ('urban', 'SP.URB.TOTL.IN.ZS'),
          ('women', 'SL.TLF.CACT.FE.ZS'), ('child', 'SH.DYN.MORT'), ('doctors', 'SH.MED.PHYS.ZS'), ('health', 'SH.XPD.CHEX.GD.ZS'), ('school', 'SE.XPD.TOTL.GD.ZS'), ('water', 'SH.H2O.SMDW.ZS'),
          ('power', 'EG.ELC.ACCS.ZS'), ('net', 'IT.NET.USER.ZS'), ('carbon', 'EN.GHG.CO2.PC.CE.AR5'), ('renew', 'EG.FEC.RNEW.ZS'), ('forest', 'AG.LND.FRST.ZS'), ('air', 'EN.ATM.PM25.MC.M3'),
          # added in 1.1: what each economy is made of and spends on; phones, protected land and violence
          ('military', 'MS.MIL.XPND.GD.ZS'), ('research', 'GB.XPD.RSDV.GD.ZS'), ('govt', 'NE.CON.GOVT.ZS'), ('exports', 'NE.EXP.GNFS.ZS'), ('hightech', 'TX.VAL.TECH.MF.ZS'), ('rents', 'NY.GDP.TOTL.RT.ZS'), ('industry', 'NV.IND.TOTL.ZS'), ('farming', 'NV.AGR.TOTL.ZS'), ('services', 'NV.SRV.TOTL.ZS'), ('mobile', 'IT.CEL.SETS.P2'), ('protected', 'ER.LND.PTLD.ZS'), ('homicide', 'VC.IHR.PSRC.P5')]
OLDER = {'gini': 2015}                                 # household surveys come years apart, so inequality may reach further back

def codes():
    t = open(os.path.join(ROOT, 'assets', 'countries.txt'), encoding='utf-8').read().strip()
    return {t[i + 2:i + 5]: t[i:i + 2] for i in range(0, len(t) - 7, 8)}        # three-letter code to two-letter

def extract(src):
    rows = []
    for name, code in WANTED:
        col = code.lower().replace('.', '_'); newest = {}
        with open(os.path.join(src, 'ddf--datapoints--%s--by--geo--time.csv' % col), encoding='utf-8') as f:
            for r in csv.DictReader(f):
                if r[col] == '' or int(r['time']) < OLDER.get(name, OLDEST): continue
                if r['geo'] not in newest or int(r['time']) > newest[r['geo']][0]: newest[r['geo']] = (int(r['time']), float(r[col]))
        rows += [(geo.upper(), name, y, v) for geo, (y, v) in sorted(newest.items())]
    with open(os.path.join(ROOT, 'data', 'economy.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['country', 'figure', 'year', 'value', 'taken'])
        today = datetime.date.today().isoformat()
        for r in rows: w.writerow(list(r[:3]) + [('%.6g' % r[3]), today])
    print('data/economy.csv:', len(rows), 'figures')

def pack():
    two, out, taken, n = codes(), {name: {} for name, _ in WANTED}, '', 0
    with open(os.path.join(ROOT, 'data', 'economy.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['country'] not in two: continue                                  # regions and income groups, not countries
            v = float(r['value']); out[r['figure']][two[r['country']]] = [float('%.4g' % v) if abs(v) < 1e6 else round(v), int(r['year'])]; taken = r['taken']; n += 1
    text = json.dumps({'taken': taken, 'codes': dict(WANTED), 'figures': out}, separators=(',', ':'))
    open(os.path.join(ROOT, 'assets', 'economy.json'), 'w', encoding='utf-8').write(text)
    print('assets/economy.json:', n, 'figures for', len(out['income']), 'countries,', len(text), 'bytes, taken', taken)

if __name__ == '__main__':
    if '--from' in sys.argv: extract(sys.argv[sys.argv.index('--from') + 1])
    pack()
