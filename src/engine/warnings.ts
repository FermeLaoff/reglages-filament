/**
 * Avertissements liés au contexte (matière, imprimante, provenance des données).
 * Ils ne dépendent pas des valeurs modifiées à la main ; ceux-là sont dans validate.ts.
 */
import type { ResolvedContext, Warning } from './types';

const HARD_TPU = ['95A', '98A'];

export function contextWarnings(ctx: ResolvedContext): Warning[] {
  const w: Warning[] = [];
  const { material: m, printer: p, input } = ctx;
  const multiName = p.multiMaterial?.name ?? 'système multi-matériaux';

  // TPU jamais dans un ACE Pro / AMS
  if (m.flexible && input.printer.hasMultiMaterial) {
    w.push({
      id: 'tpu-multimateriaux',
      level: 'danger',
      title: `Ne jamais charger le TPU dans l’${multiName}`,
      message: `Le TPU est trop souple pour les longs trajets et les galets de l’${multiName} : il flambe, s’enroule et bloque le système. Chargez-le directement dans la tête depuis le support de bobine externe, et déchargez l’${multiName} pour cette impression.`,
    });
  }

  // TPU et Bowden
  if (m.flexible && input.printer.extruder === 'bowden') {
    const soft = ctx.hardness && !HARD_TPU.includes(ctx.hardness);
    w.push({
      id: 'tpu-bowden',
      level: soft ? 'danger' : 'attention',
      title: soft ? `TPU ${ctx.hardness} en Bowden : fortement déconseillé` : 'TPU en Bowden : à réserver aux TPU durs',
      message: soft
        ? 'Un TPU aussi souple se comprime dans le tube Bowden : sous-extrusion et bourrages quasi certains. Utilisez une imprimante en direct drive.'
        : 'En Bowden, le TPU se comprime dans le tube : vitesses très basses, rétraction prudente, et risque de bourrage. Un direct drive est préférable.',
    });
  }

  // Séchage
  if (m.drying) {
    const strong = ['TPU', 'PA', 'PETG', 'PC'].includes(m.id);
    w.push({
      id: 'sechage',
      level: strong ? 'attention' : 'info',
      title: `Séchage recommandé : ${m.drying.tempC} °C pendant ${m.drying.hours} h`,
      message: `Le ${m.id} absorbe l’humidité de l’air. Un filament humide fait des bulles, des fils et des pièces cassantes. Séchez la bobine avant d’imprimer, puis imprimez depuis un sèche-filament ou une boîte étanche.`,
    });
  }

  // Colle comme agent de démoulage
  if (m.bedRelease && /PEI/i.test(p.buildPlate)) {
    w.push({
      id: 'colle-pei',
      level: m.bedRelease === 'colle' ? 'attention' : 'info',
      title: m.flexible ? 'Bâton de colle sur le PEI (agent de démoulage)' : 'Bâton de colle conseillé sur le PEI',
      message: m.flexible
        ? 'Le TPU adhère si fort au PEI qu’il peut l’arracher au démoulage. Une fine couche de colle en bâton sert d’agent de démoulage : la pièce tient pendant l’impression et se retire sans abîmer le plateau.'
        : `Le ${m.id} peut adhérer trop fort au PEI. Une fine couche de colle en bâton facilite le démoulage et protège le plateau.`,
    });
  }

  // Enceinte
  if (m.enclosure === 'recommandee') {
    w.push(
      input.printer.enclosure === 'ouverte'
        ? {
            id: 'enceinte',
            level: 'attention',
            title: `Enceinte fermée recommandée pour le ${m.id}`,
            message: `Sans enceinte, le ${m.id} refroidit trop vite : décollement des coins (warping) et fissures entre couches. Imprimez dans une enceinte, à l’abri des courants d’air${m.airFiltration ? ', et aérez la pièce (émanations)' : ''}.`,
          }
        : {
            id: 'enceinte',
            level: 'attention',
            title: `Préparer l’impression du ${m.id} : chaleur et adhérence`,
            message: `Le ${m.id} se rétracte en refroidissant : sans préparation, les pièces se décollent en cours d’impression. `
              + `1) Capot fermé, plateau préchauffé une dizaine de minutes avant de lancer, pour que l’air du caisson soit chaud. `
              + `2) Plateau dégraissé au liquide vaisselle et à l’eau chaude (une trace de doigt suffit à faire décoller). `
              + `3) Fine couche de colle en bâton sur le PEI pour les petites pièces ou les angles vifs. `
              + `4) Filament sec. L’extraction d’air reste coupée pendant l’impression et tourne à la fin pour évacuer les émanations.`,
          },
    );
  }
  if (m.enclosure === 'deconseillee' && input.printer.enclosure === 'fermee') {
    w.push({
      id: 'enceinte-pla',
      level: 'info',
      title: `Ouvrez le capot pour le ${m.id}`,
      message: `Le ${m.id} supporte mal la chaleur d’une enceinte fermée (ramollissement, bouchage). Retirez ou entrouvrez le capot supérieur pendant l’impression.`,
    });
  }

  // Filament abrasif et buse laiton
  if (ctx.abrasive && input.printer.nozzleMaterial !== 'acier_trempe') {
    w.push({
      id: 'abrasif',
      level: 'danger',
      title: 'Filament abrasif : buse en acier trempé obligatoire',
      message: 'Les filaments chargés (fibre de carbone, de verre, paillettes, bois, phosphorescents) usent une buse en laiton ou en inox en quelques centaines de grammes. Montez une buse en acier trempé avant d’imprimer.',
    });
  }

  // Températures fabricant hors capacités machine
  if (ctx.nozzleTemp.value.min > p.limits.maxNozzleTemp) {
    w.push({
      id: 'temp-machine',
      level: 'danger',
      title: 'Température hors de portée de l’imprimante',
      message: `Ce filament demande au moins ${ctx.nozzleTemp.value.min} °C, mais la ${p.model} monte à ${p.limits.maxNozzleTemp} °C.`,
    });
  }

  // Buse
  if (!p.nozzleDiameters.includes(ctx.nozzle)) {
    w.push({
      id: 'buse',
      level: 'attention',
      title: `Buse ${ctx.nozzle} mm non prévue dans la base`,
      message: `La base ne connaît que les buses ${p.nozzleDiameters.join(', ')} mm pour la ${p.model}. Les valeurs sont extrapolées (confiance faible) et le preset processus n’aura pas de profil système parent adapté.`,
    });
  }

  // Provenance des données
  const missing = [
    ctx.nozzleTemp.source !== 'fabricant' && 'températures de buse',
    ctx.bedTemp.source !== 'fabricant' && 'températures de plateau',
    ctx.printSpeed.source !== 'fabricant' && 'vitesses',
  ].filter(Boolean) as string[];
  if (missing.length) {
    w.push({
      id: 'donnees-generiques',
      level: 'info',
      title: 'Certaines données ne viennent pas du fabricant',
      message: `Pas de donnée fabricant pour : ${missing.join(', ')}. Les valeurs génériques ${m.id} de la base sont utilisées (estimation, confiance ${ctx.printSpeed.source === 'fabricant' ? 'moyenne' : ctx.printSpeed.confidence}). Saisissez les valeurs de l’étiquette pour un preset plus fiable.`,
    });
  }

  return w;
}
