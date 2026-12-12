import { writeFileSync } from 'node:fs';
import { params } from '../../src/data';
import { generate } from '../../src/engine';
const r = generate({
  printer: { printerId: 'anycubic-kobra-s1', nozzleDiameter: 0.4, extruder: 'direct', enclosure: 'fermee', hasMultiMaterial: true, nozzleMaterial: 'laiton' },
  filament: { filamentId: 'polymaker-polyflex-tpu95', material: 'TPU', hardness: '95A' },
  objective: 'equilibre', layerHeight: 0.2,
});
writeFileSync(process.argv[2] ?? 'audit-tool.json', JSON.stringify({ settings: r.settings, params }, null, 1));
console.log(r.settings.length);
