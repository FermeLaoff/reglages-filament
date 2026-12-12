/**
 * Export : presets .json pour Anycubic Slicer Next, fiche Markdown, impression PDF, résumé à copier.
 */
import { useState } from 'react';
import type { GenerationResult } from '../../engine';
import { toMarkdown, toSummary } from '../../export/markdown';
import { exportFilamentPreset, exportProcessPreset, safeFileName } from '../../export/orca';
import { copyText, download, downloadBoth, downloadPreset } from '../download';

export function ExportPanel({ result }: { result: GenerationResult }) {
  const [msg, setMsg] = useState('');
  const [help, setHelp] = useState(false);
  const fil = exportFilamentPreset(result);
  const proc = exportProcessPreset(result);
  const dangers = result.warnings.filter((w) => w.level === 'danger' && w.keys?.length).length;
  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 3000);
  };

  return (
    <section className="export" aria-label="Exporter">
      <div className="export-files">
        <div className="export-file">
          <span className="export-kind">Preset filament</span>
          <span className="export-name">{fil.name}</span>
          <button type="button" className="btn ghost" onClick={() => downloadPreset(fil)}>Télécharger</button>
        </div>
        <div className="export-file">
          <span className="export-kind">Preset processus</span>
          <span className="export-name">{proc.name}</span>
          <button type="button" className="btn ghost" onClick={() => downloadPreset(proc)}>Télécharger</button>
        </div>
        <button type="button" className="btn primary export-both" onClick={() => downloadBoth(result)}>
          Télécharger les deux presets
        </button>
      </div>
      {dangers > 0 && <p className="export-warn">Attention : {dangers} réglage{dangers > 1 ? 's' : ''} en alerte rouge. Ils seront exportés tels quels.</p>}
      <div className="export-more">
        <button type="button" className="link" onClick={() => download(`${safeFileName(`Fiche ${result.context.filamentLabel}`)}.md`, toMarkdown(result), 'text/markdown')}>Fiche Markdown</button>
        <button type="button" className="link" onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
        <button type="button" className="link" onClick={async () => flash((await copyText(toSummary(result))) ? 'Résumé copié dans le presse-papiers.' : 'Copie impossible : le navigateur a refusé l’accès au presse-papiers.')}>Copier le résumé</button>
        <button type="button" className="link" aria-expanded={help} onClick={() => setHelp((v) => !v)}>Comment importer dans le slicer</button>
      </div>
      {msg && <p className="toast" role="status">{msg}</p>}
      {help && (
        <ol className="export-help">
          <li>Téléchargez les deux presets.</li>
          <li>Dans {result.context.printer.orca.slicer ?? 'le slicer'} : menu <strong>Fichier, Importer, Importer des Configs</strong>, puis sélectionnez les deux fichiers .json.</li>
          <li>Choisissez l’imprimante <strong>{result.context.printer.orca.printerName[String(result.context.nozzle)]}</strong>.</li>
          <li>Sélectionnez le filament « {fil.name} » <strong>et</strong> le processus « {proc.name} » (rubrique des presets utilisateur). Garder le processus Standard annulerait tout l’intérêt.</li>
          <li>Si un preset du même nom existe déjà, le slicer propose de le remplacer.</li>
        </ol>
      )}
    </section>
  );
}
