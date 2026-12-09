/* ============================================================
   Over the years: how the measure on the globe has moved in the country whose card is open.
   The built-in figures and the maps hold one number per country, the newest. The years before it are asked of the
   World Bank when a card and a country map are open together, one small request per country and measure, and drawn as a line.
   Without an answer the card says so and loses nothing else.
   ============================================================ */
const trend = { held: {} };
const trendSlot = cc => '<div class="trend" data-trend="' + esc(cc) + '" hidden></div>';
/* A line is a list of rows: where along the line (a year, or a year and a fraction for a month), the value drawn, the words for that point,
   and for a currency the rate itself. */
function trendLoad(fig, cc) {
  const key = fig + ':' + cc;
  return trend.held[key] || (trend.held[key] = getJSON('https://api.worldbank.org/v2/country/' + encodeURIComponent(cc) + '/indicator/' + ASSET.economy.codes[fig] + '?format=json&per_page=100&date=1990:' + new Date().getUTCFullYear(), 20000).then(d => {
    if (!Array.isArray(d) || !Array.isArray(d[1])) throw new Error('unexpected answer');
    const sane = ECO_SANE[fig], seen = {};
    return d[1].map(r => [+(r && r.date), r && r.value == null ? NaN : +r.value]).filter(r => r[0] >= 1990 && r[0] <= new Date().getUTCFullYear() && isFinite(r[1]) && r[1] >= sane[0] && r[1] <= sane[1] && !seen[r[0]] && (seen[r[0]] = 1)).sort((a, b) => a[0] - b[0]).map(r => [r[0], r[1], String(r[0])]);
  }).catch(() => { trend.held[key] = null; return null; }));
}
/* A currency against the US dollar, month by month for five years, from Frankfurter (the central banks' reference rates the currency map already uses).
   Asked in its newer layout, one record a month, and failing that in its older one, a table of days; either way the last rate of each month is kept.
   What is drawn is how much of a dollar one unit buys, so that up is stronger, as on the map; what is read out is the rate people quote. */
function trendMoney(cur) {
  const key = 'fx:' + cur;
  if (trend.held[key]) return trend.held[key];
  const from = new Date(Date.now() - 5 * 365.25 * 864e5).toISOString().slice(0, 8) + '01';
  const shape = d => {
    let list = [];
    if (Array.isArray(d)) list = d.filter(r => r && r.base === 'USD' && r.quote === cur).map(r => [String(r.date), +r.rate]);
    else if (d && d.base === 'USD' && d.rates && typeof d.rates === 'object') list = Object.keys(d.rates).map(k => [k, +(d.rates[k] || {})[cur]]);
    const last = {};
    for (const r of list.sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (/^\d{4}-\d\d-\d\d$/.test(r[0]) && isFinite(r[1]) && r[1] > 0 && r[1] < 1e7) last[r[0].slice(0, 7)] = r[1];
    const rows = Object.keys(last).sort().map(m => { const y = +m.slice(0, 4), mo = +m.slice(5, 7); return [y + (mo - 1) / 12, 1 / last[m], MONTHS[mo - 1].slice(0, 3) + ' ' + y, last[m]]; });
    if (rows.length < 6) throw new Error('too few months');
    return rows;
  };
  return (trend.held[key] = getJSON('https://api.frankfurter.dev/v2/rates?base=USD&quotes=' + cur + '&from=' + from + '&group=month', 20000).then(shape)
    .catch(() => getJSON('https://api.frankfurter.dev/v1/' + from + '..?base=USD&symbols=' + cur, 20000).then(shape))
    .catch(() => { trend.held[key] = null; return null; }));
}
/* what a card and a map together call for: a World Bank measure year by year, a currency month by month, or nothing */
function trendKind(def, cc) {
  const fig = def && def.eco, land = lands.by[cc];
  if (!fig || !land) return null;
  if (fig === 'fx') { const cur = (COUNTRY[cc] || [])[1]; return cur && cur !== '---' && cur !== 'USD' && ecoValue('fx', cc) != null ? { id: 'fx:' + cur, cur, land, def } : null; }
  return ASSET.economy.codes[fig] && ECO_SANE[fig] && ecoValue(fig, cc) != null ? { id: fig, fig, land, def } : null;
}
const fxSay = v => (v >= 100 ? num(Math.round(v)) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toPrecision(3));          /* a rate, to the figures people quote it in */
const trendHead = k => '<h3 class="trend-h">' + (k.cur ? esc(k.cur) + ' against the US dollar' : esc(k.def.name) + ' in ' + esc(k.land.name));
/* called whenever the card or the map changes: show the line for this country and this measure, or put the block away */
function trendSync() {
  const el = $('#detail [data-trend]');
  if (!el) return;
  const k = trendKind(overDef(over.want), el.dataset.trend);
  if (!k) { el.hidden = true; el.innerHTML = ''; el.dataset.fig = ''; return; }
  if (el.dataset.fig === k.id) return;
  el.dataset.fig = k.id; el.hidden = false; el.rows = null;
  el.innerHTML = trendHead(k) + (k.cur ? ', month by month' : ', year by year') + '</h3><span class="skel block" style="height:84px"></span>';
  (k.cur ? trendMoney(k.cur) : trendLoad(k.fig, k.land.code)).then(rows => { if (el.isConnected && el.dataset.fig === k.id) trendPaint(el, k, rows); });
}
function trendPaint(el, k, rows) {
  const head = trendHead(k), say = k.cur ? r => fxSay(r[3]) : r => ECO_NUM[k.fig](r[1]);
  if (!rows) {
    el.innerHTML = head + (k.cur ? ', month by month</h3><p class="muted trend-none">Frankfurter did not answer, so the earlier months cannot be shown. The move over the past year is in the list below.</p>'
      : ', year by year</h3><p class="muted trend-none">The World Bank did not answer, so the earlier years cannot be shown. The newest figure is in the list below.</p>');
    return;
  }
  if (rows.length < 3) { el.hidden = true; el.innerHTML = ''; return; }                 /* one or two points make no line */
  const first = rows[0], end = rows[rows.length - 1], x0 = first[0], x1 = end[0];
  let lo = first, hi = first;
  for (const r of rows) { if (r[1] < lo[1]) lo = r; if (r[1] > hi[1]) hi = r; }
  const pad = (hi[1] - lo[1]) * 0.1 || Math.abs(hi[1]) * 0.1 || 1, a = lo[1] - pad, b = hi[1] + pad;
  const X = x => (x1 === x0 ? 50 : (x - x0) / (x1 - x0) * 100), Y = v => 100 - (v - a) / (b - a) * 100;
  const line = rows.map((r, i) => (i ? 'L' : 'M') + X(r[0]).toFixed(2) + ' ' + Y(r[1]).toFixed(2)).join('');
  const zero = a < 0 && b > 0 ? '<path class="trend-zero" d="M0 ' + Y(0).toFixed(2) + 'H100"/>' : '';
  el.rows = rows; el.at = rows.length - 1; el.X = X; el.Y = Y; el.kind = k; el.say = say;
  el.innerHTML = head + '</h3>' +
    '<p class="trend-read"><b></b><span></span></p>' +
    '<div class="trend-plot" tabindex="0" role="slider" aria-label="' + esc((k.cur ? k.cur + ' against the US dollar' : k.def.name + ' in ' + k.land.name) + ', ' + first[2] + ' to ' + end[2] + '. Left and right arrows step along the line.') + '" aria-valuemin="0" aria-valuemax="' + (rows.length - 1) + '">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + zero + '<path class="trend-area" d="' + line + 'L100 100L0 100Z"/><path class="trend-line" d="' + line + '"/></svg><i class="trend-x"></i><b class="trend-dot"></b></div>' +
    '<p class="trend-ends"><span>' + first[2] + '</span><span>' + end[2] + '</span></p>' +
    (k.cur ? '<p class="muted trend-say">Up is a stronger ' + esc(k.cur) + '. Strongest at ' + say(hi) + ' to the dollar in ' + hi[2] + ', weakest at ' + say(lo) + ' in ' + lo[2] + '. Central banks’ rates, from Frankfurter.</p>'
      : '<p class="muted trend-say">Highest ' + say(hi) + ' in ' + hi[2] + ', lowest ' + say(lo) + ' in ' + lo[2] + '. World Bank figures.</p>');
  trendPoint(el, el.at);
}
/* put the marker on one point and read it out */
function trendPoint(el, i) {
  const rows = el.rows; if (!rows) return;
  i = clamp(i, 0, rows.length - 1); el.at = i;
  const k = el.kind, r = rows[i], x = el.X(r[0]), y = el.Y(r[1]), plot = el.querySelector('.trend-plot'), dot = el.querySelector('.trend-dot'), newest = i === rows.length - 1 ? ', the newest on record' : '';
  el.querySelector('.trend-x').style.left = x + '%';
  dot.style.left = x + '%'; dot.style.top = y + '%'; dot.style.background = k.cur ? '#f5f5f7' : ecoColour(k.def, r[1]);
  el.querySelector('.trend-read b').textContent = el.say(r);
  el.querySelector('.trend-read span').textContent = k.cur ? k.cur + ' to the dollar, ' + r[2] + newest : (ECO_UNIT[k.fig] ? ECO_UNIT[k.fig] + ', ' : '') + r[2] + newest;
  plot.setAttribute('aria-valuenow', i); plot.setAttribute('aria-valuetext', r[2] + ': ' + el.say(r) + (k.cur ? ' ' + k.cur + ' to the dollar' : ''));
}
/* the pointer, a finger or the arrow keys pick the year; leaving puts the marker back on the newest */
const trendOf = e => { const p = e.target.closest && e.target.closest('.trend-plot'), el = p && p.closest('[data-trend]'); return el && el.rows ? [el, p] : null; };
function trendAim(e) {
  const t = trendOf(e); if (!t) return;
  const box = t[1].getBoundingClientRect(), rows = t[0].rows, want = rows[0][0] + clamp((e.clientX - box.left) / Math.max(1, box.width), 0, 1) * (rows[rows.length - 1][0] - rows[0][0]);
  let best = 0; for (let i = 1; i < rows.length; i++) if (Math.abs(rows[i][0] - want) < Math.abs(rows[best][0] - want)) best = i;
  trendPoint(t[0], best);
}
detailEl.addEventListener('pointermove', trendAim);
detailEl.addEventListener('pointerdown', trendAim);
detailEl.addEventListener('pointerout', e => { const t = trendOf(e); if (t && e.pointerType === 'mouse' && !t[1].contains(e.relatedTarget)) trendPoint(t[0], t[0].rows.length - 1); });
detailEl.addEventListener('keydown', e => {
  const t = trendOf(e); if (!t) return;
  const n = t[0].rows.length - 1, to = e.key === 'ArrowLeft' ? t[0].at - 1 : e.key === 'ArrowRight' ? t[0].at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n : null;
  if (to == null) return;
  e.preventDefault(); e.stopPropagation(); trendPoint(t[0], to);
});
$('#tab-guide').insertAdjacentHTML('beforeend', '<h3>Over the years</h3><ul class="how"><li>With any country map on the globe, click a country. Its card draws that measure <b>year by year</b> back to 1990, from the World Bank, above the newest figures.</li>' +
  '<li>Move along the line<span class="desk">, or click it and use the left and right arrow keys,</span> to read any year. Pick another measure and the line follows.</li>' +
  '<li>On the <b>Currencies</b> map the line is the country’s currency against the US dollar, month by month for five years. Up is a stronger currency.</li></ul>');
