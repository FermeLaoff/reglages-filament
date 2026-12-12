/**
 * Règles de l'onglet Autres : jupe, bordure, tour d'amorçage, modes spéciaux.
 */
import type { SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

export function otherRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m } = ctx;
  const flex = m.flexible;

  b.set('skirt_loops', flex ? 2 : 1,
    flex ? '2 boucles de jupe : le TPU met du temps à atteindre une pression stable dans la buse, la jupe l’amorce avant la pièce.' : 'Une boucle de jupe pour amorcer le débit (Standard : 0).',
    'calcul', 'moyenne');
  b.set('skirt_distance', 3, 'Jupe à 3 mm de la pièce.', 'calcul', 'moyenne');
  b.set('skirt_speed', b.num('initial_layer_speed'), 'Même vitesse que la première couche (dont elle fait partie).', 'calcul', 'haute');

  const brim = m.brim;
  b.set('brim_type', brim ? brim.type : 'auto_brim',
    brim ? `Bordure extérieure : le ${m.id} a tendance à se décoller dans les coins (warping).` : 'Bordure automatique (Standard) : ajoutée seulement si la pièce en a besoin.',
    brim ? 'base' : 'reference', 'moyenne');
  b.set('brim_width', brim ? brim.width : 5, brim ? `${brim.width} mm pour bien tenir les angles.` : 'Valeur Standard.', brim ? 'base' : 'reference', 'moyenne');
  b.set('brim_object_gap', 0.1, 'Valeur Standard : bordure facile à détacher.', 'reference', 'haute');

  const multi = ctx.input.printer.hasMultiMaterial && !flex;
  b.set('enable_prime_tower', multi,
    flex ? 'Désactivée : le TPU s’imprime seul, chargé directement depuis le support de bobine (jamais dans l’ACE Pro).'
      : multi ? 'Activée : nécessaire pour les changements de couleur avec le système multi-matériaux.' : 'Désactivée : impression mono-matière.',
    'calcul', 'haute');
  b.set('print_sequence', 'by layer', 'Valeur Standard : toutes les pièces du plateau couche par couche.', 'reference', 'haute');
  b.set('spiral_mode', false, 'Mode vase désactivé.', 'reference', 'haute');
  b.set('fuzzy_skin', 'none', 'Pas de peau floue.', 'reference', 'haute');
}
