/**
 * Petit utilitaire pour construire la liste des réglages.
 * Chaque réglage reçoit automatiquement ses métadonnées (onglet, section, libellé FR,
 * unité) depuis le catalogue src/data/slicer-params.json.
 */
import { paramByKey } from '../data';
import type { Confidence, Setting, SettingValue, Source } from './types';

export class SettingsBuilder {
  private map = new Map<string, Setting>();

  set(key: string, value: SettingValue, reason: string, source: Source = 'calcul', confidence: Confidence = 'moyenne'): void {
    const meta = paramByKey[key];
    if (!meta) throw new Error(`Paramètre absent du catalogue : ${key}`);
    if (meta.type === 'enum' && meta.options && !(String(value) in meta.options)) {
      throw new Error(`Valeur « ${value} » invalide pour ${key}`);
    }
    this.map.set(key, {
      key,
      kind: meta.kind,
      tab: meta.tab,
      section: meta.section,
      label: meta.label,
      unit: meta.unit,
      type: meta.type,
      options: meta.options,
      value,
      reason,
      source,
      confidence,
    });
  }

  get(key: string): SettingValue {
    const s = this.map.get(key);
    if (!s) throw new Error(`Réglage pas encore calculé : ${key}`);
    return s.value;
  }

  num(key: string): number {
    return Number(this.get(key));
  }

  /** Réglages dans l'ordre du catalogue (donc dans l'ordre des onglets du slicer). */
  list(): Setting[] {
    const order = Object.keys(paramByKey);
    return [...this.map.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }
}

/** Arrondi à l'entier inférieur : une vitesse plafonnée ne doit jamais dépasser son plafond. */
export const floor = (v: number) => Math.floor(v + 1e-9);
export const round = (v: number, step = 1) => Math.round(v / step) * step;
export const round2 = (v: number) => Math.round(v * 100) / 100;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** Format français d'un nombre (virgule décimale). */
export const fr = (v: number, digits = 2) =>
  Number(v.toFixed(digits)).toLocaleString('fr-FR', { maximumFractionDigits: digits });
