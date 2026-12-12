import type { Confidence, Setting, SettingValue, Source } from '../engine';

export const SOURCE_LABEL: Record<Source, string> = {
  fabricant: 'Fabricant',
  base: 'Base générique',
  calcul: 'Calculé',
  reference: 'Profil Anycubic',
  estimation: 'Estimation',
  machine: 'Machine',
  manuel: 'Modifié',
};

export const SOURCE_HELP: Record<Source, string> = {
  fabricant: 'Donnée du fabricant (étiquette ou fiche technique)',
  base: 'Valeur générique de la matière, issue de la base intégrée',
  calcul: 'Calculé par une règle à partir des autres données',
  reference: 'Repris du profil système Anycubic (Standard)',
  estimation: 'Valeur par défaut raisonnable, sans donnée fiable : à vérifier',
  machine: 'Caractéristique de l’imprimante',
  manuel: 'Valeur modifiée à la main',
};

export const CONFIDENCE_LEVEL: Record<Confidence, number> = { haute: 3, moyenne: 2, faible: 1 };

export const frNum = (v: number, digits = 3) => v.toLocaleString('fr-FR', { maximumFractionDigits: digits });

export function formatValue(s: Pick<Setting, 'type' | 'options' | 'unit'>, v: SettingValue | undefined): string {
  if (v === undefined || v === '') return '—';
  if (v === 'nil') return 'Valeur de l’imprimante';
  if (s.type === 'bool') return v === true || v === 1 || v === '1' ? 'Oui' : 'Non';
  if (s.type === 'enum') return s.options?.[String(v)] ?? String(v);
  if (typeof v === 'number') return `${frNum(v)}${s.unit ? (s.unit === '%' ? ' %' : ` ${s.unit}`) : ''}`;
  return String(v);
}
