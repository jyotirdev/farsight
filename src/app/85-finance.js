/* ============================================================
   Money: the world's economy drawn on the globe, the stock exchanges, and Finance mode.

   Where the numbers come from, and what stands behind each:
   - Each country's economy: the World Bank's open data service, asked for one figure at a time for every country at once.
     Behind it: the same figures as they stood when this page was built (ASSET.economy), so a map is never empty.
   - Exchange rates: the reference rates central banks publish each working day, through Frankfurter.
     Behind it: ExchangeRate-API, Coinbase, and the open currency-api on the jsDelivr network; for a year ago, the last of those.
   - Bitcoin and ether: Coinbase, with the currency-api behind it.
   - Stock exchanges: nothing is fetched. Whether one is open is worked out from its regular hours in its own time zone.
   Every answer is checked before it is believed: its shape, how many countries or currencies it covers, and whether each
   number is one a real economy could have. An answer that fails is treated as no answer and the next source is tried.
   ============================================================ */
Object.assign(SOURCES, {
  worldbank: { label: 'World Bank', what: 'The measures of every country’s economy, from income and prices to reserves and inequality, and how each has moved over the years', url: 'https://data.worldbank.org/', lazy: true },
  fxpast:    { label: 'Frankfurter, a year back', what: 'Exchange rates of a year ago, to show which currencies have gained and lost', url: 'https://frankfurter.dev/', lazy: true },
  crypto:    { label: 'Coinbase', what: 'The going price of bitcoin and ether', url: 'https://www.coinbase.com/', lazy: true }
});
CREDITS.push(['World Bank Open Data', 'The economy maps and country figures: World Development Indicators, with a copy built in from the Open Numbers mirror. CC BY 4.0', 'https://data.worldbank.org/']);
CREDITS.push(['Natural Earth', 'Country shapes for the economy maps (1:110m and 1:50m). Public domain', 'https://www.naturalearthdata.com/']);

/* ---------- country shapes ---------- */
const lands = { list: [], by: {} };
(function () {
  const raw = atob(ASSET.world.points), per = ASSET.world.per;
  const at = i => { const v = raw.charCodeAt(i) | raw.charCodeAt(i + 1) << 8; return (v > 32767 ? v - 65536 : v) / per; };
  let o = 0;
  for (const c of ASSET.world.countries) {
    const box = [180, 90, -180, -90];
    const rings = c[4].map(n => {
      const r = new Float32Array(n * 2);
      for (let i = 0; i < n * 2; i += 2, o += 4) { const x = r[i] = at(o), y = r[i + 1] = at(o + 2); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
      return r;
    });
    const land = { code: c[0], name: c[1], lon: c[2], lat: c[3], rings, box, small: (box[2] - box[0]) * (box[3] - box[1]) < 1.5 };
    lands.list.push(land); lands.by[land.code] = land;
  }
})();
/* the country a point of the globe is in; a small state or island counts if the point is within half a degree of it */
function landAt(lat, lon) {
  const inside = c => {
    if (lon < c.box[0] || lon > c.box[2] || lat < c.box[1] || lat > c.box[3]) return false;
    for (const r of c.rings) {
      let hit = false;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > lat) !== (r[j + 1] > lat) && lon < (r[j] - r[i]) * (lat - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit;
      if (hit) return true;
    }
    return false;
  };
  /* small states first: the coarse outline of a big neighbour often runs straight over a city state or an island */
  let near = null, gap = 0.5;
  for (const c of lands.list) if (c.small) { if (inside(c)) return c; const d = Math.hypot((lon - c.lon) * Math.cos(lat * D2R), lat - c.lat); if (d < gap) { gap = d; near = c; } }
  if (near && gap < 0.2) return near;
  for (const c of lands.list) if (!c.small && inside(c)) return c;
  return near;
}

/* ---------- the figures ---------- */
const eco = { figures: {}, live: {}, asked: {}, taken: ASSET.economy.taken, fxNow: null, fxPast: null, fxDay: '', coins: null };
for (const k in ASSET.economy.figures) eco.figures[k] = Object.assign({}, ASSET.economy.figures[k]);
/* outside these, a number is a mistake, not an economy */
const ECO_SANE = { income: [50, 400000], ppp: [200, 400000], gdp: [1e7, 6e13], growth: [-70, 150], prices: [-30, 100000], jobs: [0, 70], trade: [1, 900], people: [500, 2e9], account: [-90, 90], invest: [-1500, 1500],
  remit: [0, 80], reserves: [0, 80], resusd: [0, 6e12], credit: [0, 500], saving: [-90, 95], gini: [15, 75], lend: [0, 150], tax: [0, 80],
  popgrow: [-15, 20], dense: [0.01, 30000], life: [30, 95], births: [0.4, 9], old: [0.3, 45], urban: [3, 100], women: [2, 95], child: [0.5, 400], doctors: [0.001, 12], health: [0.3, 35], school: [0.1, 20],
  water: [0.5, 100], power: [0.5, 100], net: [0, 100], carbon: [0, 100], renew: [0, 100], forest: [0, 100], air: [0.5, 200],
  military: [0, 60], research: [0, 10], govt: [0, 80], exports: [0, 260], hightech: [0, 100], rents: [0, 90], industry: [0, 95], farming: [0, 70], services: [5, 100], mobile: [0, 700], protected: [0, 100], homicide: [0, 150] };
/* the built-in copy goes through the same check as a live answer (it holds one slip of the World Bank's own: a country spending a hundred-thousandth of a percent on schools) */
for (const f in eco.figures) { const s = ECO_SANE[f]; if (s) for (const cc in eco.figures[f]) { const v = eco.figures[f][cc][0]; if (!(v >= s[0] && v <= s[1])) delete eco.figures[f][cc]; } }
/* a figure worked out from two others: the price level is income at market prices over income at local prices */
const ECO_FROM = { cost: ['income', 'ppp'] };
function ecoLoad(fig) {
  if (eco.asked[fig]) return eco.asked[fig];
  const key = 'eco:' + fig, sane = ECO_SANE[fig];
  const take = rows => {                                     /* rows of [country, year, value]: believe the plausible ones that are not older than what is already held */
    let n = 0;
    for (const r of rows) {
      const cc = r[0], year = +r[1], v = r[2];
      if (!COUNTRY[cc] || v == null || !isFinite(+v) || !(year >= 2015 && year <= new Date().getUTCFullYear()) || +v < sane[0] || +v > sane[1]) continue;
      n++;
      const had = eco.figures[fig][cc];
      if (!had || year >= had[1]) eco.figures[fig][cc] = [+v, year];
    }
    if (n < Math.min(120, 0.7 * Object.keys(ASSET.economy.figures[fig]).length)) throw new Error('too few countries');      /* fewer than the built-in copy by a wide margin: not the full answer */
  };
  return (eco.asked[fig] = (async () => {
    setStatus('worldbank', 'load');
    try {
      const kept = await bigStore.get(key, 7 * 864e5);
      if (kept) take(JSON.parse(kept));
      else {
        const d = await getJSON('https://api.worldbank.org/v2/country/all/indicator/' + ASSET.economy.codes[fig] + '?format=json&mrnev=1&per_page=400', 25000);
        if (!Array.isArray(d) || !Array.isArray(d[1])) throw new Error('unexpected answer');
        const rows = d[1].map(r => [r && r.country && r.country.id, r && r.date, r && r.value]);
        take(rows); bigStore.set(key, JSON.stringify(rows));
      }
      eco.live[fig] = true; setStatus('worldbank', 'ok');
    } catch (e) { eco.asked[fig] = null; setStatus('worldbank', 'warn', (e && e.status ? 'error ' + e.status : e && /few|unexpected/.test(e.message) ? 'sent an answer that did not check out' : 'not reachable') + ', showing the figures built into this page on ' + eco.taken); }
    return eco.figures[fig];
  })());
}
/* Any provider's exchange rates as { EUR: 0.86, … } per US dollar, or an error if they do not look like the real thing.
   Frankfurter sends a list of { quote, rate }; ExchangeRate-API sends { rates }; Coinbase { data: { rates } }; the currency-api { usd }. */
function fxShape(d) {
  const r = {};
  if (Array.isArray(d)) d.forEach(x => { if (x && x.quote) r[String(x.quote).toUpperCase()] = +x.rate; });
  else { const o = (d && (d.rates || (d.data && d.data.rates) || d.usd)) || {}; for (const k in o) r[k.toUpperCase()] = +o[k]; }
  r.USD = 1;
  for (const k in r) if (!isFinite(r[k]) || r[k] <= 0) delete r[k];
  if (Object.keys(r).length < 25 || !(r.EUR > 0.5 && r.EUR < 1.6) || !(r.JPY > 60 && r.JPY < 400) || !(r.GBP > 0.4 && r.GBP < 1.3)) throw new Error('implausible');
  return r;
}
/* the rates of a year ago, on the last working day at or before it */
function fxPast() {
  if (eco.pastAsk) return eco.pastAsk;
  const d = new Date(Date.now() - 365 * 864e5);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  const day = d.toISOString().slice(0, 10), saved = store.get('fx1y', 3 * 864e5);
  eco.fxDay = day;
  eco.pastAsk = saved && saved.rates ? Promise.resolve(saved.rates) : firstOf('fxpast', [
    ['Frankfurter', () => getJSON('https://api.frankfurter.dev/v2/rates?base=USD&date=' + day, 15000).then(fxShape)],
    ['currency-api on jsDelivr', () => getJSON('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@' + day + '/v1/currencies/usd.min.json', 15000).then(fxShape)]
  ]).then(r => { store.set('fx1y', { day, rates: r }); okStatus('fxpast'); return r; });
  eco.pastAsk.catch(e => { eco.pastAsk = null; setStatus('fxpast', 'err', errNote(e)); });
  return eco.pastAsk;
}
const fxBoth = () => Promise.all([fxRates(), fxPast()]).then(r => { eco.fxNow = r[0]; eco.fxPast = r[1]; return r; });
/* how far a country's currency has moved against the dollar in a year, in percent: up is stronger. null when unknown; 0 where the dollar is the currency */
function fxMove(cc) {
  const cur = COUNTRY[cc] && COUNTRY[cc][1];
  if (!cur || cur === '---' || !eco.fxNow || !eco.fxPast) return null;
  if (cur === 'USD') return 0;
  const a = eco.fxNow[cur], b = eco.fxPast[cur], k = b / a;
  return a && b && k > 0.02 && k < 50 ? (k - 1) * 100 : null;             /* a fifty-fold move is a new currency or a slip, not a market */
}
/* bitcoin and ether in dollars */
function coinsLoad() {
  const saved = store.get('coins', 5 * 60000);
  if (saved) { eco.coins = saved; return Promise.resolve(saved); }
  const read = d => { const o = (d && ((d.data && d.data.rates) || d.usd)) || {}, btc = 1 / +(o.BTC || o.btc), eth = 1 / +(o.ETH || o.eth); if (!(btc > 500 && btc < 5e7 && eth > 20 && eth < 5e6)) throw new Error('implausible'); return { btc, eth, at: Date.now() }; };
  return firstOf('crypto', [['Coinbase', () => getJSON('https://api.coinbase.com/v2/exchange-rates?currency=USD', 15000).then(read)],
    ['currency-api on jsDelivr', () => getJSON('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', 15000).then(read)]])
    .then(c => { eco.coins = c; store.set('coins', c); okStatus('crypto'); return c; }).catch(e => { setStatus('crypto', 'err', errNote(e)); return null; });
}

/* ---------- saying a figure ---------- */
const money = v => '$' + (v >= 1e12 ? (v / 1e12).toFixed(2) + ' trillion' : v >= 1e9 ? (v / 1e9).toFixed(v >= 1e11 ? 0 : 1) + ' billion' : v >= 1e6 ? Math.round(v / 1e6) + ' million' : num(Math.round(v)));
const pct = v => (Math.abs(v) >= 100 ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1)) + '%';
const ecoHeld = (fig, cc) => eco.figures[fig] && eco.figures[fig][cc];
function ecoValue(fig, cc) {
  if (fig === 'fx') return fxMove(cc);
  if (fig === 'cost') { const a = ecoHeld('income', cc), b = ecoHeld('ppp', cc); return a && b ? a[0] / b[0] * 100 : null; }
  const f = ecoHeld(fig, cc); return f ? f[0] : null;
}
function ecoYear(fig, cc) {
  if (fig === 'fx') return 0;
  if (fig === 'cost') { const a = ecoHeld('income', cc), b = ecoHeld('ppp', cc); return a && b ? Math.min(a[1], b[1]) : 0; }
  const f = ecoHeld(fig, cc); return f ? f[1] : 0;
}
const share = v => (Math.abs(v) >= 10 ? Math.round(v) : v.toFixed(1)) + '% of the economy';
const ECO_SAY = {
  income: v => '$' + num(Math.round(v)) + ' a year', ppp: v => '$' + num(Math.round(v)) + ' a year at local prices', gdp: v => money(v), growth: v => (v >= 0 ? 'Grew ' : 'Shrank ') + pct(v),
  prices: v => (v >= 0 ? 'Prices up ' : 'Prices down ') + pct(v), cost: v => 'Prices ' + Math.round(v) + '% of America’s', lend: v => 'Banks lend at ' + pct(v), jobs: v => pct(v) + ' out of work', gini: v => 'Gini index ' + v.toFixed(1),
  trade: v => 'Trade worth ' + Math.round(v) + '% of the economy', account: v => (v >= 0 ? 'Surplus of ' : 'Deficit of ') + share(Math.abs(v)), invest: v => share(v), remit: v => share(v),
  reserves: v => v.toFixed(1) + ' months of imports', saving: v => 'Saves ' + pct(v), credit: v => share(v), tax: v => share(v),
  people: v => bigNum(Math.round(v)) + ' people', popgrow: v => (v >= 0 ? 'Growing ' : 'Shrinking ') + pct(v) + ' a year', dense: v => (v < 10 ? v.toFixed(1) : num(Math.round(v))) + ' people per km²', life: v => v.toFixed(1) + ' years',
  births: v => v.toFixed(1) + ' children per woman', old: v => pct(v) + ' are 65 or older', urban: v => Math.round(v) + '% live in towns and cities', women: v => Math.round(v) + '% of women work or seek work',
  child: v => (v < 10 ? v.toFixed(1) : Math.round(v)) + ' in 1,000 die before five', doctors: v => v.toFixed(v < 1 ? 2 : 1) + ' doctors for 1,000 people', health: v => share(v), school: v => share(v),
  water: v => Math.round(v) + '% have safe water', power: v => Math.round(v) + '% have electricity', net: v => Math.round(v) + '% use the internet', carbon: v => v.toFixed(1) + ' tonnes each a year',
  renew: v => Math.round(v) + '% of energy is renewable', forest: v => Math.round(v) + '% of the land is forest', air: v => Math.round(v) + ' µg/m³ of fine particles',
  military: v => share(v) + ' goes to the military', research: v => share(v) + ' goes to research', govt: v => share(v) + ' is spent by government', exports: v => 'Exports are ' + share(v),
  hightech: v => Math.round(v) + '% of factory exports are high technology', rents: v => share(v) + ' comes from natural resources', industry: v => share(v) + ' is industry', farming: v => share(v) + ' is farming', services: v => share(v) + ' is services',
  mobile: v => Math.round(v) + ' mobile lines for every 100 people', protected: v => Math.round(v) + '% of the land is protected', homicide: v => (v < 10 ? v.toFixed(1) : Math.round(v)) + ' killings a year for every 100,000 people'
};
function ecoSay(fig, cc, plain) {
  const v = ecoValue(fig, cc), cur = COUNTRY[cc] && COUNTRY[cc][1];
  if (v == null) return 'No figure';
  const y = ecoYear(fig, cc), when = y && !plain ? ' <small>' + y + '</small>' : '';
  return (fig === 'fx' ? (cur === 'USD' ? 'Uses the US dollar' : cur + (Math.abs(v) < 0.05 ? ' level with the dollar' : (v > 0 ? ' up ' : ' down ') + pct(v) + ' on the dollar')) : ECO_SAY[fig](v)) + when;
}
/* rows for a country's card */
function ecoRows(cc) {
  const v = f => ecoValue(f, cc), y = f => ' <small>' + ecoYear(f, cc) + '</small>', g = v('gdp'), gr = v('growth'), p = v('prices'), j = v('jobs'), c = v('cost'), l = v('lend'), r = v('resusd'), rm = v('reserves'), a = v('account');
  return [g != null ? ['Economy', money(g) + (gr != null ? ', ' + (gr >= 0 ? 'grew ' : 'shrank ') + pct(gr) : '') + y('gdp')] : null,
    p != null ? ['Prices', (p >= 0 ? 'Rising ' : 'Falling ') + pct(p) + ' a year' + y('prices')] : null,
    c != null && cc !== 'US' ? ['Cost of living', Math.round(c) + '% of America’s' + y('cost')] : null,
    j != null ? ['Out of work', pct(j) + y('jobs')] : null,
    l != null ? ['Bank lending rate', pct(l) + y('lend')] : null,
    a != null ? ['Balance with the world', (a >= 0 ? 'Surplus of ' : 'Deficit of ') + share(Math.abs(a)) + y('account')] : null,
    r != null && r > 0 ? ['Reserves', money(r) + (rm != null ? ', ' + rm.toFixed(1) + ' months of imports' : '') + y('resusd')] : null];
}
/* A figure as a bare number, for a table whose heading says what it is, and the words that heading uses. */
const signed = v => (v <= -0.05 ? '−' : v >= 0.05 ? '+' : '') + pct(v), minus = v => (v <= -0.05 ? '−' : '') + pct(v), whole = v => Math.round(v) + '%';
const ECO_NUM = {
  income: v => '$' + num(Math.round(v)), ppp: v => '$' + num(Math.round(v)), gdp: v => money(v), growth: signed, prices: minus, cost: whole, lend: pct, fx: signed, jobs: pct, gini: v => v.toFixed(1),
  trade: whole, account: signed, invest: minus, remit: pct, reserves: v => v.toFixed(1) + ' months', saving: minus, credit: whole, tax: pct,
  people: v => bigNum(Math.round(v)), popgrow: signed, dense: v => (v < 10 ? v.toFixed(1) : num(Math.round(v))), life: v => v.toFixed(1), births: v => v.toFixed(1), old: pct, urban: whole, women: whole,
  child: v => (v < 10 ? v.toFixed(1) : String(Math.round(v))), doctors: v => v.toFixed(v < 1 ? 2 : 1), health: pct, school: pct, water: whole, power: whole, net: whole, carbon: v => v.toFixed(1) + ' t', renew: whole, forest: whole, air: v => String(Math.round(v)),
  military: pct, research: pct, govt: whole, exports: whole, hightech: whole, rents: pct, industry: whole, farming: pct, services: whole, mobile: v => String(Math.round(v)), protected: whole, homicide: v => (v < 10 ? v.toFixed(1) : String(Math.round(v)))
};
const ECO_UNIT = {
  income: 'US dollars a year', ppp: 'dollars a year at local prices', gdp: 'made in a year', growth: 'change in a year', prices: 'rise in a year', cost: 'of US prices', lend: 'a year', fx: 'against the dollar in a year',
  jobs: 'of the workforce', gini: 'Gini index, 0 to 100', trade: 'of the economy', account: 'of the economy', invest: 'of the economy', remit: 'of the economy', reserves: 'of imports covered', saving: 'of income', credit: 'of the economy', tax: 'of the economy',
  people: 'people', popgrow: 'change in a year', dense: 'of land', life: 'years', births: 'children per woman', old: 'of all people', urban: 'of all people', women: 'of women aged 15 and over',
  child: 'deaths for 1,000 births', doctors: 'for every 1,000 people', health: 'of the economy', school: 'of the economy', water: 'of all people', power: 'of all people', net: 'of all people',
  carbon: 'tonnes a person a year', renew: 'of energy used', forest: 'of the land', air: 'micrograms per cubic metre',
  military: 'of the economy', research: 'of the economy', govt: 'of the economy', exports: 'of the economy', hightech: 'of manufactured exports', rents: 'of the economy', industry: 'of the economy', farming: 'of the economy', services: 'of the economy',
  mobile: 'lines per 100 people', protected: 'of the land', homicide: 'a year per 100,000 people'
};
/* every country's figure for one measure, highest first, with the places a reader asks about: the middle one, and the ends of the middle half */
function ecoSpread(fig) {
  const rows = lands.list.map(c => [c, ecoValue(fig, c.code)]).filter(r => r[1] != null && (fig !== 'fx' || COUNTRY[r[0].code][1] !== 'USD')).sort((a, b) => b[1] - a[1]);
  const at = q => { if (!rows.length) return null; const x = (rows.length - 1) * q, i = Math.floor(x), j = Math.min(rows.length - 1, i + 1); return rows[i][1] + (rows[j][1] - rows[i][1]) * (x - i); };
  return { rows, mid: at(0.5), hi: at(0.25), lo: at(0.75) };
}
/* a country's place among the countries that have a figure, the highest first */
function ecoPlace(fig, cc) {
  const v = ecoValue(fig, cc); let above = 0, n = 0;
  if (v == null) return null;
  for (const c of lands.list) { const w = ecoValue(fig, c.code); if (w == null) continue; n++; if (w > v) above++; }
  return [above + 1, n];
}
/* the year most countries' figure is for */
function ecoMostly(fig) {
  const years = {}; let top = 0;
  if (fig !== 'fx') for (const cc in eco.figures[(ECO_FROM[fig] || [fig])[0]]) { const y = ecoYear(fig, cc); if (!y) continue; years[y] = (years[y] || 0) + 1; if (!top || years[y] > years[top]) top = y; }
  return top;
}
/* Rows of a country's sheet: every measure in a list that it has a figure for, with the year and where that puts it. A measure's name shows it on the globe.
   Given a second country (vs), each row carries that country's figure and place beside the first's, and a measure is listed if either has it. */
function ecoTable(cc, views, attr, vs) {
  return views.map(d => {
    const f = d.eco, cell = c => { const v = ecoValue(f, c), p = v == null || (f === 'fx' && COUNTRY[c][1] === 'USD') ? null : ecoPlace(f, c); return p ? '<td class="num">' + ECO_NUM[f](v) + '<small>' + p[0] + ' of ' + p[1] + '</small></td>' : ''; };
    const a = cell(cc), b = vs ? cell(vs) : '', y = ecoYear(f, cc), usd = !vs && f === 'reserves' && ecoValue('resusd', cc), none = '<td class="num none">no figure</td>';
    return a || b ? '<tr><td><button ' + attr + '="' + d.id + '" title="Show this on the globe">' + d.name + '</button><small>' + (usd > 0 ? money(usd) + ', ' : '') + ECO_UNIT[f] + (y && !vs ? ', ' + y : '') + '</small></td>' + (a || none) + (vs ? b || none : '') + '</tr>' : '';
  }).join('');
}
const ECO_FOOT = '<p class="muted fin-foot">Under each figure is the country’s place among those with a figure, the highest first. Pick a measure to see it on the globe.</p>';
/* its money, for the head of its card in Finance mode */
/* A second country can be set beside it (finance.versus, chosen from the list under the heading): it stays as other countries are opened, until it is taken off. */
function ecoProfile(cc, name) {
  const vs = finance.versus && finance.versus !== cc && lands.by[finance.versus] ? finance.versus : '', rows = ecoTable(cc, FIN_VIEWS, 'data-fin-view', vs);
  if (!rows) return '';
  const others = lands.list.filter(c => c.code !== cc && ecoValue('income', c.code) != null).sort((a, b) => a.name.localeCompare(b.name));
  const pick = '<label class="fin-vs"><span>Compare with</span><select class="pick" data-fin-vs aria-label="Compare ' + esc(name) + ' with another country"><option value="">No other country</option>' +
    others.map(c => '<option value="' + c.code + '"' + (c.code === vs ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>';
  const th = n => '<th class="num" title="' + esc(n) + '">' + esc(n) + '</th>';
  return trendSlot(cc) + '<h3 class="fin-h">' + esc(name) + ': the economy in full</h3>' + pick +
    '<table class="tbl fin-tbl' + (vs ? ' vs' : '') + '">' + (vs ? '<thead><tr><th><span class="vh">Measure</span></th>' + th(name) + th(lands.by[vs].name) + '</tr></thead>' : '') + '<tbody>' + rows + '</tbody></table>' +
    (vs ? '<p class="muted fin-foot">Under each figure is that country’s place among those with a figure, the highest first. Pick a measure to see it on the globe.</p>' : ECO_FOOT);
}
/* and the rest: its people, how they live, and its share of the planet's load, folded away at the foot of its ordinary card */
function worldProfile(cc, name) {
  const rows = ecoTable(cc, WORLD_VIEWS, 'data-view'), n = rows.split('<tr>').length - 1;
  return rows ? trendSlot(cc) + '<details class="fold"><summary><span><b>' + esc(name) + ' in numbers</b><small>' + n + ' measures of its people, how they live, and the planet</small></span><i></i></summary><table class="tbl fin-tbl"><tbody>' + rows + '</tbody></table>' + ECO_FOOT + '</details>' : '';
}
/* In Finance mode a place's card leads with its country's sheet. The country is read off the map held in this page, so it needs no lookup and is there with nothing in reach. */
function ecoSheet(it) { const c = landAt(it.lat, it.lon); return c ? ecoProfile(c.code, c.name) : ''; }

/* the list under a sheet's heading: set another country beside this one, or take it off; the card is drawn again and the list keeps the keyboard */
detailEl.addEventListener('change', e => {
  const pick = e.target.closest && e.target.closest('[data-fin-vs]');
  if (!pick) return;
  finance.versus = pick.value; inspMorph(renderDetail, true);
  const again = $('[data-fin-vs]', detailEl); if (again) again.focus();
});

/* ---------- drawing a figure as a map ---------- */
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/* where a figure falls on its map's scale: 0 at one end, 1 at the other */
function ecoT(def, v) { const s = def.scale; return clamp(s[2] === 'log' ? Math.log(Math.max(v, 1e-9) / s[0]) / Math.log(s[1] / s[0]) : (v - s[0]) / (s[1] - s[0]), 0, 1); }
function ecoColour(def, v) {
  const t = ecoT(def, v);
  const ramp = ECO_RAMPS[def.ramp], x = t * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x)), a = hexRGB(ramp[i]), b = hexRGB(ramp[i + 1]), k = x - i;
  return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')';
}
function ecoCanvas(def) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), X = lon => (lon + 180) / 360 * OVER_W, Y = lat => (90 - lat) / 180 * OVER_H;
  c.width = OVER_W; c.height = OVER_H; g.lineJoin = 'round'; g.lineWidth = 1.6;
  for (const land of lands.list) {
    const v = ecoValue(def.eco, land.code);
    g.fillStyle = g.strokeStyle = v == null ? 'rgba(128,132,140,0.3)' : ecoColour(def, v);      /* no figure: a quiet grey, so a gap reads as a gap */
    g.beginPath();
    for (const r of land.rings) { g.moveTo(X(r[0]), Y(r[1])); for (let i = 2; i < r.length; i += 2) g.lineTo(X(r[i]), Y(r[i + 1])); g.closePath(); }
    g.fill(); g.stroke();                                                                         /* the stroke closes the hairline gaps between neighbours */
    if (land.small && v != null) { g.beginPath(); g.arc(X(land.lon), Y(land.lat), 3, 0, 6.2832); g.fill(); }      /* a dot, so an island state is not lost */
  }
  return c;
}
/* called by setOverlay for a view that is drawn here rather than fetched as a picture */
async function ecoShow(def, live) {
  const paint = () => {
    if (!live()) return;
    const t = overTexture(ecoCanvas(def)), old = over.tex, fresh = over.id !== def.id;
    over.tex = t; globeU.tOver.value = t; over.id = def.id; over.drawn = []; over.days = []; over.failed = false;
    if (old) setTimeout(() => old.dispose(), 1500);
    setCount('overlay', ''); paintLegend(); if (fresh) finWipe(); financePaint();
  };
  if (def.eco === 'fx') {
    try { await fxBoth(); paint(); }
    catch (e) { if (live()) { over.id = ''; over.failed = true; setCount('overlay', '–'); paintLegend(); } }
    return;
  }
  paint();                                                   /* at once, from what is held; then again if the World Bank has something newer */
  const needs = (ECO_FROM[def.eco] || [def.eco]).filter(f => !eco.live[f]);
  if (needs.length) { await Promise.all(needs.map(ecoLoad)); if (needs.some(f => eco.live[f])) paint(); }
}
function ecoLegend(el, def) {
  const on = over.id === def.id, top = ecoMostly(def.eco);
  const from = ECO_FROM[def.eco] || [def.eco], isLive = from.every(f => eco.live[f]);
  const credit = def.eco === 'fx' ? 'Central banks’ reference rates' + (SOURCES.fx.via ? ', by way of ' + SOURCES.fx.via : ', through Frankfurter') + (eco.fxDay ? ', since ' + new Date(eco.fxDay + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '')
    : 'World Bank, mostly ' + top + (isLive ? '' : ', the copy built into this page');
  el.innerHTML = '<span class="lg-text"><b>' + def.name + (on ? '' : over.failed ? ' could not be loaded' : ' <i class="spin"></i>') + '</b><span>' + (over.failed ? 'No exchange-rate service answered. Pick the view again to retry.' : def.text) + '</span>' +
    (over.failed ? '' : '<span class="lg-bar"><i style="background:linear-gradient(90deg,' + ECO_RAMPS[def.ramp].join(',') + ')"></i><em>' + def.ends[0] + '</em><em>' + def.ends[1] + '</em></span>') + '<small>' + credit + '. Grey: no figure</small></span>' +
    '<button class="icon-btn" data-act="overlay-off" aria-label="Turn this view off" title="Turn this view off"><svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg></button>';
}
/* what to say about the country under the pointer while an economy view is on */
function ecoHover(g) {
  const def = overDef(over.id);
  if (!def || !def.eco) return null;
  const land = landAt(g.lat, g.lon);
  return land ? { layer: 'land', title: land.name + ': ' + ecoSay(def.eco, land.code, true) + (ecoYear(def.eco, land.code) ? ', ' + ecoYear(def.eco, land.code) : '') } : null;
}

/* ---------- stock exchanges ----------
   name, city, country, latitude, longitude, time zone, opens, closes, midday break if any, trading days (0 is Sunday).
   These are each exchange's regular hours for shares. Public holidays and half-days are not known here, and the card says so. */
const MARKETS = [
  ['New York Stock Exchange', 'New York', 'US', 40.7069, -74.0113, 'America/New_York', '09:30', '16:00', '', '12345'],
  ['Nasdaq', 'New York', 'US', 40.757, -73.986, 'America/New_York', '09:30', '16:00', '', '12345'],
  ['Toronto Stock Exchange', 'Toronto', 'CA', 43.6487, -79.3817, 'America/Toronto', '09:30', '16:00', '', '12345'],
  ['Mexican Stock Exchange', 'Mexico City', 'MX', 19.4296, -99.163, 'America/Mexico_City', '08:30', '15:00', '', '12345'],
  ['London Stock Exchange', 'London', 'GB', 51.515, -0.099, 'Europe/London', '08:00', '16:30', '', '12345'],
  ['Euronext Paris', 'Paris', 'FR', 48.8917, 2.24, 'Europe/Paris', '09:00', '17:30', '', '12345'],
  ['Euronext Amsterdam', 'Amsterdam', 'NL', 52.369, 4.9, 'Europe/Amsterdam', '09:00', '17:30', '', '12345'],
  ['Frankfurt Stock Exchange', 'Frankfurt', 'DE', 50.1155, 8.6781, 'Europe/Berlin', '09:00', '17:30', '', '12345'],
  ['SIX Swiss Exchange', 'Zurich', 'CH', 47.389, 8.517, 'Europe/Zurich', '09:00', '17:30', '', '12345'],
  ['Borsa Italiana', 'Milan', 'IT', 45.465, 9.183, 'Europe/Rome', '09:00', '17:30', '', '12345'],
  ['Madrid Stock Exchange', 'Madrid', 'ES', 40.417, -3.695, 'Europe/Madrid', '09:00', '17:30', '', '12345'],
  ['Nasdaq Stockholm', 'Stockholm', 'SE', 59.35, 18.06, 'Europe/Stockholm', '09:00', '17:30', '', '12345'],
  ['Borsa Istanbul', 'Istanbul', 'TR', 41.11, 29.05, 'Europe/Istanbul', '10:00', '18:00', '', '12345'],
  ['Johannesburg Stock Exchange', 'Johannesburg', 'ZA', -26.103, 28.057, 'Africa/Johannesburg', '09:00', '17:00', '', '12345'],
  ['Egyptian Exchange', 'Cairo', 'EG', 30.047, 31.239, 'Africa/Cairo', '10:00', '14:30', '', '01234'],
  ['Saudi Exchange', 'Riyadh', 'SA', 24.711, 46.675, 'Asia/Riyadh', '10:00', '15:00', '', '01234'],
  ['Dubai Financial Market', 'Dubai', 'AE', 25.227, 55.289, 'Asia/Dubai', '10:00', '15:00', '', '12345'],
  ['National and Bombay Stock Exchanges', 'Mumbai', 'IN', 19.0, 72.85, 'Asia/Kolkata', '09:15', '15:30', '', '12345'],
  ['Stock Exchange of Thailand', 'Bangkok', 'TH', 13.764, 100.568, 'Asia/Bangkok', '10:00', '16:30', '12:30-14:30', '12345'],
  ['Bursa Malaysia', 'Kuala Lumpur', 'MY', 3.148, 101.701, 'Asia/Kuala_Lumpur', '09:00', '17:00', '12:30-14:30', '12345'],
  ['Singapore Exchange', 'Singapore', 'SG', 1.279, 103.85, 'Asia/Singapore', '09:00', '17:00', '12:00-13:00', '12345'],
  ['Hong Kong Stock Exchange', 'Hong Kong', 'HK', 22.284, 114.158, 'Asia/Hong_Kong', '09:30', '16:00', '12:00-13:00', '12345'],
  ['Shenzhen Stock Exchange', 'Shenzhen', 'CN', 22.543, 114.053, 'Asia/Shanghai', '09:30', '15:00', '11:30-13:00', '12345'],
  ['Shanghai Stock Exchange', 'Shanghai', 'CN', 31.237, 121.505, 'Asia/Shanghai', '09:30', '15:00', '11:30-13:00', '12345'],
  ['Taiwan Stock Exchange', 'Taipei', 'TW', 25.033, 121.565, 'Asia/Taipei', '09:00', '13:30', '', '12345'],
  ['Korea Exchange', 'Seoul', 'KR', 37.523, 126.926, 'Asia/Seoul', '09:00', '15:30', '', '12345'],
  ['Tokyo Stock Exchange', 'Tokyo', 'JP', 35.682, 139.778, 'Asia/Tokyo', '09:00', '15:30', '11:30-12:30', '12345'],
  ['Australian Securities Exchange', 'Sydney', 'AU', -33.864, 151.21, 'Australia/Sydney', '10:00', '16:00', '', '12345'],
  ['New Zealand Exchange', 'Wellington', 'NZ', -41.285, 174.778, 'Pacific/Auckland', '10:00', '16:45', '', '12345']
];
const mkClock = {}, hm = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
function mkLocal(tz, t) {
  const f = mkClock[tz] || (mkClock[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })), p = {};
  f.formatToParts(new Date(t)).forEach(x => { p[x.type] = x.value; });
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: (+p.hour % 24) * 60 + +p.minute, text: p.hour + ':' + p.minute };
}
/* open, on its midday break, or closed, and how many minutes until that changes */
function marketState(m, t) {
  const L = mkLocal(m[5], t), open = hm(m[6]), close = hm(m[7]), br = m[8] ? m[8].split('-').map(hm) : null, trades = d => m[9].includes(String(d));
  if (trades(L.day) && L.min >= open && L.min < close) {
    if (br && L.min >= br[0] && L.min < br[1]) return { state: 'break', until: br[1] - L.min, local: L.text };
    return { state: 'open', until: (br && L.min < br[0] ? br[0] : close) - L.min, local: L.text };
  }
  let d = L.day, add = 0;
  if (!(trades(d) && L.min < open)) do { d = (d + 1) % 7; add += 1440; } while (!trades(d));
  return { state: 'closed', until: add + open - L.min, local: L.text };
}
const mkSpan = min => (min >= 1440 ? Math.floor(min / 1440) + ' d ' + Math.floor(min % 1440 / 60) + ' h' : min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min');
const mkNext = s => (s.state === 'open' ? (s.until < 400 ? 'Closes in ' : 'Open for ') + mkSpan(s.until) : s.state === 'break' ? 'Trading again in ' + mkSpan(s.until) : 'Opens in ' + mkSpan(s.until));
const markets = { items: null, key: '' };
function loadMarkets() {
  if (!markets.items) markets.items = MARKETS.map((m, i) => ({ layer: 'markets', id: 'mk' + i, title: m[0], lat: m[3], lon: m[4], v: ll(m[3], m[4], 1.004), m }));
  const now = Date.now(), key = markets.items.map(it => { const s = marketState(it.m, now); it.open = s.state; it.size = s.state === 'open' ? 9.5 : 6; it.alpha = s.state === 'open' ? 1 : s.state === 'break' ? 0.85 : 0.66; return s.state[0]; }).join('');
  if (key !== markets.key) { markets.key = key; applyItems('markets', markets.items); setCount('markets', markets.items.filter(it => it.open === 'open').length + ' open'); }
}
DETAILS.markets = it => {
  const m = it.m, s = marketState(m, Date.now());
  return {
    title: '<div class="big"><span ' + live('mk-state') + '>' + (s.state === 'open' ? 'Open' : s.state === 'break' ? 'Midday break' : 'Closed') + '</span></div><p><span ' + live('mk-next') + '>' + mkNext(s) + '</span></p>',
    rows: [['City', esc(m[1])], ['Time there', '<span ' + live('mk-time') + '>' + s.local + '</span>'], ['Trading hours', m[6] + ' to ' + m[7] + (m[8] ? ', with a break from ' + m[8].replace('-', ' to ') : '')],
      ['Trading days', m[9] === '01234' ? 'Sunday to Thursday' : 'Monday to Friday']].concat(ecoRows(m[2]), [['Good to know', 'Regular hours only: a public holiday or a half-day will not show here']])
  };
};
liveFns.push(o => {
  if (!selected || selected.layer !== 'markets') return;
  const s = marketState(selected.m, Date.now());
  o['mk-state'] = s.state === 'open' ? 'Open' : s.state === 'break' ? 'Midday break' : 'Closed'; o['mk-next'] = mkNext(s); o['mk-time'] = s.local;
});

/* ---------- the music of Finance mode ----------
   A piece of its own, played on the tour's instruments (87-music.js) and through the same echo. Four chords in A minor, eight beats
   each at a hundred beats a minute; a plucked figure runs over them in quavers, like figures crossing a tape; a low note sounds
   under each chord and a soft tick marks the off-beats. It begins with a grand opening of its own (financeOpen), and the piece enters as that dies away. */
const FIN_CHORDS = [[33, 45, 52, 59, 60, 64], [29, 41, 48, 52, 57, 64], [36, 43, 52, 55, 60, 67], [31, 43, 50, 55, 59, 62]], FIN_BEAT = 0.6, FIN_RUN = [1, 3, 2, 4, 3, 5, 2, 4];
function finPluck(M, t, m, vol, side) {
  const ctx = M.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  o.type = 'triangle'; o.frequency.value = mHz(m); o2.type = 'sine'; o2.frequency.value = mHz(m) * 2; g2.gain.value = 0.22;
  f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(2800, t); f.frequency.exponentialRampToValueAtTime(520, t + 0.26);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.44);
  o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g);
  if (pan) { pan.pan.value = side; g.connect(pan); pan.connect(M.bus); } else g.connect(M.bus);
  o.start(t); o2.start(t); mKeep(M, o, t + 0.5); mKeep(M, o2, t + 0.5);
}
function finLow(M, t, m) {
  const o = M.ctx.createOscillator(), g = M.ctx.createGain(); o.type = 'sine'; o.frequency.value = mHz(m);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0004, t + 3.2);
  o.connect(g); g.connect(M.bus); o.start(t); mKeep(M, o, t + 3.4);
}
function finTick(M, t) {
  const s = M.ctx.createBufferSource(), f = M.ctx.createBiquadFilter(), g = M.ctx.createGain();
  s.buffer = M.noise; f.type = 'highpass'; f.frequency.value = 7200;
  g.gain.setValueAtTime(0.011, t); g.gain.exponentialRampToValueAtTime(0.0003, t + 0.05);
  s.connect(f); f.connect(g); g.connect(M.bus); s.start(t, Math.random() * 1.5, 0.07); M.live.add(s); s.onended = () => M.live.delete(s);
}
/* write the next few seconds; musicFill hands over to this while the piece is Finance mode's */
function financeFill(M, until) {
  while (M.chordAt < until) {
    const c = M.chord = FIN_CHORDS[M.step % FIN_CHORDS.length], t = M.chordAt, lift = M.step % 8 >= 4 ? 12 : 0;        /* every second time round, the figure moves up an octave */
    M.step++;
    musicPad(M, t, [c[0] + 12, c[2], c[3], c[4]], 8 * FIN_BEAT + 1.8, M.step === 1 ? 0.7 : 0);
    finLow(M, t, c[0]);
    for (let i = 0; i < 16; i++) finPluck(M, t + i * FIN_BEAT / 2, c[FIN_RUN[i % 8]] + 12 + lift, i % 4 === 0 ? 0.034 : 0.021, i % 2 ? 0.45 : -0.45);
    for (let b = 1; b < 8; b += 2) finTick(M, t + b * FIN_BEAT);
    M.chordAt += 8 * FIN_BEAT;
  }
}
/* The opening, as grand as the tour's and timed to the pictures (financeIntro).
   As the frame closes: a deep note, a chord swelling under it, and a rush of air that peaks just as the ring of light sets off.
   The ring sets off, a second in: a heavier note, a longer rush that crosses from ear to ear as the ring travels, and bells climbing
   through the chord all the while. As the frame opens again: two high bells, and then the piece itself begins. */
function financeOpen(M, t) {
  musicThud(M, t, 0.2, 110, 55, 2.8);
  musicPad(M, t + 0.02, [45, 52, 57, 60, 64], 4.8, 0.9);
  musicWhoosh(1.9, 1, t + 0.05, M);
  musicThud(M, t + 1, 0.24, 132, 55, 3.2);
  musicWhoosh(2.3, 0.9, t + 1, M);
  [69, 72, 76, 79, 81, 84, 88, 91].forEach((m, i) => musicBell(M, t + 1.02 + i * 0.2, m, 0.06 - i * 0.005, 4.4));
  musicThud(M, t + 3.25, 0.1, 96, 55, 1.6);          /* the frame begins to open at 3.3 s */
  musicBell(M, t + 3.28, 93, 0.04, 4.2); musicBell(M, t + 3.44, 88, 0.034, 4.2);
}
/* on with the mode and off with it; silent if the visitor has muted it, or a radio station is playing */
function financeMusic(on) {
  if (!on) { if (music.M && music.M.kind === 'finance') musicStop(); return; }
  if (prefs.finMusic === false || music.M || radio.state !== 'idle') return;
  musicStart('finance');
}

/* ============================================================
   Finance mode: everything else steps back and the globe becomes a map of the world's money.
   The layers that were on are switched off through their own switches and put back on leaving, so nothing is lost.
   ============================================================ */
const finance = { versus: '', on: false, busy: false, was: null, view: prefs.finView || 'eco-income', el: $('#fin'), el2: $('#fin2'), tape: $('#fin-tape'), intro: $('#fin-intro'), tick: 0, tab: 'eco', all: false, html: {}, wipe: 0, at: null, finish: null, restoring: false };
const FIN_KEEP = ['borders', 'markets', 'lights'];
const FIN_VIEWS = OVERLAYS.filter(o => o.eco && o.g === 'Economy'), FIN_GROUPS = Array.from(new Set(FIN_VIEWS.map(v => v.grp)));
const WORLD_VIEWS = OVERLAYS.filter(o => o.eco && o.g !== 'Economy');          /* people, how they live, the planet: maps of the same kind that are not about money */
/* the exchanges on the panel's picture of the trading day, east to west */
const FIN_DAY = ['Sydney', 'Tokyo', 'Shanghai', 'Hong Kong', 'Mumbai', 'Riyadh', 'Frankfurt', 'London', 'New York', 'Toronto'];
const FIN_MAJORS = ['EUR', 'JPY', 'GBP', 'CNY', 'INR', 'CHF', 'CAD', 'AUD', 'KRW', 'BRL', 'MXN', 'ZAR', 'TRY', 'SGD'];
/* the trading day in its three sittings, by longitude: name, from, to */
const FIN_SESS = [['Asia and the Pacific', 60, 181], ['Europe, Africa and the Gulf', -30, 60], ['The Americas', -181, -30]];
function layerSwitch(key, on) { const box = $('#layer-' + key); if (box && box.checked !== on) box.click(); }
function financeLayers(on) {
  if (on) {
    finance.was = { on: Object.keys(LAYERS).filter(k => $('#layer-' + k) && $('#layer-' + k).checked), view: over.want };
    prefs.finWas = finance.was; savePrefs();                              /* so a reload in the middle of Finance mode still gives the layers back */
    finance.was.on.forEach(k => { if (!FIN_KEEP.includes(k)) layerSwitch(k, false); });
    layerSwitch('borders', true); layerSwitch('markets', true);
  } else if (finance.was) {
    finance.restoring = true;          /* these switches are being put back, not thrown: the high orbits coming back on must not send the camera out to look at them */
    try { Object.keys(LAYERS).forEach(k => { if ($('#layer-' + k)) layerSwitch(k, finance.was.on.includes(k)); }); } finally { finance.restoring = false; }
    setOverlay(finance.was.view || '');
    finance.was = null; delete prefs.finWas; savePrefs();
  }
}
/* The opening, in three movements of a little over a second each.
   The panels draw aside, the screen narrows to a film frame (the name and the switch that was just thrown ride on its upper bar),
   the Earth goes dark and becomes a gold wire globe, turning fast, and the word resolves.
   Then light blooms at the point facing the viewer and one streak of it crosses the frame, as a lens would throw; a ring of light
   sets off from that point and runs right round the planet, and behind it the map stands in full colour.
   Last, the word disperses, the frame opens again, the camera settles and the panels and the tape come in.
   The stylesheet's half of this is timed against the same 4.3 seconds (fin-veil, fin-bar and the rest). */
const FIN_LONG = 4300;
function financeIntro(then) {
  const el = finance.intro, t0 = performance.now(), quick = reduceMotion, long = quick ? 900 : FIN_LONG, counts = [lands.list.length, MARKETS.length, 160], spans = $$('#fin-intro b'), U3 = globeU;
  const ease = k => k * k * (3 - 2 * k), part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  el.hidden = false; app.classList.add('fin-launch'); void el.offsetWidth; el.classList.add('run');
  U3.uWipe.value = quick ? 2 : 0;
  if (!quick) { controls.autoRotate = true; controls.autoRotateSpeed = 30; zoomTarget = clamp(view.fit * 1.34, controls.minDistance, controls.maxDistance); }
  let lit = false, kicked = false;
  const step = now => {
    const t = finance.at != null ? finance.at : now - t0, e = 1 - Math.pow(1 - part(t, 500, 2100), 3);          /* finance.at holds the opening at one moment, for a still picture */
    spans.forEach((b, i) => { b.textContent = num(Math.round(counts[i] * e)) + (i === 2 && e === 1 ? '+' : ''); });
    if (!quick) {
      U3.uWipeDark.value = ease(part(t, 0, 800));
      if (t > 1000) {
        if (!lit) { lit = true; U3.uWipeDir.value.copy(camera.position).normalize(); }
        const w = part(t, 1000, 3050);
        /* the near side, which is all the viewer sees, takes most of the time; the far side fills in quickly behind the planet */
        U3.uWipe.value = w < 0.78 ? ease(w / 0.78) * 0.58 : 0.58 + (w - 0.78) / 0.22 * 0.56; U3.uWipeGlow.value = Math.sin(Math.min(1, w * 1.08) * Math.PI) * 1.05 + 0.15 * (1 - w);
        if (!kicked && t > 1500) { kicked = true; controls.autoRotateSpeed = Math.max(controls.autoRotateSpeed, 12); }      /* a second push, so it is still turning as the ring comes round */
      }
      if (t > 2750) zoomTarget = view.fit;
    }
    if (t < long && finance.busy) return requestAnimationFrame(step);
    U3.uWipe.value = 2; U3.uWipeGlow.value = 0; U3.uWipeDark.value = 0;
    el.classList.remove('run'); app.classList.remove('fin-launch'); setTimeout(() => { if (!finance.busy) el.hidden = true; }, 700);
    then();
  };
  requestAnimationFrame(step);
}
/* Leaving is the opening run backwards, and quickly: the panels draw aside, the ring of light closes in on the point facing the
   viewer and takes the map with it, and the ordinary globe is there again with its layers. Only the near side is drawn, since
   that is all the viewer sees. The tour, which needs the layers back at once, and reduced motion skip it. */
const FIN_OUT = 1150;
function financeOutro(then) {
  const U3 = globeU, t0 = performance.now(), ease = k => k * k * (3 - 2 * k), stays = finance.was && finance.was.view === over.id;          /* the same map was on before the mode: it stays, so there is nothing to fold away */
  app.classList.add('fin-leave');
  if (!stays) { U3.uWipeDir.value.copy(camera.position).normalize(); U3.uWipeDark.value = 0; U3.uWipe.value = 0.6; }
  finance.finish = () => { finance.finish = null; if (!stays) U3.uOver.value = 0; U3.uWipe.value = 2; U3.uWipeGlow.value = 0; then(); };          /* the map is out of sight by now, so its strength can go to nothing at once */
  const step = now => {
    if (!finance.finish) return;                                               /* something else has already finished the leaving (financeSettle) */
    const t = finance.at != null ? finance.at : now - t0, k = clamp((t - 160) / (FIN_OUT - 160), 0, 1);
    if (!stays) { U3.uWipe.value = 0.6 * (1 - ease(k)); U3.uWipeGlow.value = Math.sin(k * Math.PI) * 0.8; }
    if (t < FIN_OUT) return requestAnimationFrame(step);
    finance.finish();
  };
  requestAnimationFrame(step);
}
/* finish a leaving that is still under way, at once: for whatever needs the ordinary globe this instant */
function financeSettle() { if (finance.finish) finance.finish(); }
/* the switch between Live and Finance, wherever it is drawn (beside the name, and above the sheet on a phone) */
const finMark = on => document.querySelectorAll('.mode').forEach(m => { m.classList.toggle('on', on); m.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.fin === 'on') === on))); });
function setFinance(on, atOnce) {
  on = !!on && !tour.on && boot.entered;
  if (on === finance.on || finance.busy) return;
  if (on) {
    if (cine.on) setCinema(false);
    select(null);
    finance.busy = true; finance.on = true; finance.spun = controls.autoRotate;
    finMark(true);
    financeLayers(true); loadMarkets(); financeMusic(true);
    setOverlay(overDef(finance.view) ? finance.view : 'eco-income');
    fxBoth().then(financePaint, () => {}); coinsLoad().then(financePaint);
    financeIntro(() => { finance.busy = false; app.classList.add('finance'); app.dataset.finTab = finance.tab; finance.el.hidden = finance.el2.hidden = false; finance.tape.hidden = false; setSpin(finance.spun); financePaint(); });
  } else {
    finance.on = false; financeMusic(false); finMark(false);
    const done = () => { finance.busy = false; app.classList.remove('finance', 'fin-leave'); finance.el.hidden = finance.el2.hidden = true; finance.tape.hidden = true; financeLayers(false); };
    if (atOnce || reduceMotion || document.hidden) return done();
    finance.busy = true; financeOutro(done);
  }
}
/* A change of map in Finance mode arrives the way the opening did, only quicker: a ring of light out from the point facing the viewer. */
function finWipe() {
  if (reduceMotion || !finance.on || finance.busy) return;
  const U3 = globeU, t0 = performance.now(), id = ++finance.wipe;
  U3.uWipeDir.value.copy(camera.position).normalize(); U3.uWipe.value = 0;
  const step = now => {
    if (finance.wipe !== id || finance.busy) return;                          /* a newer change, or the opening, has taken the ring over */
    const k = Math.min(1, (now - t0) / 620), e = k * k * (3 - 2 * k);
    if (k < 1 && finance.on) { U3.uWipe.value = 0.02 + e * 0.6; U3.uWipeGlow.value = Math.sin(k * Math.PI) * 0.5; return requestAnimationFrame(step); }
    U3.uWipe.value = 2; U3.uWipeGlow.value = 0;
  };
  requestAnimationFrame(step);
}

/* ---------- the two panels and the tape ----------
   On a desk the mode has a panel either side of the globe: the economy on the left, markets and money on the right.
   A card opened from either takes the right panel's place until it is closed. On a phone the two share the sheet,
   and the pair of buttons in its head turns between them. */
const FIN_X = '<svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg>';
function finHead(which) {
  const sound = prefs.finMusic !== false;
  return '<div class="fin-head"><div class="fin-what"><b>' + (which === 'eco' ? 'Finance' : 'Markets and money') + '</b><small>' + (which === 'eco' ? 'The world’s money, from the World Bank and central banks' : 'Who is trading now, and what money is worth') + '</small></div>' +
    '<div class="seg fin-tabs" role="group" aria-label="Parts of Finance mode"><button data-fin-tab="eco" aria-pressed="' + (which === 'eco') + '">Economy</button><button data-fin-tab="mk" aria-pressed="' + (which === 'mk') + '">Markets</button></div>' +
    '<span class="fin-btns"><button class="icon-btn" data-fin="sound" aria-pressed="' + sound + '" aria-label="Music" title="Music on or off"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2h2.3L8 3.6v8.8L4.8 9.8H2.5z"/>' + (sound ? '<path d="M10.4 6a2.9 2.9 0 0 1 0 4M12.2 4.3a5.3 5.3 0 0 1 0 7.4"/>' : '<path d="M10.6 6.4l3 3.2M13.6 6.4l-3 3.2"/>') + '</svg></button>' +
    '<button class="icon-btn" data-fin="off" aria-label="Leave Finance mode" title="Leave Finance mode (Esc)">' + FIN_X + '</button></span></div>';
}
/* the maps, by what they are about */
const finMenu = () => '<div class="fin-menu">' + FIN_GROUPS.map(g => '<div><em>' + g + '</em><span>' + FIN_VIEWS.filter(v => v.grp === g).map(v => '<button class="fin-chip" data-fin-view="' + v.id + '" aria-pressed="' + (v.id === over.want) + '">' + v.short + '</button>').join('') + '</span></div>').join('') + '</div>';
/* the chosen measure: the typical country, the middle half, where every country falls along the map's scale, and the five at each end */
function finMeasure(def) {
  const fig = def.eco, S = ecoSpread(fig), n = S.rows.length, N = ECO_NUM[fig];
  if (!n) return '<div class="fin-about"><b>' + esc(def.name) + '</b></div><p class="muted">' + (fig === 'fx' ? 'No exchange-rate service has answered yet, so there is nothing to rank.' : 'No figures are held for this measure.') + '</p>';
  const top = ecoMostly(fig), say = v => (fig === 'fx' ? (Math.abs(v) < 0.05 ? 'Level with the dollar' : (v > 0 ? 'Up ' : 'Down ') + pct(v) + ' on the dollar') : ECO_SAY[fig](v)), mx = 3 + ecoT(def, S.mid) * 280;
  let h = '<div class="fin-about"><b>' + esc(def.name) + '</b><small>' + n + ' countries' + (top ? ', mostly ' + top : '') + '</small></div>' +
    kv([['Typical country', say(S.mid)], ['Middle half of countries', N(S.lo) + ' to ' + N(S.hi)]]) +
    '<svg class="fin-strip" viewBox="0 0 286 30" preserveAspectRatio="none" role="img" aria-label="Where ' + n + ' countries fall, from ' + esc(def.ends[0]) + ' to ' + esc(def.ends[1]) + '">' +
    S.rows.map(r => '<rect x="' + (2.3 + ecoT(def, r[1]) * 280).toFixed(1) + '" y="9" width="1.4" height="21" fill="' + ecoColour(def, r[1]) + '"/>').join('') +
    '<path d="M' + (mx - 4.5).toFixed(1) + ' 0h9l-4.5 6.5z"/></svg><div class="fin-ends"><em>' + def.ends[0] + '</em><em class="mid">typical country</em><em>' + def.ends[1] + '</em></div>';
  const big = S.rows.filter(r => (ecoHeld('people', r[0].code) || [0])[0] > 1e6 && (fig !== 'fx' || Math.abs(r[1]) > 0.05)), hiN = Math.min(5, Math.ceil(big.length / 2)), loN = Math.min(5, big.length - hiN);
  const most = Math.max(...big.slice(0, hiN).concat(big.slice(big.length - loN)).map(r => Math.abs(r[1])), 1e-9);      /* the bar behind a row is its figure's size against the largest of the ten shown */
  const line = r => { const c = ecoColour(def, r[1]); return '<button class="row fin-rank" data-fin-land="' + r[0].code + '" title="' + esc(r[0].name + ': ' + ecoSay(fig, r[0].code, true)) + '"><i class="fin-fill" style="width:' + Math.max(1.5, Math.abs(r[1]) / most * 100).toFixed(1) + '%;background:' + c + '"></i><i class="fin-dot" style="background:' + c + '"></i><span class="t">' + esc(r[0].name) + '</span><span class="v">' + N(r[1]) + '</span></button>'; };
  if (hiN) h += '<h3>Highest<small>' + ECO_UNIT[fig] + '</small></h3>' + big.slice(0, hiN).map(line).join('');
  if (loN) h += '<h3>Lowest</h3>' + big.slice(big.length - loN).reverse().map(line).join('');
  return h + '<p class="muted">Countries of over a million people. Point at any country for its figure; click it for its whole sheet.</p>';
}
/* the world in one place: what it makes in a year, who makes most of it, and how it is doing */
function finWorld() {
  const F = eco.figures, all = Object.keys(F.gdp).map(cc => [cc, F.gdp[cc][0]]).sort((a, b) => b[1] - a[1]), sum = all.reduce((n, r) => n + r[1], 0), ppl = Object.keys(F.people).reduce((n, cc) => n + F.people[cc][0], 0);
  const top = all.slice(0, 6), rest = sum - top.reduce((n, r) => n + r[1], 0), name = cc => (lands.by[cc] || { name: cc }).name, part = v => Math.round(v / sum * 100) + '%', shade = i => (1 - i * 0.13).toFixed(2);
  const gr = Object.keys(F.growth).map(cc => F.growth[cc][0]), hot = Object.keys(F.prices).filter(cc => F.prices[cc][0] > 10).length, jobs = ecoSpread('jobs').mid, lend = ecoSpread('lend').mid;
  return '<h3>The world economy</h3><div class="fin-share" role="img" aria-label="The six largest economies make ' + part(sum - rest) + ' of everything">' + top.map((r, i) => '<i style="flex:' + (r[1] / sum * 100).toFixed(2) + ';opacity:' + shade(i) + '" title="' + esc(name(r[0])) + ': ' + part(r[1]) + '"></i>').join('') + '<i class="rest" style="flex:' + (rest / sum * 100).toFixed(2) + '" title="Everyone else: ' + part(rest) + '"></i></div>' +
    '<div class="fin-grid fin-keys">' + top.map((r, i) => '<div><i style="opacity:' + shade(i) + '"></i><span>' + esc(name(r[0])) + '</span><em>' + part(r[1]) + '</em></div>').join('') + '</div>' +
    kv([['Made in a year', money(sum)], ['People', (ppl / 1e9).toFixed(1) + ' billion'], ['For each person', '$' + num(Math.round(sum / ppl / 100) * 100) + ' a year'], ['Economies growing', gr.filter(v => v > 0).length + ' of ' + gr.length],
      ['Inflation above 10%', hot + (hot === 1 ? ' country' : ' countries')], jobs == null ? null : ['Typical unemployment', pct(jobs)], lend == null ? null : ['Typical bank lending rate', pct(lend)]]) +
    '<p class="muted">Each country’s latest World Bank figure, mostly ' + ecoMostly('gdp') + '. Nothing here is advice.</p>';
}
/* the exchanges: each sitting of the trading day as a row of lights, what happens next, and the day ahead */
const mkCity = m => (m[0] === 'Nasdaq' ? 'Nasdaq' : m[1]);
function finMarkets(now) {
  const ms = (markets.items || []).map(it => [it, marketState(it.m, now)]), cls = s => (s.state === 'open' ? ' on' : s.state === 'break' ? ' br' : '');
  let h = '<h3>Stock exchanges: ' + ms.filter(x => x[1].state === 'open').length + ' of ' + ms.length + ' open</h3><div class="fin-sess">' + FIN_SESS.map(s => {
    const part = ms.filter(x => x[0].lon >= s[1] && x[0].lon < s[2]).sort((a, b) => b[0].lon - a[0].lon);
    return '<div><span>' + s[0] + '</span><em>' + part.filter(x => x[1].state === 'open').length + ' of ' + part.length + ' open</em><div class="fin-segs">' + part.map(x => '<i class="' + cls(x[1]).trim() + '" title="' + esc(mkCity(x[0].m) + ': ' + mkNext(x[1]).toLowerCase()) + '"></i>').join('') + '</div></div>';
  }).join('') + '</div>';
  const order = ms.slice().sort((a, b) => (a[1].state === 'closed') - (b[1].state === 'closed') || a[1].until - b[1].until);
  h += '<div class="fin-list">' + (finance.all ? order : order.slice(0, 8)).map(x => '<button class="row fin-rank" data-fin-mk="' + x[0].id + '" title="' + esc(x[0].m[0]) + '"><i class="fin-dot' + cls(x[1]) + '"></i><span class="t">' + esc(mkCity(x[0].m)) + ' <small>' + x[1].local + '</small></span><span class="v">' + mkNext(x[1]) + '</span></button>').join('') + '</div>' +
    (ms.length > 8 ? '<button class="fin-more" data-fin="all" aria-expanded="' + finance.all + '">' + (finance.all ? 'Show the next eight only' : 'Show all ' + ms.length + ' exchanges') + '</button>' : '');
  { /* the next 24 hours, a quarter of an hour to a step: when each of ten exchanges trades, starting now at the left */
    const W = 228, L = 66, rows = FIN_DAY.map(city => (markets.items || []).find(it => it.m[1] === city && it.m[0] !== 'Nasdaq')).filter(Boolean);
    h += '<h3>The next 24 hours of trading</h3><svg class="fin-day" viewBox="0 0 ' + (W + L) + ' ' + (rows.length * 13 + 15) + '" role="img" aria-label="When ten stock exchanges trade over the next 24 hours">' + rows.map((it, r) => {
      let d = '', run = -1;
      for (let i = 0; i <= 96; i++) { const on = i < 96 && marketState(it.m, now + i * 900000).state === 'open'; if (on && run < 0) run = i; if (!on && run >= 0) { d += '<rect class="on" x="' + (L + run / 96 * W).toFixed(1) + '" y="' + (r * 13 + 3) + '" width="' + ((i - run) / 96 * W).toFixed(1) + '" height="7" rx="2"/>'; run = -1; } }
      return '<text x="0" y="' + (r * 13 + 10) + '">' + esc(it.m[1]) + '</text><rect x="' + L + '" y="' + (r * 13 + 3) + '" width="' + W + '" height="7" rx="2"/>' + d;
    }).join('') + [0, 6, 12, 18, 24].map(hh => '<text class="ax" x="' + (L + hh / 24 * W) + '" y="' + (rows.length * 13 + 13) + '" text-anchor="' + (hh === 0 ? 'start' : hh === 24 ? 'end' : 'middle') + '">' + (hh ? 'in ' + hh + ' h' : 'now') + '</text>').join('') + '</svg>';
  }
  return h;
}
/* currencies and coins; nothing at all when no rate service has answered */
function finMoney() {
  let h = '';
  if (eco.fxNow && eco.fxPast) {
    const uniq = keep => { const seen = {}; return lands.list.map(c => [COUNTRY[c.code][1], fxMove(c.code), (ecoHeld('people', c.code) || [0])[0], c.name]).filter(r => r[1] != null && r[0] !== 'USD' && keep(r) && !seen[r[0]] && (seen[r[0]] = 1)); };
    const mv = uniq(r => Math.abs(r[1]) > 0.5 && r[2] > 5e6).sort((a, b) => b[1] - a[1]), all = uniq(() => true), up = all.filter(r => r[1] > 0.5).length, down = all.filter(r => r[1] < -0.5).length;
    const cell = r => '<div title="' + esc(r[3]) + '"><b>' + r[0] + '</b><span></span><em class="' + (r[1] >= 0 ? 'up' : 'down') + '">' + (r[1] >= 0 ? '+' : '−') + pct(r[1]) + '</em></div>';
    if (mv.length >= 8) h += '<h3>Currencies: the year’s biggest moves</h3><div class="fin-grid">' + mv.slice(0, 4).map((r, i) => cell(r) + cell(mv[mv.length - 1 - i])).join('') + '</div>' +
      '<p class="muted">Of ' + all.length + ' currencies, ' + up + ' gained on the dollar over the year, ' + down + ' lost and ' + (all.length - up - down) + ' moved less than half a percent.</p>';
  }
  if (eco.fxNow) {
    h += '<h3>One US dollar buys</h3><div class="fin-grid">' + FIN_MAJORS.filter(c => eco.fxNow[c]).map(c => { const mv = eco.fxPast && eco.fxPast[c] ? (eco.fxPast[c] / eco.fxNow[c] - 1) * 100 : null;
      return '<div><b>' + c + '</b><span>' + (+eco.fxNow[c]).toLocaleString(undefined, { maximumFractionDigits: eco.fxNow[c] >= 100 ? 0 : eco.fxNow[c] >= 10 ? 2 : 3 }) + '</span>' + (mv == null ? '' : '<em class="' + (mv >= 0 ? 'up' : 'down') + '" title="Against the dollar, over a year">' + (mv >= 0 ? '+' : '−') + pct(mv) + '</em>') + '</div>'; }).join('') + '</div><p class="muted">The last figure is the year’s change against the dollar: blue gained, orange lost.</p>';
  }
  if (eco.coins) h += '<h3>Bitcoin and ether</h3><div class="fin-grid two"><div><b>BTC</b><span>$' + num(Math.round(eco.coins.btc)) + '</span></div><div><b>ETH</b><span>$' + num(Math.round(eco.coins.eth)) + '</span></div></div>';
  return h;
}
/* write a panel only when it has changed, keeping its place and the keyboard's place in it */
function finPut(el, h) {
  if (finance.html[el.id] === h) return;
  const sc = el.querySelector('.fin-scroll'), top = sc ? sc.scrollTop : 0, more = !!sc && sc.classList.contains('more'), a = document.activeElement, at = a && el.contains(a) ? ['fin-view', 'fin-land', 'fin-mk', 'fin-tab', 'fin'].find(k => a.hasAttribute('data-' + k)) : '';
  const again = at && '[data-' + at + '="' + a.getAttribute('data-' + at) + '"]';
  finance.html[el.id] = h; el.innerHTML = h; const now = el.querySelector('.fin-scroll'); if (more) now.classList.add('more'); now.scrollTop = top;      /* the faded foot is carried over, so it does not blink */
  if (again && el.querySelector(again)) el.querySelector(again).focus({ preventScroll: true });
}
function financePaint() {
  if (!finance.on || finance.busy) return;
  const def = overDef(over.want), now = Date.now();
  finPut(finance.el, finHead('eco') + '<div class="fin-scroll scroll">' + finMenu() + (def && def.eco && def.g === 'Economy' ? finMeasure(def) : '') + finWorld() + '</div>');
  finPut(finance.el2, finHead('mk') + '<div class="fin-scroll scroll">' + finMarkets(now) + finMoney() + '<p class="muted">An exchange shows by its regular hours, so a public holiday will not show. Sources and their backups are listed, with their state, in the Sources tab after leaving this mode.</p></div>');
  /* the tape: exchanges open now, the main rates, the coins; written twice so it can run round without a seam */
  const bits = (markets.items || []).filter(it => marketState(it.m, now).state === 'open').slice(0, 8).map(it => '<span><i class="fin-dot on"></i>' + esc(mkCity(it.m)) + ' open</span>')
    .concat(eco.fxNow ? FIN_MAJORS.slice(0, 9).filter(c => eco.fxNow[c]).map(c => '<span><b>USD/' + c + '</b> ' + (+eco.fxNow[c]).toLocaleString(undefined, { maximumFractionDigits: eco.fxNow[c] >= 100 ? 1 : 3 }) + '</span>') : [])
    .concat(eco.coins ? ['<span><b>BTC</b> $' + num(Math.round(eco.coins.btc)) + '</span>', '<span><b>ETH</b> $' + num(Math.round(eco.coins.eth)) + '</span>'] : []);
  const text = bits.join('');
  if (finance.tapeText !== text) { finance.tapeText = text; finance.tape.innerHTML = '<div class="fin-run" style="animation-duration:' + Math.max(30, bits.length * 5) + 's">' + text + text + '</div>'; }
}
/* once a second: keep the exchanges' state fresh, and in Finance mode the panel and the coins */
function financeTick() {
  finance.tick++;
  if (isOn('markets') && (!markets.items || finance.tick % 20 === 0)) loadMarkets();
  if (!finance.on) return;
  if (tour.on) return setFinance(false, true);
  if (finance.tick % 30 === 0) financePaint();
  if (finance.tick % 300 === 0) coinsLoad().then(financePaint);
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-act="tour"]')) { if (finance.on) setFinance(false, true); else financeSettle(); }          /* the tour wants the ordinary globe: give the layers back before it starts, with no ceremony */
  const w = e.target.closest('[data-view]');                                           /* a measure picked from a country's numbers: choose it the way the list in Layers would */
  if (w) { const pick = $('#overlay-pick'); if (pick) { pick.value = w.dataset.view; pick.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  const b = e.target.closest('[data-fin], [data-fin-view], [data-fin-land], [data-fin-mk], [data-fin-tab]');
  if (!b) return;
  if (b.dataset.fin === 'sound') { prefs.finMusic = prefs.finMusic === false; savePrefs(); financeMusic(finance.on && prefs.finMusic); return financePaint(); }
  if (b.dataset.fin === 'all') { finance.all = !finance.all; return financePaint(); }
  if (b.dataset.finTab) { finance.tab = app.dataset.finTab = b.dataset.finTab; return financePaint(); }
  if (b.dataset.fin) return setFinance(b.dataset.fin === 'on');
  if (b.dataset.finView) { finance.view = prefs.finView = b.dataset.finView; savePrefs(); return setOverlay(finance.view); }
  if (b.dataset.finLand) { const c = lands.by[b.dataset.finLand]; return openPlace(c.lat, c.lon, c.name); }
  const it = (markets.items || []).find(x => x.id === b.dataset.finMk); if (it) select(it);
});
/* Escape closes a country's sheet first, and only the next press leaves the mode. The card's own Escape is answered on the way up, at the
   document, before this one at the window, so whether a card was open is read as the key goes down, before anything has answered it. */
let finEscCard = false;
window.addEventListener('keydown', e => { if (e.key === 'Escape') finEscCard = !!selected; }, true);
window.addEventListener('keydown', e => {
  if (tour.on || !boot.entered || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
  if (e.key.toLowerCase() === 't') { if (finance.on) setFinance(false, true); else financeSettle(); }
  if (e.key === '$' || e.key.toLowerCase() === 'g') { e.preventDefault(); setFinance(!finance.on); }
  else if (e.key === 'Escape' && finance.on && !selected && !finEscCard) setFinance(false);
});
$('#tab-guide').insertAdjacentHTML('beforeend', '<h3>Finance mode</h3><ul class="how">' +
  '<li><b>Finance mode</b> (the switch marked Live and Finance<span class="desk">, or the <kbd>G</kbd> key</span>) turns the globe into a map of the world’s money: every country coloured by any of twenty-seven measures, from income, growth and inflation to interest rates, reserves and inequality, with the stock exchanges marked and lit while they trade. It has music of its own; the speaker button in its panel turns that off. Live on the same switch brings the ordinary globe back.</li>' +
  '<li>The same maps are in the Layers tab under Map, beside the NASA views, and <b>Stock exchanges</b> is a layer of its own.</li>' +
  '<li>Figures for countries are the World Bank’s; exchange rates are central banks’ daily reference rates. An exchange shows as open by its regular hours, so a public holiday will not show.</li></ul>' +
  '<h3>Countries in numbers</h3><ul class="how">' +
  '<li>Under <b>Data views</b> in the Layers tab are ' + WORLD_VIEWS.length + ' more maps that colour every country by one figure: ' + WORLD_VIEWS.map(v => v.short.toLowerCase()).join(', ') + '. A note at the top says what each one means and which year it is for; grey means no figure.</li>' +
  '<li>Click any place and open <b>in numbers</b> at the foot of its Country section for all of them at once, each with the country’s place among the others.</li>' +
  '<li>They are the World Bank’s figures, as it gathers them from the United Nations and other agencies. Most are a year or two old, and a copy is built into this page for when the World Bank cannot be reached.</li></ul>');
