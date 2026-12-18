import { chrome, loadData, fmt, COL, hBars, profileSvg, defaults, evaluate } from './common.js';

chrome('index');
const data = await loadData();

hBars(document.getElementById('grade-chart'), data.sites.map((s) => [
  s.short,
  Math.abs(s.measured_grade_pct),
  Math.abs(s.measured_grade_pct) >= 1.2 ? COL.teal : COL.ochre,
  `<b>${s.name}</b><br>Measured slope: ${s.measured_grade_pct}% (${s.road_start_m} m → ${s.road_end_m} m)`,
]), { W: 540, left: 155, unit: (v) => `${fmt.n(v, 2)}% down` });

hBars(document.getElementById('speed-chart'), data.sites.map((s) => {
  const r = evaluate(s, defaults(s));
  return [
    s.short,
    r.finalSpeedKmh,
    r.rollsDownhill ? COL.sage : COL.terra,
    `<b>${s.name}</b><br>200 m coast speed: ${fmt.n(r.finalSpeedKmh, 1)} km/h`,
  ];
}), { W: 540, left: 155, unit: (v) => v > 0 ? `${fmt.n(v, 1)} km/h` : 'stays parked' });

const host = document.getElementById('cards');
for (const s of data.sites) {
  const r = evaluate(s, defaults(s));
  const el = document.createElement('article');
  el.className = 'card cor';
  el.innerHTML = `
    <div>
      <span class="chip ${r.rollsDownhill ? 'good' : 'warn'}">${r.rollsDownhill ? 'downhill > C_rr' : 'gentle slope (<1.2%)'}</span>
      <h3 style="margin-top:8px">${s.name}</h3>
      <div class="where">${s.country} · ${s.dem_source}</div>
    </div>
    <div class="mini"></div>
    <p class="small">${s.reported_claim}</p>
    <div class="stats">
      <div class="stat"><b>${s.measured_grade_pct}%</b><span>DEM slope</span></div>
      <div class="stat"><b>${fmt.n(s.road_start_m - s.road_end_m, 1)} m</b><span>elevation drop</span></div>
      <div class="stat"><b>${r.rollsDownhill ? fmt.n(r.finalSpeedKmh, 1) + ' km/h' : '0 km/h'}</b><span>200 m roll speed</span></div>
    </div>
    <div><a class="btn ghost" href="calculator.html?s=${s.id}">Open physics calculator →</a></div>
  `;
  profileSvg(el.querySelector('.mini'), s);
  host.appendChild(el);
}

document.getElementById('findings').innerHTML = [
  ['1. Every gravity hill slopes downhill', 'Across all five global sites, Copernicus DEM along the snapped OSRM road polyline drops monotonically in the direction of travel — Ladakh NH-1 drops 197 m over 3.7 km (−5.29%).'],
  ['2. Tyre friction decides who rolls', 'On asphalt (C_rr ≈ 0.012), any downhill slope steeper than 1.2% accelerates a car in neutral automatically. Gentle sites (< 1%) only roll if tyres are over-inflated or a local micro-dip exceeds 1.2%.'],
  ['3. Horizon occlusion explains the mind trick', 'Without a visible flat horizon, human vision aligns "level" to the surrounding valley walls or ridge line, turning a −3° downhill into an apparent uphill climb.'],
].map(([t, b]) => `<div class="card"><h3>${t}</h3><p class="small" style="color:var(--ink2)">${b}</p></div>`).join('');
