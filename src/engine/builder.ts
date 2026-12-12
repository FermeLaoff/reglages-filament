/**
 * Petit utilitaire pour construire la liste des réglages.
 * Chaque réglage reçoit automatiquement ses métadonnées (onglet, section, libellé FR,
 * unité) depuis le catalogue src/data/slicer-params.json.
 */
import { paramByKey } from '../data';
import type { Confidence, Setting, SettingValue, Source } from './types';

export class SettingsBuilder {
  private map = new Map<string, Setting>();

  /** Valeur générée par une règle (matière, objectif, imprimante). */
  set(key: string, value: SettingValue, reason: string, source: Source = 'calcul', confidence: Confidence = 'moyenne'): void {
    this.put(key, value, reason, source, confidence, 'regle');
  }

  /**
   * Valeur par défaut justifiée : reprise du profil d'origine (ou du slicer), avec une phrase qui dit
   * pourquoi elle convient à cette matière et à cet objectif. Jamais « valeur par défaut » sans raison.
   */
  def(key: string, value: SettingValue, justification: string, confidence: Confidence = 'haute'): void {
    this.put(key, value, justification, 'reference', confidence, 'defaut');
  }

  /** Ajoute une phrase à la justification d'un réglage déjà posé. */
  note(key: string, text: string): void {
    const s = this.map.get(key);
    if (s) this.map.set(key, { ...s, reason: `${s.reason} ${text}` });
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  private put(key: string, value: SettingValue, reason: string, source: Source, confidence: Confidence, basis: 'regle' | 'defaut'): void {
    const meta = paramByKey[key];
    if (!meta) throw new Error(`Paramètre absent du catalogue : ${key}`);
    if (meta.type === 'enum' && meta.options && value !== 'nil' && !(String(value) in meta.options)) {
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
      basis,
      ...(meta.beta ? { beta: true } : {}),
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
