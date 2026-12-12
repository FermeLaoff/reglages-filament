/**
 * Téléchargements et presse-papiers (navigateur).
 */
import type { GenerationResult } from '../engine';
import { exportFilamentPreset, exportProcessPreset, toJsonText, type ExportedPreset } from '../export/orca';

export function download(fileName: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadPreset = (p: ExportedPreset) => download(p.fileName, toJsonText(p), 'application/json');

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Repli pour les pages ouvertes en file:// où l'API presse-papiers peut être refusée
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}


export function downloadBoth(result: GenerationResult) {
  downloadPreset(exportFilamentPreset(result));
  window.setTimeout(() => downloadPreset(exportProcessPreset(result)), 400);
}
