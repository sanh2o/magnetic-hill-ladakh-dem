import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, evaluate } from '../web/js/model.js';

const data = JSON.parse(readFileSync(new URL('../web/data/sites.json', import.meta.url)));

test('sites.json contains 5 global gravity hill sites', () => {
  assert.equal(data.sites.length, 5);
  assert.ok(data.sites.some((s) => s.id === 'ladakh'));
});

test('every site has measured negative downhill DEM grade along road polyline', () => {
  for (const s of data.sites) {
    assert.ok(s.measured_grade_pct < 0, `${s.id} grade=${s.measured_grade_pct}`);
    assert.ok(s.road_start_m >= s.road_end_m, `${s.id} start>=end`);
  }
});

test('Ladakh NH-1 site uses local Copernicus DEM and starts > 3300 m', () => {
  const lad = data.sites.find((s) => s.id === 'ladakh');
  assert.ok(lad.road_start_m > 3300);
  assert.ok(lad.measured_grade_pct < -2.0);
});

test('Ladakh car in neutral accelerates downhill without any magnetic force', () => {
  const lad = data.sites.find((s) => s.id === 'ladakh');
  const r = evaluate(lad, defaults(lad));
  assert.equal(r.rollsDownhill, true);
  assert.ok(r.finalSpeedKmh > 15 && r.finalSpeedKmh < 60, `got ${r.finalSpeedKmh}`);
});

test('flat or uphill road (+1%) does not roll forward in neutral', () => {
  const lad = data.sites[0];
  const r = evaluate(lad, { ...defaults(lad), grade_pct: 1.0 });
  assert.equal(r.rollsDownhill, false);
  assert.equal(r.finalSpeedKmh, 0);
});

test('gentle downhill (-0.5%) smaller than C_rr (1.2%) stays parked', () => {
  const sp = data.sites.find((s) => s.id === 'spook_hill');
  const r = evaluate(sp, defaults(sp));
  assert.equal(r.rollsDownhill, false);
});

test('higher rolling resistance reduces final coasting speed', () => {
  const lad = data.sites[0];
  const r1 = evaluate(lad, { ...defaults(lad), c_rr: 0.008 });
  const r2 = evaluate(lad, { ...defaults(lad), c_rr: 0.022 });
  assert.ok(r1.finalSpeedKmh > r2.finalSpeedKmh);
});

test('strong headwind lowers final coasting speed', () => {
  const lad = data.sites[0];
  const r0 = evaluate(lad, { ...defaults(lad), headwind_kmh: 0 });
  const rW = evaluate(lad, { ...defaults(lad), headwind_kmh: 30 });
  assert.ok(r0.finalSpeedKmh > rW.finalSpeedKmh);
});

test('longer coasting segment increases speed monotonically until terminal drag equilibrium', () => {
  const lad = data.sites[0];
  const r1 = evaluate(lad, { ...defaults(lad), roll_dist_m: 80 });
  const r2 = evaluate(lad, { ...defaults(lad), roll_dist_m: 300 });
  assert.ok(r2.finalSpeedKmh > r1.finalSpeedKmh);
});

test('required hypothetical magnetic pull scales linearly with vehicle mass', () => {
  const lad = data.sites[0];
  const r1 = evaluate(lad, { ...defaults(lad), mass_kg: 1000 });
  const r2 = evaluate(lad, { ...defaults(lad), mass_kg: 2000 });
  assert.ok(Math.abs(r2.reqMagForceKn - 2 * r1.reqMagForceKn) < 1e-6);
});

test('Ladakh lower air density produces slightly higher terminal speed than sea level', () => {
  const lad = data.sites[0];
  const rLowRho = evaluate(lad, { ...defaults(lad), air_density: 0.85, roll_dist_m: 400 });
  const rSeaRho = evaluate(lad, { ...defaults(lad), air_density: 1.22, roll_dist_m: 400 });
  assert.ok(rLowRho.finalSpeedKmh > rSeaRho.finalSpeedKmh);
});

test('curve array is monotonically non-decreasing in distance', () => {
  const lad = data.sites[0];
  const r = evaluate(lad, defaults(lad));
  for (let i = 1; i < r.curve.length; i++) {
    assert.ok(r.curve[i].x_m > r.curve[i - 1].x_m);
  }
});
