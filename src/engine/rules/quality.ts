/**
 * Règles de l'onglet Qualité : couches, largeurs de ligne, couture, précision, lissage,
 * générateur et ordre des parois, ponts, surplombs.
 */
import { fr, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

/** Largeurs de ligne en proportion du diamètre de buse (valeurs du profil Standard pour une buse 0,4). */
export const LINE_WIDTH_FACTORS = {
  default: 1.05, // 0,42
  initial: 1.25, // 0,50
  outer: 1.05, // 0,42
  inner: 1.125, // 0,45
  top: 1.05, // 0,42
  sparse: 1.125, // 0,45
  solid: 1.05, // 0,42
  support: 1.05, // 0,42
};

export function qualityRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, objective: o, nozzle: d } = ctx;
  const h = ctx.layerHeight;
  const flex = m.flexible;
  const w = (k: keyof typeof LINE_WIDTH_FACTORS) => round2(d * LINE_WIDTH_FACTORS[k]);

  // --- Hauteurs de couche
  b.set('layer_height', h, `Hauteur choisie (${fr(h)} mm), soit ${Math.round((h / d) * 100)} % du diamètre de buse.`, 'calcul', 'haute');
  const first = round2(Math.min(Math.max(h, 0.2), d * 0.65));
  b.set('initial_layer_print_height', first,
    'Première couche d’au moins 0,2 mm : elle tolère mieux les petits défauts de planéité du plateau.', 'calcul', 'haute');

  // --- Largeurs de ligne
  const outer = o.id === 'detail' ? round2(d * 1.0) : w('outer');
  b.set('line_width', w('default'), `${Math.round(LINE_WIDTH_FACTORS.default * 100)} % de la buse : valeur de référence du profil Standard.`, 'reference', 'haute');
  b.set('initial_layer_line_width', w('initial'), 'Ligne plus large sur la première couche : plus de surface collée au plateau.', 'reference', 'haute');
  b.set('outer_wall_line_width', outer,
    o.id === 'detail' ? 'Ligne égale au diamètre de buse : contours les plus fins possibles.' : 'Paroi extérieure fine pour un bel aspect.', 'reference', 'haute');
  b.set('inner_wall_line_width', w('inner'), 'Parois intérieures un peu plus larges : plus solides et plus rapides.', 'reference', 'haute');
  b.set('top_surface_line_width', w('top'), 'Surface supérieure fine pour un rendu lisse.', 'reference', 'haute');
  b.set('sparse_infill_line_width', w('sparse'), 'Remplissage plus large : plus rigide pour le même temps.', 'reference', 'haute');
  b.set('internal_solid_infill_line_width', w('solid'), 'Valeur Standard.', 'reference', 'haute');
  b.set('support_line_width', w('support'), 'Valeur Standard.', 'reference', 'haute');

  // --- Couture
  b.set('seam_position', o.seamPosition,
    o.seamPosition === 'back' ? 'Couture à l’arrière de la pièce, là où elle se voit le moins.' : 'Couture alignée : une seule ligne verticale, facile à cacher ou poncer.', 'calcul', 'haute');
  b.set('staggered_inner_seams', false, 'Valeur Standard.', 'reference', 'haute');
  b.set('seam_gap', flex ? 15 : 10,
    flex ? 'Écart un peu plus grand : le TPU continue de couler en fin de boucle, cela évite une bosse sur la couture.' : 'Valeur Standard (10 % de la largeur de ligne).',
    flex ? 'estimation' : 'reference', flex ? 'faible' : 'haute');
  const scarf = !flex && o.id === 'detail' ? 'external' : 'none';
  b.set('seam_slope_type', scarf,
    scarf === 'none'
      ? flex ? 'Pas de couture en biseau : elle demande un contrôle précis du débit que le TPU ne permet pas.' : 'Désactivée (valeur Standard).'
      : 'Couture en biseau sur le contour : couture presque invisible, utile pour un rendu détaillé.',
    'calcul', 'moyenne');
  b.set('wipe_on_loops', !flex && o.id === 'detail',
    !flex && o.id === 'detail' ? 'Essuyage vers l’intérieur en fin de boucle : réduit le point de couture.' : 'Désactivé (valeur Standard).', 'calcul', 'moyenne');

  // --- Précision
  b.set('slice_closing_radius', 0.049, 'Valeur Standard.', 'reference', 'haute');
  b.set('resolution', 0.012, 'Valeur Standard.', 'reference', 'haute');
  b.set('xy_hole_compensation', 0, 'Laissée à 0 : à ajuster seulement après avoir mesuré une pièce test (trous trop petits = valeur positive).', 'reference', 'haute');
  b.set('xy_contour_compensation', 0, 'Laissée à 0 : à ajuster après mesure.', 'reference', 'haute');
  b.set('elefant_foot_compensation', m.elephantFoot,
    m.elephantFoot > 0.075
      ? `Plus forte que le Standard (0,075 mm) : le ${m.id} s’écrase davantage sur la première couche${flex ? ' car il est souple' : ' avec un plateau chaud'}.`
      : 'Valeur Standard.',
    m.elephantFoot > 0.075 ? 'estimation' : 'reference', 'moyenne');
  b.set('elefant_foot_compensation_layers', 1, 'Compensation sur la première couche uniquement.', 'reference', 'haute');
  b.set('precise_outer_wall', true, 'Valeur Standard : dimensions extérieures plus exactes.', 'reference', 'haute');

  // --- Lissage
  const ironing = o.ironing && !flex;
  b.set('ironing_type', ironing ? 'top' : 'no ironing',
    ironing ? 'Lissage des surfaces supérieures pour un dessus très propre (plus long).' : flex ? 'Pas de lissage avec le TPU : la buse accroche et arrache la surface souple.' : 'Pas de lissage (gain de temps).',
    'calcul', 'haute');
  if (ironing) {
    b.set('ironing_flow', 10, 'Valeur Standard.', 'reference', 'haute');
    b.set('ironing_spacing', 0.15, 'Valeur Standard.', 'reference', 'haute');
  }

  // --- Générateur et ordre des parois
  const gen = flex ? 'classic' : o.wallGenerator;
  b.set('wall_generator', gen,
    gen === 'arachne'
      ? 'Arachné : largeur de ligne variable, meilleur rendu des détails fins et du texte.'
      : flex ? 'Classique : largeur de ligne constante, donc débit régulier — indispensable avec un filament souple.' : 'Classique : rapide et prévisible.',
    'calcul', 'haute');
  b.set('wall_sequence', o.wallSequence,
    o.wallSequence === 'inner wall/outer wall'
      ? 'Parois intérieures d’abord : la paroi extérieure s’appuie dessus, meilleur aspect et moins de bavures.'
      : 'Paroi extérieure d’abord (Standard) : dimensions plus précises, rendu un peu moins propre.',
    'calcul', 'moyenne');
  b.set('top_solid_infill_flow_ratio', flex ? 1 : 0.97,
    flex ? 'Débit à 100 % : réduire le débit sur un TPU crée vite des trous dans la surface.' : 'Valeur Standard : léger sous-débit pour une surface lisse.', 'calcul', 'moyenne');
  b.set('bottom_solid_infill_flow_ratio', 1, 'Valeur Standard.', 'reference', 'haute');
  const oneWall = flex ? false : o.onlyOneWallTop;
  b.set('only_one_wall_top', oneWall,
    oneWall ? 'Valeur Standard : une seule paroi sur la dernière couche, plus de place pour le motif de surface.' : flex ? 'Désactivé : avec le TPU, une seule paroi sur le dessus laisse des zones fragiles.' : 'Désactivé : parois complètes jusqu’en haut pour la solidité / l’étanchéité.',
    'calcul', 'moyenne');
  const avoid = flex || m.id === 'PETG';
  b.set('reduce_crossing_wall', avoid,
    avoid ? `Activé : les déplacements contournent les parois, ce qui limite les fils et les traces, fréquents avec le ${m.id}.` : 'Désactivé (Standard) : les rétractions suffisent, on gagne du temps.',
    'calcul', 'moyenne');

  // --- Ponts
  b.set('bridge_flow', flex ? 1 : 0.9, flex ? 'Débit plein : un pont en TPU sous-extrudé s’affaisse.' : 'Valeur Standard : pont un peu plus fin, qui se tend mieux.', 'calcul', 'moyenne');
  b.set('internal_bridge_flow', 1, 'Valeur Standard.', 'reference', 'haute');
  b.set('bridge_density', 100, 'Valeur Standard.', 'reference', 'haute');
  b.set('thick_bridges', flex, flex ? 'Ponts épais : plus solides pour un matériau souple qui s’affaisse.' : 'Valeur Standard.', 'calcul', 'moyenne');
  b.set('thick_internal_bridges', true, 'Valeur Standard.', 'reference', 'haute');

  // --- Surplombs
  b.set('detect_overhang_wall', true, 'Détecte les surplombs pour les ralentir (voir onglet Vitesse).', 'reference', 'haute');
  b.set('extra_perimeters_on_overhangs', true, 'Paroi supplémentaire sous les surplombs pour mieux les soutenir.', 'reference', 'haute');
}
