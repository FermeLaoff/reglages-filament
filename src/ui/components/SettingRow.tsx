import { useEffect, useState } from 'react';
import { paramByKey } from '../../data';
import type { Setting, SettingValue, Warning } from '../../engine';
import { CONFIDENCE_LEVEL, formatValue, SOURCE_HELP, SOURCE_LABEL } from '../format';

export function SourceChip({ s }: { s: Pick<Setting, 'source' | 'confidence'> }) {
  const level = CONFIDENCE_LEVEL[s.confidence];
  return (
    <span className={`chip chip-${s.source}`} title={`${SOURCE_HELP[s.source]} — confiance ${s.confidence}`}>
      {SOURCE_LABEL[s.source]}
      <span className="pips" aria-label={`confiance ${s.confidence}`}>
        {[1, 2, 3].map((i) => <span key={i} className={i <= level ? 'pip on' : 'pip'} />)}
      </span>
    </span>
  );
}

export function BasisBadge({ s }: { s: Pick<Setting, 'basis' | 'source'> }) {
  if (s.source === 'manuel') return <span className="badge-basis b-manuel" title="Valeur modifiée à la main">Modifié manuellement</span>;
  return s.basis === 'regle'
    ? <span className="badge-basis b-regle" title="Calculé par une règle selon la matière, l’objectif et l’imprimante">Règle</span>
    : <span className="badge-basis b-defaut" title="Valeur du profil d’origine, conservée pour la raison indiquée">Défaut justifié</span>;
}

function ValueInput({ s, onChange }: { s: Setting; onChange: (v: SettingValue) => void }) {
  const [text, setText] = useState(String(s.value));
  useEffect(() => setText(String(s.value)), [s.value]);
  const id = `in-${s.key}`;

  // Réglage non forcé (« nil ») : on l'affiche comme la case décochée du slicer.
  if (s.value === 'nil') {
    const fallback = paramByKey[s.key]?.slicerDefault;
    const start: SettingValue = s.type === 'bool' ? fallback === '1'
      : s.type === 'enum' ? String(Object.keys(s.options ?? {})[0] ?? '')
      : s.type === 'percent' ? parseFloat(String(fallback ?? '0')) || 0
      : s.type === 'number' ? Number(fallback ?? 0) || 0 : String(fallback ?? '');
    return (
      <span className="printer-value">
        <span>Valeur de l’imprimante</span>
        <button id={id} type="button" className="link" onClick={() => onChange(start)}>Forcer</button>
      </span>
    );
  }

  if (s.type === 'bool') {
    return (
      <label className="mini-toggle">
        <input id={id} type="checkbox" checked={s.value === true} onChange={(e) => onChange(e.target.checked)} />
        <span>{s.value ? 'Oui' : 'Non'}</span>
      </label>
    );
  }
  if (s.type === 'enum' && s.options) {
    return (
      <select id={id} value={String(s.value)} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(s.options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    );
  }
  if (s.type === 'text') {
    return <input id={id} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value); }} />;
  }
  if (s.type === 'lines') {
    return <textarea id={id} rows={Math.min(6, Math.max(2, text.split('\n').length))} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value); }} />;
  }
  if (s.type === 'floatOrPercent') {
    // Valeur en mm (ou mm/s) ou en pourcentage : « 0,42 » ou « 80% »
    return (
      <span className="with-unit">
        <input id={id} inputMode="decimal" value={text}
          onChange={(e) => {
            const t = e.target.value;
            setText(t);
            if (/^\s*-?[\d.,]+\s*%\s*$/.test(t)) onChange(`${parseFloat(t.replace(',', '.'))}%`);
            else {
              const n = parseFloat(t.replace(',', '.'));
              if (Number.isFinite(n)) onChange(n);
            }
          }}
          onBlur={() => setText(String(s.value))} />
        {s.unit && <span className="unit">{s.unit}</span>}
      </span>
    );
  }
  return (
    <span className="with-unit">
      <input id={id} inputMode="decimal" value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value.replace(',', '.'));
          if (Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setText(String(s.value))} />
      {s.unit && <span className="unit">{s.unit}</span>}
    </span>
  );
}

export function SettingRow({
  s, original, warnings, highlighted, onChange, onReset,
}: {
  s: Setting; original?: Setting; warnings: Warning[]; highlighted: boolean;
  onChange: (v: SettingValue) => void; onReset: () => void;
}) {
  const level = warnings.some((w) => w.level === 'danger') ? 'danger' : warnings.some((w) => w.level === 'attention') ? 'attention' : warnings.length ? 'info' : '';
  const edited = s.source === 'manuel';
  return (
    <div id={`row-${s.key}`} className={`row${level ? ` row-${level}` : ''}${highlighted ? ' is-highlighted' : ''}`}>
      <div className="row-main">
        <label className="row-label" htmlFor={`in-${s.key}`}>
          {s.label}
          {s.beta && <span className="beta">beta</span>}
        </label>
        <code className="row-key">{s.key}</code>
        <p className="row-reason">{original && edited ? original.reason : s.reason}</p>
        {warnings.map((w) => {
          const fix = w.fix?.find((f) => f.key === s.key);
          return (
            <p key={w.id} className={`row-warning lvl-${w.level}`}>
              {w.message}
              {fix && <> <button type="button" className="fix" onClick={() => onChange(fix.value)}>Corriger</button></>}
            </p>
          );
        })}
      </div>
      <div className="row-value">
        <ValueInput s={s} onChange={onChange} />
        <div className="row-meta">
          <BasisBadge s={s} />
          <SourceChip s={s} />
          {edited && original && (
            <button type="button" className="link" onClick={onReset} title={`Valeur générée : ${formatValue(original, original.value)}`}>
              Rétablir {formatValue(original, original.value)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
