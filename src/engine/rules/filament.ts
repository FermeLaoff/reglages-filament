/**
 * Règles de l'onglet Filament : températures, débit, refroidissement, rétraction, Pressure Advance.
 */
import { clamp, fr, round, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

const srcLabel = (s: ResolvedContext['nozzleTemp']) =>
  s.source === 'fabricant' ? 'plage fabricant' : `plage générique ${s.confidence === 'faible' ? '(confiance faible)' : '(base intégrée)'}`;

/**
 * Règle : les températures générées restent TOUJOURS dans la plage fabricant (ou générique à défaut),
 * et sous la température max de l'imprimante.
 * On se place à une position de la plage propre à la matière, décalée selon l'objectif
 * (plus chaud pour la solidité et l'étanchéité = meilleure soudure des couches, plus froid pour le détail).
 */
export function pickTemperature(range: { min: number; max: number }, position: number, machineMax: number): number {
  const hi = Math.min(range.max, machineMax);
  const raw = range.min + clamp(position, 0, 1) * (hi - range.min);
  return clamp(round(raw, 5), range.min, hi);
}

export function filamentRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, objective: o, printer: p } = ctx;
  const nt = ctx.nozzleTemp.value;
  const bt = ctx.bedTemp.value;

  // --- Informations de base
  b.set('filament_type', m.orcaType, `Matière ${m.label} : le slicer s’en sert pour ses alertes et pour proposer les profils compatibles.`, 'base', 'haute');
  const vendor = ctx.input.filament.brand || ctx.filamentLabel.split(' ')[0];
  b.set('filament_vendor', vendor, 'Marque du filament, affichée dans la liste des filaments du slicer.', vendor === 'Générique' ? 'base' : 'fabricant', 'haute');
  b.set('filament_diameter', ctx.diameter.value, `${ctx.diameter.note ?? 'Diamètre standard'}. Le slicer calcule le débit à partir de ce diamètre.`, ctx.diameter.source, ctx.diameter.confidence);
  b.set('filament_density', ctx.density.value, `${ctx.density.note}. Sert uniquement au calcul du poids et du coût.`, ctx.density.source, ctx.density.confidence);
  b.set('filament_flow_ratio', m.flowRatio,
    `Valeur de départ typique pour le ${m.id}. À affiner avec la calibration « Rapport de débit » du slicer pour chaque bobine.`,
    'base', 'faible');
  if (ctx.input.filament.price) {
    b.set('filament_cost', ctx.input.filament.price, 'Prix saisi, pour l’estimation du coût de la pièce.', 'fabricant', 'haute');
  }
  b.set('nozzle_temperature_range_low', nt.min, `Bas de la ${srcLabel(ctx.nozzleTemp)}. Le slicer alerte si on descend en dessous.`, ctx.nozzleTemp.source, ctx.nozzleTemp.confidence);
  b.set('nozzle_temperature_range_high', nt.max, `Haut de la ${srcLabel(ctx.nozzleTemp)}.`, ctx.nozzleTemp.source, ctx.nozzleTemp.confidence);

  // --- Températures
  const tPos = m.tempPosition + o.tempShift;
  const nozzle = pickTemperature(nt, tPos, p.limits.maxNozzleTemp);
  const nozzleFirst = clamp(nozzle + m.firstLayerNozzleDelta, nt.min, Math.min(nt.max, p.limits.maxNozzleTemp));
  const why = o.tempShift > 0 ? ', un peu plus chaud pour mieux souder les couches'
    : o.tempShift < 0 ? ', un peu plus froid pour des détails plus nets' : '';
  b.set('nozzle_temperature', nozzle,
    `Dans la ${srcLabel(ctx.nozzleTemp)} ${nt.min}–${nt.max} °C, vers ${Math.round(clamp(tPos, 0, 1) * 100)} % de la plage${why}.` +
    (m.flexible ? ' Les vitesses lentes du TPU ne demandent pas d’aller au maximum.' : ''),
    'calcul', ctx.nozzleTemp.confidence);
  b.set('nozzle_temperature_initial_layer', nozzleFirst,
    m.firstLayerNozzleDelta > 0
      ? `+${nozzleFirst - nozzle} °C sur la première couche pour l’adhérence, sans sortir de la plage (${nt.max} °C max).`
      : 'Même température que les autres couches : la matière adhère déjà bien à cette température.',
    'calcul', ctx.nozzleTemp.confidence);

  const bed = pickTemperature(bt, m.bedPosition, p.limits.maxBedTemp);
  const bedFirst = clamp(bed + m.firstLayerBedDelta, bt.min, Math.min(bt.max, p.limits.maxBedTemp));
  const bedWhy = m.flexible
    ? ' Le TPU colle très fort au PEI : pas besoin d’un plateau chaud, on reste bas dans la plage.'
    : m.enclosure === 'recommandee' ? ' Plateau chaud pour limiter le gauchissement (warping).' : '';
  b.set('textured_plate_temp', bed,
    `Dans la ${srcLabel(ctx.bedTemp)} ${bt.min}–${bt.max} °C.${bedWhy} Appliqué à tous les types de plateau.`,
    'calcul', ctx.bedTemp.confidence);
  b.set('textured_plate_temp_initial_layer', bedFirst,
    bedFirst > bed ? `+${bedFirst - bed} °C sur la première couche pour l’adhérence.` : 'Identique aux autres couches.',
    'calcul', ctx.bedTemp.confidence);

  // --- Débit volumique : plafond de sécurité
  b.set('filament_max_volumetric_speed', ctx.maxVolumetricSpeed.value,
    `${ctx.maxVolumetricSpeed.note}. Plafond de sécurité : le slicer ralentit toute ligne qui demanderait plus.` +
    (m.flexible ? ' Un TPU poussé trop vite flambe dans l’extrudeur et sous-extrude.' : ''),
    ctx.maxVolumetricSpeed.source, ctx.maxVolumetricSpeed.confidence);

  // --- Refroidissement
  const fanSrc = ctx.fan.source;
  let fanMin = m.fan.min;
  let fanMax = m.fan.max;
  let fanWhy = `Réglage type du ${m.id}.`;
  if (ctx.fan.value === 'off') {
    fanMin = 0; fanMax = 0;
    fanWhy = 'Le fabricant indique ventilateur coupé.';
  } else if (typeof ctx.fan.value === 'number') {
    fanMax = clamp(ctx.fan.value, 0, 100);
    fanMin = Math.min(fanMin, fanMax);
    fanWhy = `Le fabricant indique ${ctx.fan.value} %.`;
  } else if (fanSrc === 'fabricant') {
    fanWhy = `Le fabricant indique ventilateur activé ; valeurs type du ${m.id}.`;
  }
  b.set('close_fan_the_first_x_layers', m.fan.noFanFirstLayers,
    'Pas de ventilation sur la ou les premières couches pour qu’elles restent chaudes et adhèrent au plateau.', 'base', 'haute');
  b.set('fan_min_speed', fanMin, fanWhy + (m.flexible ? ' Le TPU a besoin de beaucoup d’air pour figer net et limiter les fils.' : ''), fanSrc === 'fabricant' ? 'fabricant' : 'base', 'moyenne');
  b.set('fan_max_speed', fanMax, fanWhy, fanSrc === 'fabricant' ? 'fabricant' : 'base', 'moyenne');
  b.set('fan_cooling_layer_time', m.fan.layerTimeForMax,
    'En dessous de ce temps de couche, le ventilateur monte progressivement vers sa vitesse max.', 'base', 'moyenne');
  b.set('slow_down_for_layer_cooling', true, 'Ralentit les petites couches pour leur laisser le temps de refroidir.', 'base', 'haute');
  b.set('slow_down_layer_time', m.fan.minLayerTime,
    'Temps minimum par couche : sur les petites pièces, le slicer ralentit pour que la couche précédente ait refroidi.', 'base', 'moyenne');
  b.set('slow_down_min_speed', Math.min(m.fan.slowDownMinSpeed, ctx.printSpeed.value.min),
    'Vitesse plancher quand le slicer ralentit pour le refroidissement.', 'base', 'moyenne');
  b.set('enable_overhang_bridge_fan', fanMax > 0, fanMax > 0 ? 'Ventilation forcée sur les surplombs et les ponts pour qu’ils figent vite.' : 'Ventilateur coupé pour cette matière.', 'base', 'haute');
  b.set('overhang_fan_speed', fanMax > 0 ? m.fan.overhang : 0,
    m.fan.overhang >= 90 ? 'Surplombs et ponts ventilés au maximum.' : `Ventilation modérée des surplombs : au-delà, le ${m.id} se fissure entre les couches.`,
    'base', 'moyenne');
  b.set('additional_cooling_fan_speed', fanMax > 0 ? m.fan.auxiliary : 0,
    m.fan.auxiliary > 0 ? 'Ventilateur auxiliaire (latéral) en appoint.' : `Ventilateur auxiliaire coupé : un flux d’air puissant fragilise le ${m.id} (délaminage, warping).`,
    'base', 'moyenne');
  b.set('activate_air_filtration', Boolean(m.airFiltration),
    m.airFiltration ? 'Filtration de l’air activée : l’ABS/ASA émet des styrènes et des particules fines. L’extraction reste coupée pendant l’impression pour garder la chaleur, et tourne à la fin.' : 'Pas d’émissions notables à filtrer.', 'base', 'haute');

  // --- Rétraction (forçage des réglages de l'imprimante)
  const ext = ctx.input.printer.extruder;
  const r = m.retraction[ext];
  const len = round2(r.length * ctx.retractionFactor);
  b.set('filament_retraction_length', len,
    ext === 'direct'
      ? m.flexible
        ? `Direct drive + TPU : rétraction très courte (0,5–1 mm). Une rétraction longue étire le filament souple et finit par le bloquer dans l’extrudeur.${ctx.retractionFactor < 1 ? ` Réduite pour un TPU ${ctx.hardness}.` : ''}`
        : 'Direct drive : rétraction courte, l’extrudeur est juste au-dessus de la buse.'
      : m.flexible
        ? 'Bowden + TPU : rétraction plus longue pour compenser le jeu du tube, mais limitée car le filament souple se comprime.'
        : 'Bowden : rétraction longue pour compenser la longueur du tube.',
    'base', m.flexible ? 'moyenne' : 'moyenne');
  b.set('filament_retraction_speed', r.speed,
    m.flexible ? 'Rétraction lente : un mouvement brusque déforme le TPU au lieu de le tirer.' : 'Vitesse de rétraction type.', 'base', 'moyenne');
  b.set('filament_deretraction_speed', r.deretractSpeed, 'Vitesse de remise en pression après un déplacement.', 'base', 'moyenne');
  b.set('filament_z_hop', r.zHop,
    r.zHop === 0
      ? m.flexible ? 'Pas de Z-hop pour le TPU : la remontée laisse le temps au filament de couler et crée des fils.' : 'Pas de Z-hop.'
      : `Petit saut en Z (${fr(r.zHop)} mm) pour ne pas accrocher la pièce pendant les déplacements.`,
    'base', 'moyenne');
  b.set('filament_retraction_minimum_travel', r.minTravel,
    'En dessous de cette distance, pas de rétraction : évite de rétracter sans arrêt sur les petits déplacements.', 'base', 'moyenne');

  // --- Pressure Advance
  b.set('enable_pressure_advance', m.pressureAdvance.enable,
    m.pressureAdvance.enable
      ? 'Activée avec une valeur de départ issue du profil système Anycubic.'
      : 'Laissée au firmware (comme le profil système Anycubic). À activer après une calibration Pressure Advance.',
    'reference', 'moyenne');
  b.set('pressure_advance', m.pressureAdvance.value,
    'Valeur de départ seulement : chaque filament demande sa propre calibration (menu Calibration du slicer).', 'reference', 'faible');
}

/** Durée du préchauffage du caisson pour les matières qui gauchissent (ABS, ASA, PA, PC). */
export const PREHEAT_MINUTES = 10;

/**
 * G-code de préchauffage, inséré par le slicer juste après le G-code de démarrage de l'imprimante.
 * G4 P (millisecondes) est compris par Marlin et par Klipper ; G4 S ne l'est pas par Klipper.
 */
export function preheatGcode(material: string, minutes: number): string {
  return [
    `; Prechauffage du caisson pour le ${material} (Reglages filament)`,
    'M104 S170 ; buse en attente, elle ne coule pas',
    'M140 S{first_layer_bed_temperature[initial_extruder]} ; plateau maintenu chaud',
    `G4 P${minutes * 60000} ; ${minutes} minutes, capot ferme : l'air du caisson chauffe`,
    'M109 S{nozzle_temperature_initial_layer[initial_extruder]} ; buse a temperature avant la premiere couche',
  ].join('\n');
}

/** Valeur exportée « nil » : case décochée dans le slicer, c'est le réglage de l'imprimante qui s'applique. */
export const PRINTER_VALUE = 'nil';

const ENFORCE_FR: Record<string, string> = {
  'All Surfaces': 'toutes les surfaces', 'Top Only': 'surfaces supérieures', 'Bottom Only': 'surfaces inférieures', 'Top and Bottom': 'dessus et dessous',
};
const ZHOP_FR: Record<string, string> = { 'Auto Lift': 'auto', 'Normal Lift': 'normal', 'Slope Lift': 'en pente', 'Spiral Lift': 'en spirale' };

/**
 * Lot 3 : tout le reste des onglets Filament, Refroidissement, Forçage des réglages et Avancé.
 * Chaque paramètre est soit calculé par une règle (matière, objectif, imprimante),
 * soit exporté avec une valeur par défaut justifiée.
 */
export function filamentCompleteRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, printer: p } = ctx;
  const x = m.filamentExtra;
  const fanMax = Number(b.get('fan_max_speed') ?? 0);
  const bed = Number(b.get('textured_plate_temp') ?? 0);
  const bedFirst = Number(b.get('textured_plate_temp_initial_layer') ?? bed);
  const printerName = `${p.brand} ${p.model}`;

  // --- Filament › Informations de base
  b.def('filament_soluble', false, 'Aucune des matières gérées par l’outil ne se dissout dans l’eau (le PVA et le BVOH ne sont pas pris en charge).');
  b.def('filament_is_support', false, 'Filament destiné aux pièces : il n’est pas réservé à l’impression des supports.');
  b.def('default_filament_colour', '', 'Laissée vide : le slicer reprend la couleur de l’emplacement ou de la bobine choisie.');
  b.def('filament_shrink', 100,
    m.enclosure === 'recommandee'
      ? `Pas de compensation du retrait en XY par défaut. Le ${m.id} se rétracte un peu en refroidissant : mesure une pièce test avant de régler, car le retrait varie d’une marque à l’autre.`
      : 'Pas de compensation du retrait en XY : cette matière se rétracte très peu.', 'haute');
  b.def('filament_shrinkage_compensation_z', 100, 'Pas de compensation du retrait en hauteur : à régler seulement après la mesure d’une pièce test.');
  if (!b.has('filament_cost')) {
    b.def('filament_cost', 0, 'Aucun prix saisi : renseigne le prix de la bobine à l’étape Filament pour que le slicer estime le coût des pièces.', 'moyenne');
  }
  b.set('temperature_vitrification', x.vitrification,
    `Le ${m.id} commence à ramollir vers ${x.vitrification} °C (${x.source}). Le slicer s’en sert pour signaler un plateau ou un caisson trop chaud.`,
    'reference', 'moyenne');
  b.def('idle_temperature', 0, 'Température d’attente utilisée seulement par les imprimantes à plusieurs têtes : 0 la désactive.');

  // --- Filament › Rapport de débit et avance de pression
  b.def('pellet_flow_coefficient', 0.4157, 'Réservé aux imprimantes à granulés : sans effet avec du filament. Valeur d’origine du slicer.');
  b.def('adaptive_pressure_advance', false, 'Demande une série de calibrations à plusieurs vitesses et accélérations : sans ces mesures, une valeur fixe est plus sûre.', 'haute');
  b.def('adaptive_pressure_advance_overhangs', false, 'Dépend de l’avance de pression adaptative, laissée désactivée.');
  b.def('adaptive_pressure_advance_bridges', 0, 'Dépend de l’avance de pression adaptative, laissée désactivée.');
  b.def('adaptive_pressure_advance_model', '0,0,0\n0,0,0', 'Tableau de mesures vide : il se remplit après les calibrations de l’avance de pression adaptative.');

  // --- Filament › Température du caisson
  b.def('chamber_temperature', 0,
    m.enclosure === 'recommandee'
      ? `Pas de consigne de chauffe du caisson : la ${printerName} ne le chauffe pas activement. Ferme le capot pour que la chaleur du plateau garde le ${m.id} au chaud.`
      : 'Pas de chauffe du caisson : cette matière n’en a pas besoin.', 'moyenne');
  b.def('activate_chamber_temp_control', false, 'Pas de chauffe active du caisson, donc rien à attendre ou à piloter au démarrage.', 'moyenne');

  // --- Filament › Température du plateau (plaque Engineering)
  b.set('eng_plate_temp', bed,
    'Même consigne que les autres plateaux : à 0 °C, le slicer refuserait ce filament sur une plaque Engineering.', 'calcul', 'moyenne');
  b.set('eng_plate_temp_initial_layer', bedFirst, 'Même consigne de première couche que les autres plateaux.', 'calcul', 'moyenne');

  // --- Refroidissement
  b.set('full_fan_speed_layer', x.fullFanSpeedLayer,
    x.fullFanSpeedLayer > 0
      ? `Le ventilateur monte progressivement jusqu’à la couche ${x.fullFanSpeedLayer} : le bas de la pièce en ${m.id} reste chaud et gauchit moins (${x.source}).`
      : 'Pas de montée progressive : le ventilateur passe à sa vitesse normale dès la fin des premières couches sans ventilation.',
    'reference', 'moyenne');
  b.set('reduce_fan_stop_start_freq', x.reduceFanStopStart,
    x.reduceFanStopStart
      ? 'Le ventilateur reste à sa vitesse minimale au lieu de s’arrêter et repartir à chaque couche : refroidissement plus régulier.'
      : `Le ventilateur peut s’arrêter entre deux couches : le ${m.id} supporte mal un flux d’air permanent (${x.source}).`,
    'reference', 'moyenne');
  b.def('dont_slow_down_outer_wall', false,
    'Les parois extérieures ralentissent aussi pour le temps de couche minimal. À activer seulement si des bandes de brillance apparaissent sur les petites pièces.', 'moyenne');
  b.set('overhang_fan_threshold', x.overhangFanThreshold,
    fanMax === 0
      ? 'Sans effet tant que le ventilateur reste coupé. Valeur de la matière conservée.'
      : `Ventilation des surplombs à partir de ${x.overhangFanThreshold} de surplomb (${x.source}).`,
    'reference', 'moyenne');
  b.def('internal_bridge_fan_speed', -1, '−1 : les ponts internes reprennent la vitesse du ventilateur des surplombs, déjà réglée pour la matière.');
  b.def('support_material_interface_fan_speed', -1, '−1 : l’interface des supports garde la vitesse de ventilation normale de la matière.');
  b.def('ironing_fan_speed', -1, '−1 : le lissage garde la vitesse de ventilation normale de la matière.');
  b.set('during_print_exhaust_fan_speed', x.exhaustDuring,
    x.exhaustDuring === 0
      ? `Extraction coupée pendant l’impression : elle aspirerait l’air chaud du caisson, et le ${m.id} gauchirait et se décollerait. Le profil système Anycubic coupe lui aussi l’extraction pour l’ABS et l’ASA.`
      : `Ventilateur d’extraction pendant l’impression (${x.source}). Il ne tourne que si la filtration de l’air est activée.`,
    x.exhaustDuring === 0 ? 'calcul' : 'reference', 'haute');
  b.set('complete_print_exhaust_fan_speed', x.exhaustComplete,
    `Ventilateur d’extraction en fin d’impression, pour évacuer la chaleur et les émanations (${x.source}).`, 'reference', 'moyenne');

  // Ventilateurs propres à Anycubic Slicer Next 2.0.0.7 : clés absentes du code public, libellés non relevés.
  const anycubicFans: [string, string][] = [
    ['fan_speed_before_x_layers', '0'], ['fan_speed_after_x_layers', '100'],
    ['fan_p2_before_x_layers', '0'], ['fan_p2_after_x_layers', '0'], ['fan_p2_speed_before_x_layers', '0'],
    ['fan_p3_speed', '0'], ['fan_p4_speed', '0'],
  ];
  for (const [key, value] of anycubicFans) {
    b.def(key, value,
      'Ventilateur propre à Anycubic Slicer Next 2.0.0.7, absent du code public : valeur reprise telle quelle du profil système Anycubic (ton export Polymaker). Rôle exact à confirmer sur une capture.',
      'faible');
  }

  // --- Forçage des réglages › Rétraction : ce que la matière n'impose pas reste celui de l'imprimante
  const mr = p.machineRetraction ?? {};
  const printerSays = (k: string, fmt: (v: string) => string = (v) => v) =>
    mr[k] !== undefined ? ` (${printerName} : ${fmt(mr[k])})` : '';
  const zHop = Number(b.get('filament_z_hop') ?? 0);
  const notForced = 'Non forcé : la valeur de l’imprimante s’applique';
  b.def('filament_z_hop_types', PRINTER_VALUE,
    zHop === 0 ? `${notForced}. Sans effet ici : la hauteur du saut en Z est à 0.` : `${notForced}${printerSays('z_hop_types', (v) => ZHOP_FR[v] ?? v)}.`);
  b.def('filament_retract_lift_above', PRINTER_VALUE, `${notForced}${printerSays('retract_lift_above', (v) => `${v} mm`)}.${zHop === 0 ? ' Sans effet sans saut en Z.' : ''}`);
  b.def('filament_retract_lift_below', PRINTER_VALUE, `${notForced}${printerSays('retract_lift_below', (v) => `${v} mm`)}.${zHop === 0 ? ' Sans effet sans saut en Z.' : ''}`);
  b.def('filament_retract_lift_enforce', PRINTER_VALUE, `${notForced}${printerSays('retract_lift_enforce', (v) => ENFORCE_FR[v] ?? v)}.${zHop === 0 ? ' Sans effet sans saut en Z.' : ''}`);
  b.def('filament_retract_restart_extra', PRINTER_VALUE,
    `${notForced}${printerSays('retract_restart_extra', (v) => `${v} mm`)}. À augmenter seulement si les débuts de ligne manquent de matière.`);
  b.def('filament_retract_when_changing_layer', PRINTER_VALUE,
    `${notForced}${printerSays('retract_when_changing_layer', (v) => (v === '1' ? 'oui' : 'non'))}. La longueur, elle, est réglée pour la matière.`);
  b.def('filament_wipe', PRINTER_VALUE,
    `${notForced}${printerSays('wipe', (v) => (v === '1' ? 'activé' : 'désactivé'))}. L’essuyage limite les fils sans rétracter davantage.`);
  b.def('filament_wipe_distance', PRINTER_VALUE, `${notForced}${printerSays('wipe_distance', (v) => `${v} mm`)}.`);
  b.def('filament_retract_before_wipe', PRINTER_VALUE, `${notForced}${printerSays('retract_before_wipe')}.`);
  b.def('filament_long_retractions_when_cut', PRINTER_VALUE,
    `${notForced}${printerSays('long_retractions_when_cut', (v) => (v === '1' ? 'activé' : 'désactivé'))}. Ne concerne que la coupe du filament lors d’un changement de couleur.`);
  b.def('filament_retraction_distances_when_cut', PRINTER_VALUE,
    `${notForced}${printerSays('retraction_distances_when_cut', (v) => `${v} mm`)}. Ne concerne que la coupe du filament lors d’un changement de couleur.`);

  // --- Variantes par type de buse (Anycubic : _BRASS laiton, _HS acier trempé)
  const variants = p.orca.nozzleVariants ?? [];
  if (variants.includes('BRASS') && variants.includes('HS')) {
    for (const key of ['nozzle_temperature', 'nozzle_temperature_initial_layer', 'fan_min_speed', 'fan_max_speed', 'fan_cooling_layer_time', 'slow_down_layer_time']) {
      b.note(key, 'Exportée aussi pour la buse laiton et la buse acier trempé, avec la même valeur, comme le fait le profil système Anycubic 2.0.0.7.');
    }
  }

  // --- Multi-matériaux › Tour d'essuyage (sert avec l'ACE Pro)
  b.def('filament_minimal_purge_on_wipe_tower', 15,
    m.flexible
      ? 'Purge minimale dans la tour, valeur du profil système Anycubic. Sans effet ici : le TPU ne passe jamais par l’ACE Pro.'
      : 'Purge minimale dans la tour après un changement de filament avec l’ACE Pro, valeur du profil système Anycubic : la buse est bien amorcée avant de revenir sur la pièce.');

  // --- Avancé › G-code
  if (m.enclosure === 'recommandee' && ctx.input.printer.enclosure === 'fermee') {
    b.set('filament_start_gcode', preheatGcode(m.id, PREHEAT_MINUTES),
      `Préchauffage du caisson : après la mise en route de l’imprimante, le plateau reste chaud ${PREHEAT_MINUTES} minutes, `
      + `buse en attente à 170 °C pour ne pas couler, puis la buse remonte à sa température et l’impression démarre. `
      + `L’air du caisson a le temps de chauffer : le ${m.id} se rétracte moins et se décolle moins. Capot fermé pendant l’attente.`,
      'calcul', 'moyenne');
  } else {
    b.def('filament_start_gcode', '; filament start gcode',
      'Aucune commande propre à la matière : le G-code de l’imprimante gère déjà la chauffe et la purge. Commentaire identique au profil système.');
  }
  b.def('filament_end_gcode', '; filament end gcode',
    'Aucune commande propre à la matière en fin de filament. Commentaire identique au profil système.');
}
