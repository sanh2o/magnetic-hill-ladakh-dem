import { chrome, loadData, fmt, COL, svg, text, scale, clear, profileSvg, defaults, evaluate } from './common.js';
import { PARAMS } from './model.js';

chrome('calc');
const data = await loadData();
const $ = (id) => document.getElementById(id);

const q = new URLSearchParams(location.search);
const state = { s: data.byId[q.get('s')] ? q.get('s') : 'ladakh', p: defaults() };
state.p = defaults(data.byId[state.s]);
for (const k of Object.keys(PARAMS)) if (q.has(k) && isFinite(+q.get(k))) state.p[k] = +q.get(k);

function buildControls() {
  const sel = $('s');
  sel.innerHTML = data.sites.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
  const host = $('params');
  host.innerHTML = '';
  for (const [k, [def, lo, hi, step, unit, , label, kind, note]] of Object.entries(PARAMS)) {
    const d = document.createElement('div');
    d.className = 'ctl';
    d.innerHTML = `<label for="p-${k}">${label} <span class="v" id="pv-${k}"></span></label>`
      + `<input type="range" id="p-${k}" min="${lo}" max="${hi}" step="${step}">`
      + `<div class="src"><span class="kind ${kind}">${kind}</span> ${note}</div>`;
    host.appendChild(d);
    $('p-' + k).oninput = () => { state.p[k] = +$('p-' + k).value; render(); };
  }
  sel.onchange = () => { state.s = sel.value; state.p = defaults(data.byId[state.s]); render(); };
  $('reset').onclick = () => { state.p = defaults(data.byId[state.s]); render(); };
}

function syncUI() {
  $('s').value = state.s;
  for (const [k, [, , , , unit]] of Object.entries(PARAMS)) {
    $('p-' + k).value = state.p[k];
    const dec = k === 'c_rr' ? 3 : (state.p[k] % 1 ? 2 : 0);
    $('pv-' + k).textContent = `${fmt.n(state.p[k], dec)} ${unit}`;
  }
  const base = defaults(data.byId[state.s]);
  const u = new URLSearchParams({ s: state.s });
  for (const [k, v] of Object.entries(state.p)) if (v !== base[k]) u.set(k, v);
  history.replaceState(null, '', '?' + u.toString());
}

function render() {
  syncUI();
  const site = data.byId[state.s];
  const r = evaluate(site, state.p);
  $('title').textContent = site.name;
  $('lede').textContent = site.reported_claim;

  const kpis = [
    [`${fmt.n(state.p.grade_pct, 2)}%`, `true DEM grade (${fmt.n(r.trueAngleDeg, 2)}°)`, state.p.grade_pct < -r.minDownhillPct ? 'good' : 'warn'],
    [r.rollsDownhill ? `${fmt.n(r.finalSpeedKmh, 1)} km/h` : '0 km/h', `speed after ${state.p.roll_dist_m} m`, r.rollsDownhill ? 'good' : 'bad'],
    [`${fmt.n(r.a0, 3)} m/s²`, 'initial net acceleration', ''],
    [`${fmt.n(r.timeSec, 1)} s`, 'coast duration', ''],
    [`${fmt.n(r.reqMagForceKn, 2)} kN`, 'hypothetical force if truly uphill', ''],
    [`${fmt.n(r.minDownhillPct, 2)}%`, 'tyre friction threshold (C_rr)', ''],
  ];
  $('kpis').innerHTML = kpis.map(([b, s, c]) => `<div class="kpi ${c}"><b>${b}</b><span>${s}</span></div>`).join('');

  profileSvg(clear($('dem-chart')), site, { W: 540, H: 220 });

  // Speed vs distance chart
  const spEl = clear($('speed-chart'));
  const W = 540, H = 220, L = 48, R = 16, T = 16, B = 28;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' }, spEl);
  const mxV = Math.max(25, ...r.curve.map((c) => c.v_kmh)) * 1.1;
  const xS = scale(0, state.p.roll_dist_m, L, W - R);
  const yS = scale(0, mxV, H - B, T);
  svg('line', { x1: L, y1: H - B, x2: W - R, y2: H - B, stroke: COL.line2 }, s);
  svg('polyline', {
    points: r.curve.map((c) => `${xS(c.x_m)},${yS(c.v_kmh)}`).join(' '),
    fill: 'none', stroke: r.rollsDownhill ? COL.teal : COL.terra, 'stroke-width': 2.5,
  }, s);
  text(s, L, T, `${fmt.n(mxV, 0)} km/h`, { class: 'lbl' });
  text(s, W - R, H - 6, `${state.p.roll_dist_m} m`, { 'text-anchor': 'end', class: 'lbl' });
}

buildControls();
render();
