/**
 * Règles métier vérifiées sur toutes les matières, tous les objectifs et toutes les hauteurs de couche.
 */
import { describe, expect, it } from 'vitest';
import { getMaterial, paramByKey } from '../src/data';
import { EXTRUSION_SPEEDS, resolveContext } from '../src/engine';
import { extrusionSection } from '../src/engine/rules/speed';
import { kobraS1, LAYERS, MATERIALS, OBJECTIVES, run } from './helpers';

describe.each(MATERIALS)('$filamentId', ({ id, filamentId }) => {
  for (const objective of OBJECTIVES) {
    for (const layerHeight of LAYERS) {
      it(`${objective} / ${layerHeight} mm`, () => {
        const input = { printer: kobraS1(), filament: { filamentId, material: id }, objective, layerHeight };
        const r = run(input);
        const ctx = resolveContext(input);
        const fabMax = ctx.printSpeed.value.max;
        const mvs = ctx.maxVolumetricSpeed.value;

        // 1. Aucune vitesse d'extrusion au-dessus du max fabricant / générique
        // 2. Aucune vitesse au-dessus du plafond de débit volumique
        for (const s of EXTRUSION_SPEEDS) {
          const v = r.n(s.key);
          expect(v, s.key).toBeLessThanOrEqual(fabMax);
          expect(v * extrusionSection(s, r.n, 0.4), `débit ${s.key}`).toBeLessThanOrEqual(mvs + 1e-9);
        }
        // 3. Températures dans la plage
        const nt = ctx.nozzleTemp.value;
        const bt = ctx.bedTemp.value;
        for (const k of ['nozzle_temperature', 'nozzle_temperature_initial_layer']) {
          expect(r.n(k)).toBeGreaterThanOrEqual(nt.min);
          expect(r.n(k)).toBeLessThanOrEqual(nt.max);
        }
        for (const k of ['textured_plate_temp', 'textured_plate_temp_initial_layer']) {
          expect(r.n(k)).toBeGreaterThanOrEqual(bt.min);
          expect(r.n(k)).toBeLessThanOrEqual(bt.max);
        }
        // 4. Aucune alerte rouge sur un preset généré
        expect(r.warnings.filter((w) => w.level === 'danger').map((w) => w.id)).toEqual([]);
        // 5. Toutes les valeurs « enum » sont des options valides du slicer
        for (const s of r.settings) {
          const meta = paramByKey[s.key];
          if (meta.type === 'enum' && s.value !== 'nil') expect(Object.keys(meta.options!), s.key).toContain(String(s.value));
        }
      });
    }
  }
});

describe('matières flexibles vs rigides', () => {
  const base = { printer: kobraS1(), objective: 'equilibre' as const, layerHeight: 0.2 };
  const tpu = run({ ...base, filament: { filamentId: 'generic-tpu-95a', material: 'TPU' } });
  const pla = run({ ...base, filament: { filamentId: 'generic-pla', material: 'PLA' } });

  it('accélérations du TPU bien plus basses que celles du PLA', () => {
    expect(tpu.n('default_acceleration')).toBeLessThanOrEqual(1000);
    expect(pla.n('default_acceleration')).toBeGreaterThan(tpu.n('default_acceleration') * 3);
  });

  it('débit volumique max par matière (TPU 95A ≈ 3,5 ; PLA 12–15 ; PETG 8–10)', () => {
    const petg = run({ ...base, filament: { filamentId: 'generic-petg', material: 'PETG' } });
    expect(tpu.n('filament_max_volumetric_speed')).toBe(3.5);
    expect(pla.n('filament_max_volumetric_speed')).toBeGreaterThanOrEqual(12);
    expect(pla.n('filament_max_volumetric_speed')).toBeLessThanOrEqual(15);
    expect(petg.n('filament_max_volumetric_speed')).toBeGreaterThanOrEqual(8);
    expect(petg.n('filament_max_volumetric_speed')).toBeLessThanOrEqual(10);
  });

  it('rétraction Bowden plus longue que direct drive pour toutes les matières', () => {
    for (const { id, filamentId } of MATERIALS) {
      const d = run({ ...base, filament: { filamentId, material: id } });
      const b = run({ ...base, printer: kobraS1({ extruder: 'bowden' }), filament: { filamentId, material: id } });
      expect(b.n('filament_retraction_length'), id).toBeGreaterThan(d.n('filament_retraction_length'));
    }
  });

  it('un TPU plus souple (85A) a un débit et des vitesses plus bas qu’un 95A', () => {
    const soft = run({ ...base, filament: { material: 'TPU', hardness: '85A' } });
    expect(soft.n('filament_max_volumetric_speed')).toBeLessThan(3.5);
    expect(soft.n('outer_wall_speed')).toBeLessThan(tpu.n('outer_wall_speed'));
    expect(soft.n('filament_retraction_length')).toBeLessThan(tpu.n('filament_retraction_length'));
  });
});

describe('avertissements automatiques', () => {
  const base = { printer: kobraS1(), objective: 'equilibre' as const, layerHeight: 0.2 };
  const ids = (material: Parameters<typeof getMaterial>[0], over = {}) =>
    run({ ...base, ...over, filament: { material } }).warnings.map((w) => w.id);

  it('séchage recommandé pour TPU, PA et PETG', () => {
    for (const m of ['TPU', 'PA', 'PETG'] as const) expect(ids(m), m).toContain('sechage');
    expect(ids('PLA')).not.toContain('sechage');
  });

  it('enceinte recommandée pour ABS, ASA, PA quand l’imprimante est ouverte', () => {
    for (const m of ['ABS', 'ASA', 'PA'] as const) {
      const w = run({ ...base, printer: kobraS1({ enclosure: 'ouverte' }), filament: { material: m } }).warnings.find((x) => x.id === 'enceinte');
      expect(w?.level, m).toBe('attention');
    }
  });

  it('buse acier trempé exigée pour un filament abrasif sur buse laiton', () => {
    const r = run({ ...base, filament: { material: 'PA', abrasive: true } });
    expect(r.warnings.find((w) => w.id === 'abrasif')?.level).toBe('danger');
    const ok = run({ ...base, printer: kobraS1({ nozzleMaterial: 'acier_trempe' }), filament: { material: 'PA', abrasive: true } });
    expect(ok.warnings.map((w) => w.id)).not.toContain('abrasif');
  });

  it('signale les données génériques (pas de donnée fabricant)', () => {
    expect(ids('PLA')).toContain('donnees-generiques');
    const r = run(
      { ...base, filament: { material: 'PLA', manufacturer: { nozzleTemp: { min: 200, max: 220 }, bedTemp: { min: 55, max: 60 }, printSpeed: { min: 40, max: 150 } } } },
    );
    expect(r.warnings.map((w) => w.id)).not.toContain('donnees-generiques');
  });
});

describe('priorité et provenance des données', () => {
  const base = { printer: kobraS1(), objective: 'equilibre' as const, layerHeight: 0.2 };

  it('la saisie utilisateur prime sur la base et respecte la nouvelle plage', () => {
    const r = run({ ...base, filament: { filamentId: 'polymaker-polyflex-tpu95', material: 'TPU', manufacturer: { nozzleTemp: { min: 225, max: 235 }, printSpeed: { min: 15, max: 30 } } } });
    expect(r.n('nozzle_temperature')).toBeGreaterThanOrEqual(225);
    expect(r.n('outer_wall_speed')).toBeLessThanOrEqual(30);
    expect(r.settings.find((s) => s.key === 'nozzle_temperature_range_low')?.source).toBe('fabricant');
  });

  it('sans donnée fabricant, les valeurs sont marquées « base » et jamais « fabricant »', () => {
    const r = run({ ...base, filament: { material: 'PETG' } });
    const ctx = resolveContext({ ...base, filament: { material: 'PETG' } });
    expect(ctx.nozzleTemp.source).toBe('base');
    expect(ctx.printSpeed.source).toBe('base');
    expect(r.settings.find((s) => s.key === 'nozzle_temperature_range_low')?.source).toBe('base');
  });

  it('le débit volumique max est toujours marqué comme valeur de base (jamais « fabricant »)', () => {
    const ctx = resolveContext({ ...base, filament: { filamentId: 'polymaker-polyflex-tpu95', material: 'TPU' } });
    expect(ctx.maxVolumetricSpeed.source).not.toBe('fabricant');
  });
});

describe('hiérarchie des vitesses', () => {
  it('la paroi extérieure n’est jamais plus rapide que la paroi intérieure, ni le dessus que le plein', () => {
    for (const { id, filamentId } of MATERIALS) {
      for (const objective of OBJECTIVES) {
        for (const layerHeight of LAYERS) {
          const r = run({ printer: kobraS1(), filament: { filamentId, material: id }, objective, layerHeight });
          expect(r.n('outer_wall_speed'), `${filamentId} ${objective} ${layerHeight}`).toBeLessThanOrEqual(r.n('inner_wall_speed'));
          expect(r.n('top_surface_speed'), `${filamentId} ${objective} ${layerHeight}`).toBeLessThanOrEqual(r.n('internal_solid_infill_speed'));
        }
      }
    }
  });
});
