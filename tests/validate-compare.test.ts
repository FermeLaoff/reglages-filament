/**
 * Modifications manuelles (alertes en direct) et comparaison avec le processus Standard.
 */
import { describe, expect, it } from 'vitest';
import { applyEdit, compareWithReference, generate } from '../src/engine';
import { tpu95Input } from './helpers';

describe('modification manuelle', () => {
  const base = generate(tpu95Input());

  it('monter la paroi externe au-delà du max fabricant déclenche une alerte rouge', () => {
    const edited = applyEdit(base, 'outer_wall_speed', 60);
    const w = edited.warnings.filter((x) => x.keys?.includes('outer_wall_speed'));
    expect(w.map((x) => x.level)).toContain('danger');
    expect(w.map((x) => x.id)).toContain('vitesse:outer_wall_speed');
    expect(edited.settings.find((s) => s.key === 'outer_wall_speed')?.source).toBe('manuel');
  });

  it('une vitesse sous le max mais au-delà du débit volumique déclenche aussi une alerte', () => {
    const edited = applyEdit(applyEdit(base, 'layer_height', 0.28), 'sparse_infill_speed', 38);
    const w = edited.warnings.find((x) => x.id === 'vitesse:sparse_infill_speed')!;
    expect(w.level).toBe('danger');
    expect(w.message).toMatch(/débit max du filament/);
  });

  it('une température hors plage fabricant déclenche une alerte rouge', () => {
    const edited = applyEdit(base, 'nozzle_temperature', 240);
    expect(edited.warnings.find((x) => x.id === 'temp:nozzle_temperature')?.level).toBe('danger');
  });

  it('accélération ou rétraction trop fortes pour un TPU → alerte orange', () => {
    const edited = applyEdit(applyEdit(base, 'outer_wall_acceleration', 5000), 'filament_retraction_length', 3);
    const ids = edited.warnings.map((x) => x.id);
    expect(ids).toContain('accel:outer_wall_acceleration');
    expect(ids).toContain('retraction-tpu');
  });

  it('revenir à une valeur correcte fait disparaître l’alerte', () => {
    const back = applyEdit(applyEdit(base, 'outer_wall_speed', 60), 'outer_wall_speed', 25);
    expect(back.warnings.filter((x) => x.level === 'danger')).toEqual([]);
  });
});

describe('comparaison avec « 0.20mm Standard @Anycubic Kobra S1 0.4 nozzle »', () => {
  const cmp = compareWithReference(generate(tpu95Input()))!;
  const row = (k: string) => cmp.rows.find((r) => r.setting.key === k)!;

  it('trouve le profil Standard de la Kobra S1', () => {
    expect(cmp.referenceName).toBe('0.20mm Standard @Anycubic Kobra S1 0.4 nozzle');
  });

  it('montre la paroi externe du Standard (200 mm/s) comme une erreur évitée', () => {
    expect(row('outer_wall_speed').reference).toBe(200);
    expect(row('outer_wall_speed').changed).toBe(true);
    expect(row('outer_wall_speed').problems.length).toBeGreaterThan(0);
    expect(row('inner_wall_speed').reference).toBe(300);
  });

  it('convertit les valeurs relatives du Standard (pont interne 150 %)', () => {
    expect(row('internal_bridge_speed').reference).toBe(45);
  });

  it('au moins 10 paramètres du Standard sont inadaptés au TPU', () => {
    expect(cmp.problemCount).toBeGreaterThanOrEqual(10);
  });

  it('un paramètre identique au Standard n’est pas marqué modifié', () => {
    expect(row('resolution').changed).toBe(false);
  });
});

describe('garde-fou du lot 4 : réglage, valeur, limite du filament, correction', () => {
  const base = generate(tpu95Input());
  it('le Standard (200 mm/s) avec le TPU95 : chaque alerte nomme le réglage, la valeur, la limite et la correction', () => {
    const edited = applyEdit(base, 'outer_wall_speed', 200);
    const w = edited.warnings.find((x) => x.id === 'vitesse:outer_wall_speed')!;
    expect(w.title).toMatch(/Paroi extérieure/);
    expect(w.message).toMatch(/outer_wall_speed\) : 200 mm\/s/);
    expect(w.message).toMatch(/Limite du filament : 40 mm\/s/);
    expect(w.message).toMatch(/Correction proposée : 40 mm\/s/);
    expect(w.fix).toEqual([{ key: 'outer_wall_speed', value: 40 }]);
    // Appliquer la correction fait disparaître l'alerte
    const fixed = applyEdit(edited, 'outer_wall_speed', 40);
    expect(fixed.warnings.find((x) => x.id === 'vitesse:outer_wall_speed')).toBeUndefined();
  });
  it('accélération du Standard avec un TPU : correction à 1000 mm/s²', () => {
    const w = applyEdit(base, 'default_acceleration', 10000).warnings.find((x) => x.id === 'accel:default_acceleration')!;
    expect(w.message).toMatch(/10000 mm\/s²/);
    expect(w.fix).toEqual([{ key: 'default_acceleration', value: 1000 }]);
  });
  it('débit volumique max relevé : correction à la valeur de référence', () => {
    const w = applyEdit(base, 'filament_max_volumetric_speed', 8).warnings.find((x) => x.id === 'debit-max')!;
    expect(w.fix?.[0].key).toBe('filament_max_volumetric_speed');
  });
  it('quand le débit limite plus que le fabricant, la correction suit le débit', () => {
    const edited = applyEdit(applyEdit(base, 'layer_height', 0.28), 'sparse_infill_speed', 38);
    const w = edited.warnings.find((x) => x.id === 'vitesse:sparse_infill_speed')!;
    const v = Number(w.fix![0].value);
    expect(v).toBeLessThan(38);
    expect(applyEdit(edited, 'sparse_infill_speed', v).warnings.find((x) => x.id === 'vitesse:sparse_infill_speed')).toBeUndefined();
  });
});
