/**
 * Règles de l'onglet Vitesse.
 *
 * RÈGLE CENTRALE : chaque vitesse d'extrusion vaut
 *     min( cible matière × objectif , vitesse max fabricant , plafond débit volumique , vitesse max machine )
 * arrondie à l'entier inférieur. Une vitesse d'impression ne dépasse donc JAMAIS la vitesse
 * max recommandée par le fabricant du filament, ni le débit volumique max.
 * (Les déplacements à vide ne sont pas concernés : rien n'est extrudé.)
 */
import { fr, floor, type SettingsBuilder } from '../builder';
import type { ResolvedContext, SpeedFractions } from '../types';
import { volumetricSpeedCap } from '../volumetric';

/** Vitesses d'extrusion, avec la largeur de ligne et la hauteur de couche qui servent au calcul du débit. */
export const EXTRUSION_SPEEDS: { key: string; width: string; height: 'layer_height' | 'initial_layer_print_height' }[] = [
  { key: 'initial_layer_speed', width: 'initial_layer_line_width', height: 'initial_layer_print_height' },
  { key: 'initial_layer_infill_speed', width: 'initial_layer_line_width', height: 'initial_layer_print_height' },
  { key: 'outer_wall_speed', width: 'outer_wall_line_width', height: 'layer_height' },
  { key: 'inner_wall_speed', width: 'inner_wall_line_width', height: 'layer_height' },
  { key: 'sparse_infill_speed', width: 'sparse_infill_line_width', height: 'layer_height' },
  { key: 'internal_solid_infill_speed', width: 'internal_solid_infill_line_width', height: 'layer_height' },
  { key: 'top_surface_speed', width: 'top_surface_line_width', height: 'layer_height' },
  { key: 'gap_infill_speed', width: 'line_width', height: 'layer_height' },
  { key: 'support_speed', width: 'support_line_width', height: 'layer_height' },
  { key: 'support_interface_speed', width: 'support_line_width', height: 'layer_height' },
  { key: 'bridge_speed', width: 'bridge', height: 'layer_height' },
  { key: 'internal_bridge_speed', width: 'bridge', height: 'layer_height' },
  { key: 'overhang_1_4_speed', width: 'outer_wall_line_width', height: 'layer_height' },
  { key: 'overhang_2_4_speed', width: 'outer_wall_line_width', height: 'layer_height' },
  { key: 'overhang_3_4_speed', width: 'outer_wall_line_width', height: 'layer_height' },
  { key: 'overhang_4_4_speed', width: 'outer_wall_line_width', height: 'layer_height' },
  { key: 'skirt_speed', width: 'initial_layer_line_width', height: 'initial_layer_print_height' },
  { key: 'ironing_speed', width: 'ironing', height: 'layer_height' },
  { key: 'scarf_joint_speed', width: 'outer_wall_line_width', height: 'layer_height' },
];

/**
 * Section extrudée (mm²) d'une vitesse donnée, pour le calcul du débit.
 * - ligne normale : hauteur × largeur
 * - pont : fil rond du diamètre de la buse × débit de pont
 * - lissage : débit de lissage très faible (10 %), négligeable
 */
export function extrusionSection(
  spec: (typeof EXTRUSION_SPEEDS)[number],
  get: (k: string) => number,
  nozzle: number,
): number {
  if (spec.width === 'bridge') {
    const flow = spec.key === 'internal_bridge_speed' ? get('internal_bridge_flow') : get('bridge_flow');
    return (Math.PI / 4) * nozzle * nozzle * flow;
  }
  if (spec.width === 'ironing') return 0.1 * get('layer_height') * get('top_surface_line_width');
  return get(spec.height) * get(spec.width);
}

interface Capped {
  value: number;
  why: string;
}

export function speedRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, objective: o, printer: p } = ctx;
  const sp = ctx.printSpeed.value;
  const fabMax = sp.max;
  const mvs = ctx.maxVolumetricSpeed.value;
  const fabLabel = ctx.printSpeed.source === 'fabricant' ? 'max fabricant' : 'max générique';
  const get = (k: string) => b.num(k);

  /** Applique la règle centrale à une cible et explique quelle limite a joué. */
  const cap = (key: string, target: number): Capped => {
    const spec = EXTRUSION_SPEEDS.find((s) => s.key === key)!;
    const section = extrusionSection(spec, get, ctx.nozzle);
    const vol = mvs / section;
    const limits = [
      { v: target, why: 'cible' },
      { v: fabMax, why: `plafonnée par la vitesse ${fabLabel} (${fabMax} mm/s)` },
      { v: vol, why: `plafonnée par le débit volumique (${fr(mvs, 1)} mm³/s ÷ ${fr(section, 3)} mm² ≈ ${fr(vol, 1)} mm/s)` },
      { v: p.limits.maxSpeed, why: `plafonnée par la vitesse max de la machine (${p.limits.maxSpeed} mm/s)` },
    ];
    const min = limits.reduce((a, l) => (l.v < a.v ? l : a));
    return { value: Math.max(1, floor(min.v)), why: min.why };
  };

  const role = (k: keyof SpeedFractions, factor = 1) => m.speedFractions[k] * fabMax * factor;
  const setSpeed = (key: string, target: number, intro: string) => {
    const c = cap(key, target);
    const tail = c.why === 'cible' ? `${c.value} mm/s, sous la vitesse ${fabLabel} de ${fabMax} mm/s.` : `${c.value} mm/s, ${c.why}.`;
    b.set(key, c.value, `${intro} → ${tail}`, 'calcul', ctx.printSpeed.confidence);
    return c.value;
  };
  const pct = (k: keyof SpeedFractions) => `${Math.round(m.speedFractions[k] * 100)} % du max`;

  // --- Couche initiale
  setSpeed('initial_layer_speed', m.firstLayerSpeed, `Première couche lente pour bien coller (${m.firstLayerSpeed} mm/s visés pour le ${m.id})`);
  setSpeed('initial_layer_infill_speed', m.firstLayerSpeed * 1.25, 'Remplissage de la première couche un peu plus rapide que ses contours');

  // --- Autres couches
  const f = o.speedFactor;
  const objNote = (x: number) => (x < 1 ? `, ralenti pour « ${o.label} »` : x > 1 ? `, accéléré pour « ${o.label} »` : '');
  const inner = setSpeed('inner_wall_speed', role('inner', f.inner), `Parois intérieures à ${pct('inner')}${objNote(f.inner)}`);
  // Quand le débit plafonne tout, on garde l'écart de vitesse entre paroi extérieure et intérieure :
  // la paroi visible reste toujours plus lente que les parois cachées.
  const outerRatio = (m.speedFractions.outer * f.outer) / (m.speedFractions.inner * f.inner);
  const outer = setSpeed('outer_wall_speed', Math.min(role('outer', f.outer), inner * outerRatio),
    `Paroi extérieure à ${pct('outer')}${objNote(f.outer)}, et au plus ${Math.round(outerRatio * 100)} % de la paroi intérieure : c’est elle qu’on voit`);
  b.set('small_perimeter_speed', '50%', 'Petits contours (trous, détails) à 50 % de la vitesse de paroi : ils refroidissent moins vite et se déforment si on les imprime à pleine vitesse.', 'calcul', 'haute');
  // Sans seuil, le slicer ne reconnaît aucun petit contour (0 = désactivé) et la ligne précédente resterait sans effet.
  b.set('small_perimeter_threshold', 6.5,
    'Un contour compte comme « petit » jusqu’à 6,5 mm de rayon (trou de 13 mm), seuil par défaut de PrusaSlicer. À 0, comme dans le profil Standard, la vitesse des petits périmètres ne s’applique jamais.',
    'reference', 'moyenne');
  setSpeed('sparse_infill_speed', role('infill', f.infill), `Remplissage à ${pct('infill')}${objNote(f.infill)}`);
  const solid = setSpeed('internal_solid_infill_speed', role('solid'), `Remplissage plein à ${pct('solid')}`);
  const topRatio = (m.speedFractions.top * f.top) / m.speedFractions.solid;
  setSpeed('top_surface_speed', Math.min(role('top', f.top), solid * topRatio),
    `Surface supérieure à ${pct('top')}${objNote(f.top)}, et au plus ${Math.round(topRatio * 100)} % du remplissage plein, pour un dessus propre`);
  setSpeed('gap_infill_speed', role('gap'), `Remplissage d’espace à ${pct('gap')}`);
  setSpeed('ironing_speed', Math.min(30, fabMax), 'Lissage lent (30 mm/s visés)');
  setSpeed('support_speed', role('support'), `Supports à ${pct('support')}`);
  setSpeed('support_interface_speed', role('supportInterface'), `Interface de support à ${pct('supportInterface')}, plus lente pour une surface sous la pièce plus nette`);

  // --- Ponts et surplombs
  setSpeed('bridge_speed', role('bridge'), `Ponts externes lents (${pct('bridge')}) pour que le fil ait le temps de figer`);
  setSpeed('internal_bridge_speed', role('bridge', 1.5), 'Ponts internes : 150 % du pont externe, ils sont cachés');
  b.set('enable_overhang_speed', true,
    'Le slicer ralentit dans les surplombs selon leur pente (vitesses ci-dessous) : un fil posé lentement dans le vide a le temps de figer au lieu de pendre.', 'calcul', 'haute');
  // 0 = pas de ralentissement pour les surplombs légers (comme le Standard).
  b.set('overhang_1_4_speed', 0,
    'Surplomb léger (moins d’un quart de la ligne dans le vide) : 0 garde la vitesse normale de la paroi, la ligne est encore bien portée par celle du dessous.', 'calcul', 'haute');
  setSpeed('overhang_2_4_speed', Math.min(50, outer * 0.8), 'Surplomb moyen : 50 mm/s visés, sans dépasser 80 % de la paroi extérieure');
  setSpeed('overhang_3_4_speed', Math.min(30, outer * 0.6), 'Surplomb prononcé : 30 mm/s visés, sans dépasser 60 % de la paroi extérieure');
  setSpeed('overhang_4_4_speed', Math.min(10, outer * 0.4), 'Surplomb quasi horizontal : très lent');
  b.set('slowdown_for_curled_perimeters', m.flexible || o.id === 'detail',
    m.flexible || o.id === 'detail'
      ? 'Ralentit là où les bords des surplombs se relèvent en refroidissant : la buse ne les accroche pas.'
      : 'Désactivé : les vitesses de surplomb ci-dessus suffisent, et ce ralentissement supplémentaire allonge l’impression des pièces à surplombs.', 'calcul', 'moyenne');

  // --- Déplacements (pas d'extrusion : non concernés par la limite du fabricant)
  const travel = Math.min(m.travelSpeed, p.limits.maxSpeed);
  b.set('travel_speed', travel,
    m.flexible
      ? `${travel} mm/s : un déplacement rapide laisse moins de temps au TPU pour couler (moins de fils). Rien n’est extrudé, la limite du fabricant ne s’applique pas.`
      : `${travel} mm/s : rien n’est extrudé, la limite de vitesse du filament ne s’applique pas.`,
    'base', 'moyenne');

  // --- Accélérations
  const a = m.acceleration;
  const maxA = p.limits.maxAcceleration;
  const outerA = o.id === 'detail' ? Math.round(a.outer * 0.6) : a.outer;
  const accNote = m.flexible
    ? 'Accélérations réduites (TPU : 800–1000 mm/s²) : un départ brusque fait varier la pression dans un filament qui se comprime.'
    : `Profil d’accélération type du ${m.id}.`;
  const setA = (key: string, v: number, why: string) => b.set(key, Math.min(v, maxA), `${why} ${accNote}`, 'base', 'moyenne');
  setA('default_acceleration', a.default, 'Accélération par défaut.');
  setA('outer_wall_acceleration', outerA, o.id === 'detail' ? 'Paroi extérieure adoucie pour le détail.' : 'Paroi extérieure plus douce pour limiter les vibrations visibles (ghosting).');
  setA('inner_wall_acceleration', a.inner, 'Parois intérieures.');
  setA('initial_layer_acceleration', a.initial, 'Première couche très douce pour ne pas décoller les lignes.');
  setA('top_surface_acceleration', a.top, 'Surface supérieure douce pour un rendu lisse.');
  setA('sparse_infill_acceleration', a.infill, 'Remplissage.');
  setA('internal_solid_infill_acceleration', a.solid, 'Remplissage plein.');
  setA('bridge_acceleration', a.bridge, 'Ponts.');
  setA('travel_acceleration', a.travel, 'Déplacements.');

  // --- Jerk
  const jerkWhy = m.flexible
    ? `Jerk réduit à ${m.jerk} mm/s pour des changements de direction plus doux avec le TPU (estimation).`
    : `${m.jerk} mm/s, comme les profils Standard d’Anycubic et de Bambu Lab : les angles restent nets sans secouer la pièce.`;
  for (const k of ['default_jerk', 'outer_wall_jerk', 'inner_wall_jerk', 'infill_jerk', 'top_surface_jerk', 'initial_layer_jerk', 'travel_jerk']) {
    b.set(k, m.jerk, jerkWhy, m.flexible ? 'estimation' : 'reference', m.flexible ? 'faible' : 'haute');
  }
  b.def('default_junction_deviation', 0,
    'Réglage propre au firmware Marlin, qui remplace le jerk : à 0, c’est le jerk ci-dessus qui s’applique.');

  // --- Accélération à la décélération (Klipper)
  b.def('accel_to_decel_enable', true,
    'Activé comme dans le profil Standard : le firmware freine plus doucement qu’il n’accélère, ce qui limite les vibrations en bout de ligne.');
  b.def('accel_to_decel_factor', 50,
    'Freinage à 50 % de l’accélération, valeur du profil Standard et de Klipper par défaut.');

  // --- Couche initiale : déplacements et montée progressive en vitesse
  b.def('initial_layer_travel_speed', '100%',
    'Déplacements de la première couche à la vitesse normale : rien n’est extrudé et la buse ne touche pas les lignes posées.');
  const warps = m.enclosure === 'recommandee';
  b.set('slow_down_layers', warps ? 3 : 0,
    warps
      ? `La vitesse remonte progressivement sur 3 couches après la première : les couches du bas du ${m.id}, les plus exposées au décollement, sont posées plus doucement (estimation).`
      : 'Pas de montée progressive : la première couche lente suffit, les suivantes passent directement à la vitesse normale.',
    warps ? 'estimation' : 'calcul', warps ? 'faible' : 'haute');

  // --- Lissage du taux d'extrusion
  b.def('max_volumetric_extrusion_rate_slope', 0,
    'Désactivé : l’avance de pression compense déjà les changements de débit, et ce lissage ralentit les transitions entre parois et remplissage.', 'moyenne');
  b.def('max_volumetric_extrusion_rate_slope_segment_length', 3,
    'Longueur de découpe utilisée par le lissage du taux d’extrusion, laissée à 3 mm. Sans effet tant que ce lissage est désactivé.');
  b.def('extrusion_rate_smoothing_external_perimeter_only', false,
    'Sans effet tant que le lissage du taux d’extrusion est désactivé.');
}

/** Plafond de vitesse pour une ligne « normale », exposé pour les tests et l'interface. */
export { volumetricSpeedCap };

/**
 * Limites applicables à une vitesse d'extrusion, pour l'affichage (jauges de l'interface).
 * `get` lit les valeurs courantes (générées ou modifiées).
 */
export function speedLimits(ctx: ResolvedContext, get: (k: string) => number, key: string) {
  const spec = EXTRUSION_SPEEDS.find((s) => s.key === key);
  if (!spec) return undefined;
  const mvs = Math.min(get('filament_max_volumetric_speed') || ctx.maxVolumetricSpeed.value, ctx.maxVolumetricSpeed.value);
  const section = extrusionSection(spec, get, ctx.nozzle);
  return { fabMin: ctx.printSpeed.value.min, fabMax: ctx.printSpeed.value.max, volCap: mvs / section };
}
