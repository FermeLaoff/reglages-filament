"""Importe des imprimantes depuis les profils publics d'OrcaSlicer (AGPL-3.0).

Usage : python3 tools/import_orca_printers.py <dossier OrcaSlicer/resources/profiles>

Pour chaque imprimante de la liste PRINTERS ci-dessous, le script :
  - résout la chaîne d'héritage du profil machine (limites de vitesse, d'accélération, hauteurs de couche) ;
  - résout le processus par défaut (« 0.20mm Standard … ») → src/data/reference/standard-<id>-<buse>.json ;
  - cherche, pour chaque matière, un profil filament système « Generic <matière> » compatible ;
  - écrit src/data/printers/<id>.json.
Les caractéristiques qui ne sont pas dans les profils (enceinte, multi-matériaux, températures max,
matière de la buse) sont renseignées ici à la main, d'après les fiches constructeur (confiance moyenne).
"""
import glob, json, os, sys

ROOT = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'data')

PRINTERS = [
    dict(id='bambu-lab-a1', vendor='BBL', brand='Bambu Lab', model='A1', machine='Bambu Lab A1 0.4 nozzle',
         enclosure='ouverte', multi='AMS lite', nozzle='inox', plate='PEI texturé', maxNozzle=300, maxBed=100),
    dict(id='bambu-lab-p1s', vendor='BBL', brand='Bambu Lab', model='P1S', machine='Bambu Lab P1S 0.4 nozzle',
         enclosure='fermee', multi='AMS', nozzle='inox', plate='PEI texturé', maxNozzle=300, maxBed=100),
    dict(id='creality-k1c', vendor='Creality', brand='Creality', model='K1C', machine='Creality K1C 0.4 nozzle',
         enclosure='fermee', multi='CFS', nozzle='acier_trempe', plate='PEI', maxNozzle=300, maxBed=100),
    dict(id='creality-ender-3-v3', vendor='Creality', brand='Creality', model='Ender-3 V3', machine='Creality Ender-3 V3 0.4 nozzle',
         enclosure='ouverte', multi=None, nozzle='acier_trempe', plate='PEI', maxNozzle=300, maxBed=110),
    dict(id='prusa-mk4', vendor='Prusa', brand='Prusa', model='MK4', machine='Prusa MK4 0.4 nozzle',
         enclosure='ouverte', multi='MMU3', nozzle='laiton', plate='PEI', maxNozzle=290, maxBed=120),
    dict(id='elegoo-centauri-carbon', vendor='Elegoo', brand='Elegoo', model='Centauri Carbon', machine='Elegoo Centauri Carbon 0.4 nozzle',
         enclosure='fermee', multi=None, nozzle='acier_trempe', plate='PEI texturé', maxNozzle=320, maxBed=110),
]
MATERIALS = {'PLA': 'PLA', 'PETG': 'PETG', 'TPU': 'TPU', 'ABS': 'ABS', 'ASA': 'ASA', 'PA': 'PA', 'PC': 'PC'}

DEFAULTS = {}
def load_defaults():
    import re
    src = open(os.path.join(ROOT, '..', '..', 'src', 'libslic3r', 'PrintConfig.cpp'), encoding='utf-8').read()
    parts = re.split(r'def\s*=\s*this->add(?:_nullable)?\("([a-zA-Z0-9_]+)"', src)
    for i in range(1, len(parts), 2):
        key, body = parts[i], parts[i + 1]
        m = re.search(r'set_default_value\(new ConfigOption(\w+)\(([^;]*)\)\);', body)
        if not m:
            continue
        typ, raw = m.group(1), m.group(2).strip()
        if typ.startswith('Enum'):
            em = re.search(r'::?(\w+)\s*$', raw) or re.search(r'(\w+)\s*$', raw)
            enum_vals = re.findall(r'enum_values\.push_back\("([^"]*)"\)', body)
            ident = em.group(1).lower() if em else ''
            # identifiant C++ (ex. spRear) → valeur texte la plus proche
            match = [v for v in enum_vals if v.replace(' ', '').replace('_', '').replace('/', '').replace('(', '').replace(')', '').lower() in ident.lower()]
            if match:
                DEFAULTS[key] = sorted(match, key=len)[-1]
            continue
        if typ in ('Float', 'Int', 'FloatOrPercent', 'Percent'):
            nm = re.match(r'^\s*(-?[\d.]+)\s*(,\s*(true|false))?', raw)
            if nm:
                val = nm.group(1)
                pct = typ == 'Percent' or (typ == 'FloatOrPercent' and nm.group(3) == 'true')
                DEFAULTS[key] = f"{float(val):g}%" if pct else f"{float(val):g}"
        elif typ == 'Bool':
            DEFAULTS[key] = '1' if 'true' in raw else '0'
        elif typ == 'String':
            sm = re.match(r'^\s*"([^"]*)"', raw)
            if sm:
                DEFAULTS[key] = sm.group(1)
load_defaults()

_cache = {}
def index(vendor, kind):
    key = (vendor, kind)
    if key not in _cache:
        m = {}
        for f in glob.glob(os.path.join(ROOT, vendor, kind, '**', '*.json'), recursive=True):
            try:
                d = json.load(open(f, encoding='utf-8'))
            except Exception:
                continue
            if 'name' in d:
                m[d['name']] = d
        _cache[key] = m
    return _cache[key]

def resolve(vendor, kind, name):
    chain, d = [], index(vendor, kind).get(name)
    if d is None:
        d = index('OrcaFilamentLibrary', kind).get(name)
    while d:
        chain.append(d)
        p = d.get('inherits')
        d = (index(vendor, kind).get(p) or index('OrcaFilamentLibrary', kind).get(p)) if p else None
    full = {}
    for x in reversed(chain):
        full.update(x)
    return full

def first(v, default=None):
    if isinstance(v, list):
        return v[0] if v else default
    return v if v is not None else default

def filament_parent(vendor, machine, mat):
    cands = []
    for lib in (vendor, 'OrcaFilamentLibrary'):
        for name, d in index(lib, 'filament').items():
            if d.get('instantiation') != 'true' or not (name == f'Generic {mat}' or name.startswith(f'Generic {mat} @')):
                continue
            full = resolve(lib, 'filament', name)
            if machine in full.get('compatible_printers', []):
                cands.append((0 if lib == vendor else 1, len(name), name))
    if cands:
        return sorted(cands)[0][2]
    lib = index('OrcaFilamentLibrary', 'filament')
    return f'Generic {mat} @System' if f'Generic {mat} @System' in lib else None

for p in PRINTERS:
    m = resolve(p['vendor'], 'machine', p['machine'])
    proc_name = m['default_print_profile']
    if proc_name not in index(p['vendor'], 'process'):
        # Nom par défaut périmé dans certains profils : on prend le « 0.20mm Standard » compatible.
        cands = [n for n, d in index(p['vendor'], 'process').items()
                 if n.startswith('0.20mm Standard') and p['machine'] in d.get('compatible_printers', [])]
        proc_name = sorted(cands, key=len)[0]
    proc = resolve(p['vendor'], 'process', proc_name)
    # Valeurs absentes des profils = valeurs par défaut d'OrcaSlicer (PrintConfig.cpp)
    for k, v in DEFAULTS.items():
        proc.setdefault(k, v)
    proc = {k: v for k, v in proc.items() if 'gcode' not in k}
    nozzle = first(m.get('nozzle_diameter'), '0.4')
    ref_file = f"standard-{p['id']}-{nozzle}.json"
    json.dump({'name': proc_name, 'values': proc}, open(os.path.join(OUT, 'reference', ref_file), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    version = json.load(open(os.path.join(ROOT, f"{p['vendor']}.json"), encoding='utf-8')).get('version', '')
    parents = {mat: filament_parent(p['vendor'], p['machine'], key) for mat, key in MATERIALS.items()}
    data = {
        'id': p['id'], 'brand': p['brand'], 'model': p['model'],
        'nozzleDiameters': [float(nozzle)], 'defaultNozzle': float(nozzle),
        'extruder': 'bowden' if 'Bowden' in str(m.get('extruder_type', '')) else 'direct',
        'enclosure': p['enclosure'],
        **({'multiMaterial': {'name': p['multi'], 'optional': True}} if p['multi'] else {}),
        'nozzleMaterial': p['nozzle'], 'buildPlate': p['plate'],
        'limits': {
            'maxNozzleTemp': p['maxNozzle'], 'maxBedTemp': p['maxBed'],
            'maxSpeed': int(float(first(m.get('machine_max_speed_x'), 500))),
            'maxAcceleration': int(float(first(m.get('machine_max_acceleration_x'), 10000))),
            'minLayerHeight': float(first(m.get('min_layer_height'), 0.08)),
            'maxLayerHeight': float(first(m.get('max_layer_height'), 0.28)),
        },
        'orca': {
            'slicer': 'OrcaSlicer',
            'printerName': {nozzle: p['machine']},
            'processInherits': {nozzle: proc_name},
            'nozzleVariants': [],
            'presetVersion': version,
            'filamentInherits': {k: v for k, v in parents.items() if v},
        },
        'reference': {nozzle: ref_file},
        'source': f"Profils OrcaSlicer ({p['vendor']}, version {version}) pour les limites machine et le processus Standard ; "
                  "enceinte, multi-matériaux, températures max et matière de buse d'après la fiche constructeur (à confirmer).",
        'confidence': 'moyenne',
    }
    json.dump(data, open(os.path.join(OUT, 'printers', f"{p['id']}.json"), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    missing = [k for k, v in parents.items() if not v]
    print(f"{p['id']}: process « {proc_name} », parents manquants : {missing or 'aucun'}")
