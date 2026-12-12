/**
 * Débit volumique.
 *
 * Débit (mm³/s) = vitesse (mm/s) × hauteur de couche (mm) × largeur de ligne (mm)
 * Donc la vitesse maximale autorisée par le débit volumique max du filament est :
 *
 *     v_max = débit_max / (hauteur de couche × largeur de ligne)
 *
 * On utilise la section rectangulaire h × w, légèrement plus grande que la section réelle
 * calculée par OrcaSlicer (w − h·(1 − π/4))·h : le plafond obtenu est donc un peu prudent.
 */
import { fr } from './builder';

export function flow(speed: number, layerHeight: number, lineWidth: number): number {
  return speed * layerHeight * lineWidth;
}

export function volumetricSpeedCap(maxVolumetric: number, layerHeight: number, lineWidth: number): number {
  return maxVolumetric / (layerHeight * lineWidth);
}

export function volumetricFormula(maxVolumetric: number, layerHeight: number, lineWidth: number): string {
  const cap = volumetricSpeedCap(maxVolumetric, layerHeight, lineWidth);
  return `v max = débit max ÷ (hauteur de couche × largeur de ligne) = ${fr(maxVolumetric, 1)} ÷ (${fr(layerHeight)} × ${fr(lineWidth)}) ≈ ${fr(cap, 1)} mm/s`;
}
