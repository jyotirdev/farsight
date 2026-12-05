// Smoke tests. Renders the built page (index.html) in headless Chromium, on a desktop and a phone-sized screen.
// The libraries the page loads from CDNs are served from node_modules, and every live feed is replaced by stand-in data
// in the real response shape, so the parsing and drawing code runs without touching the network.
//   node tests/smoke.js <mode> [action] [desktop|phone]
//   modes:   ok | offline | backup | nocors          actions: see tests/README.md
// Screenshots go to tests/out/. The run prints "errors: none" when the page raised no errors.
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const nm = p => fs.readFileSync(path.join(__dirname, '..', 'node_modules', p));
const gibs = require('./gibs-standin.js');          /* NASA's image service: GIBS=down|stale, GIBS_GONE=<layer,...>, GIBS_QUIET=<layer,...>, GIBS_GRID=1, GIBS_WAIT=<ms> */
const list = v => (v || '').split(',').filter(Boolean);
/* choose a NASA view the way the picker does (on a phone the picker sits in a tab that may not be open) */
const pickView = (page, id) => page.evaluate(id => { const el = document.querySelector('#overlay-pick'); el.value = id; el.dispatchEvent(new Event('change', { bubbles: true })); }, id);
/* places where the stand-in is known to send something particular, for the colour check: [what, lat, lon] */
const SPOTS = {
  no2: [['clean air over the ocean', -22, 78], ['the middle of a polluted city', 28.6, 77.2], ['its outskirts', 28.6, 80.2], ['its far edge', 28.6, 81.6]],
  haze: [['the middle of a smoke plume', 58, 110], ['clear air', -30, 60], ['its edge', 44, 100]],
  so2: [['the middle of a gas plume', -7.5, 110.4], ['part way out', -7.5, 104], ['no gas', 12, 62]],
  night: [['a city centre', 19, 72.9], ['dark ocean', -22, 78], ['the edge of a city', 19, 74.2]],
  snow: [['open sea', -10, 75], ['pack ice', 73.2, 40], ['snow on land', 62, 95]],
  flood: [['a flood', 24.5, 90.5]],
  sst: [['tropical sea', -5, 75], ['cold sea', -48, 75]], chl: [['open ocean', -22, 78]], lst: [['a continent', 22, 78]], soil: [['a continent', 22, 78]], ndvi: [['a continent', 22, 78]],
  true: [['open ocean', -22, 78], ['land', 22, 78], ['the winter cap, where there is no picture', 74, 78]]
};
const GIBS = { down: process.env.GIBS === 'down', stale: process.env.GIBS === 'stale', gone: list(process.env.GIBS_GONE), quiet: list(process.env.GIBS_QUIET), grid: !!process.env.GIBS_GRID };
const now = Date.now();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const belts = [[35,-118],[61,-150],[19,-155],[36,139],[-6,128],[-20,-70],[38,27],[-18,-175],[28,84],[45,150],[13,-90]];
const quakes = { features: Array.from({ length: 220 }, (_, i) => { const b = belts[i % belts.length];
  return { id: 'q' + i, properties: { mag: +(Math.pow(rnd(), 2.2) * 6.4 + 0.4).toFixed(1), place: (5 + i) + ' km S of Test Town ' + i, time: now - Math.pow(rnd(), 1.6) * 864e5, url: 'https://earthquake.usgs.gov/', type: 'earthquake', status: 'reviewed', felt: i % 9 ? null : 42, tsunami: 0, sig: 300, alert: i % 40 ? null : 'yellow' },
    geometry: { coordinates: [b[1] + (rnd() - .5) * 14, b[0] + (rnd() - .5) * 10, rnd() * 80] } }; }) };
const ev = (id, cat, title, pts) => ({ id, title, categories: [{ id: cat, title: cat }], sources: [{ id: 'GDACS', url: 'https://www.gdacs.org/' }],
  geometry: pts.map((c, i) => ({ type: 'Point', coordinates: c, date: new Date(now - (pts.length - i) * 6 * 36e5).toISOString(), magnitudeValue: cat === 'severeStorms' ? 35 + i * 5 : null, magnitudeUnit: cat === 'severeStorms' ? 'kts' : null })) });
const events = { events: [
  ev('s1', 'severeStorms', 'Tropical Cyclone Akvan', [[88, 8], [87, 10], [86, 12], [85.5, 14], [86, 16.5], [87.5, 18.5]]),
  ev('s2', 'severeStorms', 'Typhoon Example', [[140, 12], [136, 15], [132, 18], [129, 22]]),
  ...Array.from({ length: 13 }, (_, i) => ev('f' + i, 'wildfires', 'Wildfire ' + i + ', Somewhere County', [[[-120, 145, 20, 78, -60][i % 5] + rnd() * 12, [38, -30, 5, 22, -12][i % 5] + rnd() * 8]])),
  ...Array.from({ length: 6 }, (_, i) => ev('i' + i, 'seaLakeIce', 'Iceberg A' + (20 + i), [[-60 + i * 25, -66 + rnd() * 6]])),
  ev('v1', 'volcanoes', 'Mount Example Volcano', [[110.4, -7.5]])
] };
const gdacs = { type: 'FeatureCollection', bbox: null, features: [['TC', 'Tropical Cyclone AKVAN-26', 'Orange', 86.4, 13.8, 'India'], ['DR', 'Drought in Southern Africa', 'Orange', 26, -18, 'Zambia, Zimbabwe'], ['FL', 'Flood in Testland', 'Red', 100.5, 14, 'Thailand']].map((a, i) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: [a[3], a[4]] }, properties: { eventtype: a[0], eventid: 1001351 + i, name: a[1], description: a[1], htmldescription: 'Orange alert for <b>' + a[1] + '</b> affecting many people', alertlevel: a[2], alertscore: 2,
    iscurrent: 'true', country: a[5], fromdate: '2026-11-16T18:00:00', todate: '2026-11-18T18:00:00', datemodified: '2026-11-18T12:00:00', url: { report: 'https://www.gdacs.org/report.aspx?eventid=1', details: '', geometry: '' }, severitydata: { severity: 83.3, severitytext: 'Tropical Storm (maximum wind speed of 83 km/h)', severityunit: 'km/h' } } })) };
const hubs = [[50,8],[40,-75],[34,-118],[25,55],[1,104],[35,139],[28,77],[19,73],[51,0],[41,-87],[-23,-46],[-33,151],[31,121],[13,80]];
const states = { time: Math.floor(now / 1000), states: Array.from({ length: 9000 }, (_, i) => { const h = hubs[i % hubs.length];
  const r = Math.pow(rnd(), 1.4) * 34, a = rnd() * 6.283;
  return [(0x400000 + i).toString(16), 'TST' + (100 + i % 900) + ' ', 'Testland', Math.floor(now / 1000), Math.floor(now / 1000), h[1] + r * Math.cos(a) * 1.5, h[0] + r * Math.sin(a), 10500, false, 230, rnd() * 360, 0, null, 10800, '1000', false, 0]; }) };
const doy = ((now - Date.UTC(new Date(now).getUTCFullYear(), 0, 1)) / 864e5 + 1 - 0.3).toFixed(8).padStart(12, '0');
const tle = (n, name, incl, raan, ma, mm) => { const id = String(n).padStart(5, '0');
  return name + '\n1 ' + id + 'U 20001A   26' + doy + '  .00001000  00000-0  10000-4 0  9990\n2 ' + id + ' ' + incl.toFixed(4).padStart(8) + ' ' + raan.toFixed(4).padStart(8) + ' 0005000 ' + (0).toFixed(4).padStart(8) + ' ' + ma.toFixed(4).padStart(8) + ' ' + mm.toFixed(8).padStart(11) + '    10\n'; };
const sl = Array.from({ length: 7000 }, (_, i) => tle(44000 + i, 'STARLINK-' + (1000 + i), i % 5 ? 53.05 : 70, (i % 72) * 5 + rnd(), rnd() * 360, 15.06)).join('');
const active = tle(25544, 'ISS (ZARYA)', 51.64, 59.2, 347.6, 15.5) + tle(48274, 'CSS (TIANHE)', 41.47, 120, 100, 15.6) + sl +
  Array.from({ length: 640 }, (_, i) => tle(52000 + i, 'ONEWEB-' + String(i).padStart(4, '0'), 87.9, (i % 12) * 15, rnd() * 360, 13.1)).join('') +
  Array.from({ length: 31 }, (_, i) => tle(30000 + i, 'GPS BIIF-' + i + '  (PRN ' + i + ')', 55, (i % 6) * 60, rnd() * 360, 2.0056)).join('') +
  Array.from({ length: 24 }, (_, i) => tle(31000 + i, 'COSMOS 24' + (30 + i) + ' (7' + (20 + i) + ')', 64.8, (i % 3) * 120, rnd() * 360, 2.1310)).join('') +
  Array.from({ length: 28 }, (_, i) => tle(32000 + i, 'GSAT02' + String(i).padStart(2, '0') + ' (GALILEO ' + i + ')', 56, (i % 3) * 120 + 40, rnd() * 360, 1.7047)).join('') +
  Array.from({ length: 520 }, (_, i) => tle(33000 + i, 'COMSAT ' + i, 0.05, rnd() * 360, rnd() * 360, 1.0027)).join('') +
  Array.from({ length: 2600 }, (_, i) => tle(60000 + i, i % 9 ? 'EARTH OBSERVER ' + i : 'HUBBLE-LIKE ' + i, 97.5 - (i % 7) * 6, rnd() * 360, rnd() * 360, 14.2 + rnd() * 1.1)).join('');
const debris = Array.from({ length: 900 }, (_, i) => tle(29700 + i, 'FENGYUN 1C DEB', 98.6, rnd() * 360, rnd() * 360, 14.1 + rnd())).join('');
const fam = (n0, name, n, incl, mm) => Array.from({ length: n }, (_, i) => tle(n0 + i, name, incl, rnd() * 360, rnd() * 360, typeof mm === 'function' ? mm(i) : mm + rnd() * 0.6)).join('');
const debrisAll = fam(29700, 'FENGYUN 1C DEB', 900, 98.6, 14.1) + fam(33700, 'COSMOS 2251 DEB', 520, 74, 14.3) + fam(34700, 'IRIDIUM 33 DEB', 160, 86.4, 14.4) + fam(64000, 'CZ-6A DEB', 310, 88, 13.9) + fam(8000, 'SL-8 DEB', 210, 82.9, 13.7) +
  fam(41000, 'COSMOS 1408 DEB', 9, 82.5, i => 16.05 + i * 0.03) + tle(47000, 'DEBUT (ORIGAMI)', 51.6, 10, 10, 15.4);
const rocketsAll = fam(20000, 'FALCON 9 R/B', 60, 28.5, 12.2) + fam(21000, 'CZ-2C R/B', 140, 63, 14.6) + fam(22000, 'SL-8 R/B', 180, 74, 13.8) + fam(23000, 'ATLAS 5 CENTAUR R/B', 40, 26, 2.3) + fam(24000, 'SL-16 R/B', 22, 71, 14.15) + tle(24900, 'ELECTRON R/B', 97.5, 5, 5, 16.2);
const deadCosmos = fam(13000, 'COSMOS 1500', 900, 74, 13.6) + fam(33700, 'COSMOS 2251 DEB', 50, 74, 14.3) + fam(31000, 'COSMOS 2430 (720)', 24, 64.8, 2.131) + fam(16000, 'COSMOS 1700 COOLANT', 5, 65, 13.5) + fam(17000, 'COSMOSAT X', 3, 65, 14);
const tca = k => new Date(now + k * 36e5).toISOString().replace('T', ' ').slice(0, 23);
const socrates = 'NORAD_CAT_ID_1,OBJECT_NAME_1,DSE_1,NORAD_CAT_ID_2,OBJECT_NAME_2,DSE_2,TCA,TCA_RANGE,TCA_RELATIVE_SPEED,MAX_PROB,DILUTION\n' +
  [[44001, 'STARLINK-1001 [+]', 29701, 'FENGYUN 1C DEB [-]', 31, 0.012, 14.211], [60003, 'EARTH OBSERVER 3 [+]', 22004, 'SL-8 R/B [-]', 52, 0.038, 11.02], [52010, 'ONEWEB-0010 [+]', 33710, 'COSMOS 2251 DEB [-]', 7, 0.061, 9.87],
   [44100, '"STARLINK-1100, TEST" [+]', 64010, 'CZ-6A DEB [-]', 101, 0.094, 13.3], [60020, 'EARTH OBSERVER 20 [P]', 60500, 'EARTH OBSERVER 500 [+]', 140, 0.21, 5.2], [99991, 'OLD SAT [-]', 99992, 'PAST EVENT [-]', -30, 0.004, 12]]
    .map(r => [r[0], r[1], 1.9, r[2], r[3], 3.1, tca(r[4]), r[5].toFixed(3), r[6].toFixed(3), '1.234E-03', '0.012'].join(',')).join('\n') + '\n';
const station = { id: 4, name: 'International Space Station', orbit: 'Low Earth Orbit', onboard_crew: 7, docked_vehicles: 3, docking_location: [
  { name: 'Harmony forward', currently_docked: { docking: new Date(now - 49 * 864e5).toISOString(), flight_vehicle_chaser: { spacecraft: { name: 'Crew Dragon Grace' } } } }, { name: 'Zarya nadir', currently_docked: null },
  { name: 'Zvezda aft', currently_docked: { docking: new Date(now - 200 * 864e5).toISOString(), flight_vehicle_chaser: { spacecraft: { name: 'Progress MS-34' } } } }, { name: 'Poisk zenith', currently_docked: { docking: new Date(now - 60 * 864e5).toISOString(), flight_vehicle_chaser: { spacecraft: { name: 'Progress MS-35' } } } }] };
const co2 = { co2: Array.from({ length: 3950 }, (_, i) => { const d = new Date(Date.UTC(2016, 0, 25) + i * 864e5); return { year: String(d.getUTCFullYear()), month: String(d.getUTCMonth() + 1), day: String(d.getUTCDate()), cycle: (402 + i * 0.0067 + 3 * Math.sin(i / 58)).toFixed(2), trend: (402 + i * 0.0067).toFixed(2) }; }) };
const trainsFi = Array.from({ length: 86 }, (_, i) => ({ trainNumber: 20 + i, departureDate: '2026-11-18', timestamp: new Date(now - 4000).toISOString(), location: { type: 'Point', coordinates: [22 + rnd() * 7, 60.2 + rnd() * 6] }, speed: Math.round(rnd() * 160), accuracy: 0 }));
const amtrak = {}; for (let i = 0; i < 120; i++) amtrak[String(i + 1)] = [{ routeName: ['Southwest Chief', 'Coast Starlight', 'Acela', 'Empire Builder'][i % 4], trainNum: String(i + 1), trainID: (i + 1) + '-18', lat: 30 + rnd() * 17, lon: -120 + rnd() * 45, trainTimely: '', velocity: 20 + rnd() * 60, heading: ['N', 'SE', 'W'][i % 3],
  trainState: i % 11 ? 'Active' : 'Predeparture', origName: 'Chicago Union Station', destName: 'Los Angeles Union Station', provider: i % 9 ? 'Amtrak' : 'Via', lastValTS: new Date(now - 60000).toISOString(), stations: [] }];
const camsFi = { type: 'FeatureCollection', dataUpdatedTime: new Date().toISOString(), features: Array.from({ length: 420 }, (_, i) => ({ type: 'Feature', id: 'C' + String(1000 + i).padStart(5, '0'), geometry: { type: 'Point', coordinates: [21.5 + rnd() * 8.5, 60 + rnd() * 8, 0] },
  properties: { id: 'C' + String(1000 + i).padStart(5, '0'), name: ['vt4_Oulu_Lintula', 'kt51_Inkoo', 'st101_Helsinki'][i % 3], collectionStatus: i % 30 ? 'GATHERING' : 'REMOVED_TEMPORARILY', state: null, presets: [{ id: 'C' + String(1000 + i).padStart(5, '0') + '01', inCollection: true }] } })) };
const camsLdn = Array.from({ length: 300 }, (_, i) => ({ id: 'JamCams_00001.0' + (4000 + i), commonName: 'Test Road / Camera ' + i, placeType: 'JamCam', lat: 51.38 + rnd() * 0.25, lon: -0.4 + rnd() * 0.6, additionalProperties: [{ key: 'available', value: i % 20 ? 'true' : 'false' },
  { key: 'imageUrl', value: 'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/0000' + i + '.jpg' }, { key: 'videoUrl', value: 'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/0000' + i + '.mp4' }, { key: 'view', value: 'SOUTH - A214 Trinity Rd' }] }));
const camsSg = { items: [{ timestamp: new Date().toISOString(), cameras: Array.from({ length: 8 }, (_, i) => ({ timestamp: new Date().toISOString(), image: 'https://images.data.gov.sg/api/traffic-images/x' + i + '.jpg', location: { latitude: 1.29 + rnd() * 0.1, longitude: 103.7 + rnd() * 0.25 }, camera_id: String(2701 + i) })) }] };
const cableLine = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n + 4 * Math.sin(Math.PI * i / n)]);
const cables = { type: 'FeatureCollection', features: [['atl-1', [-74, 40], [-9, 39]], ['atl-2', [-80, 26], [-5, 50]], ['ind-1', [72.9, 19], [32, 30]], ['ind-2', [80, 13], [103.8, 1.3]], ['pac-1', [139.7, 35], [202, 21]], ['pac-2', [-158, 21], [-118, 34]], ['afr-1', [-17, 14.7], [18.4, -33.9]], ['sam-1', [-43, -23], [-9, 38.7]]]
  .map((c, i) => ({ type: 'Feature', properties: { id: c[0], name: c[0].toUpperCase(), color: '#939597', feature_id: c[0] + '-0', coordinates: c[1] }, geometry: { type: 'MultiLineString', coordinates: [cableLine(c[1], c[2], i % 2 ? 6 : 40)] } })) };
const sounds = { total_results: 60, results: Array.from({ length: 60 }, (_, i) => ({ id: 7000 + i, uri: 'https://www.inaturalist.org/observations/' + (7000 + i), species_guess: 'Test frog', taxon: { name: 'Hyla testus', preferred_common_name: ['spring peeper', 'common nightingale', 'field cricket'][i % 3], iconic_taxon_name: ['Amphibia', 'Aves', 'Insecta'][i % 3], wikipedia_url: 'https://en.wikipedia.org/wiki/Frog' },
  place_guess: 'Test Marsh, Testland', time_observed_at: new Date(now - i * 4e6).toISOString(), created_at: new Date(now - i * 3e6).toISOString(), geojson: { type: 'Point', coordinates: [-100 + rnd() * 240, -40 + rnd() * 100] }, user: { login: 'naturalist' + i },
  photos: i % 2 ? [{ url: 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/square.jpg', attribution: '(c) someone' }] : [], sounds: i % 10 ? [{ id: i, license_code: 'cc-by-nc', attribution: '(c) naturalist, some rights reserved (CC BY-NC)', file_url: 'https://example.org/stream-sound' + i + '.wav', file_content_type: 'audio/x-wav' }] : [{ id: i, file_url: null }] })) };
// the same stand-in orbits as CelesTrak's table form (CSV); some get six-digit catalogue numbers, which the two-line form cannot carry
const toCsv = t => { const L = t.trim().split('\n'), out = ['OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT'];
  const ep = new Date(Date.UTC(new Date(now).getUTCFullYear(), 0, 1) + (parseFloat(doy) - 1) * 864e5).toISOString().replace('Z', '') + '000';
  for (let i = 0; i + 2 < L.length; i += 3) { const a = L[i + 1], b = L[i + 2], id = +a.slice(2, 7), big = id >= 50000 && id < 50300 ? id + 60000 : id;
    out.push([L[i].includes(',') ? '"' + L[i] + '"' : L[i], '2020-001A', ep, +b.slice(52, 63), '.' + b.slice(26, 33), +b.slice(8, 16), +b.slice(17, 25), +b.slice(34, 42), +b.slice(43, 51), 0, 'U', big, 999, 1, '.10000E-3', '.00001', 0].join(',')); }
  return out.join('\r\n') + '\r\n'; };
const dsnXml = '<?xml version="1.0"?><dsn><station name="gdscc" friendlyName="Goldstone" timeUTC="1794988453000" timeZoneOffset="-28800000.0"/>' +
  '<dish name="DSS14" azimuthAngle="90" elevationAngle="45" windSpeed="5" isMSPA="false" isArray="false" isDDOR="false" activity="Engineering Upgrades"><target name="DSN" id="99" uplegRange="-1" downlegRange="-1" rtlt="-1"/></dish>' +
  '<dish name="DSS25" azimuthAngle="200" elevationAngle="30" windSpeed="5" isMSPA="false" isArray="false" isDDOR="false" activity="TT&amp;C"><upSignal active="true" signalType="data" dataRate="2000" frequency="7.1e9" band="X" power="4.9" spacecraft="JNO" spacecraftID="-61"/><downSignal active="true" signalType="data" dataRate="120000" frequency="8.4e9" band="X" power="-130" spacecraft="JNO" spacecraftID="-61"/><target name="JNO" id="61" uplegRange="8.1e8" downlegRange="8.1e8" rtlt="5400"/></dish>' +
  '<station name="mdscc" friendlyName="Madrid" timeUTC="1794988453000" timeZoneOffset="3600000.0"/><dish name="DSS63" azimuthAngle="10" elevationAngle="20" windSpeed="3" isMSPA="false" isArray="false" isDDOR="false" activity="TT&amp;C"><downSignal active="true" signalType="data" dataRate="245000" frequency="2.2e9" band="S" power="-120" spacecraft="SOHO" spacecraftID="-21"/><target name="SOHO" id="21" uplegRange="1.5e6" downlegRange="1.5e6" rtlt="10"/></dish>' +
  '<station name="cdscc" friendlyName="Canberra" timeUTC="1794988453000" timeZoneOffset="39600000.0"/><dish name="DSS43" azimuthAngle="10" elevationAngle="20" windSpeed="3" isMSPA="false" isArray="false" isDDOR="false" activity="TT&amp;C"><downSignal active="true" signalType="data" dataRate="160" frequency="8.4e9" band="X" power="-158" spacecraft="VGR2" spacecraftID="-32"/><target name="VGR2" id="32" uplegRange="2.11e10" downlegRange="2.11e10" rtlt="140500"/></dish>' +
  '<dish name="DSS35" azimuthAngle="10" elevationAngle="20" windSpeed="3" isMSPA="false" isArray="false" isDDOR="false" activity="TT&amp;C"><downSignal active="false" signalType="none" dataRate="0" frequency="0" band="X" power="0" spacecraft="NHPC" spacecraftID="-98"/><target name="NHPC" id="98" uplegRange="9.5e9" downlegRange="9.5e9" rtlt="63000"/></dish><timestamp>1794988453000</timestamp></dsn>';
const nws = { type: 'FeatureCollection', features: Array.from({ length: 30 }, (_, i) => { const lo = -100 + rnd() * 20, la = 30 + rnd() * 12; return { id: 'https://api.weather.gov/alerts/urn:oid:' + i, type: 'Feature', geometry: i % 3 === 2 ? null : { type: 'Polygon', coordinates: [[[lo, la], [lo + .6, la], [lo + .6, la + .5], [lo, la + .5], [lo, la]]] },
  properties: { id: 'urn:oid:' + i, areaDesc: 'Test County, TX; Other County, TX', sent: new Date(now - i * 9e5).toISOString(), effective: new Date(now - i * 9e5).toISOString(), expires: new Date(now + 36e5).toISOString(), ends: new Date(now + 54e5).toISOString(), status: 'Actual', messageType: 'Alert',
    severity: i % 7 ? 'Severe' : 'Extreme', certainty: 'Observed', urgency: 'Immediate', event: ['Severe Thunderstorm Warning', 'Flash Flood Warning', 'Tornado Warning'][i % 3], senderName: 'NWS Fort Worth TX', headline: 'Warning issued until 9 PM CST by NWS Fort Worth TX', description: 'At 742 PM CST, a severe thunderstorm was located near Test Town, moving east at 35 mph.\n\nHAZARD...60 mph wind gusts and quarter size hail.', instruction: 'For your protection move to an interior room on the lowest floor of a building.' } }; }) };
const mostread = { mostread: { date: '2026-11-18Z', articles: [['Main_Page', 5e6], ['Example_person', 1234567], ['Another_topic', 654321], ['Third_thing', 43210], ['Special:Search', 99999], ['Fourth_item', 32100]].map((a, i) => ({ views: a[1], rank: i + 1, type: 'standard', title: a[0], normalizedtitle: a[0].replace(/_/g, ' '),
  description: 'short description of the topic', extract: 'A long opening paragraph about this topic that explains what it is and why people might be reading about it today, taken from the top of the article.', thumbnail: { source: 'https://upload.wikimedia.org/thumb' + i + '.jpg' }, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/' + a[0] } } })) }, news: [], onthisday: [] };
const pastL = { count: 6, results: [['Long March 2D | Shijian 24', 0.3, 'Launch Successful'], ['Vulcan VC6L | Amazon Leo (LV-01)', 3.2, 'Launch Failure'], ['Electron | The Mountain God Rises', 4.9, 'Launch Successful'], ['Starship | Starlink Group 31-2', 5.6, 'Launch Successful']].map((l, i) => ({ id: 'p' + i, name: l[0], net: new Date(now - l[1] * 864e5).toISOString(), status: { id: 3, name: l[2], abbrev: 'x' }, image: { image_url: 'https://upload.wikimedia.org/l' + i + '.jpg', thumbnail_url: 'https://upload.wikimedia.org/lt' + i + '.jpg' } })) };
const groups = {
  stations: tle(25544, 'ISS (ZARYA)', 51.64, 59.2, 347.6, 15.5) + tle(48274, 'CSS (TIANHE)', 41.47, 120, 100, 15.6) + tle(49044, 'ISS (NAUKA)', 51.64, 59.2, 347.6, 15.5),
  active, 'fengyun-1c-debris': debris
};
const ovation = { 'Observation Time': '2026-11-18T19:52:00Z', 'Forecast Time': '2026-11-18T21:00:00Z', 'Data Format': '[Longitude, Latitude, Aurora]', coordinates: [] };
for (let lo = 0; lo < 360; lo++) for (let la = -90; la <= 90; la++) { const c = 67 + 4 * Math.cos((lo - 80) * Math.PI / 180); ovation.coordinates.push([lo, la, Math.round(Math.max(0, 62 * Math.exp(-Math.pow((Math.abs(la) - c) / 3.2, 2)) * (0.6 + 0.4 * Math.sin(lo / 9))))]); }
const kp = Array.from({ length: 30 }, (_, i) => ({ time_tag: new Date(now - (30 - i) * 3 * 36e5).toISOString().slice(0, 19), Kp: +(1.5 + 3.5 * Math.abs(Math.sin(i / 4))).toFixed(2), a_running: 9, station_count: 8 }));
const alerts = [['EF3A', 'CONTINUED ALERT: Electron 2MeV Integral Flux exceeded 1,000pfu'], ['A20F', 'WATCH: Geomagnetic Storm Category G1 Predicted']].map((a, i) => ({ product_id: a[0], issue_datetime: new Date(now - (i + 1) * 9 * 36e5).toISOString().replace('T', ' ').slice(0, 23), message: 'Space Weather Message Code: ' + a[0] + '\r\nSerial Number: 1\r\nIssue Time: 2026 Nov 17 0848 UTC\r\n\r\n' + a[1] + '\r\nPotential Impacts: test text.' }));
const launches = { count: 474, results: [['Long March 2D | Unknown Payload', 0.14, 38.86, 111.59, 'Taiyuan Satellite Launch Center, China'], ['Falcon 9 Block 5 | USSF-317', 1.3, 28.56, -80.58, 'Cape Canaveral SFS, FL, USA'], ['Electron | Test Mission', 3, -39.26, 177.86, 'Rocket Lab LC-1, Mahia Peninsula, New Zealand'], ['Ariane 62 | Sentinel', 6, 5.24, -52.77, 'Guiana Space Centre, French Guiana']].map((l, i) => ({
  id: 'l' + i, name: l[0], net: new Date(now + l[1] * 864e5).toISOString(), status: { id: 1, name: 'Go for Launch', abbrev: 'Go' }, launch_service_provider: { name: 'Test Agency' }, rocket: { configuration: { name: l[0].split(' | ')[0], full_name: l[0].split(' | ')[0] } },
  mission: { name: 'M', description: 'A test payload heading to orbit for demonstration purposes.', orbit: { name: 'Low Earth Orbit' }, vid_urls: [], info_urls: [] }, pad: { name: 'Pad ' + i, latitude: l[2], longitude: l[3], location: { name: l[4] } }, image: null })) };
const people = { count: 12, results: ['Jessica Watkins|NASA', 'Starman|SpX', 'Joshua Kutryk|CSA', 'Anna Kikina|RFSA', 'Zhu Yangzhu|CNSA', 'Laika|CCCP'].map(s => ({ name: s.split('|')[0], agency: { name: 'x', abbrev: s.split('|')[1] }, type: { id: 1, name: /Starman|Laika/.test(s) ? 'Non-Human' : 'Government' } })) };
const newsHtml = '<div class="mw-parser-output"><div class="current-events-main vevent"><div class="current-events-content description">' +
  '<p><b>Armed conflicts and attacks</b></p><ul><li><a href="/wiki/Example_war" title="Example war">Example war</a><ul><li>Forces strike a fuel depot near <a href="/wiki/Kharkiv" title="Kharkiv">Kharkiv</a>, and officials say power is out across the region. <a rel="nofollow" class="external text" href="https://example.org/a">(Reuters)</a></li></ul></li></ul>' +
  '<p><b>Disasters and accidents</b></p><ul><li>A magnitude 6.1 earthquake strikes western <a href="/wiki/Nepal" title="Nepal">Nepal</a>, damaging hundreds of homes. <a rel="nofollow" class="external text" href="https://example.org/b">(BBC News)</a></li><li>Flooding in <a href="/wiki/Bangkok" title="Bangkok">Bangkok</a> forces thousands to leave their homes. <a rel="nofollow" class="external text" href="https://example.org/c">(AP)</a></li></ul>' +
  '<p><b>Science and technology</b></p><ul><li>Researchers announce a new result with no place attached to it at all today. <a rel="nofollow" class="external text" href="https://example.org/d">(Nature)</a></li><li><a href="/wiki/Brazil" title="Brazil">Brazil</a> launches its first homegrown satellite from <a href="/wiki/Alc%C3%A2ntara_Space_Center" title="Alcântara Space Center">Alcântara</a>. <a rel="nofollow" class="external text" href="https://example.org/e">(G1)</a></li></ul></div></div></div>';
const coords = { Kharkiv: [49.99, 36.23], Nepal: [28, 84], Bangkok: [13.75, 100.5], Brazil: [-10, -52] };
const ships = { type: 'FeatureCollection', dataUpdatedTime: new Date().toISOString(), features: Array.from({ length: 300 }, (_, i) => ({ mmsi: 230000000 + i, type: 'Feature', geometry: { type: 'Point', coordinates: [19 + rnd() * 8, 58.5 + rnd() * 6] }, properties: { mmsi: 230000000 + i, sog: rnd() * 14, cog: rnd() * 360, navStat: 0, rot: 0, posAcc: false, raim: false, heading: 104, timestamp: 1, timestampExternal: now - rnd() * 6e5 } })) };
const radios = Array.from({ length: 300 }, (_, i) => ({ stationuuid: 'r' + i, name: 'Radio Test ' + i, url_resolved: 'https://example.org/stream' + i, homepage: 'https://example.org', favicon: '', country: 'Testland', state: 'Test State', tags: 'pop,news,talk', language: 'english', hls: 0, codec: 'MP3', bitrate: 128, geo_lat: -40 + rnd() * 100, geo_long: -120 + rnd() * 260, clickcount: 400 - i }));
const wav = (() => { const n = 8000 * 6, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(6 * Math.sin(i / 3)); return b; })();
const fireballs = { fields: ['date', 'energy', 'impact-e', 'lat', 'lat-dir', 'lon', 'lon-dir', 'alt', 'vel'], data: Array.from({ length: 20 }, (_, i) => [new Date(now - i * 12 * 864e5).toISOString().replace('T', ' ').slice(0, 19), '2.2', (0.08 + rnd() * 2).toFixed(2), (rnd() * 60).toFixed(1), rnd() < .5 ? 'S' : 'N', (rnd() * 170).toFixed(1), rnd() < .5 ? 'W' : 'E', '37.0', null]) };
const cad = { fields: ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'], count: 3, data: [['2026 WH', '1', '2461362.57', '2026-Nov-19 01:52', '0.0117446', '0.0117', '0.0117', '8.96', '8.94', '< 00:01', '27.017'], ['2026 WA', '1', '2461363', '2026-Nov-21 11:02', '0.031', '0.03', '0.03', '12', '12', '< 00:01', '24.2'], ['2021 AB', '1', '2461365', '2026-Nov-24 09:10', '0.044', '0.04', '0.04', '6', '6', '< 00:01', '22.9']] };
const meteoOne = (la, lo, full) => { const o = { latitude: la, longitude: lo, elevation: 216, utc_offset_seconds: Math.round(lo / 15) * 3600, timezone: 'Etc/GMT', current: { time: '2026-11-19T01:00', temperature_2m: Math.round(28 - Math.abs(la) * 0.45 + rnd() * 4), apparent_temperature: 21, relative_humidity_2m: 62, precipitation: 0, weather_code: [0, 2, 3, 61, 95][Math.floor(rnd() * 5)], cloud_cover: 40, wind_speed_10m: 4 + 9 * Math.abs(Math.sin(la / 14)), wind_direction_10m: la > 30 || la < -30 ? 250 + 40 * Math.sin(lo / 30) : 70 + 30 * Math.cos(lo / 25), is_day: 1 } };
  if (full) { o.hourly = { time: [], temperature_2m: Array.from({ length: 24 }, (_, i) => 19 + 7 * Math.sin((i - 6) / 24 * 6.283)) }; o.daily = { time: Array.from({ length: 6 }, (_, i) => new Date(now + i * 864e5).toISOString().slice(0, 10)), weather_code: [0, 2, 61, 3, 95, 1], temperature_2m_max: [31, 32, 29, 30, 28, 31], temperature_2m_min: [22, 23, 22, 21, 22, 23], precipitation_probability_max: [0, 10, 80, 30, 65, 5], sunrise: ['2026-11-19T06:42'], sunset: ['2026-11-19T17:31'] }; }
  return o; };

(async () => {
  const cloudJpg = await sharp(Buffer.from(Array.from({ length: 128 * 64 }, () => (rnd() < 0.3 ? 255 : 0))), { raw: { width: 128, height: 64, channels: 1 } }).blur(3.2).resize(1024, 512, { kernel: 'cubic' }).jpeg({ quality: 70 }).toBuffer();
  const ctLog = [], ct = { status: 0, silent: false }; let refuse = true;
  const MONEY = { EUR: 0.86, JPY: 156, GBP: 0.75, CNY: 7.1, INR: 90, CHF: 0.8, CAD: 1.4, AUD: 1.53, KRW: 1460, BRL: 5.4, MXN: 18.4, ZAR: 17.2, TRY: 42, SGD: 1.3, NGN: 1445, ARS: 1450, EGP: 47.6, SAR: 3.75, AED: 3.6725, THB: 32, MYR: 4.1, IDR: 16600, PHP: 58.7, PKR: 281, BDT: 122, VND: 26300, RUB: 78, PLN: 3.65, SEK: 9.5, NOK: 10.2, DKK: 6.42, CZK: 20.9, HUF: 330, ILS: 3.3, NZD: 1.75, CLP: 930, COP: 3750, PEN: 3.37, KES: 129, GHS: 11, ETB: 155 };
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const mode = process.argv[2] || 'ok', action = process.argv[3] || '';
  const only = process.argv[4];
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    if (only && only !== name) continue;
    if (process.env.VW && name === 'desktop') { vp.width = +process.env.VW; vp.height = +process.env.VH || vp.height; }
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: +process.env.DPR || (name === 'phone' || action === 'readme' ? 2 : 1) });      /* the README's pictures are taken at twice the density, so they stay sharp */
    if (process.env.WARM_NOGESTURE) await page.addInitScript(() => { Object.defineProperty(navigator, 'userActivation', { get: () => ({ hasBeenActive: !!window.__gesture, isActive: false }) }); });      /* a visitor who has not clicked or pressed anything yet */
    const errors = [], unknown = new Set(), gibsLog = []; let satLib = 0;
    page.on('requestfailed', r => { if (process.env.NETLOG && !/fonts/.test(r.url())) console.log('FAILED', r.url().slice(0, 90)); });
    page.on('requestfinished', r => { if (process.env.NETLOG && /met\.no|open-meteo\.com\/v1\/forecast\?latitude=19/.test(r.url())) console.log('OK', r.url().slice(0, 90)); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route('**/*', route => {
      const u = route.request().url(), U = new URL(u);
      const js = body => route.fulfill({ contentType: 'application/javascript', body });
      const cors = { 'access-control-allow-origin': '*' };
      const json = o => route.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
      const text = t => route.fulfill({ contentType: 'text/plain', headers: cors, body: t });
      if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      if (action === 'fatal' && !(u.startsWith('file:') || u.startsWith('data:'))) return route.abort();      /* nothing arrives at all, not even the 3D engine */
      if (u.includes('three.min.js')) return js(nm('three/build/three.min.js'));
      if (u.includes('OrbitControls')) return js(nm('three/examples/js/controls/OrbitControls.js'));
      if (u.includes('satellite.min.js')) { satLib++; return js(nm('satellite.js/dist/satellite.min.js')); }
      if (u.includes('hls.light.min.js')) return mode === 'offline' ? route.abort() : js(nm('hls.js/dist/hls.light.min.js'));
      if (mode === 'offline') return route.abort();
      const h = U.hostname, q = U.searchParams;
      const primary = ['earthquake.usgs.gov', 'opensky-network.org', 'celestrak.org', 'geocoding-api.open-meteo.com', 'nominatim.openstreetmap.org', 'api.inaturalist.org', 'api.frankfurter.dev', 'api.worldbank.org', 'api.coinbase.com', 'caldays.com', 'get.geojs.io', 'api.adsbdb.com', 'api.adsb.lol'];
      if (mode === 'backup' && (primary.includes(h) || (h === 'api.open-meteo.com' && !q.get('latitude').includes(',')) || (h === 'services.swpc.noaa.gov' && u.includes('k-index')))) return route.abort();
      if (h === 'kanari.io') return json({ events: Array.from({ length: 1400 }, (_, i) => { const z = [[-8, 22], [8, 5], [-12, -55], [15, 100], [-20, 130], [45, -110], [60, 100]][i % 7]; return { id: 'k' + i, centroid: [z[1] + (rnd() - .5) * 26, z[0] + (rnd() - .5) * 14], count: 1 + Math.floor(rnd() * 9), firstSeen: new Date(now - 9e6).toISOString(), lastSeen: new Date(now - rnd() * 6e6).toISOString(), maxFrp: rnd() * rnd() * 400, confidence: ['possible', 'probable', 'corrobore'][i % 3] }; }), meta: { truncated: false } });
      if (h === 'api.inaturalist.org' && q.get('sounds')) return json(sounds);
      if (h === 'api.inaturalist.org') return json({ total_results: 99, results: Array.from({ length: 140 }, (_, i) => ({ id: 9000 + i, uri: 'https://www.inaturalist.org/observations/' + (9000 + i), species_guess: 'Test finch', taxon: { name: 'Fringilla testus', preferred_common_name: ['house sparrow', 'monarch butterfly', 'red fox', 'oak tree'][i % 4], iconic_taxon_name: ['Aves', 'Insecta', 'Mammalia', 'Plantae'][i % 4], wikipedia_url: 'https://en.wikipedia.org/wiki/House_sparrow' }, place_guess: 'Test Park, Somewhere', geojson: { coordinates: [-120 + rnd() * 260, -40 + rnd() * 100] }, time_observed_at: new Date(now - rnd() * 2e7).toISOString(), photos: [{ url: 'https://example.org/photos/1/square.jpg', attribution: '(c) tester, some rights reserved (CC BY-NC)' }], user: { login: 'naturalist' + i } })) });
      if (h === 'api.gbif.org') return json({ results: Array.from({ length: 80 }, (_, i) => ({ key: 5000 + i, species: 'Passer domesticus', vernacularName: 'House Sparrow', class: 'Aves', kingdom: 'Animalia', country: 'Testland', eventDate: new Date(now - 9e7).toISOString(), decimalLatitude: -40 + rnd() * 100, decimalLongitude: -120 + rnd() * 260, media: [{ identifier: 'https://example.org/p.jpg', rightsHolder: 'tester' }], recordedBy: 'tester' })) });
      if (h === 'api.citybik.es') return u.includes('/networks/') ? json({ network: { stations: Array.from({ length: 40 }, () => ({ free_bikes: 5, empty_slots: 7 })) } }) : json({ networks: Array.from({ length: 300 }, (_, i) => ({ id: 'net' + i, name: 'Bike Net ' + i, location: { city: 'City ' + i, country: 'TL', latitude: -35 + rnd() * 95, longitude: -120 + rnd() * 260 } })) });
      if (h === 'epic.gsfc.nasa.gov') return u.includes('/api/') ? json([{ identifier: '1', caption: 'x', image: 'epic_1b_20261113201540', date: '2026-11-13 20:10:52', centroid_coordinates: { lat: -12.63, lon: -136.69 } }]) : route.fulfill({ contentType: 'image/jpeg', body: cloudJpg });
      if (h === 'api.spaceflightnewsapi.net') return json({ count: 2, results: [{ id: 1, title: 'Insufficient fuel flow may have doomed test rocket', url: 'https://example.org/n1', image_url: null, news_site: 'SpaceNews', summary: 'A short summary of the article for testing.', published_at: new Date(now - 4e6).toISOString() }, { id: 2, title: 'New logistics centre announced for launch site', url: 'https://example.org/n2', image_url: null, news_site: 'SpacePolicyOnline.com', summary: 'Another summary.', published_at: new Date(now - 9e6).toISOString() }] });
      if (h === 'statisticsoftheworld.com') return json({ country: { id: 'IND', iso2: 'IN', name: 'India', region: 'South Asia', incomeLevel: 'Lower middle income', capitalCity: 'New Delhi' }, indicators: [{ id: 'SP.POP.TOTL', label: 'Population, total', value: 1450935791, year: 2025 }, { id: 'NY.GDP.PCAP.CD', label: 'GDP per capita (current US$)', value: 2711.4, year: 2025 }, { id: 'SP.DYN.LE00.IN', label: 'Life expectancy at birth, total (years)', value: 72.2, year: 2024 }], meta: { attribution: 'x' } });
      /* money: answers shaped as the real services' were on 29 November 2026. A year back the rupee stood 5% higher, the Argentine peso 30% higher, the euro 8% lower. */
      const past = c => MONEY[c] * (c === 'INR' ? 0.95 : c === 'ARS' ? 0.7 : c === 'EUR' ? 1.08 : 1.01), lower = back => Object.fromEntries(Object.keys(MONEY).map(c => [c.toLowerCase(), back ? past(c) : MONEY[c]]));
      if (h === 'api.frankfurter.dev') { const back = q.get('date'); return U.pathname.startsWith('/v2/') ? json(Object.keys(MONEY).map(c => ({ date: back || '2026-11-27', base: 'USD', quote: c, rate: back ? past(c) : MONEY[c] }))) : json({ amount: 1, base: 'USD', date: '2026-11-27', rates: MONEY }); }
      if (h === 'open.er-api.com') return json({ result: 'success', base_code: 'USD', rates: Object.assign({ USD: 1 }, MONEY) });
      if (h === 'api.coinbase.com') return json({ data: { currency: 'USD', rates: Object.assign(Object.fromEntries(Object.entries(MONEY).map(([c, v]) => [c, String(v)])), { BTC: '0.0000125', ETH: '0.000433' }) } });
      if (h === 'cdn.jsdelivr.net' && U.pathname.includes('currency-api')) { const back = !U.pathname.includes('@latest'); return json({ date: '2026-11-27', usd: Object.assign(lower(back), { btc: 0.0000126, eth: 0.00044 }) }); }
      if (h === 'api.worldbank.org') {
        const eco = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'economy.json'), 'utf8')), code = decodeURIComponent(U.pathname.split('/indicator/')[1] || ''), fig = Object.keys(eco.codes).find(k => eco.codes[k] === code);
        if (!fig) return json([{ message: [{ id: '120', key: 'Invalid value', value: 'The provided parameter value is not valid' }] }]);
        /* one country's figure year by year (the line in its card): rising to the built-in figure, with a dip in 2009; and three rows that must be ignored: an empty year, a figure no economy could have, a year before 1990 */
        const one = /\/country\/([A-Za-z]{2})\/indicator\//.exec(U.pathname);
        if (one) {
          const cc = one[1].toUpperCase(), f = eco.figures[fig][cc], hist = [];
          if (!f) return json([{ page: 0, pages: 0, per_page: 100, total: 0 }, null]);
          for (let y = f[1]; y >= 1995; y--) hist.push({ indicator: { id: code }, country: { id: cc, value: cc }, countryiso3code: '', date: String(y), value: y === 2003 ? null : +(f[0] * (0.55 + 0.45 * (y - 1995) / Math.max(1, f[1] - 1995)) * (y === 2009 ? 0.8 : 1)).toPrecision(6), decimal: 1 });
          hist.push({ indicator: { id: code }, country: { id: cc }, date: '2001', value: 9e15 }, { indicator: { id: code }, country: { id: cc }, date: '1985', value: f[0] });
          return json([{ page: 1, pages: 1, per_page: 100, total: hist.length, lastupdated: '2026-11-11' }, hist]);
        }
        const rows = Object.entries(eco.figures[fig]).map(([cc, f]) => ({ indicator: { id: code, value: fig }, country: { id: cc, value: cc }, countryiso3code: '', date: String(f[1]), value: f[0], obs_status: '', decimal: 1 }));
        /* newer than the built-in copy for India; and three things that must be ignored: a region, an empty figure, a figure no economy could have.
           Not for the README's pictures, where every country's figure should be the real one. */
        if (fig === 'income' && action !== 'readme') { rows.find(r => r.country.id === 'IN').value = 3333; rows.find(r => r.country.id === 'IN').date = '2026'; rows.find(r => r.country.id === 'FR').value = 9e9; }
        rows.push({ indicator: { id: code }, country: { id: '1A', value: 'Arab World' }, date: '2025', value: 1 }, { indicator: { id: code }, country: { id: 'DE', value: 'Germany' }, date: '2026', value: null });
        return json([{ page: 1, pages: 1, per_page: 400, total: rows.length, sourceid: null, lastupdated: '2026-11-11' }, rows]);
      }
      if (h === 'caldays.com') return json([{ date: '2026-01-26', name: 'Republic Day' }, { date: '2026-12-25', name: 'Christmas Day' }]);
      if (h === 'date.nager.at') return json([{ date: '2026-12-25', localName: 'Christmas', name: 'Christmas Day' }]);
      if (h === 'macrostrat.org') return json({ success: { v: 2, data: [{ map_id: 1, name: 'Deccan Traps', lith: 'basalt; volcanic rocks', best_int_name: 'Late Cretaceous', t_age: 66, b_age: 68 }] } });
      if (h === 'get.geojs.io' || h === 'ipwho.is') return json({ latitude: '19.07', longitude: '72.88', city: 'Mumbai', country: 'India', success: true });
      if (h === 'flagcdn.com') return route.fulfill({ contentType: 'image/jpeg', body: cloudJpg });
      if (h === 'www.seismicportal.eu') return json({ features: Array.from({ length: 150 }, (_, i) => { const b = belts[i % belts.length]; return { id: 'e' + i, properties: { unid: 'e' + i, mag: +(1 + rnd() * 5).toFixed(1), flynn_region: 'TEST REGION ' + i, time: new Date(now - rnd() * 8e7).toISOString(), depth: 10, lat: b[0] + (rnd() - .5) * 10, lon: b[1] + (rnd() - .5) * 14 } }; }) });
      if (h === 'db.satnogs.org') { const tl = (q.get('norad_cat_id') ? groups.stations : active).trim().split('\n'), out = []; for (let i = 0; i + 2 < tl.length; i += 3) out.push({ tle0: '0 ' + tl[i], tle1: tl[i + 1], tle2: tl[i + 2] }); return json(q.get('norad_cat_id') ? out.filter(x => +x.tle1.slice(2, 7) === +q.get('norad_cat_id')) : out.slice(0, 3000)); }
      if (h === 'kp.gfz-potsdam.de') return json({ datetime: kp.map(k => k.time_tag + 'Z'), Kp: kp.map(k => k.Kp) });
      if (h === 'api.met.no') return json({ geometry: { coordinates: [72.88, 19.07, 14] }, properties: { timeseries: Array.from({ length: 30 }, (_, i) => ({ time: 'x', data: { instant: { details: { air_temperature: 24 + 4 * Math.sin(i / 4), relative_humidity: 70, cloud_area_fraction: 30, wind_speed: 3.2, wind_from_direction: 250 } }, next_1_hours: { summary: { symbol_code: 'partlycloudy_night' } } } })) } });
      if (h === 'api.bigdatacloud.net') return json({ city: 'Thane', principalSubdivision: 'Maharashtra', countryName: 'India', countryCode: 'IN' });
      if (h === 'hexdb.io') return u.includes('/route/') ? json({ flight: 'X', route: 'EGLL-KJFK' }) : json({ airport: 'Test Airport', region_name: u.includes('EGLL') ? 'London' : 'New York', iata: u.includes('EGLL') ? 'LHR' : 'JFK', icao: 'XXXX', latitude: u.includes('EGLL') ? 51.47 : 40.64, longitude: u.includes('EGLL') ? -0.46 : -73.78 });
      if (h === 'earthquake.usgs.gov') return json(quakes);
      if (h === 'eonet.gsfc.nasa.gov') return json(events);
      if (h === 'www.gdacs.org') return json(gdacs);
      if (h === 'opensky-network.org') return mode === 'nocors' ? route.abort() : json(states);
      if (h === 'api.adsb.lol') return mode === 'nocors' ? route.abort() : json({ ac: [] });
      if (h === 'opendata.adsb.fi') return json({ ac: Array.from({ length: 25 }, (_, i) => ({ hex: 'fi' + i + u.length, flight: 'FIN' + i, lat: +U.pathname.split('/')[4] + rnd() * 3, lon: +U.pathname.split('/')[6] + rnd() * 3, alt_baro: 34000, gs: 440, track: 45, seen_pos: 2 })) });
      if (h === 'api.airplanes.live') return json({ ac: Array.from({ length: 60 }, (_, i) => ({ hex: 'ab' + i + u.length, flight: 'REG' + i, r: 'VT-ABC', t: 'A320', lat: 18 + rnd() * 8, lon: 78 + rnd() * 8, alt_baro: 36000, gs: 450, track: 90, seen_pos: 1 })) });
      if (h === 'api.adsbdb.com') return u.includes('/callsign/') ? json({ response: { flightroute: { callsign: 'X', airline: { name: 'Test Airways', icao: 'TST' }, origin: { name: 'London Heathrow Airport', iata_code: 'LHR', municipality: 'London', latitude: 51.47, longitude: -0.46 }, destination: { name: 'John F Kennedy International Airport', iata_code: 'JFK', municipality: 'New York', latitude: 40.64, longitude: -73.78 } } } })
        : json({ response: { aircraft: { type: 'A320-214', manufacturer: 'Airbus', registration: 'G-TEST', registered_owner: 'Test Airways', url_photo_thumbnail: null } } });
      if (h === 'celestrak.org') {
        ctLog.push((q.get('GROUP') || q.get('NAME') || (u.includes('SOCRATES') ? 'socrates' : u.includes('satcat') ? 'satcat' : '?')) + (refuse ? '' : ''));
        if (ct.silent) return route.abort();
        if (ct.status) return route.fulfill({ status: ct.status, headers: cors, contentType: 'text/plain', body: 'GP data has not updated since your last successful download' });
        if (mode === 'refused' && refuse && q.get('GROUP') === 'active') return route.fulfill({ status: 403, headers: cors, contentType: 'text/plain', body: 'GP data has not updated since your last successful download' });
        if (u.includes('SOCRATES')) return text(socrates);
        if (u.includes('satcat')) return setTimeout(() => json([{ OBJECT_NAME: 'TEST OBJECT', OBJECT_ID: '1999-025AAA', NORAD_CAT_ID: +q.get('CATNR'), OBJECT_TYPE: +q.get('CATNR') > 43000 ? 'PAY' : +q.get('CATNR') < 25000 ? 'R/B' : 'DEB', OPS_STATUS_CODE: '+', OWNER: 'PRC', LAUNCH_DATE: '1999-05-10', LAUNCH_SITE: 'TAISC', DECAY_DATE: '', PERIOD: 100.1, INCLINATION: 98.6, APOGEE: 880, PERIGEE: 840, RCS: 0.043 }]), 700);
        if (q.get('NAME') === 'DEB' && mode === 'nocors') return route.abort();
        const body = q.get('NAME') === 'DEB' ? debrisAll : q.get('NAME') === 'R/B' ? rocketsAll : q.get('NAME') === 'COSMOS' ? deadCosmos : q.get('NAME') === 'MOLNIYA' ? fam(12000, 'MOLNIYA 1-80', 40, 62.8, 2.0) : q.get('NAME') ? '' : groups[(q.get('GROUP') || '').toLowerCase()] || '';
        if ((q.get('FORMAT') || '').toLowerCase() !== 'csv') return text(body);
        if (mode === 'nocors') return route.abort();                    /* CelesTrak silent: the app rests it and turns to its backups */
        return text(toCsv(body));
      }
      if (h === 'gibs.earthdata.nasa.gov') return GIBS.down ? route.abort() : gibs.answer(u, GIBS, gibsLog).then(r => setTimeout(() => route.fulfill({ contentType: r.contentType, headers: cors, body: r.body }), +process.env.GIBS_WAIT || 250), () => route.abort());
      if (h === 's3-eu-west-1.amazonaws.com' && /\.mp4/.test(u)) return process.env.NOCLIP ? route.abort() : route.fulfill({ contentType: 'video/webm', headers: cors, body: fs.readFileSync(path.join(__dirname, 'clip.webm')) });
      if (h === 'wzmedia.dot.ca.gov') return process.env.HLS_OK ? route.fulfill({ contentType: 'application/vnd.apple.mpegurl', headers: cors, body: '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:1\n#EXTINF:4.0,\nseg1.ts\n' }) : route.abort();
      if (h === 'caltrans-gis.dot.ca.gov') { if (mode === 'nocors') return route.abort(); const off = +q.get('resultOffset') || 0, all = Array.from({ length: 2600 }, (_, i) => ({ attributes: { locationName: 'I-' + (5 + i % 90) + ' : At Test Street ' + i + ' - Looking North (C' + String(i).padStart(3, '0') + ')', nearbyPlace: ['Los Angeles', 'Sacramento', 'San Diego', 'Oakland'][i % 4], county: 'Test', longitude: -122.4 + (i % 53) / 53 * 5.2, latitude: 32.7 + (i % 47) / 47 * 6.6, direction: 'North', inService: i % 40 ? 'True' : 'False',
          streamingVideoURL: i % 3 ? 'https://wzmedia.dot.ca.gov/D7/CCTV-' + i + '.stream/playlist.m3u8' : null, currentImageUpdateFrequency: '5', currentImageURL: 'https://cwwp2.dot.ca.gov/data/d7/cctv/image/test' + i + '/test' + i + '.jpg' } })).filter(f => !/LIKE/.test(q.get('where')) || f.attributes.streamingVideoURL);
        return json({ features: all.slice(off, off + 2000), exceededTransferLimit: off + 2000 < all.length }); }
      if (h === 'cwwp2.dot.ca.gov') return route.fulfill({ contentType: 'image/jpeg', body: cloudJpg });
      if (h === 'tie.digitraffic.fi' && /\/history/.test(u)) { const id = u.split('/stations/')[1].split('/')[0]; return json({ id, dataUpdatedTime: new Date().toISOString(), presets: [{ id: id + '01', history: Array.from({ length: 144 }, (_, i) => ({ lastModified: new Date(Date.now() - (143 - i) * 600000).toISOString(), imageUrl: 'https://weathercam.digitraffic.fi/' + id + '01.jpg?versionId=v' + i, sizeBytes: 150000 })) }] }); }
      if (h === 'sdo.gsfc.nasa.gov' || h === 'weathercam.digitraffic.fi' || h === 's3-eu-west-1.amazonaws.com' || h === 'images.data.gov.sg' || h === 'upload.wikimedia.org' || h === 'inaturalist-open-data.s3.amazonaws.com') return route.fulfill({ contentType: 'image/jpeg', body: cloudJpg });
      if (h === 'rata.digitraffic.fi') return json(trainsFi);
      if (h === 'api-v3.amtraker.com') return mode === 'nocors' ? route.abort() : json(amtrak);
      if (h === 'tie.digitraffic.fi') return json(camsFi);
      if (h === 'api.tfl.gov.uk') return json(camsLdn);
      if (h === 'api.data.gov.sg') return json(camsSg);
      if (h === 'www.submarinecablemap.com') return json(cables);
      if (h === 'query.wikidata.org') { if (mode === 'nocors') return route.abort(); const B = (id, name, lon, lat, type, country) => ({ i: { value: 'http://www.wikidata.org/entity/' + id }, iLabel: { value: name }, c: { value: 'Point(' + lon + ' ' + lat + ')' }, tLabel: { value: type }, countryLabel: { value: country } });
        return json({ results: { bindings: [B('Q1', 'Test research reactor', 11.67, 48.27, 'research reactor', 'Germany'), B('Q1', 'Test research reactor', 11.67, 48.27, 'neutron source', 'Germany'), B('Q2', 'Test waste store', -103.79, 32.37, 'radioactive waste repository', 'United States'), B('Q3', 'Test enrichment plant', 6.86, 52.23, 'uranium enrichment facility', 'Netherlands'),
          B('Q4', 'Test icebreaker', 33.07, 68.97, 'nuclear-powered icebreaker', 'Russia'), B('Q5', 'Vogtle Electric Generating Plant', -81.76, 33.14, 'nuclear power plant', 'United States'), B('Q6', 'Q6', 10, 10, 'research reactor', 'X'), B('Q7', 'Test tokamak', 5.77, 43.71, 'tokamak', 'France'),
          B('Q8', 'Test new power station', 30.1, 50.1, 'nuclear power plant', 'Ukraine'), B('Q9', 'Test site with no type', 139.7, 35.6, 'Q999', 'Japan') ] } }); }
      if (h === 'global-warming.org') return json(co2);
      if (h === 'commons.wikimedia.org') return json({ batchcomplete: true, query: { pages: Array.from({ length: 8 }, (_, i) => ({ pageid: i, ns: 6, title: 'File:Test place ' + i + (i === 5 ? '.ogg' : '.jpg'), imageinfo: [{ thumburl: 'https://upload.wikimedia.org/t' + i + '.jpg', url: 'https://upload.wikimedia.org/f' + i + '.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:T' + i, mime: i === 5 ? 'application/ogg' : 'image/jpeg', extmetadata: { Artist: { value: '<a href="x">Some Person</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] })) } });
      if (h === 'api.wheretheiss.at') return json({ line1: groups.stations.split('\n')[1], line2: groups.stations.split('\n')[2] });
      if (h === 'services.swpc.noaa.gov' && u.includes('xray-flares')) return json([{ time_tag: new Date(now - 3e5).toISOString(), satellite: 18, current_class: 'C1.4', begin_time: new Date(now - 95e6).toISOString(), max_time: new Date(now - 94e6).toISOString().slice(0, 19) + 'Z', max_class: 'M2.6', end_time: new Date(now - 93e6).toISOString() }]);
      if (h === 'services.swpc.noaa.gov' && u.includes('noaa-scales')) return json({ '-1': {}, '0': { DateStamp: '2026-11-18', TimeStamp: '03:17:00', R: { Scale: '1', Text: 'minor', MinorProb: null, MajorProb: null }, S: { Scale: '0', Text: 'none', Prob: null }, G: { Scale: '0', Text: 'none' } }, '1': { R: { Scale: null, Text: null, MinorProb: '15', MajorProb: '5' }, S: { Scale: null, Text: null, Prob: '5' }, G: { Scale: '1', Text: 'minor' } } });
      if (h === 'services.swpc.noaa.gov' && u.includes('10cm-flux')) return json([{ flux: 121, time_tag: '2026-11-17T20:00:00' }]);
      if (h === 'services.swpc.noaa.gov') return u.includes('ovation') ? json(ovation) : u.includes('k-index') ? json(kp) : u.includes('solar-wind') ? json([{ proton_speed: 375, time_tag: '2026-11-18T19:40:00Z' }]) : json(alerts);
      if (h === 'll.thespacedevs.com') return json(u.includes('space_stations') ? station : u.includes('astronauts') ? people : u.includes('/previous') ? pastL : launches);
      if (h === 'api.open-meteo.com') { const la = q.get('latitude').split(','), lo = q.get('longitude').split(','); return la.length > 1 ? json(la.map((v, i) => meteoOne(+v, +lo[i]))) : setTimeout(() => json(meteoOne(+la[0], +lo[0], true)), process.env.SLOW ? 9000 : 900); }
      if (h === 'air-quality-api.open-meteo.com') return json({ current: { us_aqi: 112, pm2_5: 40 } });
      if (h === 'marine-api.open-meteo.com') return json({ current: { wave_height: 1.4, sea_surface_temperature: 27.6 } });
      if (h === 'geocoding-api.open-meteo.com') return setTimeout(() => json({ results: [{ name: 'Mumbai', latitude: 19.07, longitude: 72.88, country: 'India', admin1: 'Maharashtra', population: 12691836 }, { name: 'Mumbai Suburban', latitude: 19.1, longitude: 72.9, country: 'India', admin1: 'Maharashtra' }] }), process.env.SLOW ? 9000 : 700);
      if (h === 'nominatim.openstreetmap.org') return setTimeout(() => json({ display_name: 'x', address: { city: 'Nagpur', state: 'Maharashtra', country: 'India', country_code: 'in' } }), 800);
      if (h === 'eyes.nasa.gov') return mode === 'nocors' ? route.abort() : route.fulfill({ contentType: 'text/xml', headers: cors, body: dsnXml });
      if (h === 'api.weather.gov') return json(nws);
      if (h === 'en.wikipedia.org' && U.pathname.includes('/feed/featured/')) return json(mostread);
      if (h === 'en.wikipedia.org' && U.pathname.includes('/page/summary/')) return json({ type: 'standard', title: 'Mumbai', description: 'Capital of Maharashtra, India', extract: 'Mumbai is the capital city of the Indian state of Maharashtra. It is the financial capital and the most populous city proper of India, with an estimated population of 12.5 million. The city lies on the Konkan coast on the west coast of India and has a deep natural harbour.', thumbnail: { source: 'https://upload.wikimedia.org/m.jpg' }, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Mumbai' } }, coordinates: { lat: 19.076, lon: 72.877 } });
      if (h === 'en.wikipedia.org') {
        if (q.get('action') === 'parse') return json({ parse: { title: q.get('page'), text: newsHtml } });
        if (q.get('list') === 'geosearch') return json({ query: { geosearch: [{ pageid: 1, title: 'Deekshabhoomi', dist: 800 }, { pageid: 2, title: 'Zero Mile Stone (Nagpur)', dist: 1200 }, { pageid: 3, title: 'Futala Lake', dist: 3000 }] } });
        return json({ query: { normalized: [], redirects: [{ from: 'Example war', to: 'Example War' }], pages: q.get('titles').split('|').map(t => coords[t] ? { title: t, coordinates: [{ lat: coords[t][0], lon: coords[t][1], primary: true }] } : { title: t }) } });
      }
      if (h === 'meri.digitraffic.fi') return u.includes('/vessels/') ? json({ mmsi: 1, name: 'MS TESTSHIP', destination: 'HELSINKI', shipType: 70, callSign: 'OJAB', draught: 60 }) : json(ships);
      if (h.endsWith('radio-browser.info')) return u.includes('/json/url/') ? json({ ok: true }) : json(radios);
      if (h === 'example.org' && U.pathname.startsWith('/stream')) return setTimeout(() => route.fulfill({ contentType: 'audio/wav', body: wav }), 1500);
      if (h === 'ssd-api.jpl.nasa.gov') return json(u.includes('fireball') ? fireballs : cad);
      if (h === 'clouds.matteason.co.uk') return route.fulfill({ contentType: 'image/jpeg', headers: cors, body: cloudJpg });
      if (!/fonts\.g/.test(h)) unknown.add(h);
      return route.abort();
    });
    if (process.env.SEEN) await page.addInitScript(() => { try { localStorage.setItem('farsight:prefs', JSON.stringify({ t: Date.now(), v: { on: {}, win: 'day', tab: 'layers', seen: true, overlay: 'rain' } })); } catch (e) {} });
    if (process.env.REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('file://' + (process.env.PAGE || path.join(__dirname, '..', 'index.html')) + '#' + (process.env.HASH || 'test'));
    /* the page cannot start (here, the 3D engine never arrives): the loading screen is cleared down to the name and the reason is said under it */
    if (action === 'fatal') {
      await page.waitForTimeout(2500);
      const f = await page.evaluate(() => { const r = q => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0; };
        return { failed: document.querySelector('#app').classList.contains('failed'), said: (document.querySelector('.fatal') || {}).textContent || '', name: r('.bt-line'), mark: r('.bt-mark'),
          left: ['#boot-go', '.boot-corner', '.bt-rule', '.bt-tag', '.bt-sight', '.bt-groups'].filter(r) }; });
      const ok = f.failed && /could not be loaded/.test(f.said) && f.name && f.mark && !f.left.length;
      console.log(name, 'cannot start:', ok ? 'ok' : 'WRONG', JSON.stringify(f));
      await page.screenshot({ path: `${OUT}/shot-${name}-fatal.png` });
      console.log(name, 'fatal errors:', ok ? 'none' : 'the cannot-start screen is not as it should be'); await page.close(); continue;
    }
    if (action === 'open') {
      await page.waitForTimeout(+process.env.OPEN_WAIT || 2500);      /* OPEN_WAIT: long enough for every feed to be in, when the picture wants the whole planet */
      if (process.env.OPEN_SHOW) { await page.evaluate(rx => { const re = new RegExp(rx, 'i'); document.querySelectorAll('#tab-layers input[type=checkbox]').forEach(b => { const row = b.closest('label, .layer, li'); if (!b.checked && row && re.test(row.textContent)) b.click(); }); }, process.env.OPEN_SHOW); await page.waitForTimeout(9000); }      /* layers switched on by name, for a fuller picture (the banner) */
      if (process.env.OPEN_HIDE) { await page.evaluate(rx => { const re = new RegExp(rx, 'i'); document.querySelectorAll('#tab-layers input[type=checkbox]').forEach(b => { const row = b.closest('label, .layer, li'); if (b.checked && row && re.test(row.textContent)) b.click(); }); }, process.env.OPEN_HIDE); await page.waitForTimeout(2500); }      /* layers switched off by name, for a quieter picture (the banner) */
      if (process.env.OPEN_LOOK) await page.evaluate(v => window.__farsight.look(+v[0], +v[1]), process.env.OPEN_LOOK.split(','));
      if (process.env.OPEN_BARE) await page.addStyleTag({ content: '#boot, .topbar, .dock, .inspector, .viewctl, .statusbar, .legend, .player, .tip, .lbl.storm, .lbl.launch { visibility: hidden !important; }' + (process.env.OPEN_BARE === 'all' ? ' #labels { visibility: hidden !important; }' : '') });      /* the planet alone on its horizon: the README's banner is made from this */
      for (const t of (process.env.OPEN_AT || '0.3,0.8,1.3,1.8,2.4,3.3').split(',')) { await page.evaluate(t => window.__farsight.openAt(+t), t); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/shot-${name}-open-${t}.png` }); }
      for (const t of (process.env.OPEN_EXIT || '0.12,0.4,0.9').split(',').filter(Boolean)) { await page.evaluate(t => window.__farsight.openExit(+t), t); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/shot-${name}-open-exit-${t}.png` }); }
      console.log(name, 'open errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    /* the way in, in real time: the loading screen's framing of the planet while the name is up, the visitor skipping ahead, and
       everything handed back exactly as the ordinary view has it once the planet has risen */
    if (action === 'skip') {
      await page.waitForTimeout(+process.env.SKIP_AT || 2600);
      const before = await page.evaluate(() => Object.assign(window.__farsight.stage(), { booting: document.querySelector('#app').classList.contains('booting'), fill: document.querySelector('#bt-fill').style.transform, sight: document.querySelector('#bt-sight').style.transform, rule: document.querySelector('#bt-done').style.transform,
        list: window.__farsight.boot().split(' | ').length, word: document.querySelector('#boot-now').textContent, line: document.querySelector('#bo-now').textContent }));
      const pc = +(/-?[\d.]+/.exec(before.fill) || [NaN])[0] + 100;
      const okBefore = before.on && before.booting && before.zoom > 1.5 && before.scale > before.scale0 * 1.5 && before.arc && before.lit > 0 && before.wire > 0 && before.rim > 0 && before.offset != null && before.list > 20
        && before.sight === 'translateX(' + pc + '%)' && before.rule === 'scaleX(' + pc / 100 + ')';
      console.log(name, 'loading stage:', okBefore ? 'ok' : 'WRONG', JSON.stringify(before));
      if (!okBefore) errors.push('the loading stage is not set up as expected');
      await page.screenshot({ path: `${OUT}/shot-${name}-skip-before.png` });
      await page.click('#boot-go'); let at = 0;
      for (const ms of (process.env.SKIP_SHOTS || '200,700,1500,2600').split(',')) { await page.waitForTimeout(+ms - at); at = +ms; await page.screenshot({ path: `${OUT}/shot-${name}-skip-${ms}.png` }); }
      await page.waitForFunction(() => !window.__farsight.stage().on, null, { timeout: 60000 }).catch(() => errors.push('the planet never finished rising'));
      await page.waitForTimeout(3600);
      const after = await page.evaluate(() => Object.assign(window.__farsight.stage(), { booting: document.querySelector('#app').classList.contains('booting'), entering: document.querySelector('#app').classList.contains('entering'),
        boot: document.querySelector('#boot').hidden, marking: document.querySelector('#app').classList.contains('marking'), mark: getComputedStyle(document.querySelector('.brand .mark')).visibility === 'visible', dock: getComputedStyle(document.querySelector('.dock')).opacity, labels: getComputedStyle(document.querySelector('#labels')).opacity }));
      const okAfter = !after.on && after.gone && !after.stars && !after.arc && after.lit === 0 && after.wire === 0 && after.mark && !after.marking && after.zoom === 1 && after.rim === 0 && Math.abs(after.scale - after.scale0) < 1e-6 && after.offset === after.offset0
        && !after.booting && !after.entering && after.boot && after.dock === '1' && after.labels === '1' && Math.abs(after.dist - 1) < 0.02;
      console.log(name, 'after the rise:', okAfter ? 'ok' : 'WRONG', JSON.stringify(after));
      if (!okAfter) errors.push('the view was not handed back as it should be after the rise');
      await page.screenshot({ path: `${OUT}/shot-${name}-skip-after.png` });
      console.log(name, 'skip errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'boot') { for (const ms of (process.env.BOOT_AT || '1500,3500,6500,11000,17000').split(',')) { await page.waitForTimeout(+ms - (page.__t || 0)); page.__t = +ms; await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-boot-${ms}.png` }); if (process.env.BOOT_DUMP) console.log('  @' + ms, await page.evaluate(() => 'booting=' + document.querySelector('#app').classList.contains('booting') + ' | ' + document.querySelector('#bo-phase').textContent + ' ' + document.querySelector('#bo-time').textContent + ' | ' + document.querySelector('#bo-count').textContent + ' feeds, ' + document.querySelector('#bo-things').textContent + ' things | fill ' + document.querySelector('#bt-fill').style.transform + ' | ' + Array.from(document.querySelectorAll('#bo-groups li')).map(li => li.dataset.state + ':' + li.textContent).join(' ; '))); } }
    const t0 = Date.now();
    try { await page.waitForFunction(() => document.querySelector('#boot-go').textContent === 'Start exploring', null, { timeout: 150000 }); } catch (e) { errors.push('boot did not finish'); }
    const bootMs = Date.now() - t0;
    if (action === 'bootdone' || action === 'boot') await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-bootdone.png` });
    if (action === 'boot') { await page.evaluate(() => document.querySelector('#boot-go').click()); await page.waitForTimeout(650); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-boot-exit.png` }); }
    const bootStates = await page.evaluate(() => (window.__farsight ? window.__farsight.boot() : '(opened by a link: no test hooks)'));      /* the hooks are only there under #test */
    await page.evaluate(() => document.querySelector('#boot-go').click()); await page.waitForTimeout(mode === 'nocors' ? 4200 : 3600);
    const cx = vp.width / 2, cy = name === 'phone' ? vp.height * 0.3 : vp.height / 2;
    const tab = async t => { await page.click('.tabs [data-tab="' + t + '"]'); await page.waitForTimeout(300); };
    if (action === 'world') {
      /* The maps of people and planet. Each comes on from the list in Layers, colours eight countries as their figures call for and says where it is from;
         a slip in the World Bank's own figures is refused; and a country's numbers open from its card, where a measure picked shows on the globe. Finance mode keeps to money. */
      const near = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 6;
      const mood = mode === 'offline' ? 'offline' : mode === 'backup' ? 'backup' : 'ok';
      const ids = (await page.evaluate(() => window.__farsight.views())).filter(v => /^wb-/.test(v));
      if (ids.length !== 22) errors.push('world: ' + ids.length + ' maps, expected 22');
      await tab('layers');
      for (const id of ids) {
        await pickView(page, id); await page.waitForTimeout(1200);
        /* the World Bank is asked one figure at a time, so with it answering wait for this one to arrive: the map is drawn from the built-in copy at once and again when it does */
        if (mood === 'ok') await page.waitForFunction(() => !/built into this page/.test(document.querySelector('#legend').innerText), null, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(500);
        const got = await page.evaluate(() => ({ view: window.__farsight.over().id, legend: document.querySelector('#legend').innerText.replace(/\s*\n\s*/g, ' | '), at: ['IN', 'US', 'BR', 'NG', 'AU', 'FR', 'CN', 'ZA'].map(c => window.__farsight.ecoAt(c)) }));
        const have = got.at.filter(a => a && a.want), wrong = have.filter(a => !near(a.got, a.want)).length + (have.length < 5 ? 8 : 0);
        if (got.view !== id || wrong) errors.push('world: ' + id + ': ' + (got.view !== id ? 'did not come on' : wrong + ' of 8 countries have the wrong colour'));
        if (!/World Bank, mostly 20\d\d/.test(got.legend)) errors.push('world: ' + id + ' does not say where and when it is from: ' + got.legend.slice(-90));
        if ((mood !== 'ok') !== /built into this page/.test(got.legend)) errors.push('world: ' + id + (mood !== 'ok' ? ' does not say it is the built-in copy' : ' still claims to be the built-in copy with the World Bank answering'));
        if (id === ids[0] || id === ids[ids.length - 1]) console.log('  ' + id + ':', got.legend.slice(0, 230));
      }
      console.log('  ' + ids.length + ' maps, colour at eight countries each: checked');
      await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-world.png` });
      /* what the page says about a few countries, and the slip it must not repeat */
      const say = await page.evaluate(() => [['life', 'JP'], ['births', 'KR'], ['net', 'IN'], ['carbon', 'US'], ['forest', 'BR'], ['people', 'IN'], ['school', 'SO']].map(a => window.__farsight.eco(a[0], a[1])));
      console.log('  figures:', say.map(x => x.say + (x.year ? ' (' + x.year + ')' : '')).join(' | '));
      if (!(say[0].value > 80 && say[0].value < 90) || !(say[1].value > 0.5 && say[1].value < 1.5) || !(say[5].value > 1.3e9 && say[5].value < 1.6e9)) errors.push('world: a well-known figure is off: ' + JSON.stringify(say.map(x => x.value)));
      if (say[6].value != null) errors.push('world: Somalia\'s school spending of ' + say[6].value + '% was believed');
      await pickView(page, ''); await page.waitForTimeout(600);
      /* a country in numbers, from the foot of its card (the country comes by a lookup, so not with no network) */
      if (mood !== 'offline') {
        await page.evaluate(() => window.__farsight.place(20.6, 78.9, 'India'));
        await page.waitForFunction(() => document.querySelector('#detail [data-slot="pcountry"] .fold'), null, { timeout: 40000 }).catch(() => errors.push('world: the card has no fold of numbers'));
        const fold = await page.evaluate(() => { const f = document.querySelector('#detail .fold'); if (!f) return null; const shut = f.open ? 1 : 0; f.querySelector('summary').click(); return { shut, title: f.querySelector('summary').innerText.replace(/\s*\n\s*/g, ' | ') }; });
        await page.waitForTimeout(500);
        const open = await page.evaluate(() => { const f = document.querySelector('#detail .fold'); return f ? { open: f.open, rows: f.querySelectorAll('tbody tr').length, tall: Math.round(f.querySelector('table').getBoundingClientRect().height), text: f.querySelector('table').innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 300), money: !!f.querySelector('[data-fin-view]') } : null; });
        console.log('  the fold:', JSON.stringify(fold), '\n  opened:', JSON.stringify(open));
        if (!fold || !open || fold.shut || !open.open || open.rows < 15 || open.money || !/India in numbers/.test(fold.title)) errors.push('world: the fold of numbers is wrong');
        else {
          await page.evaluate(() => { const b = document.querySelector('#detail .fold [data-view="wb-life"]'); b.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-world-fold.png` });
          await page.evaluate(() => document.querySelector('#detail .fold [data-view="wb-life"]').click()); await page.waitForTimeout(1700);
          const v = await page.evaluate(() => ({ id: window.__farsight.over().id, pick: document.querySelector('#overlay-pick').value }));
          if (v.id !== 'wb-life' || v.pick !== 'wb-life') errors.push('world: a measure picked from the numbers did not show: ' + JSON.stringify(v)); else console.log('  a measure picked from the numbers shows on the globe, and the list in Layers agrees');
        }
        await page.click('#insp-close').catch(() => {}); await pickView(page, ''); await page.waitForTimeout(600);
      }
      /* Finance mode keeps to money: its menu and its sheet list the eighteen economy maps and none of these */
      await page.mouse.click(4, 4).catch(() => {});
      if (name === 'phone') { await tab('now'); await page.evaluate(() => document.querySelector('.mode-pill [data-fin="on"]').click()); } else await page.keyboard.press('g');
      await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 40000 }).catch(() => errors.push('world: Finance mode did not open'));
      await page.waitForTimeout(2500);
      const fin = await page.evaluate(() => ({ menu: document.querySelectorAll('#fin [data-fin-view]').length, strays: document.querySelectorAll('#fin [data-fin-view^="wb-"], #fin [data-view]').length, view: window.__farsight.fin().view }));
      if (fin.menu !== 27 || fin.strays || !/^eco-/.test(fin.view)) errors.push('world: Finance mode is not keeping to money: ' + JSON.stringify(fin)); else console.log('  Finance mode: twenty-seven maps, all of them about money');
      if (name === 'phone') await page.evaluate(() => document.querySelector('#fin [data-fin="off"]').click()); else await page.keyboard.press('Escape');
      await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('finance: the leaving did not finish')); await page.waitForTimeout(1500);
    }
    if (action === 'readme') {
      /* The pictures in README.md, taken from the build as it stands, at twice the pixel density (tools/readme-shots.py turns them into the files in docs/screenshots).
         The feeds are stand-ins, so the counts and prices in them are made up. What is real: the map, the cables, the sky, the exchanges' hours and every country's figure. */
      const shot = async n => { await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/shot-readme-${name}-${n}.png` }); };
      const fin = () => page.evaluate(() => window.__farsight.fin());
      await page.evaluate(() => window.__farsight.spin(false));
      if (name === 'phone') { await tab('now'); await shot('globe'); }
      else {
        /* an undersea cable, found by name: the card and the highlighted line are built into the page, so nothing in the right-hand panel is a stand-in */
        await page.fill('#search-input', process.env.README_FIND || '2Africa'); await page.waitForTimeout(3000);
        await page.click('#search-results h3:has-text("Power, pipelines and cables") + button').catch(() => errors.push('readme: the cable was not among the search results')); await page.waitForTimeout(9000);
        if (!/Undersea/.test(await page.evaluate(() => (document.querySelector('#detail .type') || {}).textContent || ''))) errors.push('readme: the first picture is not of an undersea cable');
        await page.mouse.move(700, 880); await shot('globe');
        await page.click('#insp-close').catch(() => {}); await page.fill('#search-input', '').catch(() => {}); await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(600);
        /* the Moon, where it is tonight */
        await page.click('#summary [data-act="moon"]'); await page.waitForTimeout(9000); await shot('sky');
        await page.click('#insp-close').catch(() => {}); await page.keyboard.press('r'); await page.waitForTimeout(5000);
        /* only the planet */
        await page.evaluate(() => window.__farsight.look(12, 28)); await page.waitForTimeout(4000);
        await page.keyboard.press('c'); await page.mouse.move(720, 450); await page.waitForTimeout(7000); await shot('cinema');
        await page.keyboard.press('c'); await page.waitForTimeout(2500);
      }
      /* Finance mode, on its first map */
      await page.fill('#search-input', '').catch(() => {}); await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.mouse.click(4, 4).catch(() => {});
      if (name === 'phone') await page.evaluate(() => document.querySelector('.mode-pill [data-fin="on"]').click()); else await page.keyboard.press('g');
      await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 60000 }).catch(() => errors.push('readme: Finance mode did not open'));
      await page.waitForTimeout(6000); if (name !== 'phone') await page.mouse.move(700, 880);
      await shot('finance');
      if (!(await fin()).on) errors.push('readme: Finance mode is not on for its picture');
      if (name === 'phone') await page.evaluate(() => document.querySelector('#fin [data-fin="off"]').click()); else await page.keyboard.press('Escape');
      await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('finance: the leaving did not finish')); await page.waitForTimeout(1500);
    }
    if (action === 'polish') {
      /* the finishing touches, each with its own check; POLISH=<part,...> runs only some of them */
      const parts = list(process.env.POLISH), want = k => !parts.length || parts.includes(k);
      const snap = async (n, clip) => { await page.waitForTimeout(500); await page.screenshot(Object.assign({ path: `${OUT}/shot-${name}-polish-${n}.png` }, clip ? { clip } : {})); };
      if (process.env.EVAL) console.log('  EVAL:', JSON.stringify(await page.evaluate(process.env.EVAL)));          /* a question put to the page from the command line */
      if (want('mode')) {
        /* the switch between Live and Finance: one thumb, under the word that is on, in every copy of the switch */
        const sel = name === 'phone' ? '.mode-pill' : '#mode';
        const sw = () => page.evaluate(sel => { const m = document.querySelector(sel), r = m.getBoundingClientRect(), bs = [...m.querySelectorAll('button')], th = getComputedStyle(m, '::before'), cs = getComputedStyle(m);
          const seen = e => { const c = getComputedStyle(e), q = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.5 && q.width > 0; };
          return { on: m.classList.contains('on'), pressed: bs.map(b => b.getAttribute('aria-pressed')).join(','), box: [r.left, r.top, r.width, r.height].map(Math.round), pad: parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
            btn: bs.map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.left - r.left), Math.round(q.width)]; }), fits: bs.map(b => b.scrollWidth <= b.clientWidth).join(','),
            thumb: { w: Math.round(parseFloat(th.width)), x: Math.round(new DOMMatrix(th.transform === 'none' ? '' : th.transform).m41 + parseFloat(th.left) + parseFloat(cs.borderLeftWidth)), bg: th.backgroundColor },
            fin: window.__farsight.fin().on, busy: window.__farsight.fin().busy, copies: [...document.querySelectorAll('.mode')].map(x => x.classList.contains('on')).join(','), shown: [...document.querySelectorAll('.mode')].map(seen).join(','),
            dock: seen(document.querySelector('#dock')), panel: !document.querySelector('#fin').hidden }; }, sel);
        const under = (s, k, what) => { if (Math.abs(s.thumb.x - s.btn[k][0]) > 1 || Math.abs(s.thumb.w - s.btn[k][1]) > 1) errors.push('polish: ' + what + ': the thumb is at ' + s.thumb.x + ' and ' + s.thumb.w + ' wide, the word at ' + s.btn[k].join(' and ')); };
        let s = await sw(); console.log('  the switch at rest:', JSON.stringify(s));
        if (s.on || s.pressed !== 'true,false' || s.fin) errors.push('polish: the switch does not start on Live');
        if (s.shown !== (name === 'phone' ? 'false,true' : 'true,false')) errors.push('polish: the wrong copy of the switch is on show: ' + s.shown);
        if (s.fits !== 'true,true') errors.push('polish: a word does not fit its half of the switch');
        under(s, 0, 'at rest');
        await snap('mode-live', name === 'phone' ? null : { x: 0, y: 0, width: 520, height: 60 });
        await page.click(sel + ' [data-fin="on"]'); const at = await sw();
        if (at.pressed !== 'false,true' || !at.on) errors.push('polish: the switch did not answer the press at once: ' + at.pressed);
        await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 30000 }).catch(() => errors.push('polish: Finance mode did not open from the switch'));
        await page.waitForTimeout(1500); s = await sw(); console.log('  on Finance:', JSON.stringify(s));
        if (!s.fin || !s.panel || s.copies !== 'true,true') errors.push('polish: Finance mode is not on in every copy of the switch');
        under(s, 1, 'on Finance'); if (!/255, 210, 122/.test(s.thumb.bg)) errors.push('polish: the thumb is not gold under Finance: ' + s.thumb.bg);
        await snap('mode-finance', name === 'phone' ? null : { x: 0, y: 0, width: 520, height: 60 });
        await page.click(sel + ' [data-fin="on"]'); await page.waitForTimeout(400); if (!(await sw()).fin) errors.push('polish: pressing Finance again left the mode');
        await page.click(sel + ' [data-fin="off"]'); await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('finance: the leaving did not finish')); await page.waitForTimeout(1500); s = await sw(); console.log('  back on Live:', JSON.stringify({ on: s.on, pressed: s.pressed, fin: s.fin, dock: s.dock, panel: s.panel, thumb: s.thumb }));
        if (s.fin || s.on || s.pressed !== 'true,false' || s.panel || !s.dock || s.copies !== 'false,false') errors.push('polish: Live did not bring the ordinary globe back');
        under(s, 0, 'back on Live');
        if (name !== 'phone') {
          await page.keyboard.press('g'); await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 30000 }).catch(() => errors.push('polish: the G key did not open Finance mode'));
          s = await sw(); if (!s.on || s.pressed !== 'false,true') errors.push('polish: the switch did not follow the G key');
          await page.keyboard.press('Escape'); await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('finance: the leaving did not finish')); await page.waitForTimeout(1200); s = await sw(); if (s.on || s.fin) errors.push('polish: the switch did not follow Esc');
          /* the top bar at narrower windows: nothing may run into the search box */
          for (const w of [1440, 1280, 1180, 1024, 920, 861]) {
            await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(500);
            const t = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), b = r('.brand'), se = r('#search'), c = r('.clock'), m = r('#mode'); return { brand: Math.round(b.right), mode: Math.round(m.right), search: [Math.round(se.left), Math.round(se.right)], clock: [Math.round(c.left), Math.round(c.right)], wide: document.documentElement.scrollWidth }; });
            console.log('  top bar at', w, JSON.stringify(t));
            if (t.mode > t.search[0] - 6) errors.push('polish: at ' + w + ' px the switch runs into the search box');
            if (t.clock[0] < t.search[1] + 6 || t.clock[1] > w) errors.push('polish: at ' + w + ' px the clock does not fit');
            if (w === 1024 || w === 861) await snap('bar-' + w, { x: 0, y: 0, width: w, height: 60 });
          }
          await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(500);
        }
      }
      if (want('cue')) {
        /* cues: the label that names the control under the pointer */
        const cue = () => page.evaluate(() => { const c = document.querySelector('#cue'), r = c.getBoundingClientRect(), at = document.querySelector('[data-cue]'), a = at && at.getBoundingClientRect();
          return { on: !c.hasAttribute('data-off') && getComputedStyle(c).visibility !== 'hidden', words: (c.querySelector('span') || {}).textContent || '', key: (c.querySelector('kbd') || {}).textContent || '', box: [r.left, r.top, r.right, r.bottom].map(Math.round), side: c.dataset.side || '',
            at: at ? (at.id || at.className) : '', gap: a ? Math.round(Math.min(Math.abs(r.top - a.bottom), Math.abs(a.top - r.bottom))) : -1, mid: a ? Math.round((r.left + r.right) / 2 - (a.left + a.right) / 2) : 0, held: document.querySelectorAll('[data-cue]').length, w: innerWidth, h: innerHeight }; });
        if (name === 'phone') {
          /* a finger has no hover: a touch on a control brings up no cue and leaves its title alone */
          await page.evaluate(() => { const b = document.querySelector('#src-summary'), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: r.left + 4, clientY: r.top + 4 })); });
          await page.waitForTimeout(900); const c = await cue(), kept = await page.evaluate(() => document.querySelector('#src-summary').hasAttribute('title'));
          if (c.on || c.held || !kept) errors.push('polish: a cue showed after a touch on a phone'); else console.log('  no cue after a touch');
        } else {
          const want2 = [['#view-shot', 'Save a picture of the globe', 'P', 'above'], ['#view-cinema', 'Hide the panels', 'C', 'above'], ['#view-spin', 'Spin the globe', 'S', 'above'], ['#zoom-in', 'Zoom in', '+', 'above'], ['#view-me', 'Go to my area, roughly, from your internet connection', '', 'above'], ['#fin-go', 'Finance: the globe as a map of the world’s money', 'G', 'below'], ['#src-summary', 'Show every data source', '', 'above']];
          let first = true;
          for (const [q, words, key, side] of want2) {
            const t0 = await page.evaluate(q => document.querySelector(q).getAttribute('title'), q);
            await page.hover(q); await page.waitForFunction(() => !document.querySelector('#cue').hasAttribute('data-off'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150); first = false;
            const c = await cue();
            if (!c.on || c.words !== words || c.key !== key || c.side !== side) errors.push('polish: the cue for ' + q + ' is wrong: ' + JSON.stringify(c));
            else if (c.gap < 4 || c.gap > 14 || c.box[0] < 8 || c.box[2] > c.w - 8 || c.box[1] < 8 || c.box[3] > c.h - 8) errors.push('polish: the cue for ' + q + ' is badly placed: ' + JSON.stringify(c));
            if (await page.evaluate(q => document.querySelector(q).hasAttribute('title'), q)) errors.push('polish: ' + q + ' kept its title while its cue was up, so the browser would show a second label');
            if (q === '#view-shot') await snap('cue-toolbar', { x: 420, y: 740, width: 600, height: 130 });
            if (q === '#fin-go') await snap('cue-top', { x: 0, y: 0, width: 620, height: 110 });
            await page.mouse.move(720, 400); await page.waitForTimeout(450);
            const c1 = await cue(), t1 = await page.evaluate(q => document.querySelector(q).getAttribute('title'), q);
            if (c1.on || c1.held || t1 !== t0) errors.push('polish: leaving ' + q + ' did not put things back: ' + JSON.stringify({ on: c1.on, held: c1.held, t0, t1 }));
          }
          console.log('  cues checked on', want2.length, 'controls');
          /* a row that runs the width of a panel: its cue stands beside the panel, not over the rows next to it */
          await page.click('.tabs [data-tab="layers"]'); await page.hover('.layer[data-layer="volcanoes"] .name'); await page.waitForFunction(() => !document.querySelector('#cue').hasAttribute('data-off'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150);
          const row = await cue(), dockR = await page.evaluate(() => Math.round(document.querySelector('#dock').getBoundingClientRect().right));
          console.log('  beside a layer:', JSON.stringify({ on: row.on, side: row.side, words: row.words.slice(0, 60), box: row.box, dock: dockR }));
          if (!row.on || row.side !== 'right' || row.box[0] < dockR + 4 || row.words.length < 20) errors.push('polish: the cue for a layer does not stand beside the panel: ' + JSON.stringify(row));
          await snap('cue-layer', { x: 0, y: 250, width: 700, height: 200 });
          await page.mouse.move(720, 400); await page.waitForTimeout(450);
          /* a press puts the cue away; the keyboard brings one up at the control it lands on */
          await page.hover('#view-spin'); await page.waitForTimeout(900); const up = (await cue()).on; await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); const gone = !(await cue()).on;
          await page.mouse.move(720, 400); await page.waitForTimeout(200); await page.click('#view-spin'); await page.mouse.move(720, 400); await page.waitForTimeout(300);
          if (!up || !gone) errors.push('polish: a press did not put the cue away: ' + up + ' ' + gone);
          await page.focus('#zoom-out'); await page.keyboard.press('Tab'); await page.waitForTimeout(400); const k = await cue();
          console.log('  by keyboard:', JSON.stringify({ on: k.on, at: k.at, words: k.words, key: k.key }));
          if (!k.on || k.words !== 'Zoom in' || k.key !== '+') errors.push('polish: the keyboard did not bring up a cue');
          await page.keyboard.press('Tab'); await page.waitForTimeout(400); const k2 = await cue(); if (!k2.on || !/my area/.test(k2.words)) errors.push('polish: the cue did not follow the keyboard: ' + JSON.stringify(k2));
          await page.keyboard.press('Escape'); await page.waitForTimeout(250); if ((await cue()).on) errors.push('polish: Esc did not put the cue away');
          await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(250);
          const left = await page.evaluate(() => ({ held: document.querySelectorAll('[data-cue]').length, title: document.querySelector('#view-me').getAttribute('title') }));
          if (left.held || !left.title) errors.push('polish: a title was not handed back after the keyboard left: ' + JSON.stringify(left));
          /* a control relabelled under the pointer: its cue follows, and no title is left for the browser to show */
          await page.hover('#view-link'); await page.waitForTimeout(900);
          await page.evaluate(() => { document.querySelector('#view-link').title = 'A new name (L)'; }); await page.waitForTimeout(250);
          const re = await cue(), reT = await page.evaluate(() => document.querySelector('#view-link').hasAttribute('title'));
          if (re.words !== 'A new name' || reT) errors.push('polish: a relabelled control kept its old cue: ' + JSON.stringify(re));
          await page.mouse.move(720, 400); await page.waitForTimeout(250);
          if (await page.evaluate(() => document.querySelector('#view-link').getAttribute('title')) !== 'A new name (L)') errors.push('polish: the new title was not handed back');
          await page.evaluate(() => { document.querySelector('#view-link').title = 'Copy a link to this view (L)'; });
        }
      }
      if (want('tabs')) {
        /* the dock's tabs: one thumb, under whichever tab is open */
        const bar = () => page.evaluate(() => { const t = document.querySelector('.tabs'), r = t.getBoundingClientRect(), th = getComputedStyle(t, '::before'), cs = getComputedStyle(t), bs = [...t.querySelectorAll('button')].filter(b => getComputedStyle(b).display !== 'none'), on = bs.find(b => b.getAttribute('aria-selected') === 'true'), o = on.getBoundingClientRect();
          return { n: bs.length, tab: on.dataset.tab, at: [Math.round(o.left - r.left), Math.round(o.width)], thumb: [Math.round(new DOMMatrix(th.transform === 'none' ? '' : th.transform).m41 + parseFloat(th.left) + parseFloat(cs.borderLeftWidth)), Math.round(parseFloat(th.width))], widths: bs.map(b => Math.round(b.getBoundingClientRect().width)).join(','), plain: getComputedStyle(on).backgroundColor }; });
        const order = (name === 'phone' ? ['now'] : []).concat(['layers', 'latest', 'news', 'guide', 'sources']);
        for (const t of order.concat(order[0])) {
          await page.click('.tabs [data-tab="' + t + '"]'); await page.waitForTimeout(700); const b = await bar();
          if (b.tab !== t || b.n !== order.length || Math.abs(b.thumb[0] - b.at[0]) > 1 || Math.abs(b.thumb[1] - b.at[1]) > 1 || !/, 0\)$/.test(b.plain)) errors.push('polish: the thumb is not under the ' + t + ' tab: ' + JSON.stringify(b));
          if (t === 'news') { console.log('  the tabs, on News:', JSON.stringify(b)); await snap('tabs', name === 'phone' ? null : { x: 0, y: 50, width: 340, height: 60 }); }
        }
      }
      if (parts.includes('film')) {
        /* stills of the way into Finance mode and the way out, each held at one moment (asked for by name: POLISH=film) */
        const sel = name === 'phone' ? '.mode-pill' : '#mode';
        const before = await page.evaluate(() => window.__farsight.fin().layersOn.join());
        await page.click(sel + ' [data-fin="on"]');
        for (const t of list(process.env.FILM_IN || '250,700,1120,1500,2100,2750,3300,3900')) { await page.evaluate(t => window.__farsight.finAt(+t), t); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/shot-${name}-film-in-${String(t).padStart(4, '0')}.png` });
          const top = await page.evaluate(sel => { const m = document.querySelector(sel), r = m.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width * 0.75, r.top + r.height / 2), cs = getComputedStyle(m); return { over: !!e && !!e.closest('.mode'), z: cs.zIndex, shown: +cs.opacity > 0.9 && cs.visibility !== 'hidden' }; }, sel);
          if (+t < 4000 && (!top.shown || +top.z < 81)) errors.push('film: at ' + t + ' ms the switch is not kept above the opening: ' + JSON.stringify(top)); }
        await page.evaluate(() => window.__farsight.finAt(null));
        await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 30000 }).catch(() => errors.push('film: the opening did not finish')); await page.waitForTimeout(1800);
        await page.screenshot({ path: `${OUT}/shot-${name}-film-in-done.png` });
        await page.click(sel + ' [data-fin="off"]');
        for (const t of list(process.env.FILM_OUT || '120,420,720,1000')) { await page.evaluate(t => window.__farsight.finAt(+t), t); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/shot-${name}-film-out-${String(t).padStart(4, '0')}.png` }); }
        const mid = await page.evaluate(() => { const f = window.__farsight.fin(); return { on: f.on, busy: f.busy, cls: f.cls }; }); if (mid.on || !mid.busy || !/fin-leave/.test(mid.cls)) errors.push('film: the leaving is not under way while held: ' + JSON.stringify(mid));
        await page.evaluate(() => window.__farsight.finAt(null));
        await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('film: the leaving did not finish')); await page.waitForTimeout(1600);
        const camEnd = await page.evaluate(() => window.__farsight.cam()); if (camEnd.target > camEnd.fit * 1.2) errors.push('film: leaving Finance mode sent the camera out to ' + (camEnd.target / camEnd.fit).toFixed(1) + ' times the fit'); else console.log('  the camera stays put on leaving:', (camEnd.target / camEnd.fit).toFixed(2), 'of the fit');
        const end = await page.evaluate(() => { const f = window.__farsight.fin(), v = q => { const e = document.querySelector(q), c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.5; }; return { cls: f.cls, layers: f.layersOn.join(), dock: v('#dock'), panel: !document.querySelector('#fin').hidden, wipe: f.wipe, view: f.want }; });
        console.log('  after the leaving:', JSON.stringify({ cls: end.cls, dock: end.dock, panel: end.panel, view: end.view, same: end.layers === before }));
        if (/fin/.test(end.cls) || !end.dock || end.panel || end.layers !== before || end.view) errors.push('film: leaving did not put everything back');
        await page.screenshot({ path: `${OUT}/shot-${name}-film-out-done.png` });
        /* a view that was on before the mode comes back after it, and the camera has not moved */
        await pickView(page, 'wb-life'); await page.waitForTimeout(2500);
        await page.click(sel + ' [data-fin="on"]'); await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 30000 }).catch(() => errors.push('film: the second opening did not finish')); await page.waitForTimeout(800);
        await page.click(sel + ' [data-fin="off"]'); await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('film: the second leaving did not finish')); await page.waitForTimeout(3000);
        const back = await page.evaluate(() => ({ over: window.__farsight.over().id, want: window.__farsight.over().want, pick: document.querySelector('#overlay-pick').value, cam: window.__farsight.cam() }));
        console.log('  the view from before the mode:', JSON.stringify({ over: back.over, pick: back.pick, zoom: +(back.cam.target / back.cam.fit).toFixed(2) }));
        if (back.over !== 'wb-life' || back.want !== 'wb-life' || back.pick !== 'wb-life') errors.push('film: the view that was on before Finance mode did not come back: ' + JSON.stringify(back));
        await pickView(page, ''); await page.waitForTimeout(800);
      }
      if (want('guide')) {
        /* the Guide: a list of headings, each opening onto its part */
        await page.click('.tabs [data-tab="guide"]'); await page.waitForTimeout(600);
        const guide = () => page.evaluate(() => { const g = document.querySelector('#tab-guide'), a = g.getBoundingClientRect(), secs = [...g.querySelectorAll(':scope > .gsec')];
          const seen = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && getComputedStyle(e).display !== 'none' && r.top < a.bottom && r.bottom > a.top; };
          return { parts: [...g.querySelectorAll(':scope > .gpart')].map(p => p.textContent), names: secs.map(d => d.querySelector('summary span').textContent), notes: secs.map(d => (d.querySelector('summary small') || {}).textContent || ''), open: secs.map(d => d.open ? 1 : 0).join(''),
            loose: [...g.children].filter(e => !/^(gsec|gpart|hint)$/.test(e.className)).map(e => e.tagName + '.' + e.className), tall: g.scrollHeight, room: g.clientHeight, top: Math.round(g.scrollTop), more: g.classList.contains('more'),
            rows: secs.map(d => d.querySelectorAll('.guide, .how > li').length), keys: seen(g.querySelector('.keys')), keysRows: g.querySelectorAll('.keys > div').length, desk: seen(g.querySelector('.keys').closest('.gsec').querySelector('li.desk')), hand: seen(g.querySelector('.keys').closest('.gsec').querySelector('li.hand')) }; });
        let g = await guide(); console.log('  the Guide:', JSON.stringify(g));
        const how = g.notes.filter(n => !n).length, what = g.notes.filter(n => /^\d+ layers?$/.test(n)).length;
        if (g.parts.join('|') !== 'Using FarSight|What is on the globe' || how < 7 || what !== 7 || how + what !== g.names.length) errors.push('polish: the Guide is not in its two parts: ' + how + ' and ' + what);
        if (new Set(g.names).size !== g.names.length) errors.push('polish: two parts of the Guide share a name');
        if (g.loose.length) errors.push('polish: something in the Guide belongs to no part: ' + g.loose.join(' '));
        if (!/^10+$/.test(g.open)) errors.push('polish: the Guide should start with only its first part open: ' + g.open);
        if (g.rows.some(n => !n)) errors.push('polish: a part of the Guide is empty');
        await snap('guide');
        /* open a part by its heading, and shut it again */
        const k = g.names.indexOf('The sky'); if (k < 0) errors.push('polish: the Guide has no part on the sky');
        const tall0 = g.tall; await page.click('#tab-guide > .gsec:nth-of-type(' + (k + 1) + ') > summary').catch(e => errors.push('polish: ' + e.message.split('\n')[0])); await page.waitForTimeout(900); g = await guide();
        if (g.open[k] !== '1' || g.tall <= tall0) errors.push('polish: a heading did not open its part'); if (g.more !== (g.tall - g.top - g.room > 12)) errors.push('polish: the foot of the Guide is wrong after opening a part');
        await snap('guide-open');
        await page.click('#tab-guide > .gsec:nth-of-type(' + (k + 1) + ') > summary'); await page.waitForTimeout(900); g = await guide(); if (g.open[k] !== '0') errors.push('polish: a heading did not shut its part');
        if (name === 'phone') {
          await page.evaluate(n => { const d = document.querySelectorAll('#tab-guide > .gsec')[n]; d.open = true; d.scrollIntoView(); }, how - 1);          /* the last of the parts on using the page */ await page.waitForTimeout(600); g = await guide();
          if (g.desk || !g.hand || g.keys) errors.push('polish: on a phone the Guide talks about buttons that are not there: ' + JSON.stringify({ desk: g.desk, hand: g.hand, keys: g.keys }));
          await snap('guide-hand');
        } else {
          await page.click('.tabs [data-tab="layers"]'); await page.keyboard.press('?'); await page.waitForTimeout(900); g = await guide();
          console.log('  after the ? key:', JSON.stringify({ open: g.open, keys: g.keys, rows: g.keysRows, top: g.top }));
          if (!g.keys || g.keysRows < 10 || g.desk !== true) errors.push('polish: the ? key did not open the list of keys');
          await snap('guide-keys');
        }
        await page.click('.tabs [data-tab="layers"]'); await page.waitForTimeout(300);
      }
      if (want('sheet')) {
        /* the sheet on a phone: short for the globe, tall for reading; on a desk there is no sheet and no bar */
        const st = () => page.evaluate(() => { const q = s => document.querySelector(s), r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.height)]; }, cs = e => getComputedStyle(e);
          const seen = e => { const c = cs(e), b = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.5 && b.height > 0; };
          const g = q('#sheet-grab'), d = q('#dock'), ins = q('#inspector');
          return { h: innerHeight, tall: q('#app').dataset.sheet === 'tall', said: g.getAttribute('aria-expanded') + '|' + g.getAttribute('aria-label'), grab: seen(g) ? r(g) : null, dock: r(d), card: seen(ins) ? r(ins) : null, cardBg: cs(ins).backgroundColor + ' ' + cs(ins).backgroundImage,
            tour: seen(q('.tour-pill')), mode: seen(q('.mode-pill')), tabs: r(q('.tabs')), bar: r(g.firstElementChild), ph: q('#search-input').placeholder, fits: q('#search-input').scrollWidth <= q('#search-input').clientWidth, sel: !!q('#inspector.has-detail') }; });
        let s = await st(); console.log('  the sheet:', JSON.stringify(s));
        if (name !== 'phone') {
          if (s.grab || s.tall) errors.push('polish: the sheet\'s bar shows on a desk');
          if (!/satellite or radio station/.test(s.ph)) errors.push('polish: the search box lost its words on a desk');
          if (await page.evaluate(() => [...document.querySelectorAll('#summary .btn.hand')].some(b => getComputedStyle(b).display !== 'none'))) errors.push('polish: the phone\'s view buttons show on a desk');
        } else {
          const short = s.dock[2];
          if (!s.grab || Math.abs(s.grab[0] - s.dock[0]) > 2) errors.push('polish: the bar is not on the top edge of the sheet');
          if (s.bar[1] > s.tabs[0] - 2) errors.push('polish: the bar runs into the tabs: ' + s.bar + ' ' + s.tabs);
          if (s.ph !== 'Search the globe') errors.push('polish: the search box on a phone says ' + s.ph);
          if (Math.abs(short / s.h - 0.4) > 0.02 || !s.tour || !s.mode) errors.push('polish: the short sheet is wrong: ' + short);
          await page.click('#sheet-grab'); await page.waitForTimeout(1200); s = await st(); console.log('  after a tap:', JSON.stringify({ tall: s.tall, dock: s.dock, grab: s.grab, said: s.said, tour: s.tour, mode: s.mode }));
          if (!s.tall || Math.abs(s.dock[2] / s.h - 0.76) > 0.02 || Math.abs(s.grab[0] - s.dock[0]) > 2 || s.tour || s.mode || !/^true\|Make this panel shorter/.test(s.said)) errors.push('polish: the tap did not make the sheet tall');
          await page.click('.tabs [data-tab="layers"]'); await snap('sheet-tall');
          await page.click('#sheet-grab'); await page.waitForTimeout(1200); s = await st(); if (s.tall || s.dock[2] !== short || !s.tour || !s.mode) errors.push('polish: a second tap did not make the sheet short again');
          /* a pull up, then a pull down */
          const pull = async dy => { const b = await page.evaluate(() => { const r = document.querySelector('#sheet-grab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
            await page.evaluate(([x, y, dy]) => { const g = document.querySelector('#sheet-grab'), ev = (t, yy) => g.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: yy })); ev('pointerdown', y); ev('pointermove', y + dy / 2); ev('pointerup', y + dy); g.click(); }, [b[0], b[1], dy]); await page.waitForTimeout(1100); return st(); };
          s = await pull(-120); if (!s.tall) errors.push('polish: a pull up did not make the sheet tall');
          s = await pull(-60); if (!s.tall) errors.push('polish: a second pull up made the sheet short');
          s = await pull(90); if (s.tall) errors.push('polish: a pull down did not make the sheet short');
          /* choosing something from a tall sheet: the sheet goes short so the globe shows it, and the card over the sheet is solid */
          await page.click('.tabs [data-tab="latest"]'); await page.click('#sheet-grab'); await page.waitForTimeout(900);
          await page.evaluate(() => { const rows = [...document.querySelectorAll('#tab-latest .row')]; rows[Math.min(6, rows.length - 1)].click(); }); await page.waitForTimeout(1400); s = await st();
          console.log('  after choosing from the tall sheet:', JSON.stringify({ tall: s.tall, sel: s.sel, card: s.card, bg: s.cardBg }));
          if (s.tall || !s.sel || !s.card || s.card[2] !== short) errors.push('polish: choosing from the tall sheet did not bring the short sheet back');
          if (!/^rgb\(24, 24, 27\) none$/.test(s.cardBg)) errors.push('polish: the card over the sheet is not solid: ' + s.cardBg);
          await snap('sheet-card');
          await page.click('#sheet-grab'); await page.waitForTimeout(1200); s = await st(); if (!s.tall || !s.card || Math.abs(s.card[2] / s.h - 0.76) > 0.02) errors.push('polish: the card did not grow with the sheet');
          await snap('sheet-card-tall');
          await page.evaluate(() => document.querySelector('#insp-close').click()); await page.waitForTimeout(500); await page.click('#sheet-grab'); await page.waitForTimeout(900);
          if ((await st()).tall) errors.push('polish: the sheet was left tall');
          /* a phone has no row of view buttons: going to one's own area and resetting the view are at the foot of the Now tab */
          await page.click('.tabs [data-tab="now"]'); await page.waitForTimeout(400);
          /* the Now tab is a long list in a short sheet: it must scroll, right down to the buttons at its foot */
          const nowTab = await page.evaluate(async () => { const sc = document.querySelector('#tab-now .scroll'), d = document.querySelector('#dock').getBoundingClientRect(), a = { room: sc.clientHeight, tall: sc.scrollHeight, more: sc.classList.contains('more'), inset: Math.round(sc.firstElementChild.getBoundingClientRect().left - d.left) };
            sc.scrollTop = sc.scrollHeight; await new Promise(r => setTimeout(r, 400)); const b = document.querySelector('#tab-now [data-do="home"]').getBoundingClientRect(); a.top = Math.round(sc.scrollTop); a.foot = b.top >= d.top && b.bottom <= d.bottom; a.moreAtEnd = sc.classList.contains('more'); sc.scrollTop = 0; return a; });
          console.log('  the Now tab:', JSON.stringify(nowTab));
          if (nowTab.tall <= nowTab.room + 50 || nowTab.room > 320 || !nowTab.top || !nowTab.foot) errors.push('polish: the Now tab does not scroll to its foot on a phone');
          if (!nowTab.more || nowTab.moreAtEnd) errors.push('polish: the foot of the Now tab is not faded when there is more below');
          const acts = await page.evaluate(() => [...document.querySelectorAll('#tab-now .insp-actions.share .btn')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.textContent));
          console.log('  at the foot of the Now tab:', acts.join(' | ')); if (acts.length !== 4 || acts[2] !== 'Go to my area' || acts[3] !== 'Reset the view') errors.push('polish: the Now tab lacks the view buttons: ' + acts.join(', '));
          await page.evaluate(() => document.querySelector('#tab-now [data-do="me"]').click()); await page.waitForFunction(() => !!document.querySelector('#inspector.has-detail'), null, { timeout: 15000 }).catch(() => errors.push('polish: Go to my area opened nothing'));
          await page.waitForTimeout(2500); const me = await page.evaluate(() => ({ title: (document.querySelector('#detail .insp-title') || {}).innerText || '', cam: window.__farsight.cam() }));
          await page.evaluate(() => document.querySelector('#tab-now [data-do="home"]').click()); await page.waitForTimeout(4500);
          const home = await page.evaluate(() => ({ sel: !!document.querySelector('#inspector.has-detail'), cam: window.__farsight.cam() }));
          console.log('  my area:', me.title.replace(/\s*\n\s*/g, ' | ').slice(0, 70), JSON.stringify(me.cam), '| reset:', JSON.stringify(home));
          if (home.sel) errors.push('polish: Reset the view left a card open');
        }
      }
      if (want('search')) {
        /* the search list: the result Enter would take is marked, the arrow keys move the mark, and the list never runs off the screen */
        const box = () => page.evaluate(() => { const b = document.querySelector('#search-results'), r = b.getBoundingClientRect(), i = document.querySelector('#search-input'), opts = [...b.querySelectorAll('[role="option"]')], on = b.querySelector('.is-on'), o = on && on.getBoundingClientRect();
          return { open: !b.hidden, n: opts.length, on: on ? opts.indexOf(on) : -1, marks: b.querySelectorAll('.is-on, [aria-selected="true"]').length, active: i.getAttribute('aria-activedescendant') || '', id: on ? on.id : '', bottom: Math.round(r.bottom), h: innerHeight, scrolls: b.scrollHeight > b.clientHeight + 1, inView: !!o && o.top >= r.top - 1 && o.bottom <= r.bottom + 1, name: on ? on.querySelector('.t').textContent : '' }; });
        await page.click('#search-input'); await page.waitForTimeout(700); let b = await box();
        if (!b.open || b.on !== -1 || b.active) errors.push('polish: an empty search box marks a result: ' + JSON.stringify(b));
        await page.keyboard.press('Enter'); await page.waitForTimeout(500); if (await page.evaluate(() => !!document.querySelector('#inspector.has-detail'))) errors.push('polish: Enter in an empty search box chose a place');
        await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300); b = await box(); if (b.on !== b.n - 1) errors.push('polish: the up arrow in an empty box did not go to the last result: ' + b.on + ' of ' + b.n);
        await page.fill('#search-input', 'sa'); await page.waitForTimeout(2600); b = await box(); console.log('  search for "sa":', JSON.stringify(b));
        if (b.on !== 0 || b.marks !== 1 || b.active !== b.id || !b.id) errors.push('polish: the first result is not marked as the one Enter takes');
        if (b.bottom > b.h - 8) errors.push('polish: the search list runs ' + (b.bottom - b.h + 8) + ' px off the screen');
        await snap('search-long');
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); b = await box(); if (b.on !== 1 || b.active !== b.id) errors.push('polish: the down arrow did not move the mark to the second result');
        await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400); b = await box(); if (b.on !== b.n - 1 || !b.inView) errors.push('polish: the mark did not wrap to the last result, in view: ' + JSON.stringify(b));
        await snap('search-last');
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); b = await box(); const first = b.name; if (b.on !== 0 || !b.inView) errors.push('polish: the mark did not wrap back to the first result');
        await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
        const got = await page.evaluate(() => ({ sel: !!document.querySelector('#inspector.has-detail'), title: (document.querySelector('#detail .insp-title') || {}).innerText || '', open: !document.querySelector('#search-results').hidden }));
        console.log('  Enter took:', first, '|', got.title.replace(/\s*\n\s*/g, ' | ').slice(0, 80));
        if (!got.sel || got.open) errors.push('polish: Enter did not take the marked result');
        await page.evaluate(() => { const c = document.querySelector('#insp-close'); if (c) c.click(); document.querySelector('#search-input').value = ''; }); await page.waitForTimeout(400);
        /* a layer found by name: choosing it throws its switch, and the box is left clear */
        const groups = () => page.evaluate(() => { const b = document.querySelector('#search-results'), out = {}; let g = ''; for (const e of b.children) { if (e.tagName === 'H3') g = e.textContent; else if (e.matches('[role="option"]')) (out[g] = out[g] || []).push(e.querySelector('.t').textContent + ' / ' + e.querySelector('.s').textContent); } return out; });
        const layerOn = k => page.evaluate(k => document.querySelector('#layer-' + k).checked, k);
        await page.click('#search-input'); await page.fill('#search-input', 'volcan'); await page.waitForTimeout(2200); let gr = await groups(); console.log('  search for "volcan":', JSON.stringify(gr));
        if (!gr.Layers || !/^Volcanoes \/ A layer, on now/.test(gr.Layers[0])) errors.push('polish: the search did not find the Volcanoes layer');
        await page.click('#search-results h3:has-text("Layers") + button'); await page.waitForTimeout(900);
        const off = await layerOn('volcanoes'), boxNow = await page.evaluate(() => ({ v: document.querySelector('#search-input').value, toast: document.querySelector('#toast').textContent, row: document.querySelector('.layer[data-layer="volcanoes"]').classList.contains('off') }));
        if (off || boxNow.v || !/Volcanoes: off/.test(boxNow.toast) || !boxNow.row) errors.push('polish: choosing the layer did not switch it off: ' + JSON.stringify(boxNow));
        await page.click('#search-input'); await page.fill('#search-input', 'volcan'); await page.waitForTimeout(2200); gr = await groups();
        if (!gr.Layers || !/off now/.test(gr.Layers[0])) errors.push('polish: the search does not say the layer is off now');
        await page.click('#search-results h3:has-text("Layers") + button'); await page.waitForTimeout(900); if (!(await layerOn('volcanoes'))) errors.push('polish: choosing the layer again did not switch it back on');
        /* something to do, found by a word for it */
        await page.click('#search-input'); await page.fill('#search-input', 'screenshot'); await page.waitForTimeout(2200); gr = await groups(); console.log('  search for "screenshot":', JSON.stringify(gr.Actions));
        if (!gr.Actions || !/^Save a picture of the globe/.test(gr.Actions[0])) errors.push('polish: the search did not offer to save a picture');
        await page.fill('#search-input', 'spin'); await page.waitForTimeout(2200); gr = await groups(); const spin0 = await page.evaluate(() => document.querySelector('#view-spin').getAttribute('aria-pressed'));
        if (!gr.Actions || !gr.Actions.some(a => /^(Spin the globe|Stop the globe turning)/.test(a))) errors.push('polish: the search did not offer to spin the globe: ' + JSON.stringify(gr.Actions));
        else { await page.click('#search-results h3:has-text("Actions") + button'); await page.waitForTimeout(700); const spin1 = await page.evaluate(() => document.querySelector('#view-spin').getAttribute('aria-pressed'));
          if (spin1 === spin0) errors.push('polish: choosing the action did nothing'); else console.log('  the action turned the spin from', spin0, 'to', spin1);
          await page.evaluate(() => document.querySelector('#view-spin').click()); await page.waitForTimeout(300); }
        await page.click('#search-input'); await page.fill('#search-input', 'help'); await page.waitForTimeout(2200); gr = await groups();
        if (!gr.Actions || !/^Open the Guide/.test(gr.Actions[0])) errors.push('polish: the search did not offer the Guide'); else { await page.click('#search-results h3:has-text("Actions") + button'); await page.waitForTimeout(600); if (await page.evaluate(() => document.querySelector('#tab-guide').hidden)) errors.push('polish: the action did not open the Guide'); await page.click('.tabs [data-tab="layers"]'); }
        await page.evaluate(() => { document.querySelector('#search-input').value = ''; }); await page.waitForTimeout(300);
        /* a short window: the list keeps inside it and scrolls, and the arrow keys bring the mark into view */
        await page.setViewportSize({ width: name === 'phone' ? 390 : 1440, height: 420 }); await page.waitForTimeout(600);
        await page.click('#search-input'); await page.fill('#search-input', 'sa'); await page.waitForTimeout(2600); b = await box(); console.log('  in a short window:', JSON.stringify({ n: b.n, bottom: b.bottom, h: b.h, scrolls: b.scrolls }));
        if (b.bottom > b.h - 8 || !b.scrolls) errors.push('polish: in a short window the search list does not keep inside it: ' + b.bottom + ' of ' + b.h);
        await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400); b = await box(); if (b.on !== b.n - 1 || !b.inView) errors.push('polish: in a short window the last result is not brought into view');
        await snap('search-short');
        /* a finger: touching a result does not take it (that may be the start of a scroll); the tap does */
        const touch = await page.evaluate(() => { const o = document.querySelector('#search-results [data-i="1"]'), r = o.getBoundingClientRect(); o.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: r.left + 20, clientY: r.top + 10 })); return { open: !document.querySelector('#search-results').hidden, name: o.querySelector('.t').textContent }; });
        await page.waitForTimeout(300); const held = await page.evaluate(() => ({ open: !document.querySelector('#search-results').hidden, sel: !!document.querySelector('#inspector.has-detail') }));
        if (!touch.open || !held.open || held.sel) errors.push('polish: a touch on a result took it before the finger lifted');
        await page.evaluate(() => document.querySelector('#search-results [data-i="1"]').click()); await page.waitForTimeout(1500);
        const tapped = await page.evaluate(() => ({ open: !document.querySelector('#search-results').hidden, sel: !!document.querySelector('#inspector.has-detail') || !!document.querySelector('#overlay-pick').value }));
        console.log('  a tap took:', touch.name, JSON.stringify(tapped)); if (tapped.open || !tapped.sel) errors.push('polish: a tap on a result did not take it');
        await page.setViewportSize({ width: name === 'phone' ? 390 : 1440, height: name === 'phone' ? 844 : 900 }); await page.waitForTimeout(600);
        await page.evaluate(() => { const c = document.querySelector('#insp-close'); if (c) c.click(); document.querySelector('#search-input').value = ''; }); await page.waitForTimeout(400);
      }
      if (want('layers')) {
        /* Layers: a button in each group's heading hides or shows the whole group, and one at the foot puts everything back */
        await page.click('.tabs [data-tab="layers"]'); await page.waitForTimeout(400);
        const grp = g => page.evaluate(g => { const sec = document.querySelector('#tab-layers .grp[data-grp="' + g + '"]'), bs = [...sec.querySelectorAll('label.layer:not([hidden]) input[type="checkbox"]')]; return { word: sec.querySelector('.grp-all').textContent, label: sec.querySelector('.grp-all').getAttribute('aria-label'), on: bs.filter(b => b.checked).length, n: bs.length, off: sec.querySelectorAll('label.layer.off:not([hidden])').length }; }, g);
        const all = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tab-layers label.layer:not([hidden]) input[type="checkbox"]')].map(b => [b.id.slice(6), b.checked])));
        const start = await all(); let e = await grp('earth'); console.log('  the Earth group:', JSON.stringify(e));
        if (e.word !== 'Hide all' || !/Hide every layer under Earth/.test(e.label) || !e.on) errors.push('polish: the Earth group has no Hide all');
        await page.click('#tab-layers .grp[data-grp="earth"] .grp-all'); await page.waitForTimeout(1200); e = await grp('earth');
        if (e.on || e.word !== 'Show all' || e.off < e.n) errors.push('polish: Hide all left ' + e.on + ' Earth layers on');
        await snap('layers-hidden');
        await page.click('#tab-layers .grp[data-grp="earth"] .grp-all'); await page.waitForTimeout(1500); e = await grp('earth');
        if (e.on !== e.n || e.word !== 'Hide all') errors.push('polish: Show all left ' + (e.n - e.on) + ' Earth layers off');
        /* a group with everything off to begin with */
        const m = await grp('money'); if (m.on === 0 && m.word !== 'Show all') errors.push('polish: a group with nothing on does not offer Show all: ' + JSON.stringify(m));
        /* put everything back: change a few things first */
        await page.click('#tab-layers .grp[data-grp="earth"] .grp-all'); await page.evaluate(() => { const p = document.querySelector('#overlay-pick'); p.value = 'wb-life'; p.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#layer-markets').click(); }); await page.waitForTimeout(1500);
        await page.evaluate(() => document.querySelector('#tab-layers [data-layers="reset"]').click()); await page.waitForTimeout(2500);
        const end = await all(), view = await page.evaluate(() => ({ pick: document.querySelector('#overlay-pick').value, toast: document.querySelector('#toast').textContent }));
        const diff = Object.keys(start).filter(k => start[k] !== end[k]);
        console.log('  put back:', JSON.stringify({ differ: diff, view: view.pick, toast: view.toast }));
        if (diff.length || view.pick || !/back as they began/.test(view.toast)) errors.push('polish: the layers were not put back as they began: ' + diff.join(' '));
      }
      if (want('clock')) {
        /* the clock: universal time, or the visitor's own at a click; the choice is kept */
        if (name === 'phone') { if (await page.evaluate(() => getComputedStyle(document.querySelector('#clock')).display !== 'none')) errors.push('polish: the clock shows on a phone'); }
        else {
          const clk = () => page.evaluate(() => { const c = document.querySelector('#clock'), r = c.getBoundingClientRect(), se = document.querySelector('#search').getBoundingClientRect(); return { time: document.querySelector('#clock-time').textContent, date: document.querySelector('#clock-date').textContent, pressed: c.getAttribute('aria-pressed'), say: c.getAttribute('title') || c.dataset.cue || '', left: Math.round(r.left), right: Math.round(r.right), search: Math.round(se.right), w: innerWidth, saved: (() => { try { const o = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /pref/i.test(k)))); return (o.v || o).clock || ''; } catch (e) { return 'unread'; } })() }; });
          let c = await clk(); console.log('  the clock:', JSON.stringify(c));
          if (!/^\d\d:\d\d:\d\d UTC$/.test(c.time) || c.pressed !== 'false' || !/Universal time/.test(c.say)) errors.push('polish: the clock does not start on universal time');
          await page.click('#clock'); await page.waitForTimeout(500); await page.mouse.move(720, 400); await page.waitForTimeout(400); c = await clk(); console.log('  after a click:', JSON.stringify(c));
          if (!/^\d\d:\d\d:\d\d \S/.test(c.time) || / UTC$/.test(c.time) && !/GMT|UTC/.test(c.time) || c.pressed !== 'true' || !/Your own time/.test(c.say) || c.saved !== 'own') errors.push('polish: the clock did not turn to the visitor\'s own time');
          if (c.left < c.search + 6 || c.right > c.w) errors.push('polish: the clock in the visitor\'s own time does not fit');
          await snap('clock-own', { x: 900, y: 0, width: 540, height: 60 });
          await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(500); c = await clk(); if (c.left < c.search + 6 || c.right > c.w) errors.push('polish: in a narrow window the clock in the visitor\'s own time does not fit: ' + JSON.stringify(c));
          await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(500);
          await page.click('#clock'); await page.waitForTimeout(500); await page.mouse.move(720, 400); c = await clk(); if (!/ UTC$/.test(c.time) || c.saved !== 'utc') errors.push('polish: a second click did not bring universal time back');
        }
      }
      if (want('system')) {
        /* what the visitor's system asks for: small print that can be read, stronger contrast, panels that are not see-through; and on a phone, a search box that does not make an iPhone zoom */
        const ratio = (fg, bg) => { const lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }; const a = lum(fg), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
        const faint = () => page.evaluate(() => { const cs = getComputedStyle(document.documentElement), m = /rgba?\(([^)]+)\)/.exec(cs.getPropertyValue('--text-3')), p = m[1].split(',').map(Number); return { rgba: p, glass: getComputedStyle(document.querySelector('#dock')).backdropFilter, bg: getComputedStyle(document.querySelector('#dock')).backgroundImage.slice(0, 90), sel: getComputedStyle(document.querySelector('.tabs')).userSelect + '/' + getComputedStyle(document.querySelector('.viewctl')).userSelect, input: getComputedStyle(document.querySelector('#search-input')).fontSize, over: getComputedStyle(document.body).overscrollBehaviorY }; });
        let f = await faint(); const on = [28, 28, 32], mix = a => a.slice(0, 3).map((v, k) => v * a[3] + on[k] * (1 - a[3])); let r = ratio(mix(f.rgba), on);
        console.log('  the faintest words:', JSON.stringify(f), 'contrast on a panel', r.toFixed(2));
        if (r < 4.5) errors.push('polish: the faintest words are ' + r.toFixed(2) + ' to 1 against a panel, under 4.5');
        if (!/^none\/none$/.test(f.sel) || f.over !== 'none') errors.push('polish: the controls can be selected like text, or the page can rubber-band: ' + f.sel + ' ' + f.over);
        if (name === 'phone' && parseFloat(f.input) < 16) errors.push('polish: the search box on a phone is ' + f.input + ', which makes an iPhone zoom in');
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-contrast', value: 'more' }, { name: 'prefers-reduced-transparency', value: 'reduce' }] }); await page.waitForTimeout(600);
        const g = await faint(); r = ratio(mix(g.rgba), on); console.log('  asked for more contrast and no see-through:', JSON.stringify({ rgba: g.rgba, glass: g.glass, bg: g.bg }), r.toFixed(2));
        if (r < 7) errors.push('polish: with more contrast asked for, the faintest words are only ' + r.toFixed(2) + ' to 1');
        if (g.glass !== 'none' || /rgba/.test(g.bg)) errors.push('polish: with see-through panels declined, the dock is still see-through: ' + g.glass + ' ' + g.bg);
        await snap('system');
        await cdp.send('Emulation.setEmulatedMedia', { features: [] }); await page.waitForTimeout(400);
      }
    }
    if (action === 'audit') {
      /* pictures of every part of the interface, one after another, to be looked at; nothing is judged here */
      const snap = async n => { await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/shot-${name}-audit-${n}.png` }); };
      await snap('home');
      /* two things are judged all the same: the scrollbar's gutter must not push a panel's content off-centre, and no panel may scroll sideways */
      const panels = () => page.evaluate(() => [...document.querySelectorAll('.scroll')].filter(sc => sc.clientHeight).map(sc => { const kid = [...sc.children].find(k => k.offsetWidth > 40), a = sc.getBoundingClientRect(), b = kid && kid.getBoundingClientRect();
        return { el: sc.id || sc.parentNode.id || sc.className, left: b ? Math.round(b.left - a.left) : 0, right: b ? Math.round(a.right - b.right) : 0, sideways: sc.scrollWidth - sc.clientWidth, more: sc.classList.contains('more'), below: Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight) }; }));
      const judge = async where => { await page.waitForTimeout(1300); for (const p of await panels()) { if (Math.abs(p.left - p.right) > 3) errors.push('audit: ' + where + ': ' + p.el + ' is inset ' + p.left + ' px on the left and ' + p.right + ' on the right'); if (p.sideways > 0) errors.push('audit: ' + where + ': ' + p.el + ' scrolls sideways by ' + p.sideways + ' px'); if (p.more !== p.below > 12) errors.push('audit: ' + where + ': ' + p.el + ' has ' + p.below + ' px below and its foot is ' + (p.more ? 'faded' : 'not faded')); } };
      await judge('home'); console.log('  panels at the start:', JSON.stringify(await panels()));
      for (const t of (name === 'phone' ? ['now'] : []).concat(['layers', 'latest', 'news', 'guide', 'sources'])) {
        await tab(t); await snap(t); await judge(t);
        const far = await page.evaluate(t => { const p = document.querySelector('#tab-' + t), sc = p.classList.contains('scroll') ? p : p.querySelector('.scroll') || p; sc.scrollTop = sc.clientHeight * 0.9; return sc.scrollHeight - sc.clientHeight; }, t);
        if (far > 40) await snap(t + '-2');
        if (far > 900) { await page.evaluate(t => { const p = document.querySelector('#tab-' + t), sc = p.classList.contains('scroll') ? p : p.querySelector('.scroll') || p; sc.scrollTop = sc.scrollHeight; }, t); await snap(t + '-end'); }
        await page.evaluate(t => { const p = document.querySelector('#tab-' + t), sc = p.classList.contains('scroll') ? p : p.querySelector('.scroll') || p; sc.scrollTop = 0; }, t);
      }
      await tab('latest'); await page.click('#tab-latest .row[data-sel^="quakes"] >> nth=0'); await page.waitForTimeout(2200); await snap('card'); await judge('a card');
      await page.evaluate(() => { const sc = document.querySelector('#detail .scroll'); if (sc) sc.scrollTop = sc.scrollHeight; }); await snap('card-end');
      await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(400);
      await page.fill('#search-input', 'par'); await page.waitForTimeout(2800); await snap('search'); await page.fill('#search-input', ''); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      /* a map of the whole globe found by name, and chosen from the results */
      await page.fill('#search-input', 'forest'); await page.waitForTimeout(2800);
      const maps = await page.evaluate(() => { const box = document.querySelector('#search-results'), h = [...box.querySelectorAll('h3')].find(x => /Maps of the whole globe/.test(x.textContent)), b = h && h.nextElementSibling; return b ? b.innerText.replace(/\s*\n\s*/g, ': ') : ''; });
      await snap('search-map');
      if (!/^Forest: Colours every country, from World Bank figures/.test(maps)) errors.push('audit: searching for "forest" does not offer its map: ' + maps);
      else { await page.click('#search-results h3:has-text("Maps of the whole globe") + button'); await page.waitForTimeout(2500);
        const on = await page.evaluate(() => window.__farsight.over().id); if (on !== 'wb-forest') errors.push('audit: choosing the forest map from the search did not show it (' + on + ')'); else console.log('  a map found by name and chosen from the search: shown');
        await pickView(page, ''); await page.waitForTimeout(600); }
      await page.fill('#search-input', ''); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.evaluate(() => window.__farsight.place(48.85, 2.35, 'Paris')); await page.waitForTimeout(6000); await snap('place');
      { const day = await page.evaluate(() => { const e = document.querySelector('#detail [data-slot="psunrise"]'); return e ? e.innerText.replace(/\s*\n\s*/g, ' | ') : ''; });
        if (mode === 'ok' && !/^06:42 and 17:31 \| 10 h 49 min of daylight$/.test(day)) errors.push('audit: the place card\'s day reads "' + day + '"'); else console.log('  day at a place:', day); }
      await page.evaluate(() => { const sc = document.querySelector('#detail .scroll'); if (sc) sc.scrollTop = sc.clientHeight * 0.9; }); await snap('place-2');
      await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(400);
      await tab('layers'); await pickView(page, 'true'); await page.waitForTimeout(6000); await snap('view'); await pickView(page, ''); await page.waitForTimeout(600);
      if (name !== 'phone') { await page.mouse.click(4, 4).catch(() => {}); await page.keyboard.press('?'); await snap('keys');
        const keys = await page.evaluate(() => { const g = document.querySelector('#tab-guide'), l = g.querySelector('.keys'), a = g.getBoundingClientRect(), b = l && l.getBoundingClientRect(); return { shown: !g.hidden, inView: !!b && b.top < a.bottom && b.bottom > a.top, rows: l ? l.children.length : 0 }; });
        if (!keys.shown || !keys.inView || keys.rows < 14) errors.push('audit: the ? key did not bring up the list of keys: ' + JSON.stringify(keys)); else console.log('  the ? key: the Guide opens at its list of ' + keys.rows + ' keys');
        await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('#view-link').click()); await page.waitForTimeout(500); await snap('toast'); }
    }
    if (action === 'quake') { await tab('latest'); await page.click('#tab-latest .row[data-sel^="quakes"] >> nth=0'); await page.waitForTimeout(2000); }
    if (action === 'place') { await page.mouse.click(cx + 150, cy + 130); await page.waitForTimeout(2500); if (await page.$('#detail [data-spot]')) { console.log('  the click met a cable:', await page.evaluate(() => document.querySelector('#detail .big').textContent)); await page.click('#detail [data-spot]'); await page.waitForTimeout(2500); }
      console.log('  place card:', await page.evaluate(() => (document.querySelector('#detail .insp-head .type') || {}).textContent + ' || ' + (document.querySelector('#detail .big') || {}).textContent + ' || ' + [...document.querySelectorAll('#detail [data-slot="pnear"] .row .s')].map(x => x.textContent).join(' / ')));
      { if (mode === 'ok') try { await page.waitForFunction(() => { const el = document.querySelector('#detail [data-slot="ppass"]'); return el && el.textContent.length > 20; }, null, { timeout: 60000 }); } catch (e) {}      /* a week of orbits is worked out in slices between frames, which are slow here */
        const pass = await page.evaluate(() => { const el = document.querySelector('#detail [data-slot="ppass"]'); return el ? el.innerText.replace(/\s*\n\s*/g, ' | ') : null; });
        console.log('  station passes:', pass ? pass.slice(0, 700) : 'none');
        if (mode === 'ok' && pass != null && !pass.includes('See a space station from here')) errors.push('place: no space station passes in the card');      /* on a phone the press lands on the sheet, not the globe, so no place opens: the cities below cover it */
        /* somewhere in the world has a pass this week: find it, read the rows, and follow one to the station */
        if (mode === 'ok' && process.env.PASS_ROWS !== '0') {
          let found = null;
          for (const pl of [[51.5, -0.13, 'London'], [40.7, -74, 'New York'], [-33.9, 151.2, 'Sydney'], [35.7, 139.7, 'Tokyo'], [55.75, 37.6, 'Moscow'], [-34.6, -58.4, 'Buenos Aires'], [19.4, -99.1, 'Mexico City'], [-26.2, 28, 'Johannesburg'], [1.35, 103.8, 'Singapore'], [47.6, -122.3, 'Seattle']]) {
            await page.evaluate(p => window.__farsight.place(p[0], p[1], p[2]), pl);
            try { await page.waitForFunction(() => { const el = document.querySelector('#detail [data-slot="ppass"]'); return el && el.textContent.length > 20; }, null, { timeout: 60000 }); } catch (e) {}
            const rows = await page.evaluate(() => [...document.querySelectorAll('#detail [data-slot="ppass"] .row')].map(r => r.innerText.replace(/\s*\n\s*/g, ' | ')));
            if (rows.length) { found = pl[2]; console.log('  passes over ' + pl[2] + ':\n      ' + rows.join('\n      ')); break; }
          }
          if (!found) errors.push('place: no city of ten has a visible station pass this week'); else {
            await page.evaluate(() => document.querySelector('#detail [data-slot="ppass"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(700);
            await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-passes.png` });
            await page.evaluate(() => document.querySelector('#detail [data-slot="ppass"] .row').click()); await page.waitForTimeout(2000);
            const kind = await page.evaluate(() => (document.querySelector('#detail .insp-head .type') || {}).textContent);
            if (!/station/i.test(kind || '')) errors.push('place: a pass row did not open the station, but ' + kind); else console.log('  a pass row opens:', kind);
          }
        } }
    }
    if (action === 'placeload') { await page.mouse.click(cx + 150, cy + 130); await page.waitForTimeout(260); }
    if (action === 'search') { await page.fill('#search-input', 'Mumbai'); await page.waitForTimeout(1500); await page.keyboard.press('Enter'); await page.waitForTimeout(3200); console.log('  place: photos', await page.evaluate(() => document.querySelectorAll('#detail .photos img').length + ' | week ' + document.querySelectorAll('#detail .week > div').length + ' | about: ' + (document.querySelector('#detail [data-slot="pabout"]') || {}).textContent.slice(0, 70) + ' | around: ' + [...document.querySelectorAll('#detail [data-slot="pnear"] .row')].map(r => r.textContent.slice(0, 60)).join(' / '))); await page.evaluate(() => { const sc = document.querySelector('#detail .scroll'); sc.scrollTop = sc.scrollHeight; }); await page.waitForTimeout(500); }
    if (action === 'plane') { await page.evaluate(() => document.querySelector('#view-spin').click()); await page.mouse.move(cx, cy); const hit = await page.evaluate(() => 1); await page.waitForTimeout(200);
      for (let i = 0; i < 400; i++) { const x = cx - 150 + (i % 20) * 15, y = cy - 150 + Math.floor(i / 20) * 15; await page.mouse.move(x, y); await page.waitForTimeout(25); if (await page.evaluate(() => /TST/.test(document.querySelector('#tip').textContent) && !document.querySelector('#tip').hasAttribute('data-off'))) { await page.mouse.click(x, y); break; } }
      await page.waitForTimeout(2600); }
    if (action === 'sat') { await page.click('#view-orbits'); await page.waitForTimeout(4500); }
    if (action === 'satsearch') { await page.fill('#search-input', 'hubble'); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-satsearch-open.png` }); await page.keyboard.press('Enter'); await page.waitForTimeout(3000); }
    if (action === 'skeleton') { await page.fill('#search-input', 'Mum'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-skeleton-search.png`, clip: { x: 480, y: 0, width: 480, height: 260 } }); await page.keyboard.press('Enter'); await page.waitForTimeout(900); }
    if (action === 'debugplace') { await page.fill('#search-input', 'Mumbai'); await page.waitForTimeout(1500); await page.keyboard.press('Enter'); await page.waitForTimeout(20000); console.log('FXHOL:', await page.evaluate(() => ['cfx', 'chol'].map(k => document.querySelector('#detail [data-slot="' + k + '"]').outerHTML).join(' || ') + ' SRC ' + [...document.querySelectorAll('#tab-sources .src')].map(e => e.querySelector('.t').textContent).filter(t => /Frank|caldays|Exchange|Nager/.test(t)).join(';'))); console.log('WX:', await page.evaluate(() => [...document.querySelectorAll('#detail [data-slot]')].map(e => e.dataset.slot + '=' + e.textContent.trim().slice(0, 60)).join(' | '))); }
    const side = name === 'phone' ? '#tab-now' : '#summary';
    if (name === 'phone' && ['orbit', 'debris', 'listen', 'sound', 'co2', 'scan'].includes(action)) await tab('now');
    if (action === 'orbit' || action === 'debris') { await page.click(side + ' [data-open="orbit"]'); await page.waitForTimeout(500); if (await page.$('#detail [data-layers-on]')) { await page.click('#detail [data-layers-on]'); await page.waitForTimeout(+process.env.ORBIT_WAIT || 9000); } else await page.waitForTimeout(1500);
      console.log('  orbit:', await page.evaluate(() => [...document.querySelectorAll('#detail .kv > div')].map(d => d.textContent).join(' | ') + ' || rows ' + document.querySelectorAll('#detail .row').length + ' || clouds ' + [...document.querySelectorAll('#detail .tbl tr')].map(r => r.textContent).join(' / ')));
      if (action === 'debris') { await page.click('#detail .row[data-sel^="debris"], #detail .row[data-sel^="rockets"]'); await page.waitForTimeout(3000); console.log('  debris:', await page.evaluate(() => document.querySelector('#detail .explain').textContent.slice(0, 120) + ' || ' + [...document.querySelectorAll('#detail .kv > div')].map(d => d.textContent).join(' | '))); } }
    if (action === 'call') { await page.click(side + ' [data-open="orbit"]'); await page.waitForTimeout(500); await page.click('#detail .row[data-sat] >> nth=0'); await page.waitForTimeout(3000); console.log('  call ->', await page.evaluate(() => document.querySelector('#detail .big').textContent + ' || ' + [...document.querySelectorAll('#detail .kv > div')].map(d => d.textContent).join(' | '))); }
    if (action === 'iss') { await page.evaluate(() => window.__farsight.pick('stations', 0)); await page.waitForTimeout(2500); console.log('  docked:', await page.evaluate(() => (document.querySelector('#detail [data-slot="docked"]') || {}).textContent)); }
    if (action === 'listen' || action === 'scan' || action === 'sound') { await page.click(side + ' [data-open="listen"]'); await page.waitForTimeout(600);
      if (action === 'scan') { await page.click('#detail [data-act="scan"]'); await page.waitForTimeout(5000); console.log('  scan:', await page.evaluate(() => document.querySelector('#player').dataset.state + ' / ' + document.querySelector('#pl-state').textContent + ' / pressed ' + document.querySelector('#pl-scan').getAttribute('aria-pressed') + ' / ' + (document.querySelector('#detail [data-slot="there"]') || {}).textContent)); }
      if (action === 'sound') { await page.click('#detail .row[data-sel^="sounds"] >> nth=0'); await page.waitForTimeout(1500); await page.click('#radio-play'); await page.waitForTimeout(600); const a = await page.evaluate(() => document.querySelector('#player').dataset.state + ' / ' + document.querySelector('#radio-play').textContent); await page.waitForTimeout(3000);
        console.log('  sound:', a, '->', await page.evaluate(() => document.querySelector('#player').dataset.state + ' / ' + document.querySelector('#radio-play').textContent + ' / ' + document.querySelector('#pl-state').textContent)); } }
    if (action === 'co2') { await page.click(side + ' [data-open="co2"]'); await page.waitForTimeout(700); }
    if (action === 'toggle') {
      /* Layer switches worked with a real pointer, the way a visitor does. The earthquake row also holds a list (hour, day, week): a press on its
         switch must turn earthquakes off, not open the list, and choosing from the list must not flip the switch. */
      const state = k => page.evaluate(k => ({ checked: document.querySelector('#layer-' + k).checked, row: document.querySelector('[data-layer="' + k + '"]').classList.contains('off') ? 'off' : 'on', focus: (document.activeElement || {}).id || '', win: (document.querySelector('#quake-window') || {}).value }), k);
      const ok = (what, cond, got) => { console.log('  ' + (cond ? 'ok   ' : 'WRONG') + ' ' + what + (cond ? '' : ' -> ' + JSON.stringify(got))); if (!cond) errors.push(what); };
      if (name === 'phone') { await page.click('.tabs [data-tab="layers"], [data-tab="layers"]'); await page.waitForTimeout(600); }
      for (const k of ['quakes', 'fires', 'nuclear']) {
        const sw = page.locator('[data-layer="' + k + '"] .switch'); await sw.scrollIntoViewIfNeeded();
        const before = await state(k); await sw.click(); await page.waitForTimeout(500); const off = await state(k);
        ok(k + ': a press on the switch turns it ' + (before.checked ? 'off' : 'on'), off.checked === !before.checked && off.row === (before.checked ? 'off' : 'on') && off.focus !== 'quake-window', off);
        await page.locator('[data-layer="' + k + '"] .name').click(); await page.waitForTimeout(500); const back = await state(k);
        ok(k + ': a press on its name turns it back', back.checked === before.checked, back);
      }
      const q0 = await state('quakes');
      await page.selectOption('#quake-window', 'week'); await page.waitForTimeout(800); const q1 = await state('quakes');
      ok('choosing "week" changes the list and leaves the switch alone', q1.win === 'week' && q1.checked === q0.checked, q1);
      await page.locator('#quake-window').click(); await page.waitForTimeout(300); await page.keyboard.press('Escape'); const q2 = await state('quakes');
      ok('a press on the list itself does not flip the switch', q2.checked === q0.checked, q2);
      await page.selectOption('#quake-window', q0.win);
      ok('the NASA view row has no switch to mislabel', await page.evaluate(() => !document.querySelector('[data-layer="overlay"]').hasAttribute('for')), '');
      const loose = await page.evaluate(() => [...document.querySelectorAll('label.layer')].filter(l => l.querySelector('input[type=checkbox]') && l.htmlFor !== l.querySelector('input[type=checkbox]').id).map(l => l.dataset.layer));
      ok('every row with a switch is a label for that switch', loose.length === 0, loose);
      console.log(name, 'toggle errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'sky') {
      /* 1. the Sun, the Moon and the brightest stars against PyEphem's answers for fixed moments (tools/make-sky-ref.py) */
      const book = JSON.parse(fs.readFileSync(path.join(__dirname, 'sky-ref.json'), 'utf8')), ref = book.moments;
      const arc = (a, b) => { const r = Math.PI / 180, h = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 2 * Math.asin(Math.min(1, Math.sqrt(h))) / r; };
      let worst = { sun: 0, moon: 0, km: 0, lit: 0, star: 0, full: 0, dark: 0, drawn: 0 };
      const pw = {};                                     /* the planets: the worst of each over the moments */
      const seasonWorst = { min: 0, au: 0, wrong: 0 };
      for (const r of ref) {
        const s = await page.evaluate(ms => window.__farsight.sky(ms), r.at);
        if (s.n !== 8404) errors.push('sky: ' + s.n + ' stars, expected 8404');
        worst.sun = Math.max(worst.sun, arc([s.sun.lat, s.sun.lon], r.sun)); worst.moon = Math.max(worst.moon, arc([s.moon.lat, s.moon.lon], r.moon));
        worst.km = Math.max(worst.km, Math.abs(s.moon.km - r.km)); worst.lit = Math.max(worst.lit, Math.abs(s.moon.frac - r.lit));
        worst.full = Math.max(worst.full, Math.min(...r.full.map(t => Math.abs(s.full - t))) / 60000); worst.dark = Math.max(worst.dark, Math.min(...r.new.map(t => Math.abs(s.dark - t))) / 60000);
        s.stars.forEach((st, i) => { worst.star = Math.max(worst.star, arc([st.lat, st.lon], r.stars[i])); });
        if (s.season.name !== r.season.name) seasonWorst.wrong++; seasonWorst.min = Math.max(seasonWorst.min, Math.abs(s.season.at - r.season.at) / 60000); seasonWorst.au = Math.max(seasonWorst.au, Math.abs(s.season.au - r.sunAu));
        s.planets.forEach((p, i) => { const q = r.planets[i], w = pw[p.name] || (pw[p.name] = { at: 0, au: 0, sun: 0, elong: 0, mag: 0, drawn: 0, side: 0 });
          if (q.name !== p.name) errors.push('sky: planet ' + i + ' is ' + p.name + ', the reference has ' + q.name);
          w.at = Math.max(w.at, arc([p.lat, p.lon], q.at)); w.au = Math.max(w.au, Math.abs(p.au - q.au)); w.sun = Math.max(w.sun, Math.abs(p.sun - q.sun)); w.elong = Math.max(w.elong, Math.abs(p.elong - q.elong)); if (q.elong >= 12) w.mag = Math.max(w.mag, Math.abs(p.mag - q.mag));      /* brightness only while it can be seen: that is the only time the page speaks of it */
          w.drawn = Math.max(w.drawn, arc([p.drawn.lat, p.drawn.lon], [p.lat, p.lon])); if (q.elong > 2 && q.elong < 178 && p.east !== q.east) w.side++; });
        /* and what is drawn is where the numbers say: the Moon's ball, the Sun's glare */
        worst.drawn = Math.max(worst.drawn, arc([s.moonAt.lat, s.moonAt.lon], [s.moon.lat, s.moon.lon]), arc([s.sunAt.lat, s.sunAt.lon], [s.sun.lat, s.sun.lon]), Math.abs(s.moonAt.r - s.moon.km / 6378.14));
      }
      console.log('  sky against PyEphem, worst over', ref.length, 'moments: Sun', worst.sun.toFixed(3) + '°, Moon', worst.moon.toFixed(3) + '° and', Math.round(worst.km), 'km, lit', worst.lit.toFixed(4) + ', stars', worst.star.toFixed(3) + '°, next full moon', worst.full.toFixed(0), 'min, next new moon', worst.dark.toFixed(0), 'min, drawn', worst.drawn.toFixed(4));
      if (worst.sun > 0.05) errors.push('sky: the Sun is ' + worst.sun.toFixed(3) + '° out');
      if (worst.moon > 0.45 || worst.km > 1500) errors.push('sky: the Moon is ' + worst.moon.toFixed(3) + '° and ' + Math.round(worst.km) + ' km out');
      if (worst.lit > 0.01) errors.push('sky: the lit share of the Moon is ' + worst.lit.toFixed(4) + ' out');
      if (worst.star > 0.06) errors.push('sky: a star is ' + worst.star.toFixed(3) + '° out');
      if (worst.full > 90 || worst.dark > 90) errors.push('sky: next full or new moon is ' + Math.max(worst.full, worst.dark).toFixed(0) + ' minutes out');
      if (worst.drawn > 0.001) errors.push('sky: the Moon or the Sun is not drawn where the numbers say');
      console.log('  planets against PyEphem, worst over', ref.length, 'moments: ' + Object.keys(pw).map(k => k + ' ' + pw[k].at.toFixed(3) + '°, ' + pw[k].au.toFixed(4) + ' au, brightness ' + pw[k].mag.toFixed(2)).join(' | '));
      /* what is allowed: the orbits used are good to a twentieth of a degree for the three near planets and a fifth for Jupiter and Saturn; Saturn's brightness leaves out its rings */
      for (const k of Object.keys(pw)) { const w = pw[k], far = k === 'Jupiter' || k === 'Saturn';
        if (w.at > (far ? 0.3 : 0.1)) errors.push('sky: ' + k + ' is ' + w.at.toFixed(3) + '° out');
        if (w.au > (far ? 0.03 : 0.004) || w.sun > (far ? 0.03 : 0.004)) errors.push('sky: ' + k + '\'s distance is ' + Math.max(w.au, w.sun).toFixed(4) + ' au out');
        if (w.elong > (far ? 0.3 : 0.1) || w.side) errors.push('sky: ' + k + '\'s angle from the Sun is ' + w.elong.toFixed(3) + '° out' + (w.side ? ', and on the wrong side of it' : ''));
        if (w.mag > (k === 'Saturn' ? 1.3 : far || k === 'Mars' ? 0.4 : 0.8)) errors.push('sky: ' + k + '\'s brightness is ' + w.mag.toFixed(2) + ' magnitudes out');      /* a loose check: the two programs use different rules of thumb, and Saturn's here leaves out its rings */
        if (w.drawn > 0.001) errors.push('sky: ' + k + ' is not drawn where the numbers say'); }
      if (Object.keys(pw).join() !== 'Mercury,Venus,Mars,Jupiter,Saturn') errors.push('sky: the planets are ' + Object.keys(pw).join());
      console.log('  the turn of the seasons against PyEphem: ' + (seasonWorst.wrong ? seasonWorst.wrong + ' misnamed, ' : '') + 'worst ' + seasonWorst.min.toFixed(0) + ' min; the Sun\'s distance, worst ' + seasonWorst.au.toFixed(5) + ' au');
      if (seasonWorst.wrong || seasonWorst.min > 45) errors.push('sky: the next solstice or equinox is ' + (seasonWorst.wrong ? 'misnamed' : seasonWorst.min.toFixed(0) + ' minutes out'));
      if (seasonWorst.au > 0.0005) errors.push('sky: the Sun\'s distance is ' + seasonWorst.au.toFixed(5) + ' au out');
      /* station passes against PyEphem: a week over six cities. A pass that only just qualifies (barely high enough, or under a minute) may fall
         either side of the line in the two programs, so those need not match; every solid one must, to a few seconds and a fraction of a degree.
         Where a pass begins or ends at the edge of the Earth's shadow the two differ by up to 20 s: PyEphem counts the half-shadow as lit, the app does not. */
      {
        let n = 0, tops = 0, dt = 0, del = 0; const solid = p => p[3] >= 11.5 && p[1] - p[0] >= 60000, lines = [];
        for (const pl of book.places) {
          const got = (await page.evaluate(a => window.__farsight.passes(a[0], a[1], a[2], a[3], a[4], a[5]), [book.orbit[0], book.orbit[1], pl.lat, pl.lon, book.from, book.days])).map(p => [p.t0, p.t1, p.top, p.el]);
          lines.push(pl.name + ' ' + got.length + '/' + pl.passes.length);
          const pair = (a, list) => list.find(b => Math.abs(b[2] - a[2]) < 180000);
          for (const a of pl.passes) { const b = pair(a, got); if (!b) { if (solid(a)) errors.push('sky: ' + pl.name + ': a pass PyEphem finds at ' + new Date(a[0]).toISOString() + ' is missing'); continue; }
            if (process.env.PASS_DEBUG && (Math.abs(a[0] - b[0]) > 8000 || Math.abs(a[1] - b[1]) > 8000 || Math.abs(a[3] - b[3]) > 0.3)) console.log('   ', pl.name, 'ref', new Date(a[0]).toISOString(), (a[1] - a[0]) / 1000, 's top', a[3], '@', (a[2] - a[0]) / 1000, '| app start', (b[0] - a[0]) / 1000, 'end', (b[1] - a[1]) / 1000, 'top', b[3].toFixed(2), '@', (b[2] - a[0]) / 1000);
            const inside = p => p[2] - p[0] > 8000 && p[1] - p[2] > 8000;      /* the highest point is a true summit, not the moment it came out of, or went into, the Earth's shadow */
            n++; dt = Math.max(dt, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); if (inside(a) && inside(b)) { tops++; del = Math.max(del, Math.abs(a[3] - b[3])); } }
          for (const b of got) if (solid(b) && !pair(b, pl.passes)) errors.push('sky: ' + pl.name + ': a pass at ' + new Date(b[0]).toISOString() + ' that PyEphem does not find');
        }
        console.log('  station passes against PyEphem (found/expected): ' + lines.join(', ') + ' | ' + n + ' matched, worst ' + (dt / 1000).toFixed(0) + ' s; ' + tops + ' summits, worst ' + del.toFixed(2) + '°');
        if (n < 20) errors.push('sky: only ' + n + ' station passes matched'); if (dt > 25000) errors.push('sky: a station pass is ' + (dt / 1000).toFixed(0) + ' s out'); if (tops < 8) errors.push('sky: only ' + tops + ' summits compared'); if (del > 0.6) errors.push('sky: a station pass is ' + del.toFixed(2) + '° out');
      }
      /* the Earth hides whatever is behind it: with the Sun, then the brightest star, dead behind the globe, the middle of the picture stays dark */
      const through = await page.evaluate(() => [window.__farsight.behind('sun'), window.__farsight.behind('star')]);
      console.log('  brightness at the middle of the globe with the Sun behind it:', through[0], '| with Sirius behind it:', through[1]);
      if (through[0] > 90 || through[1] > 90) errors.push('sky: the ' + (through[0] > 90 ? 'Sun' : 'brightest star') + ' shines through the Earth');
      await page.waitForTimeout(2500);                                           /* the clock puts the sky back to now */
      /* 2. the Moon from the Now tab: its card opens and the camera turns until the Moon stands clear of the Earth, in the open */
      const nowTab = name === 'phone' ? '#tab-now' : '#summary';
      if (name === 'phone') await tab('now');
      await page.click(nowTab + ' [data-act="moon"]'); await page.waitForTimeout(+(process.env.SKY_WAIT || 6000));
      const seen = async label => {
        const s = await page.evaluate(() => { const s = window.__farsight.sky(); const m = s.screen.moon; s.under = m ? (document.elementFromPoint(m.x, m.y) || {}).id || (document.elementFromPoint(m.x, m.y) || {}).tagName : null; return s; });
        const m = s.screen.moon, e = s.screen.earth, gap = m && e ? Math.hypot(m.x - e.x, m.y - e.y) - s.screen.earthPx - s.screen.moonPx : null;
        console.log('  ' + label + ': Moon at', m ? Math.round(m.x) + ',' + Math.round(m.y) : 'off screen', 'of', s.screen.w + 'x' + s.screen.h, '| radius', s.screen.moonPx.toFixed(1), 'px | clear of the Earth by', gap == null ? '-' : Math.round(gap), 'px | hidden:', s.screen.hidden, '| under the pointer:', s.under);
        return { s, m, gap };
      };
      let v = await seen('brought into view');
      if (!v.m || v.s.screen.hidden) errors.push('sky: the Moon is not in view after "' + 'Bring the Moon into view' + '"');
      else {
        if (v.gap < 6) errors.push('sky: the Moon is not clear of the Earth (' + Math.round(v.gap) + ' px)');
        if (v.m.x < v.s.screen.moonPx + 8 || v.m.x > v.s.screen.w - v.s.screen.moonPx - 8 || v.m.y < v.s.screen.moonPx + 8 || v.m.y > v.s.screen.h - v.s.screen.moonPx - 8) errors.push('sky: the Moon is cut off by the edge of the screen');
        if (v.s.under !== 'gl') errors.push('sky: the Moon is behind ' + v.s.under);
      }
      const card = v.s.card || '';
      console.log('  card:', card.replace(/\s*\n\s*/g, ' | ').slice(0, 520));
      for (const want of ['The Moon', v.s.moon.name, 'Distance', 'Next full moon', 'Next new moon', 'Overhead at', 'Bring the Moon into view', 'Stand under it']) if (!card.includes(want)) errors.push('sky: the Moon card lacks "' + want + '"');
      await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-sky-moon.png` });
      /* 3. close the card, then click the Moon itself: the card comes back and the camera stays put */
      await page.click('#insp-close'); await page.waitForTimeout(600);
      if (await page.evaluate(() => !!window.__farsight.sky().card)) errors.push('sky: the Moon card did not close');
      if (v.m && !v.s.screen.hidden) {
        const before = await page.evaluate(() => window.__farsight.cam());
        await page.mouse.click(v.m.x, v.m.y); await page.waitForTimeout(1500);
        const after = await page.evaluate(() => ({ card: window.__farsight.sky().card, cam: window.__farsight.cam() }));
        if (!after.card) errors.push('sky: clicking the Moon did not open its card, but: ' + await page.evaluate(() => (document.querySelector('#detail .type') || {}).textContent || 'nothing')); else console.log('  clicking the Moon opens its card: yes');
        if (Math.abs(after.cam.dist - before.dist) > 0.05) errors.push('sky: clicking the Moon moved the camera');
      }
      /* 4. "Stand under it" turns the globe to the place the Moon is overhead */
      if (name === 'phone') await page.evaluate(() => { const b = document.querySelector('#detail [data-go="moon"]'); if (b) b.click(); }); else await page.click('#detail [data-go="moon"]');
      await page.waitForTimeout(+(process.env.SKY_WAIT || 6000));
      const under = await page.evaluate(() => ({ cam: window.__farsight.camAt(), moon: window.__farsight.sky().moon, card: !!window.__farsight.sky().card }));
      console.log('  stand under it: camera over', JSON.stringify(under.cam), 'Moon over', under.moon.lat.toFixed(1) + ',' + under.moon.lon.toFixed(1), '| card still open:', under.card);
      if (arc([under.cam.lat, under.cam.lon], [under.moon.lat, under.moon.lon]) > 3) errors.push('sky: "Stand under it" did not go to where the Moon is overhead');
      if (!under.card) errors.push('sky: "Stand under it" closed the Moon card');
      /* 5. the Moon can be found by name */
      await page.click('#insp-close').catch(() => {}); await page.fill('#search-input', 'moon'); await page.waitForTimeout(1500); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
      if (!(await page.evaluate(() => !!window.__farsight.sky().card))) errors.push('sky: searching for "moon" did not open the Moon'); else console.log('  searching for "moon" opens its card: yes');
      /* 5b. the planets: the row under Right now, one found by name and brought into the open, its card, a click on its point, and standing under it */
      {
        await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(2500);                 /* the clock has put the sky back to now */
        const now = await page.evaluate(() => window.__farsight.sky());
        const row = await page.evaluate(q => { const b = document.querySelector(q + ' [data-planet="now"]'); return b ? b.innerText.replace(/\s*\n\s*/g, ' | ') : ''; }, nowTab);
        console.log('  planets now: ' + now.planets.map(p => p.name + ' ' + Math.round(p.elong) + '° ' + (p.east ? 'east' : 'west') + ', magnitude ' + p.mag.toFixed(1) + ', dot ' + p.size.toFixed(1) + ' px').join(' | ') + '\n  the row: ' + row);
        const shown = now.planets.filter(p => p.elong >= 12);
        const turn = await page.evaluate(q => { const e = [...document.querySelectorAll(q + ' .row.unit')].find(x => /solstice|equinox/.test(x.textContent)); return e ? e.innerText.replace(/\s*\n\s*/g, ' | ') : ''; }, nowTab);
        console.log('  the season\'s row: ' + turn); if (!/(solstice|equinox) (in \d+ (days|hours)|tomorrow) \| .*(north|everywhere).* The Sun is 1[45]\d\.\d million km away/.test(turn)) errors.push('sky: the row for the turn of the seasons reads "' + turn + '"');
        if (!/Planets tonight/.test(row) || shown.some(p => !row.includes(p.name)) || now.planets.some(p => p.elong < 12 && row.includes(p.name))) errors.push('sky: the row of planets does not name exactly those on show: ' + row);
        if (now.planets.some(p => (p.elong < 6) !== (p.size === 0))) errors.push('sky: a planet in the Sun\'s glare is drawn, or one clear of it is not');
        /* the one farthest from the Sun is the surest to be in a dark part of the sky */
        const far = now.planets.slice().sort((a, b) => b.elong - a.elong)[0];
        await page.fill('#search-input', far.name.slice(0, 4).toLowerCase()); await page.waitForTimeout(1500);
        const found = await page.evaluate(() => [...document.querySelectorAll('#search-results [role="option"]')].map(b => b.innerText.replace(/\s*\n\s*/g, ': ')).slice(0, 2));
        await page.keyboard.press('Enter'); await page.waitForTimeout(+(process.env.SKY_WAIT || 6000));
        const s2 = await page.evaluate(() => window.__farsight.sky()), p2 = s2.planets.find(p => p.name === far.name), card = (s2.planetCard || '').replace(/\s*\n\s*/g, ' | ');
        console.log('  searching for "' + far.name.slice(0, 4).toLowerCase() + '": ' + found.join(' / ') + '\n  brought into view: ' + far.name + ' at ' + (p2.screen ? Math.round(p2.screen.x) + ',' + Math.round(p2.screen.y) : 'nowhere') + ' of ' + s2.screen.w + 'x' + s2.screen.h + '\n  card: ' + card.slice(0, 520));
        if (!found[0] || !found[0].startsWith(far.name)) errors.push('sky: searching for a planet does not list it first: ' + found.join(' / '));
        for (const t of [far.name, 'Brightness', 'Distance from Earth', 'away by light', 'Angle from the Sun', 'Overhead at', 'Bring it into view']) if (!card.includes(t)) errors.push('sky: the planet card lacks "' + t + '"');
        if (!/\d (million|billion) km, \d[\d.]* (minutes|hours) away by light/.test(card)) errors.push('sky: the planet card does not give a distance in km and in light\'s travel time');
        if (!p2.screen) errors.push('sky: ' + far.name + ' was not brought into view');
        else {
          const dx = p2.screen.x - s2.screen.earth.x, dy = p2.screen.y - s2.screen.earth.y, clear = Math.hypot(dx, dy) - s2.screen.earthPx;
          if (clear < 20) errors.push('sky: ' + far.name + ' is not clear of the Earth (' + clear.toFixed(0) + ' px)');
          if (name !== 'phone' && (p2.screen.x < 350 || p2.screen.x > s2.screen.w - 370)) errors.push('sky: ' + far.name + ' is behind a panel at x ' + Math.round(p2.screen.x));
          /* its name is written beside it, and a click on its point opens it */
          const label = await page.evaluate(n => [...document.querySelectorAll('#labels .lbl.planet')].filter(e => !e.hidden && +getComputedStyle(e).opacity > 0.5).map(e => e.textContent).includes(n), far.name);
          if (!label) errors.push('sky: ' + far.name + ' has no name beside it');
          await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(1500);
          const at = await page.evaluate(n => { const p = window.__farsight.sky().planets.find(x => x.name === n).screen, c = document.querySelector('#globe') || document.querySelector('canvas'), r = c.getBoundingClientRect(), e = p && document.elementFromPoint(r.left + p.x, r.top + p.y); return p && { x: r.left + p.x, y: r.top + p.y, on: e ? e.tagName + '.' + String(e.className).slice(0, 30) : '' }; }, far.name);
          if (at) await page.mouse.click(at.x, at.y); await page.waitForTimeout(1500);
          const hit = await page.evaluate(() => window.__farsight.sky().planetCard);
          if (!hit || !hit.includes(far.name)) errors.push('sky: clicking ' + far.name + '\'s point did not open it: ' + JSON.stringify(at)); else console.log('  its name is beside it, and clicking its point opens its card: yes');
          await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-sky-planet.png` });
          await page.evaluate(() => { const b = document.querySelector('#detail [data-planet="under"]'); if (b) b.click(); }); await page.waitForTimeout(4500);
          const u = await page.evaluate(() => ({ cam: window.__farsight.camAt(), p: window.__farsight.sky().planets, card: !!window.__farsight.sky().planetCard })), pu = u.p.find(p => p.name === far.name);
          if (arc([u.cam.lat, u.cam.lon], [pu.lat, pu.lon]) > 3 || !u.card) errors.push('sky: "Stand under it" did not go to where ' + far.name + ' is overhead, or closed its card'); else console.log('  stand under it: the camera is over ' + pu.lat.toFixed(1) + ', ' + pu.lon.toFixed(1) + ', where ' + far.name + ' is overhead');
        }
        await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(400);
      }
      /* 6. the Sun's glare: look from the night side, a little off the line, so it shows past the edge of the Earth */
      if (process.env.SKY_SUN !== '0') {
        const sn = v.s.sun, fit = (await page.evaluate(() => window.__farsight.cam())).fit;
        await page.evaluate(p => { window.__farsight.look(p[0], p[1]); window.__farsight.zoomTo(p[2]); }, [-sn.lat, ((sn.lon + 180 + (name === 'phone' ? 7 : 11) + 540) % 360) - 180, fit * 2.2]); await page.waitForTimeout(3000);
        await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-sky-sun.png` });
      }
    }
    if (action === 'limits') {
      /* CelesTrak must never be pestered: each list once, nothing again while a copy is fresh, and after a refusal or silence nothing at all
         until the rest is over, however often the page is reloaded. Whatever was saved keeps the satellites on the globe meanwhile. */
      const lists = () => ctLog.filter(x => x !== 'satcat');
      const again = async (label, want) => {
        const from = ctLog.length;
        await page.reload();
        try { await page.waitForFunction(() => document.querySelector('#boot-go').textContent === 'Start exploring', null, { timeout: 150000 }); } catch (e) { errors.push('limits: boot did not finish (' + label + ')'); }
        await page.evaluate(() => document.querySelector('#boot-go').click()); await page.waitForTimeout(+(process.env.LIMITS_WAIT || 9000));
        const asked = ctLog.slice(from), st = await page.evaluate(() => ({
          counts: [...document.querySelectorAll('.layer')].filter(e => /Starlink|Space debris|Spent rocket|Space stations/.test(e.querySelector('.name').textContent)).map(e => e.querySelector('.name').textContent + '=' + e.querySelector('.count').textContent).join(', '),
          hold: JSON.parse(localStorage.getItem('farsight:ct-hold') || 'null'), src: window.__farsight.src(['sats', 'junk', 'socrates']) }));
        const rest = st.hold && st.hold.v.until > Date.now() ? Math.round((st.hold.v.until - Date.now()) / 60000) + ' min (' + st.hold.v.why + ')' : 'none';
        console.log('  ' + label + ': asked CelesTrak ' + asked.length + ' time' + (asked.length === 1 ? '' : 's') + (asked.length ? ' [' + asked.join(', ') + ']' : '') + ' | resting: ' + rest + '\n      ' + st.counts + '\n      ' + st.src.join(' | '));
        if (want.asked != null && asked.length !== want.asked) errors.push('limits: ' + label + ': CelesTrak was asked ' + asked.length + ' times, expected ' + want.asked);
        if (want.max != null && asked.length > want.max) errors.push('limits: ' + label + ': CelesTrak was asked ' + asked.length + ' times, more than ' + want.max);
        if (new Set(asked).size !== asked.length) errors.push('limits: ' + label + ': a list was asked for twice');
        if (want.rest != null && (rest !== 'none') !== want.rest) errors.push('limits: ' + label + ': resting is ' + rest);
        if (want.drawn) for (const k of want.drawn) if (!new RegExp(k + '=[\\d,]*\\d|' + k + '=Live').test(st.counts)) errors.push('limits: ' + label + ': ' + k + ' is not on the globe');
        if (want.note && !st.src.join(' | ').includes(want.note)) errors.push('limits: ' + label + ': no note saying "' + want.note + '"');
        return st;
      };
      const age = hours => page.evaluate(h => new Promise(done => {
        localStorage.removeItem('farsight:ct-asked'); try { const c = JSON.parse(localStorage.getItem('farsight:calls')); if (c) { c.t -= h * 3600000; localStorage.setItem('farsight:calls', JSON.stringify(c)); } } catch (e) {}
        const rq = indexedDB.open('farsight', 1);
        rq.onsuccess = () => { const st = rq.result.transaction('kv', 'readwrite').objectStore('kv'), cur = st.openCursor(); let n = 0;
          cur.onsuccess = () => { const c = cur.result; if (!c) return done(n); if (String(c.key).startsWith('gp:')) { const v = c.value; v.t -= h * 3600000; c.update(v); n++; } c.continue(); }; };
      }), hours);
      const wipe = () => page.evaluate(() => new Promise(done => { const rq = indexedDB.open('farsight', 1); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); tx.objectStore('kv').clear(); tx.oncomplete = () => done(); }; }));
      const all = ['Starlink', 'Space debris', 'Spent rocket stages', 'Space stations'];
      const first = lists();
      console.log('  first visit: asked CelesTrak ' + first.length + ' times [' + first.join(', ') + ']');
      if (new Set(first).size !== first.length) errors.push('limits: first visit: a list was asked for twice');
      await page.waitForTimeout(1500);
      await again('reload straight away', { asked: 0, rest: false, drawn: all });
      console.log('  saved lists made 30 hours old:', await age(30)); ct.status = 403;
      await again('reload, lists stale, CelesTrak refusing (403)', { asked: 1, rest: true, drawn: all, note: 'saved' });
      await again('reload again while it rests', { asked: 0, rest: true, drawn: all });
      await again('and again', { asked: 0, rest: true, drawn: all });
      await wipe();
      await again('resting with nothing saved at all', { asked: 0, rest: true, drawn: ['Starlink', 'Space stations'], note: 'backup' });
      await page.evaluate(() => localStorage.removeItem('farsight:ct-hold')); ct.status = 0;
      await again('rest over, CelesTrak answering', { max: first.length, rest: false, drawn: all });
      await age(30); ct.silent = true;
      await again('lists stale, CelesTrak silent (shut out)', { asked: 1, rest: true, drawn: all, note: 'saved' });
      await again('reload again while it rests', { asked: 0, rest: true, drawn: all });
      ct.silent = false;
    }
    if (action === 'cinema') {
      /* keys, cinema mode, a saved picture and a copied link */
      const st = () => page.evaluate(() => { const vis = s => { const e = document.querySelector(s), c = e && getComputedStyle(e); return !!e && c.visibility !== 'hidden' && +c.opacity > 0.5 && c.display !== 'none'; };
        return { cinema: document.querySelector('#app').classList.contains('cinema'), dock: vis('#dock'), insp: vis('#inspector'), bar: vis('.viewctl'), cap: vis('#cine'), cam: window.__farsight.cam(), at: window.__farsight.camAt(), spin: window.__farsight.spinning(), toast: document.querySelector('#toast').hasAttribute('data-off') ? '' : document.querySelector('#toast').textContent,
          time: document.querySelector('#cine-time').textContent, what: document.querySelector('#cine-what').textContent, kind: (document.querySelector('#detail .type') || {}).textContent || '' }; });
      const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 1200); return st(); };
      if (name !== 'phone') { await tab('guide'); await page.evaluate(() => { const p = document.querySelector('#tab-guide'); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-guide-keys.png` });
        if ((await page.evaluate(() => document.querySelectorAll('#tab-guide .keys > div').length)) < 10) errors.push('guide: the list of keys is missing'); await tab('layers'); }
      /* a short drag on the globe: the keyboard must come away from the tab that was just pressed */
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 12, cy, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(600);
      { const had = await page.evaluate(() => { const e = document.activeElement; return e.tagName + (e.id ? '#' + e.id : '') + (e.closest('.dock, .inspector') ? ' in a panel' : '') + (e.className ? ' .' + String(e.className).split(' ')[0] : ''); }); if (name !== 'phone' && / in a panel/.test(had)) errors.push('keys: pressing the globe did not take the keyboard from the panels (' + had + ')'); else console.log('  after a press on the globe the keyboard is with:', had); }
      const a0 = await st();
      if (name === 'phone') {
        const a = await key('c'); if (a.cinema) errors.push('cinema: a phone should not go into cinema mode');
        if (!(await page.$('#tab-now [data-do="link"]'))) errors.push('cinema: the phone has no share button'); else console.log('  phone: share and picture buttons are in the Now list; cinema mode is not offered');
      } else {
        let a = await key('s'); if (a.spin === a0.spin) errors.push('keys: S did not toggle the spin'); a = await key('s');
        a = await key('ArrowRight', 2500); const moved = ((a.at.lon - a0.at.lon + 540) % 360) - 180; if (!(moved > 5)) errors.push('keys: the right arrow did not turn the globe (' + moved.toFixed(1) + '°)');
        a = await key('ArrowUp', 2500); if (!(a.at.lat > a0.at.lat + 3)) errors.push('keys: the up arrow did not tilt the globe');
        const z0 = a.cam.target; a = await key('+', 1500); if (!(a.cam.target < z0)) errors.push('keys: + did not zoom in'); a = await key('-', 1500); a = await key('o', 2500); if (!(a.cam.target > z0 * 1.5)) errors.push('keys: O did not pull back'); a = await key('r', 2500);
        if (Math.abs(a.cam.target - a.cam.fit) > 0.05) errors.push('keys: R did not reset the view');
        a = await key('m', 5000); if (!/Moon/.test(a.kind)) errors.push('keys: M did not open the Moon, but ' + a.kind); await key('Escape', 800); await key('r', 2500);
        console.log('  keys: S, arrows, +, -, O, R, M all answer');
        const fit0 = a.cam.fit;
        a = await key('c', 3500);
        console.log('  cinema on:', JSON.stringify({ cinema: a.cinema, dock: a.dock, inspector: a.insp, toolbar: a.bar, caption: a.cap, time: a.time, what: a.what, fit: [fit0, a.cam.fit], target: a.cam.target }));
        if (!a.cinema || a.dock || a.insp || a.bar || !a.cap) errors.push('cinema: the panels did not step aside');
        if (!/UTC$/.test(a.time)) errors.push('cinema: the caption has no clock');
        if (!(a.cam.fit < fit0) || Math.abs(a.cam.target - a.cam.fit) > 0.05) errors.push('cinema: the globe did not grow to fill the window');
        await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-cine-on.png` });
        await page.waitForTimeout(3200);
        if (!(await page.evaluate(() => document.querySelector('#app').classList.contains('cine-idle')))) errors.push('cinema: the buttons did not fade after the pointer went still');
        await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-cine-idle.png` });
        await page.mouse.move(cx + 40, cy + 40); await page.waitForTimeout(300);
        if (await page.evaluate(() => document.querySelector('#app').classList.contains('cine-idle'))) errors.push('cinema: moving the pointer did not bring the buttons back');
        await page.mouse.move(cx + 60, cy + 50); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-cine-ctl.png` });
        /* a picture: the download arrives, is the size of the drawing, and is not blank */
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.keyboard.press('p')]);
        if (!dl) errors.push('picture: nothing was saved'); else {
          const saved = { path: `${OUT}/shot-${name}-${mode}-picture.png` }; await dl.saveAs(saved.path);
          const buf = fs.readFileSync(saved.path), w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
          console.log('  picture:', dl.suggestedFilename(), w + 'x' + h, buf.length, 'bytes');
          if (!/^farsight-\d{8}-\d{4}utc\.png$/.test(dl.suggestedFilename())) errors.push('picture: odd file name ' + dl.suggestedFilename());
          if (w !== vp.width * (+process.env.DPR || 1) || h !== vp.height * (+process.env.DPR || 1) || buf.length < 60000) errors.push('picture: wrong size or blank');
        }
        await page.waitForTimeout(600);
        a = await key('l', 900); console.log('  link:', await page.evaluate(() => window.__farsight.link()), '| notice:', a.toast);
        if (!/copied|address bar/.test(a.toast)) errors.push('link: no notice after copying');
        if (!/#@-?\d+\.\d\d,-?\d+\.\d\d,\d+\.\d\d$/.test(await page.evaluate(() => window.__farsight.link()))) errors.push('link: odd link');
        a = await key('Escape', 2500);
        console.log('  cinema off:', JSON.stringify({ cinema: a.cinema, dock: a.dock, inspector: a.insp, toolbar: a.bar, caption: a.cap, fit: a.cam.fit }));
        if (a.cinema || !a.dock || !a.insp || !a.bar || a.cap) errors.push('cinema: the panels did not come back');
        if (Math.abs(a.cam.fit - fit0) > 0.01) errors.push('cinema: the globe did not go back to its size');
        await page.click('#view-cinema'); await page.waitForTimeout(1500); if (!(await st()).cinema) errors.push('cinema: the toolbar button did not work');
        /* rest the pointer on the buttons: they must not fade from under it, however long it stays */
        const box = await page.evaluate(() => { const r = document.querySelector('.cine-ctl [data-do="cinema"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await page.mouse.move(box.x - 40, box.y - 40); await page.mouse.move(box.x, box.y); await page.waitForTimeout(4200);
        if (await page.evaluate(() => document.querySelector('#app').classList.contains('cine-idle'))) errors.push('cinema: the buttons faded from under the pointer');
        await page.mouse.click(box.x, box.y); await page.waitForTimeout(1500); if ((await st()).cinema) errors.push('cinema: its own button did not leave it');
      }
    }
    if (action === 'linked') {
      /* arriving by a link (HASH=@lat,lon,dist,view): after the opening the globe turns to that view; read off the status bar what is under the middle of the screen */
      const want = (process.env.HASH || '').replace(/^@/, '').split(',');
      await page.waitForTimeout(+(process.env.LINK_WAIT || 9000));
      const my = name === 'phone' ? vp.height / 2 - Math.round(vp.height * 0.15) : cy;      /* on a phone the globe sits above the middle of the screen: this is its centre */
      await page.mouse.move(cx + 1, my + 1); await page.waitForTimeout(700); await page.mouse.move(cx, my); await page.waitForTimeout(1200);
      const got = await page.evaluate(() => ({ cursor: document.querySelector('#cursor').textContent, view: (document.querySelector('#overlay-pick') || {}).value, legend: (document.querySelector('#legend') || {}).hidden === false }));
      console.log('  arrived by link ' + want.join(',') + ': middle of the screen is over', got.cursor, '| NASA view:', got.view || 'none');
      const m = /([\d.]+)° ([NS]), ([\d.]+)° ([EW])/.exec(got.cursor || '');
      if (!m) errors.push('linked: could not read where the globe is looking'); else {
        const lat = +m[1] * (m[2] === 'S' ? -1 : 1), lon = +m[3] * (m[4] === 'W' ? -1 : 1);
        if (Math.abs(lat - +want[0]) > 1.5 || Math.abs(((lon - +want[1] + 540) % 360) - 180) > 1.5) errors.push('linked: looking at ' + lat + ',' + lon + ' instead of ' + want[0] + ',' + want[1]);
      }
      if ((want[3] || '') !== (got.view || '')) errors.push('linked: NASA view is ' + got.view + ', expected ' + want[3]);
      await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-linked.png` });
    }
    if (action === 'finance') {
      /* Finance mode: the launch, the maps and their figures, the exchanges, the panel, and that leaving gives everything back */
      const fin = () => page.evaluate(() => window.__farsight.fin());
      const near = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 6;
      /* the exchanges against times worked out by hand (UTC): a Monday afternoon in Europe, a Saturday, a Sunday morning, Tokyo's and Hong Kong's midday breaks */
      const want = [[0, Date.UTC(2026, 10, 30, 15, 0), 'open', 360], [4, Date.UTC(2026, 10, 30, 15, 0), 'open', 90], [26, Date.UTC(2026, 10, 30, 15, 0), 'closed', 540], [15, Date.UTC(2026, 10, 30, 15, 0), 'closed', 960],
        [0, Date.UTC(2026, 10, 28, 12, 0), 'closed', 3030], [15, Date.UTC(2026, 10, 28, 12, 0), 'closed', 1140], [15, Date.UTC(2026, 10, 29, 8, 0), 'open', 240], [14, Date.UTC(2026, 10, 29, 9, 0), 'open', 210], [0, Date.UTC(2026, 10, 29, 9, 0), 'closed', 1770],
        [26, Date.UTC(2026, 11, 1, 2, 45), 'break', 45], [21, Date.UTC(2026, 11, 1, 4, 30), 'break', 30], [26, Date.UTC(2026, 11, 1, 1, 0), 'open', 90], [17, Date.UTC(2026, 11, 1, 5, 0), 'open', 300], [4, Date.UTC(2026, 5, 15, 15, 0), 'open', 30]];
      let bad = 0;
      for (const w of want) { const g = await page.evaluate(a => window.__farsight.mk(a[0], a[1]), w); if (g.state !== w[2] || g.until !== w[3]) { bad++; errors.push('finance: ' + g.name + ' at ' + new Date(w[1]).toISOString() + ' is ' + g.state + ' for ' + g.until + ' min, expected ' + w[2] + ' ' + w[3]); } }
      console.log('  exchange hours against ' + want.length + ' hand-worked moments: ' + (bad ? bad + ' wrong' : 'all right'));
      const lands = await page.evaluate(() => [[20.6, 78.9], [46.5, 2.5], [-25, 135], [1.35, 103.82], [39, -98], [0, -30], [64, -19]].map(p => window.__farsight.land(p[0], p[1])));
      console.log('  countries at seven points:', lands.join(' '));
      if (lands.join(' ') !== 'IN FR AU SG US  IS') errors.push('finance: wrong country at a point: ' + lands.join(' '));
      const before = await fin();
      await page.mouse.click(4, 4).catch(() => {});
      if (name === 'phone') { await tab('now'); await page.evaluate(() => document.querySelector('.mode-pill [data-fin="on"]').click()); } else await page.keyboard.press('g');
      /* three pictures of the opening, taken as fast as this slow machine allows */
      for (const k of [1, 2, 3]) await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-open${k}.png` });
      await page.waitForFunction(() => { const f = window.__farsight.fin(); return f.on && !f.busy; }, null, { timeout: 30000 }).catch(() => errors.push('finance: the launch did not finish'));
      await page.waitForTimeout(3500);
      let f = await fin();
      console.log('  in Finance mode:', JSON.stringify({ view: f.view, layersOn: f.layersOn, live: f.live, open: f.open + ' of ' + f.exchanges, coins: f.coins && [Math.round(f.coins.btc), Math.round(f.coins.eth)], flat: +f.flat.toFixed(2), wipe: f.wipe }));
      console.log('  panel:', f.panel.replace(/\s*\n\s*/g, ' | ').slice(0, 900));
      console.log('  tape:', f.tape.slice(0, 200), '| legend:', f.legend.replace(/\s*\n\s*/g, ' | ').slice(0, 260));
      if (!f.on || !/finance/.test(f.cls) || f.view !== 'eco-income') errors.push('finance: the mode did not come on with the income map');
      if (f.layersOn.filter(k => !['borders', 'markets', 'lights'].includes(k)).length) errors.push('finance: other layers stayed on: ' + f.layersOn.join(' '));
      if (f.exchanges !== 29) errors.push('finance: ' + f.exchanges + ' exchanges, expected 29');
      if (f.wipe !== 2 || f.flat < 0.6) errors.push('finance: the launch left the globe mid-way (wipe ' + f.wipe + ', flat ' + f.flat + ')');
      for (const t of ['Income per person', 'Typical country', 'Middle half of countries', 'Highest', 'Lowest', 'Point at any country', 'The world economy', 'Made in a year', 'Economies growing', 'Prices and money', 'Buffers']) if (!f.left.includes(t)) errors.push('finance: the economy panel lacks "' + t + '"');
      for (const t of ['Stock exchanges:', 'Asia and the Pacific', 'Europe, Africa and the Gulf', 'The Americas', 'The next 24 hours of trading', 'regular hours']) if (!f.right.includes(t)) errors.push('finance: the markets panel lacks "' + t + '"');
      {
        /* the two panels: on a desk one either side with the ordinary summary out of the way; on a phone one sheet that turns between them */
        const seen = () => page.evaluate(() => { const v = q => { const e = document.querySelector(q), c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.5 && r.width > 50 && r.height > 50; }; return { fin: v('#fin'), fin2: v('#fin2'), insp: v('#inspector'), dock: v('#dock') }; });
        let s = await seen();
        if (name === 'phone') {
          if (!s.fin || s.fin2 || s.dock) errors.push('finance: the phone sheet does not open on the economy: ' + JSON.stringify(s));
          await page.evaluate(() => document.querySelector('#fin [data-fin-tab="mk"]').click()); await page.waitForTimeout(900); s = await seen();
          if (s.fin || !s.fin2 || (await fin()).tab !== 'mk') errors.push('finance: the phone sheet does not turn to the markets: ' + JSON.stringify(s));
          await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-markets.png` });
          await page.evaluate(() => document.querySelector('#fin2 [data-fin-tab="eco"]').click()); await page.waitForTimeout(900); s = await seen();
          if (!s.fin || s.fin2) errors.push('finance: the phone sheet does not turn back to the economy: ' + JSON.stringify(s)); else console.log('  phone: one sheet, turning between the economy and the markets');
        } else if (!s.fin || !s.fin2 || s.insp || s.dock) errors.push('finance: the panels are not one either side of the globe: ' + JSON.stringify(s)); else console.log('  panels: the economy on the left, markets and money on the right, the ordinary summary out of the way');
        /* the figures in the economy panel, worked out again here from each country's own figure */
        const st = await page.evaluate(() => { const E = window.__farsight, codes = E.lands(), vals = codes.map(c => E.eco('income', c).value).filter(v => v != null).sort((a, b) => b - a), gdp = E.held('gdp').map(c => E.eco('gdp', c).value).filter(v => v != null);      /* the world's sum takes in the few small states that have a figure and no outline on the map */
          return { n: vals.length, mid: vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2, sum: gdp.reduce((a, b) => a + b, 0), ticks: document.querySelectorAll('#fin .fin-strip rect').length, rows: document.querySelectorAll('#fin [data-fin-land]').length,
            about: (document.querySelector('#fin .fin-about') || {}).innerText || '', typical: ([...document.querySelectorAll('#fin .kv > div')].find(d => /Typical country/.test(d.textContent)) || {}).textContent || '', made: ([...document.querySelectorAll('#fin .kv > div')].find(d => /Made in a year/.test(d.textContent)) || {}).textContent || '', top: (document.querySelector('#fin [data-fin-land]') || {}).textContent || '' }; });
        console.log('  economy panel:', JSON.stringify({ countries: st.n, ticks: st.ticks, rows: st.rows, typical: st.typical, made: st.made, first: st.top }));
        if (st.ticks !== st.n || !st.about.includes(st.n + ' countries')) errors.push('finance: the strip has ' + st.ticks + ' ticks for ' + st.n + ' countries (' + st.about + ')');
        if (st.rows !== 10) errors.push('finance: ' + st.rows + ' ranked countries, expected 10');
        if (!st.typical.includes('$' + Math.round(st.mid).toLocaleString('en-US') + ' a year')) errors.push('finance: the typical country reads "' + st.typical + '", the middle figure is ' + Math.round(st.mid));
        if (!st.made.includes('$' + (st.sum / 1e12).toFixed(2) + ' trillion')) errors.push('finance: the world reads "' + st.made + '", the sum is ' + (st.sum / 1e12).toFixed(2) + ' trillion');
        /* the whole list of exchanges, and back to the next eight */
        const count = () => page.evaluate(() => document.querySelectorAll('#fin2 [data-fin-mk]').length), n0 = await count();
        await page.evaluate(() => document.querySelector('#fin2 [data-fin="all"]').click()); await page.waitForTimeout(400); const n1 = await count();
        await page.evaluate(() => document.querySelector('#fin2 [data-fin="all"]').click()); await page.waitForTimeout(400); const n2 = await count();
        if (n0 !== 8 || n1 !== 29 || n2 !== 8) errors.push('finance: the list of exchanges shows ' + [n0, n1, n2].join(', ') + ', expected 8, 29, 8'); else console.log('  exchanges: the next eight, all 29 on request, and back');
      }
      /* its music: playing after the launch, off and on again with its button */
      if (f.music !== 'finance') errors.push('finance: its music is not playing (' + (f.music || 'none') + ')'); else {
        await page.evaluate(() => document.querySelector('#fin [data-fin="sound"]').click()); await page.waitForTimeout(400); const off = (await fin()).music;
        await page.evaluate(() => document.querySelector('#fin [data-fin="sound"]').click()); await page.waitForTimeout(400); const on = (await fin()).music;
        if (off || on !== 'finance') errors.push('finance: the music button does not switch it off and on (' + off + ', ' + on + ')'); else console.log('  music: playing, and its button switches it off and on');
      }
      const mood = mode === 'offline' ? 'offline' : mode === 'backup' ? 'backup' : 'ok';
      const inr = await page.evaluate(() => [window.__farsight.eco('income', 'IN'), window.__farsight.eco('income', 'FR'), window.__farsight.eco('income', 'DE'), window.__farsight.eco('fx', 'IN'), window.__farsight.eco('fx', 'AR'), window.__farsight.eco('fx', 'FR'), window.__farsight.eco('fx', 'EC')]);
      console.log('  figures: India income ' + inr[0].say + ' (' + inr[0].year + ') | France ' + inr[1].say + ' | rupee: ' + inr[3].say + ' | peso: ' + inr[4].say + ' | euro: ' + inr[5].say + ' | Ecuador: ' + inr[6].say);
      if (mood === 'ok') {
        if (inr[0].value !== 3333 || inr[0].year !== 2026) errors.push('finance: the World Bank\'s newer figure for India was not taken');
        if (!(inr[1].value > 20000 && inr[1].value < 120000)) errors.push('finance: an impossible figure for France was believed');
        if (inr[2].year === 2026) errors.push('finance: an empty figure for Germany was taken');
        if (!f.live.income) errors.push('finance: the income map is not marked as live');
      } else if (inr[0].value === 3333) errors.push('finance: a live figure appeared with the World Bank out of reach');
      if (mood !== 'offline') {
        if (Math.abs(inr[3].value + 5) > 0.2 || Math.abs(inr[4].value + 30) > 0.5 || Math.abs(inr[5].value - 8) > 0.2 || inr[6].value !== 0) errors.push('finance: currency moves are wrong: ' + [inr[3].value, inr[4].value, inr[5].value, inr[6].value].join(' '));
        if (!f.coins || Math.abs(f.coins.btc - (mood === 'ok' ? 80000 : 79365)) > 2) errors.push('finance: bitcoin price is wrong: ' + (f.coins && f.coins.btc));
        if (!f.panel.includes('One US dollar buys') || !f.panel.includes('Bitcoin and ether') || !f.panel.includes('biggest moves') || !/USD\/EUR/.test(f.tape)) errors.push('finance: rates or coins are missing from the panel or the tape');
      } else if (f.coins || f.panel.includes('One US dollar buys')) errors.push('finance: rates shown with every service out of reach');
      /* every map: the colour at eight countries is the colour their figure calls for */
      const maps = await page.evaluate(() => [...document.querySelectorAll('#fin [data-fin-view]')].map(b => b.dataset.finView));
      if (maps.length !== 27) errors.push('finance: ' + maps.length + ' maps, expected 27');
      for (const id of maps) {
        const ring = await page.evaluate(v => { document.querySelector('[data-fin-view="' + v + '"]').click(); return window.__farsight.fin().wipe; }, id); await page.waitForTimeout(id === 'eco-fx' ? 2500 : 1500);
        await page.waitForFunction(() => window.__farsight.fin().wipe === 2, null, { timeout: 15000 }).catch(() => {});          /* six tenths of a second on a real machine; this one can take seconds to draw a frame */
        const got = await page.evaluate(() => ({ view: window.__farsight.fin().view, wipe: window.__farsight.fin().wipe, at: ['IN', 'US', 'BR', 'NG', 'AU', 'FR', 'CN', 'ZA'].map(c => window.__farsight.ecoAt(c)) }));
        /* a change of map sets a quick ring going, and the ring is put away again when it is done (the first is the map already showing; the currency map waits for its rates) */
        if (id !== maps[0] && id !== 'eco-fx' && ring !== (process.env.REDUCED ? 2 : 0)) errors.push('finance: ' + id + (process.env.REDUCED ? ' arrived with a ring, though reduced motion was asked for (' : ' arrived without its ring (') + ring + ')');          /* with reduced motion asked for there is no ring, and the map simply changes */
        if (got.wipe !== 2) errors.push('finance: ' + id + ' left the ring part-way (' + got.wipe + ')');
        if (id === 'eco-fx' && mood === 'offline') { if (got.view === id) errors.push('finance: the currency map drew with no rates'); continue; }
        const have = got.at.filter(a => a && a.want), wrong = have.filter(a => !near(a.got, a.want)).length + (have.length < 5 ? 8 : 0);        /* a country with no figure is grey, and not compared */
        if (got.view !== id || wrong) errors.push('finance: ' + id + ': ' + (got.view !== id ? 'did not come on' : wrong + ' of 8 countries have the wrong colour ' + JSON.stringify(got.at.slice(0, 2))));
      }
      console.log('  ' + maps.length + ' maps, colour at eight countries each: checked');
      if (mood !== 'offline') await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-fx.png` });
      await page.evaluate(() => document.querySelector('[data-fin-view="eco-growth"]').click()); await page.waitForTimeout(1500);
      if (name !== 'phone') {
        /* turn a known piece of land to the middle first: the globe has been turning since the page opened, and how long that took differs from run to run */
        await page.evaluate(() => { window.__farsight.spin(false); window.__farsight.look(17, 9); }); await page.waitForTimeout(1500);
        await page.mouse.move(cx + 6, cy + 4); await page.waitForTimeout(700); await page.mouse.move(cx, cy); await page.waitForTimeout(1200);
        const tip = await page.evaluate(() => { const t = document.querySelector('#tip'); return t.hasAttribute('data-off') ? '' : t.innerText; });
        console.log('  pointing at the middle of the globe:', tip.replace(/\s*\n\s*/g, ' ')); if (!/^Niger: /.test(tip.trim())) errors.push('finance: no country label under the pointer, or not Niger\'s: "' + tip + '"');
      }
      await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin.png` });
      await page.evaluate(() => { const sc = document.querySelector('#fin .fin-scroll'), h = [...sc.querySelectorAll('h3')].find(x => /world economy/.test(x.textContent)); sc.scrollTop = h ? h.offsetTop - 60 : sc.scrollHeight; }); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-lower.png` }); await page.evaluate(() => { document.querySelector('#fin .fin-scroll').scrollTop = 0; });
      if (name !== 'phone') { await page.evaluate(() => window.__farsight.ring(0.42)); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-ring.png` }); await page.evaluate(() => window.__farsight.ring(null)); }
      /* an exchange from the panel, then a country's card */
      await page.evaluate(() => document.querySelector('[data-fin-mk]').click()); await page.waitForTimeout(2500);
      const card = await page.evaluate(() => document.querySelector('#detail').innerText.replace(/\s*\n\s*/g, ' | '));
      console.log('  exchange card:', card.slice(0, 420)); for (const t of ['Stock exchange', 'Trading hours', 'Time there', 'Regular hours only']) if (!card.includes(t)) errors.push('finance: the exchange card lacks "' + t + '"');
      await page.evaluate(() => window.__farsight.place(20.6, 78.9, 'India')); await page.waitForTimeout(900);
      /* the country's sheet leads the card, read off the map held in the page: there at once, and with nothing in reach */
      const place = await page.evaluate(() => { const t = document.querySelector('#detail .insp-title'); return ((t && t.querySelector('.fin-tbl') ? t.innerText : '') || '').replace(/\s*\n\s*/g, ' | '); });
      console.log('  country sheet at the head of the card:', place.slice(0, 520)); for (const t of ['India: the economy in full', 'Income per person', 'Inflation', 'Unemployment', 'US dollars a year', ' of ']) if (!place.includes(t)) errors.push('finance: the country card lacks "' + t + '"');
      if (mood !== 'offline') { await page.waitForFunction(() => { const e = document.querySelector('#detail [data-slot="pcountry"]'); return e && /Capital/.test(e.innerText) && !e.querySelector('.skel'); }, null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(800); }      /* the rest of the country comes by way of a lookup, slower when a backup has to answer */
      {
        /* the card takes the right panel's place; a measure's name in the country's sheet shows that measure on the globe */
        const s = await page.evaluate(() => { const v = q => { const e = document.querySelector(q), c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.5; }; return { fin2: v('#fin2'), insp: v('#inspector'), rows: document.querySelectorAll('#detail .fin-tbl tbody tr').length, short: /Out of work/.test((document.querySelector('#detail [data-slot="pcountry"]') || {}).innerText || '') }; });
        if (s.short) errors.push('finance: the card repeats the short list of figures under the whole sheet');
        if (name !== 'phone' && (s.fin2 || !s.insp)) errors.push('finance: an open card does not take the right panel\'s place: ' + JSON.stringify(s));
        if (name === 'phone') { const top = await page.evaluate(() => { const r = document.querySelector('#inspector').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.6); return e ? (e.closest('#inspector') ? 'card' : (e.closest('.glass, #gl') || e).id || e.className) : 'nothing'; }); if (top !== 'card') errors.push('finance: on a phone the card lies under ' + top); else console.log('  on a phone the card lies over the Finance sheet'); }
        if (s.rows < 12) errors.push('finance: the country\'s sheet has only ' + s.rows + ' measures');
        await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-fin-card.png` });
        await page.evaluate(() => document.querySelector('#detail [data-fin-view="eco-prices"]').click()); await page.waitForTimeout(1500);
        if ((await fin()).view !== 'eco-prices') errors.push('finance: a measure in the country\'s sheet does not show on the globe'); else console.log('  country sheet: ' + s.rows + ' measures, and one picked from it shows on the globe');
        await page.evaluate(() => document.querySelector('#fin [data-fin-view="eco-growth"]').click()); await page.waitForTimeout(1200);
        /* the tape runs in the gap between the panels, clear of both */
        if (name !== 'phone') { const gap = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), t = r('#fin-tape'); return { left: Math.round(t.left - r('#fin').right), right: Math.round(r('#inspector').left - t.right), mid: Math.round((t.left + t.right) / 2 - innerWidth / 2) }; }); if (gap.left < 8 || gap.right < 8 || Math.abs(gap.mid) > 2) errors.push('finance: the tape is not in the gap between the panels: ' + JSON.stringify(gap)); else console.log('  tape: centred, ' + gap.left + ' and ' + gap.right + ' px clear of the panels'); }
      }
      await page.click('#insp-close').catch(() => {}); await page.waitForTimeout(700);
      if (name !== 'phone') { const back = await page.waitForFunction(() => { const c = getComputedStyle(document.querySelector('#fin2')); return c.visibility !== 'hidden' && +c.opacity > 0.5; }, null, { timeout: 10000 }).then(() => true, () => false); if (!back) errors.push('finance: the markets panel did not come back when the card was closed'); }
      /* a reload in the middle of the mode must still give the layers back; then leaving it does */
      if (process.env.FIN_RELOAD === '1') {
        await page.reload(); await page.waitForFunction(() => document.querySelector('#boot-go').textContent === 'Start exploring', null, { timeout: 150000 }); await page.evaluate(() => document.querySelector('#boot-go').click()); await page.waitForTimeout(4000);
        f = await fin(); if (f.on || f.layersOn.join() !== before.layersOn.join()) errors.push('finance: after a reload the layers are ' + f.layersOn.join(' ')); else console.log('  reload in the middle of Finance mode: the layers came back');
      } else {
        if (name === 'phone') await page.evaluate(() => document.querySelector('#fin [data-fin="off"]').click()); else await page.keyboard.press('Escape');
        await page.waitForFunction(() => { const f = window.__farsight.fin(); return !f.on && !f.busy; }, null, { timeout: 15000 }).catch(() => errors.push('finance: the leaving did not finish')); await page.waitForTimeout(2500); f = await fin();
        console.log('  after leaving:', JSON.stringify({ on: f.on, cls: f.cls, view: f.want, same: f.layersOn.join() === before.layersOn.join(), flat: +f.flat.toFixed(2) }));
        if (f.on || /finance/.test(f.cls) || f.layersOn.join() !== before.layersOn.join() || f.want !== before.want) errors.push('finance: leaving did not put everything back: ' + f.layersOn.join(' '));
        if (f.music) errors.push('finance: its music played on after leaving');
      }
    }
    if (action === 'trend') {
      /* over the years: with a country map on, a country's card draws that measure year by year, follows the map, reads out any year, and says so when the World Bank is silent */
      const T = () => page.evaluate(() => window.__farsight.trend()), setView = v => page.evaluate(v => { const p = document.querySelector('#overlay-pick'); p.value = v; p.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      await page.evaluate(() => window.__farsight.spin(false));
      await page.evaluate(() => window.__farsight.place(22.5, 79, 'India')); await page.waitForTimeout(3500);
      let t = await T();
      console.log('  no map on:', JSON.stringify(t));
      if (mode === 'ok' && (!t || !t.hidden)) errors.push('trend: shown with no country map on, or the card has no place for it');
      await setView('wb-life'); await page.waitForTimeout(3500); t = await T();
      console.log('  life expectancy:', JSON.stringify(t));
      if (mode === 'ok') {
        if (!t || t.hidden || t.fig !== 'life' || t.cc !== 'IN') errors.push('trend: not shown for India with the life expectancy map on');
        else {
          if (!/^Life expectancy in India/.test(t.text) || !/the newest on record/.test(t.text) || !/Highest .* in \d{4}, lowest .* in 1995/.test(t.text) || !/World Bank figures\.$/.test(t.text)) errors.push('trend: reads: ' + t.text);
          if (t.years < 20 || t.years > 40) errors.push('trend: ' + t.years + ' years drawn');           /* 1995 to the newest, less the empty year; the impossible figure and 1985 left out */
          const box = await page.evaluate(() => { const p = document.querySelector('#detail .trend-plot'); p.scrollIntoView({ block: 'center' }); const b = p.getBoundingClientRect(), d = document.querySelector('#detail .trend-dot').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, dot: [Math.round(d.left - b.left), Math.round(d.top - b.top)], line: document.querySelector('#detail .trend-line').getAttribute('d').length }; });
          console.log('  plot:', JSON.stringify(box));
          if (box.w < 150 || box.h < 60 || box.line < 100) errors.push('trend: the plot is ' + Math.round(box.w) + ' by ' + Math.round(box.h));
          await page.screenshot({ path: `${OUT}/shot-${name}-trend-life.png` });
          await page.mouse.move(box.x + box.w * 0.25, box.y + box.h / 2); await page.waitForTimeout(400);
          const mid = await T(); console.log('  pointer a quarter of the way along:', mid.at, '|', mid.text.slice(0, 60));
          if (!(mid.at > 1996 && mid.at < t.at - 5) || /newest/.test(mid.text)) errors.push('trend: the pointer picked ' + mid.at);
          await page.screenshot({ path: `${OUT}/shot-${name}-trend-hover.png` });
          await page.mouse.move(box.x + box.w / 2, box.y - 60); await page.waitForTimeout(400);
          const back = await T(); if (back.at !== t.at) errors.push('trend: leaving the plot left the marker on ' + back.at);
          await page.focus('#detail .trend-plot'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200);
          const key = await T(); console.log('  two presses of the left arrow:', key.at, '| spoken:', await page.evaluate(() => document.querySelector('#detail .trend-plot').getAttribute('aria-valuetext')));
          if (key.at !== t.at - 2) errors.push('trend: the arrow keys landed on ' + key.at);
          await page.keyboard.press('Home'); if ((await T()).at !== 1995) errors.push('trend: Home did not go to the first year');
        }
        await setView('eco-growth'); await page.waitForTimeout(3000); t = await T();
        console.log('  growth:', JSON.stringify(t));
        if (!t || t.hidden || t.fig !== 'growth' || !/^Economic growth in India/.test(t.text)) errors.push('trend: did not follow the map to economic growth');
        await setView('eco-fx'); await page.waitForTimeout(2500); t = await T();
        if (!t || !t.hidden) errors.push('trend: shown for the currency map, which the World Bank has no series for');
        await setView('rain'); await page.waitForTimeout(1500); t = await T();
        if (!t || !t.hidden) errors.push('trend: shown under a NASA view');
        /* in Finance mode the card leads with the country's sheet, and the line sits above it */
        await setView(''); await page.evaluate(() => document.querySelector('[data-fin="on"]').click()); await page.waitForTimeout(9000);
        await page.evaluate(() => window.__farsight.place(-10, -52, 'Brazil')); await page.waitForTimeout(3500); t = await T();
        console.log('  Finance mode, Brazil:', JSON.stringify(t));
        if (!t || t.hidden || t.cc !== 'BR' || !t.years) errors.push('trend: not shown in Finance mode');
        await page.evaluate(() => { const b = document.querySelector('#detail [data-fin-view="eco-military"]'); if (b) b.click(); }); await page.waitForTimeout(3000); t = await T();
        console.log('  after picking military spending from the sheet:', t && t.text.slice(0, 70));
        if (!t || t.fig !== 'military' || !/^Military spending in Brazil/.test(t.text)) errors.push('trend: did not follow a measure picked from the sheet');
        await page.screenshot({ path: `${OUT}/shot-${name}-trend-finance.png` });
      } else {
        /* nothing answers: the country is still known in Finance mode, from the map held in the page, and its card says why there is no line */
        await page.evaluate(() => document.querySelector('[data-fin="on"]').click()); await page.waitForTimeout(9000);
        await page.evaluate(() => window.__farsight.place(-10, -52, 'Brazil')); await page.waitForTimeout(8000); t = await T();
        console.log('  Finance mode, Brazil, no answer:', JSON.stringify(t));
        if (!t || t.hidden || !/^Income per person in Brazil, year by year ?The World Bank did not answer/.test(t.text)) errors.push('trend: with no answer the card says: ' + (t && t.text));
        await page.screenshot({ path: `${OUT}/shot-${name}-trend-silent.png` });
      }
      console.log(name, mode, 'trend errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'airports') {
      /* the airports: off to begin with, unpacked when switched on, findable by name, town and code, clickable, and gone again when switched off */
      const card = () => page.evaluate(() => { const d = document.querySelector('#detail'); return (d.querySelector('.big') || {}).textContent + ' || ' + (d.querySelector('.big + p') || {}).textContent + ' || ' + [...d.querySelectorAll('.kv > div')].map(x => x.textContent).join(' | ') + ' || ' + ((d.querySelector('.explain') || {}).textContent || '').length + ' letters of explanation || ' + [...d.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(h => /ourairports/.test(h)).join(' '); });
      const n0 = await page.evaluate(() => window.__farsight.airports());
      if (n0 !== 0) errors.push('airports: unpacked before the layer was switched on (' + n0 + ')');
      await page.evaluate(() => window.__farsight.spin(false));
      if (name === 'phone') await page.click('[data-tab="layers"]').catch(() => {});
      await page.evaluate(() => document.querySelector('#layer-airports').click()); await page.waitForTimeout(3000);
      const n1 = await page.evaluate(() => window.__farsight.airports()), shown = await page.evaluate(() => (document.querySelector('#count-airports') || {}).textContent);
      console.log('  switched on:', n1, 'airports | count shown:', shown);
      if (n1 < 1000 || shown !== n1.toLocaleString()) errors.push('airports: ' + n1 + ' unpacked, the list says ' + shown);
      await page.evaluate(() => window.__farsight.look(24, 62)); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/shot-${name}-airports-map.png` });
      for (const [title, want] of [['Indira Gandhi International Airport', /New Delhi, India \|\| Ticket codeDEL \| Pilots’ codeVIDP \| Runways4, the longest 4,430 m \| Height237 m above sea level .*ourairports\.com\/airports\/VIDP\/$/],
        ['El Dorado International Airport', /Bogota, Colombia .*BOG .*2,548 m above sea level/], ['Amsterdam Airport Schiphol', /Amsterdam, Netherlands .*AMS .*Height3 m below sea level/]]) {
        const ok = await page.evaluate(t => window.__farsight.find('airports', t), title); await page.waitForTimeout(1200);
        const c = ok ? await card() : '';
        console.log('  ' + (ok ? c : 'NOT FOUND: ' + title));
        if (!ok) errors.push('airports: not found: ' + title); else if (!want.test(c)) errors.push('airports: the card for ' + title + ' reads: ' + c);
        if (title.startsWith('Indira')) await page.screenshot({ path: `${OUT}/shot-${name}-airports-card.png` });
      }
      const box = await page.$('#search-input, #search input, input[type="search"]');
      if (!box) errors.push('airports: no search box'); else for (const [q, first] of [['DEL', 'Indira Gandhi International Airport'], ['heathrow', 'London Heathrow Airport'], ['nairobi', 'Jomo Kenyatta International Airport']]) {
        await box.click(); await box.fill(''); await box.type(q, { delay: 30 }); await page.waitForTimeout(1800);
        const rows = await page.evaluate(() => [...document.querySelectorAll('#search-results .row, .results .row, [role="option"]')].slice(0, 8).map(r => r.textContent.trim().replace(/\s+/g, ' ').slice(0, 90)));
        console.log('  search "' + q + '":', rows.join(' ; '));
        if (!rows.some(r => r.includes(first))) errors.push('airports: searching "' + q + '" did not offer ' + first);
        if (q === 'DEL') await page.screenshot({ path: `${OUT}/shot-${name}-airports-search.png` });
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      }
      await page.evaluate(t => window.__farsight.find('airports', t), 'London Heathrow Airport'); await page.waitForTimeout(800);
      await page.evaluate(() => document.querySelector('#layer-airports').click()); await page.waitForTimeout(1500);
      const open = await page.evaluate(() => !!document.querySelector('#detail .big'));
      console.log('  switched off: selected card still open:', open);
      if (open) errors.push('airports: the card stayed open after the layer was switched off');
      console.log(name, 'airports errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'energy') {
      /* power stations, LNG terminals and gas pipelines: off to begin with, unpacked when switched on, findable, clickable, and gone again when switched off */
      const info = () => page.evaluate(() => window.__farsight.energy()), card = () => page.evaluate(() => { const d = document.querySelector('#detail'); return (d.querySelector('.big') || {}).textContent + ' || ' + (d.querySelector('.big + p') || {}).textContent + ' || ' + [...d.querySelectorAll('.kv > div')].map(x => x.textContent).join(' | ') + ' || ' + [...d.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(h => /gem\.wiki/.test(h)).join(' '); });
      console.log('  at first:', JSON.stringify(await info()));
      await page.evaluate(() => window.__farsight.spin(false));
      if (name === 'phone') await page.click('[data-tab="layers"]').catch(() => {});
      for (const k of ['coal', 'gas', 'hydro', 'solar', 'wind', 'lng', 'pipes']) await page.evaluate(k => document.querySelector('#layer-' + k).click(), k);
      await page.waitForTimeout(4000);
      console.log('  all on:  ', JSON.stringify(await info()), '| counts shown:', await page.evaluate(() => ['coal', 'gas', 'hydro', 'solar', 'wind', 'lng', 'pipes'].map(k => (document.querySelector('#count-' + k) || {}).textContent).join(' ')));
      await page.evaluate(() => window.__farsight.look(30, 105)); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/shot-${name}-energy-asia.png` });
      for (const [layer, title] of [['hydro', 'Three Gorges Dam hydroelectric plant'], ['coal', 'Taichung power station'], ['wind', 'Hornsea wind farm'], ['solar', 'Bhadla III Solar Park'], ['gas', 'Surgut GRES-2 power station'], ['lng', 'Sabine Pass LNG Terminal'], ['pipe', 'Nord Stream Gas Pipeline']]) {
        const ok = await page.evaluate(v => window.__farsight.find(v[0], v[1]), [layer, title]); await page.waitForTimeout(1200);
        console.log('  ' + layer.padEnd(5), ok ? await card() : 'NOT FOUND: ' + title);
        if (!ok) errors.push('not found: ' + title);
        if (layer === 'hydro' || layer === 'pipe') await page.screenshot({ path: `${OUT}/shot-${name}-energy-${layer}.png` });
      }
      /* a pipeline is found under the pointer along its drawn route, and not far from it */
      const mid = await page.evaluate(() => { const it = window.__farsight.pipeMid('Yamal-Europe Gas Pipeline'); return it; });
      if (mid) console.log('  under the pointer on the Yamal-Europe route:', await page.evaluate(m => window.__farsight.lineAt(m[0], m[1], 6), mid), '| 3 degrees north of it:', await page.evaluate(m => window.__farsight.lineAt(m[0] + 3, m[1], 6), mid));
      else errors.push('no Yamal-Europe pipeline');
      const box = await page.$('#search-input, #search input, input[type="search"]');
      if (box) { await box.click(); await box.type('nord stream', { delay: 30 }); await page.waitForTimeout(1800); console.log('  search "nord stream":', await page.evaluate(() => [...document.querySelectorAll('#search-results .row, .results .row, [role="option"]')].slice(0, 6).map(r => r.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)).join(' ; '))); await page.screenshot({ path: `${OUT}/shot-${name}-energy-search.png` }); await page.keyboard.press('Escape'); }
      for (const k of ['coal', 'gas', 'hydro', 'solar', 'wind', 'lng', 'pipes']) await page.evaluate(k => document.querySelector('#layer-' + k).click(), k);
      await page.waitForTimeout(1500);
      console.log('  all off: ', JSON.stringify(await info()), '| selected card still open:', await page.evaluate(() => !!document.querySelector('#detail .big')));
      console.log(name, 'energy errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'views') {
      /* every NASA view in turn: does it load, from which layers and days, with how many requests, and what does the legend say */
      const settled = () => page.waitForFunction(() => { const o = window.__farsight.over(); return o.want && (o.id === o.want || o.failed); }, null, { timeout: 120000 }).catch(() => errors.push('a view never settled'));
      const ids = (process.env.VIEW ? process.env.VIEW.split(',') : await page.evaluate(() => window.__farsight.views()));
      await page.evaluate(() => window.__farsight.spin(false));
      if (process.env.LOOK) await page.evaluate(v => window.__farsight.look(+v[0], +v[1]), process.env.LOOK.split(','));
      for (const id of ids) {
        gibsLog.length = 0; const t0 = Date.now();
        await pickView(page, id); await settled(); await page.waitForTimeout(1800);
        const o = await page.evaluate(() => window.__farsight.over()), full = gibsLog.filter(r => r.w > 64), thumbs = gibsLog.length - full.length;
        console.log('  ' + id.padEnd(6), o.failed ? 'FAILED (' + o.failed + ')' : 'on', '| ' + ((Date.now() - t0 - 1800) / 1000).toFixed(1) + ' s | pictures ' + full.length + (thumbs ? ' + ' + thumbs + ' thumbnails' : '') + ' | ' + (o.canvas ? 'combined' : 'as sent') +
          ' | days ' + (o.days.join(' ') || '(newest)') + '\n         from ' + o.drawn.map(d => d.layers + (d.days.filter(Boolean).length ? ' x' + d.days.length : '')).join(' + ') + '\n         legend: ' + (await page.evaluate(() => { const l = document.querySelector('#legend'); return l.querySelector('b').textContent.trim() + ' / ' + l.querySelector('small').textContent + ' / scale ' + (l.querySelector('.lg-bar') ? 'bar ' + [...l.querySelectorAll('.lg-bar em')].map(e => e.textContent).join('..') : l.querySelector('.lg-keys') ? 'keys ' + l.querySelectorAll('.lg-keys em').length : 'none'); })));
        await page.screenshot({ path: `${OUT}/shot-${name}-view-${id}.png` });
        /* End to end: at a few places, is the colour on the globe the colour NASA sent, after the page's recolouring, mixed in the way the shader
           says it mixes (seven-eighths of the picture, dimmed on the night side)? The stand-in knows what it sent, so the answer can be worked out. */
        if (!o.failed && !GIBS.grid && SPOTS[id]) {
          let bad = [];
          /* a second and a third look, after longer pauses, if the first finds fault: on a slow or busy machine the view can still be fading in when it is first read */
          for (let look = 0; look < 3; look++) { bad = []; if (look) await page.waitForTimeout(look * 2500);
          for (const [what, lat, lon] of SPOTS[id]) {
            const raw = gibs.shown(o.drawn, lon, lat, GIBS), on = (await page.evaluate(v => window.__farsight.probe([v], false), [lat, lon]))[0], off = (await page.evaluate(v => window.__farsight.probe([v], true), [lat, lon]))[0];
            if (!on || !off) { bad.push(what + ': not in view'); continue; }
            const t = raw ? await page.evaluate(v => window.__farsight.tone(v[0], v[1]), [id, raw]) : [0, 0, 0, 0], a = t[3] / 255 * 0.88, c = t.indexOf(Math.max(t[0], t[1], t[2]));
            if (a < 0.02) { if (Math.max(...on.map((v, i) => Math.abs(v - off[i]))) > 3) bad.push(what + ': should be clear, drawn ' + on + ' over ' + off); continue; }
            const K = (on[c] - off[c] * (1 - a)) / (a * t[c]), want = [0, 1, 2].map(i => off[i] * (1 - a) + a * K * t[i]), miss = Math.max(...want.map((v, i) => Math.abs(v - on[i])));
            /* light runs from 0.6 at night to 0.95 by day; on the night side the picture is so dark that rounding to whole shades costs a few of them, hence the slack */
            /* the photograph is the one view sent as JPEG and stacked from three days: at the edge of a day's passes two days' colours blend, so it gets more room */
            /* every view gets twelve shades: a spot at the very peak of a plume changes colour within one dot of the picture, and the globe's smoothing between dots can move it by ten. A wrong recolouring is out by thirty or more */
            if (!(K > 0.54 && K < 0.99) || miss > (id === 'true' ? 14 : 12)) bad.push(what + ': sent ' + raw.slice(0, 3).map(Math.round) + ', recoloured ' + t.map(Math.round) + ', drawn ' + on + ' over ' + off + ', light ' + K.toFixed(2) + ', off by ' + miss.toFixed(0));
          }
          if (!bad.length) break; }
          console.log('         colour check at ' + SPOTS[id].length + ' places: ' + (bad.length ? 'WRONG\n           ' + bad.join('\n           ') : 'right'));
          if (id === 'true') {
            /* the photograph ends at 62 degrees north in the stand-in. Beyond that the page must lay nothing over the globe, and the picture must fade out as it gets there, not stop dead */
            const lats = [85, 74, 63, 62, 61, 60.4, 59.8, 59.2, 58.6, 58, 55, 40], al = await page.evaluate(v => v.map(lat => (window.__farsight.overPx(lat, 78) || [0, 0, 0, -1])[3]), lats);
            const clear = al.slice(0, 4).every(v => v === 0), full = al.slice(-2).every(v => v >= 250), down = al.every((v, i) => !i || v >= al[i - 1] - 2), soft = al.filter(v => v > 12 && v < 243).length;
            console.log('         opacity going south from the pole: ' + lats.map((l, i) => l + '° ' + al[i]).join(', '));
            if (!clear || !full || !down || soft < 2) errors.push('true colour: ' + (!clear ? 'something is drawn where there is no picture' : !full ? 'the picture is not solid where it should be' : !down ? 'the edge does not fade evenly' : 'the edge stops dead instead of fading'));
          }
          if (bad.length) errors.push('colours wrong in ' + id);
        }
      }
      console.log(name, 'views errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'fine') {
      /* the sharper window: zoom in on a place in steps and watch a window of the right size arrive, line up and fade in */
      const id = process.env.VIEW || 'chl', at = (process.env.LOOK || '12,-28').split(',').map(Number);
      await page.evaluate(() => window.__farsight.spin(false));
      await pickView(page, id);
      await page.waitForFunction(() => { const o = window.__farsight.over(); return o.id === o.want || o.failed; }, null, { timeout: 120000 }).catch(() => errors.push('the view never settled'));
      await page.evaluate(v => window.__farsight.look(v[0], v[1]), at);
      for (const d of (process.env.DIST || '2.6,1.9,1.5,1.3,1.18,1.13,2.2,5').split(',').map(Number)) {
        gibsLog.length = 0;
        await page.evaluate(d => window.__farsight.zoomTo(d), d);
        await page.waitForTimeout(+process.env.FINE_WAIT || 9000);
        const o = await page.evaluate(() => window.__farsight.over());
        console.log('  dist ' + String(d).padEnd(5), '| window', o.box ? o.box.join(',') + ' (' + (o.box[2] - o.box[0]) + '° wide)' : 'none', '| shown', o.fineOn, '| asked', gibsLog.length ? gibsLog.map(r => r.box + (r.time ? ' ' + r.time.slice(5) : '')).join(' ; ') : 'nothing', '| legend:', await page.evaluate(() => document.querySelector('#legend small').textContent));
        await page.screenshot({ path: `${OUT}/shot-${name}-fine-${id}-${d}.png` });
        /* With GIBS_GRID=1 the stand-in rules a line along every 15th meridian and parallel. Where on the globe does the page draw them?
           Each is searched for across two degrees; the answer should be the line's own longitude or latitude to within one dot of the picture. */
        if (GIBS.grid) {
          const box = o.box || [-180, -90, 180, 90], dot = (box[2] - box[0]) / 2048, mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], out = [];
          const lon15 = Math.round(at[1] / 15) * 15, lat15 = Math.round(at[0] / 15) * 15, offLine = v => v + (Math.abs(v - Math.round(v / 15) * 15) < 1.5 ? 2.5 : 0);
          for (const [axis, line, other, lo, hi] of [['meridian', lon15, offLine(at[0]), box[0], box[2]], ['parallel', lat15, offLine(at[1]), box[1], box[3]]]) {
            if (line - 1 < lo || line + 1 > hi) continue;
            let best = -1e9, where = null, seen = 0; const all = [];
            const vs = Array.from({ length: 201 }, (_, k) => line + (k - 100) * 0.01), cs = await page.evaluate(q => window.__farsight.probe(q, false), vs.map(v => (axis === 'meridian' ? [other, v] : [v, other])));
            for (let k = 0; k < vs.length; k++) {
              const v = vs[k], c = cs[k];
              if (!c) continue; seen++;
              const score = c[0] + c[2] - 2 * c[1]; all.push(score); if (score > best + 0.5) { best = score; where = [v, v]; } else if (Math.abs(score - best) <= 0.5 && where) where[1] = v;
            }
            if (seen < 150) { out.push(axis + ' ' + line + '° is off the screen here'); continue; }
            const usual = all.slice().sort((p, q) => p - q)[all.length >> 1];          /* a thin line is half blended into the ground beside it, so it is judged against that ground */
            if (best - usual < 80) { out.push(axis + ' ' + line + '° NOT DRAWN (stands out by ' + (best - usual) + ' over ' + seen + ' samples)'); errors.push('no ' + axis + ' at ' + line + '° at distance ' + d); continue; }
            const found = (where[0] + where[1]) / 2, err = Math.abs(found - line);
            out.push(axis + ' ' + line + '° drawn at ' + found.toFixed(3) + '° (off by ' + (err / dot).toFixed(2) + ' dots of ' + (dot * 111).toFixed(1) + ' km)');
            if (!(err <= dot * 1.01)) errors.push('the ' + axis + ' at ' + line + '° is drawn ' + (err / dot).toFixed(2) + ' dots away at distance ' + d);
          }
          console.log('         lines: ' + (out.join(' | ') || 'none inside this window'));
        }
      }
      console.log(name, 'fine errors:', errors.length ? errors.join('\n') : 'none'); await page.close(); continue;
    }
    if (action === 'overlay') { await page.selectOption('#overlay-pick', 'sst'); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/shot-${name}-${mode}-overlay-loading.png` }); await page.waitForTimeout(4000); console.log('  legend:', await page.evaluate(() => document.querySelector('#legend').textContent.slice(0, 90))); }
    if (action === 'cam' || action === 'train' || action === 'cables') { const k = action === 'cam' ? 'cams' : action === 'train' ? 'trains' : 'cables'; await page.evaluate(k => document.querySelector('#layer-' + k).click(), k); await page.waitForTimeout(5000);
      if (action !== 'cables') { await page.evaluate(k => window.__farsight.pick(k, k === 'cams' ? 400 : 90), k); await page.waitForTimeout(3000); console.log('  ' + action + ':', await page.evaluate(() => document.querySelector('#detail .big').textContent + ' || ' + [...document.querySelectorAll('#detail .kv > div')].map(d => d.textContent).join(' | '))); } }
    if (action === 'tourprof') {
      /* the start of a tour on a pretend 60 Hz clock (how the ground moves across the screen, frame by frame), and how long the start itself takes */
      const gl = async tag => console.log('  gl', tag, JSON.stringify(await page.evaluate(() => window.__tour.gl())));
      await gl('before any tour');
      for (const stall of [0, 100]) {
        console.log('  entry sim, one frame ' + stall + ' ms late', JSON.stringify(await page.evaluate(st => window.__tour.entry(60, st, 3), stall), null, 1).replace(/\n\s*/g, ' '));
        await page.evaluate(() => window.__tour.stop()); await page.waitForFunction(() => !window.__tour.state().on, null, { timeout: 30000 }); await page.waitForTimeout(2500);
      }
      for (let run = 0; run < 3; run++) {
        const ms = await page.evaluate(() => { const t0 = performance.now(); window.__tour.start(); return +(performance.now() - t0).toFixed(1); });
        await page.waitForTimeout(2500); await gl('run ' + run + ' after start');
        console.log('  tour start', run, 'took', ms, 'ms | music', await page.evaluate(() => window.__tour.musicOn()));
        await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.__tour.state().on, null, { timeout: 30000 }); await page.waitForTimeout(2500);
      }
    }
    if (action === 'tourwarm') {
      /* is the sound engine made ready ahead of the press, and how long do the press and the click each hold the page up? */
      const warm = async tag => console.log('  ' + tag + ':', JSON.stringify(await page.evaluate(() => window.__tour.warm())));
      const watch = () => page.evaluate(() => { window.__ev = []; if (!window.__evo) { window.__evo = new PerformanceObserver(l => l.getEntries().forEach(e => window.__ev.push(e.name + ' ' + (e.processingEnd - e.processingStart).toFixed(1)))); window.__evo.observe({ type: 'event', durationThreshold: 16, buffered: false }); } });
      const events = async tag => console.log('  ' + tag + ' handlers (ms):', (await page.evaluate(() => window.__ev.filter(x => /^(pointerdown|mousedown|pointerup|mouseup|click|keydown)/.test(x)).join(' | '))) || 'none slower than 16 ms');
      await page.waitForTimeout(3500); await warm('before any click'); await page.waitForTimeout(+process.env.WARM_WAIT || 5000); await warm('a few seconds later, still no click');
      if (process.env.WARM_IDLE) {
        await page.mouse.click(260, 22); await warm('just after a click on the name');
        await page.waitForTimeout(+process.env.WARM_IDLE); await warm('after ' + process.env.WARM_IDLE + ' ms of quiet');
      }
      for (let run = 0; run < (process.env.WARM_RUNS ? +process.env.WARM_RUNS : 3); run++) {
        await watch();
        if (process.env.WARM_KEY) await page.keyboard.press('t'); else { const bx = await page.locator(name === 'phone' ? '.tour-pill' : '#dock-tour').boundingBox(); await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.mouse.down(); await warm('run ' + run + ', pressed, not yet released'); await page.waitForTimeout(90); await page.mouse.up(); }
        await page.waitForTimeout(2500); await events('run ' + run); await warm('run ' + run + ' touring=' + await page.evaluate(() => window.__tour.state().on) + ' music=' + await page.evaluate(() => window.__tour.musicOn()));
        await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.__tour.state().on, null, { timeout: 30000 }); await page.waitForTimeout(run === 1 ? 300 : 6000);      /* the third tour begins as soon as the second has let go, while its echo is still ringing out */
      }
      await page.waitForTimeout(11000); await warm('eleven seconds after the last tour');
      if (process.env.WARM_CANCEL && name !== 'phone') { const bx = await page.locator('#dock-tour').boundingBox(); await page.mouse.move(bx.x + 14, bx.y + 14); await warm('before the cancelled press'); await page.mouse.down(); await warm('pressed'); await page.mouse.move(bx.x + 14, bx.y - 200); await page.mouse.up(); await warm('let go elsewhere, touring=' + await page.evaluate(() => window.__tour.state().on)); await page.waitForTimeout(5500); await warm('five seconds on'); }
    }
    if (action === 'musictest') {
      for (let n = 0; n < (process.env.PAGE ? 0 : 3); n++) {
        console.log('   two tours on one echo ', (await page.evaluate(() => window.__tour.musicShare())).perSecondDb);
        console.log('   the second tour alone ', (await page.evaluate(() => window.__tour.musicShare(true))).perSecondDb);
      }
      for (let n = 0; n < 3; n++) console.log('   probe', JSON.stringify(await page.evaluate(() => window.__tour.musicProbe(60))));
    }
    if (action === 'tourcpu') {
      /* what the page's own code does in the first seconds of a tour, by function, leaving out the drawing itself (which this machine does in software) */
      await page.waitForTimeout(3000);
      const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      for (let run = 0; run < 2; run++) {
        await cdp.send('Profiler.start'); await page.click('#dock-tour'); await page.waitForTimeout(+process.env.CPU_MS || 4000);
        const { profile } = await cdp.send('Profiler.stop'), byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
        const self = new Map(), under = new Map(); let total = 0, frames = 0;
        const chain = id => { const out = []; for (let x = id; x != null; x = parent.get(x)) out.push(byId.get(x).callFrame.functionName || '(anon)'); return out; };
        profile.samples.forEach((id, k) => {
          const d = profile.timeDeltas[k] / 1000, f = byId.get(id).callFrame, name = f.functionName || '(anon)', ch = chain(id);
          if (name === '(idle)' || name === '(program)' || name === '(garbage collector)' && false) return;
          if (ch.includes('render') && f.url === '') return;      /* native graphics calls made while drawing */
          total += d; self.set(name + ':' + f.lineNumber, (self.get(name + ':' + f.lineNumber) || 0) + d);
          const top = ch.find(n => ['paintCaption', 'paintTelemetry', 'startTour', 'placeLabels', 'tourMarks', 'stepTour', 'render', 'stepSatLayer', 'updateStations', 'musicFill', 'tickFade', 'stepIntro'].includes(n)) || 'other'; under.set(top, (under.get(top) || 0) + d);
        });
        console.log('  run ' + run + ': page code ' + total.toFixed(0) + ' ms in ' + (+process.env.CPU_MS || 4000) + ' ms | by part: ' + [...under].sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(0)).join(', '));
        console.log('     heaviest: ' + [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ' ' + v.toFixed(1)).join(' | '));
        await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.__tour.state().on, null, { timeout: 30000 }); await page.waitForTimeout(3000);
      }
    }
    if (action === 'south') {
      /* the far south, where the land dots are the last to land in the opening: are they all sitting on the globe? */
      await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/shot-${name}-south-wide.png` });
      await page.evaluate(() => { document.querySelector('#view-spin').getAttribute('aria-pressed') === 'true' && document.querySelector('#view-spin').click(); });
      for (const [lat, lon, wheel, tag] of [[-52, 150, -900, 'australia'], [-80, 20, -500, 'pole'], [-20, -60, 0, 'america']]) {
        await page.evaluate(([la, lo]) => window.__farsight.look(la, lo), [lat, lon]);
        if (wheel) { await page.mouse.move(vp.width / 2, vp.height / 2); for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, wheel / 6); await page.waitForTimeout(250); } }
        await page.waitForTimeout(3500); await page.screenshot({ path: `${OUT}/shot-${name}-south-${tag}.png` });
        if (wheel) { for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, -wheel / 6); await page.waitForTimeout(250); } await page.waitForTimeout(1500); }
      }
      console.log('  land dots off the ground:', JSON.stringify(await page.evaluate(() => window.__farsight.dots ? window.__farsight.dots() : 'no hook')));
    }
    if (action === 'tourin') {
      /* the first moments of the tour, with the interface's fades held at chosen instants so each can be looked at */
      await page.waitForTimeout(4000);
      const sel = name === 'phone' ? '.tour-pill' : '#dock-tour';
      await page.screenshot({ path: `${OUT}/shot-${name}-tourin-rest.png` });
      console.log('  play disc in each tour button (px from the button\'s left, top and bottom edges):', await page.evaluate(() => [...document.querySelectorAll('[data-act="tour"]')].filter(el => el.offsetParent).map(el => { const r = el.getBoundingClientRect(), d = el.querySelector('.tour-disc').getBoundingClientRect(); return (el.id || el.className.split(' ').pop()) + ' ' + [d.left - r.left, d.top - r.top, r.bottom - d.bottom].map(v => +v.toFixed(1)).join('/'); }).join(' | ')));
      await page.hover(sel).catch(() => {}); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/shot-${name}-tourin-hover.png` });
      await page.evaluate(sel => { document.querySelector(sel).addEventListener('click', () => requestAnimationFrame(() => requestAnimationFrame(() => { window.__held = document.getAnimations().filter(a => a.transitionProperty || (a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#tour-burst'))); window.__held.forEach(a => a.pause()); })), { once: true }); }, sel);
      await page.click(sel); await page.waitForTimeout(900);
      console.log('  held:', await page.evaluate(() => window.__held.map(a => (a.effect.target.id || a.effect.target.className.toString().split(' ')[0] || a.effect.target.parentNode.id) + ':' + (a.transitionProperty || 'launch')).join(' ')));
      for (const ms of (process.env.TOURIN_AT || '100,220,340,480,700,950').split(',')) {
        await page.evaluate(ms => window.__held.forEach(a => { try { a.currentTime = ms; } catch (e) {} }), +ms); await page.waitForTimeout(1300);
        await page.screenshot({ path: `${OUT}/shot-${name}-tourin-${ms}.png` });
      }
      await page.evaluate(() => window.__held.forEach(a => { try { a.finish(); } catch (e) {} })); await page.waitForTimeout(2500);
      const vis = () => page.evaluate(() => ['.dock', '.inspector', '.search', '.clock', '.brand', '.statusbar', '.viewctl', '.tour-pill'].map(q => { const el = document.querySelector(q), c = el && getComputedStyle(el); return q + '=' + (c ? c.visibility + '/' + c.opacity : 'none'); }).join(' '));
      console.log('  in the tour:', await vis(), '| mask:', await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#overlay')); return c.getPropertyValue('--tour-m0') + ' ' + c.getPropertyValue('--tour-m1'); }));
      await page.screenshot({ path: `${OUT}/shot-${name}-tourin-settled.png` });
      await page.evaluate(() => window.__tour.pause()); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/shot-${name}-tourin-paused.png` });
      console.log('  header word when paused:', await page.evaluate(() => getComputedStyle(document.querySelector('.tour-state'), '::after').content + ' opacity ' + getComputedStyle(document.querySelector('.tour-state')).opacity));
      await page.evaluate(() => window.__tour.pause()); await page.waitForTimeout(600);
      console.log('  header word when playing:', await page.evaluate(() => getComputedStyle(document.querySelector('.tour-state'), '::after').content + ' opacity ' + getComputedStyle(document.querySelector('.tour-state')).opacity));
      await page.keyboard.press('Escape'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/shot-${name}-tourin-leaving.png` });
      await page.waitForTimeout(5000);
      console.log('  back out:', await vis(), '| touring classes:', await page.evaluate(() => document.querySelector('#app').className), '| spin:', await page.evaluate(() => document.querySelector('#view-spin').getAttribute('aria-pressed')));
      await page.screenshot({ path: `${OUT}/shot-${name}-tourin-after.png` });
    }
    if (action === 'tour') {
      await page.waitForTimeout(+process.env.TOUR_WAIT || 5000);
      if (process.env.TOUR_BEFORE) await page.screenshot({ path: `${OUT}/shot-${name}-tour-before.png` });
      if (process.env.TOUR_KEY) await page.keyboard.press('t'); else if (name === 'phone') await page.click('.tour-pill'); else await page.click('#dock-tour');
      await page.waitForTimeout(300);
      const st0 = await page.evaluate(() => window.__tour.state());
      console.log('  tour on:', st0.on, '| stops:', st0.n, st0.keys.join(' '));
      if (process.env.TOUR_FRAMES) { let at = 300; for (const ms of process.env.TOUR_FRAMES.split(',')) { await page.waitForTimeout(Math.max(0, +ms - at)); at = +ms; await page.screenshot({ path: `${OUT}/shot-${name}-tour-frame-${ms}.png` }); const st = await page.evaluate(() => window.__tour.state()); console.log('   frame', ms, st.phase, 'stop', st.i, JSON.stringify(Object.fromEntries(Object.entries(st.rig).map(([k, v]) => [k, +v.toFixed(1)])))); } }
      const want = (process.env.TOUR_STOPS || '0').split(',');
      for (let n = 0; n < want.length; n++) {
        const w = want[n], i = /^\d+$/.test(w) ? +w : st0.keys.indexOf(w);
        if (!(i >= 0 && i < st0.n)) { console.log('  no stop', w); continue; }
        if (n > 0 || i !== 0) await page.evaluate(i => window.__tour.go(i), i);
        for (const ms of (process.env.TOUR_MID || '').split(',').filter(Boolean)) { await page.waitForTimeout(+ms); await page.screenshot({ path: `${OUT}/shot-${name}-tour-${st0.keys[i]}-mid${ms}.png` }); }
        await page.waitForFunction(() => window.__tour.state().phase === 'dwell', null, { timeout: 90000 });
        await page.waitForTimeout(+process.env.TOUR_DWELL || 2600);
        const st = await page.evaluate(() => window.__tour.state());
        console.log('  ', st.i, st0.keys[i], '|', st.title, '| rig', JSON.stringify(Object.fromEntries(Object.entries(st.rig).map(([k, v]) => [k, +v.toFixed(2)]))));
        await page.screenshot({ path: `${OUT}/shot-${name}-tour-${/^\d+$/.test(w) ? i + '-' : ''}${st0.keys[i]}.png` });
        if (process.env.TOUR_HIDE) { console.log('   dbg', JSON.stringify(await page.evaluate(() => window.__tour.dbg()))); for (const h of process.env.TOUR_HIDE.split(',')) { await page.evaluate(h => window.__tour.hide(h), h); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/shot-${name}-tour-${st0.keys[i]}-hide-${h}.png` }); } }
        if (process.env.TOUR_LATE) { await page.waitForTimeout(+process.env.TOUR_LATE); await page.screenshot({ path: `${OUT}/shot-${name}-tour-${st0.keys[i]}-late.png` }); }
      }
      if (process.env.TOUR_SMOOTH) {
        if (process.env.TOUR_LINGER) await page.evaluate(v => { window.__linger = v; }, +process.env.TOUR_LINGER);
        const stops = process.env.TOUR_SMOOTH === 'all' ? st0.keys.map((k, i) => i).slice(1).concat(0) : process.env.TOUR_SMOOTH.split(',').map(w => st0.keys.indexOf(w)).filter(i => i >= 0);
        console.log('  smoothness', JSON.stringify(await page.evaluate(stops => window.__tour.sim(stops, 60, +(window.__linger || 2500)), stops), null, 1).replace(/\n\s*/g, ' '));
      }
      if (process.env.TOUR_KEYS) {
        const st = async label => { const s = await page.evaluate(() => { const s = window.__tour.state(); return s.on + ' i=' + s.i + ' ' + s.phase + ' paused=' + document.querySelector('#tour').classList.contains('paused') + ' idle=' + document.querySelector('#app').classList.contains('tour-idle') + ' cap=' + document.querySelector('#tour').classList.contains('cap-in'); }); console.log('   keys:', label, '->', s); };
        await st('start'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); await st('right'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); await st('right');
        await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300); await st('left'); await page.keyboard.press(' '); await page.waitForTimeout(300); await st('space'); await page.keyboard.press(' '); await page.waitForTimeout(300); await st('space');
        await page.evaluate(() => window.__tour.go(window.__tour.state().n)); await page.waitForTimeout(400); await st('past the last stop (new lap)');
        await page.evaluate(() => window.__tour.go(-1)); await page.waitForTimeout(400); await st('before the first stop');
        await page.waitForTimeout(4000); await st('left alone 4 s');
        await page.keyboard.press('Escape'); await page.waitForTimeout(3600); await st('escape');
        await page.keyboard.press('t'); await page.waitForTimeout(600); await st('T again'); await page.keyboard.press('/'); await page.waitForTimeout(3600); await st('slash');
        console.log('   focus after slash:', await page.evaluate(() => document.activeElement.id), '| cam', JSON.stringify(await page.evaluate(() => window.__farsight.cam())));
      }
      if (process.env.TOUR_PACE) {
        const pace = async label => console.log('   pace:', label, '->', await page.evaluate(() => window.__tour.state().rate + ' "' + document.querySelector('#tour-pace').textContent + '" held=' + document.querySelector('#tour').classList.contains('held') + ' word="' + getComputedStyle(document.querySelector('.tour-state') || document.querySelector('.tour-live span'), '::after').content + '"'));
        await pace('start'); await page.keyboard.press('.'); await pace('faster'); await page.keyboard.press('.'); await pace('faster again'); await page.keyboard.press(','); await page.keyboard.press(','); await pace('slower twice');
        await page.evaluate(() => document.querySelector('#tour-pace').click()); await pace('button');
        const box = await page.evaluate(() => { const r = document.querySelector('.tour-cap').getBoundingClientRect(); return { x: r.left + 60, y: r.top + 60 }; });
        await page.mouse.move(box.x, box.y); await page.waitForTimeout(300); await pace('mouse on the words'); await page.screenshot({ path: `${OUT}/shot-${name}-tour-held.png` });
        await page.mouse.move(box.x + 500, box.y - 300); await page.waitForTimeout(300); await pace('mouse away');
        console.log('   prefs saved:', await page.evaluate(() => (JSON.parse(localStorage.getItem('farsight:prefs') || '{}').v || {}).tourPace));
      }
      if (process.env.TOUR_MUSIC) {
        console.log('   music playing after start:', await page.evaluate(() => window.__tour.musicOn() + ' | button ' + document.querySelector('#tour-music').dataset.state + ' | context ' + (window.AudioContext ? 'yes' : 'no')));
        console.log('   music probe', JSON.stringify(await page.evaluate(s => window.__tour.musicProbe(s), +process.env.TOUR_MUSIC)));
        console.log('   two tours on one echo ', JSON.stringify(await page.evaluate(() => window.__tour.musicShare())));
        console.log('   the second tour alone', JSON.stringify(await page.evaluate(() => window.__tour.musicShare(true))));
        await page.keyboard.press('m'); await page.waitForTimeout(200);
        console.log('   after M:', await page.evaluate(() => window.__tour.musicOn() + ' | button ' + document.querySelector('#tour-music').dataset.state + ' | saved ' + (JSON.parse(localStorage.getItem('farsight:prefs') || '{}').v || {}).tourMusic));
        await page.keyboard.press('m'); await page.waitForTimeout(200);
        console.log('   after M again:', await page.evaluate(() => window.__tour.musicOn() + ' | button ' + document.querySelector('#tour-music').dataset.state));
      }
      if (process.env.TOUR_PAUSE) { await page.keyboard.press(' '); await page.mouse.move(700, 400); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/shot-${name}-tour-paused.png` }); await page.keyboard.press(' '); }
      if (process.env.TOUR_EXIT_TIME) {
        const fps0 = await page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else r(+(n / 1.5).toFixed(1)); }; requestAnimationFrame(f); }));
        await page.keyboard.press('Escape');
        const r = await page.evaluate(() => new Promise(res => { const t0 = performance.now(); let off = 0, n = 0; const f = () => { n++; const now = performance.now() - t0; if (!off && !window.__tour.state().on) off = now; if (document.querySelector('#tour').hidden || now > 9000) res({ tourOffMs: Math.round(off), hiddenMs: Math.round(now), fps: +(n / (now / 1000)).toFixed(1) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
        console.log('   exit timing: fps before', fps0, JSON.stringify(r));
      }
      if (process.env.TOUR_EXIT) { await page.keyboard.press('Escape'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/shot-${name}-tour-exiting.png` }); await page.waitForTimeout(2600); console.log('  after exit', JSON.stringify(await page.evaluate(() => Object.assign(window.__farsight.cam(), { tour: window.__tour.state().on, touring: document.querySelector('#app').className, tourHidden: document.querySelector('#tour').hidden })))); }
    }
    if (action === 'searching') { await page.fill('#search-input', 'Mum'); await page.waitForTimeout(120); }
    if (action === 'news') { await tab('news'); await page.click('#tab-news .row >> nth=1'); await page.waitForTimeout(2200); }
    if (action === 'swx') { await page.click(name === 'phone' ? '#tab-now [data-open="swx"]' : '#summary [data-open="swx"]'); await page.waitForTimeout(600); await tab('sources'); }
    if (action === 'launch') { await tab('latest'); await page.click('#tab-latest .row[data-sel^="launches"] >> nth=0'); await page.waitForTimeout(2200); }
    if (action === 'zoom') { console.log('  cam before', JSON.stringify(await page.evaluate(() => window.__farsight.cam()))); await page.mouse.move(cx, cy); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, -260); await page.waitForTimeout(60); } await page.waitForTimeout(2500); console.log('  cam after', JSON.stringify(await page.evaluate(() => window.__farsight.cam()))); }
    if (action === 'day') { await page.click((name === 'phone' ? '#tab-now' : '#summary') + ' [data-go="sun"]'); await page.waitForTimeout(2600); }
    if (action === 'relief' || action === 'relief-clouds') { await page.click((name === 'phone' ? '#tab-now' : '#summary') + ' [data-go="sun"]'); await page.waitForTimeout(2200);
      await page.mouse.move(cx + 120, cy); await page.mouse.down(); await page.mouse.move(cx - 190, cy - 20, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(900);
      if (action === 'relief') await page.evaluate(() => document.querySelector('#layer-clouds').click());
      await page.mouse.move(cx, cy); for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -260); await page.waitForTimeout(60); } await page.waitForTimeout(2200); }
    if (action === 'radio') { await page.fill('#search-input', 'Radio Test 7'); await page.waitForTimeout(900); await page.keyboard.press('Enter'); await page.waitForTimeout(2500); await page.click('#radio-play'); await page.waitForTimeout(700);
      console.log('  radio state after click:', await page.evaluate(() => document.querySelector('#player').dataset.state + ' / ' + document.querySelector('#radio-play').textContent));
      await page.waitForTimeout(3500); console.log('  radio state later:', await page.evaluate(() => document.querySelector('#player').dataset.state + ' / ' + document.querySelector('#radio-play').textContent + ' / ' + document.querySelector('#pl-state').textContent)); }
    if (process.env.HASH) { await page.waitForTimeout(6000); console.log('  with #' + process.env.HASH + ' app class: "' + await page.evaluate(() => document.querySelector('#app').className + '" | caption: ' + document.querySelector('#tour-title').textContent + ' | hook: ' + typeof window.__tour)); }
    await page.screenshot({ path: `${OUT}/shot-${name}-${mode}${action ? '-' + action : ''}.png` });
    console.log(name, mode, action, 'errors:', errors.length ? '\n' + errors.join('\n') : 'none', unknown.size ? 'UNMOCKED: ' + [...unknown].join(', ') : '', '| boot', bootMs + 'ms', '| satellite.js loads', satLib);
    console.log('  boot: ' + bootStates);
    console.log('  ' + await page.evaluate(() => document.querySelector('#src-summary').textContent + ' | ' + [...document.querySelectorAll('#tab-sources .src')].filter(e => e.querySelector('.dot').dataset.state !== 'ok' && e.querySelector('.dot').dataset.state !== 'static').map(e => e.querySelector('.t').textContent).join(' ; ')));
    console.log('  ' + await page.evaluate(() => [...document.querySelectorAll('.layer')].filter(e => !e.hidden && e.querySelector('.count').textContent).map(e => e.querySelector('.name').textContent + '=' + e.querySelector('.count').textContent).join(', ')));
    await page.close();
  }
  await browser.close();
})();
