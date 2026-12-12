/**
 * Onglet Qualité — tous les paramètres du mode avancé, dans l'ordre du slicer.
 * Chaque valeur est soit une RÈGLE (matière, objectif, buse), soit un DÉFAUT JUSTIFIÉ
 * (valeur du profil d'origine, avec la raison pour laquelle elle convient ici).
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
  const detail = o.id === 'detail';
  const tight = o.id === 'etancheite' || o.id === 'solidite';

  // ------------------------------------------------------------ Hauteur de couche
  b.set('layer_height', h, `Hauteur choisie (${fr(h)} mm), soit ${Math.round((h / d) * 100)} % du diamètre de buse.`, 'calcul', 'haute');
  const first = round2(Math.min(Math.max(h, 0.2), d * 0.65));
  b.set('initial_layer_print_height', first,
    'Première couche d’au moins 0,2 mm : elle tolère mieux les petits défauts de planéité du plateau.', 'calcul', 'haute');

  // ------------------------------------------------------------ Largeur de ligne (proportionnelle à la buse)
  const pctOf = (k: keyof typeof LINE_WIDTH_FACTORS) => `${Math.round(LINE_WIDTH_FACTORS[k] * 100)} % de la buse de ${fr(d)} mm`;
  b.set('line_width', w('default'), `${pctOf('default')} : largeur de référence, bon compromis entre écrasement et précision.`, 'calcul', 'haute');
  b.set('initial_layer_line_width', w('initial'), `${pctOf('initial')} : ligne plus large sur la première couche, plus de surface collée au plateau.`, 'calcul', 'haute');
  b.set('outer_wall_line_width', detail ? round2(d) : w('outer'),
    detail ? 'Égale au diamètre de buse : contours les plus fins possibles pour le détail.' : `${pctOf('outer')} : paroi visible fine et nette.`, 'calcul', 'haute');
  b.set('inner_wall_line_width', w('inner'), `${pctOf('inner')} : parois cachées un peu plus larges, donc plus solides et plus rapides.`, 'calcul', 'haute');
  b.set('top_surface_line_width', w('top'), `${pctOf('top')} : lignes fines pour un dessus lisse.`, 'calcul', 'haute');
  b.set('sparse_infill_line_width', w('sparse'), `${pctOf('sparse')} : remplissage plus large, plus rigide pour le même temps.`, 'calcul', 'haute');
  b.set('internal_solid_infill_line_width', w('solid'), `${pctOf('solid')} : remplit les zones pleines sans sur-extrusion entre lignes voisines.`, 'calcul', 'haute');
  b.set('support_line_width', w('support'), `${pctOf('support')} : supports assez fins pour se détacher, assez épais pour tenir.`, 'calcul', 'haute');

  // ------------------------------------------------------------ Couture
  b.set('seam_position', o.seamPosition,
    o.seamPosition === 'back' ? 'Couture à l’arrière de la pièce, là où elle se voit le moins.' : 'Couture alignée : une seule ligne verticale, facile à cacher ou à poncer.', 'calcul', 'haute');
  b.set('staggered_inner_seams', tight,
    tight ? 'Coutures intérieures décalées : pas de ligne faible alignée à travers toute l’épaisseur de la paroi (étanchéité, solidité).'
      : 'Inutile ici : décaler les coutures intérieures ne sert qu’aux pièces étanches ou très sollicitées.', 'calcul', 'haute');
  b.set('seam_gap', flex ? '15%' : '10%',
    flex ? 'Écart un peu plus grand : le TPU continue de couler en fin de boucle, cela évite une bosse sur la couture.'
      : '10 % de la largeur de ligne : ferme la boucle sans surépaisseur au point de couture.',
    flex ? 'estimation' : 'calcul', flex ? 'faible' : 'haute');
  const scarf = !flex && detail;
  b.set('seam_slope_type', scarf ? 'external' : 'none',
    scarf ? 'Couture en biseau sur le contour : la couture devient presque invisible, utile pour un rendu détaillé.'
      : flex ? 'Désactivée : le biseau demande un contrôle précis du débit, que le TPU (qui se comprime) ne permet pas.'
        : 'Désactivée : gain visuel faible hors objectif « Détail fin », et elle ralentit chaque couche.', 'calcul', 'moyenne');
  const scarfNote = scarf ? '' : ' Sans effet tant que la couture en biseau est désactivée.';
  b.def('seam_slope_conditional', true, `Biseau seulement sur les contours lisses : sur un angle vif, une couture classique se cache déjà dans l’angle.${scarfNote}`);
  b.def('scarf_angle_threshold', 155, `Au-delà de 155° d’angle, le contour est considéré comme lisse et reçoit un biseau.${scarfNote}`);
  b.def('scarf_overhang_threshold', 40, `Pas de biseau sur un surplomb de plus de 40 % : la couture biseautée s’y affaisserait.${scarfNote}`);
  b.set('scarf_joint_speed', Math.min(35, Math.floor(0.6 * ctx.printSpeed.value.max)),
    `Biseau imprimé lentement (35 mm/s au plus, et jamais plus de 60 % du max du filament) pour une transition de débit régulière.${scarfNote}`, 'calcul', 'moyenne');
  b.def('seam_slope_start_height', 0, `Le biseau part du bas de la couche : rampe la plus longue, donc la plus discrète.${scarfNote}`);
  b.def('seam_slope_entire_loop', false, `Biseau limité à la longueur utile : sur toute la boucle, il ralentirait chaque couche sans gain visible.${scarfNote}`);
  b.def('seam_slope_min_length', 10, `10 mm de rampe : assez pour répartir la jonction, assez court pour les petites pièces.${scarfNote}`);
  b.def('seam_slope_steps', 10, `10 paliers de hauteur : rampe régulière sans multiplier les micro-mouvements en Z.${scarfNote}`);
  b.def('seam_slope_inner_walls', false, `Biseau réservé au contour visible : sur les parois cachées il ne change rien à l’aspect.${scarfNote}`);
  b.def('role_based_wipe_speed', true, 'L’essuyage suit la vitesse de la ligne qu’il prolonge : pas d’à-coup de vitesse en fin de boucle.');
  b.def('wipe_speed', '80%', 'Utilisée seulement si la vitesse d’essuyage n’est pas liée à la ligne : 80 % de la vitesse de déplacement, sans extrusion.');
  b.set('wipe_on_loops', !flex && detail,
    !flex && detail ? 'Essuyage vers l’intérieur en fin de boucle : réduit le point de couture.'
      : flex ? 'Désactivé : avec le TPU, chaque mouvement supplémentaire en fin de boucle laisse un fil.' : 'Désactivé : gain visuel faible hors objectif « Détail fin ».',
    'calcul', 'moyenne');
  b.set('wipe_before_external_loop', !flex && detail,
    !flex && detail ? 'Petit essuyage avant la paroi visible : le filament redémarre sans goutte sur la couture.'
      : 'Désactivé : utile seulement pour peaufiner la couture visible (objectif « Détail fin »).', 'calcul', 'moyenne');

  // ------------------------------------------------------------ Précision
  b.def('slice_closing_radius', 0.049, 'Ferme les micro-fentes des modèles mal fermés (< 0,05 mm) sans boucher de vrais petits trous.');
  b.def('resolution', 0.012, 'Simplifie les contours à 0,012 mm près : invisible à l’œil, et évite d’envoyer des milliers de segments minuscules.');
  b.def('enable_arc_fitting', false, 'Désactivé comme dans le profil Anycubic : convertir les courbes en arcs (G2/G3) n’apporte rien sur cette imprimante et peut déformer certaines courbes.');
  b.set('xy_hole_compensation', 0, 'À 0 : à ajuster seulement après avoir mesuré une pièce test (trous trop petits = valeur positive).', 'reference', 'haute');
  b.set('xy_contour_compensation', 0, 'À 0 : à ajuster seulement après avoir mesuré une pièce test.', 'reference', 'haute');
  b.set('elefant_foot_compensation', m.elephantFoot,
    m.elephantFoot > 0.075
      ? `Plus forte que le Standard (0,075 mm) : le ${m.id} s’écrase davantage sur la première couche${flex ? ' car il est souple' : ' avec un plateau chaud'}.`
      : 'Compense le léger écrasement de la première couche du PLA (0,075 mm).',
    m.elephantFoot > 0.075 ? 'estimation' : 'calcul', 'moyenne');
  b.set('elefant_foot_compensation_layers', 1, 'Compensation sur la première couche uniquement : c’est la seule qui est écrasée contre le plateau.', 'calcul', 'haute');
  b.def('precise_outer_wall', true, 'Garde l’écart exact entre paroi extérieure et intérieure : dimensions extérieures plus fidèles, sans coût en temps.');
  b.set('precise_z_height', detail,
    detail ? 'Ajuste la dernière couche pour tomber pile sur la hauteur du modèle : utile pour les pièces détaillées.'
      : 'Désactivé : la hauteur finale peut différer d’une fraction de couche, sans importance pour cet objectif.', 'calcul', 'moyenne');
  const poly = o.id === 'solidite' && !flex;
  b.set('hole_to_polyhole', poly,
    poly ? 'Trous convertis en polygones : diamètre réel plus proche de la cote, utile pour des vis ou des axes.'
      : flex ? 'Désactivé : un trou dans du TPU se déforme de toute façon, la conversion n’apporte rien.' : 'Désactivé : utile surtout pour les pièces mécaniques (objectif « Solidité »).',
    'calcul', 'moyenne');
  b.def('hole_to_polyhole_threshold', 0.01, 'Seuls les trous vraiment circulaires (écart < 0,01 mm) sont convertis.');
  b.def('hole_to_polyhole_twisted', true, 'Polygone tourné à chaque couche : le trou reste rond en moyenne sur la hauteur.');

  // ------------------------------------------------------------ Lissage
  const ironing = o.ironing && !flex;
  const ironNote = ironing ? '' : ' Sans effet tant que le lissage est désactivé.';
  b.set('ironing_type', ironing ? 'top' : 'no ironing',
    ironing ? 'Lissage des surfaces supérieures pour un dessus très propre (impression plus longue).'
      : flex ? 'Pas de lissage avec le TPU : la buse accroche et arrache la surface souple.' : 'Pas de lissage : gain de temps, réservé à l’objectif « Détail fin ».',
    'calcul', 'haute');
  b.def('ironing_pattern', 'rectilinear', `Passes rectilignes : couvrent la surface uniformément, le plus fiable des deux motifs.${ironNote}`);
  b.def('ironing_flow', 10, `10 % de débit : juste assez pour combler les creux entre lignes sans laisser de bourrelet.${ironNote}`);
  b.def('ironing_spacing', 0.15, `Passes tous les 0,15 mm : recouvrement serré pour une surface régulière.${ironNote}`);
  b.def('ironing_inset', 0, `Lissage jusqu’au bord de la surface, sans marge.${ironNote}`);
  b.def('ironing_angle', -1, `-1 = passes perpendiculaires aux lignes du dessus : elles écrasent les sillons au lieu de les suivre.${ironNote}`);

  // ------------------------------------------------------------ Générateur de paroi
  const gen = flex ? 'classic' : o.wallGenerator;
  b.set('wall_generator', gen,
    gen === 'arachne' ? 'Arachné : largeur de ligne variable, meilleur rendu des détails fins et du texte.'
      : flex ? 'Classique : largeur de ligne constante, donc débit régulier, indispensable avec un filament souple.'
        : 'Classique : rapide et prévisible, suffisant hors détail fin.', 'calcul', 'haute');
  const arNote = gen === 'arachne' ? '' : ' Utilisé seulement par Arachné : sans effet avec le générateur Classique.';
  b.def('wall_transition_angle', 10, `Transition de nombre de parois seulement sur les pentes de plus de 10° : évite les changements inutiles.${arNote}`);
  b.def('wall_transition_filter_deviation', 25, `Tolère 25 % de variation de largeur avant d’ajouter ou de retirer une paroi : moins d’artefacts.${arNote}`);
  b.def('wall_transition_length', 100, `Transition étalée sur une largeur de ligne : passage progressif entre 1 et 2 parois.${arNote}`);
  b.def('wall_distribution_count', 1, `La variation de largeur est absorbée par une seule paroi, l’extérieure garde sa largeur nominale.${arNote}`);
  b.def('initial_layer_min_bead_width', 85, `Sur la première couche, pas de ligne plus fine que 85 % de la buse : elle doit coller.${arNote}`);
  b.def('min_bead_width', 85, `Pas de ligne plus fine que 85 % de la buse : en dessous, l’extrusion devient irrégulière.${arNote}`);
  b.def('min_feature_size', detail ? 20 : 25, `${detail ? '20' : '25'} % de la buse : plus petit détail encore imprimé${detail ? ', abaissé pour garder les détails fins' : ''}.${arNote}`, detail ? 'moyenne' : 'haute');
  b.def('min_length_factor', 0.5, `Les parois fines très courtes (moins d’une demi-largeur) sont ignorées : évite des micro-extrusions inutiles.${arNote}`);

  // ------------------------------------------------------------ Parois et surfaces
  b.set('wall_sequence', o.wallSequence,
    o.wallSequence === 'inner wall/outer wall'
      ? 'Parois intérieures d’abord : la paroi extérieure s’appuie dessus, meilleur aspect et moins de bavures.'
      : 'Paroi extérieure d’abord : dimensions plus précises, rendu un peu moins propre (objectif rapidité).', 'calcul', 'moyenne');
  b.set('is_infill_first', false, 'Parois avant le remplissage : le remplissage imprimé d’abord se verrait à travers les parois.', 'calcul', 'haute');
  b.def('wall_direction', 'auto', 'Sens des parois laissé au slicer : il choisit le sens qui réduit les déplacements.');
  b.def('print_flow_ratio', 1, 'Pas de second coefficient de débit ici : le débit du filament se règle une seule fois, dans « Rapport de débit » du filament.');
  b.set('top_solid_infill_flow_ratio', flex ? 1 : 0.97,
    flex ? 'Débit à 100 % : réduire le débit sur un TPU crée vite des trous dans la surface.' : 'Léger sous-débit (97 %) : évite le bourrelet sur la dernière couche visible.', 'calcul', 'moyenne');
  b.def('bottom_solid_infill_flow_ratio', 1, 'Débit plein sur la face inférieure : elle est posée sur le plateau, rien ne déborde.');
  const oneWall = flex ? false : o.onlyOneWallTop;
  b.set('only_one_wall_top', oneWall,
    oneWall ? 'Une seule paroi sur la dernière couche : plus de place pour le motif de surface, dessus plus homogène.'
      : flex ? 'Désactivé : avec le TPU, une seule paroi sur le dessus laisse des zones fragiles.' : 'Désactivé : parois complètes jusqu’en haut pour la solidité ou l’étanchéité.',
    'calcul', 'moyenne');
  b.def('min_width_top_surface', '300%', `S’applique quand « une seule paroi » est active : seules les surfaces de plus de 3 largeurs de ligne sont concernées.${oneWall ? '' : ' Sans effet ici.'}`);
  b.set('only_one_wall_first_layer', false, 'Toutes les parois sur la première couche : c’est elle qui tient la pièce au plateau.', 'calcul', 'haute');
  const avoid = flex || m.id === 'PETG';
  b.set('reduce_crossing_wall', avoid,
    avoid ? `Activé : les déplacements contournent les parois, ce qui limite les fils et traces, fréquents avec le ${m.id}.` : 'Désactivé : les rétractions suffisent, on gagne du temps.',
    'calcul', 'moyenne');
  b.set('max_travel_detour_distance', 0,
    avoid ? '0 = détour illimité : le contournement des parois s’applique toujours, c’est le but avec ce filament.' : 'Sans effet tant que l’évitement des parois est désactivé.',
    'calcul', 'moyenne');
  b.def('small_area_infill_flow_compensation', false, 'Désactivé : cette compensation demande un modèle calibré pour chaque filament, sinon elle sous-extrude les petites zones.');
  b.def('small_area_infill_flow_compensation_model', '0,0\n0.2,0.4444\n0.4,0.6145\n0.6,0.7059\n0.8,0.7619\n1.5,0.8571\n2,0.8889\n3,0.9231\n5,0.9520\n10,1',
    'Courbe du profil Anycubic, conservée pour le jour où la compensation sera activée. Sans effet tant qu’elle est désactivée.');

  // ------------------------------------------------------------ Ponts
  b.set('bridge_flow', flex ? 1 : 0.9, flex ? 'Débit plein : un pont en TPU sous-extrudé s’affaisse.' : '90 % : pont un peu plus fin, qui se tend mieux en refroidissant.', 'calcul', 'moyenne');
  b.def('internal_bridge_flow', 1, 'Débit plein sur les ponts internes : ils portent les couches pleines du dessus et doivent être denses.');
  b.def('bridge_density', 100, 'Lignes de pont jointives : un pont aéré laisse passer la couche suivante.');
  b.def('internal_bridge_density', 100, 'Ponts internes jointifs : ils servent d’appui aux couches supérieures.');
  b.set('thick_bridges', flex, flex ? 'Ponts épais : plus solides pour un matériau souple qui s’affaisse.' : 'Ponts fins : plus légers, ils s’affaissent moins avec un filament rigide.', 'calcul', 'moyenne');
  b.def('thick_internal_bridges', true, 'Ponts internes épais : appui plus solide pour les couches pleines du dessus, sans effet visible.');
  b.set('enable_extra_bridge_layer', tight ? 'internal_bridge_only' : 'disabled',
    tight ? 'Seconde couche de pont interne : dessus plus étanche et plus solide au-dessus du remplissage.' : 'Désactivé : une seule couche de pont suffit pour cet objectif.',
    'calcul', 'moyenne');
  b.def('dont_filter_internal_bridges', 'disabled', 'Les tout petits ponts internes sont filtrés : ils n’apportent rien et ralentissent l’impression.');
  b.def('counterbore_hole_bridging', 'none', 'Aucun traitement des lamages : à activer seulement si la pièce comporte des trous de vis lamés.');

  // ------------------------------------------------------------ Surplombs
  b.def('detect_overhang_wall', true, 'Détecte les surplombs pour pouvoir les ralentir (onglet Vitesse).');
  b.set('make_overhang_printable', false, 'Désactivé : cette option modifie la géométrie du modèle ; on préfère supports ou orientation.', 'calcul', 'haute');
  b.def('make_overhang_printable_angle', 55, 'Utilisé seulement si l’option est activée : surplombs ramenés à 55°, imprimables sans support.');
  b.def('make_overhang_printable_hole_size', 0, 'Utilisé seulement si l’option est activée : 0 = les trous ne sont pas comblés.');
  b.def('extra_perimeters_on_overhangs', true, 'Paroi supplémentaire sous les surplombs : ils s’affaissent moins.');
  b.set('overhang_reverse', false,
    flex ? 'Désactivé : inverser le sens des parois change la pression dans le TPU à chaque couche.' : 'Désactivé : utile surtout pour des surplombs extrêmes, au prix d’un aspect moins régulier.',
    'calcul', 'moyenne');
  b.def('overhang_reverse_internal_only', false, 'Sans effet tant que l’inversion est désactivée.');
  b.def('overhang_reverse_threshold', '50%', 'Sans effet tant que l’inversion est désactivée.');
}
