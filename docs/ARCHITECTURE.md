# How FarSight is put together

FarSight is a single HTML file. This page explains how the source in `src/` becomes that file and how the pieces inside it fit.

## The build

`node tools/build.js` does four things:

1. joins every script in `src/app/` in name order and wraps them in one function, so they share a scope without leaking globals;
2. replaces the placeholders in `src/app/05-assets.js` with the files in `assets/` (two small JPEGs as base64, packed line work, the star catalogue, and the reference datasets as literals);
3. inlines `src/style.css` and the joined script into `src/index.html`;
4. writes `index.html`, and a copy of the script without the embedded data to `.build/app.check.js` for a quick syntax check.

The build has no dependencies and is deterministic: the same source always gives the same bytes. GitHub's build check relies on that to confirm the committed `index.html` matches `src/`.

The number at the start of each script's name sets the order. Later files may use anything declared in earlier ones.

## The scripts

| File | What lives there |
|---|---|
| `00-core.js` | Small helpers, fetching with timeouts, retries and saved copies, storage, the `LAYERS` registry, layer groups, swatches |
| `05-assets.js` | The embedded map data |
| `10-scene.js` | three.js scene: the globe and its shaders, the land dots, borders and plates, the marker and line renderers, picking, quality steps |
| `30-ui.js` | Sources and their status, selection, detail cards (`DETAILS`), the "Right now" summary (its figures and their pictures, changed in place by `pulsePaint`), the Guide and its folding (`guideFold`), the Layers tab with its group switches, the phone's sheet (`setSheet`), and the fading foot of every scrolling panel |
| `32-cue.js` | The label that names the control under the pointer or the keyboard's focus, made from the control's own `title` |
| `35-sky.js` | The sky: the real stars, the Moon and the Sun's glare, each placed from the date; the Moon's card and the camera move that brings it into view |
| `40-feeds.js` | Earthquakes, natural events, disaster alerts |
| `50-space.js` | Satellites (orbital elements, SGP4 in a worker), the gate every CelesTrak request goes through, the passes of a station over a place, space weather, launches, fireballs |
| `60-people.js` | Cities and weather, wind, clouds, news, radio, the "any place" card, search |
| `70-more.js` | Fire hotspots, wildlife, Earth from deep space, space news, country facts, bedrock |
| `80-deep.js` | Debris and catalogue records, the Sun, listening, carbon dioxide |
| `81-views.js` | NASA satellite views: fetching, stacking days, fallbacks, recolouring, the legend, the sharper zoom window |
| `82-infra.js` | Undersea cables and nuclear facilities, and the route drawing and clicking they share with the pipelines |
| `83-cams.js` | Live cameras and the viewer in their card |
| `84-energy.js` | Power stations by fuel, LNG terminals and gas pipelines, unpacked from the embedded list the first time each is switched on |
| `84-hubs.js` | The large airports, unpacked from the embedded OurAirports list the first time the layer is switched on |
| `85-more.js` | Deep space antennas, US weather warnings, recent launches, most read |
| `85-trend.js` | Over the years: the measure on the globe as a line for the country whose card is open, asked of the World Bank one country and one measure at a time |
| `86-open.js` | The loading screen (the name standing on the planet's horizon) and the moment the planet goes live |
| `87-music.js` | Tour music, generated with Web Audio, and the steps that get it ready ahead of time |
| `88-tour.js` | Tour mode: route, camera, captions, controls, and the hand-over from the turning globe |
| `85-finance.js` | Money: economy maps, exchange rates and their checks, stock exchanges, and Finance mode with its opening, its music, its two panels and a country's whole sheet |
| `89-cinema.js` | Cinema mode, saving a picture, the link to a view, keyboard shortcuts |
| `90-main.js` | Wiring: layer toggles, pointer, the feed scheduler, staged start-up, the frame loop |

## How a feed becomes markers

```
provider ──fetch──▶ loader ──items──▶ applyItems(layer, items) ──▶ MarkerLayer ──▶ one draw call
                      │                                   │
                      └── setStatus(source, state) ───────┴──▶ Sources tab, loading screen
```

- A **loader** (`loadQuakes`, `loadCams`, …) fetches with `getJSON`, which adds a timeout, one retry for quick failures and, when asked, a saved copy in IndexedDB to fall back on.
- It turns the response into **items**: plain objects with `layer`, `id`, `title`, `lat`, `lon`, a position vector `v`, a `size` and an `alpha`.
- `applyItems` hands them to the layer's `MarkerLayer`, which keeps one buffer per layer and draws every marker of that layer in a single call. Shape and colour come from `LAYERS`.
- `setStatus` records whether the source is loading, live, degraded or unreachable. Nothing a loader does may throw past it.

The **scheduler** in `90-main.js` refreshes each feed on its own period, at most three at a time, and skips feeds whose layer is switched off. At start-up the same feeds run once in a staged order, four at a time, and the globe opens when nine in ten have answered.

## Selection

A click on the globe is tested against markers in priority order (`pick`), then against undersea cables, and otherwise opens the place under the pointer. The selected item is rendered by `DETAILS[layer]`, which returns a title, rows, optional extra HTML and actions. Values that change every second are written into slots so the card is never rebuilt under the pointer: `refreshLive` walks the page once a second for every kind of them at once (`data-live`, the times since and until, the clocks), and writes a slot only when its words have changed.

## Panels

Every region that scrolls has the class `scroll`, and three things come with it.

- **A thin scrollbar and a kept gutter**, so nothing moves sideways when a list grows past the panel.
- **Equal insets.** At start-up `30-ui.js` measures the gutter the browser really keeps for such an element and writes it to `--sbw`; each panel's right padding is its left padding less that, so the content sits the same distance from both edges on a Mac (no gutter) and on Windows (about ten pixels).
- **A foot that fades.** `.scroll::after` is a short gradient pinned to the bottom edge with `position: sticky`; it has no height of its own in the flow. `scrollFeet` gives the panel the class `more` while there is more below (on scroll, after a click, and once a second for whatever arrives by itself), and the gradient shows only then.

A value in a card that runs to two lines is balanced by `text-wrap`, so no last word is left on its own.

## Controls

- **Cues.** A control says what it does in its `title`. `32-cue.js` takes that title over while the pointer or the keyboard's focus rests on the control (it moves it to `data-cue`, so the browser shows no tooltip of its own) and hands it back on the way out. A key written in brackets at the end, as in `Save a picture of the globe (P)`, is drawn as a key. A cue stands below a control in the upper half of the window and above one in the lower half; for a row that runs the width of a panel it stands beside the panel instead, so it does not cover the rows next to it. If the control is relabelled while under the pointer, a `MutationObserver` carries the new words into the cue. Touch has no hover and gets no cue.
- **Live and Finance.** The switch is two buttons in a `.mode` box with the same shape and corners as the tabs; the box draws the thumb (`::before`) and slides it under whichever is on. There are two copies, one beside the name and one above the sheet on a phone, and `finMark` keeps both in step with `setFinance`.
- **Into Finance mode and out of it.** `financeIntro` runs the opening for `FIN_LONG` (4.3 s): it drives the globe's side of it through four uniforms (`uWipe`, `uWipeDir`, `uWipeGlow`, `uWipeDark`) and the camera, while the stylesheet runs the frame, the word, the bloom and the streak of light against the same 4.3 s (`fin-veil`, `fin-bar`, `fin-bloom`, `fin-draw`, `fin-pour`, `fin-sheen`); change one and change the other, and the last notes of `financeOpen`. While it runs, `#app` has the class `fin-launch`, and the name and the switch are raised above the film frame so that the control just pressed stays in view. `financeOutro` is the way out: `fin-leave` draws the panels aside, the ring closes in on the point facing the viewer over `FIN_OUT`, and only then are the layers put back. Escape closes a country's sheet first, and only a press with no sheet open leaves the mode: the card's own Escape is answered at the document, before the mode's at the window, so whether a card was open is read as the key goes down (`finEscCard`). `setFinance(false, true)` and `financeSettle` skip or finish it at once, for the tour, which needs the layers back immediately. While layers are being put back `finance.restoring` is set, so that the high orbits coming on again do not send the camera out. `__ern.finAt(ms)` holds either sequence at one moment for a still picture. The title is the word FINANCE in the wordmark's own letters (symbol `fwm`): drawn in outline, then filled from the left by a block behind a window cut to the letters (`inkMask`, as on the loading screen), with one band of gold run through it and a line drawn under it at the same pace.
- **Tabs.** The dock's tabs share one thumb in the same way: `showTab` writes the open tab's place among the tabs on show to `--i`, and how many there are to `--n`.
- **The Guide.** Each part of the page adds its piece of the Guide where its subject lives, as a heading and what follows. When all have run, `guideFold` gathers the pieces into `<details>`: how to use the page first, in the order `GUIDE_ORDER` gives, then one for each group of layers. `guideShow` opens the part that holds a given element and brings it to the top; the <kbd>?</kbd> key uses it for the list of keys.
- **Layers.** `grpMark` words the button in each group's heading (Hide all, or Show all when nothing in the group is on). It and the reset at the foot throw each switch by sending it a `change`, so a layer does whatever it does when switched by hand.
- **Search** is also where things are done: besides places and things on the globe it offers layers by name (`state.layers`) and the page's own actions (`SEARCH_ACTS`). The result Enter would take is `armed()`: the one the arrow keys have reached, or the first once something is typed. A mouse takes a result as the button goes down; a touch only on the tap, so a finger can scroll the list.
- **Motion.** Where something appears, goes or changes size, the change is made at once and only shown as a movement, so nothing that reads the page has to wait for it. `ghostOf` (in `30-ui.js`) takes a picture of an element as it stands: a copy that cannot be pressed or found, with its ids taken off (but for the outermost, which the stylesheet may draw by), its video, sound and frames left out, its charts' pixels and its lists' scroll kept; the picture fades over the page while the real element has already changed. `inspMorph` uses it for the right-hand panel: the panel's height eases from where it stood to where it now stands (the drawer's curve, as in `foldGroup`), the picture of what it showed fades, and `inspEnter` fades the new parts in once. When the panel comes or goes as a whole (a card on a phone, a sheet in Finance mode) it rises into place, or its picture sinks away. `inspGrow` does the easing alone for a card filling in, once a frame however many parts arrive. `fadeAway` lets any element leave softly. `flipList` is for a list drawn afresh (the summary and the Latest tab are written anew whenever a feed changes): rows are known by what they open, and a row that stays slides from its old place to its new one, a new row fades in, and a row that has gone is pictured fading where it stood. Every place is read before anything is set moving, so the list is laid out once, and only rows that are or were in view move or fade, since the Latest tab is a long list. Movements are made with `translate` rather than `transform`, so an element centred by its transform stays centred, and none is made when reduced motion is asked for. The `smooth` check holds all of this to account.
- **The Right now panel.** `summaryFrame` writes the panel's heading, its scrolling list and the six figures once. `pulseData` works out each figure from what the page holds (the same counts as `nowStats`, which the loading screen also uses) together with its picture: bars for earthquakes and fire hotspots binned by time, the last eight three-hour Kp values on a 0 to 9 scale with the storm line at 5, the parts of what is in orbit and of the events on the map in their layers' colours, and a dot for each person in space grouped by agency (the list of people names each one's agency, not the station). `pulsePaint` changes the figures and pictures in place: a bar is a scaled element and a part a flex item, so both ease to new sizes, and a picture made for the first time grows in. Its sizes are set two frames after it is made, from whatever figures are newest by then, since several feeds can arrive within those frames as the page opens and a later picture may have another number of bars or parts. Only the rows under the figures are written afresh, through `flipList`, so the scrolling list stays one element and keeps its place. The heading's line is inset exactly as the dividers between the figures are (the list's own inset, and the scrollbar's gutter on the right), and the words under a figure are given two lines at most; the narrower panel between 861 and 1180 px gives them more room with a narrower picture and smaller figures.
- **Names on the globe.** `refreshLabels` chooses which names to show (by importance, room and the edge of the globe) three times a second; each name keeps its own label (`labelOf`, keyed by what it names), so a name fades in where it comes and fades out where it goes, and a faded label is kept for the next. `placeLabels` moves them every frame.
- **`desk` and `hand`.** Words that only make sense with a keyboard and pointer carry the class `desk` and are hidden on a phone; words only for a phone carry `hand`.

## On a phone

Under 861 px wide the dock becomes a sheet over the lower part of the screen, and cards and the Finance panels take the same place. Its height is the variable `--sheet` on `#app`: 40% as a rule, 76% while `data-sheet="tall"` is set. `setSheet` sets it from the bar on the sheet's top edge (`#sheet-grab`: a tap turns between the two heights, a pull up or down chooses one), and `select` clears it, so that choosing something brings the globe back into view. Everything that sits against the sheet (the radio player, the notice) is placed from the same variable. A card lies over whatever sheet is open (it is raised above Finance mode's panels, which come later in the page) and is opaque, on slow machines too, so nothing beneath shows through. The summary lives in the Now tab on a phone; that tab is a flex column so the list inside has a height to scroll against.

## What the system asks for

`prefers-reduced-motion` turns every animation and transition off. `prefers-contrast: more` raises the two fainter text colours and the lines. `prefers-reduced-transparency` makes every panel solid. The faintest text colour, `--text-3`, is set so that it keeps 4.5 to 1 against a panel.

## The globe

- The surface is a shaded sphere with night lights on the dark side; land is a field of dots placed from a Natural Earth land mask, sized by elevation. While the page loads the land forms from north to south, each dot in its own time: most come up where they stand, two in five come down from just above the ground as sparks. They have all landed only when the count that drives them reaches `BUILT`, which is where it is left.
- Both the elevation image and the land mask stop short of the South Pole in their sources. `tools/fill-pole.py` fills the last few degrees in the two files themselves, so the page needs no special case.
- The sun's position is computed from the clock, so day and night on the globe are real.
- Satellites are propagated in a web worker and interpolated between samples on the GPU.
- Rendering quality steps down by itself on slow machines: fewer pixels, fewer wind streaks, no glass blur.

## The loading screen

`86-open.js`, with its styles in one block of `style.css`. While the feeds come in the planet is a horizon across the foot of the window, filling with whatever each feed brings, and the name stands on it with its feet behind the planet's edge: in outline at first, taking its metal from the feet up as the feeds land. Over the name are the mark, a line of words, the count and a tick for each feed, and a Details button in the corner brings up every feed by name. When enough are in, the name fades, the planet rises to the middle and the mark flies to the top bar.

- **The stage.** The camera's place plays no part in the horizon. `stepStage` works out how far along the stage is (`stage.k`, 1 while loading, eased to 0 over `STAGE_RISE` seconds once the globe is entered), and `stageFrame`, called from the frame loop after the camera has moved and before anything reads the projection, enlarges the picture (`camera.zoom`) and moves it down (`camera.setViewOffset`) to match. At the end it hands back exactly what `resize()` sets: zoom 1, the dot scale, and the phone's view offset or none. The land dots' scale (`U.uScale`) follows the zoom, so the continents are as solid on the horizon as at full size.
- **Where things stand.** `stagePlace(w, h)` gives the horizon for a window: the planet's radius, how far down its upper edge is, and from those the name's width and upper edge. The stylesheet makes the same sums itself, in lengths of the loading screen (container units, with the window's units behind them for a browser that has none), so the screen is right at first paint, before the 3D engine has even arrived; once the stage is drawing it hands the same figures over in whole pixels as custom properties on `#boot` (`--bt-r`, `--bt-apex`, `--bt-ww`, `--bt-wt`). Change one and you must change the other: `node tests/smoke.js ok loader` compares them.
- **Its lighting.** Three things are lit for the occasion and let go over the rise, all through `introU`: `rim`, a line of light along the planet's edge that flares as it goes live; `stage` and `stageDir`, a low light from the upper left of the picture that picks the relief out on the dark side (in the globe's shader and the land dots'); and the grid of meridians and parallels, which the stage keeps faintly on after the assembly sequence has finished with it. All three must be 0 when the stage ends; `node tests/smoke.js ok skip` checks.
- **The arc** (`horizon`) is one camera-facing plane with a shader: two hairlines round the planet, with a runner on the outer one, and faint rays of light from behind it. (How far along the loading is, is the ticks' to say, over the name.) Round the planet run a few orbits drawn in light (`horizon.orbits`): real rings in space, each with a bright head and a long wake, passing behind the planet and coming round again; they fade out on the side facing the camera, so none is drawn across the planet's face. The arc is measured from the planet's edge as the camera sees it (`uLimb`), drawn a pixel wide whatever the size (`uR`), and thins out toward the foot of the screen (`uSpan`).
- **What is on the planet.** Every layer shows as its feed arrives, exactly as it will afterwards; the loading screen adds nothing to the scene but the arc and the orbits. The names on the globe and the clock wait for the planet to go live: the horizon belongs to the one name.
- **The planet in front of the name.** The name is ordinary page content over the canvas. Its band of the screen (`.bt-stage`) has a mask in the shape of the planet's edge, the stage's own circle, so the letters stop exactly where the planet begins. That holds only while the planet is a horizon, which is why the name must have gone before the planet moves (below).
- **The light on the name.** Over the outline lies the name in metal, seen through a window with a soft upper edge (`.bt-rise`). To raise the light the window slides up and the name inside it (`.bt-still`) slides down by the same amount with the same timing, so the name holds still and only the edge of the light travels. A second, narrow window rides that edge with the letters in white. `openingLight(p)` sets two figures on the name, in heights of the name (`--bt-d`, `--bt-f`), and the stylesheet turns each into a pair of opposite transforms, so a window and what it shows cannot drift apart. A hair of light lies on the lower edges of the letters (`.bt-edge`), and a slanted bar of light crosses the letters when a feed lands (`openingGlint`; the wordmark's own drawing, set as a mask from `#wm`, keeps it to the letters), at most one at a time, with a brighter one when the name is whole. The glow along the planet's edge (`.bt-halo`) comes up with the light.
- **Why it stays smooth.** Everything that moves while feeds arrive is `transform` or `opacity` with a CSS transition or animation, which the browser carries on with while the page is busy parsing a feed. Nothing is blurred (the glow along the planet's edge is a plain gradient): a blur or shadow on a masked element is cut off square at the element's box, so there are none inside a mask. `ok loader` checks both.
- **The mark** stands still while the page loads. As the globe is entered, `openingEnter` moves and scales it from where it stands to exactly where the top bar's own mark is; `#app.marking` keeps that one out of sight until it lands, and the loading screen is hidden a moment later.
- **The count, the ticks and the corners.** The count is plain figures, eased toward the true value. `openingTicks` keeps one tick for each feed in `steps`, in the feed's own state: waiting, loading (a feed that is slow to answer goes on loading), in, or not reached. The corners say what stage loading has reached and how long it has taken, how many feeds are in and how many things they have put on the globe. What is being waited for is said to screen readers (`#boot-now`, a live region) and not shown.
- **Details.** A button in the lower right corner (`#bo-more`) brings up a panel (`#bo-panel`) with every feed in `steps` by name, its tick, and what it says: what it brought once it is in (`bootText`), where it is coming from while it loads, or that it could not be reached; a line over the list counts them. A mouse pointed at the button brings the panel up and takes it away again a moment after leaving both (`detailsSoon`); a press, a tap, Enter or Space keeps it up until a second press, Escape or a press outside (`detailsSet`). On a narrow screen it is a sheet from the foot of the screen with a handle to close it; it covers the button, so only a press brings it up there (one brought up under a resting pointer would come straight back each time it was closed). It stands above the button in the middle and below the ticks, and scrolls if the window is short. It is hidden outright while closed, so its blur costs nothing, and it is painted only while it can be seen (`detailsPaint`); nothing in it moves except when a line changes. While it is open and the globe is ready, the way in waits for the visitor (`detailsHold`, called by `enterSoon`) for up to twenty seconds; the button in the middle still opens the globe at once.
- **What it measures.** The count reads 100 when nine feeds in ten have answered, which is when the globe opens by itself (`maybeEnter`); the true count of feeds is in the corner. The light runs a little ahead of the count, so the name is whole a few feeds before the globe opens and stands complete for a moment.
- **Going live.** When the way in is known in advance (`enterSoon`), the name leaves first: `openingLeave` fades it, with the words and the shade, and calls `enter()` when the fade reports that it has finished, so the planet never moves with the name still standing behind an edge that is no longer there. In a tab that is not showing nothing fades, so the planet goes at once; a fade that never reports is not waited for for ever. "Skip" enters at once and the name goes quickly with it. The rise is timed from the first frame drawn after `enter()`, not from the click. `#app.entering` holds the side panels back for a second, so the planet has the screen to itself as it starts to move; the class is taken off again when it has settled.
- **Reduced motion.** The planet stands built on the horizon from the start and is in the middle at once when the globe is entered; the light takes its place without climbing, and nothing flies, turns or glints.
- **If the page cannot start** (`fatal`), `#app.failed` clears the loading screen down to the mark and the name, whole and in outline a little above the middle (there is no planet to stand behind), and the reason is said under them.

## Starting the tour

The press that starts the tour does almost nothing, because everything slow has been done before it arrives.

- **Music.** Working out the echo, starting the browser's sound engine and handing the echo to it each take tens of milliseconds. `musicWarm` does them one at a time in idle moments: the samples as soon as the globe has opened, the engine (made asleep) once the visitor has clicked or pressed anything, since browsers allow no sound before that. Pressing down on a tour button finishes whatever is left before the click itself arrives. The echo is kept and shared by every later tour.
- **Camera.** The frame loop measures how fast the globe is turning (`trackSpin`). The opening swing begins on the press with that speed and builds from it, so the globe never stops to begin, and the tour's clock starts with its first frame, however long the press took.
- **Interface.** The panels fade out together in a third of a second and are then hidden outright, because a glass panel that has only faded still costs its blur on every frame.

- **The press itself.** A ring of light leaves the button and a wave of light crosses the planet (`tourLaunch`), both drawn by the graphics card alone, so the click is answered before anything has had time to move.

`node tests/smoke.js ok tourwarm` reports how long the press and the click each hold the page up, and `ok tourprof` plays the first seconds on a pretend 60 Hz clock and reports any jolt in pixels.

## Built-in datasets

The cable map, the reactor list and the stars do not come from a live feed. `tools/make-data.py` turns the raw files in `data/` into the compact files in `assets/`, which the build embeds. See [`data/README.md`](../data/README.md). The energy map (the larger power stations, gas pipelines and LNG terminals) is built the same way by `tools/make-energy.py`, in two steps: Global Energy Monitor's files are first cut down to three readable extracts in `data/`, and those are packed into `assets/energy.json`.

## Tests

`tests/smoke.js` renders the built page in headless Chromium with every feed replaced by stand-in data. See [`tests/README.md`](../tests/README.md).

Two of its actions are for the eye. `audit` takes a picture of every panel, tab and card, and measures three things on the way (equal insets, no sideways scrolling, the foot faded only when there is more below). `readme` takes the pictures shown in `README.md`; `tools/readme-shots.py` resizes them into `docs/screenshots/`.

Two hold the interface's movement to account. `smooth` makes each change it knows (a card opening, changing and closing, the lists, the search list, the sheets of Finance mode, the map's key, the radio player and more) with the page's animations slowed tenfold through the browser's debugging protocol, stops the globe drawing through the test hook `still` so the pictures come quickly, and photographs the change as fast as it can. A change is judged by the path its picture travels: if one step between two pictures makes most of it, the change was a jump. `labels` turns the globe and watches every name on it. `prof`, `alloc`, `cost` and `leak` measure what the page costs: its own work per second, what it allocates, how long a click holds it up, and whether it grows with use.

## NASA satellite views

A view is one picture of the whole Earth, 2048 by 1024, fetched from NASA GIBS and laid over the globe by the surface shader. `OVERLAYS` in `00-core.js` says what each view is made of; the engine is in `81-views.js`.

- **Which days.** Measurements made pass by pass are asked for by date, and the latest two or three days are stacked, oldest at the bottom, so a full day always lies under today's first passes. A measurement NASA publishes late is found by asking for thumbnails of the last fortnight and taking the newest day that has anything. NASA answers a day it has nothing for with an empty picture or an error; both are read as "nothing that day". Only gap-free analyses (rain, sea temperature) are asked for as "newest".
- **Fallbacks.** A view can name spare layers, used when the first set has had nothing for two weeks. A request naming two satellites that fails outright is retried one satellite at a time.
- **Recolouring.** NASA paints some measurements across the whole globe in colours meant for a white map: clean air in pale yellow, no volcanic gas in dark blue. `OVER_TONE` clears that colour and keeps the rest. Each function is written against NASA's colour table for its layer, and leaves any pixel that is not in the expected colours untouched. `tests/tones.js` checks them.
- **Photographs.** True colour is the one view sent as JPEG, which has no see-through parts: where the satellite took no picture it is black. `overCompose` clears that black on every day before stacking (`OVER_TONE.unseen`), so a place no day has photographed is left clear and the ordinary globe shows there. That is the cap round the winter pole, where the Sun is too low for a daytime pass. `overFeather` then softens the picture's edge: on a copy an eighth of the size each dot takes the least opacity among its neighbours, and the full picture's opacity is multiplied by that copy drawn back up to size.
- **The sharper window.** One dot of the whole-Earth picture is 20 km. When the globe is still and close enough for that to show, the same layers and days are fetched again for a window around the centre of the screen (180° wide down to 11.25°, snapped to a grid), and the shader blends it over the coarse picture with a soft edge.
- **What it relies on.** Only instruments with years ahead of them: VIIRS and OMPS on NOAA-20 and NOAA-21, SMAP, Sentinel-5P, and NASA's multi-satellite rain and sea analyses. Nothing depends on Terra, Aqua or Aura, which are being retired.

## The sky

The scene is fixed to the Earth: the globe never turns, and the Sun goes round it. So the sky turns instead, once a sidereal day. `skyTick`, called once a second with the clock, does three things.

- **Stars.** `assets/stars.b64` holds the 8,404 stars of the Yale Bright Star Catalogue down to magnitude 6.5, six bytes each: right ascension, declination, brightness, colour temperature. They are built once as points on a sphere of radius 200 with longitude equal to right ascension. Two turns bring that sphere to the present: precession since the year 2000 (a turn about the pole of the ecliptic, 50.29 seconds of arc a year), then the Earth's spin (a turn about the axis by sidereal time).
- **The Moon.** `moonInfo` in `00-core.js` is the Astronomical Almanac's short series: good to a third of a degree and about 1,200 km. The Moon is a sphere at its true direction and distance (about 60 Earth radii, inside the camera's far plane of 400), three times its true size. Its shader takes the same Sun direction as the globe, so the phase is not computed: it is simply what the lighting shows. The dark seas are ten soft patches placed in a frame that faces the Earth with the pole of the ecliptic up.
- **The Sun.** A glare on a camera-facing square, 190 units out along the Sun's direction.
- **The planets.** `planetsAt` in `00-core.js` works out Mercury, Venus, Mars, Jupiter and Saturn from the Jet Propulsion Laboratory's approximate orbits for 1800 to 2050: where each is on its ellipse (Kepler's equation), where the Earth is on its own, the difference between the two as it stood when the light left, and from that a place among the stars of 2000, a distance, an angle from the Sun and a rough brightness. The five are points in an object that is a child of the stars, at radius 196, so the same two turns place them and nothing else is needed. `seeSky` is the camera move that brings a body into the open beside the Earth; the Moon uses it with its real distance and a planet with an infinite one.

`seasonNext` finds the next solstice or equinox the way `moonNext` finds a full moon: by halving the stretch of time in which the Sun's place along its path crosses a quarter mark.

The stars and the glare are tested against the depth the globe and the Moon have already written, so neither shows through them. That order matters: both are see-through objects, and three.js draws those after the solid ones.

Nothing here is downloaded. `tests/smoke.js ok sky` checks every part against PyEphem (see [`tests/README.md`](../tests/README.md)).

`stationPasses` in `50-space.js` uses the same Sun: it steps a station's orbit through the coming week in 40-second steps, walks each rise in 4-second steps, and keeps the stretch where the station is at least 10° up, outside the cylinder of shadow behind the Earth, and the Sun is at least 6° below the watcher's horizon.

## CelesTrak

CelesTrak refuses a list fetched twice within two hours and shuts out addresses that go on asking after a refusal. Every request to it therefore goes through `celestrak()` in `50-space.js`, and nothing else may fetch from celestrak.org.

- One request at a time, half a second apart, and never a second try.
- A named list is not asked for again within two hours, even if saving the first answer failed. The times are kept in the browser (`farsight:ct-asked`).
- Any refusal starts a rest: two hours after a 4xx, thirty minutes after a 5xx or no answer at all (a shut-out address gets silence, not an error). The rest is kept in the browser (`farsight:ct-hold`), so reloading the page does not end it.
- `fetchGP` uses the saved copy of a list while it is fresh, and falls back to it when CelesTrak cannot or should not be asked, up to a fortnight old (36 hours for the stations). The source then shows a warning that says why and when CelesTrak will be asked again.

`tests/smoke.js ok limits` reloads the page through each of these cases and counts the requests.

## Cinema mode, pictures and links

`89-cinema.js`. Cinema mode adds the class `cinema` to `#app`, which fades the panels the same way the tour does, sets `view.bare` so that `resize()` lets the globe use the whole window, and shows a caption. A picture is made by drawing one more frame and copying the canvas in the same task (the drawing buffer is not kept between frames), then writing the wordmark and the date over it. A link is `#@latitude,longitude,distance,view`; on arrival the opening sequence plays as usual and the globe then flies to the view.

## Money

`85-finance.js`. Three kinds of thing, kept apart.

- **Economy maps.** An entry in `OVERLAYS` with an `eco` field is not a NASA picture. `setOverlay` hands it to `ecoShow`, which fills each country's outline (`assets/world.json`, decoded into `lands`) on a 2048 by 1024 canvas with the colour its figure calls for, and uses that canvas as the overlay texture. It draws at once from the figures held (`assets/economy.json` at first) and again if the World Bank sends newer ones. `landAt` finds the country under a point for the pointer's label.
- **Figures and their checks.** `ecoLoad` asks the World Bank for one indicator for every country in one request and keeps the answer a week. `fxRates`, `fxPast` and `coinsLoad` go through `firstOf`, so each has backups in order. `fxShape` turns any provider's layout into one and refuses it unless it has enough currencies and the euro, yen and pound are within believable bounds; `ecoLoad` drops any value outside `ECO_SANE` and refuses an answer with fewer than 120 countries. A refused answer is treated as no answer.
- **Stock exchanges.** `MARKETS` is a table of regular hours. `marketState` reads the exchange's local weekday and time through `Intl.DateTimeFormat` and returns open, break or closed with the minutes until that changes. Nothing is fetched.

A figure can be worked out from others (`ECO_FROM`): the cost of living is income at market prices over income at local prices.

**Maps that are not about money** (population, life expectancy, internet use, carbon dioxide per person and the rest) are made in exactly the same way: an `OVERLAYS` entry with an `eco` field, a row in `ECO_SANE`, and words in `ECO_SAY`, `ECO_NUM` and `ECO_UNIT`. What sets them apart is the group: Finance mode's menu and sheet list only the group Economy (`FIN_VIEWS`); the others (`WORLD_VIEWS`) appear in the Layers list, in the search box, and in the fold at the foot of a place card's Country section (`worldProfile`). The built-in copy is passed through `ECO_SANE` as it is unpacked, the same check a live answer gets.

**Its music** is a second piece for the engine in `87-music.js`. `musicStart('finance')` builds the same rack with a lower drone, and `musicFill` hands over to `financeFill`, which writes eight beats at a time: a pad, a low note, sixteen plucked quavers and four ticks. `financeOpen` is the opening, scored against `financeIntro`'s timings (the ring sets off one second in, the frame opens at three), and the first bar enters at 3.3 seconds.

**The panels.** `financePaint` writes two panels, each only when its text has changed (`finPut`, which also keeps the scroll position and the keyboard's place). On the left `finMenu` lists the maps, `finMeasure` describes the one on show and `finWorld` the world; on the right `finMarkets` and `finMoney`. Nothing in them is typed in: `ecoSpread` sorts every country's figure and reads off the middle one and the ends of the middle half, `ecoT` places a figure on its map's scale (the same function colours the map, the strip's ticks and the dots), and `ecoPlace` counts how many countries stand above one. The ordinary summary is hidden while the mode is on. A card that is opened takes the right panel's place, and a place's card leads with `ecoSheet`: the country is read off the map with `landAt`, so its sheet needs no lookup. On a phone the two panels are one sheet, and `data-fin-tab` on `#app` says which is showing.

**A change of map** runs `finWipe`: the opening's ring again, in six tenths of a second, out from the point facing the camera.

**Finance mode** switches the other layers off through their own checkboxes, so every side effect of a switch happens as it would by hand, and records what was on in `prefs.finWas`; `00-core.js` puts it back if the page is reloaded mid-mode. The opening is `financeIntro`: CSS draws the frame bars, the word and the counts, and the globe's shader does the rest with four uniforms (`uWipeDark` darkens the Earth to a gold grid, `uWipe` is how far the ring has run from `uWipeDir`, `uWipeGlow` its brightness). At rest `uWipe` is 2 and the others 0, which changes nothing.

