import re, json, sys
src = open(sys.argv[1], encoding='utf-8').read()
po = open(sys.argv[2], encoding='utf-8').read()
# parse po
tr = {}
for m in re.finditer(r'(?m)^msgid ((?:"(?:[^"\\]|\\.)*"\s*)+)msgstr ((?:"(?:[^"\\]|\\.)*"\s*)+)', po):
    def j(s): return ''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', s))
    tr[j(m.group(1))] = j(m.group(2))
out = {}
parts = re.split(r'def\s*=\s*this->add(?:_nullable)?\("([a-zA-Z0-9_]+)"', src)
for i in range(1, len(parts), 2):
    key, body = parts[i], parts[i+1]
    def grab(field):
        m = re.search(r'def->' + field + r'\s*=\s*L\(\s*((?:"(?:[^"\\]|\\.)*"\s*)+)\)', body)
        return ''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1))) if m else None
    lab, cat, side = grab('label'), grab('category'), grab('sidetext')
    full = grab('full_label')
    vals = re.findall(r'def->enum_values\.push_back\(\s*"([^"]*)"\s*\)', body)
    labs = [''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', x)) for x in re.findall(r'def->enum_labels\.push_back\(\s*(?:L\()?\s*((?:"(?:[^"\\]|\\.)*"\s*)+)\)?\s*\)', body)]
    opts = {v: (tr.get(l) or l) for v, l in zip(vals, labs)} if vals and len(vals)==len(labs) else None
    out[key] = {'opts': opts, 'en': lab, 'fr': tr.get(lab) or None, 'fullFr': tr.get(full) if full else None,
                'cat': cat, 'catFr': tr.get(cat) if cat else None, 'unit': (tr.get(side) or side) if side else None}
json.dump(out, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out))
