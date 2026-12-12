/**
 * Règles de l'onglet Solidité : parois, coques supérieures/inférieures, remplissage.
 */
import { fr, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

export function strengthRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m, objective: o } = ctx;
  const h = ctx.layerHeight;
  const flex = m.flexible;

  const walls = flex ? o.wallLoopsFlexible : o.wallLoops;
  b.set('wall_loops', walls,
    `${walls} parois pour l’objectif « ${o.label} » (Standard : 2).` +
    (flex && o.id === 'flexibilite' ? ' Peu de parois pour garder la pièce souple.' : ''),
    'calcul', 'haute');
  b.set('detect_thin_wall', true, 'Imprime les parois trop fines pour deux lignes.', 'reference', 'haute');

  // Nombre de couches = épaisseur visée ÷ hauteur de couche (au moins 4 dessus / 3 dessous).
  const top = Math.max(4, Math.ceil(o.topThickness / h - 1e-9));
  const bottom = Math.max(3, Math.ceil(o.bottomThickness / h - 1e-9));
  b.set('top_shell_layers', top,
    `${fr(o.topThickness, 1)} mm visés ÷ ${fr(h)} mm = ${top} couches (minimum 4) : un dessus bien fermé.`, 'calcul', 'haute');
  b.set('top_shell_thickness', round2(o.topThickness), 'Épaisseur minimale du dessus, quelle que soit la hauteur de couche.', 'calcul', 'haute');
  b.set('bottom_shell_layers', bottom,
    `${fr(o.bottomThickness, 1)} mm visés ÷ ${fr(h)} mm = ${bottom} couches (minimum 3).`, 'calcul', 'haute');
  b.set('bottom_shell_thickness', 0, 'Valeur Standard : le nombre de couches suffit.', 'reference', 'haute');
  b.set('top_surface_pattern', 'monotonicline', 'Valeur Standard : surface régulière.', 'reference', 'haute');
  b.set('bottom_surface_pattern', 'monotonic', 'Valeur Standard.', 'reference', 'haute');

  const density = flex ? o.infillDensityFlexible : o.infillDensity;
  b.set('sparse_infill_density', density,
    `${density} % pour « ${o.label} » (Standard : 15 %).` + (flex ? ' Avec le TPU, la densité règle directement la souplesse de la pièce.' : ''),
    'calcul', 'haute');
  const pattern = flex ? 'gyroid' : o.infillPattern;
  b.set('sparse_infill_pattern', pattern,
    flex
      ? 'Gyroïde : aucune ligne ne se croise dans une même couche, la buse ne traverse pas ses propres lignes, et la pièce se déforme de façon uniforme.'
      : pattern === 'gyroid' ? 'Gyroïde : résistance équivalente dans toutes les directions.' : 'Quadrillage (Standard) : rapide et suffisant pour la plupart des pièces.',
    'calcul', 'haute');
  b.set('internal_solid_infill_pattern', 'monotonic', 'Valeur Standard.', 'reference', 'haute');
  const overlap = o.id === 'solidite' || o.id === 'etancheite' ? 25 : 15;
  b.set('infill_wall_overlap', overlap,
    overlap > 15 ? 'Chevauchement renforcé : le remplissage s’accroche mieux aux parois.' : 'Valeur Standard.', 'calcul', 'moyenne');
  b.set('top_bottom_infill_wall_overlap', 25, 'Valeur Standard.', 'reference', 'haute');
  b.set('ensure_vertical_shell_thickness', 'ensure_all', 'Valeur Standard : ajoute du plein là où les parois deviennent trop fines (pentes).', 'reference', 'haute');
}
