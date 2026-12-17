"""Tableau de couverture : catalogue complet (mode avancé) confronté aux réglages générés.
Usage : python3 tools/coverage.py <tool.json produit par scripts/audit/dump.ts> <sources ASN>"""
import json, sys, os, glob
tool = json.load(open(sys.argv[1]))
SRC = sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
cat = json.load(open(os.path.join(HERE, '..', 'src/data/slicer-params.json')))
settings = {s['key']: s for s in tool['settings']}
alias_of = {a: p['key'] for p in cat for a in p.get('exportAliases', [])}
# Clés connues de la 2.0.0.7 : profils Anycubic (processus) + exports de l'utilisateur
known = set()
for f in glob.glob(os.path.join(SRC, 'resources/profiles/Anycubic/**/*.json'), recursive=True):
    try: known |= set(json.load(open(f)).keys())
    except Exception: pass
for f in glob.glob(os.path.join(HERE, '..', 'src/data/reference/exemple-*.json')):
    known |= set(json.load(open(f)).keys())
hors = {h['key']: g for g in json.load(open(os.path.join(HERE, '..', 'src/data/hors-perimetre.json'))) for h in g['keys']}
rows = []
for p in cat:
    k = p['key']; s = settings.get(k)
    if s:
        st = 'figé' if s['reason'].startswith('Valeur Standard') else ('règle' if s['basis'] == 'regle' else 'défaut justifié')
    elif k in alias_of and alias_of[k] in settings:
        s = dict(settings[alias_of[k]], reason=f"Même valeur que « {alias_of[k]} » : " + settings[alias_of[k]]['reason'])
        st = 'règle' if s['basis'] == 'regle' else 'défaut justifié'
    elif k in hors:
        st = 'hors périmètre'
        s = dict(value=next(h['value'] for h in hors[k]['keys'] if h['key'] == k), reason=hors[k]['title'] + ' : ' + hors[k]['reason'])
    else:
        st = 'absent'
    rows.append(dict(kind=p['kind'], tab=p['tab'], section=p['section'], key=k, label=p['label'], type=p['type'], unit=p.get('unit') or '',
                     status=st, value='' if not s else str(s['value']), reason='' if not s else s['reason'],
                     verified=k in known or bool(p.get('v2007')) or bool(p.get('seen2007')), beta=bool(p.get('beta'))))
json.dump(rows, open(os.path.join(os.path.dirname(sys.argv[1]), 'coverage-rows.json'), 'w'), ensure_ascii=False)
from collections import OrderedDict
agg = OrderedDict()
for r in rows:
    t = ('Filament · ' + r['section'].split(' › ')[0]) if r['kind'] == 'filament' else 'Processus · ' + r['tab']
    a = agg.setdefault(t, {'total': 0, 'règle': 0, 'défaut justifié': 0, 'figé': 0, 'hors périmètre': 0, 'absent': 0})
    a['total'] += 1; a[r['status']] += 1
tot = {k: sum(a[k] for a in agg.values()) for k in ['total', 'règle', 'défaut justifié', 'figé', 'hors périmètre', 'absent']}
for t, a in agg.items():
    print(f"{t:42s} {a['total']:3d} | règle {a['règle']:3d} | défaut {a['défaut justifié']:3d} | figé {a['figé']:3d} | hors {a['hors périmètre']:3d} | absent {a['absent']:3d} | {100*(a['règle']+a['défaut justifié'])/max(1, a['total']-a['hors périmètre']):5.1f}% des pertinents")
print(tot, f"{100*(tot['règle']+tot['défaut justifié'])/(tot['total']-tot['hors périmètre']):.1f}% des paramètres pertinents")
print('non vérifiés contre 2.0.0.7:', {t: [r['key'] for r in rows if not r['verified'] and r['tab'] == t] for t in ('Qualité','Solidité','Supports')})
json.dump({'tabs': agg, 'total': tot}, open(os.path.join(os.path.dirname(sys.argv[1]), 'coverage-summary.json'), 'w'), ensure_ascii=False)
