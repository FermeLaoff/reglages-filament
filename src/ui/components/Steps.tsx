/**
 * Étapes 1 à 3 du formulaire : Imprimante, Filament, Objectif.
 */
import { filaments, getPrinter, materials, objectives, printers } from '../../data';
import { resolveContext, type MaterialId } from '../../engine';
import { emptyManufacturer, HARDNESSES, LAYER_HEIGHTS, printerDefaults, toInput, type FormError, type FormState } from '../form';
import { Field, RangeInput, Segmented, Toggle } from './fields';

type Patch = (p: Partial<FormState>) => void;

export function PrinterStep({ form, set }: { form: FormState; set: Patch }) {
  const p = getPrinter(form.printerId);
  return (
    <div className="step-body">
      <Field label="Modèle" htmlFor="printer">
        <select id="printer" value={form.printerId} onChange={(e) => set(printerDefaults(e.target.value))}>
          {printers.map((x) => <option key={x.id} value={x.id}>{x.brand} {x.model}</option>)}
        </select>
      </Field>
      <Segmented label="Diamètre de buse" value={form.nozzleDiameter}
        options={[...new Set([...p.nozzleDiameters, 0.2, 0.4, 0.6, 0.8])].sort().map((d) => ({
          value: d, label: `${String(d).replace('.', ',')} mm`, detail: p.nozzleDiameters.includes(d) ? undefined : 'extrapolé',
        }))}
        onChange={(v) => set({ nozzleDiameter: v })} />
      <Segmented label="Matière de la buse" value={form.nozzleMaterial}
        options={[{ value: 'laiton', label: 'Laiton' }, { value: 'inox', label: 'Inox' }, { value: 'acier_trempe', label: 'Acier trempé' }]}
        onChange={(v) => set({ nozzleMaterial: v })} />
      <Segmented label="Extrudeur" value={form.extruder}
        options={[{ value: 'direct', label: 'Direct drive' }, { value: 'bowden', label: 'Bowden' }]}
        onChange={(v) => set({ extruder: v })} />
      <Segmented label="Enceinte" value={form.enclosure}
        options={[{ value: 'fermee', label: 'Fermée' }, { value: 'ouverte', label: 'Ouverte' }]}
        onChange={(v) => set({ enclosure: v })} />
      <Toggle label={p.multiMaterial ? `${p.multiMaterial.name} installé` : 'Système multi-matériaux installé'}
        detail="Sert à prévenir quand un filament ne doit pas passer par ce système."
        checked={form.hasMultiMaterial} onChange={(v) => set({ hasMultiMaterial: v })} />
      <p className="note">Plateau : {p.buildPlate}. Limites machine : buse {p.limits.maxNozzleTemp} °C, plateau {p.limits.maxBedTemp} °C, {p.limits.maxSpeed} mm/s.</p>
    </div>
  );
}

const SRC = (s: string, c: string) => (s === 'fabricant' ? 'donnée fabricant de la base' : `valeur générique, confiance ${c}`);

export function FilamentStep({ form, set, errors }: { form: FormState; set: Patch; errors: FormError[] }) {
  const err = (f: string) => errors.find((e) => e.field === f)?.message;
  const db = filaments.find((f) => f.id === form.filamentId);
  // Ce que le moteur utilisera si les champs fabricant restent vides
  let base: ReturnType<typeof resolveContext> | undefined;
  try {
    base = resolveContext(toInput({ ...form, ...emptyManufacturer }));
  } catch { base = undefined; }
  const material = db?.material ?? form.material;
  const brands = [...new Set(filaments.map((f) => f.brand))];

  const pickFilament = (id: string) => {
    const f = filaments.find((x) => x.id === id);
    if (f) set({ filamentId: f.id, brand: f.brand === 'Générique' ? '' : f.brand, model: f.brand === 'Générique' ? '' : f.model, material: f.material, hardness: f.hardness ?? form.hardness, abrasive: !!f.abrasive, ...emptyManufacturer });
    else set({ filamentId: '', brand: '', model: '' });
  };

  return (
    <div className="step-body">
      <Field label="Filament" htmlFor="filament" hint="Choisissez un filament connu, ou saisissez le vôtre depuis l’étiquette.">
        <select id="filament" value={form.filamentId} onChange={(e) => pickFilament(e.target.value)}>
          {brands.map((b) => (
            <optgroup key={b} label={b}>
              {filaments.filter((f) => f.brand === b).map((f) => <option key={f.id} value={f.id}>{f.model}</option>)}
            </optgroup>
          ))}
          <option value="">Autre filament (saisie manuelle)</option>
        </select>
      </Field>

      <div className="grid-2">
        <Field label="Marque" htmlFor="brand" error={err('brand')}>
          <input id="brand" value={form.brand} placeholder={db?.brand ?? 'ex. eSun'} onChange={(e) => set({ brand: e.target.value })} />
        </Field>
        <Field label="Modèle" htmlFor="model">
          <input id="model" value={form.model} placeholder={db?.model ?? 'ex. eTPU-95A'} onChange={(e) => set({ model: e.target.value })} />
        </Field>
      </div>

      <Segmented label="Matière" value={material}
        options={materials.map((m) => ({ value: m.id as MaterialId, label: m.id }))}
        onChange={(v) => set({ material: v, filamentId: '' })}
        hint={db ? 'Changer de matière passe en saisie manuelle.' : undefined} />

      {material === 'TPU' && (
        <Segmented label="Dureté (Shore)" value={form.hardness || '95A'}
          options={HARDNESSES.map((h) => ({ value: h, label: h, detail: h === '98A' ? 'dur' : h === '85A' ? 'très souple' : undefined }))}
          onChange={(v) => set({ hardness: v })} />
      )}

      <div className="grid-2">
        <Field label="Couleur (optionnel)" htmlFor="color">
          <input id="color" value={form.color} placeholder="ex. Noir" onChange={(e) => set({ color: e.target.value })} />
        </Field>
        <Field label="Prix (optionnel)" htmlFor="price">
          <div className="with-unit"><input id="price" inputMode="decimal" value={form.price} placeholder="ex. 25" onChange={(e) => set({ price: e.target.value })} /><span className="unit">€/kg</span></div>
        </Field>
      </div>
      <Toggle label="Filament abrasif" detail="Chargé en fibre de carbone ou de verre, paillettes, bois, phosphorescent…" checked={form.abrasive} onChange={(v) => set({ abrasive: v })} />

      <h3 className="subhead">Données de l’étiquette</h3>
      <p className="note">Laissez vide ce que vous n’avez pas : la valeur indiquée en gris sera utilisée, avec sa provenance.</p>
      <RangeInput label="Température de buse" unit="°C" min={form.nozzleMin} max={form.nozzleMax}
        onMin={(v) => set({ nozzleMin: v })} onMax={(v) => set({ nozzleMax: v })}
        placeholder={base?.nozzleTemp.value} error={err('nozzle')}
        hint={base && !form.nozzleMin && !form.nozzleMax ? `Vide : ${base.nozzleTemp.value.min}–${base.nozzleTemp.value.max} °C (${SRC(base.nozzleTemp.source, base.nozzleTemp.confidence)})` : undefined} />
      <RangeInput label="Température de plateau" unit="°C" min={form.bedMin} max={form.bedMax}
        onMin={(v) => set({ bedMin: v })} onMax={(v) => set({ bedMax: v })}
        placeholder={base?.bedTemp.value} error={err('bed')}
        hint={base && !form.bedMin && !form.bedMax ? `Vide : ${base.bedTemp.value.min}–${base.bedTemp.value.max} °C (${SRC(base.bedTemp.source, base.bedTemp.confidence)})` : undefined} />
      <RangeInput label="Vitesse d’impression recommandée" unit="mm/s" min={form.speedMin} max={form.speedMax}
        onMin={(v) => set({ speedMin: v })} onMax={(v) => set({ speedMax: v })}
        placeholder={base?.printSpeed.value} error={err('speed')}
        hint={base && !form.speedMin && !form.speedMax ? `Vide : ${base.printSpeed.value.min}–${base.printSpeed.value.max} mm/s (${SRC(base.printSpeed.source, base.printSpeed.confidence)})` : 'Aucune vitesse d’impression du preset ne dépassera ce maximum.'} />
      <Segmented label="Ventilateur" value={form.fan}
        options={[{ value: '', label: 'Non indiqué' }, { value: 'on', label: 'Activé' }, { value: 'off', label: 'Coupé' }, { value: 'pct', label: 'Pourcentage' }]}
        onChange={(v) => set({ fan: v })}
        hint={form.fan === '' && base ? `Non indiqué : ${base.fan.value === 'off' ? 'coupé' : 'activé'} (${SRC(base.fan.source, base.fan.confidence)})` : undefined} />
      {form.fan === 'pct' && (
        <Field label="Ventilateur (%)" htmlFor="fanpct" error={err('fan')}>
          <div className="with-unit"><input id="fanpct" inputMode="decimal" value={form.fanPct} placeholder="ex. 50" onChange={(e) => set({ fanPct: e.target.value })} /><span className="unit">%</span></div>
        </Field>
      )}
      <div className="grid-2">
        <Field label="Densité" htmlFor="density" hint={base && !form.density ? `Vide : ${String(base.density.value).replace('.', ',')} (générique)` : undefined}>
          <div className="with-unit"><input id="density" inputMode="decimal" value={form.density} placeholder={base ? String(base.density.value).replace('.', ',') : ''} onChange={(e) => set({ density: e.target.value })} /><span className="unit">g/cm³</span></div>
        </Field>
        <Field label="Diamètre" htmlFor="diameter">
          <div className="with-unit"><input id="diameter" inputMode="decimal" value={form.diameter} placeholder="1,75" onChange={(e) => set({ diameter: e.target.value })} /><span className="unit">mm</span></div>
        </Field>
      </div>
    </div>
  );
}

export function ObjectiveStep({ form, set }: { form: FormState; set: Patch }) {
  return (
    <div className="step-body">
      <fieldset className="field">
        <legend className="field-label">À quoi sert la pièce ?</legend>
        <div className="objectives" role="radiogroup">
          {objectives.map((o) => (
            <label key={o.id} className={`objective${form.objective === o.id ? ' is-on' : ''}`}>
              <input type="radio" name="objective" checked={form.objective === o.id} onChange={() => set({ objective: o.id })} />
              <span className="objective-name">{o.label}</span>
              <span className="objective-desc">{o.description}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Segmented label="Hauteur de couche" value={form.layerHeight}
        options={LAYER_HEIGHTS.map((h) => ({ value: h, label: String(h).replace('.', ','), detail: h <= 0.12 ? 'fin' : h >= 0.28 ? 'rapide' : undefined }))}
        onChange={(v) => set({ layerHeight: v })} hint="En millimètres. Plus fin = plus détaillé mais plus long." />
    </div>
  );
}
