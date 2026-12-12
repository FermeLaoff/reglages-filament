import { generate, type GenerationInput, type MaterialId, type ObjectiveId } from '../src/engine';

export const kobraS1 = (over: Partial<GenerationInput['printer']> = {}): GenerationInput['printer'] => ({
  printerId: 'anycubic-kobra-s1',
  nozzleDiameter: 0.4,
  extruder: 'direct',
  enclosure: 'fermee',
  hasMultiMaterial: false,
  nozzleMaterial: 'laiton',
  ...over,
});

export const tpu95Input = (over: Partial<GenerationInput> = {}): GenerationInput => ({
  printer: kobraS1(),
  filament: { filamentId: 'polymaker-polyflex-tpu95', material: 'TPU', hardness: '95A' },
  objective: 'equilibre',
  layerHeight: 0.2,
  ...over,
});

export const run = (input: GenerationInput) => {
  const r = generate(input);
  const v = (k: string) => {
    const s = r.settings.find((x) => x.key === k);
    if (!s) throw new Error(`réglage absent : ${k}`);
    return s.value;
  };
  return { ...r, v, n: (k: string) => Number(v(k)) };
};

export const MATERIALS: { id: MaterialId; filamentId: string }[] = [
  { id: 'PLA', filamentId: 'generic-pla' },
  { id: 'PETG', filamentId: 'generic-petg' },
  { id: 'TPU', filamentId: 'generic-tpu-95a' },
  { id: 'TPU', filamentId: 'polymaker-polyflex-tpu95' },
  { id: 'ABS', filamentId: 'generic-abs' },
  { id: 'ASA', filamentId: 'generic-asa' },
  { id: 'PA', filamentId: 'generic-pa' },
  { id: 'PC', filamentId: 'generic-pc' },
];
export const OBJECTIVES: ObjectiveId[] = ['equilibre', 'solidite', 'flexibilite', 'detail', 'rapidite', 'etancheite'];
export const LAYERS = [0.12, 0.16, 0.2, 0.24, 0.28];
