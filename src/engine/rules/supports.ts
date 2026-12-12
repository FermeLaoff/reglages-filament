/**
 * Onglet Supports — tous les paramètres du mode avancé, dans l'ordre du slicer.
 * Le TPU et les supports ne font pas bon ménage : le TPU se soude à ses supports.
 * Les supports restent désactivés par défaut ; s'ils sont activés pour une pièce, tout est
 * réglé pour qu'ils touchent moins la pièce et s'arrachent plus facilement.
 */
import { fr, round2, type SettingsBuilder } from '../builder';
import type { ResolvedContext } from '../types';

const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;

export function supportRules(ctx: ResolvedContext, b: SettingsBuilder): void {
  const { material: m } = ctx;
  const h = ctx.layerHeight;
  const flex = m.flexible;
  const petg = m.id === 'PETG';

  // ------------------------------------------------------------ Supports
  b.set('enable_support', false,
    flex ? 'Désactivés : le TPU colle à ses supports et ils s’arrachent mal. Orientez la pièce pour s’en passer ; activez-les seulement si indispensable.'
      : 'Désactivés par défaut : à activer pièce par pièce, seulement si elle a des surplombs.',
    'calcul', 'haute');
  b.set('support_type', 'tree(auto)',
    flex ? 'Arborescents : peu de points de contact, c’est ce qui compte le plus avec un TPU qui se soude au support.'
      : 'Arborescents : moins de matière et moins de points de contact, plus faciles à retirer que des supports normaux.', 'calcul', 'haute');
  b.def('support_style', 'default', 'Style par défaut des arborescents (hybride) : branches fines là où c’est possible, plus épaisses sous les grandes zones.');
  b.set('support_threshold_angle', flex ? 40 : 30,
    flex ? 'Seuil à 40° : on ne supporte que les surplombs vraiment nécessaires, chaque support en moins est une zone qui ne s’arrachera pas mal.'
      : '30° : en dessous de cet angle par rapport à l’horizontale, un surplomb s’affaisse sans support.', 'calcul', 'moyenne');
  b.def('support_threshold_overlap', '50%', 'Un surplomb doit dépasser de la moitié d’une ligne pour être supporté : les petits débords tiennent seuls.');
  b.def('raft_first_layer_density', 90, `Densité de la première couche du radeau.${' Sans effet : pas de radeau (voir « Couches du radeau »).'}`);
  b.def('raft_first_layer_expansion', 5, 'Débord de la première couche de radeau ou de support. Sans effet sur une pièce sans radeau ni support.');
  b.set('support_on_build_plate_only', true,
    'Supports posés sur le plateau uniquement : rien à arracher sur la pièce elle-même, surface intacte.', 'calcul', 'haute');
  b.def('support_critical_regions_only', false, 'Utilisé seulement par les supports normaux : tous les surplombs détectés sont supportés, pas seulement les arêtes critiques.');
  b.def('support_remove_small_overhang', true, 'Les tout petits surplombs sont ignorés : ils s’impriment sans support, un support minuscule serait plus gênant qu’utile.');

  // ------------------------------------------------------------ Radeau
  b.set('raft_layers', 0,
    flex ? 'Pas de radeau : le TPU colle déjà très bien au plateau, et un radeau en TPU serait presque impossible à détacher.'
      : m.enclosure === 'recommandee' ? `Pas de radeau : la bordure suffit contre le décollement du ${m.id}, et un radeau abîme la face inférieure.`
        : 'Pas de radeau : la pièce adhère directement au plateau PEI, dessous plus propre.',
    'calcul', 'haute');
  b.def('raft_contact_distance', flex ? 0.25 : 0.1,
    flex ? 'Si un radeau est ajouté à la main : écart élargi à 0,25 mm pour que le TPU ne s’y soude pas. Sans effet sans radeau.'
      : 'Écart entre radeau et pièce, au cas où un radeau serait ajouté. Sans effet sans radeau.', flex ? 'moyenne' : 'haute');

  // ------------------------------------------------------------ Filament de support
  b.def('support_filament', 0, '« Défaut » = même filament que la pièce. Un filament de support différent n’a de sens qu’avec un système multi-matériaux et une matière compatible.');
  b.def('support_interface_filament', 0, flex
    ? '« Défaut » = même filament. Avec le TPU, ne pas mettre une interface dans un autre filament passant par l’ACE Pro ou l’AMS : le TPU, lui, ne doit jamais y passer.'
    : '« Défaut » = même filament. Une interface dans une autre matière (ex. PETG sous du PLA) se détache mieux, mais demande le multi-matériaux.');
  b.def('support_interface_not_for_body', true, 'Si un filament d’interface spécial est choisi, il ne sert qu’à l’interface : on n’en gaspille pas pour le corps du support.');

  // ------------------------------------------------------------ Lissage de support
  b.set('support_ironing', false,
    flex ? 'Pas de lissage de l’interface : la buse accrocherait le TPU.' : 'Pas de lissage de l’interface : allonge l’impression pour un gain faible sous la pièce.',
    'calcul', 'moyenne');
  b.def('support_ironing_pattern', 'rectilinear', 'Passes rectilignes si le lissage d’interface est activé. Sans effet ici.');
  b.def('support_ironing_flow', 10, '10 % de débit si le lissage d’interface est activé. Sans effet ici.');
  b.def('support_ironing_spacing', 0.1, 'Passes tous les 0,1 mm si le lissage d’interface est activé. Sans effet ici.');

  // ------------------------------------------------------------ Avancé
  // Distance Z : plus elle est grande, plus le support se détache facilement (au prix d'un dessous moins net).
  let topZ: number;
  let why: string;
  if (flex) {
    topZ = round2(Math.max(0.3, ceilTo(1.5 * h, 0.05)));
    why = 'TPU : écart large (≈ 1,5 × la couche, au moins 0,3 mm) : le flexible colle à l’interface, on facilite le retrait.';
  } else if (petg) {
    topZ = round2(ceilTo(1.25 * h, 0.01));
    why = 'PETG : écart un peu plus grand que le Standard, le PETG colle fortement à ses supports.';
  } else {
    topZ = round2(Math.max(0.1, 0.9 * h));
    why = '≈ 0,9 × la hauteur de couche (Standard : 0,18 mm pour 0,20 mm) : dessous propre, support encore détachable.';
  }
  b.set('support_top_z_distance', topZ, `${why} → ${fr(topZ)} mm.`, 'calcul', 'moyenne');
  b.set('support_bottom_z_distance', flex ? topZ : round2(h),
    flex ? 'Même écart sous le support : il ne se soude pas non plus aux surfaces de la pièce sur lesquelles il repose.' : 'Une hauteur de couche : le support se décolle des surfaces de la pièce sans les marquer.',
    'calcul', 'moyenne');
  b.def('tree_support_wall_count', 0, 'Branches sans paroi supplémentaire : assez rigides pour une impression normale, plus faciles à casser au retrait.');
  b.def('support_base_pattern', 'default', 'Motif de base choisi automatiquement selon le type de support (creux pour les arborescents).');
  b.set('support_base_pattern_spacing', flex ? 3.5 : 2.5,
    flex ? 'Base plus clairsemée (3,5 mm) : moins de matière soudée, plus facile à arracher du TPU.' : '2,5 mm entre lignes : support assez dense pour porter la pièce.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.def('support_angle', 0, 'Motif de base non tourné : sans influence sur la tenue ou le retrait.');
  b.def('support_interface_top_layers', 2, 'Deux couches d’interface : dessous de pièce régulier sans souder le support (une seule laisse des marques, trois collent trop).');
  b.def('support_interface_bottom_layers', 2, 'Deux couches d’interface sous le support quand il repose sur la pièce : il ne marque pas la surface.');
  b.def('support_interface_pattern', 'auto', 'Motif d’interface choisi automatiquement (rectiligne pour la plupart des matières).');
  b.set('support_interface_spacing', flex ? 0.8 : 0.5,
    flex ? 'Interface aérée (0,8 mm) : moins de surface de contact avec le TPU, le support se détache.' : '0,5 mm entre lignes d’interface : dessous de pièce lisse, support encore détachable.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.set('support_bottom_interface_spacing', flex ? 0.8 : 0.5,
    flex ? 'Interface inférieure aussi aérée que la supérieure : même raison, moins de contact avec le TPU.' : 'Même espacement que l’interface supérieure.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.def('support_expansion', 0, 'Support pas élargi au-delà du surplomb : il ne déborde pas sur les parois voisines.');
  b.set('support_object_xy_distance', flex ? 0.6 : petg ? 0.5 : 0.35,
    flex ? 'Écart latéral élargi (0,6 mm) : le TPU déborde légèrement et soude les supports trop proches.' : petg ? 'Écart latéral élargi (0,5 mm) : le PETG colle aux supports trop proches.' : '0,35 mm : support proche pour bien porter, sans toucher les parois.',
    flex || petg ? 'estimation' : 'calcul', 'moyenne');
  b.set('support_object_first_layer_gap', flex ? 0.3 : 0.2,
    flex ? 'Sur la première couche, le TPU s’écrase et s’élargit : écart porté à 0,3 mm pour que la base du support ne fusionne pas avec la pièce.'
      : '0,2 mm sur la première couche : la base du support ne fusionne pas avec la bordure de la pièce.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.def('bridge_no_support', false, flex ? 'Les ponts restent supportés si les supports sont activés : un pont en TPU s’affaisse plus qu’en matière rigide.' : 'Les ponts restent supportés si les supports sont activés : les grands ponts ne tiennent pas seuls.');
  b.def('max_bridge_length', 10, 'Utilisé seulement si « Ne pas supporter les ponts » est activé : au-delà de 10 mm, un pont est quand même supporté.');
  b.def('independent_support_layer_height', true, 'Les supports arborescents peuvent avoir leurs propres hauteurs de couche : impression plus rapide, sans effet sur la pièce.');

  // ------------------------------------------------------------ Supports arborescents
  b.def('tree_support_tip_diameter', 0.8, 'Pointes de 0,8 mm : assez fines pour peu marquer la pièce, assez larges pour la porter.');
  b.def('tree_support_branch_distance', 5, 'Branches espacées de 5 mm (style non organique) : la pièce est portée sans multiplier les points de contact.');
  b.def('tree_support_branch_distance_organic', 1, 'Espacement des branches du style organique, réglé par le slicer pour ce style.');
  b.set('tree_support_top_rate', flex ? 20 : 30,
    flex ? 'Densité des branches réduite à 20 % sous la pièce : moins de contact avec le TPU, retrait plus facile.' : '30 % : les branches couvrent assez la surface supportée pour qu’elle ne s’affaisse pas.',
    flex ? 'estimation' : 'calcul', 'moyenne');
  b.def('tree_support_branch_diameter', 2, 'Branches de 2 mm : stables pendant l’impression, faciles à casser ensuite.');
  b.def('tree_support_branch_diameter_organic', 2, 'Branches organiques de 2 mm, même raison.');
  b.def('tree_support_branch_diameter_angle', 5, 'Les branches s’épaississent de 5° vers le bas : plus stables à la base.');
  b.def('tree_support_branch_angle', 45, 'Branches inclinées jusqu’à 45° : elles s’impriment sans elles-mêmes avoir besoin de support.');
  b.def('tree_support_branch_angle_organic', 40, 'Branches organiques inclinées jusqu’à 40°, même raison.');
  b.def('tree_support_angle_slow', 25, 'Angle préféré de 25° : branches plus verticales, donc plus solides.');
  b.def('tree_support_adaptive_layer_height', true, 'Hauteur de couche adaptée dans les branches : moins de temps, sans effet sur la pièce.');
  b.def('tree_support_auto_brim', true, 'Bordure ajoutée automatiquement au pied des branches : elles ne basculent pas.');
  b.def('tree_support_brim_width', 3, 'Utilisé seulement si la bordure automatique est désactivée : 3 mm au pied des branches.');
}
