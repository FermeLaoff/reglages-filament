/**
 * Onglet Solidité — tous les paramètres du mode avancé, dans l'ordre du slicer.
 */
import { fr, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

/** Motifs de remplissage qui se croisent dans une même couche (déconseillés avec le TPU). */
export const CROSSING_PATTERNS = ['grid', 'triangles', 'tri-hexagon', 'cubic', 'adaptivecubic', 'quartercubic', 'crosshatch', 'honeycomb'];

export function strengthRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, objective: o } = ctx;
  const h = ctx.layerHeight;
  const flex = m.flexible;
  const strong = o.id === 'solidite';
  const tight = o.id === 'etancheite';

  // ------------------------------------------------------------ Parois
  const walls = flex ? o.wallLoopsFlexible : o.wallLoops;
  b.set('wall_loops', walls,
    `${walls} parois pour l’objectif « ${o.label} » (Standard : 2).` + (flex && o.id === 'flexibilite' ? ' Peu de parois pour garder la pièce souple.' : ''),
    'calcul', 'haute');
  b.set('alternate_extra_wall', strong && !flex,
    strong && !flex ? 'Une paroi de plus une couche sur deux : les parois s’imbriquent et la pièce résiste mieux à l’arrachement.'
      : flex ? 'Désactivé : une paroi alternée crée des zones plus raides dans une pièce souple.' : 'Désactivé : utile seulement pour les pièces très sollicitées (objectif « Solidité »).',
    'calcul', 'moyenne');
  b.def('detect_thin_wall', true, 'Imprime les parois trop fines pour deux lignes au lieu de les laisser vides.');

  // ------------------------------------------------------------ Coques supérieures / inférieures
  const top = Math.max(4, Math.ceil(o.topThickness / h - 1e-9));
  const bottom = Math.max(3, Math.ceil(o.bottomThickness / h - 1e-9));
  b.set('top_shell_layers', top, `${fr(o.topThickness, 1)} mm visés ÷ ${fr(h)} mm = ${top} couches (minimum 4) : un dessus bien fermé.`, 'calcul', 'haute');
  b.set('top_shell_thickness', round2(o.topThickness), 'Épaisseur minimale du dessus, quelle que soit la hauteur de couche.', 'calcul', 'haute');
  b.def('top_surface_density', 100, 'Dessus plein : une densité plus faible ne sert qu’à des effets décoratifs.');
  b.def('top_surface_pattern', 'monotonicline', 'Lignes monotones : toutes dans le même sens, la surface reflète la lumière de façon uniforme.');
  b.set('bottom_shell_layers', bottom, `${fr(o.bottomThickness, 1)} mm visés ÷ ${fr(h)} mm = ${bottom} couches (minimum 3).`, 'calcul', 'haute');
  b.set('bottom_shell_thickness', round2(o.bottomThickness), 'Épaisseur minimale du dessous, comme pour le dessus : même résultat à toutes les hauteurs de couche.', 'calcul', 'haute');
  b.def('bottom_surface_density', 100, 'Dessous plein : c’est la face posée sur le plateau, elle doit être fermée.');
  b.def('bottom_surface_pattern', 'monotonic', 'Monotone : dessous régulier, sans les jonctions visibles d’un motif rectiligne en aller-retour.');
  b.set('top_bottom_infill_wall_overlap', tight ? 30 : 25,
    tight ? 'Chevauchement renforcé (30 %) : les couches pleines se soudent mieux aux parois, pas de fuite le long du bord.'
      : '25 % : les couches pleines accrochent les parois sans faire de bourrelet sur le bord.', 'calcul', 'moyenne');

  // ------------------------------------------------------------ Remplissage
  const density = flex ? o.infillDensityFlexible : o.infillDensity;
  b.set('sparse_infill_density', density,
    `${density} % pour « ${o.label} » (Standard : 15 %).` + (flex ? ' Avec le TPU, la densité règle directement la souplesse de la pièce.' : ''),
    'calcul', 'haute');
  b.def('fill_multiline', 1, 'Une seule ligne par passage de remplissage : plusieurs lignes accolées ne servent qu’à des motifs décoratifs.');
  const pattern = flex ? 'gyroid' : o.infillPattern;
  b.set('sparse_infill_pattern', pattern,
    flex ? 'Gyroïde : aucune ligne ne se croise dans une même couche, la buse ne repasse pas sur ses propres lignes, et la pièce se déforme de façon uniforme.'
      : pattern === 'gyroid' ? 'Gyroïde : résistance équivalente dans toutes les directions.' : 'Quadrillage : rapide et suffisant pour la plupart des pièces.',
    'calcul', 'haute');
  b.def('infill_direction', 45, 'Lignes à 45° : elles croisent les parois en biais et s’y ancrent mieux qu’à 0°.');
  b.def('sparse_infill_rotate_template', '', 'Pas de rotation personnalisée : le motif choisi gère déjà son orientation.');
  const lz = ' Utilisé seulement par le motif « Locked Zag » : sans effet ici.';
  b.def('skin_infill_density', 25, `Densité de la peau du motif Locked Zag.${lz}`);
  b.def('skeleton_infill_density', 25, `Densité du squelette du motif Locked Zag.${lz}`);
  b.def('infill_lock_depth', 1, `Profondeur de verrouillage du motif Locked Zag.${lz}`);
  b.def('skin_infill_depth', 2, `Épaisseur de peau du motif Locked Zag.${lz}`);
  b.def('skin_infill_line_width', '100%', `Largeur de ligne de la peau du motif Locked Zag.${lz}`);
  b.def('skeleton_infill_line_width', '100%', `Largeur de ligne du squelette du motif Locked Zag.${lz}`);
  b.def('symmetric_infill_y_axis', false, 'Pas de symétrie forcée : utile seulement pour des pièces symétriques en zigzag.');
  b.def('infill_shift_step', 0.4, 'Décalage entre couches des motifs Zig Zag / Cross Zag : sans effet avec le motif choisi.');
  b.def('lateral_lattice_angle_1', -45, 'Angle du motif « Treillis 2D » : sans effet avec le motif choisi.');
  b.def('lateral_lattice_angle_2', 45, 'Angle du motif « Treillis 2D » : sans effet avec le motif choisi.');
  b.def('infill_overhang_angle', 60, 'Angle de surplomb du motif « Lateral Honeycomb » : sans effet avec le motif choisi.');
  b.set('infill_anchor_max', flex ? 10 : 20,
    flex ? 'Ancrages plus courts (10 mm) : de longs ancrages en TPU tirent sur les parois et les déforment.' : '20 mm au plus : le remplissage s’accroche aux parois sans les surcharger.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.def('infill_anchor', '400%', 'Ancrage de 4 largeurs de ligne : le remplissage reste attaché aux parois, même en faible densité.');
  b.def('internal_solid_infill_pattern', 'monotonic', 'Monotone : couches pleines internes régulières, qui servent d’appui plat aux couches du dessus.');
  b.def('solid_infill_direction', 45, 'Lignes pleines à 45° : croisement à 90° d’une couche à l’autre, couches pleines plus solides.');
  b.def('solid_infill_rotate_template', '', 'Pas de rotation personnalisée des couches pleines.');
  b.set('gap_fill_target', tight ? 'everywhere' : 'topbottom',
    tight ? 'Remplissage des petits espaces partout : aucun interstice qui laisserait passer un liquide.'
      : 'Petits espaces comblés sur le dessus et le dessous (surfaces visibles) seulement : ailleurs, ils ralentissent sans rien apporter.',
    'calcul', 'moyenne');
  b.def('filter_out_gap_fill', 0, 'Aucun petit espace ignoré : chaque interstice des surfaces visibles est comblé.');
  const overlap = o.id === 'solidite' || tight ? 25 : 15;
  b.set('infill_wall_overlap', overlap,
    overlap > 15 ? 'Chevauchement renforcé (25 %) : le remplissage s’accroche mieux aux parois.' : '15 % : le remplissage touche les parois sans les déformer vers l’extérieur.',
    'calcul', 'moyenne');

  // ------------------------------------------------------------ Avancé
  b.def('align_infill_direction_to_model', false, 'Direction du remplissage fixe : elle reste la même quelle que soit la rotation de la pièce sur le plateau.');
  b.def('extra_solid_infills', '', 'Aucune couche pleine forcée : à utiliser seulement pour renforcer une hauteur précise.');
  b.def('bridge_angle', 0, '0 = sens des ponts externes calculé par le slicer pour la portée la plus courte.');
  b.def('internal_bridge_angle', 0, '0 = sens des ponts internes calculé par le slicer.');
  b.def('minimum_sparse_infill_area', 15, 'Zones de remplissage de moins de 15 mm² imprimées pleines : un remplissage trop petit ne tient pas.');
  const combine = o.id === 'rapidite' && !flex;
  b.set('infill_combination', combine,
    combine ? 'Remplissage imprimé une couche sur deux, en double épaisseur : plus rapide, sans toucher aux parois visibles.'
      : flex ? 'Désactivé : une couche de remplissage double demande un débit que le TPU ne suit pas.' : 'Désactivé : réservé à l’objectif « Rapidité ».',
    'calcul', 'moyenne');
  b.def('infill_combination_max_layer_height', '100%', `Hauteur max d’une couche de remplissage combinée = diamètre de buse.${combine ? '' : ' Sans effet tant que la combinaison est désactivée.'}`);
  b.def('detect_narrow_internal_solid_infill', true, 'Zones pleines étroites imprimées en concentrique : pas de lignes trop courtes qui se décollent.');
  b.set('ensure_vertical_shell_thickness', 'ensure_all',
    'Ajoute du plein là où les parois deviennent trop fines (pentes, dômes) : pas de trou sur les surfaces inclinées.', 'calcul', 'haute');
}
