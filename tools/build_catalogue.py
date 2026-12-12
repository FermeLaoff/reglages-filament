"""Génère le catalogue complet des paramètres (src/data/slicer-params.json) à partir des sources
d'Anycubic Slicer Next, et le profil Standard de référence résolu.

Usage : python3 tools/build_catalogue.py <dossier des sources Anycubic Slicer Next>

- Ordre des onglets, des groupes et des paramètres : src/slic3r/GUI/Tab.cpp (mode avancé).
- Libellés français : localization/i18n/fr/OrcaSlicer_fr.po (traduction officielle du slicer).
- Types, unités, options, mode et valeurs par défaut : src/libslic3r/PrintConfig.cpp.
- Clés propres à la version 2.0.0.7 : relevées dans l'export filament réel de l'utilisateur.
Écrit aussi src/data/reference/standard-anycubic-kobra-s1-0.4.json : le profil
« 0.20mm Standard » + ses parents + les valeurs par défaut du slicer pour les clés qu'il ne fixe pas.
"""
import glob, json, os, re, sys

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'src', 'data')
tab = open(os.path.join(SRC, 'src/slic3r/GUI/Tab.cpp'), encoding='utf-8').read()
cfg = open(os.path.join(SRC, 'src/libslic3r/PrintConfig.cpp'), encoding='utf-8').read()
po = open(os.path.join(SRC, 'localization/i18n/fr/OrcaSlicer_fr.po'), encoding='utf-8').read()

# ------------------------------------------------------------------ traduction
tr = {}
for m in re.finditer(r'(?m)^msgid ((?:"(?:[^"\\]|\\.)*"\s*)+)msgstr ((?:"(?:[^"\\]|\\.)*"\s*)+)', po):
    j = lambda s: ''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', s)).replace('\\n', ' ').replace('\\"', '"')
    tr[j(m.group(1))] = j(m.group(2))
T = lambda s: (tr.get(s) or s) if s else s

# ------------------------------------------------------------------ énumérations C++ → texte
enum_ids = {}
for m in re.finditer(r't_config_enum_values s_keys_map_(\w+)\s*=?\s*\{(.*?)\};', cfg, re.S):
    for v, ident in re.findall(r'\{\s*"([^"]*)"\s*,\s*(?:int\()?([\w:]+)\)?\s*\}', m.group(2)):  # noqa
        enum_ids.setdefault(ident.split('::')[-1], v)

# ------------------------------------------------------------------ définitions
defs = {}
parts = re.split(r'def\s*=\s*this->add(?:_nullable)?\("([a-zA-Z0-9_]+)",\s*(\w+)\)', cfg)
for i in range(1, len(parts), 3):
    key, typ, body = parts[i], parts[i + 1], parts[i + 2]
    def grab(f):
        m = re.search(r'def->' + f + r'\s*=\s*(?:L\(|_L\(|u8)?\s*((?:"(?:[^"\\]|\\.)*"\s*)+)\)?', body)
        if not m:
            return None
        txt = ''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1)))
        return re.sub(r'\\u([0-9a-fA-F]{4})', lambda u: chr(int(u.group(1), 16)), txt)
    vals = re.findall(r'def->enum_values\.(?:push_back|emplace_back)\(\s*"([^"]*)"\s*\)', body)
    labs = re.findall(r'def->enum_labels\.(?:push_back|emplace_back)\(\s*(?:L\()?\s*"([^"]*)"', body)
    mode = re.search(r'def->mode\s*=\s*(com\w+)', body)
    dflt = None
    dm = re.search(r'set_default_value\(new ConfigOption(\w+)(?:<\w+>)?\s*[\(\{](.*?)[\)\}]\s*\);', body, re.S)
    if dm:
        t, raw = dm.group(1), re.sub(r'\s+', ' ', dm.group(2)).strip()
        if t.startswith('Enum'):
            ident = re.split(r'::|\(|\)', raw)
            ident = [x for x in ident if x.strip()]
            dflt = enum_ids.get(ident[-1].strip()) if ident else None
        elif t in ('Bool', 'Bools'):
            dflt = '1' if 'true' in raw else '0'
        elif t in ('Float', 'Int', 'Floats', 'Ints'):
            n = re.match(r'^\{?\s*(-?[\d.]+)', raw)
            dflt = f'{float(n.group(1)):g}' if n else None
        elif t in ('Percent', 'Percents'):
            n = re.match(r'^\{?\s*(-?[\d.]+)', raw)
            dflt = f'{float(n.group(1)):g}%' if n else None
        elif t in ('FloatOrPercent', 'FloatsOrPercents'):
            n = re.match(r'^\{?\s*(-?[\d.]+)\s*,\s*(true|false)', raw)
            dflt = (f'{float(n.group(1)):g}%' if n.group(2) == 'true' else f'{float(n.group(1)):g}') if n else None
        elif t in ('String', 'Strings'):
            s = re.match(r'^\{?\s*"([^"]*)"', raw)
            dflt = s.group(1) if s else ''
    opts = {v: T(l) for v, l in zip(vals, labs)} if vals and len(vals) == len(labs) else ({v: v for v in vals} if vals else None)
    defs[key] = dict(type=typ, label=grab('label'), full=grab('full_label'), unit=grab('sidetext'),
                     mode=mode.group(1) if mode else 'comSimple', opts=opts, default=dflt)

# Énumérations qui recopient les options d'une autre
for k, src in [('bottom_surface_pattern', 'top_surface_pattern'), ('internal_solid_infill_pattern', 'top_surface_pattern'),
               ('support_ironing_pattern', 'ironing_pattern')]:
    if k in defs and not defs[k]['opts'] and src in defs:
        defs[k]['opts'] = defs[src]['opts']

# ------------------------------------------------------------------ onglets (Tab.cpp)
def build_section(fn):
    start = tab.index(f'void {fn}()')
    end = tab.index('\nvoid ', start + 10)
    body = re.sub(r'//[^\n]*', '', tab[start:end])
    out, seen, page, group = [], set(), None, None
    for t in re.finditer(r'add_options_page\(L\("([^"]+)"\)|new_optgroup\(L\("([^"]+)"\)|'
                         r'(?:append_single_option_line|append_option_line|get_option)\((?:optgroup,\s*)?"([a-zA-Z0-9_#]+)"'
                         r'|(add_filament_overrides_page)\(\)', body):
        if t.group(1):
            page, group = t.group(1), None
        elif t.group(2):
            group = t.group(2)
        elif t.group(4):
            # Page « Forçage des réglages » construite par une boucle dans Tab.cpp
            ov = tab[tab.index('void TabFilament::add_filament_overrides_page()'):]
            ov = ov[:ov.index('\n}\n')]
            keys = re.findall(r'"(filament_[a-z_]+)"', re.sub(r'//[^\n]*', '', ov))
            for k in keys:
                if ('Setting Overrides', k) not in seen and (k in defs or k[9:] in defs):
                    seen.add(('Setting Overrides', k))
                    out.append(dict(page='Setting Overrides', group='Retraction', key=k))
        else:
            key = t.group(3).split('#')[0]
            if (page, key) not in seen:
                seen.add((page, key))
                out.append(dict(page=page, group=group, key=key))
    return out

PROCESS_TAB = {'Quality': 'Qualité', 'Strength': 'Solidité', 'Speed': 'Vitesse', 'Support': 'Supports',
               'Multimaterial': 'Multi-matériaux', 'Others': 'Autres', 'Notes': 'Autres'}
UNIT = {k: '%' for k in ['fan_min_speed', 'fan_max_speed', 'overhang_fan_speed', 'additional_cooling_fan_speed',
                          'during_print_exhaust_fan_speed', 'complete_print_exhaust_fan_speed', 'internal_bridge_fan_speed',
                          'ironing_fan_speed', 'support_material_interface_fan_speed']}
TYPE = {'coFloat': 'number', 'coInt': 'number', 'coFloats': 'number', 'coInts': 'number',
        'coPercent': 'percent', 'coPercents': 'percent',
        'coFloatOrPercent': 'floatOrPercent', 'coFloatsOrPercents': 'floatOrPercent',
        'coBool': 'bool', 'coBools': 'bool', 'coEnum': 'enum', 'coEnums': 'enum',
        'coString': 'text', 'coStrings': 'lines', 'coPoints': 'text'}

# Alias d'export : même valeur écrite sous d'autres clés (variantes de buse d'Anycubic 2.0.0.7)
NOZ = ['_BRASS', '_HS']
PLATES = ['hot_plate_temp', 'cool_plate_temp', 'textured_cool_plate_temp', 'supertack_plate_temp']
ALIASES = {'textured_plate_temp': PLATES, 'textured_plate_temp_initial_layer': [p + '_initial_layer' for p in PLATES]}
ALIASES.update({k: [k + s for s in NOZ] for k in ['nozzle_temperature', 'nozzle_temperature_initial_layer', 'fan_min_speed',
                                              'fan_max_speed', 'fan_cooling_layer_time', 'slow_down_layer_time']})

# Libellés et groupes relevés sur des captures d'Anycubic Slicer Next 2.0.0.7 (prioritaires sur les sources publiques)
LABEL_2007 = {
    'support_remove_small_overhang': 'Ignorer les petits surplombs',
    'support_ironing': 'Lissage de l\'interface de support',
    'support_object_first_layer_gap': 'Écart de première couche support/objet',
}
GROUP_2007 = {'Support ironing': 'Lissage de support'}
# Clés vues sur ces captures (onglet Supports)
SEEN_2007 = {'enable_support', 'support_type', 'support_style', 'support_threshold_angle', 'support_threshold_overlap',
             'raft_first_layer_density', 'raft_first_layer_expansion', 'support_on_build_plate_only', 'support_remove_small_overhang',
             'raft_layers', 'support_filament', 'support_interface_filament', 'support_ironing', 'support_top_z_distance',
             'support_bottom_z_distance', 'tree_support_wall_count', 'support_base_pattern', 'support_base_pattern_spacing',
             'support_angle', 'support_interface_top_layers', 'support_interface_bottom_layers', 'support_interface_pattern',
             'support_interface_spacing', 'support_bottom_interface_spacing', 'support_expansion', 'support_object_xy_distance',
             'support_object_first_layer_gap', 'bridge_no_support'}

catalogue = []
for kind, fn in (('process', 'TabPrint::build'), ('filament', 'TabFilament::build')):
    for r in build_section(fn):
        d = defs.get(r['key'])
        # Les clés « filament_xxx » de la page Forçage reprennent la définition de l'option imprimante « xxx »
        if r['page'] == 'Setting Overrides' and r['key'].startswith('filament_') and r['key'][9:] in defs:
            d = dict(defs[r['key'][9:]])
        if not d or d['mode'] == 'comDevelop':
            continue
        page, group = T(r['page']), GROUP_2007.get(r['group']) or T(r['group'] or r['page'])
        label = T(d['label']) or T(d['full']) or r['key']
        if r['page'] == 'Setting Overrides' and d.get('full'):
            label = T(d['full'])
        label = LABEL_2007.get(r['key'], label)
        if not re.search(r'[A-Za-zÀ-ÿ]', label or ''):
            label = f'{group} {label}'  # ex. « Vitesse de surplomb (10%, 25%) »
        entry = {
            'key': r['key'], 'kind': kind,
            'tab': PROCESS_TAB.get(r['page'], 'Autres') if kind == 'process' else 'Filament',
            'section': group if kind == 'process' else f'{page} › {group}',
            'label': label, 'labelEn': d['label'], 'unit': UNIT.get(r['key']) or (T(d['unit']) if d['unit'] else None),
            'type': TYPE.get(d['type'].replace('Nullable', ''), 'text'),
            'options': d['opts'] if d['type'] in ('coEnum', 'coEnums') else None,
            'beta': bool(label and 'beta' in label.lower()) or None,
            'exportAliases': ALIASES.get(r['key']),
            'slicerDefault': d['default'],
            'seen2007': r['key'] in SEEN_2007 or None,
        }
        if entry['type'] == 'enum' and not entry['options']:
            raise SystemExit(f"options manquantes pour {r['key']}")
        catalogue.append({k: v for k, v in entry.items() if v is not None})

# Clés propres à la version 2.0.0.7 (export filament réel de l'utilisateur), absentes des sources publiques
example = json.load(open(os.path.join(DATA, 'reference', 'exemple-filament-utilisateur-tpu.json'), encoding='utf-8'))
known = {c['key'] for c in catalogue} | {a for c in catalogue for a in c.get('exportAliases', [])}
for k in sorted(example):
    if k in known or k in ('from', 'inherits', 'is_custom_defined', 'name', 'version', 'filament_settings_id', 'filament_id',
                           'compatible_printers', 'compatible_printers_condition', 'compatible_prints',
                           'compatible_prints_condition', 'filament_timestamp') or k.endswith(tuple(NOZ)) \
            or defs.get(k, {}).get('mode') == 'comDevelop':
        continue
    catalogue.append({'key': k, 'kind': 'filament', 'tab': 'Filament',
                      'section': 'Refroidissement › Ventilateurs Anycubic (version 2.0.0.7)' if k.startswith('fan_')
                      else 'Multi-matériaux › Version 2.0.0.7',
                      'label': k, 'type': 'text', 'v2007': True,
                      'slicerDefault': example[k][0] if isinstance(example[k], list) else example[k]})

json.dump(catalogue, open(os.path.join(DATA, 'slicer-params.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(catalogue), 'paramètres')

# ------------------------------------------------------------------ profil Standard résolu (Kobra S1)
prof = os.path.join(SRC, 'resources/profiles/Anycubic/process')
files = {}
for f in glob.glob(prof + '/*.json'):
    d = json.load(open(f, encoding='utf-8'))
    files[d['name']] = d
name, stack = '0.20mm Standard @Anycubic Kobra S1 0.4 nozzle', []
cur = name
while cur in files:
    stack.append(files[cur]); cur = files[cur].get('inherits')
values = {}
for d in reversed(stack):
    values.update(d)
for c in catalogue:
    if c['kind'] == 'process' and c['key'] not in values and c.get('slicerDefault') is not None:
        values[c['key']] = c['slicerDefault']
json.dump({'name': name, 'values': values},
          open(os.path.join(DATA, 'reference', 'standard-anycubic-kobra-s1-0.4.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)
