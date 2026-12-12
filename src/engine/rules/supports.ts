/**
 * Règles de l'onglet Supports.
 * Le TPU et les supports ne font pas bon ménage : le TPU se soude à ses supports.
 * On garde donc les supports désactivés par défaut et, s'ils sont activés pour une pièce,
 * on écarte beaucoup plus le support de la pièce.
 */
import { fr, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;

export function supportRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m } = ctx;
  const h = ctx.layerHeight;
  const flex = m.flexible;

  b.set('enable_support', false,
    flex
      ? 'Désactivés : le TPU colle à ses supports et ils s’arrachent mal. Orientez la pièce pour s’en passer ; activez-les seulement si indispensable.'
      : 'Désactivés par défaut (comme le Standard) : à activer selon la pièce.',
    'reference', 'haute');
  b.set('support_type', 'tree(auto)', 'Supports arborescents : moins de points de contact avec la pièce, plus faciles à retirer.', 'reference', 'haute');
  b.set('support_style', 'default', 'Valeur Standard.', 'reference', 'haute');
  b.set('support_threshold_angle', flex ? 40 : 30,
    flex ? 'Seuil plus bas (40°) : on ne supporte que les surplombs vraiment nécessaires.' : 'Valeur Standard.', 'calcul', 'moyenne');
  b.set('support_on_build_plate_only', true, 'Supports posés sur le plateau uniquement (Standard) : rien à arracher sur la pièce elle-même.', 'reference', 'haute');

  // Distance Z : plus elle est grande, plus le support se détache facilement (au prix d'un dessous moins net).
  let topZ: number;
  let why: string;
  if (flex) {
    topZ = round2(Math.max(0.3, ceilTo(1.5 * h, 0.05)));
    why = `TPU : écart large (≈ 1,5 × la couche, au moins 0,3 mm) pour que le support ne se soude pas à la pièce.`;
  } else if (m.id === 'PETG') {
    topZ = round2(ceilTo(1.25 * h, 0.01));
    why = 'PETG : écart un peu plus grand que le Standard, le PETG colle fortement à ses supports.';
  } else {
    topZ = round2(Math.max(0.1, 0.9 * h));
    why = `≈ 0,9 × la hauteur de couche (Standard : 0,18 mm pour 0,20 mm).`;
  }
  b.set('support_top_z_distance', topZ, `${why} → ${fr(topZ)} mm.`, 'calcul', 'moyenne');
  b.set('support_bottom_z_distance', flex ? topZ : round2(h), flex ? 'Même écart que le dessus.' : 'Une hauteur de couche.', 'calcul', 'moyenne');
  b.set('support_object_xy_distance', flex ? 0.6 : m.id === 'PETG' ? 0.5 : 0.35,
    flex ? 'Écart latéral élargi : le TPU déborde légèrement et soude les supports trop proches.' : m.id === 'PETG' ? 'Écart latéral élargi pour le PETG.' : 'Valeur Standard.',
    flex || m.id === 'PETG' ? 'estimation' : 'reference', 'moyenne');
  b.set('support_interface_top_layers', 2, 'Valeur Standard : deux couches d’interface pour un dessous propre.', 'reference', 'haute');
  b.set('support_interface_bottom_layers', 2, 'Valeur Standard.', 'reference', 'haute');
  b.set('support_interface_spacing', flex ? 0.8 : 0.5,
    flex ? 'Interface aérée : moins de surface de contact avec le TPU.' : 'Valeur Standard.', flex ? 'estimation' : 'reference', 'moyenne');
  b.set('support_base_pattern', 'default', 'Valeur Standard.', 'reference', 'haute');
  b.set('support_base_pattern_spacing', flex ? 3.5 : 2.5,
    flex ? 'Support plus clairsemé, plus facile à arracher.' : 'Valeur Standard.', flex ? 'estimation' : 'reference', 'moyenne');
}
