/**
 * Fiche lisible (Markdown) et résumé court à copier.
 */
import { compareWithReference, type GenerationResult, type Setting } from '../engine';
import { formatValue, SOURCE_LABEL } from '../ui/format';
import { exportFilamentPreset, exportProcessPreset } from './orca';

const TABS = ['Filament', 'Qualité', 'Solidité', 'Vitesse', 'Supports', 'Multi-matériaux', 'Autres'] as const;
const LEVEL = { danger: 'À corriger', attention: 'À surveiller', info: 'Bon à savoir' } as const;
const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

function header(result: GenerationResult): string[] {
  const { context: ctx } = result;
  return [
    `Imprimante : ${ctx.printer.brand} ${ctx.printer.model}, buse ${String(ctx.nozzle).replace('.', ',')} mm ${{ laiton: 'laiton', inox: 'inox', acier_trempe: 'acier trempé' }[ctx.input.printer.nozzleMaterial]}, ${ctx.input.printer.extruder === 'direct' ? 'direct drive' : 'Bowden'}, enceinte ${ctx.input.printer.enclosure === 'fermee' ? 'fermée' : 'ouverte'}${ctx.input.printer.hasMultiMaterial && ctx.printer.multiMaterial ? `, ${ctx.printer.multiMaterial.name}` : ''}.`,
    `Filament : ${ctx.filamentLabel} (${ctx.material.id}${ctx.hardness ? ` ${ctx.hardness}` : ''}).`,
    `Objectif : ${ctx.objective.label}, couches de ${String(ctx.layerHeight).replace('.', ',')} mm.`,
  ];
}

export function toMarkdown(result: GenerationResult): string {
  const { settings, warnings } = result;
  const fil = exportFilamentPreset(result);
  const proc = exportProcessPreset(result);
  const lines: string[] = [`# Réglages : ${result.context.filamentLabel}`, '', ...header(result), ''];
  lines.push(`Presets : « ${fil.name} » (filament) et « ${proc.name} » (processus).`, '');
  lines.push(`Plafond de débit : ${result.volumetricFormula}.`, '');

  if (warnings.length) {
    lines.push('## Avertissements', '');
    for (const lvl of ['danger', 'attention', 'info'] as const) {
      const ws = warnings.filter((w) => w.level === lvl);
      if (!ws.length) continue;
      lines.push(`**${LEVEL[lvl]}**`, '');
      for (const w of ws) lines.push(`- **${w.title}** : ${w.message}`);
      lines.push('');
    }
  }

  for (const tab of TABS) {
    const items = settings.filter((s) => s.tab === tab);
    if (!items.length) continue;
    lines.push(`## ${tab}`, '');
    let section = '';
    for (const s of items) {
      if (s.section !== section) {
        if (section) lines.push('');
        section = s.section;
        lines.push(`### ${section}`, '', '| Paramètre | Valeur | Source | Pourquoi |', '|---|---|---|---|');
      }
      lines.push(`| ${esc(s.label)} | ${esc(formatValue(s, s.value))} | ${SOURCE_LABEL[s.source]} (${s.confidence}) | ${esc(s.reason)} |`);
    }
    lines.push('');
  }

  const cmp = compareWithReference(result);
  if (cmp) {
    const bad = cmp.rows.filter((r) => r.problems.length);
    lines.push('## Comparaison avec le processus Standard', '');
    lines.push(`Avec « ${cmp.referenceName} », ${cmp.problemCount} réglage(s) posent problème pour ce filament :`, '');
    lines.push('| Réglage | Standard | Généré | Problème |', '|---|---|---|---|');
    for (const r of bad) {
      lines.push(`| ${esc(r.setting.label)} (${r.setting.tab}) | ${esc(formatValue(r.setting, r.reference as never))} | ${esc(formatValue(r.setting, r.setting.value))} | ${esc(r.problems.map((p) => p.title.replace('Standard : ', '')).join(' ; '))} |`);
    }
    lines.push('');
  }
  lines.push('---', '', 'Sources : Fabricant = étiquette ou fiche technique ; Base générique = valeurs génériques de la matière ; Profil Anycubic = profil système Standard ; Estimation = à vérifier.', '');
  return lines.join('\n');
}

const KEY_SUMMARY: Record<string, [string, string][]> = {
  Filament: [['nozzle_temperature_initial_layer', 'buse 1re couche'], ['nozzle_temperature', 'buse'], ['textured_plate_temp_initial_layer', 'plateau 1re couche'], ['textured_plate_temp', 'plateau'], ['filament_max_volumetric_speed', 'débit max'], ['filament_flow_ratio', 'ratio de débit'], ['fan_min_speed', 'ventilateur min'], ['fan_max_speed', 'ventilateur max'], ['additional_cooling_fan_speed', 'ventilateur auxiliaire'], ['filament_retraction_length', 'rétraction'], ['filament_retraction_speed', 'vitesse de rétraction'], ['filament_z_hop', 'Z-hop']],
  Qualité: [['layer_height', 'couche'], ['initial_layer_print_height', '1re couche'], ['seam_position', 'couture'], ['wall_generator', 'générateur de paroi'], ['wall_sequence', 'ordre des parois'], ['elefant_foot_compensation', 'patte d’éléphant'], ['ironing_type', 'lissage']],
  Solidité: [['wall_loops', 'parois'], ['top_shell_layers', 'couches dessus'], ['bottom_shell_layers', 'couches dessous'], ['sparse_infill_density', 'remplissage'], ['sparse_infill_pattern', 'motif']],
  Vitesse: [['initial_layer_speed', '1re couche'], ['outer_wall_speed', 'paroi ext.'], ['inner_wall_speed', 'paroi int.'], ['sparse_infill_speed', 'remplissage'], ['internal_solid_infill_speed', 'plein'], ['top_surface_speed', 'dessus'], ['bridge_speed', 'ponts'], ['travel_speed', 'déplacements'], ['default_acceleration', 'accélération'], ['outer_wall_acceleration', 'accélération paroi ext.']],
  Supports: [['enable_support', 'activés'], ['support_type', 'type'], ['support_top_z_distance', 'distance Z'], ['support_object_xy_distance', 'distance XY']],
  Autres: [['skirt_loops', 'boucles de jupe'], ['brim_type', 'bordure'], ['enable_prime_tower', 'tour d’amorçage']],
};

/** Résumé court (texte brut) pour le presse-papiers. */
export function toSummary(result: GenerationResult): string {
  const byKey = new Map<string, Setting>(result.settings.map((s) => [s.key, s]));
  const lines = [`Réglages ${result.context.filamentLabel}`, ...header(result), ''];
  for (const tab of TABS) {
    if (!KEY_SUMMARY[tab]) continue;
    const parts = KEY_SUMMARY[tab].filter(([k]) => byKey.has(k)).map(([k, l]) => {
      const st = byKey.get(k)!;
      return `${l} ${formatValue(st, st.value)}`;
    });
    lines.push(`${tab} : ${parts.join(', ')}.`);
  }
  const important = result.warnings.filter((w) => w.level !== 'info');
  if (important.length) {
    lines.push('', 'Attention :');
    for (const w of important) lines.push(`- ${w.title}`);
  }
  return lines.join('\n');
}
