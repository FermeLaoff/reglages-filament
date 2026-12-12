/**
 * Validation des valeurs (générées ou modifiées à la main).
 * Appelée à chaque modification dans l'interface : si une valeur sort des limites
 * (vitesse > max fabricant, débit trop élevé, température hors plage…), une alerte apparaît.
 */
import { fr } from './builder';
import { EXTRUSION_SPEEDS, extrusionSection } from './rules/speed';
import type { ResolvedContext, Setting, SettingValue, Warning } from './types';

export type ValueGetter = (key: string) => number | undefined;

const ACCEL_KEYS = [
  'default_acceleration', 'outer_wall_acceleration', 'inner_wall_acceleration', 'initial_layer_acceleration',
  'top_surface_acceleration', 'sparse_infill_acceleration', 'internal_solid_infill_acceleration', 'bridge_acceleration',
];
const FLEX_MAX_ACCEL = 1000;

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

  // Vitesses d'extrusion
  for (const spec of EXTRUSION_SPEEDS) {
    const v = get(spec.key);
    if (v === undefined || v === 0) continue; // 0 = « pas de ralentissement » pour les surplombs
    if (v > fabMax + 1e-9) {
      w.push({
        id: `vitesse:${spec.key}`,
        level: 'danger',
        title: `${pre}vitesse au-dessus du ${fabLabel}`,
        message: `${v} mm/s dépasse la vitesse ${fabLabel} du filament (${fabMax} mm/s) : risque de sous-extrusion, parois poreuses, fils.`,
        keys: [spec.key],
      });
    }
    const section = extrusionSection(spec, g, ctx.nozzle);
    const f = v * section;
    if (Number.isFinite(f) && f > Math.min(mvs, ceiling) * 1.005) {
      w.push({
        id: `debit:${spec.key}`,
        level: 'danger',
        title: `${pre}débit volumique dépassé`,
        message: `${v} mm/s × ${fr(section, 3)} mm² = ${fr(f, 1)} mm³/s, au-delà du débit max de ${fr(Math.min(mvs, ceiling), 1)} mm³/s. La buse ne peut pas fondre assez de filament.`,
        keys: [spec.key],
      });
    }
  }

  // Débit volumique max relevé au-dessus de la valeur de la base
  const mvsSet = get('filament_max_volumetric_speed');
  if (mvsSet !== undefined && mvsSet > ceiling * 1.15) {
    w.push({
      id: 'debit-max',
      level: 'attention',
      title: `${pre}débit volumique max élevé`,
      message: `${fr(mvsSet, 1)} mm³/s est au-dessus de la valeur de référence (${fr(ceiling, 1)} mm³/s). Gardez-le seulement si une calibration du débit max l’a confirmé.`,
      keys: ['filament_max_volumetric_speed'],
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

  // Matériaux flexibles : accélérations, rétraction, Z-hop
  if (m.flexible) {
    for (const k of ACCEL_KEYS) {
      const v = get(k);
      if (v !== undefined && v > FLEX_MAX_ACCEL) {
        w.push({ id: `accel:${k}`, level: 'attention', title: `${pre}accélération élevée pour un TPU`, message: `${v} mm/s² : au-delà de ${FLEX_MAX_ACCEL} mm/s², la pression varie dans le filament souple (sous-extrusion dans les angles).`, keys: [k] });
      }
    }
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
