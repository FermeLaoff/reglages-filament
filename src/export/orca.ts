/**
 * Export des presets au format Anycubic Slicer Next (OrcaSlicer).
 *
 * Structure calquée sur les presets exportés par l'utilisateur (slicer 2.0.0.7) :
 *  - preset filament : toutes les valeurs de réglage sont des tableaux de chaînes ["220"] ;
 *  - preset processus : valeurs en chaînes "0.2", booléens "0"/"1", pourcentages "15%" ;
 *  - métadonnées : from "User", inherits (profil système parent), name, *_settings_id,
 *    is_custom_defined "0", version, compatible_printers.
 * Le preset hérite du profil système Anycubic : tout ce que l'outil ne règle pas
 * (G-code de filament, etc.) vient du parent, comme pour un preset créé dans le slicer.
 */
import { horsPerimetre, paramByKey, referenceProcesses } from '../data';
import type { GenerationResult, Setting } from '../engine';

export interface ExportedPreset {
  fileName: string;
  name: string;
  json: Record<string, unknown>;
}

/** Nombre sans bruit de virgule flottante, avec un point décimal (format du slicer). */
function numberToString(v: number): string {
  return String(Number(v.toFixed(4)));
}

export function formatValue(s: Pick<Setting, 'type' | 'kind' | 'value'> & { key?: string }): string {
  const v = s.value;
  // « nil » : réglage non forcé, le slicer reprend la valeur de l'imprimante.
  if (v === 'nil') return 'nil';
  if (typeof v === 'string' && s.type === 'floatOrPercent') return v.trim();
  if (s.type === 'bool') return v === true || v === 1 || v === '1' ? '1' : '0';
  if (typeof v === 'number') {
    const n = numberToString(v);
    // Les pourcentages des presets processus portent le signe % ; côté filament, seuls ceux que le slicer
    // écrit avec % (retrait « 100% », rétraction avant essuyage « 70% ») le portent, pas les ventilateurs.
    const filamentPct = s.kind === 'filament' && String(paramByKey[s.key ?? '']?.slicerDefault ?? '').trim().endsWith('%');
    return s.type === 'percent' && (s.kind === 'process' || filamentPct) ? `${n}%` : n;
  }
  return String(v);
}

/** Nom de fichier sûr : lettres, chiffres, espaces et . _ - uniquement. */
export function safeFileName(name: string): string {
  return name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s*@\s*/g, ' - ')
    .replace(/[^A-Za-z0-9 ._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const fmtLayer = (h: number) => `${h.toFixed(2)}mm`;

export function presetNames(result: GenerationResult) {
  const { context: ctx } = result;
  const printerName = ctx.printer.orca.printerName[String(ctx.nozzle)] ?? `${ctx.printer.brand} ${ctx.printer.model} ${ctx.nozzle} nozzle`;
  const h = Number(result.settings.find((s) => s.key === 'layer_height')?.value ?? ctx.layerHeight);
  const filament = `${ctx.filamentLabel}${ctx.hardness && !ctx.filamentLabel.includes(ctx.hardness.replace('A', '')) ? ` ${ctx.hardness}` : ''}`;
  return {
    printerName,
    filament: `${filament} @${printerName}`,
    process: `${fmtLayer(h)} ${ctx.objective.label} ${filament} @${printerName}`,
  };
}

/** Liste multi-lignes au format du slicer : ["0,0", "\n0.2,0.4444", …]. */
const toLines = (v: string) => v.split('\n').filter((l) => l.trim() !== '').map((l, i) => (i ? `\n${l.trim()}` : l.trim()));

function settingsEntries(result: GenerationResult, kind: 'filament' | 'process'): [string, string | string[]][] {
  const out: [string, string | string[]][] = [];
  // Les variantes par type de buse (_BRASS, _HS) n'existent que dans certains slicers (Anycubic).
  const variants = result.context.printer.orca.nozzleVariants ?? [];
  const keep = (alias: string) => {
    const m = alias.match(/_([A-Z]+)$/);
    return !m || variants.includes(m[1]);
  };
  for (const s of result.settings.filter((x) => x.kind === kind)) {
    // Texte sur plusieurs lignes : côté filament (G-code, notes), une seule chaîne avec ses retours à la ligne,
    // car chaque élément du tableau correspond à un extrudeur ; côté processus, une ligne par élément.
    const value = s.type === 'lines'
      ? (kind === 'filament' ? String(s.value).split('\n').map((l) => l.trimEnd()).join('\n') : toLines(String(s.value)))
      : formatValue(s);
    out.push([s.key, value]);
    for (const alias of (paramByKey[s.key]?.exportAliases ?? []).filter(keep)) out.push([alias, value]);
  }
  return out;
}

export function exportFilamentPreset(result: GenerationResult): ExportedPreset {
  const { context: ctx } = result;
  const names = presetNames(result);
  const parent = ctx.printer.orca.filamentInherits?.[ctx.material.id] ?? '';
  const json: Record<string, unknown> = {};
  for (const [k, v] of settingsEntries(result, 'filament')) json[k] = Array.isArray(v) ? v : [v];
  // Réglages hors périmètre : exportés à la valeur du profil système, pour que le preset reste complet.
  for (const g of horsPerimetre) {
    for (const h of g.keys) if (!(h.key in json)) json[h.key] = h.plain ? h.value : [h.value];
  }
  Object.assign(json, {
    compatible_printers: [names.printerName],
    filament_settings_id: [names.filament],
    from: 'User',
    inherits: parent,
    is_custom_defined: '0',
    name: names.filament,
    version: ctx.printer.orca.presetVersion,
  });
  return { name: names.filament, fileName: `${safeFileName(names.filament)} - filament.json`, json: sortKeys(json) };
}

export function exportProcessPreset(result: GenerationResult): ExportedPreset {
  const { context: ctx } = result;
  const names = presetNames(result);
  // Même forme que le profil Standard de l'imprimante : liste si le Standard utilise une liste.
  const ref = referenceProcesses[`${ctx.printer.id}@${ctx.nozzle}`]?.values ?? {};
  const json: Record<string, unknown> = Object.fromEntries(
    settingsEntries(result, 'process').map(([k, v]) => [
      k,
      Array.isArray(ref[k]) && !Array.isArray(v) ? [v] : !Array.isArray(ref[k]) && ref[k] !== undefined && Array.isArray(v) ? v.join('') : v,
    ]),
  );
  Object.assign(json, {
    compatible_printers: [names.printerName],
    from: 'User',
    inherits: ctx.printer.orca.processInherits[String(ctx.nozzle)] ?? '',
    is_custom_defined: '0',
    name: names.process,
    print_settings_id: names.process,
    version: ctx.printer.orca.presetVersion,
  });
  return { name: names.process, fileName: `${safeFileName(names.process)} - processus.json`, json: sortKeys(json) };
}

/** Clés triées par ordre alphabétique, comme dans les exports du slicer. */
function sortKeys(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
}

/** Texte JSON indenté de 4 espaces, comme les fichiers exportés par le slicer. */
export const toJsonText = (p: ExportedPreset) => `${JSON.stringify(p.json, null, 4)}\n`;
