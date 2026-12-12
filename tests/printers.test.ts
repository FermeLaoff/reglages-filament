/**
 * Imprimantes importées des profils OrcaSlicer : règles métier et export pour chacune.
 */
import { describe, expect, it } from 'vitest';
import { printers, referenceProcesses } from '../src/data';
import { compareWithReference, EXTRUSION_SPEEDS, generate, resolveContext, type GenerationInput } from '../src/engine';
import { extrusionSection } from '../src/engine/rules/speed';
import { exportFilamentPreset, exportProcessPreset } from '../src/export/orca';
import { MATERIALS } from './helpers';

const shape = (v: unknown) => (Array.isArray(v) ? 'array' : typeof v);
const ACCEL = ['default_acceleration', 'outer_wall_acceleration', 'inner_wall_acceleration', 'travel_acceleration', 'sparse_infill_acceleration'];

const inputFor = (printerId: string, filamentId: string, material: GenerationInput['filament']['material'], objective: GenerationInput['objective'] = 'equilibre', layerHeight = 0.2): GenerationInput => {
  const p = printers.find((x) => x.id === printerId)!;
  return {
    printer: { printerId, nozzleDiameter: p.defaultNozzle, extruder: p.extruder, enclosure: p.enclosure, hasMultiMaterial: false, nozzleMaterial: p.nozzleMaterial },
    filament: { filamentId, material },
    objective,
    layerHeight,
  };
};

it('la base contient les 7 imprimantes prévues', () => {
  expect(printers.map((p) => p.id).sort()).toEqual([
    'anycubic-kobra-s1', 'bambu-lab-a1', 'bambu-lab-p1s', 'creality-ender-3-v3', 'creality-k1c', 'elegoo-centauri-carbon', 'prusa-mk4',
  ]);
});

describe.each(printers.map((p) => [p.id, p] as const))('%s', (id, printer) => {
  it('a un processus Standard de référence et des parents filament pour chaque matière', () => {
    expect(referenceProcesses[`${id}@${printer.defaultNozzle}`]).toBeDefined();
    for (const m of ['PLA', 'PETG', 'TPU', 'ABS', 'ASA', 'PA', 'PC']) expect(printer.orca.filamentInherits?.[m], m).toBeTruthy();
  });

  for (const { id: mat, filamentId } of MATERIALS) {
    for (const [objective, h] of [['equilibre', 0.2], ['detail', 0.12], ['rapidite', 0.28]] as const) {
      it(`${filamentId} / ${objective} ${h} mm : limites respectées`, () => {
        if (h > printer.limits.maxLayerHeight) return;
        const input = inputFor(id, filamentId, mat, objective, h);
        const r = generate(input);
        const ctx = resolveContext(input);
        const n = (k: string) => Number(r.settings.find((s) => s.key === k)!.value);
        for (const s of EXTRUSION_SPEEDS) {
          expect(n(s.key), s.key).toBeLessThanOrEqual(Math.min(ctx.printSpeed.value.max, printer.limits.maxSpeed));
          expect(n(s.key) * extrusionSection(s, n, ctx.nozzle), `débit ${s.key}`).toBeLessThanOrEqual(ctx.maxVolumetricSpeed.value + 1e-9);
        }
        for (const k of ACCEL) expect(n(k), k).toBeLessThanOrEqual(printer.limits.maxAcceleration);
        expect(n('nozzle_temperature')).toBeLessThanOrEqual(printer.limits.maxNozzleTemp);
        expect(n('textured_plate_temp')).toBeLessThanOrEqual(printer.limits.maxBedTemp);
        expect(r.warnings.filter((w) => w.level === 'danger').map((w) => w.id)).toEqual([]);
      });
    }
  }

  it('export : parents corrects, clés connues du slicer, même forme que le Standard', () => {
    const r = generate(inputFor(id, 'generic-petg', 'PETG'));
    const proc = exportProcessPreset(r).json;
    const fil = exportFilamentPreset(r).json;
    const ref = referenceProcesses[`${id}@${printer.defaultNozzle}`].values;
    expect(proc.inherits).toBe(printer.orca.processInherits[String(printer.defaultNozzle)]);
    expect(fil.inherits).toBe(printer.orca.filamentInherits!.PETG);
    expect(fil.compatible_printers).toEqual([printer.orca.printerName[String(printer.defaultNozzle)]]);
    const meta = ['compatible_printers', 'from', 'inherits', 'is_custom_defined', 'name', 'print_settings_id', 'version'];
    for (const [k, v] of Object.entries(proc)) {
      if (meta.includes(k) || !(k in ref)) continue;
      expect(shape(v), k).toBe(shape(ref[k]));
    }
    // Variantes de buse propres à Anycubic : uniquement pour les imprimantes qui les déclarent
    const hasVariants = Object.keys(fil).some((k) => /_(BRASS|HS)$/.test(k));
    expect(hasVariants).toBe(printer.orca.nozzleVariants.length > 0);
  });

  it('comparaison avec le Standard : le TPU révèle des vitesses inadaptées', () => {
    const cmp = compareWithReference(generate(inputFor(id, 'generic-tpu-95a', 'TPU')))!;
    expect(cmp).not.toBeNull();
    expect(cmp.problemCount).toBeGreaterThan(3);
    expect(cmp.rows.find((x) => x.setting.key === 'outer_wall_speed')?.reference).toBeTypeOf('number');
  });
});
