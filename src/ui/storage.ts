/**
 * Sauvegarde locale (navigateur). Rien ne quitte l'ordinateur.
 */
import type { SettingValue } from '../engine';
import type { FormState } from './form';

export interface SavedPreset {
  id: string;
  name: string;
  savedAt: string;
  form: FormState;
  edits: Record<string, SettingValue>;
}

const KEY_FORM = 'preset-filament.form.v1';
const KEY_PRESETS = 'preset-filament.presets.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadLastForm = (): Partial<FormState> | null => read<Partial<FormState> | null>(KEY_FORM, null);
export const saveLastForm = (f: FormState) => write(KEY_FORM, f);
export const loadPresets = (): SavedPreset[] => read<SavedPreset[]>(KEY_PRESETS, []);
export const savePresets = (list: SavedPreset[]) => write(KEY_PRESETS, list);

const KEY_MODE = 'preset-filament.mode.v1';
export type Mode = 'simple' | 'expert';
export const loadMode = (): Mode => read<Mode>(KEY_MODE, 'simple');
export const saveMode = (m: Mode) => write(KEY_MODE, m);
