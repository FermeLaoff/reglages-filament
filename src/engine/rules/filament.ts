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
  b.set('filament_type', m.orcaType, `Matière ${m.label}.`, 'base', 'haute');
  const vendor = ctx.input.filament.brand || ctx.filamentLabel.split(' ')[0];
  b.set('filament_vendor', vendor, 'Marque du filament.', vendor === 'Générique' ? 'base' : 'fabricant', 'haute');
  b.set('filament_diameter', ctx.diameter.value, ctx.diameter.note ?? '', ctx.diameter.source, ctx.diameter.confidence);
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
    m.airFiltration ? 'Filtration de l’air activée : l’ABS/ASA émet des styrènes et des particules fines.' : 'Pas d’émissions notables à filtrer.', 'base', 'haute');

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
