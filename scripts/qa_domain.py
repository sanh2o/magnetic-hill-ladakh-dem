#!/usr/bin/env python3
"""Domain QA invariants for Magnetic Hill & Gravity Hills DEM Audit."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "web" / "data" / "sites.json").read_text(encoding="utf-8"))

assert len(DATA["sites"]) == 5
for s in DATA["sites"]:
    assert s["road_span_m"] > 200
    assert s["measured_grade_pct"] < 0, f"{s['id']} should slope downhill"
    road_pts = [p for p in s["profile"] if p["kind"] == "road"]
    assert len(road_pts) >= 8
    for p in road_pts:
        assert -100 < p["elev_m"] < 6000
print("OK: all 5 DEM site profiles valid & downhill in rolling direction")
