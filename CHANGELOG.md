# Changelog

Notable changes to FarSight. Dates are UTC.

## 1.1.0 (2026-12-05)

### Added

- **Nine more maps of the world's economy** in Finance mode: exports and high-technology exports; what each economy is made of (industry, farming, services, natural resources); and what it spends on government, its armed forces and research.
- **Three more country maps** under Data views: mobile phones, killings, and protected land.
- **Over the years.** With a country map on the globe, a country's card draws that measure year by year back to 1990, asked of the World Bank for that country alone. The pointer, a finger or the arrow keys read any year, the marker takes the colour that year would have on the map, and the line follows when another measure is picked. If the World Bank does not answer, the card says so and keeps its newest figures.
- **Airports.** A new layer under Infrastructure, switched off to begin with: the world's large airports with scheduled flights, from OurAirports, each with its ticket and pilots' codes, its runways and its height above the sea. With the layer on, search finds an airport by name, town or three-letter code, and a place's card names the nearest one.

### Fixed

- **A shared link arrives exactly where it points.** The globe came to rest a little past the linked place: a fraction of a degree on a fast machine, several degrees on a slow one. Any move to an exact place now throws away the turn the controls were still carrying.
- A power station's or an LNG terminal's card explains that kind of plant instead of repeating its layer's description.

### Under it

- `tools/make-airports.py` builds the airport list; `data/airports.csv` is the record of what is in the page. `tools/make-economy.py` takes twelve more World Bank indicators. Two indicators were tried and left out for covering too few countries: government debt and the value of listed companies.
- New checks: `airports` and `trend`. The `linked` check and the tour link had been stopping before they checked anything since the test hooks were limited to `#test`; both run again, and `linked` now also runs on a phone.

## 1.0.0 (2026-11-29)

The first release.

### On the globe

- **More than forty layers in seven groups:** Earth, atmosphere, in orbit, people and nature, money, infrastructure, and map. Each can be switched on or off, and every marker explains itself in plain words when clicked.
- **Happening now:** earthquakes, plate boundaries, wildfires and fire hotspots, severe storms, volcanoes, sea ice, disaster alerts, fireballs, US weather warnings, clouds, wind and the aurora.
- **In orbit:** the space stations, every tracked satellite by family, debris, spent rocket stages and dead satellites, rocket launches, and the deep space antennas.
- **People and nature:** cities and their weather, world news pinned to a place it mentions, wildlife sightings, radio stations you can listen to, recordings of wild sounds, and live roadside cameras.
- **Built into the page:** 713 undersea cables, every power reactor on record with the IAEA, at 280 sites, the world's largest power stations by fuel, gas pipelines and LNG terminals, and 29 stock exchanges that light up while they trade.
- **Data views** that colour the whole globe by one measurement: fourteen from NASA's satellites, eighteen of the world's economy, and nineteen of its people, how they live and the planet.
- **Click anywhere** on land or sea for its weather, local time, air quality, daylight, country facts and what is happening nearby.

### The sky

- Every star the eye can see in its true place, the five planets visible without a telescope, the Moon where it is tonight and showing tonight's phase, and the Sun's glare where the Sun is. All worked out from the date.
- Cards for the Moon and each planet, the next solstice or equinox, and for any place the coming week's visible passes of the space stations.

### Ways to see it

- **The tour.** The globe flies itself round every notable event happening now, with a caption at each stop and music made in the browser as it plays.
- **Finance mode.** One switch turns the globe between Live and Finance: a map of the world's economy, the economy on one side and the markets on the other, and a whole sheet of figures for any country. Going in is a short film, its title set in the same letters as the name: the panels draw aside, the frame narrows, the Earth becomes a gold wire globe, light blooms and a ring of it runs round the planet with the map behind it, to music of its own. Coming out, the ring closes in again and folds the map away. The switch stays in view throughout.
- **Cinema mode** hides everything but the planet. A picture of the globe can be saved with the date written on it, and a link reopens the same view.
- **Search** finds places, satellites, radio stations, cables, power stations, the Moon, a planet or a map. It also switches a layer on or off by name and does things when asked, such as "tour" or "picture".

### The interface

- **A loading screen that is a title card.** The mark stands over the name, which fills with white as the feeds land; the summary's figures count up beneath it. Under them the planet fills the lower half of the screen inside a graduated arc that lights a dash for each feed, with orbits drawn in light round it: it puts itself together and fills with what each feed brings, while each arrival is listed and the space stations' places tick by. When enough are in, the horizon flares, the mark flies to the top bar and the planet rises to the middle of the screen.
- A dock of tabs on the left (layers, the latest events, news, a guide, sources), a summary of the planet right now on the right, and a card for whatever is selected.
- One shape for every control: the Live and Finance switch is the same box, with the same corners, as the tabs.
- Every control names itself, with its key, when the pointer or the keyboard rests on it.
- Each group of layers can be hidden or shown in one go, and the layers can be put back as they began.
- The Guide is a list of short parts that open when pressed.
- On a phone the panels are one sheet with two heights: short for the globe, tall for reading.
- Keys for the things done most; the list is under <kbd>?</kbd>.
- Reduced motion, more contrast and reduced transparency are followed where a system asks for them.

### Under it

- One HTML file, built from `src/` by a script with no dependencies. The same source always gives the same bytes.
- No server, no account, no API key, no tracking. Every feed is public and is asked directly from the browser.
- Backup providers and saved copies for the feeds that have them. Exchange rates and country figures are checked for shape and sense before they are shown. The built-in maps and figures work with no connection at all.
- CelesTrak's request limits are respected: one gate for every request, a rest after a refusal, and the satellites kept on the globe from the last saved copy.
- Headless tests with stand-in feeds, at desktop and phone size. The sky is checked against PyEphem.
- Set up for AI coding agents: `AGENTS.md`, rules and workflows for Claude Code, and instructions for GitHub Copilot.

### Left out on purpose

- Aircraft, ships, trains and bike sharing: sparse or unreliable without keys, and they crowded the globe.
- Share prices, gold and silver: there is no reputable source for them that needs no key.
