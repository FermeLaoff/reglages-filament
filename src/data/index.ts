/**
 * Chargement de la base de données.
 * Tous les fichiers JSON des dossiers materials/, filaments/ et printers/ sont chargés
 * automatiquement : pour ajouter une marque, un filament ou une imprimante, il suffit
 * d'ajouter un fichier JSON, sans toucher au code.
 */
import type {
  FilamentData,
  MaterialData,
  MaterialId,
  ObjectiveData,
  ObjectiveId,
  ParamMeta,
  PrinterData,
} from '../engine/types';
import horsPerimetreJson from './hors-perimetre.json';
import objectivesJson from './objectives.json';
import paramsJson from './slicer-params.json';

function loadDir<T>(modules: Record<string, unknown>): T[] {
  return Object.values(modules).map((m) => ((m as { default?: T }).default ?? m) as T);
}

export const materials: MaterialData[] = loadDir<MaterialData>(
  import.meta.glob('./materials/*.json', { eager: true }),
);
export const filaments: FilamentData[] = loadDir<FilamentData>(
  import.meta.glob('./filaments/*.json', { eager: true }),
).sort((a, b) => `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`, 'fr'));
export const printers: PrinterData[] = loadDir<PrinterData>(
  import.meta.glob('./printers/*.json', { eager: true }),
);
export const objectives = objectivesJson as ObjectiveData[];
export const params = paramsJson as ParamMeta[];

/**
 * Profils processus de référence (« Standard » du slicer) pour la comparaison avant/après.
 * Chaque imprimante indique ses fichiers dans `reference` (par diamètre de buse).
 * Clé : identifiant imprimante + buse, ex. « anycubic-kobra-s1@0.4 ».
 */
const referenceFiles = import.meta.glob('./reference/standard-*.json', { eager: true }) as Record<string, { default?: unknown }>;
export const referenceProcesses: Record<string, { name: string; values: Record<string, unknown> }> = {};
for (const p of printers) {
  for (const [nozzle, file] of Object.entries(p.reference ?? {})) {
    const mod = referenceFiles[`./reference/${file}`];
    if (mod) referenceProcesses[`${p.id}@${nozzle}`] = ((mod.default ?? mod) as { name: string; values: Record<string, unknown> });
  }
}

export const getMaterial = (id: MaterialId): MaterialData => {
  const m = materials.find((x) => x.id === id);
  if (!m) throw new Error(`Matière inconnue : ${id}`);
  return m;
};
export const getPrinter = (id: string): PrinterData => {
  const p = printers.find((x) => x.id === id);
  if (!p) throw new Error(`Imprimante inconnue : ${id}`);
  return p;
};
export const getFilament = (id: string): FilamentData | undefined => filaments.find((x) => x.id === id);
export const getObjective = (id: ObjectiveId): ObjectiveData => {
  const o = objectives.find((x) => x.id === id);
  if (!o) throw new Error(`Objectif inconnu : ${id}`);
  return o;
};
export const paramByKey: Record<string, ParamMeta> = Object.fromEntries(params.map((p) => [p.key, p]));

/** Réglages hors périmètre : sans effet avec les imprimantes gérées, documentés et exportés à la valeur du profil système. */
export interface HorsPerimetreGroup {
  id: string; title: string; reason: string;
  keys: { key: string; value: string; plain?: boolean }[];
}
export const horsPerimetre = horsPerimetreJson as HorsPerimetreGroup[];
