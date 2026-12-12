/**
 * Jauges de vitesse : chaque vitesse d'impression placée sur une règle graduée,
 * face à la plage du fabricant et au plafond de débit volumique.
 */
import { paramByKey } from '../../data';
import { speedLimits, settingsGetter, type ResolvedContext, type Setting } from '../../engine';
import { frNum } from '../format';

export const GAUGE_KEYS = [
  'initial_layer_speed', 'outer_wall_speed', 'inner_wall_speed', 'sparse_infill_speed',
  'internal_solid_infill_speed', 'top_surface_speed', 'support_speed', 'bridge_speed',
];

const LABELS: Record<string, string> = {
  initial_layer_speed: 'Première couche',
  outer_wall_speed: 'Paroi extérieure',
  inner_wall_speed: 'Paroi intérieure',
  sparse_infill_speed: 'Remplissage',
  internal_solid_infill_speed: 'Remplissage plein',
  top_surface_speed: 'Surface supérieure',
  support_speed: 'Supports',
  bridge_speed: 'Ponts',
};

export function SpeedGauges({
  ctx, settings, reference, compact,
}: { ctx: ResolvedContext; settings: Setting[]; reference?: Record<string, number | undefined>; compact?: boolean }) {
  const get = settingsGetter(settings);
  const g = (k: string) => get(k) ?? NaN;
  const fabMax = ctx.printSpeed.value.max;
  const fabMin = ctx.printSpeed.value.min;
  const scale = Math.max(fabMax * 1.6, 20);
  const pos = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const ticks = niceTicks(scale);

  return (
    <figure className={`gauges${compact ? ' compact' : ''}`}>
      <figcaption>
        <span className="legend-band">Plage {ctx.printSpeed.source === 'fabricant' ? 'fabricant' : 'générique'} {fabMin}–{fabMax} mm/s</span>
        <span className="legend-cap">Plafond de débit</span>
        {reference && <span className="legend-ref">Processus Standard</span>}
      </figcaption>
      <div className="gauge-scale" aria-hidden="true">
        <span />
        <div className="gauge-ticks">{ticks.map((t) => <span key={t} style={{ left: pos(t) }}>{t}</span>)}</div>
        <span className="gauge-unit">mm/s</span>
      </div>
      {GAUGE_KEYS.map((key) => {
        const v = get(key);
        const lim = speedLimits(ctx, g, key);
        if (v === undefined || !lim) return null;
        const over = v > fabMax || v > lim.volCap * 1.005;
        const ref = reference?.[key];
        return (
          <div key={key} className="gauge">
            <span className="gauge-label">{LABELS[key] ?? paramByKey[key]?.label}</span>
            <div className="gauge-track" role="img"
              aria-label={`${LABELS[key]} : ${v} mm/s, maximum ${fabMax} mm/s, plafond de débit ${frNum(lim.volCap, 0)} mm/s${ref !== undefined ? `, Standard ${ref} mm/s` : ''}`}>
              <span className="gauge-band" style={{ left: pos(fabMin), width: `calc(${pos(fabMax)} - ${pos(fabMin)})` }} />
              {ref !== undefined && (
                <span className={`gauge-ref${ref > scale ? ' clipped' : ''}`} style={{ width: pos(ref) }}>
                  {ref > scale && <span className="gauge-ref-out">{ref}</span>}
                </span>
              )}
              <span className={`gauge-bar${over ? ' over' : ''}`} style={{ width: pos(v) }} />
              {lim.volCap < scale && <span className="gauge-cap" style={{ left: pos(lim.volCap) }} title={`Plafond de débit : ${frNum(lim.volCap, 1)} mm/s`} />}
            </div>
            <span className={`gauge-value${over ? ' over' : ''}`}>{v}<small> mm/s</small></span>
          </div>
        );
      })}
    </figure>
  );
}

function niceTicks(max: number): number[] {
  const step = [5, 10, 20, 25, 50, 100, 200].find((s) => max / s <= 6) ?? 500;
  const out: number[] = [];
  for (let t = 0; t <= max; t += step) out.push(t);
  return out;
}
