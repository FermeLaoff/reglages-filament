/**
 * Cas de référence du cahier des charges : Polymaker PolyFlex TPU95 sur Anycubic Kobra S1.
 * TPU 95A = 20–40 mm/s → paroi externe ~25, interne ~30, remplissage ~35, première couche ~20.
 */
import { describe, expect, it } from 'vitest';
import { EXTRUSION_SPEEDS } from '../src/engine';
import { kobraS1, LAYERS, OBJECTIVES, run, tpu95Input } from './helpers';

describe('TPU95 Polymaker + Kobra S1 (équilibré, 0,20 mm)', () => {
  const r = run(tpu95Input());

  it('reprend les vitesses de référence du cahier des charges', () => {
    expect(r.n('outer_wall_speed')).toBe(25);
    expect(r.n('inner_wall_speed')).toBe(30);
    expect(r.n('sparse_infill_speed')).toBe(35);
    expect(r.n('initial_layer_speed')).toBe(20);
  });

  it('ne génère jamais une vitesse d’extrusion au-dessus de 40 mm/s', () => {
    for (const s of EXTRUSION_SPEEDS) expect(r.n(s.key), s.key).toBeLessThanOrEqual(40);
  });

  it('fixe le débit volumique max à 3,5 mm³/s et affiche la formule', () => {
    expect(r.n('filament_max_volumetric_speed')).toBe(3.5);
    expect(r.volumetricFormula).toContain('3,5 ÷ (0,2 × 0,45)');
  });

  it('garde les températures dans la plage fabricant (buse 210–230, plateau 25–60)', () => {
    for (const k of ['nozzle_temperature', 'nozzle_temperature_initial_layer']) {
      expect(r.n(k)).toBeGreaterThanOrEqual(210);
      expect(r.n(k)).toBeLessThanOrEqual(230);
    }
    for (const k of ['textured_plate_temp', 'textured_plate_temp_initial_layer']) {
      expect(r.n(k)).toBeGreaterThanOrEqual(25);
      expect(r.n(k)).toBeLessThanOrEqual(60);
    }
    expect(r.v('nozzle_temperature_range_low')).toBe(210);
    expect(r.v('nozzle_temperature_range_high')).toBe(230);
  });

  it('rétraction direct drive courte (0,5–1 mm), lente, sans Z-hop', () => {
    expect(r.n('filament_retraction_length')).toBeGreaterThanOrEqual(0.5);
    expect(r.n('filament_retraction_length')).toBeLessThanOrEqual(1);
    expect(r.n('filament_retraction_speed')).toBeLessThanOrEqual(30);
    expect(r.n('filament_z_hop')).toBe(0);
  });

  it('accélérations limitées à 800–1000 mm/s²', () => {
    for (const k of ['default_acceleration', 'outer_wall_acceleration', 'inner_wall_acceleration', 'sparse_infill_acceleration', 'top_surface_acceleration', 'internal_solid_infill_acceleration']) {
      expect(r.n(k), k).toBeGreaterThanOrEqual(800);
      expect(r.n(k), k).toBeLessThanOrEqual(1000);
    }
  });

  it('ventilateur activé (le fabricant indique ON)', () => {
    expect(r.n('fan_max_speed')).toBe(100);
    expect(r.n('fan_min_speed')).toBeGreaterThan(0);
  });

  it('supports désactivés, écart Z élargi, pas de tour d’amorçage', () => {
    expect(r.v('enable_support')).toBe(false);
    expect(r.n('support_top_z_distance')).toBeGreaterThanOrEqual(0.3);
    expect(r.v('enable_prime_tower')).toBe(false);
  });

  it('générateur de paroi classique, remplissage gyroïde, pas de lissage', () => {
    expect(r.v('wall_generator')).toBe('classic');
    expect(r.v('sparse_infill_pattern')).toBe('gyroid');
    expect(r.v('ironing_type')).toBe('no ironing');
  });

  it('aucune alerte rouge sur le preset généré', () => {
    expect(r.warnings.filter((w) => w.level === 'danger')).toEqual([]);
  });

  it('avertit : séchage et colle sur PEI', () => {
    const ids = r.warnings.map((w) => w.id);
    expect(ids).toContain('sechage');
    expect(ids).toContain('colle-pei');
  });

  it('chaque réglage a une explication et une source', () => {
    for (const s of r.settings) {
      expect(s.reason.length, s.key).toBeGreaterThan(5);
      expect(s.source, s.key).toBeTruthy();
    }
  });
});

describe('TPU95 : toutes combinaisons objectif × hauteur de couche', () => {
  for (const objective of OBJECTIVES) {
    for (const layerHeight of LAYERS) {
      it(`${objective} / ${layerHeight} mm : paroi externe ≤ 40 mm/s et débit ≤ 3,5 mm³/s`, () => {
        const r = run(tpu95Input({ objective, layerHeight }));
        expect(r.n('outer_wall_speed')).toBeLessThanOrEqual(40);
        expect(r.warnings.filter((w) => w.id.startsWith('vitesse:') || w.id.startsWith('debit:'))).toEqual([]);
      });
    }
  }

  it('en 0,28 mm, le débit volumique devient le facteur limitant', () => {
    const r = run(tpu95Input({ layerHeight: 0.28 }));
    // 3,5 / (0,28 × 0,45) ≈ 27,8 mm/s
    expect(r.n('sparse_infill_speed')).toBe(27);
    expect(r.n('inner_wall_speed')).toBe(27);
  });
});

describe('TPU95 : avertissements selon l’imprimante', () => {
  it('ACE Pro présent → alerte rouge « jamais de TPU dans l’ACE Pro »', () => {
    const r = run(tpu95Input({ printer: kobraS1({ hasMultiMaterial: true }) }));
    const w = r.warnings.find((x) => x.id === 'tpu-multimateriaux');
    expect(w?.level).toBe('danger');
    expect(w?.title).toContain('ACE Pro');
    expect(r.v('enable_prime_tower')).toBe(false);
  });

  it('Bowden → rétraction plus longue que direct drive, et avertissement', () => {
    const direct = run(tpu95Input());
    const bowden = run(tpu95Input({ printer: kobraS1({ extruder: 'bowden' }) }));
    expect(bowden.n('filament_retraction_length')).toBeGreaterThan(direct.n('filament_retraction_length'));
    expect(bowden.warnings.map((w) => w.id)).toContain('tpu-bowden');
  });
});
