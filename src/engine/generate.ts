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
  const settings = b.list();
  const w = Number(settings.find((s) => s.key === 'inner_wall_line_width')?.value);
  return {
    context: ctx,
    settings,
    warnings: computeWarnings(ctx, settings),
    volumetricFormula: volumetricFormula(ctx.maxVolumetricSpeed.value, ctx.layerHeight, w),
  };
}

/** Modification manuelle d'une valeur : renvoie un nouveau résultat avec les avertissements recalculés. */
export function applyEdit(result: GenerationResult, key: string, value: SettingValue): GenerationResult {
  const settings = result.settings.map((s) =>
    s.key === key ? { ...s, value, source: 'manuel' as const, reason: `Modifié à la main. ${s.reason}` } : s,
  );
  return { ...result, settings, warnings: computeWarnings(result.context, settings) };
}
