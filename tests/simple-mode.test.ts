/**
 * Textes du mode débutant.
 */
import { describe, expect, it } from 'vitest';
import { generate } from '../src/engine';
import { beforePrinting, filamentMatches, headline, keySettings, plainWarning, QUALITY_OPTIONS } from '../src/ui/simple/plain';
import { filaments } from '../src/data';
import { kobraS1, tpu95Input } from './helpers';

describe('mode débutant', () => {
  const r = generate(tpu95Input({ printer: kobraS1({ hasMultiMaterial: true }) }));

  it('6 réglages clés, avec les valeurs du preset', () => {
    const k = keySettings(r);
    expect(k).toHaveLength(6);
    expect(k.find((x) => x.title === 'Température de la buse')?.value).toBe('220 °C');
    expect(k.find((x) => x.title === 'Vitesse')?.value).toBe('25 à 35 mm/s');
    expect(k.find((x) => x.title === 'Vitesse')?.text).toContain('40 mm/s');
  });

  it('phrase de comparaison : la pire vitesse du Standard face au max du filament', () => {
    const h = headline(r)!;
    expect(h.problems).toBeGreaterThanOrEqual(10);
    expect(h.text).toContain('300 mm/s');
    expect(h.text).toContain('40 mm/s au maximum');
  });

  it('check-list avant impression : ACE Pro en premier, sans les alertes de réglages', () => {
    const todo = beforePrinting(r);
    expect(todo[0].id).toBe('tpu-multimateriaux');
    expect(todo.every((w) => !w.keys?.length)).toBe(true);
  });

  it('reformule l’avertissement « données génériques »', () => {
    const w = plainWarning({ id: 'donnees-generiques', level: 'info', title: 'x', message: 'y' });
    expect(w.title).toBe('Réglages prudents');
  });

  it('les hauteurs de couche proposées sont dans les limites de la Kobra S1', () => {
    for (const q of QUALITY_OPTIONS) {
      expect(q.value).toBeGreaterThanOrEqual(0.08);
      expect(q.value).toBeLessThanOrEqual(0.28);
    }
  });

  it('recherche de filament insensible aux accents et à la casse', () => {
    expect(filamentMatches(filaments, 'polymaker tpu').map((f) => f.id)).toContain('polymaker-polyflex-tpu95');
    expect(filamentMatches(filaments, 'GÉNÉRIQUE petg').map((f) => f.id)).toEqual(['generic-petg']);
  });
});
