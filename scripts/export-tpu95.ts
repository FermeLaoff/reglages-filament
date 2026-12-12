/** Exporte les presets PolyFlex TPU95 + Kobra S1 (équilibré, 0,20 mm) dans un dossier, pour le test d'import. */
import { writeFileSync } from 'node:fs';
import { generate } from '../src/engine';
import { exportFilamentPreset, exportProcessPreset, toJsonText } from '../src/export/orca';
const dir = process.argv.slice(2).filter((a) => a !== '--')[0] ?? '.';
const r = generate({
  printer: { printerId: 'anycubic-kobra-s1', nozzleDiameter: 0.4, extruder: 'direct', enclosure: 'fermee', hasMultiMaterial: true, nozzleMaterial: 'laiton' },
  filament: { filamentId: 'polymaker-polyflex-tpu95', material: 'TPU', hardness: '95A' },
  objective: 'equilibre', layerHeight: 0.2,
});
for (const p of [exportFilamentPreset(r), exportProcessPreset(r)]) writeFileSync(`${dir}/${p.fileName}`, toJsonText(p));
console.log('ok');
