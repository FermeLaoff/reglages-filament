/**
 * Étape 4 : résultat en onglets (comme dans Anycubic Slicer Next), alertes en direct, comparaison.
 */
import { useMemo, useState } from 'react';
import { horsPerimetre, paramByKey } from '../../data';
import type { GenerationResult, Setting, SettingValue, TabId, Warning } from '../../engine';
import { ComparisonView } from './ComparisonView';
import { SettingRow } from './SettingRow';
import { TempDial } from './Graphics';
import { SpeedGauges } from './SpeedGauges';

const TABS: TabId[] = ['Filament', 'Qualité', 'Solidité', 'Vitesse', 'Supports', 'Multi-matériaux', 'Autres'];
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
  const [query, setQuery] = useState('');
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

  const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matches = (x: Setting) => !q || `${x.label} ${x.key} ${x.section}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
  const sections = (tab: TabId | null) => {
    const out: { name: string; items: Setting[] }[] = [];
    for (const s of settings.filter((x) => (tab === null || x.tab === tab) && matches(x))) {
      const last = out[out.length - 1];
      const name = tab === null ? `${s.tab} › ${s.section}` : s.section;
      if (last && last.name === name) last.items.push(s);
      else out.push({ name, items: [s] });
    }
    return out;
  };

  /** Un groupe du slicer : règles visibles, défauts justifiés repliés (sauf alerte ou recherche). */
  const renderSection = (sec: { name: string; items: Setting[] }, open: boolean) => {
    const row = (s: Setting) => (
      <SettingRow key={s.key} s={s} original={originalByKey[s.key]} warnings={warningsFor(s.key)} highlighted={highlight === s.key}
        onChange={(v) => onEdit(s.key, v)} onReset={() => onReset(s.key)} />
    );
    const rules = sec.items.filter((s) => s.basis === 'regle' || s.source === 'manuel');
    const defaults = sec.items.filter((s) => s.basis === 'defaut' && s.source !== 'manuel');
    const forceOpen = open || defaults.some((s) => warningsFor(s.key).length > 0 || highlight === s.key);
    return (
      <section key={sec.name} className="section">
        <h3 className="section-title">{sec.name}</h3>
        {rules.map(row)}
        {defaults.length > 0 && (
          forceOpen ? defaults.map(row) : (
            <details className="defaults">
              <summary>{defaults.length} réglage{defaults.length > 1 ? 's' : ''} par défaut justifié{defaults.length > 1 ? 's' : ''}</summary>
              {defaults.map(row)}
            </details>
          )
        )}
      </section>
    );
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
                  {w.fix?.length ? (
                    <button type="button" className="fix" onClick={() => w.fix!.forEach((f) => onEdit(f.key, f.value))}>
                      Appliquer la correction
                    </button>
                  ) : null}
                  {w.keys?.length ? <button type="button" className="link" onClick={() => goTo(w)}>Voir le réglage</button> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div className="tabs-bar">
        <div className="tabs" role="tablist" aria-label="Onglets du slicer">
          {TABS.filter((t) => settings.some((x) => x.tab === t)).map((t) => {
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

      <div className="search-bar">
        <input type="search" placeholder="Chercher un réglage par nom ou par clé (ex. couture, seam_gap)" aria-label="Chercher un réglage"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        {q && <span className="muted small">{settings.filter(matches).length} résultat(s) dans tous les onglets</span>}
      </div>
      <div className="tab-panel" role="tabpanel">
        {q ? (
          sections(null).map((sec) => renderSection(sec, true))
        ) : view === 'compare' ? (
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
            {sections(view).map((sec) => renderSection(sec, false))}
          </>
        )}
      </div>
      <HorsPerimetre />
    </div>
  );
}

/** Encadré « Hors périmètre » : réglages sans effet avec les imprimantes gérées, et pourquoi. */
function HorsPerimetre() {
  const count = horsPerimetre.reduce((n, g) => n + g.keys.length, 0);
  return (
    <details className="hors-perimetre">
      <summary>Hors périmètre : {count} réglages sans effet ici, et pourquoi</summary>
      <p>Ces réglages ne s’appliquent ni à l’ACE Pro ni aux imprimantes gérées par l’outil. Ils sont tout de même exportés avec la valeur du profil système, pour que le preset reste complet.</p>
      {horsPerimetre.map((g) => (
        <section key={g.id}>
          <h4>{g.title}</h4>
          <p>{g.reason}</p>
          {g.keys.length > 0 && (
            <ul>{g.keys.map((h) => <li key={h.key}><span>{paramByKey[h.key]?.label ?? h.key}</span> <code>{h.key}</code></li>)}</ul>
          )}
        </section>
      ))}
    </details>
  );
}
