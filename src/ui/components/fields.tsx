import { useId, type ReactNode } from 'react';

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function Segmented<T extends string | number>({
  label, value, options, onChange, hint,
}: { label: string; value: T; options: { value: T; label: string; detail?: string }[]; onChange: (v: T) => void; hint?: ReactNode }) {
  const name = useId();
  return (
    <fieldset className="field segmented-field">
      <legend className="field-label">{label}</legend>
      <div className="segmented" role="radiogroup">
        {options.map((o) => (
          <label key={String(o.value)} className={`seg${o.value === value ? ' is-on' : ''}`}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="seg-label">{o.label}</span>
            {o.detail && <span className="seg-detail">{o.detail}</span>}
          </label>
        ))}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange, detail }: { label: string; checked: boolean; onChange: (v: boolean) => void; detail?: ReactNode }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
      <span className="toggle-text">
        <span className="toggle-label">{label}</span>
        {detail && <span className="toggle-detail">{detail}</span>}
      </span>
    </label>
  );
}

export function RangeInput({
  label, unit, min, max, onMin, onMax, placeholder, hint, error,
}: {
  label: string; unit: string; min: string; max: string;
  onMin: (v: string) => void; onMax: (v: string) => void;
  placeholder?: { min: number; max: number }; hint?: ReactNode; error?: string;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="range-input">
        <input id={id} inputMode="decimal" aria-label={`${label} minimum`} value={min} placeholder={placeholder ? String(placeholder.min) : 'min'} onChange={(e) => onMin(e.target.value)} />
        <span className="range-sep" aria-hidden="true">à</span>
        <input inputMode="decimal" aria-label={`${label} maximum`} value={max} placeholder={placeholder ? String(placeholder.max) : 'max'} onChange={(e) => onMax(e.target.value)} />
        <span className="unit">{unit}</span>
      </div>
    </Field>
  );
}
