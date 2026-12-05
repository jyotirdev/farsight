# Smoke tests

`smoke.js` opens the built `index.html` in headless Chromium at desktop and phone size. The libraries the page loads from CDNs are served from `node_modules`, and every live feed is answered with stand-in data in the real response shape, so the parsing and drawing code runs without the network.

```bash
npm install
npx playwright install chromium
node tools/build.js

node tests/smoke.js ok quake            # select an earthquake
node tests/smoke.js offline boot        # no network at all
node tests/smoke.js ok tour phone       # tour mode at phone size
```

Each run ends with a line such as `desktop ok quake errors: none`. Screenshots are written to `tests/out/`.

## Arguments

`node tests/smoke.js <mode> [action] [desktop|phone]`

| Mode | Simulates |
|---|---|
| `ok` | Every provider answers |
| `offline` | No network |
| `backup` | The first-choice providers are down, so backups are used |
| `nocors` | Some providers refuse the browser, and CelesTrak does not answer at all |

| Action | Exercises |
|---|---|
| `boot` | The loading sequence, captured at the times in `BOOT_AT` (milliseconds) |
| `open` | The loading screen held at the moments in `OPEN_AT` (seconds into it), then the planet going live held at the moments in `OPEN_EXIT` (seconds after) |
| `skip` | The way in, in real time: how the loading screen frames the planet, the visitor skipping ahead, and the ordinary view handed back exactly once the planet has risen. Also run with `REDUCED=1` |
| `fatal` | The page cannot start (the 3D engine never arrives): the loading screen is cleared down to the name, and the reason is said under it |
| `tour` | Tour mode. `TOUR_SMOOTH=all` simulates a full lap and reports camera smoothness |
| `tourin` | The tour buttons at rest and under the pointer (it prints how the play disc sits in each), then the first moments of a tour with the fades and the launch ring held at the instants in `TOURIN_AT` (milliseconds), then paused, left and back. `TOURIN_TOP=1` uses the button beside the name |
| `tourwarm` | Whether the music is ready before the press, and how long the press and the click each hold the page up. `WARM_KEY=1` starts with the T key, `WARM_NOGESTURE=1` plays a visitor who has not clicked anything yet |
| `tourprof` | The start of a tour on a pretend 60 Hz clock: the speed of the ground across the screen frame by frame, and the largest jolt |
| `tourcpu` | What the page's own code spends its time on during the first seconds of a tour |
| `musictest` | Loudness of the tour music, and two tours sharing one echo, rendered faster than real time |
| `quake`, `iss`, `sat`, `orbit`, `launch`, `news`, `radio` | Selecting one item of that kind |
| `place`, `search` | The card for any place, with the space station passes it lists (it finds a city that has one this week and follows it to the station), and the search box |
| `nuclear`, `cable`, `camlive`, `infra` | Nuclear sites, undersea cables, the camera viewer, and the infrastructure group |
| `toggle` | Layer switches worked with a real pointer: a press on the switch or the name flips it, and on the earthquake row the hour, day or week list neither steals the press nor flips the switch |
| `energy` | Power stations, LNG terminals and gas pipelines: off at first, unpacked when switched on, their cards, a pipeline under the pointer, search, and off again |
| `airports` | The airports: off at first, unpacked when switched on, three cards read against the source (codes, runways, height above and below the sea), search by ticket code, name and town, and the card closing when the layer goes off |
| `zoom`, `overlay` | Zooming, and one NASA satellite view |
| `views` | Every NASA view in turn (or the ones in `VIEW=a,b`): which layers and days it was built from, how many pictures it took, what the legend says, and a colour check: at a few places, is the colour on the globe the colour that was sent, after the page's recolouring? For true colour, whose stand-in has no picture north of 62 degrees as in winter, also that nothing is drawn there and that the picture fades out as it gets there |
| `fine` | The sharper window: zooms in on `LOOK=lat,lon` through the distances in `DIST` and reports the window fetched at each. With `GIBS_GRID=1` it also measures where ruled lines land on the globe, which must be within one dot of the picture |
| `sky` | The sky against PyEphem's answers in `sky-ref.json`: where the Sun, the Moon, the five planets and the fourteen brightest stars stand at six moments, each planet's distance, angle from the Sun and brightness, the next full and new moon, the next solstice or equinox and the Sun's distance, and a week of station passes over six cities. Then that neither the Sun nor Sirius shines through the Earth, that the Moon can be brought into view in open space, clicked, searched for and stood under, that the row of planets names exactly those on show and one of them can be found by name, brought into the open with its name beside it, clicked and stood under, and a picture of the Sun's glare beside the night side |
| `limits` | CelesTrak's limits. Reloads the page with saved lists fresh, then stale while CelesTrak answers 403, then with nothing saved, then while it is silent, counting the requests each time: one at most after a refusal, none while it rests, and the satellites still drawn from the saved copy |
| `cinema` | The keys, cinema mode (panels away, globe larger, buttons that fade when the pointer is still), a saved picture read back for its size, and the copied link |
| `linked` | Arriving by a link: run with `HASH=@lat,lon,distance,view` and it reads off the status bar that the globe came to rest on that exact place (within a degree and a half) and the view came on |
| `finance` | Finance mode: exchange hours against fourteen hand-worked moments, the country under seven points, the launch, the music and its button, the two panels either side of the globe with the ordinary summary out of the way (one sheet with two parts on a phone), the typical country and the world's sum worked out again from each country's own figure, the strip with a tick to a country, the whole list of exchanges and back, a newer World Bank figure replacing the built-in one while an impossible one and an empty one are refused, currency moves, all twenty-seven maps (the colour at eight countries against the colour each figure calls for, and the quick ring that brings each one in), an exchange card, a country's whole sheet at the head of its card and a measure picked from it, the tape clear of both panels, and that leaving puts every layer back. Run it as `backup finance` for the backups, `offline finance` for no network, and with `FIN_RELOAD=1` for a reload in mid-mode; on a phone, that a country's card lies over the Finance sheet and not under it |
| `world` | The twenty-two country maps that are not about money: each comes on from the list in Layers, colours eight countries as their figures call for, and says its source and year (the World Bank's answer with `ok`, the built-in copy with `backup` and `offline`); a slip in the World Bank's own figures is refused; a country in numbers opens from a place card and a measure picked there shows on the globe; and Finance mode still lists only its eighteen |
| `trend` | Over the years: with a country map on, a country's card draws that measure year by year; the pointer and the arrow keys read a year; the line follows the map, is put away for the currency map and for NASA's views, and shows in Finance mode. With `offline` and `backup` the card says the World Bank did not answer |
| `audit` | A picture of every part of the interface for looking at: each tab of the left panel at the top and scrolled, a card, a place, the search results, a NASA view, the copied-link note. It also checks the day length in a place card, a map found by name in the search box, and the <kbd>?</kbd> key. Three things are measured on the way: a panel's content is inset the same either side, no panel scrolls sideways, and a panel's foot is faded exactly when there is more below it |
| `polish` | The finishing touches, part by part (`POLISH=mode,cue,tabs,guide,sheet,search,layers,clock,system` runs only some): the Live and Finance switch and its thumb, with the top bar measured at six widths; the cue for eight controls, for a layer, by keyboard, and after a control is relabelled; the tabs' thumb; the Guide's two groups of parts and the <kbd>?</kbd> key; on a phone the sheet's two heights by tap and by pull, a solid card, a Now tab that scrolls to its foot, and the view buttons there; in the search box the marked result, the arrow keys, a layer switched and an action done from it, a list that keeps inside a short window, and a touch that does not take a result until it is a tap; Hide all, Show all and putting the layers back; the clock in both times; and the contrast of the faintest text, with more contrast and reduced transparency asked for through the browser. `EVAL='…'` prints the answer to a question put to the page. `POLISH=film` is asked for by name: it holds Finance mode's opening and its leaving at chosen moments (`FILM_IN`, `FILM_OUT`, in milliseconds) and takes a picture of each, checks that the switch stays above the opening, that leaving puts every layer back without moving the camera, and that a view that was on before the mode returns |
| `readme` | The pictures in `README.md`: an undersea cable found by name (`README_FIND` chooses another), the Moon, cinema mode and Finance mode on a desktop, and the globe and Finance mode on a phone. It renders at twice the pixel density; `python3 tools/readme-shots.py` then writes `docs/screenshots/` |
| `south` | The far south and the South Pole, and a count of land dots that are not sitting on the globe (it must be none) |

`DPR=3` renders at three times the pixel density, for looking closely at small things.

### NASA's image service

`tests/gibs-standin.js` answers the page's requests the way NASA GIBS does for the layers it uses: the area and day asked for, NASA's real colours, each layer's real publishing delay, an empty picture for a day with nothing, and an error for a layer it does not know. These make it misbehave:

| Setting | What it plays |
|---|---|
| `GIBS=down` | The service does not answer at all |
| `GIBS=stale` | Every layer is listed but has had nothing new for weeks |
| `GIBS_QUIET=layer,layer` | Those layers have had nothing new for weeks, so their spares should take over |
| `GIBS_GONE=layer,layer` | Those layers have been withdrawn, so a request naming them fails outright |
| `GIBS_GRID=1` | A line is ruled along every 15th meridian and parallel, for the `fine` test |

`node tests/tones.js` needs no browser: it runs the page's recolouring functions over the colours NASA uses for known amounts and fails if an amount that should be cleared is kept, or the other way round.

What these tests cannot show: real data, real video streams, sound, motion at full frame rate, and a real finger on a real phone (the phone runs here are a narrow window worked with a pointer; touches are sent by hand where they matter). Check those in a browser.

The machine these run on matters: with two processor cores, run them one at a time. Side by side they take longer in all, and the ones that time things can fail.

## The sky's reference answers

`sky-ref.json` is written by `python3 tools/make-sky-ref.py`, which needs PyEphem (`pip install ephem`). PyEphem is a separate implementation of the astronomy, so agreement means something. The file holds, for six moments between 2026 and 2034, the place on Earth under the Sun, the Moon, the five planets and the fourteen brightest stars, the Moon's distance and lit share and the full and new moons either side, each planet's distance, angle from the Sun and brightness, the next solstice or equinox and the Sun's distance; and, for an orbit like the space station's, every visible pass over six cities in one week.

Run the script again only if the star file, the moments, the orbit or the cities change. The test itself needs nothing but the JSON.

What the test allows: the Sun 0.05°, the Moon 0.45° and 1,500 km (the app uses a short series; the worst seen is 0.16° and 850 km), a star 0.06°, a full or new moon 90 minutes, a solstice or equinox 45 minutes (the worst seen is 11), the start or end of a station pass 25 seconds, its summit 0.6°. Where a pass begins or ends at the edge of the Earth's shadow the two programs differ by up to 20 seconds, because PyEphem counts the half-shadow as lit and the app does not. A planet: 0.1° for Mercury, Venus and Mars and 0.3° for Jupiter and Saturn (the worst seen are 0.05° and 0.18°), and for brightness 0.8 of a magnitude, 0.4 for Mars and Jupiter and 1.3 for Saturn, whose rings the app leaves out; the two programs use different rules of thumb for brightness, so this last check is a loose one.
