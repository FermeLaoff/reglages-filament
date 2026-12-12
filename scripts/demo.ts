/**
 * Démo du moteur dans le terminal.
 * Usage : npm run demo                       (TPU95 Polymaker + Kobra S1, équilibré, 0,20 mm)
 *         npm run demo -- generic-petg solidite 0.16
 *         npm run demo -- polymaker-polyflex-tpu95 equilibre 0.2 ace   (avec ACE Pro)
 */
import { getFilament } from '../src/data';
import { compareWithReference, generate, type ObjectiveId } from '../src/engine';

const [filamentId = 'polymaker-polyflex-tpu95', objective = 'equilibre', layer = '0.2', ace] = process.argv.slice(2).filter((a) => a !== '--');
const fil = getFilament(filamentId);
if (!fil) throw new Error(`Filament inconnu : ${filamentId}`);

const result = generate({
  printer: { printerId: 'anycubic-kobra-s1', nozzleDiameter: 0.4, extruder: 'direct', enclosure: 'fermee', hasMultiMaterial: ace === 'ace', nozzleMaterial: 'laiton' },
  filament: { filamentId, material: fil.material, hardness: fil.hardness },
  objective: objective as ObjectiveId,
  layerHeight: Number(layer),
});

const fmt = (v: unknown) => (typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v));
console.log(`\n=== ${result.context.filamentLabel} — ${result.context.printer.brand} ${result.context.printer.model} — ${result.context.objective.label} — ${layer} mm ===`);
console.log(`Débit : ${result.volumetricFormula}\n`);
let tab = '';
for (const s of result.settings) {
  if (s.tab !== tab) { tab = s.tab; console.log(`\n── ${tab.toUpperCase()} ──`); }
  console.log(`  ${(s.section + ' › ' + s.label).padEnd(62)} ${(fmt(s.value) + (s.unit ? ' ' + s.unit : '')).padEnd(16)} [${s.source}/${s.confidence}]  ${s.key}`);
}
console.log('\n── AVERTISSEMENTS ──');
for (const w of result.warnings) console.log(`  [${w.level}] ${w.title}\n      ${w.message}`);
const cmp = compareWithReference(result);
if (cmp) {
  console.log(`\n── COMPARAISON AVEC « ${cmp.referenceName} » : ${cmp.problemCount} paramètre(s) du Standard inadapté(s) ──`);
  for (const r of cmp.rows.filter((r) => r.problems.length)) {
    console.log(`  ${r.setting.label.padEnd(32)} Standard ${fmt(r.reference).padEnd(8)} → généré ${fmt(r.setting.value)}   (${r.problems.map((p) => p.title.replace('Standard : ', '')).join(' ; ')})`);
  }
}
