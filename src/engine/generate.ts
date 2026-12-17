/**
 * Point d'entrée du moteur : entrées utilisateur → réglages complets + avertissements.
 */
import { SettingsBuilder } from './builder';
import { resolveContext } from './resolve';
import { filamentCompleteRules, filamentRules } from './rules/filament';
import { otherRules } from './rules/others';
import { qualityRules } from './rules/quality';
import { speedRules } from './rules/speed';
import { strengthRules } from './rules/strength';
import { supportRules } from './rules/supports';
import type { GenerationInput, GenerationResult, ResolvedContext, Setting, SettingValue, Warning } from './types';
import { validateSettings } from './validate';
import { volumetricFormula } from './volumetric';
import { contextWarnings } from './warnings';

const LEVEL_ORDER = { danger: 0, attention: 1, info: 2 } as const;

export function computeWarnings(ctx: ResolvedContext, settings: Setting[]): Warning[] {
  return [...contextWarnings(ctx), ...validateSettings(ctx, settings)].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level],
  );
}

export function generate(input: GenerationInput): GenerationResult {
  const ctx = resolveContext(input);
  const b = new SettingsBuilder();
  // L'ordre compte : la vitesse a besoin des largeurs de ligne (qualité), la jupe de la vitesse de première couche.
  filamentRules(ctx, b);
  qualityRules(ctx, b);
  strengthRules(ctx, b);
  speedRules(ctx, b);
  supportRules(ctx, b);
  otherRules(ctx, b);
  filamentCompleteRules(ctx, b);
  // Les alertes de l'outil sont recopiées dans l'onglet Notes du filament : on les retrouve dans le slicer.
  const notes = filamentNotes(ctx);
  b.set('filament_notes', notes,
    'Les alertes et consignes de l’outil pour ce filament (préparation, séchage, adhérence), recopiées dans l’onglet Notes du slicer pour les avoir sous les yeux au moment d’imprimer.',
    'calcul', 'haute');
  const settings = b.list();
  const w = Number(settings.find((s) => s.key === 'inner_wall_line_width')?.value);
  return {
    context: ctx,
    settings,
    warnings: computeWarnings(ctx, settings),
    volumetricFormula: volumetricFormula(ctx.maxVolumetricSpeed.value, ctx.layerHeight, w),
  };
}

const LEVEL_LABEL = { danger: 'DANGER', attention: 'ATTENTION', info: 'INFO' } as const;

/** Texte de l'onglet Notes du filament : couleur éventuelle, puis les alertes liées à la matière et à l'imprimante. */
export function filamentNotes(ctx: ResolvedContext): string {
  const lines = ['Réglages filament : à lire avant d’imprimer.'];
  if (ctx.input.filament.color) lines.push(`Couleur : ${ctx.input.filament.color}`);
  const list = contextWarnings(ctx).sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  if (list.length === 0) lines.push('Aucune consigne particulière pour ce filament.');
  for (const w of list) lines.push(`[${LEVEL_LABEL[w.level]}] ${w.title} : ${w.message}`);
  return lines.join('\n');
}

/** Modification manuelle d'une valeur : renvoie un nouveau résultat avec les avertissements recalculés. */
export function applyEdit(result: GenerationResult, key: string, value: SettingValue): GenerationResult {
  const settings = result.settings.map((s) =>
    s.key === key ? { ...s, value, source: 'manuel' as const, reason: `Modifié à la main. ${s.reason}` } : s,
  );
  return { ...result, settings, warnings: computeWarnings(result.context, settings) };
}
