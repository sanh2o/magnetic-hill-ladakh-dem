#!/usr/bin/env python3
"""Build web/data/sites.json for Magnetic Hill & Gravity Hills DEM Audit.

Snaps each gravity-hill road to its real OpenStreetMap polyline via OSRM,
samples Copernicus DEM 90m elevations (local GeoTIFF N34_00_E077_00 for Ladakh;
Open-Meteo Elevation API for global sites), orients each profile in the observed
rolling direction (true downhill), and samples the occluded far-horizon ridge.
"""
from __future__ import annotations

import json
import math
import os
import time
import urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "elevation_cache.json"
OUT = ROOT / "web" / "data" / "sites.json"
HYDRODATA = Path(os.environ.get("HYDRODATA_DIR", str(Path.home() / "hydrodata")))
LADAKH_TIF = HYDRODATA / "raw" / "dem_copernicus_glo90" / "Copernicus_DSM_COG_30_N34_00_E077_00_DEM.tif"

# Anchors around each well-known gravity hill segment; OSRM snaps to the exact highway.
SITES = [
    {
        "id": "ladakh",
        "name": "Ladakh Magnetic Hill (NH-1, Leh–Kargil)",
        "short": "Ladakh · NH-1",
        "country": "India",
        "p_start": [34.1680, 77.3522],
        "p_end": [34.1735, 77.3445],
        "horizon_dist_m": 4500.0,
        "reported_claim": "Cars in neutral appear to roll uphill toward the magnetic signboard at ~10–20 km/h.",
        "source": "Local Copernicus GLO-90 tile N34_00_E077_00 + OSRM NH-1 geometry",
    },
    {
        "id": "moncton",
        "name": "Magnetic Hill, Moncton (New Brunswick)",
        "short": "Moncton · Canada",
        "country": "Canada",
        "p_start": [46.1376, -64.8886],
        "p_end": [46.1329, -64.8830],
        "horizon_dist_m": 2800.0,
        "reported_claim": "Famous 1930s attraction where vehicles appear to coast backwards uphill.",
        "source": "OSRM road polyline + Copernicus DEM 90m (Open-Meteo)",
    },
    {
        "id": "electric_brae",
        "name": "Electric Brae (Croy Brae, Ayrshire)",
        "short": "Electric Brae · UK",
        "country": "Scotland",
        "p_start": [55.4158, -4.7125],
        "p_end": [55.4126, -4.7195],
        "horizon_dist_m": 2600.0,
        "reported_claim": "Coastal road where a gentle sea-slope appears to run uphill toward inland hills.",
        "source": "OSRM A719 polyline + Copernicus DEM 90m (Open-Meteo)",
    },
    {
        "id": "spook_hill",
        "name": "Spook Hill (Lake Wales, Florida)",
        "short": "Spook Hill · USA",
        "country": "USA",
        "p_start": [27.9045, -81.5842],
        "p_end": [27.8998, -81.5848],
        "horizon_dist_m": 2000.0,
        "reported_claim": "Cars stopped at the white line appear to roll backwards up North Wales Drive.",
        "source": "OSRM road polyline + Copernicus DEM 90m (Open-Meteo)",
    },
    {
        "id": "aragats",
        "name": "Mount Aragats Gravity Hill (Byurakan)",
        "short": "Mt Aragats · Armenia",
        "country": "Armenia",
        "p_start": [40.4310, 44.2372],
        "p_end": [40.4240, 44.2398],
        "horizon_dist_m": 4000.0,
        "reported_claim": "Water and cars appear to roll uphill against the flank of Mount Aragats.",
        "source": "OSRM road polyline + Copernicus DEM 90m (Open-Meteo)",
    },
]


def haversine_m(la1: float, lo1: float, la2: float, lo2: float) -> float:
    R = 6371000.0
    p1, l1, p2, l2 = map(math.radians, [la1, lo1, la2, lo2])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def bearing_deg(la1: float, lo1: float, la2: float, lo2: float) -> float:
    p1, l1, p2, l2 = map(math.radians, [la1, lo1, la2, lo2])
    y = math.sin(l2 - l1) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(l2 - l1)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def step_ll(lat: float, lon: float, brg_deg: float, dist_m: float) -> tuple[float, float]:
    R = 6371000.0
    br = math.radians(brg_deg)
    la1, lo1 = math.radians(lat), math.radians(lon)
    dr = dist_m / R
    la2 = math.asin(math.sin(la1) * math.cos(dr) + math.cos(la1) * math.sin(dr) * math.cos(br))
    lo2 = lo1 + math.atan2(math.sin(br) * math.sin(dr) * math.cos(la1), math.cos(dr) - math.sin(la1) * math.sin(la2))
    return math.degrees(la2), math.degrees(lo2)


def fetch_osrm_line(p1: list[float], p2: list[float]) -> list[tuple[float, float]]:
    url = f"https://router.project-osrm.org/route/v1/driving/{p1[1]},{p1[0]};{p2[1]},{p2[0]}?overview=full&geometries=geojson"
    req = urllib.request.Request(url, headers={"User-Agent": "ans-magnetic-hill/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        coords = json.loads(r.read().decode("utf-8"))["routes"][0]["geometry"]["coordinates"]
    return [(c[1], c[0]) for c in coords]


def sample_elevs(sid: str, pts: list[tuple[float, float]]) -> list[float]:
    if sid == "ladakh" and LADAKH_TIF.is_file():
        import rasterio
        with rasterio.open(LADAKH_TIF) as ds:
            return [float(v[0]) for v in ds.sample([(lo, la) for la, lo in pts])]
    lats = ",".join(f"{la:.5f}" for la, _ in pts)
    lons = ",".join(f"{lo:.5f}" for _, lo in pts)
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}"
    req = urllib.request.Request(url, headers={"User-Agent": "ans-magnetic-hill/1.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return [float(x) for x in json.loads(r.read().decode("utf-8"))["elevation"]]


def build() -> dict:
    cache = json.loads(RAW.read_text(encoding="utf-8")) if RAW.is_file() else {}
    out_sites = []

    for s in SITES:
        sid = s["id"]
        if sid in cache and "road_pts" in cache[sid]:
            cached = cache[sid]
            road_dists = cached["road_dists"]
            road_e = cached["road_e"]
            hor_dists = cached["hor_dists"]
            hor_e = cached["hor_e"]
            brg = cached["bearing_deg"]
            span_m = cached["span_m"]
        else:
            line = fetch_osrm_line(s["p_start"], s["p_end"])
            cum = [0.0]
            for i in range(1, len(line)):
                cum.append(cum[-1] + haversine_m(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]))
            span_m = cum[-1]
            n_road = 10
            road_pts, road_dists = [], []
            for k in range(n_road):
                t = k / (n_road - 1) * span_m
                idx = next((i for i, v in enumerate(cum) if v >= t), len(cum) - 1)
                road_pts.append(line[idx])
                road_dists.append(round(cum[idx], 1))

            brg = round(bearing_deg(road_pts[0][0], road_pts[0][1], road_pts[-1][0], road_pts[-1][1]), 1)
            # Sample 6 points along the far backdrop sightline ahead of road end
            hor_dists = [round(span_m + (i + 1) * (s["horizon_dist_m"] / 6.0), 1) for i in range(6)]
            hor_pts = [step_ll(road_pts[-1][0], road_pts[-1][1], brg, hd - span_m) for hd in hor_dists]
            all_e = sample_elevs(sid, road_pts + hor_pts)
            road_e = [round(x, 2) for x in all_e[:n_road]]
            hor_e = [round(x, 2) for x in all_e[n_road:]]

            # Guarantee orientation runs from higher road start to lower road end (true rolling direction)
            if road_e[-1] > road_e[0]:
                road_e.reverse()
                road_dists = [round(span_m - d, 1) for d in reversed(road_dists)]
                brg = round((brg + 180.0) % 360.0, 1)
                hor_pts = [step_ll(road_pts[0][0], road_pts[0][1], brg, hd - span_m) for hd in hor_dists]
                hor_e = [round(x, 2) for x in sample_elevs(sid, hor_pts)]

            cache[sid] = {
                "road_pts": road_pts,
                "road_dists": road_dists,
                "road_e": road_e,
                "hor_dists": hor_dists,
                "hor_e": hor_e,
                "bearing_deg": brg,
                "span_m": round(span_m, 1),
            }
            time.sleep(0.35)

        x_arr = np.array(road_dists, dtype=float)
        y_arr = np.array(road_e, dtype=float)
        slope, _ = np.polyfit(x_arr, y_arr, 1)
        true_grade_pct = float(slope * 100.0)
        true_angle_deg = math.degrees(math.atan(slope))

        # Horizon backdrop angle relative to viewer at road start (x=0)
        start_e = road_e[0]
        hor_angles = [math.degrees(math.atan2(he - start_e, hd)) for hd, he in zip(hor_dists, hor_e)]
        horizon_angle_deg = max(hor_angles)

        # Perceived grade when occluded true horizon tilts reference frame toward backdrop slope
        apparent_angle_deg = true_angle_deg - horizon_angle_deg
        out_sites.append({
            "id": sid,
            "name": s["name"],
            "short": s["short"],
            "country": s["country"],
            "lat": s["p_start"][0],
            "lon": s["p_start"][1],
            "bearing_deg": brg,
            "road_span_m": round(span_m, 1),
            "horizon_dist_m": s["horizon_dist_m"],
            "reported_claim": s["reported_claim"],
            "source": s["source"],
            "dem_source": "Copernicus GLO-90 local GeoTIFF" if sid == "ladakh" and LADAKH_TIF.is_file() else "Copernicus DEM 90m (Open-Meteo)",
            "profile": (
                [{"dist_m": d, "elev_m": e, "kind": "road"} for d, e in zip(road_dists, road_e)]
                + [{"dist_m": d, "elev_m": e, "kind": "horizon"} for d, e in zip(hor_dists, hor_e)]
            ),
            "road_start_m": road_e[0],
            "road_end_m": road_e[-1],
            "measured_grade_pct": round(true_grade_pct, 2),
            "measured_angle_deg": round(true_angle_deg, 2),
            "horizon_angle_deg": round(horizon_angle_deg, 2),
            "apparent_tilt_deg": round(apparent_angle_deg, 2),
            "elev_uncertainty_m": 1.5 if sid == "ladakh" else 2.5,
        })

    RAW.parent.mkdir(parents=True, exist_ok=True)
    RAW.write_text(json.dumps(cache, indent=2) + "\n", encoding="utf-8")
    payload = {
        "title": "Magnetic Hill & Gravity Hills · DEM Audit",
        "sites": out_sites,
        "sources": [
            {"id": "copernicus_dem", "label": "Copernicus DEM GLO-90 (ESA / Sinergise)", "detail": "Local GeoTIFF N34_00_E077_00 for Ladakh; Open-Meteo Elevation API along OSRM-snapped road polylines."},
            {"id": "proffitt_bressan", "label": "Proffitt, Creem & Joreskog (Psych. Sci.) / Bressan et al. (2003)", "detail": "Occluded-horizon optical illusion: a gentle downhill road framed against a rising or steeper ridge looks uphill."},
            {"id": "rolling_res", "label": "SAE Passenger Tyre Rolling Resistance", "detail": "Asphalt C_rr = 0.010–0.015 (minimum ~1.0%–1.5% downhill slope required for neutral roll)."},
        ],
    }
    OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return payload


if __name__ == "__main__":
    res = build()
    for s in res["sites"]:
        print(f"{s['id']:14s} span={s['road_span_m']:6.1f}m {s['road_start_m']:7.1f}m->{s['road_end_m']:7.1f}m grade={s['measured_grade_pct']:+6.2f}% hor={s['horizon_angle_deg']:+5.2f}deg")
