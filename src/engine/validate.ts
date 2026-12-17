/**
 * Validation des valeurs (générées ou modifiées à la main).
 * Appelée à chaque modification dans l'interface : si une valeur sort des limites
 * (vitesse > max fabricant, débit trop élevé, température hors plage…), une alerte apparaît.
 */
import { paramByKey } from '../data';
import { fr } from './builder';
import { EXTRUSION_SPEEDS, extrusionSection } from './rules/speed';
import type { ResolvedContext, Setting, SettingValue, Warning } from './types';

export type ValueGetter = (key: string) => number | undefined;

const ACCEL_KEYS = [
  'default_acceleration', 'outer_wall_acceleration', 'inner_wall_acceleration', 'initial_layer_acceleration',
  'top_surface_acceleration', 'sparse_infill_acceleration', 'internal_solid_infill_acceleration', 'bridge_acceleration',
];
const FLEX_MAX_ACCEL = 1000;

/** Nom d'un réglage tel qu'il apparaît dans le slicer, avec son groupe pour lever les ambiguïtés. */
function paramName(key: string): string {
  const p = paramByKey[key];
  if (!p) return key;
  const group = p.section.split(' › ').pop() ?? '';
  return group && group !== p.label ? `${group} › ${p.label}` : p.label;
}

export function toNumber(v: SettingValue | unknown): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/**
 * Vérifie un jeu de valeurs.
 * @param label nom du jeu de valeurs dans les messages (ex. « Standard »), vide pour le preset en cours.
 */
export function checkValues(ctx: ResolvedContext, get: ValueGetter, label = ''): Warning[] {
  const w: Warning[] = [];
  const { material: m, printer: p } = ctx;
  const fabMax = ctx.printSpeed.value.max;
  const fabLabel = ctx.printSpeed.source === 'fabricant' ? 'max fabricant' : 'max générique';
  const ceiling = ctx.maxVolumetricSpeed.value;
  const mvs = get('filament_max_volumetric_speed') ?? ceiling;
  const pre = label ? `${label} : ` : '';
  const g = (k: string) => get(k) ?? NaN;

  // Garde-fou vitesse / débit : pour chaque vitesse d'extrusion, une seule alerte qui nomme le réglage,
  // sa valeur, la limite du filament qui est dépassée et la correction proposée.
  for (const spec of EXTRUSION_SPEEDS) {
    const v = get(spec.key);
    if (v === undefined || v === 0) continue; // 0 = « pas de ralentissement » pour les surplombs
    const section = extrusionSection(spec, g, ctx.nozzle);
    const flowMax = Math.min(mvs, ceiling);
    const volCap = Number.isFinite(section) && section > 0 ? flowMax / section : Infinity;
    const overSpeed = v > fabMax + 1e-9;
    const overFlow = v * section > flowMax * 1.005;
    if (!overSpeed && !overFlow) continue;
    const limit = Math.min(fabMax, volCap);
    const fixed = Math.max(1, Math.floor(limit));
    const why = volCap < fabMax
      ? `débit max du filament ${fr(flowMax, 1)} mm³/s ÷ ${fr(section, 3)} mm² de section de ligne = ${fr(volCap, 1)} mm/s`
      : `vitesse ${fabLabel} du filament : ${fabMax} mm/s`;
    const effect = volCap < fabMax
      ? 'la buse ne peut pas fondre assez de filament : sous-extrusion, parois poreuses'
      : 'sous-extrusion, parois poreuses, fils';
    w.push({
      id: `vitesse:${spec.key}`,
      level: 'danger',
      title: `${pre}${paramName(spec.key)} trop rapide pour ce filament`,
      message: `${paramName(spec.key)} (${spec.key}) : ${v} mm/s. Limite du filament : ${fr(limit, 1)} mm/s (${why}). Au-delà : ${effect}. Correction proposée : ${fixed} mm/s.`,
      keys: [spec.key],
      fix: [{ key: spec.key, value: fixed }],
    });
  }

  // Débit volumique max relevé au-dessus de la valeur de la base
  const mvsSet = get('filament_max_volumetric_speed');
  if (mvsSet !== undefined && mvsSet > ceiling * 1.15) {
    w.push({
      id: 'debit-max',
      level: 'attention',
      title: `${pre}débit volumique max élevé`,
      message: `Vitesse volumétrique max (filament_max_volumetric_speed) : ${fr(mvsSet, 1)} mm³/s, au-dessus de la valeur de référence du filament (${fr(ceiling, 1)} mm³/s). Gardez-la seulement si une calibration du débit max l’a confirmée. Correction proposée : ${fr(ceiling, 1)} mm³/s.`,
      keys: ['filament_max_volumetric_speed'],
      fix: [{ key: 'filament_max_volumetric_speed', value: ceiling }],
    });
  }

  // Températures
  const nt = ctx.nozzleTemp.value;
  const bt = ctx.bedTemp.value;
  const src = ctx.nozzleTemp.source === 'fabricant' ? 'fabricant' : 'générique';
  for (const k of ['nozzle_temperature', 'nozzle_temperature_initial_layer']) {
    const v = get(k);
    if (v === undefined) continue;
    if (v < nt.min || v > nt.max) {
      w.push({ id: `temp:${k}`, level: 'danger', title: `${pre}température de buse hors plage`, message: `${v} °C est hors de la plage ${src} ${nt.min}–${nt.max} °C.`, keys: [k] });
    }
    if (v > p.limits.maxNozzleTemp) {
      w.push({ id: `temp-machine:${k}`, level: 'danger', title: `${pre}température trop élevée pour la machine`, message: `${v} °C dépasse le maximum de la ${p.model} (${p.limits.maxNozzleTemp} °C).`, keys: [k] });
    }
  }
  for (const k of ['textured_plate_temp', 'textured_plate_temp_initial_layer']) {
    const v = get(k);
    if (v === undefined) continue;
    if (v < bt.min || v > bt.max) {
      w.push({ id: `temp:${k}`, level: 'danger', title: `${pre}température de plateau hors plage`, message: `${v} °C est hors de la plage ${src} ${bt.min}–${bt.max} °C.`, keys: [k] });
    }
  }

  // Garde-fou accélérations : limite du filament (TPU) et limite de la machine.
  const accLimit = m.flexible ? FLEX_MAX_ACCEL : Infinity;
  for (const k of ACCEL_KEYS) {
    const v = get(k);
    if (v === undefined) continue;
    if (v > accLimit) {
      w.push({
        id: `accel:${k}`, level: 'attention', title: `${pre}${paramName(k)} trop forte pour un ${m.id}`,
        message: `${paramName(k)} (${k}) : ${v} mm/s². Limite du filament : ${accLimit} mm/s² (au-delà, la pression varie dans le filament souple : sous-extrusion dans les angles). Correction proposée : ${accLimit} mm/s².`,
        keys: [k], fix: [{ key: k, value: accLimit }],
      });
    } else if (v > p.limits.maxAcceleration) {
      w.push({
        id: `accel:${k}`, level: 'attention', title: `${pre}${paramName(k)} au-delà de la machine`,
        message: `${paramName(k)} (${k}) : ${v} mm/s². La ${p.model} est limitée à ${p.limits.maxAcceleration} mm/s² : le firmware plafonnera, et l’estimation de durée sera fausse. Correction proposée : ${p.limits.maxAcceleration} mm/s².`,
        keys: [k], fix: [{ key: k, value: p.limits.maxAcceleration }],
      });
    }
  }

  // Matériaux flexibles : rétraction, Z-hop
  if (m.flexible) {
    const r = get('filament_retraction_length');
    const limit = ctx.input.printer.extruder === 'direct' ? 1.5 : 3;
    if (r !== undefined && r > limit) {
      w.push({ id: 'retraction-tpu', level: 'attention', title: `${pre}rétraction longue pour un TPU`, message: `${fr(r)} mm : une rétraction trop longue étire le TPU et peut le bloquer dans l’extrudeur (conseillé : ≤ ${fr(limit, 1)} mm).`, keys: ['filament_retraction_length'] });
    }
    const z = get('filament_z_hop');
    if (z !== undefined && z > 0) {
      w.push({ id: 'zhop-tpu', level: 'info', title: `${pre}Z-hop avec un TPU`, message: 'Le Z-hop laisse le TPU couler pendant la remontée : plus de fils. Conseillé : 0.', keys: ['filament_z_hop'] });
    }
  }

  // Hauteurs de couche
  const h = get('layer_height');
  if (h !== undefined) {
    if (h > ctx.nozzle * 0.75 + 1e-9) {
      w.push({ id: 'couche', level: 'danger', title: `${pre}couche trop épaisse pour la buse`, message: `${fr(h)} mm dépasse 75 % du diamètre de buse (${fr(ctx.nozzle * 0.75)} mm) : les couches se soudent mal.`, keys: ['layer_height'] });
    } else if (h > p.limits.maxLayerHeight + 1e-9 || h < p.limits.minLayerHeight - 1e-9) {
      w.push({ id: 'couche', level: 'attention', title: `${pre}hauteur de couche hors profil`, message: `Le profil de la ${p.model} prévoit ${fr(p.limits.minLayerHeight)}–${fr(p.limits.maxLayerHeight)} mm.`, keys: ['layer_height'] });
    }
  }

  // Titre en phrase : majuscule initiale quand il n'y a pas de préfixe
  return w.map((x) => ({ ...x, title: x.title.charAt(0).toUpperCase() + x.title.slice(1) }));
}

export function settingsGetter(settings: Setting[]): ValueGetter {
  const map = new Map(settings.map((s) => [s.key, s.value]));
  return (k) => (map.has(k) ? toNumber(map.get(k)) : undefined);
}

export function validateSettings(ctx: ResolvedContext, settings: Setting[]): Warning[] {
  return checkValues(ctx, settingsGetter(settings));
}
