/* ============================================================
   Over the years: how the measure on the globe has moved in the country whose card is open.
   The built-in figures and the maps hold one number per country, the newest. The years before it are asked of the
   World Bank when a card and a country map are open together, one small request per country and measure, and drawn as a line.
   Without an answer the card says so and loses nothing else.
   ============================================================ */
const trend = { held: {} };
const trendSlot = cc => '<div class="trend" data-trend="' + esc(cc) + '" hidden></div>';
function trendLoad(fig, cc) {
  const key = fig + ':' + cc;
  return trend.held[key] || (trend.held[key] = getJSON('https://api.worldbank.org/v2/country/' + encodeURIComponent(cc) + '/indicator/' + ASSET.economy.codes[fig] + '?format=json&per_page=100&date=1990:' + new Date().getUTCFullYear(), 20000).then(d => {
    if (!Array.isArray(d) || !Array.isArray(d[1])) throw new Error('unexpected answer');
    const sane = ECO_SANE[fig], seen = {};
    return d[1].map(r => [+(r && r.date), r && r.value == null ? NaN : +r.value]).filter(r => r[0] >= 1990 && r[0] <= new Date().getUTCFullYear() && isFinite(r[1]) && r[1] >= sane[0] && r[1] <= sane[1] && !seen[r[0]] && (seen[r[0]] = 1)).sort((a, b) => a[0] - b[0]);
  }).catch(() => { trend.held[key] = null; return null; }));
}
/* called whenever the card or the map changes: show the line for this country and this measure, or put the block away */
function trendSync() {
  const el = $('#detail [data-trend]');
  if (!el) return;
  const cc = el.dataset.trend, def = overDef(over.want), fig = def && def.eco, land = lands.by[cc];
  if (!fig || !land || !ASSET.economy.codes[fig] || !ECO_SANE[fig] || ecoValue(fig, cc) == null) { el.hidden = true; el.innerHTML = ''; el.dataset.fig = ''; return; }
  if (el.dataset.fig === fig) return;
  el.dataset.fig = fig; el.hidden = false; el.rows = null;
  el.innerHTML = '<h3 class="trend-h">' + esc(def.name) + ' in ' + esc(land.name) + ', year by year</h3><span class="skel block" style="height:84px"></span>';
  trendLoad(fig, cc).then(rows => { if (el.isConnected && el.dataset.fig === fig) trendPaint(el, def, land, rows); });
}
function trendPaint(el, def, land, rows) {
  const fig = def.eco, say = ECO_NUM[fig], head = '<h3 class="trend-h">' + esc(def.name) + ' in ' + esc(land.name);
  if (!rows) { el.innerHTML = head + ', year by year</h3><p class="muted trend-none">The World Bank did not answer, so the earlier years cannot be shown. The newest figure is in the list below.</p>'; return; }
  if (rows.length < 3) { el.hidden = true; el.innerHTML = ''; return; }                 /* one or two years make no line */
  const y0 = rows[0][0], y1 = rows[rows.length - 1][0];
  let lo = rows[0], hi = rows[0];
  for (const r of rows) { if (r[1] < lo[1]) lo = r; if (r[1] > hi[1]) hi = r; }
  const pad = (hi[1] - lo[1]) * 0.1 || Math.abs(hi[1]) * 0.1 || 1, a = lo[1] - pad, b = hi[1] + pad;
  const X = y => (y1 === y0 ? 50 : (y - y0) / (y1 - y0) * 100), Y = v => 100 - (v - a) / (b - a) * 100;
  const line = rows.map((r, i) => (i ? 'L' : 'M') + X(r[0]).toFixed(2) + ' ' + Y(r[1]).toFixed(2)).join('');
  const zero = a < 0 && b > 0 ? '<path class="trend-zero" d="M0 ' + Y(0).toFixed(2) + 'H100"/>' : '';
  el.rows = rows; el.at = rows.length - 1; el.X = X; el.Y = Y; el.def = def;
  el.innerHTML = head + '</h3>' +
    '<p class="trend-read"><b></b><span></span></p>' +
    '<div class="trend-plot" tabindex="0" role="slider" aria-label="' + esc(def.name + ' in ' + land.name + ', ' + y0 + ' to ' + y1 + '. Left and right arrows step through the years.') + '" aria-valuemin="' + y0 + '" aria-valuemax="' + y1 + '">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + zero + '<path class="trend-area" d="' + line + 'L100 100L0 100Z"/><path class="trend-line" d="' + line + '"/></svg><i class="trend-x"></i><b class="trend-dot"></b></div>' +
    '<p class="trend-ends"><span>' + y0 + '</span><span>' + y1 + '</span></p>' +
    '<p class="muted trend-say">Highest ' + say(hi[1]) + ' in ' + hi[0] + ', lowest ' + say(lo[1]) + ' in ' + lo[0] + '. World Bank figures.</p>';
  trendPoint(el, el.at);
}
/* put the marker on one year and read it out */
function trendPoint(el, i) {
  const rows = el.rows; if (!rows) return;
  i = clamp(i, 0, rows.length - 1); el.at = i;
  const r = rows[i], x = el.X(r[0]), y = el.Y(r[1]), plot = el.querySelector('.trend-plot'), dot = el.querySelector('.trend-dot');
  el.querySelector('.trend-x').style.left = x + '%';
  dot.style.left = x + '%'; dot.style.top = y + '%'; dot.style.background = ecoColour(el.def, r[1]);
  el.querySelector('.trend-read b').textContent = ECO_NUM[el.def.eco](r[1]);
  el.querySelector('.trend-read span').textContent = (ECO_UNIT[el.def.eco] ? ECO_UNIT[el.def.eco] + ', ' : '') + r[0] + (i === rows.length - 1 ? ', the newest on record' : '');
  plot.setAttribute('aria-valuenow', r[0]); plot.setAttribute('aria-valuetext', r[0] + ': ' + ECO_NUM[el.def.eco](r[1]));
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
  '<li>Move along the line<span class="desk">, or click it and use the left and right arrow keys,</span> to read any year. Pick another measure and the line follows.</li></ul>');
