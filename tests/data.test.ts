/**
 * Cohérence de la base de données JSON.
 */
import { describe, expect, it } from 'vitest';
import { filaments, materials, objectives, params, printers, referenceProcesses } from '../src/data';

describe('base de données', () => {
  it('contient les entrées minimales du cahier des charges', () => {
    const ids = filaments.map((f) => f.id);
    for (const id of ['polymaker-polyflex-tpu95', 'generic-pla', 'generic-petg', 'generic-tpu-95a', 'generic-abs', 'generic-asa']) expect(ids).toContain(id);
    expect(printers.map((p) => p.id)).toContain('anycubic-kobra-s1');
    expect(objectives).toHaveLength(6);
  });

  it('Polymaker PolyFlex TPU95 : données fabricant conformes', () => {
    const f = filaments.find((x) => x.id === 'polymaker-polyflex-tpu95')!;
    expect(f.hardness).toBe('95A');
    expect(f.manufacturer.nozzleTemp).toEqual({ min: 210, max: 230 });
    expect(f.manufacturer.bedTemp).toEqual({ min: 25, max: 60 });
    expect(f.manufacturer.printSpeed).toEqual({ min: 20, max: 40 });
    expect(f.manufacturer.fan).toBe('on');
  });

  it('chaque filament pointe vers une matière existante', () => {
    const mats = materials.map((m) => m.id);
    for (const f of filaments) expect(mats, f.id).toContain(f.material);
  });

  it('les plages des matières sont cohérentes', () => {
    for (const m of materials) {
      expect(m.nozzleTemp.min, m.id).toBeLessThan(m.nozzleTemp.max);
      expect(m.bedTemp.min, m.id).toBeLessThan(m.bedTemp.max);
      expect(m.printSpeed.min, m.id).toBeLessThan(m.printSpeed.max);
      expect(m.maxVolumetricSpeed, m.id).toBeGreaterThan(0);
    }
  });

  it('chaque clé processus du catalogue existe dans le profil Standard de référence (noms internes exacts)', () => {
    const ref = referenceProcesses['anycubic-kobra-s1@0.4'].values;
    for (const p of params.filter((x) => x.kind === 'process')) expect(Object.keys(ref), p.key).toContain(p.key);
  });

  it('chaque paramètre a un libellé français', () => {
    for (const p of params) expect(p.label, p.key).toMatch(/[a-zé]/i);
  });
});

describe('format Anycubic Slicer Next (exemples exportés par l’utilisateur)', () => {
  it('chaque clé filament du catalogue (et ses alias d’export) existe dans un vrai preset filament exporté', async () => {
    const example = (await import('../src/data/reference/exemple-filament-utilisateur-tpu.json')).default as Record<string, unknown>;
    for (const p of params.filter((x) => x.kind === 'filament')) {
      for (const k of [p.key, ...(p.exportAliases ?? [])]) expect(Object.keys(example), k).toContain(k);
    }
  });
});
