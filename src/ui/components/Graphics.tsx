/**
 * Éléments graphiques : cadran de température et silhouettes d'imprimante (dessins génériques).
 */
import type { PrinterData } from '../../engine';

const R = 70;
const L = Math.PI * R; // longueur de l'arc (demi-cercle)

/**
 * Cadran en demi-cercle : arc de fond, plage conseillée en surbrillance, valeur en couleur.
 */
export function TempDial({
  value, range, scale, label, tone,
}: { value: number; range: { min: number; max: number }; scale: { min: number; max: number }; label: string; tone: 'heat' | 'cool' }) {
  const pos = (v: number) => Math.max(0, Math.min(L, ((v - scale.min) / (scale.max - scale.min)) * L));
  const a = pos(range.min);
  const b = pos(range.max);
  const inRange = value >= range.min && value <= range.max;
  return (
    <div className="dial">
      <svg width="170" height="100" viewBox="0 0 170 100" role="img" aria-label={`${label} : ${value} °C, plage ${range.min} à ${range.max} °C`}>
        <path d="M15 90a70 70 0 0 1 140 0" fill="none" stroke="var(--line)" strokeWidth="12" strokeLinecap="round" />
        <path d="M15 90a70 70 0 0 1 140 0" fill="none" stroke="var(--band)" strokeWidth="12" strokeDasharray={`0 ${a} ${b - a} ${L}`} />
        <path d="M15 90a70 70 0 0 1 140 0" fill="none" stroke={inRange ? (tone === 'heat' ? 'var(--heat)' : 'var(--cool)') : 'var(--danger)'}
          strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pos(value)} ${L}`} />
        <text x="85" y="80" textAnchor="middle" className="dial-value">{value} °C</text>
      </svg>
      <span className="dial-label">{label}</span>
      <span className="dial-range">plage {range.min}–{range.max} °C</span>
    </div>
  );
}

/** Silhouette générique : imprimante fermée (caisson) ou ouverte (portique). */
export function PrinterIllustration({ printer, size = 120 }: { printer: Pick<PrinterData, 'enclosure'>; size?: number }) {
  if (printer.enclosure === 'fermee') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true" className="printer-illu">
        <rect x="18" y="14" width="84" height="94" rx="6" stroke="var(--frame)" strokeWidth="2" />
        <path d="M18 30h84" stroke="var(--frame)" strokeWidth="2" />
        <rect x="44" y="40" width="32" height="14" rx="3" stroke="var(--heat)" strokeWidth="2" />
        <path d="M60 54v8M56 62h8l-4 6z" stroke="var(--heat)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M30 92h60" stroke="var(--frame)" strokeWidth="4" strokeLinecap="round" />
        <path d="M48 88c4-6 20-6 24 0" stroke="var(--cool)" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true" className="printer-illu">
      <path d="M22 104V22h76v82" stroke="var(--frame)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M22 40h76" stroke="var(--frame)" strokeWidth="2" />
      <rect x="50" y="34" width="22" height="14" rx="3" stroke="var(--heat)" strokeWidth="2" />
      <path d="M61 48v8M57 56h8l-4 6z" stroke="var(--heat)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 104h92" stroke="var(--frame)" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 96h56" stroke="var(--frame)" strokeWidth="4" strokeLinecap="round" />
      <path d="M50 92c4-6 18-6 22 0" stroke="var(--cool)" strokeWidth="2" />
    </svg>
  );
}
