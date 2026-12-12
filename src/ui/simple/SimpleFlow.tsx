/**
 * Mode débutant : trois questions, puis deux fichiers à importer et une check-list.
 */
import { useState } from 'react';
import { filaments, getPrinter, materials, objectives, printers } from '../../data';
import { compareWithReference, toNumber, type GenerationResult, type MaterialId } from '../../engine';
import { PrinterIllustration, TempDial } from '../components/Graphics';
import { SpeedGauges } from '../components/SpeedGauges';
import { downloadBoth } from '../download';
import { emptyManufacturer, printerDefaults, type FormError, type FormState } from '../form';
import { beforePrinting, filamentMatches, headline, keySettings, MATERIAL_PLAIN, QUALITY_OPTIONS } from './plain';

type Patch = (p: Partial<FormState>) => void;
const MATERIAL_ORDER = Object.keys(MATERIAL_PLAIN);
const STEPS = ['Votre imprimante', 'Votre filament', 'Votre pièce', 'C’est prêt'];

export function SimpleFlow({
  form, set, errors, result, onExpert, onSave,
}: {
  form: FormState; set: Patch; errors: FormError[]; result: GenerationResult | null;
  onExpert: () => void; onSave: () => void;
}) {
  const [step, setStep] = useState(0);
  const canFinish = !!result && errors.length === 0;
  return (
    <div className="simple">
      <ol className="simple-progress" aria-label="Étapes">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'is-on' : i < step ? 'is-done' : ''}>
            <button type="button" onClick={() => setStep(i)} disabled={i === 3 && !canFinish} aria-current={i === step ? 'step' : undefined}>
              <span className="sp-num">{i + 1}</span><span className="sp-name">{s}</span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && <PrinterQ form={form} set={set} />}
      {step === 1 && <FilamentQ form={form} set={set} errors={errors} />}
      {step === 2 && <PartQ form={form} set={set} />}
      {step === 3 && result && <SimpleResult result={result} onExpert={onExpert} onSave={onSave} onRestart={() => setStep(1)} />}

      {step < 3 && (
        <div className="simple-nav">
          {step > 0 && <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Retour</button>}
          <button type="button" className="btn primary big" disabled={step === 2 && !canFinish} onClick={() => setStep(step + 1)}>
            {step === 2 ? 'Créer mes réglages' : 'Suivant'}
          </button>
        </div>
      )}
      {step === 2 && errors.length > 0 && <p className="field-error center">À l’étape Filament : {errors[0].message}</p>}
    </div>
  );
}

function PrinterQ({ form, set }: { form: FormState; set: Patch }) {
  const p = getPrinter(form.printerId);
  return (
    <section className="question">
      <h2>Quelle imprimante utilisez-vous ?</h2>
      <div className="choices grid">
        {[...printers].sort((a, b) => `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`)).map((x) => (
          <label key={x.id} className={`choice printer-choice${form.printerId === x.id ? ' is-on' : ''}`}>
            <input type="radio" name="printer" checked={form.printerId === x.id} onChange={() => set(printerDefaults(x.id))} />
            <PrinterIllustration printer={x} size={56} />
            <span className="choice-name">{x.brand} {x.model}</span>
            <span className="choice-text">{x.enclosure === 'fermee' ? 'Fermée' : 'Ouverte'}{x.multiMaterial ? `, compatible ${x.multiMaterial.name}` : ''}</span>
          </label>
        ))}
      </div>
      {p.multiMaterial && (
        <div className="yesno">
          <p className="yesno-q">Avez-vous un {p.multiMaterial.name} (boîtier multicolore) ?</p>
          <div className="yesno-btns">
            <button type="button" className={`btn ${form.hasMultiMaterial ? 'primary' : 'ghost'}`} aria-pressed={form.hasMultiMaterial} onClick={() => set({ hasMultiMaterial: true })}>Oui</button>
            <button type="button" className={`btn ${!form.hasMultiMaterial ? 'primary' : 'ghost'}`} aria-pressed={!form.hasMultiMaterial} onClick={() => set({ hasMultiMaterial: false })}>Non</button>
          </div>
        </div>
      )}
      <p className="note center">Buse changée ou imprimante modifiée ? Passez en mode expert pour le préciser.</p>
    </section>
  );
}

function FilamentQ({ form, set, errors }: { form: FormState; set: Patch; errors: FormError[] }) {
  const [q, setQ] = useState('');
  const [manual, setManual] = useState(form.filamentId === '');
  const [label, setLabel] = useState(Boolean(form.nozzleMin || form.speedMax));
  const known = filaments.filter((f) => f.brand !== 'Générique');
  const list = filamentMatches(known, q).slice(0, 8);
  const err = (f: string) => errors.find((e) => e.field === f)?.message;

  if (!manual) {
    return (
      <section className="question">
        <h2>Quel filament allez-vous utiliser ?</h2>
        <input className="search" type="search" placeholder="Marque ou nom, ex. Polymaker TPU" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un filament" />
        <div className="choices">
          {list.map((f) => (
            <label key={f.id} className={`choice${form.filamentId === f.id ? ' is-on' : ''}`}>
              <input type="radio" name="fil" checked={form.filamentId === f.id}
                onChange={() => set({ filamentId: f.id, brand: f.brand, model: f.model, material: f.material, hardness: f.hardness ?? '95A', abrasive: !!f.abrasive, ...emptyManufacturer })} />
              <span className="choice-name">{f.brand} {f.model}</span>
              <span className="choice-text">{MATERIAL_PLAIN[f.material].name}{f.hardness ? ` ${f.hardness}` : ''}. {MATERIAL_PLAIN[f.material].text}</span>
            </label>
          ))}
          {list.length === 0 && <p className="note">Aucun filament ne correspond à « {q} ».</p>}
        </div>
        <button type="button" className="btn ghost wide" onClick={() => { setManual(true); set({ filamentId: '', brand: q.split(' ')[0] ?? '', model: '' }); }}>
          Mon filament n’est pas dans la liste
        </button>
      </section>
    );
  }

  return (
    <section className="question">
      <h2>De quel plastique s’agit-il ?</h2>
      <p className="note center">C’est écrit sur la bobine ou l’emballage.</p>
      <div className="choices grid">
        {[...materials].sort((a, b) => MATERIAL_ORDER.indexOf(a.id) - MATERIAL_ORDER.indexOf(b.id)).map((m) => (
          <label key={m.id} className={`choice${form.material === m.id ? ' is-on' : ''}`}>
            <input type="radio" name="mat" checked={form.material === m.id} onChange={() => set({ material: m.id as MaterialId, filamentId: '' })} />
            <span className="choice-name">{MATERIAL_PLAIN[m.id].name}</span>
            <span className="choice-text">{MATERIAL_PLAIN[m.id].text}</span>
          </label>
        ))}
      </div>
      {form.material === 'TPU' && (
        <div className="yesno">
          <p className="yesno-q">Dureté du TPU (souvent écrite « 95A »)</p>
          <div className="yesno-btns">
            {['98A', '95A', '90A', '85A'].map((h) => (
              <button key={h} type="button" className={`btn ${form.hardness === h ? 'primary' : 'ghost'}`} aria-pressed={form.hardness === h} onClick={() => set({ hardness: h })}>{h}</button>
            ))}
          </div>
          <p className="note">Pas indiquée ? Gardez 95A, la plus courante.</p>
        </div>
      )}
      <label className="field">
        <span className="field-label">Marque (facultatif)</span>
        <input value={form.brand} placeholder="ex. eSun" onChange={(e) => set({ brand: e.target.value })} />
      </label>
      {!label ? (
        <button type="button" className="link" onClick={() => setLabel(true)}>J’ai l’étiquette sous les yeux (réglages plus précis)</button>
      ) : (
        <div className="label-box">
          <p className="note">Recopiez ce qui est indiqué. Laissez vide si l’information n’y est pas.</p>
          <div className="label-row">
            <span className="field-label">Température de buse</span>
            <input inputMode="decimal" aria-label="Température de buse minimum" placeholder="min" value={form.nozzleMin} onChange={(e) => set({ nozzleMin: e.target.value })} />
            <span>à</span>
            <input inputMode="decimal" aria-label="Température de buse maximum" placeholder="max" value={form.nozzleMax} onChange={(e) => set({ nozzleMax: e.target.value })} />
            <span className="unit">°C</span>
          </div>
          {err('nozzle') && <p className="field-error">{err('nozzle')}</p>}
          <div className="label-row">
            <span className="field-label">Température du plateau</span>
            <input inputMode="decimal" aria-label="Température du plateau minimum" placeholder="min" value={form.bedMin} onChange={(e) => set({ bedMin: e.target.value })} />
            <span>à</span>
            <input inputMode="decimal" aria-label="Température du plateau maximum" placeholder="max" value={form.bedMax} onChange={(e) => set({ bedMax: e.target.value })} />
            <span className="unit">°C</span>
          </div>
          {err('bed') && <p className="field-error">{err('bed')}</p>}
          <div className="label-row">
            <span className="field-label">Vitesse d’impression</span>
            <input inputMode="decimal" aria-label="Vitesse minimum" placeholder="min" value={form.speedMin} onChange={(e) => set({ speedMin: e.target.value })} />
            <span>à</span>
            <input inputMode="decimal" aria-label="Vitesse maximum" placeholder="max" value={form.speedMax} onChange={(e) => set({ speedMax: e.target.value })} />
            <span className="unit">mm/s</span>
          </div>
          {err('speed') && <p className="field-error">{err('speed')}</p>}
        </div>
      )}
      <button type="button" className="link" onClick={() => setManual(false)}>Revenir à la liste des filaments</button>
    </section>
  );
}

function PartQ({ form, set }: { form: FormState; set: Patch }) {
  const quality = QUALITY_OPTIONS.find((o) => o.value === form.layerHeight) ? form.layerHeight : 0.2;
  return (
    <section className="question">
      <h2>À quoi va servir la pièce ?</h2>
      <div className="choices grid">
        {objectives.map((o) => (
          <label key={o.id} className={`choice${form.objective === o.id ? ' is-on' : ''}`}>
            <input type="radio" name="obj" checked={form.objective === o.id} onChange={() => set({ objective: o.id })} />
            <span className="choice-name">{o.label}</span>
            <span className="choice-text">{o.description}</span>
          </label>
        ))}
      </div>
      <h2 className="second">Quel rendu voulez-vous ?</h2>
      <div className="choices row3">
        {QUALITY_OPTIONS.map((o) => (
          <label key={o.value} className={`choice${quality === o.value ? ' is-on' : ''}`}>
            <input type="radio" name="q" checked={quality === o.value} onChange={() => set({ layerHeight: o.value })} />
            <span className="choice-name">{o.label}</span>
            <span className="choice-text">{o.text}</span>
          </label>
        ))}
      </div>
    </section>
  );
}

function SimpleResult({ result, onExpert, onSave, onRestart }: { result: GenerationResult; onExpert: () => void; onSave: () => void; onRestart: () => void }) {
  const ctx = result.context;
  const todo = beforePrinting(result);
  const head = headline(result);
  const keys = keySettings(result);
  const n = (k: string) => Number(result.settings.find((x) => x.key === k)?.value);
  const printerName = ctx.printer.orca.printerName[String(ctx.nozzle)];
  const slicer = ctx.printer.orca.slicer ?? 'votre slicer';
  const nt = ctx.nozzleTemp.value;
  const bt = ctx.bedTemp.value;
  return (
    <section className="cockpit">
      <div className="cockpit-col">
        <div className="panel ready">
          <PrinterIllustration printer={ctx.printer} />
          <div className="ready-text">
            <span className="muted small">{ctx.filamentLabel} sur {ctx.printer.brand} {ctx.printer.model}</span>
            <h2>Prêt à imprimer</h2>
            <button type="button" className="btn primary big" onClick={() => downloadBoth(result)}>Télécharger les 2 presets</button>
            <div className="ready-links">
              <button type="button" className="link" onClick={onSave}>Garder dans mes presets</button>
              <button type="button" className="link" onClick={onRestart}>Changer de filament</button>
            </div>
          </div>
        </div>
        <div className="dials">
          <div className="panel"><TempDial label="Buse" value={n('nozzle_temperature')} range={nt} scale={{ min: nt.min - 30, max: nt.max + 30 }} tone="heat" /></div>
          <div className="panel"><TempDial label="Plateau" value={n('textured_plate_temp')} range={bt} scale={{ min: 0, max: Math.max(bt.max + 30, 80) }} tone="cool" /></div>
        </div>
        {todo.length > 0 && (
          <div className="panel todo">
            <h3>Avant d’imprimer</h3>
            <ul>
              {todo.map((w) => (
                <li key={w.id} className={`lvl-${w.level}`}>
                  <span className="dot" aria-hidden="true" />
                  <span><strong>{w.title}</strong><span className="muted"> {w.message}</span></span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="cockpit-col">
        <div className="panel">
          <h3>Vitesses face aux limites du filament</h3>
          <SpeedGauges ctx={ctx} settings={result.settings} compact reference={Object.fromEntries(refSpeeds(result))} />
        </div>
        {head && head.problems > 0 && (
          <div className="panel alarm">
            <span className="alarm-count">{head.problems}</span>
            <div>
              <strong>réglages du profil « Standard » ne convenaient pas à ce filament</strong>
              <p className="muted">{head.text}</p>
            </div>
          </div>
        )}
        <div className="key-grid">
          {keys.map((k) => (
            <div key={k.title} className="panel key">
              <span className="key-title">{k.title}</span>
              <span className="key-value">{k.value}</span>
              <p>{k.text}</p>
            </div>
          ))}
        </div>
        <details className="panel howto" open>
          <summary>Importer dans {slicer}</summary>
          <ol>
            <li>Ouvrez {slicer}, menu <strong>Fichier</strong>, <strong>Importer</strong>, <strong>Importer des Configs</strong>.</li>
            <li>Sélectionnez les deux fichiers téléchargés (dossier Téléchargements).</li>
            <li>Vérifiez que l’imprimante choisie est <strong>{printerName}</strong>.</li>
            <li>Choisissez le filament « {ctx.filamentLabel} » et le processus qui commence par « {ctx.layerHeight.toFixed(2)}mm {ctx.objective.label} ». Ne gardez pas « Standard ».</li>
          </ol>
        </details>
        <button type="button" className="btn ghost" onClick={onExpert}>Voir et modifier les {result.settings.length} réglages (mode expert)</button>
      </div>
    </section>
  );
}

function refSpeeds(result: GenerationResult): [string, number | undefined][] {
  const cmp = compareWithReference(result);
  return cmp ? cmp.rows.map((r) => [r.setting.key, toNumber(r.reference)]) : [];
}
