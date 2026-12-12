/**
 * Export des presets : structure identique aux presets exportés par Anycubic Slicer Next.
 */
import { describe, expect, it } from 'vitest';
import exampleAsa from '../src/data/reference/exemple-filament-utilisateur-asa.json';
import exampleFilament from '../src/data/reference/exemple-filament-utilisateur-tpu.json';
import exampleProcess from '../src/data/reference/exemple-process-utilisateur.json';
import standardFile from '../src/data/reference/standard-anycubic-kobra-s1-0.4.json';
const standard = standardFile.values;
import { applyEdit, generate } from '../src/engine';
import { toMarkdown, toSummary } from '../src/export/markdown';
import { exportFilamentPreset, exportProcessPreset, safeFileName, toJsonText } from '../src/export/orca';
import { kobraS1, MATERIALS, tpu95Input } from './helpers';

const shape = (v: unknown) => (Array.isArray(v) ? 'array' : typeof v);

describe('preset filament TPU95', () => {
  const r = generate(tpu95Input());
  const p = exportFilamentPreset(r);
  const j = p.json as Record<string, unknown>;

  it('a les métadonnées d’un preset utilisateur', () => {
    expect(j.from).toBe('User');
    expect(j.inherits).toBe('Anycubic TPU @Anycubic Kobra S1 0.4 nozzle');
    expect(j.is_custom_defined).toBe('0');
    expect(j.name).toBe('Polymaker PolyFlex TPU95 @Anycubic Kobra S1 0.4 nozzle');
    expect(j.filament_settings_id).toEqual([j.name]);
    expect(j.compatible_printers).toEqual(['Anycubic Kobra S1 0.4 nozzle']);
  });

  it('chaque clé a le même type de valeur que dans le preset exporté par le slicer', () => {
    const ex = exampleFilament as Record<string, unknown>;
    for (const [k, v] of Object.entries(j)) {
      expect(Object.keys(ex), `clé inconnue : ${k}`).toContain(k);
      expect(shape(v), k).toBe(shape(ex[k]));
    }
  });

  it('les réglages sont des tableaux d’une chaîne', () => {
    expect(j.nozzle_temperature).toEqual(['220']);
    expect(j.filament_max_volumetric_speed).toEqual(['3.5']);
    expect(j.fan_max_speed).toEqual(['100']); // pas de % dans un preset filament
    expect(j.enable_pressure_advance).toEqual(['0']);
  });

  it('écrit aussi les variantes de buse Anycubic (_BRASS, _HS) et tous les plateaux', () => {
    expect(j.nozzle_temperature_BRASS).toEqual(['220']);
    expect(j.nozzle_temperature_HS).toEqual(['220']);
    expect(j.nozzle_temperature_initial_layer_BRASS).toEqual(['225']);
    expect(j.fan_min_speed_BRASS).toEqual(j.fan_min_speed);
    expect(j.hot_plate_temp).toEqual(j.textured_plate_temp);
    expect(j.cool_plate_temp_initial_layer).toEqual(j.textured_plate_temp_initial_layer);
  });

  it('le parent ASA a le même nom que dans le preset « essai asa » de l’utilisateur', () => {
    const asa = exportFilamentPreset(generate({ ...tpu95Input(), filament: { material: 'ASA' } }));
    expect(asa.json.inherits).toBe(exampleAsa.inherits);
  });
});

describe('preset processus TPU95', () => {
  const r = generate(tpu95Input());
  const p = exportProcessPreset(r);
  const j = p.json as Record<string, unknown>;

  it('hérite du Standard Kobra S1 et porte les métadonnées attendues', () => {
    expect(j.inherits).toBe('0.20mm Standard @Anycubic Kobra S1 0.4 nozzle');
    expect(j.inherits).toBe(exampleProcess.inherits);
    expect(j.from).toBe('User');
    expect(j.print_settings_id).toBe(j.name);
    expect(j.name).toBe('0.20mm Équilibré Polymaker PolyFlex TPU95 @Anycubic Kobra S1 0.4 nozzle');
  });

  it('chaque clé existe dans le Standard avec le même type de valeur', () => {
    const ref = standard as Record<string, unknown>;
    const meta = ['from', 'inherits', 'is_custom_defined', 'name', 'print_settings_id', 'version'];
    for (const [k, v] of Object.entries(j)) {
      if (meta.includes(k)) {
        expect(shape(v)).toBe(shape((exampleProcess as Record<string, unknown>)[k]));
        continue;
      }
      expect(Object.keys(ref), `clé inconnue : ${k}`).toContain(k);
      expect(shape(v), k).toBe(shape(ref[k]));
    }
  });

  it('formate nombres, booléens, pourcentages et listes comme le slicer', () => {
    expect(j.outer_wall_speed).toBe('25');
    expect(j.layer_height).toBe('0.2');
    expect(j.sparse_infill_density).toBe('15%');
    expect(j.seam_gap).toBe('15%');
    expect(j.reduce_crossing_wall).toBe('1');
    expect(j.enable_support).toBe('0');
    expect(j.sparse_infill_pattern).toBe('gyroid');
    expect(j.wall_sequence).toBe('inner wall/outer wall');
  });

  it('les pourcentages du Standard sont au même format que les nôtres', () => {
    for (const k of ['sparse_infill_density', 'seam_gap', 'bridge_density', 'infill_wall_overlap', 'small_perimeter_speed']) {
      expect(String((standard as Record<string, unknown>)[k]), k).toMatch(/%$/);
      expect(String(j[k]), k).toMatch(/^\d+(\.\d+)?%$/);
    }
  });

  it('exporte les valeurs modifiées à la main', () => {
    const edited = applyEdit(r, 'outer_wall_speed', 22);
    expect(exportProcessPreset(edited).json.outer_wall_speed).toBe('22');
  });

  it('texte JSON indenté de 4 espaces, comme les exports du slicer', () => {
    expect(toJsonText(p)).toContain('\n    "outer_wall_speed": "25",');
  });
});

describe('toutes les matières', () => {
  it.each(MATERIALS)('$filamentId : un parent système est défini et aucune valeur n’est vide', ({ id, filamentId }) => {
    const r = generate({ printer: kobraS1(), filament: { filamentId, material: id }, objective: 'equilibre', layerHeight: 0.2 });
    const f = exportFilamentPreset(r).json;
    const pr = exportProcessPreset(r).json;
    expect(String(f.inherits).length, id).toBeGreaterThan(0);
    for (const [k, v] of [...Object.entries(f), ...Object.entries(pr)]) {
      const s = Array.isArray(v) ? v.join('') : String(v);
      expect(s, k).not.toMatch(/undefined|NaN|null/);
    }
  });
});

describe('noms de fichiers et fiches', () => {
  it('nom de fichier sans caractères spéciaux', () => {
    expect(safeFileName('0.20mm Équilibré Polymaker @Anycubic Kobra S1 0.4 nozzle')).toBe('0.20mm Equilibre Polymaker - Anycubic Kobra S1 0.4 nozzle');
    const p = exportFilamentPreset(generate(tpu95Input()));
    expect(p.fileName).toMatch(/^[A-Za-z0-9 ._-]+$/);
  });

  it('la fiche Markdown contient tous les réglages, les avertissements et la comparaison', () => {
    const r = generate(tpu95Input({ printer: kobraS1({ hasMultiMaterial: true }) }));
    const md = toMarkdown(r);
    for (const s of r.settings) expect(md, s.key).toContain(s.label.replace(/\|/g, '\\|'));
    expect(md).toContain('Ne jamais charger le TPU dans l’ACE Pro');
    expect(md).toContain('## Comparaison avec le processus Standard');
    expect(md).toContain('3,5 ÷ (0,2 × 0,45)');
  });

  it('le résumé reprend les valeurs clés et les alertes', () => {
    const s = toSummary(generate(tpu95Input({ printer: kobraS1({ hasMultiMaterial: true }) })));
    expect(s).toContain('paroi ext. 25 mm/s');
    expect(s).toMatch(/buse 220 (°C|℃)/);
    expect(s).toContain('ACE Pro');
  });
});
