import { renderChrome, fmt, COL, svg, text, scale, hBars, clear, hover } from './kit.js';
import { defaults, evaluate } from './model.js';

export const REPO = 'https://github.com/sanh2o/magnetic-hill-ladakh-dem';

export async function loadData() {
  const r = await fetch('data/sites.json');
  const d = await r.json();
  d.byId = Object.fromEntries(d.sites.map((s) => [s.id, s]));
  return d;
}

export function chrome(active) {
  renderChrome({
    brandMain: 'Magnetic Hill',
    brandSub: '· DEM Audit',
    repo: REPO,
    tabs: [
      ['index', 'index.html', 'Sites'],
      ['calc', 'calculator.html', 'Calculator'],
      ['methods', 'methods.html', 'Methods &amp; sources'],
    ],
    active,
    footerHtml: `Independent empirical audit under <a href="https://sanh2o.github.io/">sanh2o / ANS</a>.
      Elevation profiles sampled from Copernicus DEM GLO-90 along OpenStreetMap / OSRM road polylines.
      Calculations run in your browser from <a href="${REPO}/blob/main/web/js/model.js">one model file</a>. Code MIT, text and data CC BY 4.0.`,
  });
}

export function profileSvg(host, site, { W = 440, H = 180 } = {}) {
  const pts = site.profile.filter((p) => p.kind === 'road');
  const xs = pts.map((p) => p.dist_m);
  const ys = pts.map((p) => p.elev_m);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMin = Math.min(...ys) - 3, yMax = Math.max(...ys) + 3;
  const L = 44, R = 14, T = 16, B = 26;
  const xS = scale(xMin, xMax, L, W - R);
  const yS = scale(yMin, yMax, H - B, T);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `DEM elevation profile for ${site.name}` });
  const poly = pts.map((p) => `${xS(p.dist_m)},${yS(p.elev_m)}`).join(' ');
  svg('polygon', { points: `${xS(xMin)},${H - B} ${poly} ${xS(xMax)},${H - B}`, fill: COL.tealS, opacity: 0.7 }, s);
  svg('polyline', { points: poly, fill: 'none', stroke: COL.teal, 'stroke-width': 2.5 }, s);
  for (const p of pts) {
    const c = svg('circle', { cx: xS(p.dist_m), cy: yS(p.elev_m), r: 3, fill: COL.teal }, s);
    hover(c, `<b>${site.short}</b><br>d = ${p.dist_m} m · elev = ${p.elev_m} m`);
  }
  text(s, L, T - 2, `${Math.round(Math.max(...ys))} m`, { class: 'lbl' });
  text(s, L, H - B - 4, `${Math.round(Math.min(...ys))} m`, { class: 'lbl' });
  text(s, W - R, H - 8, `${Math.round(xMax)} m road span`, { 'text-anchor': 'end', class: 'lbl' });
  host.appendChild(s);
  return s;
}

export { fmt, COL, svg, text, scale, hBars, clear, hover, defaults, evaluate };
