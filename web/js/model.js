// Canonical physics & horizon-illusion model for Magnetic Hill & Gravity Hills DEM Audit.

export const PARAMS = {
  grade_pct:        [-5.29, -10.0, 2.0,  0.1,  '%',      'geom',    'True road slope (+ up / − down)', 'measured', 'Measured from Copernicus DEM along OSRM highway polyline'],
  horizon_deg:      [3.5,   -6.0,  12.0, 0.2,  '°',      'ours',    'Occluded horizon reference tilt', 'ours',     'Apparent horizon angle framed by surrounding ridge/skyline'],
  mass_kg:          [1650,  800,   3500, 50,   'kg',     'ours',    'Vehicle mass',                    'ours',     'SUV / passenger sedan curb + passengers'],
  c_rr:             [0.012, 0.006, 0.025,0.001,'—',      'sourced', 'Tyre rolling resistance C_rr',    'sourced',  'Asphalt passenger tyres 0.010–0.015 (SAE)'],
  cda_m2:           [0.72,  0.40,  1.40, 0.02, 'm²',     'sourced', 'Aerodynamic drag area C_d·A',     'sourced',  'Typical car/SUV drag area'],
  air_density:      [0.88,  0.75,  1.25, 0.02, 'kg/m³',  'sourced', 'Air density ρ',                   'sourced',  '~0.88 kg/m³ at 3,300 m Ladakh vs. 1.22 kg/m³ sea level'],
  headwind_kmh:     [0,     -25,   35,   1,    'km/h',   'ours',    'Headwind (+ opposes roll)',       'ours',     'Wind component opposing coasting direction'],
  roll_dist_m:      [200,   50,    500,  10,   'm',      'ours',    'Coasting segment length',         'ours',     'Observed neutral-gear roll distance'],
};

export function defaults(site = null) {
  const o = {};
  for (const [k, v] of Object.entries(PARAMS)) o[k] = v[0];
  if (site) {
    o.grade_pct = site.measured_grade_pct;
    o.horizon_deg = site.id === 'ladakh' ? 3.5 : site.id === 'aragats' ? 2.0 : 2.2;
    o.air_density = site.lat > 33 && site.road_start_m > 2500 ? 0.88 : 1.22;
  }
  return o;
}

export function evaluate(site, p = defaults(site)) {
  const g = 9.80665;
  const thetaRad = Math.atan(p.grade_pct / 100); // negative = downhill in direction of travel
  const trueAngleDeg = (thetaRad * 180) / Math.PI;
  // Downhill force positive along travel direction: -m * g * sin(theta)
  const gravForceN = -p.mass_kg * g * Math.sin(thetaRad);
  const rrForceN = p.mass_kg * g * p.c_rr * Math.cos(thetaRad);
  const netStartN = gravForceN - rrForceN;
  const a0 = netStartN / p.mass_kg;

  const windMs = p.headwind_kmh / 3.6;
  const stepM = 2.0;
  const nSteps = Math.max(1, Math.round(p.roll_dist_m / stepM));
  let v = 0;
  let tSec = 0;
  const curve = [{ x_m: 0, v_kmh: 0 }];

  for (let i = 0; i < nSteps; i++) {
    const vAir = v + windMs;
    const dragN = 0.5 * p.air_density * p.cda_m2 * vAir * Math.abs(vAir);
    const fNet = gravForceN - rrForceN - dragN;
    const a = fNet / p.mass_kg;
    const v2 = v * v + 2 * a * stepM;
    if (v2 <= 0) {
      v = 0;
      break;
    }
    const vNext = Math.sqrt(v2);
    tSec += (2 * stepM) / Math.max(0.1, v + vNext);
    v = vNext;
    if ((i + 1) % 5 === 0 || i === nSteps - 1) {
      curve.push({ x_m: Math.round((i + 1) * stepM), v_kmh: +(v * 3.6).toFixed(2) });
    }
  }

  // Perceived slope relative to occluded horizon tilt (positive = appears uphill!)
  const apparentDeg = p.horizon_deg - Math.abs(trueAngleDeg) * (trueAngleDeg < 0 ? 1 : -1);
  // Wait: if true road slopes DOWN (-3.0°), and viewer takes a +3.5° tilted ridge frame as "level",
  // the road appears tilted relative to that tilted frame: if backdrop slopes down MORE or rises gently,
  // standard Proffitt formula: perceived = true_angle_deg - horizon_tilt_deg? Wait:
  // If road = -3.0 deg and horizon reference frame = -5.5 deg (valley drops away behind), perceived = -3.0 - (-5.5) = +2.5 deg uphill.
  // If road = -3.0 deg and mountain slope in front rises +6 deg, human eye partially aligns vertical to mountain slope -> perceived = +2.5 deg uphill!
  // Let's report explicit |perceived_uphill_deg| = max(0, p.horizon_deg - Math.abs(trueAngleDeg)) when horizon_deg > 0 or explicit signed difference:
  const perceivedUphillDeg = p.horizon_deg + trueAngleDeg; // e.g. +3.5 + (-3.03) = +0.47 deg or if ridge +5 -> +2.0 deg uphill

  // Hypothetical magnetic force needed if the car were ACTUALLY climbing a +|perceived| slope
  const reqClimbRad = Math.atan(Math.max(0.015, Math.abs(p.grade_pct) / 100));
  const reqMagForceN = p.mass_kg * g * (Math.sin(reqClimbRad) + p.c_rr);
  const rollsDownhill = a0 > 0 && v > 0.2;

  // Minimum downhill grade (%) to overcome C_rr + zero-wind static friction
  const minDownhillPct = p.c_rr * 100;

  return {
    site,
    p,
    trueAngleDeg,
    apparentUphillDeg: perceivedUphillDeg,
    gravForceN,
    rrForceN,
    a0,
    rollsDownhill,
    finalSpeedKmh: v * 3.6,
    timeSec: tSec,
    reqMagForceKn: reqMagForceN / 1000,
    minDownhillPct,
    curve,
  };
}
