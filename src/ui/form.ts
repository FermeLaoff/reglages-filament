/**
 * État du formulaire (tel que saisi, en texte) et conversion vers les entrées du moteur.
 */
import { getFilament, getPrinter, printers } from '../data';
import type {
  EnclosureType,
  ExtruderType,
  GenerationInput,
  ManufacturerData,
  MaterialId,
  NozzleMaterial,
  ObjectiveId,
} from '../engine';

export interface FormState {
  printerId: string;
  nozzleDiameter: number;
  extruder: ExtruderType;
  enclosure: EnclosureType;
  hasMultiMaterial: boolean;
  nozzleMaterial: NozzleMaterial;
  /** '' = filament saisi à la main */
  filamentId: string;
  brand: string;
  model: string;
  material: MaterialId;
  hardness: string;
  color: string;
  abrasive: boolean;
  price: string;
  nozzleMin: string;
  nozzleMax: string;
  bedMin: string;
  bedMax: string;
  speedMin: string;
  speedMax: string;
  /** '' = non renseigné */
  fan: '' | 'on' | 'off' | 'pct';
  fanPct: string;
  density: string;
  diameter: string;
  objective: ObjectiveId;
  layerHeight: number;
}

export const LAYER_HEIGHTS = [0.12, 0.16, 0.2, 0.24, 0.28];
export const HARDNESSES = ['98A', '95A', '90A', '85A'];

export function printerDefaults(printerId: string): Pick<FormState, 'printerId' | 'nozzleDiameter' | 'extruder' | 'enclosure' | 'nozzleMaterial'> {
  const p = getPrinter(printerId);
  return { printerId, nozzleDiameter: p.defaultNozzle, extruder: p.extruder, enclosure: p.enclosure, nozzleMaterial: p.nozzleMaterial };
}

export const emptyManufacturer = {
  nozzleMin: '', nozzleMax: '', bedMin: '', bedMax: '', speedMin: '', speedMax: '',
  fan: '' as const, fanPct: '', density: '', diameter: '',
};

export function defaultForm(): FormState {
  return {
    ...printerDefaults(printers[0].id),
    hasMultiMaterial: false,
    filamentId: 'polymaker-polyflex-tpu95',
    brand: 'Polymaker',
    model: 'PolyFlex TPU95',
    material: 'TPU',
    hardness: '95A',
    color: '',
    abrasive: false,
    price: '',
    ...emptyManufacturer,
    objective: 'equilibre',
    layerHeight: 0.2,
  };
}

const num = (s: string): number | undefined => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};

export interface FormError {
  field: string;
  message: string;
}

export function validateForm(f: FormState): FormError[] {
  const errors: FormError[] = [];
  const pair = (a: string, b: string, field: string, label: string) => {
    const x = num(a);
    const y = num(b);
    if ((a.trim() !== '') !== (b.trim() !== '')) errors.push({ field, message: `${label} : renseignez le minimum et le maximum, ou aucun des deux.` });
    else if (x !== undefined && y !== undefined && x > y) errors.push({ field, message: `${label} : le minimum dépasse le maximum.` });
    else if ((a && x === undefined) || (b && y === undefined)) errors.push({ field, message: `${label} : nombre attendu.` });
  };
  pair(f.nozzleMin, f.nozzleMax, 'nozzle', 'Température de buse');
  pair(f.bedMin, f.bedMax, 'bed', 'Température de plateau');
  pair(f.speedMin, f.speedMax, 'speed', 'Vitesse d’impression');
  if (f.fan === 'pct') {
    const p = num(f.fanPct);
    if (p === undefined || p < 0 || p > 100) errors.push({ field: 'fan', message: 'Ventilateur : pourcentage entre 0 et 100.' });
  }
  return errors;
}

export function toInput(f: FormState): GenerationInput {
  const m: ManufacturerData = {};
  const range = (a: string, b: string) => {
    const min = num(a);
    const max = num(b);
    return min !== undefined && max !== undefined ? { min, max } : undefined;
  };
  m.nozzleTemp = range(f.nozzleMin, f.nozzleMax);
  m.bedTemp = range(f.bedMin, f.bedMax);
  m.printSpeed = range(f.speedMin, f.speedMax);
  if (f.fan === 'on' || f.fan === 'off') m.fan = f.fan;
  if (f.fan === 'pct' && num(f.fanPct) !== undefined) m.fan = num(f.fanPct);
  m.density = num(f.density);
  m.diameter = num(f.diameter);
  for (const k of Object.keys(m) as (keyof ManufacturerData)[]) if (m[k] === undefined) delete m[k];

  const db = f.filamentId ? getFilament(f.filamentId) : undefined;
  return {
    printer: {
      printerId: f.printerId,
      nozzleDiameter: f.nozzleDiameter,
      extruder: f.extruder,
      enclosure: f.enclosure,
      hasMultiMaterial: f.hasMultiMaterial,
      nozzleMaterial: f.nozzleMaterial,
    },
    filament: {
      filamentId: db?.id,
      brand: f.brand.trim() || db?.brand,
      model: f.model.trim() || db?.model,
      material: db?.material ?? f.material,
      hardness: (db?.material ?? f.material) === 'TPU' ? f.hardness || db?.hardness : undefined,
      color: f.color.trim() || undefined,
      abrasive: f.abrasive || undefined,
      manufacturer: m,
      price: num(f.price),
    },
    objective: f.objective,
    layerHeight: f.layerHeight,
  };
}
