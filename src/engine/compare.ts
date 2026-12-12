/**
 * Comparaison avant/après : preset processus généré vs processus « Standard » du slicer.
 * Scénario visé : on garde le bon profil filament mais on laisse le processus Standard
 * (réglé pour du PLA rapide). On rejoue la validation sur le Standard pour montrer
 * les erreurs que le preset généré évite.
 */
import { referenceProcesses } from '../data';
import { checkValues, settingsGetter, toNumber } from './validate';
import type { GenerationResult, Setting, Warning } from './types';

export interface ComparisonRow {
  setting: Setting;
  reference: string | number | boolean | undefined;
  changed: boolean;
  problems: Warning[];
}

export interface Comparison {
  referenceName: string;
  rows: ComparisonRow[];
  /** Nombre de paramètres du Standard qui posent problème avec ce filament. */
  problemCount: number;
}

/** Certaines valeurs du Standard sont relatives (« 150% » d'une autre) : on les convertit en valeur absolue. */
const RELATIVE: Record<string, string> = {
  internal_bridge_speed: 'bridge_speed',
  sparse_infill_acceleration: 'default_acceleration',
  bridge_acceleration: 'outer_wall_acceleration',
};

export function referenceValue(values: Record<string, unknown>, key: string): number | string | boolean | undefined {
  let raw = values[key];
  // Certains profils (Bambu Lab récents) stockent les vitesses en liste d'une valeur par extrudeur ;
  // les listes multi-lignes (modèles, G-code) restent des listes.
  if (Array.isArray(raw)) raw = raw.length === 1 ? raw[0] : raw.length ? raw.map(String).join('') : undefined;
  if (raw === undefined) return undefined;
  if (typeof raw === 'string' && raw.endsWith('%') && RELATIVE[key]) {
    const base = toNumber(referenceValue(values, RELATIVE[key]));
    const pct = parseFloat(raw);
    return base === undefined ? raw : Math.round((base * pct) / 100);
  }
  if (typeof raw === 'string' && /^-?\d+(\.\d+)?%?$/.test(raw)) return parseFloat(raw);
  return raw as string;
}

function same(a: unknown, b: unknown): boolean {
  if (typeof b === 'boolean') return (toNumber(a) ?? -1) === (b ? 1 : 0);
  // « 80% » et 80 désignent la même valeur ; listes multi-lignes comparées sans les retours à la ligne
  const norm = (x: unknown) => String(Array.isArray(x) ? x.join('') : x).replace(/\s+/g, '').replace(/%$/, '');
  if (typeof a === 'string' || typeof b === 'string' || Array.isArray(a)) return norm(a) === norm(b);
  const na = toNumber(a);
  const nb = toNumber(b);
  if (na !== undefined && nb !== undefined && typeof b !== 'string') return Math.abs(na - nb) < 1e-6;
  return String(a) === String(b);
}

export function compareWithReference(result: GenerationResult): Comparison | null {
  const { context: ctx, settings } = result;
  const ref = referenceProcesses[`${ctx.printer.id}@${ctx.nozzle}`];
  if (!ref) return null;

  // Valeurs « Standard » pour le processus, valeurs générées pour le filament.
  const generated = settingsGetter(settings);
  const getter = (k: string) => {
    const s = settings.find((x) => x.key === k);
    if (s?.kind === 'filament') return generated(k);
    return toNumber(referenceValue(ref.values, k));
  };
  const refWarnings = checkValues(ctx, getter, 'Standard');

  const rows: ComparisonRow[] = settings
    .filter((s) => s.kind === 'process')
    .map((s) => {
      const reference = referenceValue(ref.values, s.key);
      return {
        setting: s,
        reference,
        changed: reference !== undefined && !same(reference, s.value),
        problems: refWarnings.filter((w) => w.keys?.includes(s.key)),
      };
    });
  return { referenceName: ref.name, rows, problemCount: rows.filter((r) => r.problems.length > 0).length };
}
