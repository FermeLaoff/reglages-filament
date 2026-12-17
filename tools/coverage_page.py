"""Page HTML du tableau de couverture (publiée en artefact). Usage : python3 tools/coverage_page.py <dossier audit> <titre du lot>"""
import json, sys, os
D = sys.argv[1]; lot = sys.argv[2]
rows = json.load(open(os.path.join(D, 'coverage-rows.json')))
S = json.load(open(os.path.join(D, 'coverage-summary.json')))
tot = S['total']; cov = 100 * (tot['règle'] + tot['défaut justifié']) / (tot['total'] - tot.get('hors périmètre', 0))
data = json.dumps([[r['kind'], r['tab'], r['section'], r['key'], r['label'], r['type'], r['unit'], r['status'], r['value'], r['reason'], r['verified'], r['beta']] for r in rows], ensure_ascii=False).replace('</', '<\\/')
summ = json.dumps(S, ensure_ascii=False)
html = open(os.path.join(os.path.dirname(__file__), 'coverage_template.html'), encoding='utf-8').read()
html = html.replace('__LOT__', lot).replace('__COV__', f'{cov:.0f}').replace('__ABSENT__', str(tot['absent'])) \
           .replace('__TOTAL__', str(tot['total'])).replace('__FIGE__', str(tot['figé'])).replace('__HORS__', str(tot.get('hors périmètre', 0))).replace('__DATA__', data).replace('__SUMM__', summ)
open(os.path.join(D, 'couverture.html'), 'w', encoding='utf-8').write(html)
print('ok', f'{cov:.1f}%')
