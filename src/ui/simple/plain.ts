/**
 * Textes du mode débutant : vocabulaire simple, sans jargon.
 * Fonctions pures (testées) : elles lisent le résultat du moteur et le traduisent pour un débutant.
 */
import { compareWithReference, EXTRUSION_SPEEDS, toNumber, type GenerationResult, type MaterialId, type Setting, type Warning } from '../../engine';
import { frNum } from '../format';

export const MATERIAL_PLAIN: Record<MaterialId, { name: string; text: string }> = {
  PLA: { name: 'PLA', text: 'Le plus facile. Objets du quotidien, déco, prototypes.' },
  PETG: { name: 'PETG', text: 'Plus solide, un peu souple, supporte mieux la chaleur et l’extérieur.' },
  TPU: { name: 'TPU', text: 'Souple comme du caoutchouc : coques, joints, semelles.' },
  ABS: { name: 'ABS', text: 'Résiste à la chaleur. Demande une imprimante fermée.' },
  ASA: { name: 'ASA', text: 'Comme l’ABS, mais résiste au soleil : pièces d’extérieur.' },
  PA: { name: 'PA (nylon)', text: 'Très résistant à l’usure. Craint l’humidité.' },
  PC: { name: 'PC', text: 'Très solide, tient la chaleur. Difficile à imprimer.' },
};

export const QUALITY_OPTIONS = [
  { value: 0.12, label: 'Très fin', text: 'Détails nets, impression longue.' },
  { value: 0.2, label: 'Normal', text: 'Le bon choix dans la plupart des cas.' },
  { value: 0.24, label: 'Rapide', text: 'Couches visibles, impression plus courte.' },
];

export interface KeySetting {
  title: string;
  value: string;
  text: string;
}

/** Les 6 réglages à comprendre, expliqués simplement. */
export function keySettings(result: GenerationResult): KeySetting[] {
  const { context: ctx } = result;
  const m = ctx.material;
  const n = (k: string) => toNumber(result.settings.find((s) => s.key === k)?.value) ?? NaN;
  const v = (k: string) => result.settings.find((s) => s.key === k)?.value;
  const range = ctx.nozzleTemp.value;
  const speedMax = ctx.printSpeed.value.max;
  const flex = m.flexible;

  return [
    {
      title: 'Température de la buse',
      value: `${n('nozzle_temperature')} °C`,
      text: `Dans la plage conseillée pour ce filament (${range.min} à ${range.max} °C). La première couche est à ${n('nozzle_temperature_initial_layer')} °C pour bien coller.`,
    },
    {
      title: 'Température du plateau',
      value: `${n('textured_plate_temp')} °C`,
      text: flex
        ? 'Plutôt froid : le TPU colle déjà très fort au plateau.'
        : m.enclosure === 'recommandee'
          ? 'Chaud, pour que les coins de la pièce ne se décollent pas.'
          : 'Juste assez chaud pour que la pièce tienne pendant l’impression.',
    },
    {
      title: 'Vitesse',
      value: `${n('outer_wall_speed')} à ${n('sparse_infill_speed')} mm/s`,
      text: flex
        ? `Lent exprès : le TPU est souple et se tasse dans l’imprimante si on le pousse trop vite. Rien ne dépasse ${speedMax} mm/s.`
        : `L’extérieur de la pièce est imprimé plus lentement que l’intérieur, pour un bel aspect. Rien ne dépasse ${speedMax} mm/s, le maximum de ce filament.`,
    },
    {
      title: 'Ventilation',
      value: `${n('fan_max_speed')} %`,
      text: n('fan_max_speed') >= 80
        ? 'Beaucoup d’air pour que le plastique fige vite et que les détails restent nets.'
        : n('fan_max_speed') > 0
          ? 'Peu d’air : trop de ventilation fragiliserait ce plastique.'
          : 'Ventilateur coupé, comme demandé par le fabricant.',
    },
    {
      title: 'Rétraction',
      value: `${frNum(n('filament_retraction_length'), 2)} mm`,
      text: flex
        ? 'Très courte : tirer trop le TPU en arrière peut le coincer dans l’imprimante.'
        : 'L’imprimante recule un peu le filament entre deux zones, pour éviter les fils.',
    },
    {
      title: 'Solidité',
      value: `${n('wall_loops')} parois, ${n('sparse_infill_density')} % de remplissage`,
      text: `Adapté à « ${ctx.objective.label} ». ${v('sparse_infill_pattern') === 'gyroid' ? 'Remplissage en vagues, aussi solide dans tous les sens.' : 'Remplissage en quadrillage, rapide à imprimer.'}`,
    },
  ];
}

/** Phrase-choc de la comparaison avec le processus Standard. */
export function headline(result: GenerationResult): { problems: number; text: string } | null {
  const cmp = compareWithReference(result);
  if (!cmp) return null;
  const speeds = cmp.rows
    .filter((r) => r.problems.length && EXTRUSION_SPEEDS.some((x) => x.key === r.setting.key) && typeof r.reference === 'number')
    .sort((a, b) => (b.reference as number) / Number(b.setting.value) - (a.reference as number) / Number(a.setting.value));
  if (cmp.problemCount === 0 || !speeds.length) {
    return { problems: cmp.problemCount, text: 'Le profil Standard convenait déjà à ce filament : le preset l’affine pour votre usage.' };
  }
  const worst = speeds[0];
  return {
    problems: cmp.problemCount,
    text: `Avec le profil « Standard » du slicer, la ${worst.setting.label.toLowerCase()} aurait été imprimée à ${worst.reference} mm/s. Ce filament supporte ${result.context.printSpeed.value.max} mm/s au maximum.`,
  };
}

/** Avertissements reformulés pour un débutant (le moteur parle déjà simplement ; on adoucit le reste). */
export function plainWarning(w: Warning): Warning {
  if (w.id === 'donnees-generiques') {
    return { ...w, title: 'Réglages prudents', message: 'Nous n’avons pas les données exactes de ce filament : les valeurs sont prudentes. Pour plus de précision, saisissez les températures et vitesses de l’étiquette.' };
  }
  return w;
}

/** Ce qu'un débutant doit faire avant d'imprimer : alertes importantes, sans les alertes liées à un réglage modifié. */
export function beforePrinting(result: GenerationResult): Warning[] {
  return result.warnings.filter((w) => !w.keys?.length).map(plainWarning);
}

export const filamentMatches = <T extends { brand: string; model: string; material: string }>(list: T[], q: string): T[] => {
  const words = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((f) => {
    const hay = `${f.brand} ${f.model} ${f.material}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return words.every((w) => hay.includes(w));
  });
};

export type { Setting };
