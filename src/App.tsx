import { useEffect, useMemo, useState } from 'react';
import { getObjective, getPrinter } from './data';
import { applyEdit, generate, type GenerationResult, type SettingValue } from './engine';
import { ExportPanel } from './ui/components/ExportPanel';
import { PrintSheet } from './ui/components/PrintSheet';
import { ResultView } from './ui/components/ResultView';
import { FilamentStep, ObjectiveStep, PrinterStep } from './ui/components/Steps';
import { defaultForm, toInput, validateForm, type FormState } from './ui/form';
import { SimpleFlow } from './ui/simple/SimpleFlow';
import { loadLastForm, loadMode, loadPresets, saveLastForm, saveMode, savePresets, type Mode, type SavedPreset } from './ui/storage';

const NOZZLE_LABEL = { laiton: 'laiton', inox: 'inox', acier_trempe: 'acier trempé' } as const;
const STEPS = ['Imprimante', 'Filament', 'Objectif', 'Résultat'] as const;

export default function App() {
  const [form, setForm] = useState<FormState>(() => ({ ...defaultForm(), ...(loadLastForm() ?? {}) }));
  const [step, setStep] = useState(0);
  const [edits, setEdits] = useState<Record<string, SettingValue>>({});
  const [presets, setPresets] = useState<SavedPreset[]>(() => loadPresets());
  const [showPresets, setShowPresets] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [mode, setModeState] = useState<Mode>(() => loadMode());
  const setMode = (m: Mode) => { setModeState(m); saveMode(m); };

  const errors = validateForm(form);
  const set = (p: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...p }));
    setEdits({}); // les entrées changent : on repart des valeurs générées
  };
  useEffect(() => { saveLastForm(form); }, [form]);

  const generated = useMemo<GenerationResult | null>(() => {
    if (errors.length) return null;
    try { return generate(toInput(form)); } catch { return null; }
  }, [form, errors.length]);
  const result = useMemo(() => {
    if (!generated) return null;
    return Object.entries(edits).reduce((r, [k, v]) => applyEdit(r, k, v), generated);
  }, [generated, edits]);

  const printer = getPrinter(form.printerId);
  const label = generated?.context.filamentLabel ?? (form.brand || 'Filament');
  const dangerCount = result?.warnings.filter((w) => w.level === 'danger').length ?? 0;

  const summary = [
    `${printer.brand} ${printer.model}, buse ${String(form.nozzleDiameter).replace('.', ',')} mm ${NOZZLE_LABEL[form.nozzleMaterial]}`,
    `${label}${generated?.context.hardness ? ` (${generated.context.hardness})` : ''}`,
    `${getObjective(form.objective).label}, couches de ${String(form.layerHeight).replace('.', ',')} mm`,
  ];

  const savePreset = () => {
    const name = presetName.trim() || `${label} – ${getObjective(form.objective).label} ${String(form.layerHeight).replace('.', ',')}`;
    const list = [{ id: crypto.randomUUID(), name, savedAt: new Date().toISOString(), form, edits }, ...presets];
    const ok = savePresets(list);
    setPresets(list);
    setPresetName('');
    setSavedMsg(ok ? `« ${name} » enregistré dans ce navigateur.` : 'Enregistrement impossible : le stockage du navigateur est bloqué.');
    window.setTimeout(() => setSavedMsg(''), 3500);
  };
  const loadPreset = (p: SavedPreset) => {
    setForm({ ...defaultForm(), ...p.form });
    setEdits(p.edits);
    setStep(3);
    setMode('expert');
    setShowPresets(false);
  };
  const deletePreset = (id: string) => {
    const list = presets.filter((p) => p.id !== id);
    savePresets(list);
    setPresets(list);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true"><rect x="3" y="2" width="24" height="26" rx="3" stroke="var(--frame)" strokeWidth="2" /><path d="M11 10h8v4h-8zM15 14v4" stroke="var(--heat)" strokeWidth="2" /><path d="M8 23h14" stroke="var(--cool)" strokeWidth="2" strokeLinecap="round" /></svg>
          <div>
            <h1>Réglages filament</h1>
            <p>Des presets adaptés à votre imprimante et à votre filament</p>
          </div>
        </div>
        <div className="topbar-actions">
        <div className="mode-switch" role="radiogroup" aria-label="Mode">
          <button type="button" role="radio" aria-checked={mode === 'simple'} className={mode === 'simple' ? 'is-on' : ''} onClick={() => setMode('simple')}>Simple</button>
          <button type="button" role="radio" aria-checked={mode === 'expert'} className={mode === 'expert' ? 'is-on' : ''} onClick={() => setMode('expert')}>Expert</button>
        </div>
        <button type="button" className="btn ghost" onClick={() => setShowPresets((v) => !v)} aria-expanded={showPresets}>
          Mes presets{presets.length ? ` (${presets.length})` : ''}
        </button>
        </div>
      </header>

      {showPresets && (
        <section className="presets" aria-label="Presets enregistrés">
          {presets.length === 0 ? (
            <p className="empty">Aucun preset enregistré. Générez des réglages puis utilisez « Enregistrer » à l’étape Résultat.</p>
          ) : (
            <ul>
              {presets.map((p) => (
                <li key={p.id}>
                  <button type="button" className="preset-open" onClick={() => loadPreset(p)}>
                    <strong>{p.name}</strong>
                    <span>Enregistré le {new Date(p.savedAt).toLocaleDateString('fr-FR')}{Object.keys(p.edits).length ? `, ${Object.keys(p.edits).length} valeur(s) modifiée(s)` : ''}</span>
                  </button>
                  <button type="button" className="link danger" onClick={() => deletePreset(p.id)} aria-label={`Supprimer ${p.name}`}>Supprimer</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {mode === 'simple' && (
        <>
          {savedMsg && <p className="toast simple-toast" role="status">{savedMsg}</p>}
          <SimpleFlow form={form} set={set} errors={errors} result={result}
            onExpert={() => { setMode('expert'); setStep(3); }} onSave={savePreset} />
        </>
      )}
      {mode === 'expert' && <div className="layout">
        <nav className="stepper" aria-label="Étapes">
          <ol>
            {STEPS.map((s, i) => (
              <li key={s}>
                <button type="button" className={`step-link${step === i ? ' is-on' : ''}${i < step ? ' is-done' : ''}`}
                  aria-current={step === i ? 'step' : undefined}
                  disabled={i === 3 && !generated}
                  onClick={() => setStep(i)}>
                  <span className="step-num">{i + 1}</span>
                  <span className="step-text">
                    <span className="step-name">{s}</span>
                    {i < 3 && <span className="step-sum">{summary[i]}</span>}
                    {i === 3 && result && <span className={`step-sum${dangerCount ? ' bad' : ''}`}>{dangerCount ? `${dangerCount} alerte${dangerCount > 1 ? 's' : ''} à corriger` : `${result.settings.length} réglages, aucune alerte rouge`}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main className="main">
          {step < 3 ? (
            <>
              <h2 className="step-title">{STEPS[step]}</h2>
              {step === 0 && <PrinterStep form={form} set={set} />}
              {step === 1 && <FilamentStep form={form} set={set} errors={errors} />}
              {step === 2 && <ObjectiveStep form={form} set={set} />}
              <div className="step-nav">
                {step > 0 && <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Retour</button>}
                <button type="button" className="btn primary" disabled={step === 2 && !generated} onClick={() => setStep(step + 1)}>
                  {step === 2 ? 'Générer les réglages' : 'Continuer'}
                </button>
              </div>
              {step === 2 && errors.length > 0 && <p className="field-error">Corrigez l’étape Filament : {errors[0].message}</p>}
            </>
          ) : result && generated ? (
            <>
              <div className="result-head">
                <div>
                  <h2 className="step-title">{label}</h2>
                  <p className="result-sub">{summary[0]}. {summary[2]}.</p>
                </div>
                <div className="save">
                  <input aria-label="Nom du preset" placeholder="Nom du preset" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
                  <button type="button" className="btn primary" onClick={savePreset}>Enregistrer</button>
                </div>
              </div>
              {savedMsg && <p className="toast" role="status">{savedMsg}</p>}
              <ExportPanel result={result} />
              <PrintSheet result={result} summary={summary.map((l) => `${l}.`)} />
              <ResultView result={result} original={generated} editCount={Object.keys(edits).length}
                onEdit={(k, v) => setEdits((e) => ({ ...e, [k]: v }))}
                onReset={(k) => setEdits((e) => { const n = { ...e }; delete n[k]; return n; })}
                onResetAll={() => setEdits({})} />
            </>
          ) : (
            <p className="empty">Complétez l’étape Filament pour générer les réglages.</p>
          )}
        </main>
      </div>}
      <footer className="footer">
        <p>Réglages de départ, à affiner par calibration. Vérifiez toujours les alertes avant d’imprimer. Outil fourni sans garantie.</p>
        <p>
          Logiciel libre sous licence AGPL-3.0 : <a href="https://github.com/FermeLaoff/reglages-filament">code source</a>.
          Données d’imprimantes issues des profils OrcaSlicer et Anycubic Slicer Next (AGPL-3.0).
        </p>
      </footer>
    </div>
  );
}
