/**
 * Fiche imprimable : visible uniquement à l'impression (Imprimer ou enregistrer en PDF).
 */
import type { GenerationResult, Setting, TabId } from '../../engine';
import { formatValue, SOURCE_LABEL } from '../format';

const TABS: TabId[] = ['Filament', 'Qualité', 'Solidité', 'Vitesse', 'Supports', 'Autres'];
const LEVEL = { danger: 'À corriger', attention: 'À surveiller', info: 'Bon à savoir' } as const;

export function PrintSheet({ result, summary }: { result: GenerationResult; summary: string[] }) {
  const group = (tab: TabId) => {
    const out: { name: string; items: Setting[] }[] = [];
    for (const s of result.settings.filter((x) => x.tab === tab)) {
      const last = out[out.length - 1];
      if (last?.name === s.section) last.items.push(s);
      else out.push({ name: s.section, items: [s] });
    }
    return out;
  };
  return (
    <div className="print-sheet" aria-hidden="true">
      <h1>Réglages : {result.context.filamentLabel}</h1>
      {summary.map((l) => <p key={l}>{l}</p>)}
      <p>Plafond de débit : {result.volumetricFormula}.</p>
      {result.warnings.length > 0 && (
        <>
          <h2>Avertissements</h2>
          <ul>{result.warnings.map((w) => <li key={w.id}><strong>{LEVEL[w.level]} : {w.title}.</strong> {w.message}</li>)}</ul>
        </>
      )}
      {TABS.map((tab) => (
        <section key={tab}>
          <h2>{tab}</h2>
          {group(tab).map((sec) => (
            <table key={sec.name}>
              <caption>{sec.name}</caption>
              <tbody>
                {sec.items.map((s) => (
                  <tr key={s.key}>
                    <th>{s.label}</th>
                    <td className="v">{formatValue(s, s.value)}</td>
                    <td className="r">{s.reason} <em>({SOURCE_LABEL[s.source]}, confiance {s.confidence})</em></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </section>
      ))}
    </div>
  );
}
