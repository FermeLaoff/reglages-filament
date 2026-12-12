import { useEffect, useState } from 'react';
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

function ValueInput({ s, onChange }: { s: Setting; onChange: (v: SettingValue) => void }) {
  const [text, setText] = useState(String(s.value));
  useEffect(() => setText(String(s.value)), [s.value]);
  const id = `in-${s.key}`;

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
        <label className="row-label" htmlFor={`in-${s.key}`}>{s.label}</label>
        <p className="row-reason">{original && edited ? original.reason : s.reason}</p>
        {warnings.map((w) => <p key={w.id} className={`row-warning lvl-${w.level}`}>{w.message}</p>)}
      </div>
      <div className="row-value">
        <ValueInput s={s} onChange={onChange} />
        <div className="row-meta">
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
