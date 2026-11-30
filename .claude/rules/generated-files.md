---
paths:
  - "index.html"
  - "assets/**"
  - "tests/sky-ref.json"
---

# Generated files

- `index.html` is written by `node tools/build.js`. Never edit it directly: change `src/` and rebuild.
- `assets/cables.json` and `assets/nuclear.json` are written by `python3 tools/make-data.py` from the raw files in `data/`. Change the script or the raw data, not the output.
- `assets/energy.json` is written by `python3 tools/make-energy.py` from `data/energy-plants.csv`, `data/energy-pipelines.geojson` and `data/energy-lng.csv`. Those three are themselves written by the same script, run with `--from DIR`, out of Global Energy Monitor's own files, which are too big to keep here. Do not edit any of the four by hand: change the cut-offs in the script and run it again.
- `assets/world.json` is written by `python3 tools/make-world.py` from `data/world.json`; `assets/economy.json` by `python3 tools/make-economy.py` from `data/economy.csv`.
- `assets/stars.b64` is written by `python3 tools/make-stars.py` from `data/stars.csv`.
- `tests/sky-ref.json` is written by `python3 tools/make-sky-ref.py`, which needs PyEphem. It holds an independent program's answers for the sky test, so never edit a number in it to make a test pass.
- `assets/land.b64` is written by `node tools/landmask.js`, and it and `assets/surf.jpg` are then completed at the South Pole by `python3 tools/fill-pole.py`. If either file is ever replaced, run `fill-pole.py` again.
- The other files in `assets/` are embedded map data. Leave them alone unless asked.
