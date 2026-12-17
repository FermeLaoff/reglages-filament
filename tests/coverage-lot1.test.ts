/**
 * Lot 1 : onglets Qualité et Solidité couverts à 100 %.
 * Chaque paramètre du mode avancé de ces onglets est généré (règle ou défaut justifié),
 * avec une justification réelle, et exporté dans le preset processus.
 */
import { describe, expect, it } from 'vitest';
import { horsPerimetre, params } from '../src/data';
import { generate } from '../src/engine';
import { exportFilamentPreset, exportProcessPreset } from '../src/export/orca';
import { kobraS1, MATERIALS, OBJECTIVES, tpu95Input } from './helpers';

const LOT1 = params.filter((p) => p.kind === 'process' && (p.tab === 'Qualité' || p.tab === 'Solidité'));

describe('lot 1 : Qualité et Solidité', () => {
  it('le catalogue contient tous les paramètres des deux onglets (84 + 45)', () => {
    expect(LOT1.filter((p) => p.tab === 'Qualité')).toHaveLength(84);
    expect(LOT1.filter((p) => p.tab === 'Solidité')).toHaveLength(45);
  });

  for (const { id, filamentId } of MATERIALS) {
    for (const objective of OBJECTIVES) {
      it(`${filamentId} / ${objective} : chaque paramètre est généré, justifié et exporté`, () => {
        const r = generate({ printer: kobraS1(), filament: { filamentId, material: id }, objective, layerHeight: 0.2 });
        const json = exportProcessPreset(r).json;
        for (const p of LOT1) {
          const s = r.settings.find((x) => x.key === p.key);
          expect(s, p.key).toBeDefined();
          expect(['regle', 'defaut'], p.key).toContain(s!.basis);
          expect(s!.reason.length, p.key).toBeGreaterThan(20);
          expect(s!.reason, p.key).not.toMatch(/^Valeur Standard/);
          expect(json[p.key], `export ${p.key}`).toBeDefined();
          if (p.type === 'enum') expect(Object.keys(p.options!), p.key).toContain(String(s!.value));
        }
      });
    }
  }

  it('les pourcentages des paramètres « mm ou % » sont exportés avec le signe %', () => {
    const j = exportProcessPreset(generate(tpu95Input())).json;
    expect(j.seam_gap).toBe('15%');
    expect(j.small_perimeter_speed).toBe('50%');
    expect(j.infill_anchor).toBe('400%');
    expect(j.wipe_speed).toBe('80%');
    expect(j.outer_wall_line_width).toBe('0.42');
  });

  it('la courbe de compensation est exportée au format liste du slicer', () => {
    const j = exportProcessPreset(generate(tpu95Input())).json;
    expect(j.small_area_infill_flow_compensation_model).toEqual(['0,0', '\n0.2,0.4444', '\n0.4,0.6145', '\n0.6,0.7059', '\n0.8,0.7619', '\n1.5,0.8571', '\n2,0.8889', '\n3,0.9231', '\n5,0.9520', '\n10,1']);
  });

  it('TPU : pas de biseau, pas de lissage, générateur classique, remplissage sans croisement', () => {
    const r = generate(tpu95Input());
    const v = (k: string) => r.settings.find((s) => s.key === k)!.value;
    expect(v('seam_slope_type')).toBe('none');
    expect(v('ironing_type')).toBe('no ironing');
    expect(v('wall_generator')).toBe('classic');
    expect(v('sparse_infill_pattern')).toBe('gyroid');
    expect(v('infill_combination')).toBe(false);
    expect(Number(v('scarf_joint_speed'))).toBeLessThanOrEqual(40);
  });

  it('objectif Étanchéité : coutures décalées, espaces comblés partout, pont interne doublé', () => {
    const r = generate(tpu95Input({ filament: { material: 'PETG' }, objective: 'etancheite' }));
    const v = (k: string) => r.settings.find((s) => s.key === k)!.value;
    expect(v('staggered_inner_seams')).toBe(true);
    expect(v('gap_fill_target')).toBe('everywhere');
    expect(v('enable_extra_bridge_layer')).toBe('internal_bridge_only');
  });
});

describe('lot 2 : Supports', () => {
  const LOT2 = params.filter((p) => p.kind === 'process' && p.tab === 'Supports');
  it('le catalogue contient les 49 paramètres de l’onglet', () => expect(LOT2).toHaveLength(49));

  for (const { id, filamentId } of MATERIALS) {
    it(`${filamentId} : chaque paramètre est généré, justifié et exporté`, () => {
      const r = generate({ printer: kobraS1(), filament: { filamentId, material: id }, objective: 'equilibre', layerHeight: 0.2 });
      const json = exportProcessPreset(r).json;
      for (const p of LOT2) {
        const s = r.settings.find((x) => x.key === p.key);
        expect(s, p.key).toBeDefined();
        expect(s!.reason.length, p.key).toBeGreaterThan(20);
        expect(s!.reason, p.key).not.toMatch(/^Valeur Standard/);
        expect(json[p.key], `export ${p.key}`).toBeDefined();
        if (p.type === 'enum') expect(Object.keys(p.options!), p.key).toContain(String(s!.value));
      }
    });
  }

  it('TPU : supports réglés pour s’arracher (écarts, interface aérée, branches moins denses)', () => {
    const r = generate(tpu95Input());
    const n = (k: string) => Number(r.settings.find((s) => s.key === k)!.value);
    expect(n('support_top_z_distance')).toBeGreaterThanOrEqual(0.3);
    expect(n('support_bottom_z_distance')).toBeGreaterThanOrEqual(0.3);
    expect(n('support_object_xy_distance')).toBeGreaterThanOrEqual(0.6);
    expect(n('support_interface_spacing')).toBeGreaterThan(0.5);
    expect(n('support_bottom_interface_spacing')).toBeGreaterThan(0.5);
    expect(n('tree_support_top_rate')).toBeLessThan(30);
    expect(n('support_object_first_layer_gap')).toBeGreaterThan(0.2);
    expect(r.settings.find((s) => s.key === 'enable_support')!.value).toBe(false);
  });

  it('libellés relevés sur Anycubic Slicer Next 2.0.0.7', () => {
    const label = (k: string) => params.find((p) => p.key === k)!.label;
    expect(label('support_remove_small_overhang')).toBe('Ignorer les petits surplombs');
    expect(label('support_object_first_layer_gap')).toBe('Écart de première couche support/objet');
    expect(params.find((p) => p.key === 'support_ironing')!.section).toBe('Lissage de support');
  });
});

describe('lot 3 : Filament, Refroidissement, Forçage des réglages, Avancé', () => {
  // Hors lot 3 : pages Multi-matériaux, Dépendances et Notes (lot 5), et les paramètres de pilonnage.
  const LOT3 = params.filter((p) => p.kind === 'filament'
    && /^(Filament|Refroidissement|Forçage des réglages|Avancé) ›/.test(p.section)
    && p.key !== 'filament_ramming_parameters');

  for (const { id, filamentId } of MATERIALS) {
    it(`${filamentId} : chaque paramètre est généré, justifié et exporté`, () => {
      const r = generate({ printer: kobraS1(), filament: { filamentId, material: id }, objective: 'equilibre', layerHeight: 0.2 });
      const json = exportFilamentPreset(r).json;
      const aliases = new Set(params.flatMap((p) => p.exportAliases ?? []));
      for (const p of LOT3) {
        // Les variantes de plateau et de buse sont exportées avec la valeur de leur réglage principal.
        if (aliases.has(p.key)) { expect(json[p.key], `export ${p.key}`).toBeDefined(); continue; }
        const s = r.settings.find((x) => x.key === p.key);
        expect(s, p.key).toBeDefined();
        expect(s!.reason.length, p.key).toBeGreaterThan(20);
        expect(s!.reason, p.key).not.toMatch(/^Valeur Standard/);
        expect(json[p.key], `export ${p.key}`).toBeDefined();
        if (p.type === 'enum' && s!.value !== 'nil') expect(Object.keys(p.options!), p.key).toContain(String(s!.value));
      }
    });
  }

  it('les clés 2.0.0.7 hors Multi-matériaux sont toutes couvertes', () => {
    const r = generate(tpu95Input());
    for (const k of ['fan_speed_after_x_layers', 'fan_p2_speed_before_x_layers', 'fan_p3_speed', 'fan_p4_speed', 'filament_long_retractions_when_cut', 'filament_retraction_distances_when_cut']) {
      expect(r.settings.find((s) => s.key === k), k).toBeDefined();
    }
  });

  it('TPU95 : rétraction courte et lente, pas de saut en Z, le reste suit l’imprimante', () => {
    const j = exportFilamentPreset(generate(tpu95Input())).json;
    expect(Number((j.filament_retraction_length as string[])[0])).toBeLessThanOrEqual(1);
    expect((j.filament_z_hop as string[])[0]).toBe('0');
    for (const k of ['filament_z_hop_types', 'filament_wipe', 'filament_retract_before_wipe', 'filament_retract_lift_enforce']) {
      expect(j[k], k).toEqual(['nil']);
    }
    expect(j.temperature_vitrification).toEqual(['30']);
    expect(j.overhang_fan_threshold).toEqual(['95%']);
    expect(j.eng_plate_temp).toEqual(j.textured_plate_temp);
  });

  it('les pourcentages du filament gardent le format du slicer', () => {
    const j = exportFilamentPreset(generate(tpu95Input())).json;
    expect(j.filament_shrink).toEqual(['100%']);
    expect(j.filament_shrinkage_compensation_z).toEqual(['100%']);
    expect(j.fan_max_speed).toEqual(['100']);
    expect(j.adaptive_pressure_advance_model).toEqual(['0,0,0\n0,0,0']);
  });

  it('ABS : montée progressive du ventilateur et seuil de surplomb du profil Anycubic', () => {
    const r = generate({ printer: kobraS1(), filament: { filamentId: 'generic-abs', material: 'ABS' }, objective: 'equilibre', layerHeight: 0.2 });
    const v = (k: string) => r.settings.find((s) => s.key === k)!.value;
    expect(v('full_fan_speed_layer')).toBe(100);
    expect(v('overhang_fan_threshold')).toBe('25%');
    expect(v('temperature_vitrification')).toBe(100);
  });
});

describe('ASA et ABS : le caisson garde sa chaleur', () => {
  for (const material of ['ASA', 'ABS'] as const) {
    it(`${material} : extraction coupée pendant l’impression, active à la fin, consignes de préparation`, () => {
      const r = generate({ printer: kobraS1(), filament: { filamentId: `generic-${material.toLowerCase()}`, material }, objective: 'equilibre', layerHeight: 0.2 });
      const v = (k: string) => r.settings.find((s) => s.key === k)!.value;
      expect(v('during_print_exhaust_fan_speed')).toBe(0);
      expect(Number(v('complete_print_exhaust_fan_speed'))).toBeGreaterThan(0);
      const w = r.warnings.find((x) => x.id === 'enceinte')!;
      expect(w.level).toBe('attention');
      expect(w.message).toMatch(/colle/);
      expect(w.message).toMatch(/préchauff/);
    });
  }
});

describe('préchauffage et notes du filament', () => {
  const asa = () => generate({ printer: kobraS1(), filament: { filamentId: 'generic-asa', material: 'ASA' }, objective: 'equilibre', layerHeight: 0.2 });
  it('ASA capot fermé : G-code de préchauffage en une seule chaîne, attente en millisecondes', () => {
    const j = exportFilamentPreset(asa()).json;
    const g = j.filament_start_gcode as string[];
    expect(g).toHaveLength(1);
    expect(g[0]).toMatch(/M104 S170/);
    expect(g[0]).toMatch(/G4 P600000/);
    expect(g[0]).toMatch(/M109 S\{nozzle_temperature_initial_layer\[initial_extruder\]\}/);
    expect(g[0].split('\n').length).toBe(5);
  });
  it('PLA : pas de préchauffage, G-code identique au profil système', () => {
    const j = exportFilamentPreset(generate(tpu95Input())).json;
    expect(j.filament_start_gcode).toEqual(['; filament start gcode']);
  });
  it('les notes du filament reprennent les alertes, en une seule chaîne', () => {
    const j = exportFilamentPreset(asa()).json;
    const n = j.filament_notes as string[];
    expect(n).toHaveLength(1);
    expect(n[0]).toMatch(/\[ATTENTION\] Préparer l’impression du ASA/);
    expect(n[0]).toMatch(/Séchage/);
    const t = exportFilamentPreset(generate(tpu95Input())).json.filament_notes as string[];
    expect(t[0]).toMatch(/colle en bâton/);
  });
});

describe('lot 5 : Autres, Multi-matériaux, hors périmètre — couverture totale', () => {
  const hors = new Set(horsPerimetre.flatMap((g) => g.keys.map((h) => h.key)));
  const aliases = new Set(params.flatMap((p) => p.exportAliases ?? []));

  for (const { id, filamentId } of MATERIALS) {
    it(`${filamentId} : chaque paramètre du catalogue est une règle, un défaut justifié ou hors périmètre, et il est exporté`, () => {
      const r = generate({ printer: kobraS1(), filament: { filamentId, material: id }, objective: 'equilibre', layerHeight: 0.2 });
      const fil = exportFilamentPreset(r).json;
      const pro = exportProcessPreset(r).json;
      for (const p of params) {
        const json = p.kind === 'filament' ? fil : pro;
        if (hors.has(p.key) || aliases.has(p.key)) { expect(json[p.key], `export ${p.key}`).toBeDefined(); continue; }
        const s = r.settings.find((x) => x.key === p.key);
        expect(s, p.key).toBeDefined();
        expect(s!.reason, p.key).not.toMatch(/^Valeur Standard/);
        expect(s!.reason.length, p.key).toBeGreaterThan(20);
        expect(json[p.key], `export ${p.key}`).toBeDefined();
      }
    });
  }

  it('les conditions de dépendance restent des chaînes vides, comme dans le profil système', () => {
    const j = exportFilamentPreset(generate(tpu95Input())).json;
    expect(j.compatible_printers_condition).toBe('');
    expect(j.compatible_prints_condition).toBe('');
    expect(j.filament_cooling_moves).toEqual(['0']);
  });

  it('ASA sur imprimante ouverte : paravent ; capot fermé : pas de paravent', () => {
    const open = generate({ printer: { ...kobraS1(), enclosure: 'ouverte' }, filament: { filamentId: 'generic-asa', material: 'ASA' }, objective: 'equilibre', layerHeight: 0.2 });
    expect(open.settings.find((s) => s.key === 'draft_shield')!.value).toBe('enabled');
    const closed = generate({ printer: kobraS1(), filament: { filamentId: 'generic-asa', material: 'ASA' }, objective: 'equilibre', layerHeight: 0.2 });
    expect(closed.settings.find((s) => s.key === 'draft_shield')!.value).toBe('disabled');
  });

  it('les réglages de sortie G-code suivent le profil Standard de chaque imprimante', () => {
    const r = generate({ ...tpu95Input(), printer: { ...kobraS1(), printerId: 'bambu-lab-p1s' } });
    expect(r.settings.find((s) => s.key === 'exclude_object')!.value).toBe(false);
    expect(generate(tpu95Input()).settings.find((s) => s.key === 'exclude_object')!.value).toBe(true);
  });

  it('les notes du processus rappellent le filament et l’objectif', () => {
    const n = String(generate(tpu95Input()).settings.find((s) => s.key === 'notes')!.value);
    expect(n).toMatch(/PolyFlex TPU95/);
    expect(n).toMatch(/Équilibr/);
  });
});
