/**
 * Étape 4 : résultat en onglets (comme dans Anycubic Slicer Next), alertes en direct, comparaison.
 */
import { useMemo, useState } from 'react';
import type { GenerationResult, Setting, SettingValue, TabId, Warning } from '../../engine';
import { ComparisonView } from './ComparisonView';
import { SettingRow } from './SettingRow';
import { TempDial } from './Graphics';
import { SpeedGauges } from './SpeedGauges';

const TABS: TabId[] = ['Filament', 'Qualité', 'Solidité', 'Vitesse', 'Supports', 'Autres'];
type View = TabId | 'compare';

const LEVEL_TITLE = { danger: 'À corriger', attention: 'À surveiller', info: 'Bon à savoir' } as const;

export function ResultView({
  result, original, onEdit, onReset, onResetAll, editCount,
}: {
  result: GenerationResult; original: GenerationResult;
  onEdit: (key: string, v: SettingValue) => void; onReset: (key: string) => void; onResetAll: () => void; editCount: number;
}) {
  const [view, setView] = useState<View>('Filament');
  const [highlight, setHighlight] = useState<string | null>(null);
  const { context: ctx, settings, warnings } = result;
  const originalByKey = useMemo(() => Object.fromEntries(original.settings.map((s) => [s.key, s])), [original]);

  const warningsFor = (key: string) => warnings.filter((w) => w.keys?.includes(key));
  const countFor = (tab: TabId) => {
    const keys = new Set(settings.filter((s) => s.tab === tab).map((s) => s.key));
    const ws = warnings.filter((w) => w.keys?.some((k) => keys.has(k)));
    return { danger: ws.filter((w) => w.level === 'danger').length, attention: ws.filter((w) => w.level === 'attention').length };
  };

  const goTo = (w: Warning) => {
    const key = w.keys?.[0];
    if (!key) return;
    const s = settings.find((x) => x.key === key);
    if (!s) return;
    setView(s.tab);
    setHighlight(key);
    requestAnimationFrame(() => document.getElementById(`row-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    window.setTimeout(() => setHighlight(null), 2200);
  };

  const sections = (tab: TabId) => {
    const out: { name: string; items: Setting[] }[] = [];
    for (const s of settings.filter((x) => x.tab === tab)) {
      const last = out[out.length - 1];
      if (last && last.name === s.section) last.items.push(s);
      else out.push({ name: s.section, items: [s] });
    }
    return out;
  };

  const byLevel = (['danger', 'attention', 'info'] as const).map((l) => ({ level: l, items: warnings.filter((w) => w.level === l) })).filter((g) => g.items.length);

  return (
    <div className="result">
      <section className="warnings" aria-label="Avertissements">
        {byLevel.length === 0 && <p className="warnings-ok">Aucun avertissement : réglages cohérents avec le filament et l’imprimante.</p>}
        {byLevel.map((g) => (
          <div key={g.level} className={`wgroup lvl-${g.level}`}>
            <h3>{LEVEL_TITLE[g.level]}</h3>
            <ul>
              {g.items.map((w) => (
                <li key={w.id}>
                  <strong>{w.title}</strong>
                  <span>{w.message}</span>
                  {w.keys?.length ? <button type="button" className="link" onClick={() => goTo(w)}>Voir le réglage</button> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div className="tabs-bar">
        <div className="tabs" role="tablist" aria-label="Onglets du slicer">
          {TABS.map((t) => {
            const c = countFor(t);
            return (
              <button key={t} role="tab" type="button" aria-selected={view === t} className={`tab${view === t ? ' is-on' : ''}`} onClick={() => setView(t)}>
                {t}
                {c.danger > 0 && <span className="badge danger" aria-label={`${c.danger} alerte(s)`}>{c.danger}</span>}
                {!c.danger && c.attention > 0 && <span className="badge attention" aria-label={`${c.attention} point(s) à surveiller`}>{c.attention}</span>}
              </button>
            );
          })}
          <button role="tab" type="button" aria-selected={view === 'compare'} className={`tab tab-compare${view === 'compare' ? ' is-on' : ''}`} onClick={() => setView('compare')}>
            Avant / après
          </button>
        </div>
        {editCount > 0 && (
          <button type="button" className="link" onClick={onResetAll}>{editCount > 1 ? `Rétablir les ${editCount} valeurs modifiées` : 'Rétablir la valeur modifiée'}</button>
        )}
      </div>

      <div className="tab-panel" role="tabpanel">
        {view === 'compare' ? (
          <ComparisonView result={result} />
        ) : (
          <>
            {view === 'Vitesse' && (
              <>
                <SpeedGauges ctx={ctx} settings={settings} />
                <p className="formula"><span>Plafond de débit (paroi intérieure)</span> {result.volumetricFormula}</p>
              </>
            )}
            {view === 'Filament' && (
              <>
                <div className="dials expert-dials">
                  <TempDial label="Buse" value={Number(settings.find((s) => s.key === 'nozzle_temperature')?.value)} range={ctx.nozzleTemp.value} scale={{ min: ctx.nozzleTemp.value.min - 30, max: ctx.nozzleTemp.value.max + 30 }} tone="heat" />
                  <TempDial label="Plateau" value={Number(settings.find((s) => s.key === 'textured_plate_temp')?.value)} range={ctx.bedTemp.value} scale={{ min: 0, max: Math.max(ctx.bedTemp.value.max + 30, 80) }} tone="cool" />
                </div>
                <p className="formula"><span>Plafond de débit (paroi intérieure)</span> {result.volumetricFormula}</p>
              </>
            )}
            {sections(view).map((sec) => (
              <section key={sec.name} className="section">
                <h3 className="section-title">{sec.name}</h3>
                {sec.items.map((s) => (
                  <SettingRow key={s.key} s={s} original={originalByKey[s.key]} warnings={warningsFor(s.key)} highlighted={highlight === s.key}
                    onChange={(v) => onEdit(s.key, v)} onReset={() => onReset(s.key)} />
                ))}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
