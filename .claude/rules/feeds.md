---
paths:
  - "src/app/{40,50,60,70,80,81,82,83,84,85}-*.js"
  - "src/app/00-core.js"
---

# Feed loaders

- Fetch with `getJSON(url, timeoutMs, asText, opts)`. Pass `KEEP` for large responses worth falling back to.
- Call `setStatus(source, 'load')` first, then `okStatus(source, data)` or `setStatus(source, 'err', errNote(e))`. Wrap the whole loader in `try`/`catch`; nothing may throw past it.
- Build items as plain objects with `layer`, `id`, `title`, `lat`, `lon`, `v` (from `ll(lat, lon, radius)`), `size` and `alpha`, then call `applyItems(layer, items)`.
- Validate every field from a provider: finite numbers for coordinates, `safeUrl()` for links, `esc()` before any text reaches HTML.
- A provider must be public, keyless and CORS-open. Add a backup with `firstOf` when a second trustworthy provider exists.
- Register the source in `SOURCES`, credit it in `README.md` and `NOTICE.md`, and add a stand-in response to `tests/smoke.js`.

## NASA satellite views

- A view is an entry in `OVERLAYS` (`src/app/00-core.js`). Before adding or changing one, check the layer name against NASA's service (an unknown name answers `LayerNotDefined`), find how many days behind it runs, and read its colour table at `gibs.earthdata.nasa.gov/colormaps/v1.3/`.
- Use only instruments with years ahead of them. Nothing may depend on Terra, Aqua or Aura.
- A measurement made by one satellite is asked for by date (`days` of 1 or more), never as "newest": that is what lets a silent satellite be noticed and a spare take over.
- If NASA paints the measurement over the whole globe, it needs a recolouring in `OVER_TONE` that clears the "almost none" colour, with a case in `tests/tones.js`. A recolouring must leave colours it does not expect untouched.
- Add the layer to `tests/gibs-standin.js` with its real delay and colours, and run `node tests/smoke.js ok views`.

## CelesTrak

- Never call `getJSON` on a celestrak.org address. Use `celestrak(url, timeoutMs, asText, listName)` in `src/app/50-space.js`, or `fetchGP(query, maxAge, maxStale)` for orbit lists.
- CelesTrak refuses a list asked for twice in two hours and shuts out addresses that keep asking. The gate spaces requests, never retries, remembers refusals across reloads and falls back to the saved copy. Do not add a retry, a second format or a shorter cache around it.
- After changing anything that talks to CelesTrak, run `node tests/smoke.js ok limits`.

## Photographs

- A view sent as JPEG (`fmt: 'jpeg'`) is black where there is no picture. Never lay that black over the globe: `overCompose` clears it on every day and feathers the edge. A place with no picture must show the ordinary globe.

## Money and country figures

- A map that colours every country by one figure is an `OVERLAYS` entry with an `eco` field. It needs a line in `WANTED` in `tools/make-economy.py` (then run it, so the built-in copy has the figure), bounds in `ECO_SANE`, and words in `ECO_SAY`, `ECO_NUM` and `ECO_UNIT`. Give it the group Economy only if it is about money: that is what puts it in Finance mode. Run `node tests/smoke.js ok world` and `ok finance`.
- Say in the map's text who makes the figure when it is not the World Bank itself (the United Nations, the International Labour Organization), and what it leaves out.
- Country figures come from the World Bank only, with the built-in copy behind it. Exchange rates and coin prices go through `firstOf` with their backups, and every answer through `fxShape` or the checks in `ecoLoad`. Do not show a number that has not passed a check.
- Do not add share prices, indices or metals unless a reputable service offers them to a browser without a key. None did when this was written.
- Everything the Finance panels say about the world (the typical country, the middle half, a country's place, the world's sum) is worked out from the figures held, by `ecoSpread`, `ecoPlace` and `finWorld`. The test works the typical country and the world's sum out again on its own and compares.
- After changing anything in `src/app/85-finance.js`, run `node tests/smoke.js ok finance`, `backup finance` and `offline finance`, the first of them at phone size too.

