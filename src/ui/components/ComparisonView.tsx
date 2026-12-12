import { useState } from 'react';
import { compareWithReference, toNumber, type GenerationResult } from '../../engine';
import { formatValue } from '../format';
import { SpeedGauges } from './SpeedGauges';

export function ComparisonView({ result }: { result: GenerationResult }) {
  const [onlyDiff, setOnlyDiff] = useState(true);
  const cmp = compareWithReference(result);
  if (!cmp) {
    return <p className="empty">Aucun processus Standard de référence pour cette imprimante et cette buse. Ajoutez-le dans <code>src/data/reference/</code>.</p>;
  }
  const reference = Object.fromEntries(cmp.rows.map((r) => [r.setting.key, toNumber(r.reference)]));
  const rows = cmp.rows.filter((r) => !onlyDiff || r.changed || r.problems.length);
  const changed = cmp.rows.filter((r) => r.changed).length;

  return (
    <div className="compare">
      <div className="compare-intro">
        <p className="compare-count">
          <strong>{cmp.problemCount}</strong>
          <span>réglage{cmp.problemCount > 1 ? 's' : ''} du processus « {cmp.referenceName} » pose{cmp.problemCount > 1 ? 'nt' : ''} problème avec {result.context.filamentLabel}.</span>
        </p>
        <p className="note">
          C’est ce qui arrive quand on choisit le bon profil filament mais qu’on garde le processus Standard, réglé pour du PLA rapide.
          Le preset généré modifie {changed} réglages du Standard.
        </p>
      </div>

      <h3 className="subhead">Vitesses : Standard et preset généré</h3>
      <SpeedGauges ctx={result.context} settings={result.settings} reference={reference} />

      <div className="compare-head">
        <h3 className="subhead">Réglage par réglage</h3>
        <label className="mini-toggle">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
          <span>Différences seulement</span>
        </label>
      </div>
      <div className="compare-table" role="table" aria-label="Comparaison avec le processus Standard">
        <div className="ct-row ct-head" role="row">
          <span role="columnheader">Réglage</span>
          <span role="columnheader">Standard</span>
          <span role="columnheader">Généré</span>
        </div>
        {rows.map(({ setting: s, reference: ref, changed: ch, problems }) => (
          <div key={s.key} role="row" className={`ct-row${problems.length ? ' is-problem' : ch ? ' is-changed' : ''}`}>
            <span role="cell" className="ct-name">
              <span className="ct-tab">{s.tab} › {s.section}</span>
              {s.label}
              {problems.length > 0 && <span className="ct-problem">{problems.map((p) => p.title.replace('Standard : ', '')).join(' ; ')}</span>}
            </span>
            <span role="cell" className="ct-ref">{formatValue(s, ref as never)}</span>
            <span role="cell" className="ct-gen">{formatValue(s, s.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
