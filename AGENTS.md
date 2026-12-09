# FarSight: instructions for coding agents

FarSight is a live 3D globe of what is happening on the planet, shipped as **one HTML file** with no backend, no API keys and no tracking. The browser calls each public data provider directly.

This file is the single source of truth for any AI agent working here. People-facing docs: [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Commands

```bash
node tools/build.js                 # src/ + assets/  ->  index.html (no dependencies)
node --check .build/app.check.js    # syntax check of the joined program
python3 -m http.server 8080         # serve locally at http://localhost:8080
python3 tools/make-data.py          # rebuild assets/cables.json and assets/nuclear.json from data/
python3 tools/make-energy.py        # rebuild assets/energy.json from the extracts in data/ (add --from DIR to start again from Global Energy Monitor's files)
python3 tools/make-airports.py      # rebuild assets/airports.json from data/airports.csv (add --from DIR to start again from OurAirports' files)
python3 tools/make-stars.py         # rebuild assets/stars.b64 from data/stars.csv
python3 tools/make-world.py         # rebuild assets/world.json (country shapes) from data/world.json
python3 tools/make-economy.py       # rebuild assets/economy.json (built-in World Bank figures) from data/economy.csv
python3 tools/fill-pole.py          # only after replacing assets/surf.jpg or assets/land.b64: fills the South Pole again

npm install && npx playwright install chromium   # once, for tests only
node tests/tones.js                 # NASA view recolouring against NASA's colour tables; no browser needed
node tests/smoke.js ok quake        # expect "errors: none"
node tests/smoke.js ok sky          # the Sun, Moon, stars and station passes against PyEphem's answers
node tests/smoke.js ok finance      # Finance mode end to end; also `backup finance` and `offline finance`
node tests/smoke.js ok world        # the country maps outside Finance mode, and a country in numbers
node tests/smoke.js ok audit        # a picture of every panel, tab and card, and three checks on their layout
node tests/smoke.js ok loader       # the loading screen itself: the name on the horizon, its light, its ticks and the Details panel; run it with REDUCED=1 as well
node tests/smoke.js ok details      # the Details panel while the feeds come in, and the globe waiting for it
node tests/smoke.js ok skip         # the way in from the loading screen; run it with REDUCED=1 as well
node tests/smoke.js offline boot

node tests/smoke.js ok readme && python3 tools/readme-shots.py   # retake the pictures in README.md (needs Pillow)
```

## Rules that must not be broken

1. **Never edit `index.html` by hand.** It is generated. Edit `src/`, run the build, and commit the rebuilt `index.html` in the same commit. CI fails if they differ.
2. **One file, no server.** The app must keep working opened from disk (`file://`). No backend, proxy, bundler, framework or runtime dependency. Libraries load only from the CDNs already allowed by the Content-Security-Policy in `src/index.html`.
3. **Sources are public, keyless and browser-reachable.** A new source needs no key or account, sends CORS headers, and comes from a publisher people can trust. If you cannot confirm it answers a browser, say so plainly; never present it as working.
4. **Feeds fail quietly.** Every loader reports through `setStatus`, never throws past it, and never blocks another feed. Prefer a backup provider or a saved copy over an error.
5. **Leave what works alone.** Make the smallest change that does the job. Do not refactor, rename or "tidy" code that was not part of the request, and recheck what already worked.
6. **Do not bring back aircraft, ships, trains or bike sharing.** They were removed on purpose.
7. **Cameras and people.** Only cameras a public agency publishes as open data. Nothing that identifies or tracks a private person.
8. **Data keeps its licence.** The cable map is CC BY-NC-SA 4.0 and the reactor list is ODbL; the MIT licence covers code only. Every source is credited in the app's Sources tab, `README.md` and `NOTICE.md`.

## Ask before you do any of these

- Add a dependency, a CDN, or any new external host.
- Remove a data source or a layer, or change which layers are on by default.
- Change the brand: name, mark, wordmark, colours.
- Change anything in `LICENSE`, `NOTICE.md` or a licence statement.
- Commit, tag, push or publish.

## Design and writing

- The globe is monochrome; colour is for data. A new layer gets one colour and one shape nothing else uses.
- Interface text is plain words a newcomer understands: no jargon, sentence case, British spelling (colour, licence, kilometre).
- Dark, quiet, information-dense, in the spirit of Apple and JetBrains interfaces. Motion is smooth and has a purpose.
- Respect `prefers-reduced-motion`, and check phone width as well as desktop.
- Nothing in the interface appears, goes or changes size in one jump. Show the right-hand panel's changes through `inspMorph` (or `inspGrow` for a card filling in) and let an element leave through `fadeAway`; move with `translate`, not `transform`, in keyframes; then run `node tests/smoke.js ok smooth` at both sizes.
- On the loading screen, whatever moves while feeds arrive moves by `transform` or `opacity` alone, and nothing inside a mask carries a blur, glow or shadow (it would be cut off square). Where the name stands is worked out twice, in `style.css` for the first paint and in `stagePlace` for the planet: change both together; `node tests/smoke.js ok loader` compares them.
- A panel that scrolls carries the `scroll` class and nothing more: the thin scrollbar, equal insets either side and the foot that fades while there is more below all come with it. Do not rebuild any of them by hand.
- Chrome stays neutral. The one accent outside the data is the gold of Finance mode (`#ffd27a`): the chosen map, an open exchange, the tape.
- Words that only make sense with a keyboard go in `<span class="desk">`, because key caps are hidden on a phone.

## Code style

- Plain JavaScript, no modules and no build-time transforms. Scripts in `src/app/` are joined in name order into one scope, so a later file may use anything an earlier one declares.
- Two-space indentation, single quotes, semicolons. Long lines are normal in this codebase; do not reflow them.
- Comments say why, in plain words. Escape anything from a feed with `esc()` before it reaches the page, and pass URLs through `safeUrl()`.

## Where things live

| Path | What |
|---|---|
| `src/app/00-core.js` | Helpers, fetching, storage, the `LAYERS` registry, the list of views (`OVERLAYS`), and the astronomy: `subsolar`, `moonInfo`, `moonNext`, `seasonNext`, `planetsAt` |
| `src/app/10-scene.js` | three.js scene, shaders, markers, lines, picking |
| `src/app/30-ui.js` | `SOURCES`, selection, detail cards (`DETAILS`), the Guide and `guideFold`, which gathers its parts under headings that open, the Layers tab, its group switches (`grpMark`) and the folding of a group into one row of markers (`foldGroup`), the phone's sheet and its two heights (`setSheet`), `scrollFeet`, which keeps the fading foot of every scrolling panel, the movements of the interface (`ghostOf`, `inspMorph`, `inspGrow`, `fadeAway`, `flipList`), the names on the globe (`refreshLabels`, `placeLabels`), and the Right now panel, whose figures are changed in place (`summaryFrame`, `pulseData`, `pulsePaint`) |
| `src/app/32-cue.js` | The label that names the control under the pointer or the keyboard's focus. It is made from the control's `title`: give a new control a `title`, with its key in brackets at the end if it has one, and it has a cue |
| `src/app/35-sky.js` | The real stars, the five planets, the Moon and the Sun's glare; the Moon's and the planets' cards; `seeSky`, the camera move that brings one into view |
| `src/app/40` … `85` | Feed loaders, one file per family. `50-space.js` also holds `celestrak` (the only way to ask CelesTrak for anything) and `stationPasses` |
| `src/app/81-views.js` | The NASA satellite views: which days to fetch, fallbacks, the recolouring (`OVER_TONE`), the legend and the sharper zoom window. The list of views is `OVERLAYS` in `00-core.js` |
| `src/app/82-infra.js`, `83-cams.js`, `84-energy.js`, `84-hubs.js` | Cables and nuclear sites; live cameras; power stations, gas pipelines and LNG terminals; airports |
| `src/app/85-finance.js` | Money: the economy maps (drawn here from country shapes and World Bank figures), exchange rates with their backups and checks, the stock exchanges, and Finance mode: its opening and music, its two panels (`finMeasure`, `finWorld`, `finMarkets`, `finMoney`, written by `financePaint`) and a country's whole sheet (`ecoProfile`). Also the country maps that are not about money (`WORLD_VIEWS`) and a country in numbers (`worldProfile`) |
| `src/app/85-trend.js` | Over the years: a country's figure for the measure on the globe, year by year (`trendSync` is called whenever a card or the map changes) |
| `src/app/86-open.js`, `87-music.js`, `88-tour.js` | Loading screen and going live, tour music, tour mode |
| `src/app/89-cinema.js` | Cinema mode, saving a picture, the link to a view, keyboard shortcuts |
| `src/app/90-main.js` | Wiring, scheduler (`sched`), start-up steps (`BOOT`), frame loop |
| `src/index.html` (`#wm`), `docs/brand/` | The wordmark, drawn as outlines and reused wherever the name appears; the mark, icon and banner |
| `assets/`, `data/` | Embedded map data, and the raw files it is built from |
| `tools/` | `build.js` (the build), `make-data.py` (cables and reactors), `make-energy.py` (power stations and pipelines), `make-airports.py` (airports), `make-stars.py` (the star catalogue), `make-world.py` and `make-economy.py` (country shapes and the built-in World Bank figures), `make-sky-ref.py` (writes `tests/sky-ref.json` with PyEphem), `landmask.js` and `fill-pole.py` (the land dots and the South Pole), `readme-shots.py` (the pictures in `README.md`) |
| `tests/smoke.js`, `tests/gibs-standin.js`, `tests/tones.js`, `tests/sky-ref.json` | Headless tests with stand-in feeds; the stand-in for NASA's image service; the recolouring check; PyEphem's answers for the sky test |

Adding a layer is described step by step in `CONTRIBUTING.md`.

## Done means

- `node tools/build.js` ran and `node --check .build/app.check.js` passes.
- The relevant smoke tests print `errors: none`, at desktop and phone size.
- `index.html` is rebuilt and staged with the source change.
- New sources are credited in `README.md` and `NOTICE.md`, and have a stand-in in `tests/smoke.js`.
- If the interface changed where a visitor can see it, `node tests/smoke.js ok audit` and `node tests/smoke.js ok polish` pass at both sizes, you have looked at its pictures, and the pictures in `README.md` are retaken if they no longer show the app as it is.
- Your report says exactly what was checked and what was not. The tests use stand-in data: they cannot show real feeds, real video, sound, full-speed motion, or a real finger on a real phone.
- Run the tests one at a time. Side by side on a small machine they are slower in all, and the ones that time things can fail.

## Commits and releases

- Conventional Commits, imperative, 50 characters or fewer: `feat(layers): add tide gauges`, `fix(cams): fall back when a stream stalls`, `docs(readme): update credits`.
- One idea per commit.
- Releases are tagged `vMAJOR.MINOR.PATCH`. Update `CHANGELOG.md` and the version in `package.json` in the release commit.
