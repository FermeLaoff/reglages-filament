/**
 * Règles de l'onglet Autres : jupe, bordure, tour d'amorçage, modes spéciaux.
 */
import { paramByKey, referenceProcesses } from '../../data';
import type { SettingsBuilder } from '../builder';
import type { ResolvedContext, SettingValue } from '../types';

/** Valeur du profil Standard de l'imprimante (ou, à défaut, valeur d'origine du slicer), convertie au type du paramètre. */
export function standardValue(ctx: ResolvedContext, key: string): SettingValue {
  const ref = referenceProcesses[`${ctx.printer.id}@${ctx.nozzle}`]?.values ?? {};
  const meta = paramByKey[key];
  let raw: unknown = ref[key] ?? meta?.slicerDefault ?? '';
  if (Array.isArray(raw)) raw = raw.join('\n');
  const str = String(raw);
  switch (meta?.type) {
    case 'bool': return str === '1' || str === 'true';
    case 'number': return Number(str);
    case 'percent': return parseFloat(str);
    default: return str;
  }
}

export function otherRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m } = ctx;
  const flex = m.flexible;

  b.set('skirt_loops', flex ? 2 : 1,
    flex ? '2 boucles de jupe : le TPU met du temps à atteindre une pression stable dans la buse, la jupe l’amorce avant la pièce.' : 'Une boucle de jupe pour amorcer le débit (Standard : 0).',
    'calcul', 'moyenne');
  b.set('skirt_distance', 3, 'Jupe à 3 mm de la pièce : assez loin pour ne pas s’y souder, assez près pour amorcer la buse juste avant.', 'calcul', 'moyenne');
  b.set('skirt_speed', b.num('initial_layer_speed'), 'Même vitesse que la première couche (dont elle fait partie).', 'calcul', 'haute');

  const brim = m.brim;
  b.set('brim_type', brim ? brim.type : 'auto_brim',
    brim ? `Bordure extérieure : le ${m.id} a tendance à se décoller dans les coins (warping).` : 'Bordure automatique (Standard) : ajoutée seulement si la pièce en a besoin.',
    brim ? 'base' : 'reference', 'moyenne');
  b.set('brim_width', brim ? brim.width : 5,
    brim ? `${brim.width} mm de bordure : assez large pour retenir les angles du ${m.id}, qui se soulèvent en refroidissant.`
      : '5 mm : largeur utilisée seulement si la bordure automatique juge qu’une pièce en a besoin (petite base, pièce haute).',
    brim ? 'base' : 'reference', 'moyenne');
  b.set('brim_object_gap', 0.1,
    '0,1 mm d’écart : la bordure retient la pièce mais se détache à la main sans laisser de bourrelet sur le bord.', 'reference', 'haute');
  b.def('brim_ears_max_angle', 125, 'Sert seulement aux bordures « à oreilles » : des oreilles sont ajoutées aux angles plus aigus que 125°, valeur d’origine du slicer.');
  b.def('brim_ears_detection_length', 1, 'Sert seulement aux bordures « à oreilles » : rayon de détection des angles, valeur d’origine du slicer.');

  // --- Jupe et paravent
  b.def('skirt_type', 'combined', 'Une seule jupe autour de toutes les pièces : un seul amorçage, moins de temps perdu qu’une jupe par objet.');
  b.def('min_skirt_length', 0, 'Pas de longueur minimale : le nombre de boucles suffit à amorcer la buse.');
  b.def('skirt_start_angle', -135, 'Départ de la jupe dans l’angle avant gauche, comme les profils Standard : la goutte de départ reste loin des pièces.');
  const openPrinter = ctx.input.printer.enclosure !== 'fermee';
  const shield = m.enclosure === 'recommandee' && openPrinter;
  b.set('draft_shield', shield ? 'enabled' : 'disabled',
    shield
      ? `Paravent activé : imprimante ouverte, la jupe monte sur toute la hauteur et protège le ${m.id} des courants d’air qui le font gauchir (estimation).`
      : m.enclosure === 'recommandee' ? 'Pas de paravent : le caisson fermé protège déjà des courants d’air.' : 'Pas de paravent : cette matière ne craint pas les courants d’air.',
    shield ? 'estimation' : 'calcul', shield ? 'faible' : 'haute');
  b.set('single_loop_draft_shield', shield,
    shield ? 'Une seule boucle de paravent après la première couche : elle suffit à couper l’air et économise du filament.' : 'Sans effet sans paravent.',
    'calcul', 'moyenne');
  b.def('skirt_height', 1, 'Jupe sur une seule couche : elle sert à amorcer la buse. Le paravent, quand il est activé, la monte lui-même.');

  const multi = ctx.input.printer.hasMultiMaterial && !flex;
  b.set('enable_prime_tower', multi,
    flex ? 'Désactivée : le TPU s’imprime seul, chargé directement depuis le support de bobine (jamais dans l’ACE Pro).'
      : multi ? 'Activée : nécessaire pour les changements de couleur avec le système multi-matériaux.' : 'Désactivée : impression mono-matière.',
    'calcul', 'haute');
  b.set('print_sequence', 'by layer',
    'Toutes les pièces avancent couche par couche : imprimer pièce par pièce demande de vérifier que la tête ne heurte pas les pièces déjà finies.', 'calcul', 'haute');
  b.def('print_order', 'default', 'Le slicer choisit l’ordre des pièces dans chaque couche pour réduire les déplacements.');
  b.def('slicing_mode', 'regular', 'Découpe normale : les trous du modèle restent des trous.');
  b.set('spiral_mode', false, 'Mode vase désactivé : il n’imprime qu’une paroi sans dessus ni remplissage, à activer seulement pour un vase.', 'reference', 'haute');
  b.def('spiral_mode_smooth', false, 'Sans effet hors mode vase.');
  b.def('spiral_mode_max_xy_smoothing', '200%', 'Sans effet hors mode vase. Valeur d’origine du slicer.');
  b.def('spiral_starting_flow_ratio', 0, 'Sans effet hors mode vase. Valeur d’origine du slicer.');
  b.def('spiral_finishing_flow_ratio', 0, 'Sans effet hors mode vase. Valeur d’origine du slicer.');
  b.def('timelapse_type', '0', 'Timelapse classique : la tête ne fait pas d’aller-retour supplémentaire à chaque couche, qui laisserait des marques.');

  b.set('fuzzy_skin', 'none', 'Pas de peau texturée : elle ralentit l’impression et ne sert qu’à l’aspect (prise en main, effet granuleux).', 'reference', 'haute');
  const fuzzy: [string, SettingValue][] = [
    ['fuzzy_skin_mode', 'displacement'], ['fuzzy_skin_noise_type', 'classic'], ['fuzzy_skin_point_distance', 0.8],
    ['fuzzy_skin_thickness', 0.3], ['fuzzy_skin_scale', 1], ['fuzzy_skin_octaves', 4], ['fuzzy_skin_persistence', 0.5],
    ['fuzzy_skin_first_layer', false],
  ];
  for (const [k, v] of fuzzy) b.def(k, v, 'Sans effet tant que la peau texturée est désactivée. Valeur d’origine du slicer, prête si tu l’actives.');

  // --- Sortie G-code : réglages propres à chaque imprimante, repris de son profil Standard
  const printer = `${ctx.printer.brand} ${ctx.printer.model}`;
  b.def('reduce_infill_retraction', standardValue(ctx, 'reduce_infill_retraction'),
    `Pas de rétraction pour les déplacements cachés dans le remplissage : moins d’usure du filament, les fils éventuels sont invisibles (profil Standard de la ${printer}).`);
  b.def('gcode_comments', false, 'G-code sans commentaires détaillés : fichier plus léger, l’imprimante n’en a pas besoin.');
  b.def('gcode_label_objects', standardValue(ctx, 'gcode_label_objects'),
    `Étiquettes d’objets comme dans le profil Standard de la ${printer} : elles permettent d’annuler une pièce ratée sans arrêter les autres.`);
  b.def('exclude_object', standardValue(ctx, 'exclude_object'),
    `Comme le profil Standard de la ${printer} : l’exclusion d’objet en cours d’impression dépend du firmware de l’imprimante.`);
  b.def('filename_format', standardValue(ctx, 'filename_format'), `Nom de fichier G-code du profil Standard de la ${printer}.`);
  b.def('post_process', '', 'Aucun script de post-traitement : le G-code part tel quel à l’imprimante.');
  b.set('notes', `Réglages filament : objectif ${ctx.objective.label}, calculé pour ${ctx.filamentLabel}. Les justifications de chaque réglage sont dans l’outil.`,
    'Rappelle dans le slicer pour quel filament et quel objectif ce processus a été calculé.', 'calcul', 'haute');

  multiMaterialRules(ctx, b);
}

/**
 * Onglet Multi-matériaux du processus (tour d'amorçage, purge, emboîtement).
 * Utile avec l'ACE Pro ou un AMS : valeurs du profil Standard de l'imprimante, sauf ce qui dépend de la matière.
 */
function multiMaterialRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const printer = `${ctx.printer.brand} ${ctx.printer.model}`;
  const flex = ctx.material.flexible;
  const std = (k: string, why: string) => b.def(k, standardValue(ctx, k), `${why} (profil Standard de la ${printer}).`);
  const note = flex ? ' Sans effet ici : le TPU ne passe jamais par l’ACE Pro, la tour est désactivée.' : '';

  std('prime_tower_width', `Largeur de la tour d’amorçage, utilisée seulement lors des changements de filament.${note}`);
  std('prime_volume', `Volume purgé dans la tour à chaque changement, en plus de la purge principale.${note}`);
  std('prime_tower_brim_width', 'Bordure de la tour, pour qu’elle ne se renverse pas.');
  std('wipe_tower_rotation_angle', 'Orientation de la tour sur le plateau.');
  std('wipe_tower_bridging', 'Longueur de pont maximale à l’intérieur de la tour.');
  b.def('wipe_tower_extra_spacing', parseFloat(String(standardValue(ctx, 'wipe_tower_extra_spacing'))) || 120,
    `Lignes de purge espacées pour une tour plus légère et plus rapide (profil Standard de la ${printer}).`);
  b.def('wipe_tower_extra_flow', parseFloat(String(standardValue(ctx, 'wipe_tower_extra_flow'))) || 100,
    'Débit normal dans la tour : une sur-extrusion n’apporte rien à la purge.');
  std('wipe_tower_max_purge_speed', 'Vitesse maximale de la purge dans la tour');
  std('wipe_tower_wall_type', 'Forme de la paroi de la tour');
  std('wipe_tower_cone_angle', 'Sert seulement à la paroi en cône');
  std('wipe_tower_extra_rib_length', 'Sert seulement à la paroi à nervures');
  std('wipe_tower_rib_width', 'Sert seulement à la paroi à nervures');
  std('wipe_tower_fillet_wall', 'Angles de la tour arrondis, plus stables');
  b.def('wipe_tower_no_sparse_layers', false, 'La tour est imprimée à chaque couche, même sans changement : elle reste stable et régulière.');
  b.def('single_extruder_multi_material_priming', false, 'Pas d’amorçage de tous les filaments au démarrage : chaque filament est purgé quand il entre en jeu.');

  for (const k of ['wall_filament', 'sparse_infill_filament', 'solid_infill_filament']) {
    b.def(k, 1, 'Filament 1 : la pièce est imprimée avec le filament choisi. À changer dans le slicer pour imprimer une partie avec un autre filament de l’ACE Pro.');
  }
  b.def('wipe_tower_filament', 0, '0 : la tour utilise le filament en cours, sans en imposer un.');

  b.def('ooze_prevention', false, 'Réservé aux imprimantes à plusieurs têtes, qui gardent une buse en attente.');
  std('standby_temperature_delta', 'Baisse de température de la buse en attente, sans effet sans prévention des suintements');
  std('preheat_time', 'Préchauffage de la buse en attente, sans effet sans prévention des suintements');

  b.def('flush_into_infill', false, 'Pas de purge dans le remplissage : la couleur précédente pourrait apparaître à travers les parois fines.');
  b.def('flush_into_objects', false, 'Pas de purge dans l’objet : elle mélange les couleurs dans la pièce.');
  b.def('flush_into_support', true, 'Purge dans les supports quand il y en a : ils sont jetés, autant y mettre la matière de transition.');

  b.def('interlocking_beam', false, 'Pas d’emboîtement entre deux matières : utile seulement pour coller deux matières qui adhèrent mal entre elles.');
  b.def('interface_shells', false, 'Pas de coque entre deux matières : les objets multicolores restent d’une seule pièce.');
  b.def('mmu_segmented_region_max_width', 0, '0 : les zones peintes ne sont pas découpées en bandes, la couleur suit la peinture.');
  b.def('mmu_segmented_region_interlocking_depth', 0, '0 : pas d’emboîtement entre zones de couleur.');
  for (const [k, v] of [['interlocking_beam_width', 0.8], ['interlocking_orientation', 22.5], ['interlocking_beam_layer_count', 2], ['interlocking_depth', 2], ['interlocking_boundary_avoidance', 2]] as [string, number][]) {
    b.def(k, v, 'Sans effet tant que l’emboîtement des poutres est désactivé. Valeur d’origine du slicer.');
  }
}
