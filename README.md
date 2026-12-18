# Magnetic Hill & Gravity Hills · DEM Audit

**Do cars really roll uphill at Ladakh's Magnetic Hill?**

An open Copernicus DEM & rolling-resistance audit of Ladakh's NH-1 Magnetic Hill and four global gravity hills (Moncton Canada, Electric Brae Scotland, Spook Hill USA, Mount Aragats Armenia).

Site: https://sanh2o.github.io/magnetic-hill-ladakh-dem/

## Run & verify locally

```bash
node --test tests/*.test.mjs
node scripts/results.mjs
python3 scripts/qa_domain.py
python3 -m http.server -d web 8000
```

## Licence

Code: MIT. Text, figures, and derived data: CC BY 4.0. Road geometries © OpenStreetMap contributors (ODbL). Copernicus DEM © ESA. See [`LICENSE`](LICENSE).
