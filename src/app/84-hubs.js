/* ============================================================
   Airports: the world's large airports with scheduled flights.
   A reference map from OurAirports (public domain), cut down by tools/make-airports.py and carried inside this file like the
   power stations, so it draws online or not. The layer starts switched off and is only unpacked when it is first switched on.
   ============================================================ */
const AIR = ASSET.airports;
const airEdition = nrgEdition(String(AIR.taken).slice(0, 7));
CREDITS.push(['OurAirports', 'The large airports with scheduled flights: names, codes, positions, heights and runways, as the list stood in ' + airEdition + '. Public domain', 'https://ourairports.com/']);
function loadAirports() {
  if (loadAirports.done) return; loadAirports.done = true;
  applyItems('airports', AIR.list.map(r => {
    const high = r[3] != null && r[3] >= 2000;
    return { layer: 'airports', id: 'apt-' + r[7], title: nrgName(r[0], AIR.ends), kind: 'Airport', lat: r[1], lon: r[2], v: ll(r[1], r[2], 1.0036), up: r[3], country: AIR.countries[r[4]], town: r[5], iata: r[6], ident: r[7], icao: r[10] || r[7],
      runways: r[8], longest: r[9],
      explain: 'An airport with scheduled passenger flights that OurAirports classes as large: one of the world’s hubs, or the main airport of a smaller country or island.' +
        (high ? ' It stands high above the sea, where the air is thin: aircraft need a longer run to take off, which is why airports like this have very long runways.' : ''),
      size: 4.6 + 3 * Math.sqrt(clamp(((r[9] || 2500) - 1800) / 3000, 0, 1)), alpha: 0.94 };
  }));
}
DETAILS.airports = it => ({
  title: '<div class="big word">' + esc(it.title) + '</div><p>' + esc([it.town, it.country].filter(Boolean).join(', ')) + '</p>',
  rows: [
    ['Ticket code', esc(it.iata)],
    /^[A-Z]{4}$/.test(it.icao) ? ['Pilots’ code', esc(it.icao)] : null,
    it.runways ? ['Runways', it.runways + (it.longest ? (it.runways === 1 ? ', ' : ', the longest ') + num(it.longest) + ' m' : '')] : null,
    it.up != null ? ['Height', it.up < 0 ? num(-it.up) + ' m below sea level' : num(it.up) + ' m above sea level'] : null,
    ['Location', esc(fmtLL(it.lat, it.lon))],
    ['Record', 'OurAirports, ' + airEdition]
  ],
  actions: '<button class="btn" data-spot="' + it.lat.toFixed(3) + ',' + it.lon.toFixed(3) + '">Weather at this spot</button>' + link('https://ourairports.com/airports/' + encodeURIComponent(it.ident) + '/', 'Open on OurAirports')
});
$('#tab-guide').insertAdjacentHTML('beforeend', '<h3>Airports</h3><ul class="how"><li>In the Layers tab, under Infrastructure, switch on <b>Airports</b> for the world’s large airports with scheduled flights. A bigger star has a longer runway. Click one for its codes, runways and height, and for the weather there now.</li>' +
  '<li>With the layer on, the search box finds an airport by its name, its town or its three-letter ticket code. The list is OurAirports’, as it stood in ' + airEdition + '.</li></ul>');
