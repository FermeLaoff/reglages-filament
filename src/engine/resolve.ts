/**
 * Résolution des données d'entrée.
 *
 * Ordre de priorité pour chaque donnée filament :
 *   1. saisie de l'utilisateur (étiquette / fiche technique)  → source « fabricant »
 *   2. filament choisi dans la base (données fabricant connues) → source « fabricant »
 *   3. profil de dureté (TPU uniquement)                        → source « base »
 *   4. valeurs génériques de la matière                         → source « base »
 *
 * Règle : on n'invente jamais une donnée fabricant. Une valeur qui ne vient pas
 * du fabricant est toujours marquée « base » ou « estimation », avec un niveau de confiance.
 */
import { getFilament, getMaterial, getObjective, getPrinter } from '../data';
import type {
  Confidence,
  GenerationInput,
  HardnessProfile,
  ManufacturerData,
  Range,
  ResolvedContext,
  Sourced,
} from './types';

function normalizeRange(r: Range): Range {
  return r.min <= r.max ? { ...r } : { min: r.max, max: r.min };
}

function pick<T>(
  user: T | undefined,
  db: T | undefined,
  dbConfidence: Confidence,
  base: T,
  baseNote: string,
  baseConfidence: Confidence = 'moyenne',
): Sourced<T> {
  if (user !== undefined && user !== null) {
    return { value: user, source: 'fabricant', confidence: 'haute', note: 'Saisi depuis la fiche fabricant' };
  }
  if (db !== undefined && db !== null) {
    return { value: db, source: 'fabricant', confidence: dbConfidence, note: 'Donnée fabricant de la base intégrée' };
  }
  return { value: base, source: 'base', confidence: baseConfidence, note: baseNote };
}

export function resolveContext(input: GenerationInput): ResolvedContext {
  const printer = getPrinter(input.printer.printerId);
  const material = getMaterial(input.filament.material);
  const objective = getObjective(input.objective);
  const dbFilament = input.filament.filamentId ? getFilament(input.filament.filamentId) : undefined;
  if (dbFilament && dbFilament.material !== material.id) {
    throw new Error(`Le filament ${dbFilament.id} est en ${dbFilament.material}, pas en ${material.id}`);
  }

  const user: ManufacturerData = input.filament.manufacturer ?? {};
  const db: ManufacturerData = dbFilament?.manufacturer ?? {};
  const dbConf = dbFilament?.confidence ?? 'moyenne';

  // Profil de dureté (TPU) : ajuste le débit, la plage de vitesse et la rétraction génériques.
  const hardness = material.flexible
    ? input.filament.hardness ?? dbFilament?.hardness ?? material.defaultHardness
    : undefined;
  const hp =
    hardness && material.hardnessProfiles && typeof material.hardnessProfiles[hardness] === 'object'
      ? (material.hardnessProfiles[hardness] as HardnessProfile)
      : undefined;
  const baseLabel = `Valeur générique ${material.id}${hardness ? ' ' + hardness : ''} de la base`;

  const nozzleTemp = pick(user.nozzleTemp, db.nozzleTemp, dbConf, material.nozzleTemp, baseLabel);
  const bedTemp = pick(user.bedTemp, db.bedTemp, dbConf, material.bedTemp, baseLabel);
  const printSpeed = pick(user.printSpeed, db.printSpeed, dbConf, hp?.printSpeed ?? material.printSpeed, baseLabel,
    material.id === 'PLA' ? 'faible' : 'moyenne');
  nozzleTemp.value = normalizeRange(nozzleTemp.value);
  bedTemp.value = normalizeRange(bedTemp.value);
  printSpeed.value = normalizeRange(printSpeed.value);

  // Le débit volumique max n'est presque jamais donné par les fabricants : valeur de la base.
  const maxVolumetricSpeed: Sourced<number> = {
    value: hp?.maxVolumetricSpeed ?? material.maxVolumetricSpeed,
    source: 'base',
    confidence: 'moyenne',
    note: `${baseLabel} pour une buse 0,4 mm (à affiner par une calibration du débit max)`,
  };
  // Buse plus grosse ou plus petite : le débit possible évolue à peu près avec la section de buse.
  if (input.printer.nozzleDiameter !== 0.4) {
    const k = Math.min(2.5, Math.max(0.4, (input.printer.nozzleDiameter / 0.4) ** 2));
    maxVolumetricSpeed.value = Math.round(maxVolumetricSpeed.value * k * 10) / 10;
    maxVolumetricSpeed.source = 'estimation';
    maxVolumetricSpeed.confidence = 'faible';
    maxVolumetricSpeed.note = `${baseLabel}, extrapolée pour une buse ${input.printer.nozzleDiameter} mm`;
  }

  const density = pick(user.density, db.density, dbConf, material.density, baseLabel);
  const diameter = pick(user.diameter, db.diameter, dbConf, 1.75, 'Diamètre standard 1,75 mm', 'haute');
  const fan = pick<'on' | 'off' | number>(user.fan, db.fan, dbConf, 'on', baseLabel);
  if (fan.source === 'base') fan.value = material.fan.max > 0 ? 'on' : 'off';

  const brand = input.filament.brand || dbFilament?.brand || 'Générique';
  const model = input.filament.model || dbFilament?.model || `${material.id}${hardness ? ' ' + hardness : ''}`;

  return {
    input,
    printer,
    material,
    objective,
    filamentLabel: `${brand} ${model}`.trim(),
    hardness,
    nozzle: input.printer.nozzleDiameter,
    layerHeight: input.layerHeight,
    nozzleTemp,
    bedTemp,
    printSpeed,
    maxVolumetricSpeed,
    density,
    diameter,
    fan,
    abrasive: Boolean(input.filament.abrasive ?? dbFilament?.abrasive ?? material.abrasive),
    retractionFactor: hp?.retractionFactor ?? 1,
  };
}
