/* ============================================================
   Interface state
   ============================================================ */
let selected = null;
const dirty = { summary: true, feed: true, news: true, sources: true };
const inspector = $('#inspector'), summaryEl = $('#summary'), detailEl = $('#detail');
const sun = { lat: 0, lon: 0 }, moon = { lat: 0, lon: 0, frac: 0, name: '' };
const PSEUDO = { pastlaunch: 'Recent rocket launch', mostread: 'Most read on Wikipedia', place: 'Place', swx: 'Sun and space weather', flybys: 'Asteroid flybys', swxalert: 'Space weather alert', orbit: 'Everything in orbit', listen: 'Listen', co2: 'Carbon dioxide' };
const kindOf = it => it.kind || (LAYERS[it.layer] ? LAYERS[it.layer].one : PSEUDO[it.layer]) || 'Details';
const extra = {};                                   /* non-marker item lists: extra.swxalert, extra.flybys */
const findItem = (layer, id) => (layers[layer] ? layers[layer].items : []).concat(extra[layer] || []).find(it => String(it.id) === String(id));

function nearestCity(lat, lon) {
  let best = null, bd = 1e9;
  for (const c of CITIES) { const d = gcKm(lat, lon, c[1], c[2]); if (d < bd) { bd = d; best = c; } }
  return bd < 2500 ? (bd < 30 ? 'In ' + best[0] : num(bd) + ' km from ' + best[0]) : null;
}

/* ---------- sources ---------- */
const SOURCES = {
  usgs:   { label: 'USGS', what: 'Earthquakes from the U.S. Geological Survey', url: 'https://earthquake.usgs.gov/earthquakes/map/' },
  eonet:  { label: 'NASA EONET', what: 'Wildfires, storms, volcanoes and sea ice', url: 'https://eonet.gsfc.nasa.gov/' },
  gdacs:  { label: 'GDACS', what: 'UN and EU disaster alerts: cyclones, floods, droughts, volcanoes, fires', url: 'https://www.gdacs.org/' },
  sats:   { label: 'CelesTrak', what: 'Orbits of the space stations and every active satellite', url: 'https://celestrak.org/' },
  swpc:   { label: 'NOAA SWPC', what: 'Aurora forecast, geomagnetic activity, solar wind and space weather alerts', url: 'https://www.swpc.noaa.gov/' },
  ll2:    { label: 'Launch Library', what: 'Upcoming rocket launches and the people in space', url: 'https://thespacedevs.com/llapi' },
  meteo:  { label: 'Open-Meteo', what: 'City weather, the wind field, air quality and place search', url: 'https://open-meteo.com/' },
  osm:    { label: 'OpenStreetMap', what: 'Names for any point you click, from Nominatim', url: 'https://www.openstreetmap.org/copyright', lazy: true },
  wiki:   { label: 'Wikipedia', what: 'World news from the Current events portal, and articles near a place', url: 'https://en.wikipedia.org/wiki/Portal:Current_events' },
  radio:  { label: 'Radio Browser', what: 'Live radio stations around the world', url: 'https://www.radio-browser.info/' },
  jpl:    { label: 'NASA JPL', what: 'Fireballs and asteroid close approaches', url: 'https://cneos.jpl.nasa.gov/' },
  clouds: { label: 'EUMETSAT', what: 'Near-live cloud cover via Matt Eason’s live cloud maps. Contains modified EUMETSAT data.', url: 'https://github.com/matteason/live-cloud-maps' }
};
const CREDITS = [
  ['Natural Earth', 'Land outline and country borders', 'https://www.naturalearthdata.com/'],
  ['NASA Earth Observatory', 'Night lights (Black Marble) and elevation', 'https://earthobservatory.nasa.gov/features/NightLights'],
  ['Peter Bird, 2003', 'Plate boundary model, converted by Hugo Ahlenius, Nordpil', 'https://github.com/fraxen/tectonicplates']
];
function setStatus(key, state, note) {
  const s = SOURCES[key];
  s.state = state; s.note = note || ''; if (state === 'ok') s.at = Date.now();
  dirty.sources = true;
  const dead = ['usgs', 'eonet', 'sats', 'meteo'].every(k => SOURCES[k].state === 'err');
  const b = $('#banner');
  b.hidden = !dead;
  if (dead) b.textContent = 'The live feeds cannot be reached from here. Open this file in your own browser with an internet connection and the data will load.';
}
/* mark a feed as healthy, noting when a backup provider or a saved copy stood in */
function okStatus(src, data) {
  if (data && data.__stale) setStatus(src, 'warn', (data.__why || 'provider unreachable') + ', showing a copy saved ' + ago(data.__stale));
  else setStatus(src, 'ok', SOURCES[src].via ? 'backup: ' + SOURCES[src].via : '');
}
const stateWord = s => (s.state === 'ok' ? (s.note ? s.note + ', ' : '') + (s.at ? 'updated ' + ago(s.at) : 'live') : s.state === 'load' ? (s.at ? 'refreshing' : 'connecting') : s.state === 'err' ? (s.note || 'unreachable')
  : s.state === 'warn' ? s.note : s.state === 'off' ? 'layer is off' : s.lazy ? 'loads on demand' : 'waiting');
function renderSources() {
  const keys = Object.keys(SOURCES);
  let live = 0, bad = 0;
  for (const k of keys) { if (SOURCES[k].state === 'ok') live++; else if (SOURCES[k].state === 'err') bad++; }
  $('#src-summary').innerHTML = '<i class="dot" data-state="' + (bad ? (live ? 'warn' : 'err') : live ? 'ok' : 'load') + '"></i>' + keys.length + ' sources, ' + live + ' live' + (bad ? ', ' + bad + ' unreachable' : '');
  $('#tab-sources').innerHTML = '<p class="hint">Every feed is public and needs no key. A red dot means that provider could not be reached from this browser.</p>' +
    keys.map(k => { const s = SOURCES[k]; return '<a class="src" href="' + esc(s.url) + '" target="_blank" rel="noopener"><i class="dot" data-state="' + (s.state || 'idle') + '"></i><span><span class="t">' + esc(s.label) +
      '<small>' + esc(stateWord(s)) + '</small></span><span class="s">' + esc(s.what) + '</span></span></a>'; }).join('') +
    '<h3>Built-in map data</h3>' + CREDITS.map(c => '<a class="src" href="' + c[2] + '" target="_blank" rel="noopener"><i class="dot" data-state="static"></i><span><span class="t">' + c[0] + '</span><span class="s">' + c[1] + '</span></span></a>').join('');
}

/* ---------- a panel changes in one movement ----------
   A picture of a part of the page as it stands this instant, to lay over the page while it changes underneath: what a panel showed,
   fading out as what it shows now comes in. Nothing in a picture can be pressed, named or found; it plays and loads nothing (video,
   sound and embedded pages are left out of it), its lists stay scrolled where they were, and its charts keep their pixels. The
   outermost element keeps its id, so the stylesheet draws it as it was; it comes after the real one, which the page still finds first. */
function ghostOf(el) {
  const g = el.cloneNode(true);
  g.classList.add('ghost-of'); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.removeAttribute('hidden');
  for (const n of g.querySelectorAll('[id]')) n.removeAttribute('id');
  for (const n of g.querySelectorAll('video, audio, iframe, object, embed')) { const b = document.createElement('div'); b.className = n.className; n.replaceWith(b); }
  const from = el.querySelectorAll('canvas'), to = g.querySelectorAll('canvas');
  to.forEach((c, i) => { try { c.getContext('2d').drawImage(from[i], 0, 0); } catch (e) {} });
  const fa = el.querySelectorAll('select, input, textarea'), fb = g.querySelectorAll('select, input, textarea');          /* a copy does not carry what was chosen or typed */
  fb.forEach((x, i) => { const y = fa[i]; x.removeAttribute('name'); if (!y) return; try { if (y.type === 'checkbox' || y.type === 'radio') x.checked = y.checked; else if (y.type !== 'file') x.value = y.value; } catch (e) {} });          /* no name: a copied choice must never join the real one's group */
  g._tops = [...el.querySelectorAll('.scroll')].map(x => x.scrollTop);          /* read now, while the page is laid out as it stands */
  return g;
}
/* once it is in the page: its lists scrolled as the original's were. A list at the top is left alone, which spares the browser
   laying the picture out there and then (the usual case). */
function ghostScroll(el, g) { const b = g.querySelectorAll('.scroll'); (g._tops || []).forEach((t, i) => { if (t && b[i]) b[i].scrollTop = t; }); }
/* an element about to be hidden: a picture of it fades and sinks a little where it stood, so it leaves as softly as it came */
function fadeAway(el, ms) {
  if (reduceMotion || !el.animate || el.hidden || !el.getClientRects().length) return;
  const g = ghostOf(el); el.after(g); ghostScroll(el, g);
  g.animate([{ opacity: 1 }, { opacity: 0, translate: '0 6px' }], { duration: ms || 200, easing: 'ease-in', fill: 'forwards' }).finished.then(() => g.remove(), () => g.remove());
}
/* The panel on the right shows the summary or a card. When one gives way to the other, or a card to another card, the panel's height
   eases from where it stood to where it now stands, what it showed fades out over the top, and what it shows now fades in. When the
   panel itself comes or goes (a card on a phone, or in Finance mode), it rises a little into place, or a picture of it fades and sinks.
   The change underneath is made at once, so nothing that reads the panel has to wait. A movement still in flight is dropped and the
   next starts from where the panel stands. */
const INSP_MS = 380, INSP_EASE = 'cubic-bezier(.32, .72, 0, 1)';          /* the drawer's curve (foldGroup): quick off the mark, a long soft landing */
/* height: the panel's change of height in flight; arrive: its coming in; ghosts: pictures still fading out */
const insp = { height: null, arrive: null, ghosts: [] };
const inspShown = () => { if (!inspector.getClientRects().length) return false; const cs = getComputedStyle(inspector); return cs.visibility !== 'hidden' && (!!insp.arrive || +cs.opacity > 0.05); };          /* while it is coming in, it counts as there however faint */
/* In Finance mode the panel is only ever a country's sheet: with the sheet closed it goes, and the summary in it must never be seen */
const inspGoing = () => $('#app').classList.contains('finance') && !inspector.classList.contains('has-detail');
const inspNow = () => [detailEl, summaryEl].find(e => e.parentNode === inspector && !e.hidden && e.getClientRects().length) || null;          /* on a phone the summary lives in the sheet, under the card: not the panel's */
/* A card filling in as its data arrives: the changes are made at once, as many as come in the same moment, and just before the next
   picture is drawn the panel eases once from the height it had to the height it has now. */
let growFrom = null;
function inspGrow(change) {
  if (growFrom == null && !reduceMotion && inspector.animate && inspShown()) { growFrom = inspector.getBoundingClientRect().height; requestAnimationFrame(inspGrown); }
  change();
}
function inspGrown() {
  if (growFrom == null) return;
  const h0 = insp.height ? inspector.getBoundingClientRect().height : growFrom; growFrom = null;          /* a movement in flight: from where it has got to */
  if (insp.height) { insp.height.cancel(); insp.height = null; inspector.classList.remove('morphing'); }
  if (!inspShown()) return;
  const h1 = inspector.getBoundingClientRect().height;
  if (Math.abs(h1 - h0) <= 1) return;
  inspector.classList.add('morphing');
  const a = insp.height = inspector.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: INSP_MS, easing: INSP_EASE });
  a.finished.then(() => { if (insp.height === a) { insp.height = null; inspector.classList.remove('morphing'); } }, () => {});
}
/* What the panel shows now comes in: each part fades up from a little below, after a beat, so what was there has mostly gone.
   It is played on the parts themselves, once, so a card that is later drawn again with fresh figures does not fade in again. */
function inspEnter(el) {
  if (reduceMotion || !el.animate) return;
  for (const c of el.children) c.animate([{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: 280, delay: 70, easing: 'ease', fill: 'backwards' });
}
/* change: makes the change, at once. cross: what the panel shows is being replaced (a picture of it fades out, the new comes in);
   without it, only the height eases, and a picture still fading from an earlier change is left to finish. */
function inspMorph(change, cross) {
  const calm = reduceMotion || !inspector.animate, before = !calm && (!!insp.arrive || inspShown());
  const h0 = before ? (growFrom != null ? growFrom : inspector.getBoundingClientRect().height) : 0, was = before && cross ? inspNow() : null;          /* a filling-in not yet drawn: the height on screen is the one it had */
  inspector.classList.remove('insp-gone');
  if (insp.height) { insp.height.cancel(); insp.height = null; inspector.classList.remove('morphing'); }          /* the new movement starts from where the panel stands */
  growFrom = null;          /* a filling-in still waiting for its picture is part of this movement now */
  if (cross) { insp.ghosts.forEach(g => g.remove()); insp.ghosts = []; }
  const pic = was ? ghostOf(was) : null, box = was ? { left: was.offsetLeft, top: was.offsetTop, width: was.offsetWidth, height: was.offsetHeight } : null;
  const shell = was ? inspector.cloneNode(false) : null;          /* the panel itself, empty: what is left when the panel goes */
  change();
  if (calm) return;
  const going = inspGoing(), now = inspNow(), after = !going && inspShown();          /* the one laying out of the new state, which the browser would do before the next picture anyway */
  if (cross && now) inspEnter(now);
  const lay = (g, b) => Object.assign(g.style, { position: 'absolute', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', margin: '0', pointerEvents: 'none' });
  const fade = (g, frames, ms, ease) => { insp.ghosts.push(g); const a = g.animate(frames, { duration: ms, easing: ease, fill: 'forwards' }); a.finished.then(() => { g.remove(); insp.ghosts = insp.ghosts.filter(x => x !== g); }, () => {}); return a; };
  if (before && after) {
    const h1 = inspector.getBoundingClientRect().height;          /* already laid out: costs nothing more */
    if (pic) { lay(pic, box); inspector.appendChild(pic); ghostScroll(was, pic); fade(pic, [{ opacity: 1 }, { opacity: 0 }], 130, 'ease-out'); }
    if (Math.abs(h1 - h0) > 1) {
      inspector.classList.add('morphing');
      const a = insp.height = inspector.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: INSP_MS, easing: INSP_EASE });
      a.finished.then(() => { if (insp.height === a) { insp.height = null; inspector.classList.remove('morphing'); } }, () => {});
    }
  } else if (before && !after) {
    if (insp.arrive) { insp.arrive.cancel(); insp.arrive = null; }
    if (shell && pic) {
      shell.removeAttribute('id'); shell.classList.remove('has-detail', 'morphing'); shell.classList.add('ghost-of'); shell.setAttribute('aria-hidden', 'true'); shell.inert = true;          /* not has-detail: nothing that keys on an open card sees this picture */
      shell.style.height = h0 + 'px'; shell.style.pointerEvents = 'none'; lay(pic, box); shell.appendChild(pic);
      inspector.after(shell); ghostScroll(was, pic);
      const a = fade(shell, [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 10px' }], 220, 'cubic-bezier(.4, 0, 1, 1)');
      if (going) { inspector.classList.add('insp-gone'); const off = () => inspector.classList.remove('insp-gone'); a.finished.then(off, off); }          /* its own fade would show the summary through the picture; by the end it has gone anyway */
    }
  } else if (!before && after) {
    const a = insp.arrive = inspector.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });          /* translate, not transform: it adds to whatever the panel's own state moves it by */
    a.finished.then(() => { if (insp.arrive === a) insp.arrive = null; }, () => {});
  }
}

/* A list drawn afresh (as the summary and the Latest tab are, whenever a feed changes): a row that is still there slides from where
   it stood to where it now stands, a new row fades in, and a row that has gone fades out where it stood. Rows are known by what
   they open (rowKey). The change itself is made at once; nothing moves if nothing moved, if the list is out of sight, or with
   reduced motion asked for. */
const rowKey = r => r.dataset.sel || r.dataset.open || r.dataset.go || r.dataset.planet || r.dataset.act || '';
function flipList(host, change) {
  if (reduceMotion || !host.animate || !host.getClientRects().length) return change();
  const rows = () => host.querySelectorAll('.row'), was = new Map();
  for (const r of rows()) { const k = rowKey(r); if (k) was.set(k, { r, b: r.getBoundingClientRect() }); }
  change();
  if (!was.size) return;
  /* every place is read before anything is set moving, so the page is laid out once; and only rows that are, or were, in
     view are moved or faded in: a long list (Latest is one) would otherwise start an animation for each of its rows */
  const view = (host.closest('.scroll') || host).getBoundingClientRect(), near = b => b.bottom > view.top - 40 && b.top < view.bottom + 40;
  const seen = new Set(), now = [];
  for (const r of rows()) { const k = rowKey(r); if (!k) continue; seen.add(k); now.push([r, was.get(k), r.getBoundingClientRect()]); }
  for (const [r, o, b] of now) {
    if (!o) { if (near(b)) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 90, easing: 'ease', fill: 'backwards' }); continue; }
    const dy = o.b.top - b.top;
    if (Math.abs(dy) > 1 && Math.abs(dy) < 600 && (near(b) || near(o.b))) r.animate([{ translate: '0 ' + dy.toFixed(1) + 'px' }, { translate: '0 0' }], { duration: INSP_MS, easing: INSP_EASE });
  }
  for (const [k, o] of was) {
    if (seen.has(k)) continue;
    const sc = o.r.isConnected ? null : host.querySelector('.scroll') || host; if (!sc) continue;
    const box = sc.getBoundingClientRect(); if (o.b.bottom < box.top || o.b.top > box.bottom) continue;          /* it was out of view: nothing to see go */
    const g = ghostOf(o.r); g.classList.add('row-gone');
    Object.assign(g.style, { position: 'absolute', left: (o.b.left - box.left + sc.scrollLeft) + 'px', top: (o.b.top - box.top + sc.scrollTop) + 'px', width: o.b.width + 'px', height: o.b.height + 'px', margin: '0' });
    sc.appendChild(g);
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(() => g.remove(), () => g.remove());
  }
}

/* ---------- selection ---------- */
function select(item, opts) {
  if (selected && selected !== item && typeof onDeselect === 'function') onDeselect(selected);
  if (item && item.l1 && !item.rec && window.satellite) { try { item.rec = satellite.twoline2satrec(item.l1, item.l2); } catch (e) {} }
  if (item && item.rec && item.lat == null) { const st = satState(item.rec, new Date()); if (st) Object.assign(item, st); }
  const same = item && item === selected;
  selected = item || null;
  $('#reticle').innerHTML = $('#reticle').innerHTML;      /* restart the lock-on animation */
  if (same) { renderDetail(); inspEnter(detailEl); }
  else inspMorph(renderDetail, true);
  markSelectedRows();
  if (item && sheet.tall) setSheet(false);          /* on a phone: back to the short sheet, so the globe shows what was chosen */
  if (item && item.lat != null && !(opts && opts.stay) && !item.sky) flyTo(item.lat, item.lon);      /* a planet is over a place, not at it: flying there would put it behind the camera */
  if (item && typeof onSelect === 'function') onSelect(item);
}
function markSelectedRows() {
  const id = selected ? selected.layer + ':' + selected.id : '';
  $$('[data-sel]').forEach(el => el.classList.toggle('is-sel', el.dataset.sel === id));
}
function applyItems(key, items) {
  layers[key].set(items);
  setCount(key, items.length.toLocaleString());
  if (key === 'other') { const r = $('[data-layer="other"]'); if (r) r.hidden = !items.length; }
  if (selected && selected.layer === key) {
    const again = items.find(it => String(it.id) === String(selected.id));
    if (again) { Object.assign(again, { extraData: selected.extraData }); selected = again; if (!LAYERS[key].small) renderDetail(); }
    else select(null);
  }
  dirty.summary = true; if (FEED_KEYS[key]) dirty.feed = true;
}
const FEED_KEYS = { quakes: 1, fires: 1, storms: 1, volcanoes: 1, ice: 1, other: 1, alerts: 1, warnings: 1, fireballs: 1, launches: 1 };
function setCount(key, text) { const el = $('#count-' + key); if (el) el.textContent = text; }
function setCountLoading(key) { const el = $('#count-' + key); if (el && !/\d/.test(el.textContent)) el.innerHTML = '<i class="spin"></i>'; }
const SK = (w, h) => '<span class="skel" style="width:' + w + 'px' + (h ? ';height:' + h + 'px' : '') + '"></span>';

/* ---------- building blocks ---------- */
function kv(rows) {
  return '<dl class="kv">' + rows.filter(Boolean).map(r => '<div><dt>' + esc(r[0]) + '</dt><dd' + (r[2] ? ' ' + r[2] : '') + '>' + r[1] + '</dd></div>').join('') + '</dl>';
}
const live = k => 'data-live="' + k + '"';
const slotAttr = k => 'data-slot="' + k + '"';
const agoSpan = t => '<span data-t="' + t + '">' + ago(t) + '</span>';
const untilSpan = t => '<span data-until="' + t + '">' + until(t) + '</span>';
function row(item, title, sub, tag) {
  return '<button class="row" data-sel="' + esc(item.layer + ':' + item.id) + '">' + swatch(item.layer) +
    '<span><span class="t">' + title + '</span><span class="s">' + (tag ? esc(tag) + ', ' : '') + sub + '</span></span></button>';
}
const link = (url, text) => (safeUrl(url) ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : '');
function slot(item, name, html) {
  if (selected !== item) return;
  const el = $('[data-slot="' + name + '"]', detailEl);
  if (!el) return;
  /* what was waiting comes in softly, and the card grows to take it in one movement (inspGrow) */
  const waited = !!$('.skel, .spin', el);
  inspGrow(() => { el.innerHTML = html; el.hidden = !html; });
  if (waited && html && !reduceMotion && el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease' });
}
/* a small area chart, e.g. 24 hours of temperature */
function spark(vals, labelFn, dotLast) {
  const w = 280, h = 54, min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), span = max - min || 1;
  const pt = (v, i) => [(i / (vals.length - 1) * (w - 8) + 4).toFixed(1), (h - 14 - (v - min) / span * (h - 26)).toFixed(1)];
  const line = vals.map((v, i) => (i ? 'L' : 'M') + pt(v, i).join(' ')).join(' ');
  const iMax = vals.indexOf(max), iMin = vals.indexOf(min), a = pt(max, iMax), b = pt(min, iMin);
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(labelFn(min) + ' to ' + labelFn(max)) + '">' +
    '<path d="' + line + ' L' + (w - 4) + ' ' + (h - 12) + ' L4 ' + (h - 12) + 'Z" fill="rgba(255,255,255,.07)"/><path d="' + line + '" fill="none" stroke="#f5f5f7" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<circle cx="' + pt(vals[dotLast ? vals.length - 1 : 0], dotLast ? vals.length - 1 : 0)[0] + '" cy="' + pt(vals[dotLast ? vals.length - 1 : 0], dotLast ? vals.length - 1 : 0)[1] + '" r="2.6" fill="#f5f5f7"/>' +
    '<text x="' + clamp(+a[0], 14, w - 14) + '" y="' + (+a[1] - 5) + '" text-anchor="middle">' + esc(labelFn(max)) + '</text>' +
    '<text x="' + clamp(+b[0], 14, w - 14) + '" y="' + (h - 1) + '" text-anchor="middle">' + esc(labelFn(min)) + '</text></svg>';
}
function bars(vals, max, colorFn) {
  const w = 280, h = 56, bw = (w - (vals.length - 1) * 3) / vals.length;
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + vals.map((v, i) => {
    const bh = Math.max(2, v / max * (h - 14));
    return '<rect x="' + (i * (bw + 3)).toFixed(1) + '" y="' + (h - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + colorFn(v) + '"/>' +
      '<text x="' + (i * (bw + 3) + bw / 2).toFixed(1) + '" y="' + (h - bh - 3).toFixed(1) + '" text-anchor="middle">' + v.toFixed(1) + '</text>';
  }).join('') + '</svg>';
}


/* ---------- plain-language explanations ---------- */
const onLand = it => it.layer === 'cities' || isLand(it.lat, it.lon);          /* the land mask is coarse; a named city is always land */
const quakeWord = m => (m < 3 ? 'very small' : m < 4 ? 'minor' : m < 5 ? 'light' : m < 6 ? 'moderate' : m < 7 ? 'strong' : m < 8 ? 'major' : 'great');
const quakeMeaning = m => (m < 3 ? 'Too small for most people to feel. Only instruments notice it.' : m < 4 ? 'Felt by some people nearby. It almost never causes damage.'
  : m < 5 ? 'Felt by most people nearby. It can rattle windows and shelves, but damage is rare.' : m < 6 ? 'Can damage weak buildings close to its centre.'
  : m < 7 ? 'Can cause serious damage in towns and cities near its centre.' : m < 8 ? 'A major earthquake that can cause heavy damage over a wide area.' : 'One of the largest kinds of earthquake, able to destroy communities near its centre.');
function tnt(m) {
  const tons = Math.pow(10, 1.5 * m + 4.8) / 4.184e9;
  return tons < 1 ? num(tons * 1000) + ' kg' : tons < 1000 ? num(tons) + ' tonnes' : tons < 1e6 ? (tons / 1000).toFixed(tons < 1e4 ? 1 : 0) + ' thousand tonnes' : (tons / 1e6).toFixed(tons < 1e7 ? 1 : 0) + ' million tonnes';
}
const stormClass = k => (k < 34 ? 'Tropical depression: an organised storm with winds under 63 km/h.' : k < 64 ? 'Tropical storm: strong enough to be given a name, with winds of 63 to 118 km/h.'
  : 'Category ' + (k < 83 ? 1 : k < 96 ? 2 : k < 113 ? 3 : k < 137 ? 4 : 5) + ' on the five-step hurricane scale' + (k >= 96 ? ', which counts as a major storm.' : '.'));
function orbitWord(rec) {
  const revs = rec.no * 1440 / (2 * Math.PI);
  return revs > 11.25 ? 'Low Earth orbit: close to the planet, circling it about ' + Math.round(revs) + ' times a day.' : revs > 1.1 ? 'Medium Earth orbit: far above the space stations, circling about ' + revs.toFixed(1) + ' times a day.'
    : revs > 0.9 ? 'Geostationary orbit: it circles once a day, in step with the Earth’s spin, so it stays over one region.' : 'A very high orbit, taking more than a day to go round once.';
}
function explain(it) {
  const L = LAYERS[it.layer];
  switch (it.layer) {
    case 'quakes': return cap(quakeWord(it.mag)) + ' earthquake. ' + quakeMeaning(it.mag) + ' It released about as much energy as ' + tnt(it.mag) + ' of TNT.';
    case 'storms': return (it.magUnit === 'kts' && it.mag != null ? stormClass(it.mag) + ' ' : '') + L.about;
    case 'alerts': return L.about;
    case 'stations': return it.id === 25544 ? 'A laboratory about the size of a football pitch where astronauts live and work. It circles the Earth roughly 16 times a day, fast enough to cross a continent in minutes.'
      : 'China’s space station, usually home to three astronauts. Like the ISS it circles the Earth roughly 16 times a day.';
    case 'launches': return 'A rocket scheduled to lift off from this pad. Launch times often slip because of weather or technical checks, so the countdown can change.';
    case 'news': return 'A summary written by Wikipedia editors for its Current events page. The marker sits on the first place the story mentions, which can be approximate.';
    case 'radio': return 'A live internet stream from this station. You will hear static while it tunes in. Once you are listening, clicking another station switches to it.';
    case 'place': case 'cities': return 'Live conditions for this spot. Air quality uses the US index: under 50 is good, 51 to 100 is acceptable, and above 150 is unhealthy for everyone.';
    case 'flybys': return 'Distances are given in Moon distances: 1 is as far away as the Moon (384,000 km).';
    case 'debris': case 'rockets': return junkStory(it) + (it.rec ? ' ' + orbitWord(it.rec) : '');
    case 'nuclear': return nukeExplain(it);
    case 'sounds': return 'A recording uploaded to iNaturalist and identified by its community. You will hear static while it loads.';
    default: return SAT_KEYS.includes(it.layer) ? L.about + (it.rec ? ' ' + orbitWord(it.rec) : '') : it.explain || (L ? L.about : '');
  }
}
function renderGuide() {
  let h = '<p class="hint">FarSight is the planet as it is right now, seen from far enough off to take all of it in. Below: what everything on the globe means, in plain words.</p>' +
    '<h3>Getting around</h3><ul class="how">' +
    '<li><b>Drag</b> to turn the globe. <b>Scroll</b> or pinch to zoom. Double-click to zoom in on a spot.</li>' +
    '<li><b>Click any marker</b> to see what it is. A marker that pulses is new or urgent.</li>' +
    '<li><b>Click any place</b> on land or sea for its weather, local time and what is happening nearby.</li>' +
    '<li><b>Search</b> for a city, a country or a satellite by name.</li>' +
    '<li>In <b>Layers</b>, click a group’s name to fold it into one row of its markers, and again to open it out. A folded marker still switches its layer on and off. Hold <b>Alt</b> as you click to fold or open every group, or search for “fold”.</li>' +
    '<li>Satellites crowd the sky, so click them where they show against black space, or find one by name.</li>' +
    '<li>The dark half of the globe is where it is night right now.</li></ul>';
  for (const g of GROUPS) {
    h += '<h3>' + g[1] + '</h3>';
    for (const key of Object.keys(LAYERS)) { const L = LAYERS[key]; if (L.g === g[0] && key !== 'other') h += '<div class="guide">' + swatch(key) + '<span><b>' + L.name + '</b>' + esc(L.about) + '</span></div>'; }
  }
  $('#tab-guide').innerHTML = h;
}
renderGuide();
/* The Guide is long, so each part of it folds away under its heading and the page opens as a list of what is in it.
   The parts are written where their subjects live (the tour's in 88-tour.js, the sky's in 89-cinema.js, and so on), each as a
   heading and what follows it; once every one has been added, this gathers them: how to use the page first, then what each
   kind of marker means. GUIDE_ORDER is the order of the first; only the first part starts open. */
const GUIDE_ORDER = ['Getting around', 'The live tour', 'Finance mode', 'The sky', 'Reading the orbit', 'NASA satellite views', 'Countries in numbers', 'Power and pipelines', 'Listening', 'Pictures, links and keys'];
function guideFold() {
  const box = $('#tab-guide'), how = [], what = []; let sec = null;
  for (const el of [...box.children]) {
    if (el.tagName === 'H3') { sec = document.createElement('details'); sec.className = 'gsec'; sec.innerHTML = '<summary><span>' + el.innerHTML + '</span><i aria-hidden="true"></i></summary>'; el.remove(); sec.open = !how.length && !what.length; how.push(sec); }
    else if (sec) { sec.appendChild(el); if (el.classList.contains('guide') && how[how.length - 1] === sec) what.push(how.pop()); }
  }
  for (const d of what) { const n = d.querySelectorAll('.guide').length; d.querySelector('summary span').insertAdjacentHTML('afterend', '<small>' + n + (n === 1 ? ' layer' : ' layers') + '</small>'); }
  const rank = d => { const k = GUIDE_ORDER.indexOf(d.querySelector('summary span').textContent); return k < 0 ? 99 : k; };
  how.sort((a, b) => rank(a) - rank(b)); how.forEach((d, k) => { d.open = !k; });          /* a stable sort: a part this list does not name keeps its place after those it does */
  const part = (label, list) => { if (!list.length) return; const p = document.createElement('p'); p.className = 'gpart'; p.textContent = label; box.appendChild(p); list.forEach(d => box.appendChild(d)); };
  part('Using FarSight', how); part('What is on the globe', what);
}
/* open the part of the Guide that holds something, and bring that part's heading to the top of the panel */
function guideShow(el) {
  const box = $('#tab-guide'), sec = el && el.closest('.gsec'); if (!sec) return;
  sec.open = true;
  box.scrollTop += sec.getBoundingClientRect().top - box.getBoundingClientRect().top - 6;
}

/* ---------- detail views ---------- */
const kpWord = k => (k >= 9 ? 'Extreme storm (G5)' : k >= 8 ? 'Severe storm (G4)' : k >= 7 ? 'Strong storm (G3)' : k >= 6 ? 'Moderate storm (G2)' : k >= 5 ? 'Minor storm (G1)' : k >= 4 ? 'Active' : k >= 3 ? 'Unsettled' : 'Quiet');
const kpColor = k => (k >= 7 ? '#ff453a' : k >= 5 ? '#ff9f0a' : k >= 4 ? '#ffd60a' : '#30d158');

const DETAILS = {
  quakes(it) {
    return {
      title: '<div class="big">M ' + it.mag.toFixed(1) + '</div><p>' + esc(it.place) + '</p>' +
        '<div class="scale" aria-hidden="true"><i style="left:' + clamp(it.mag / 9 * 100, 0, 100).toFixed(1) + '%"></i></div>',
      rows: [
        ['Strength', cap(quakeWord(it.mag))],
        ['When', esc(fmtTime(it.time)) + ' (' + agoSpan(it.time) + ')'],
        ['Depth', it.depth == null ? 'Unknown' : it.depth.toFixed(1) + ' km' + (it.depth < 70 ? ', shallow, so shaking is stronger' : it.depth < 300 ? ', intermediate' : ', deep, so shaking is weaker')],
        ['Location', esc(fmtLL(it.lat, it.lon))],
        nearestCity(it.lat, it.lon) ? ['Nearest big city', esc(nearestCity(it.lat, it.lon))] : null,
        it.felt ? ['Felt reports', num(it.felt)] : null,
        it.alert ? ['Impact alert', '<span class="chip" style="--c:' + ({ green: '#30d158', yellow: '#ffd60a', orange: '#ff9f0a', red: '#ff453a' }[it.alert] || '#8e8e93') + '">' + esc(cap(it.alert)) + '</span>'] : null,
        it.tsunami ? ['Tsunami', 'Check tsunami.gov for advisories'] : null,
        it.sig ? ['Significance', num(it.sig) + ' of 1,000'] : null,
        ['Review status', esc(cap(it.status || 'unknown'))]
      ],
      actions: link(it.url, /seismicportal/.test(it.url || '') ? 'Open on EMSC' : 'Open on USGS')
    };
  },
  event(it) {
    return {
      title: '<div class="big word">' + esc(it.title) + '</div>',
      rows: [
        ['Last reported', esc(fmtTime(it.time)) + ' (' + agoSpan(it.time) + ')'],
        ['Location', esc(fmtLL(it.lat, it.lon))],
        nearestCity(it.lat, it.lon) ? ['Nearest big city', esc(nearestCity(it.lat, it.lon))] : null,
        it.mag != null ? [it.magUnit === 'kts' ? 'Wind speed' : it.magUnit === 'acres' ? 'Area burned' : 'Size',
          it.magUnit === 'kts' ? num(it.mag) + ' kts (' + num(it.mag * 1.852) + ' km/h)' : num(it.mag) + ' ' + esc(it.magUnit || '')] : null,
        it.track && it.track.length > 1 ? ['Tracked positions', String(it.track.length)] : null
      ],
      actions: (it.sources || []).map(s => link(s.url, 'Source: ' + s.id)).join('')
    };
  },
  alerts(it) {
    return {
      title: '<div class="big word">' + esc(it.title) + '</div>' + (it.desc ? '<p>' + esc(it.desc) + '</p>' : ''),
      rows: [
        ['Alert level', '<span class="chip" style="--c:' + (it.level === 'Red' ? '#ff453a' : '#ff9f0a') + '">' + esc(it.level) + '</span>'],
        it.severity ? ['Severity', esc(it.severity)] : null,
        it.country ? ['Where', esc(it.country)] : null,
        ['Started', esc(fmtTime(it.from))],
        ['Last update', esc(fmtTime(it.time)) + ' (' + agoSpan(it.time) + ')'],
        ['Location', esc(fmtLL(it.lat, it.lon))]
      ],
      actions: link(it.url, 'Open the GDACS report')
    };
  },
  fireballs(it) {
    return {
      title: '<div class="big word">Fireball over ' + esc(isLand(it.lat, it.lon) ? 'land' : 'the ocean') + '</div><p>A meteor bright enough to be picked up by US government sensors.</p>',
      rows: [
        ['When', esc(fmtTime(it.time)) + ' (' + agoSpan(it.time) + ')'],
        ['Location', esc(fmtLL(it.lat, it.lon))],
        nearestCity(it.lat, it.lon) ? ['Nearest big city', esc(nearestCity(it.lat, it.lon))] : null,
        it.impact != null ? ['Impact energy', it.impact + ' kt of TNT'] : null,
        it.alt != null ? ['Exploded at', it.alt + ' km up'] : null,
        it.vel != null ? ['Speed', it.vel + ' km/s'] : null
      ],
      actions: link('https://cneos.jpl.nasa.gov/fireballs/', 'Open the NASA fireball log')
    };
  },
  stations(it) {
    const crew = space.people;
    return {
      title: '<div class="big word">' + esc(it.title) + '</div><p>Position computed live from its published orbit.</p>',
      rows: [
        ['Over', SK(120), live('sel-pos')], ['Altitude', SK(60), live('sel-alt')], ['Speed', SK(80), live('sel-speed')], ['Lighting', SK(80), live('sel-light')],
        ['One orbit takes', it.period ? it.period.toFixed(1) + ' min' : 'About 92 min'],
        it.epoch ? ['Orbit data from', agoSpan(it.epoch)] : null
      ],
      extra: (it.id === 25544 ? '<div ' + slotAttr('docked') + '><h3>Docked right now</h3><ul class="plain"><li>' + SK(150) + SK(60) + '</li><li>' + SK(120) + SK(60) + '</li></ul></div>' : '') +
        (crew && crew.length ? '<h3>' + crew.length + ' people in space right now</h3><ul class="plain">' + crew.map(p => '<li>' + esc(p.name) + '<small>' + esc(p.agency) + '</small></li>').join('') + '</ul>' : ''),
      actions: it.id === 25544 ? link('https://spotthestation.nasa.gov/', 'See it from your city') : ''
    };
  },
  sat(it) {
    const r = it.rec || { no: 1, inclo: 0 };
    const yr = /^\d\d/.test(it.intl || '') ? (+it.intl.slice(0, 2) < 57 ? 2000 : 1900) + +it.intl.slice(0, 2) : null;
    return {
      title: '<div class="big word">' + esc(it.title) + '</div>',
      rows: [
        ['Over', SK(120), live('sel-pos')], ['Altitude', SK(60), live('sel-alt')], ['Speed', SK(80), live('sel-speed')], ['Lighting', SK(80), live('sel-light')],
        ['One orbit takes', (2 * Math.PI / r.no).toFixed(1) + ' min'],
        it.rec ? ['Lowest and highest point', orbitSpan(r)] : null,
        it.rec ? ['Orbit last measured', agoSpan(recEpoch(r))] : null,
        ['Tilt of the orbit', (r.inclo * R2D).toFixed(1) + '°' + (r.inclo * R2D > 96 && r.inclo * R2D < 102 ? ', passing near both poles' : r.inclo * R2D < 12 ? ', staying near the equator' : '')],
        ['Kind', SK(110), slotAttr('sc-kind')],
        ['Owner', SK(120), slotAttr('sc-owner')],
        ['Launched', yr ? String(yr) : SK(90), slotAttr('sc-launch')],
        ['Size', SK(80), slotAttr('sc-size')],
        ['Catalogue number', esc(it.id)]
      ],
      actions: '<button class="btn" data-open="orbit">Everything in orbit</button>' + link('https://www.n2yo.com/satellite/?s=' + encodeURIComponent(it.id), 'Open on N2YO')
    };
  },
  launches(it) {
    return {
      title: (it.img ? '<img class="thumb" src="' + esc(it.img) + '" alt="" loading="lazy">' : '') + '<div class="big word">' + esc(it.title) + '</div>' +
        '<p class="count mono">' + untilSpan(it.time) + '</p>' + (it.desc ? '<p>' + esc(it.desc) + '</p>' : ''),
      rows: [
        ['Lift-off', esc(fmtTime(it.time))],
        ['Status', esc(it.status || 'Unknown')],
        it.provider ? ['Operator', esc(it.provider)] : null,
        it.rocket ? ['Rocket', esc(it.rocket)] : null,
        it.orbit ? ['Target orbit', esc(it.orbit)] : null,
        ['Pad', esc(it.pad || 'Unknown')],
        it.site ? ['Site', esc(it.site)] : null
      ],
      actions: link(it.video, 'Watch') + link(it.info, 'Mission page')
    };
  },
  news(it) {
    return {
      title: '<div class="big word news">' + esc(it.title) + '</div>',
      rows: [
        ['Topic', esc(it.cat || 'World')],
        ['Listed', esc(it.dateLabel)],
        it.lat != null ? ['Placed at', esc(it.placeName || fmtLL(it.lat, it.lon))] : ['Placed at', 'No location found for this story']
      ],
      extra: it.links.length ? '<h3>Background on Wikipedia</h3><div class="links">' + it.links.slice(0, 6).map(l => link('https://en.wikipedia.org/wiki/' + encodeURIComponent(l.replace(/ /g, '_')), l)).join('') + '</div>' : '',
      actions: link(it.src && it.src.url, 'Read the report' + (it.src && it.src.name ? ' at ' + it.src.name : ''))
    };
  },
  radio(it) {
    const tags = String(it.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 5);
    const near = layers.radio.items.filter(x => x !== it).map(x => [gcKm(it.lat, it.lon, x.lat, x.lon), x]).sort((a, b) => a[0] - b[0]).slice(0, 4);
    return {
      title: '<div class="station">' + (it.icon ? '<img class="logo" src="' + esc(it.icon) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '<div><div class="big word">' + esc(it.title) + '</div><p>' + esc([it.state, it.country].filter(Boolean).join(', ') || 'Radio station') + '</p></div></div>' +
        '<div class="tuner"><button class="btn primary" id="radio-play">Listen live</button><span class="eq" id="radio-eq" data-state="idle"><i></i><i></i><i></i><i></i></span><span class="muted" id="radio-state"></span></div>' +
        (tags.length ? '<div class="chips">' + tags.map(t => '<span class="chip plain">' + esc(t) + '</span>').join('') + '</div>' : ''),
      rows: [
        ['Stream', esc([it.codec, it.bitrate ? it.bitrate + ' kbps' : ''].filter(Boolean).join(', ') || 'Unknown')],
        it.lang ? ['Language', esc(cap(it.lang.split(',')[0]))] : null,
        it.clicks ? ['Played', num(it.clicks) + ' times in the past day'] : null,
        ['There right now', SK(150), slotAttr('there')],
        ['Location', esc(fmtLL(it.lat, it.lon))]
      ],
      extra: near.length ? '<h3>Stations nearby</h3>' + near.map(n => row(n[1], esc(n[1].title), num(n[0]) + ' km away', n[1].country)).join('') : '',
      actions: '<button class="btn" data-open="listen">More to hear</button>' + link(it.home, 'Station website')
    };
  },
  place(it) {
    return {
      title: '<div class="big word" ' + slotAttr('pname') + '>' + (it.title ? esc(it.title) : SK(190, 24)) + '</div><p ' + slotAttr('psub') + '>' + esc(it.sub || fmtLL(it.lat, it.lon)) + '</p><p class="about" ' + slotAttr('pabout') + ' hidden></p>' + (finance.on ? ecoSheet(it) : '') +
        '<div ' + slotAttr('wx') + '><div class="wx-now">' + SK(86, 40) + '<span>' + SK(130) + '<br>' + SK(190) + '</span></div><span class="skel block" style="height:58px;margin-top:14px"></span></div>',
      rows: [
        ['Local time', SK(110), slotAttr('ptime')],
        ['Today', SK(170), slotAttr('ptoday')],
        ['Wind', SK(120), slotAttr('pwind')],
        ['Sun', SK(140), live('place-sun')],
        ['Sunrise and sunset', SK(110), slotAttr('psunrise')],
        ['Air quality', SK(120), slotAttr('paqi')],
        ['UV index', SK(70), slotAttr('puv')],
        onLand(it) ? ['Elevation', SK(120), slotAttr('pelev')] : ['Sea', SK(130), slotAttr('psea')],
        onLand(it) ? ['Bedrock', SK(170), slotAttr('pgeo')] : null,
        ['Space Station', SK(100), live('place-iss')],
        aurora.ready && Math.abs(it.lat) > 45 ? ['Aurora chance', Math.round(aurora.at(it.lat, it.lon)) + '%'] : null,
        ['Coordinates', esc(fmtLL(it.lat, it.lon))]
      ],
      extra: '<div ' + slotAttr('pweek') + '></div><div ' + slotAttr('ppass') + '></div><div ' + slotAttr('pnear') + '></div><div ' + slotAttr('pphotos') + '></div><div ' + slotAttr('pcountry') + '>' + (onLand(it) ? '<h3>Country</h3><span class="skel block" style="height:40px"></span>' : '') + '</div><div ' + slotAttr('pwiki') + '>' + (onLand(it) ? '<h3>Nearby on Wikipedia</h3><div class="links">' + SK(96, 28) + SK(130, 28) + SK(80, 28) + '</div>' : '') + '</div>'
    };
  },
  swx() {
    const k = space.kp || [];
    return {
      title: '<div class="big">Kp ' + (k.length ? k[k.length - 1].kp.toFixed(1) : '–') + '</div><p>' + (k.length ? kpWord(k[k.length - 1].kp) + ' geomagnetic conditions. ' : '') +
        'Kp runs from 0 to 9. From about 5 upward the aurora reaches lower latitudes and radio and GPS can be disturbed.</p>' +
        (k.length ? '<h3>Last ' + Math.min(8, k.length) * 3 + ' hours</h3>' + bars(k.slice(-8).map(o => o.kp), 9, kpColor) : ''),
      rows: [
        space.wind ? ['Solar wind speed', num(space.wind) + ' km/s' + (space.wind > 600 ? ' (fast)' : space.wind > 450 ? ' (elevated)' : ' (calm)')] : null,
        aurora.ready ? ['Peak aurora chance', Math.round(aurora.max) + '%'] : null
      ],
      extra: (extra.swxalert || []).length ? '<h3>Recent alerts from NOAA</h3>' + extra.swxalert.slice(0, 8).map(a => row(a, esc(a.title), agoSpan(a.time))).join('') : '',
      actions: link('https://www.swpc.noaa.gov/', 'Open NOAA space weather')
    };
  },
  swxalert(it) {
    return { title: '<div class="big word">' + esc(it.title) + '</div>', rows: [['Issued', esc(fmtTime(it.time)) + ' (' + agoSpan(it.time) + ')']], extra: '<pre class="msg">' + esc(it.message) + '</pre>', actions: link('https://www.swpc.noaa.gov/products/alerts-watches-and-warnings', 'All NOAA alerts') };
  },
  flybys() {
    const f = extra.flybys || [];
    return {
      title: '<div class="big">' + f.length + '</div><p>Asteroids passing within 7.5 million km of Earth over the next ten days. None of them is a threat.</p>',
      rows: [],
      extra: '<table class="tbl"><thead><tr><th>Asteroid</th><th>When</th><th>Distance</th><th>Size</th></tr></thead><tbody>' + f.map(a =>
        '<tr><td>' + esc(a.name) + '</td><td>' + esc(new Date(a.time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })) + '</td><td>' + a.ld.toFixed(1) + ' × Moon</td><td>~' + num(a.size) + ' m</td></tr>').join('') + '</tbody></table>',
      actions: link('https://cneos.jpl.nasa.gov/ca/', 'Open NASA close approaches')
    };
  }
};
function detailFor(it) {
  if (DETAILS[it.layer]) return DETAILS[it.layer](it);
  if (it.layer === 'cities') return DETAILS.place(it);
  if (SAT_KEYS.includes(it.layer)) return DETAILS.sat(it);
  return DETAILS.event(it);
}
function renderDetail() {
  inspector.classList.toggle('has-detail', !!selected);
  detailEl.hidden = !selected;
  if (!selected) { detailEl.innerHTML = ''; return; }
  const it = selected, d = detailFor(it);
  detailEl.innerHTML = '<div class="insp-head"><span class="type">' + swatch(it.layer) + esc(kindOf(it)) + '</span><span class="tools">' +
    (it.lat != null ? '<button class="icon-btn" id="insp-fly" aria-label="Centre on the globe" title="Centre on the globe"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="4.2"/><path d="M8 1v2.6M8 12.4V15M1 8h2.6M12.4 8H15"/></svg></button>' : '') +
    '<button class="icon-btn" id="insp-close" aria-label="Close details" title="Close"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg></button></span></div>' +
    '<div class="scroll"><div class="insp-title">' + d.title + '</div>' + (explain(it) ? '<p class="explain">' + esc(explain(it)) + '</p>' : '') + (d.rows.filter(Boolean).length ? kv(d.rows) : '') + (d.extra || '') + (d.actions ? '<div class="insp-actions">' + d.actions + '</div>' : '') + '</div>';
  if (it.layer === 'radio' || it.layer === 'sounds') paintRadio();
  refreshLive();
  trendSync();
}

/* ---------- "Right now" summary ----------
   The top of the panel is six figures, each beside a small picture of its own data: earthquakes and fire hotspots by the hour (or
   by the window chosen for earthquakes), the Kp index for the last day in three-hour steps, what is in orbit and what is happening
   by kind, and the people in space by agency. The figures and their pictures are made once and changed in place as feeds arrive,
   so a bar grows or shrinks to its new height instead of being drawn again. Below them the rows are written afresh (flipList). */
const PULSE = [['quakes', 'Earthquakes'], ['fires', 'Fire hotspots'], ['orbit', 'In orbit', 'orbit', 'Everything in orbit'], ['events', 'Active events'], ['kp', 'Kp index', 'swx', 'Space weather'], ['people', 'In space']];
const agoShort = t => { const s = (Date.now() - t) / 1000; if (s < 0) return untilShort(t); if (s < 45) return 'now'; if (s < 5400) return Math.max(1, Math.round(s / 60)) + ' min'; if (s < 129600) return Math.round(s / 3600) + ' h'; return Math.round(s / 86400) + ' d'; };
const untilShort = t => { const s = (t - Date.now()) / 1000; if (s <= 0) return 'now'; if (s < 5400) return 'in ' + Math.max(1, Math.round(s / 60)) + ' min'; if (s < 129600) return 'in ' + Math.round(s / 3600) + ' h'; return 'in ' + Math.round(s / 86400) + ' d'; };
const agoAt = t => '<span data-ts="' + t + '">' + agoShort(t) + '</span>', untilAt = t => '<span data-us="' + t + '">' + untilShort(t) + '</span>';
/* a row of the summary with its time at the right, in figures */
function rowAt(item, title, sub, when) {
  return '<button class="row at" data-sel="' + esc(item.layer + ':' + item.id) + '">' + swatch(item.layer) +
    '<span><span class="t">' + title + '</span><span class="s">' + sub + '</span></span><span class="when mono">' + when + '</span></button>';
}
const lowFirst = w => w.charAt(0).toLowerCase() + w.slice(1);          /* 'Strong storm (G3)' reads 'strong storm (G3)' after a comma */
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
/* the parts of the panel that stay: written once, then changed in place */
function summaryFrame() {
  if (summaryEl.dataset.built) return;
  summaryEl.dataset.built = '1';
  summaryEl.innerHTML = '<div class="insp-head now-head"><h2>Right now</h2><span class="now-span"></span></div><div class="scroll"><div class="pulse">' +
    PULSE.map(([k, name, open, say]) => '<' + (open ? 'button data-open="' + open + '" title="' + say + '"' : 'div') + ' class="pf" data-pf="' + k + '"><span class="pf-k"><span class="pf-n">' + name + '</span><span class="pf-s"></span></span>' +
      '<span class="pf-c ' + (k === 'orbit' || k === 'events' ? 'stack' : k === 'people' ? 'dots' : 'bars' + (k === 'kp' ? ' kp' : '')) + '" role="img"></span><span class="pf-v mono"></span></' + (open ? 'button' : 'div') + '>').join('') +
    '</div><div class="now-list"></div></div>';
}
/* what each figure says and shows, worked out from what the page holds */
function pulseData() {
  const now = Date.now(), st = nowStats(), out = {};
  const win = { hour: [12, 3e5, 'past hour, by 5 minutes', 'in a 5-minute spell'], week: [7, 864e5, 'past week, by the day', 'on one day'] }[prefs.win] || [24, 36e5, 'past day, by the hour', 'in one hour'];
  const bins = (items, n, w) => { const b = new Array(n).fill(0); for (const it of items) { const i = n - 1 - Math.floor((now - it.time) / w); if (i >= 0 && i < n) b[i]++; } return b; };
  const most = b => Math.max(0, ...b);
  if (layers.quakes.on) { const b = bins(layers.quakes.items, win[0], win[1]); out.quakes = { v: st.quakes.toLocaleString(), s: win[2], bars: b, say: st.quakes.toLocaleString() + ' earthquakes, ' + win[2] + '; at most ' + most(b) + ' ' + win[3] }; }
  else out.quakes = { v: '–', s: 'layer is off', bars: new Array(win[0]).fill(0) };
  if (layers.hotspots.on && layers.hotspots.items.length) { const b = bins(layers.hotspots.items, 24, 36e5); out.fires = { v: st.fires.toLocaleString(), s: 'as the satellites pass', bars: b, say: st.fires.toLocaleString() + ' fire hotspots in the past 24 hours, seen hour by hour as the satellites passed over; at most ' + most(b) + ' in one hour' }; }
  else out.fires = { v: '–', s: layers.hotspots.on ? 'past 24 hours' : 'layer is off', bars: new Array(24).fill(0) };
  const fam = [['working', ['constel', 'nav', 'geo', 'sats', 'stations'], '#e5e5ea'], ['Starlink', ['starlink'], LAYERS.starlink.color], ['dead', ['dead'], LAYERS.dead.color], ['debris', ['debris'], LAYERS.debris.color], ['stages', ['rockets'], LAYERS.rockets.color]]
    .map(([n, ks, c]) => [n, ks.reduce((t, k) => t + (layers[k] && layers[k].on ? layers[k].items.length : 0), 0), c]).filter(f => f[1] > 0);
  out.orbit = st.sats ? { v: st.sats.toLocaleString(), s: andList(fam.map(f => f[0])), parts: fam, say: st.sats.toLocaleString() + ' things in orbit: ' + andList(fam.map(f => f[1].toLocaleString() + ' ' + f[0])) } : { v: '–', s: 'tracked live', parts: [] };
  const kinds = [['storms', 'storms'], ['fires', 'fires'], ['volcanoes', 'volcanoes'], ['ice', 'ice'], ['other', 'other events'], ['alerts', 'alerts']]
    .map(([k, n]) => [n, layers[k].on ? layers[k].items.length : 0, LAYERS[k].color]).filter(f => f[1] > 0);
  const evOn = EVENT_KEYS.concat('alerts').some(k => layers[k].on);
  out.events = evOn ? { v: String(st.events), s: kinds.length ? andList(kinds.map(f => f[0])) : 'on the map', parts: kinds, say: st.events + ' active events on the map' + (kinds.length ? ': ' + andList(kinds.map(f => f[1] + ' ' + f[0])) : '') } : { v: '–', s: 'layers are off', parts: [] };
  const kp = (space.kp || []).slice().sort((a, b) => a.t - b.t).slice(-8).map(r => r.kp);
  out.kp = st.kp == null ? { v: '–', s: 'space weather', bars: new Array(8).fill(0), kp: true } :
    { v: st.kp.toFixed(1), s: lowFirst(kpWord(st.kp)) + ', storms from 5', bars: new Array(8 - kp.length).fill(0).concat(kp), kp: true, say: 'Kp index ' + st.kp.toFixed(1) + ', ' + lowFirst(kpWord(st.kp)) + '. The last day in three-hour steps: ' + kp.map(v => v.toFixed(1)).join(', ') + '. A storm is 5 or more.' };
  const ppl = space.people || [], by = {};
  for (const p of ppl) { const a = p.agency || 'other'; by[a] = (by[a] || 0) + 1; }
  const groups = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const said = groups.length > 3 ? groups.slice(0, 3).map(g => g[1] + ' ' + g[0]).concat(groups.slice(3).reduce((t, g) => t + g[1], 0) + ' more') : groups.map(g => g[1] + ' ' + g[0]);
  out.people = space.people ? { v: String(ppl.length), s: said.length ? said.join(', ') : 'people', groups: groups.map(g => g[1]), say: ppl.length + ' people in space: ' + andList(groups.map(g => g[1] + ' ' + g[0])) } : { v: '–', s: 'people', groups: [] };
  return out;
}
/* the figures and their pictures, changed in place; a picture made for the first time grows in, bar by bar */
function pulsePaint() {
  const d = pulseData();
  const span = $('.now-span', summaryEl), said = prefs.win === 'day' || !prefs.win ? 'the last 24 hours' : ''; if (span.textContent !== said) span.textContent = said;
  for (const [k] of PULSE) {
    const row = $('[data-pf="' + k + '"]', summaryEl), f = d[k]; if (!row || !f) continue;
    const v = $('.pf-v', row), s = $('.pf-s', row), c = $('.pf-c', row);
    if (v.textContent !== f.v) v.textContent = f.v;
    if (s.textContent !== f.s) s.textContent = f.s;
    const say = f.say || f.s; if (c.getAttribute('aria-label') !== say) { c.setAttribute('aria-label', say); c.title = say; }          /* written only when it changes: this runs whenever any feed brings news */
    c.classList.toggle('none', f.v === '–');
    if (f.bars) pulseBars(c, f.bars, f.kp);
    else if (f.parts) pulseStack(c, f.parts);
    else if (f.groups) pulseDots(c, f.groups);
  }
}
/* A picture that is new grows from nothing, so its sizes are set two frames later. Feeds can bring news within those frames (several
   arrive together as the page opens), so the putting-off draws whatever is newest when it runs, never the figures it was first given:
   a later picture may have a different number of bars or parts. */
function pulseBars(c, vals, kp) {
  const fresh = c.children.length !== vals.length;
  c._now = [vals, kp];
  if (fresh) { c.innerHTML = vals.map((_, i) => '<i style="transition-delay:' + (i * 14) + 'ms"></i>').join(''); setTimeout(() => { for (const b of c.children) b.style.transitionDelay = ''; }, 1500); }
  const set = () => { const [vals, kp] = c._now, top = kp ? 9 : Math.max(1, ...vals), bs = c.children, n = Math.min(vals.length, bs.length);
    for (let i = 0; i < n; i++) { const b = bs[i], v = vals[i], h = v > 0 ? Math.max(0.1, Math.min(1, v / top)) : 0.06, t = 'scaleY(' + h.toFixed(3) + ')', k = ((i === vals.length - 1 ? 'now' : '') + (v > 0 ? '' : ' z') + (kp && v >= 5 ? ' hi' : '')).trim();
      if (b._t !== t) { b._t = t; b.style.transform = t; } if (b.className !== k) b.className = k; } };          /* _t: the height last set (the style reads it back in another spelling) */
  if (fresh && !reduceMotion) { for (const b of c.children) b.style.transform = 'scaleY(0)'; requestAnimationFrame(() => requestAnimationFrame(set)); } else set();
}
function pulseStack(c, parts) {
  const sig = parts.map(p => p[0]).join();
  const fresh = c.dataset.sig !== sig;
  c._now = parts;
  if (fresh) { c.dataset.sig = sig; c.innerHTML = parts.map(p => '<i style="background:' + p[2] + '"></i>').join(''); }
  const set = () => { const parts = c._now, bs = c.children, n = Math.min(parts.length, bs.length); for (let i = 0; i < n; i++) bs[i].style.flexGrow = parts[i][1]; };
  if (fresh && !reduceMotion) requestAnimationFrame(() => requestAnimationFrame(set)); else set();          /* new parts open out from nothing */
}
function pulseDots(c, groups) {
  const sig = groups.join();
  if (c.dataset.sig === sig) return;
  c.dataset.sig = sig;
  c.innerHTML = groups.map(n => '<span>' + '<i></i>'.repeat(Math.min(n, 14)) + '</span>').join('');
}
/* the six figures that sum up the planet right now; the loading screen counts up to the same ones as they arrive. null: not known (yet) */
function nowStats() {
  return { quakes: layers.quakes.on ? layers.quakes.items.length : 0, fires: layers.hotspots.on ? layers.hotspots.items.length : null,
    sats: SAT_KEYS.reduce((n, k) => n + (layers[k].on ? layers[k].items.length : 0), 0) + (layers.stations.on ? layers.stations.items.length : 0),
    events: EVENT_KEYS.concat('alerts').reduce((n, k) => n + (layers[k].on ? layers[k].items.length : 0), 0),
    kp: space.kp && space.kp.length ? space.kp[space.kp.length - 1].kp : null, people: space.people ? space.people.length : null };
}
function renderSummary() {
  const q = layers.quakes.on ? layers.quakes.items : [];
  summaryFrame(); pulsePaint();
  let h = '<h3 class="now-sec">Worth a look</h3>';
  if (layers.stations.on) for (const s of layers.stations.items) h += row(s, esc(s.title), '<span ' + live('st-' + s.id) + '>…</span>');
  if (layers.launches.on && layers.launches.items.length) { const l = layers.launches.items[0]; h += rowAt(l, esc(l.title), 'Next launch', untilAt(l.time)); }
  if (q.length) {
    const top = q.reduce((a, b) => (b.mag > a.mag ? b : a)), last = q[0];
    h += rowAt(top, '<b>M ' + top.mag.toFixed(1) + '</b>' + esc(top.place), 'Strongest this ' + prefs.win, agoAt(top.time));
    if (last !== top) h += rowAt(last, '<b>M ' + last.mag.toFixed(1) + '</b>' + esc(last.place), 'Most recent', agoAt(last.time));
  }
  for (const key of ['storms', 'alerts', 'volcanoes']) if (layers[key].on) for (const it of layers[key].items.slice(0, 3)) h += rowAt(it, esc(it.title), kindOf(it), agoAt(it.time));
  if (layers.news.on && layers.news.items.length) { const n = layers.news.items[0]; h += row(n, esc(n.title), esc(n.dateLabel), 'Headline'); }
  if ((extra.flybys || []).length) { const a = extra.flybys.reduce((x, y) => (y.ld < x.ld ? y : x)); h += '<button class="row" data-open="flybys">' + swatch('fireballs') + '<span><span class="t">' + extra.flybys.length + ' asteroid flybys in 10 days</span><span class="s">Closest: ' + esc(a.name) + ' at ' + a.ld.toFixed(1) + ' × the Moon’s distance</span></span></button>'; }
  if ((extra.epic || []).length) { const e = extra.epic[0]; h += '<button class="row pic" data-sel="epic:epic"><img src="' + esc(e.thumb) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span><span class="t">Earth photographed from deep space</span><span class="s">Taken ' + agoSpan(e.time) + ' by NASA’s EPIC camera</span></span></button>'; }
  h += summaryMore();
  h += '<h3 class="now-sec">In the sky</h3>';
  h += '<button class="row" data-go="sun"><span class="swatch glyph">' + icon('sun') + '</span><span><span class="t">Noon is here</span><span class="s">Sun overhead at <span ' + live('sun-pos') + '>…</span></span></span></button>';
  h += '<div class="row unit"><span class="swatch glyph">' + icon('season') + '</span><span><span class="t"><span ' + live('season-name') + '>…</span></span><span class="s"><span ' + live('season-what') + '>…</span></span></span></div>';
  h += '<button class="row" data-planet="now"><span class="swatch glyph">' + icon('planet') + '</span><span><span class="t">Planets tonight</span><span class="s wrap"><span ' + live('planets-now') + '>…</span></span></span></button>';
  h += '<button class="row" data-act="moon"><span class="swatch glyph">' + icon('moon') + '</span><span><span class="t"><span ' + live('moon-name') + '>Moon</span></span><span class="s">Overhead at <span ' + live('moon-pos') + '>…</span></span></span></button>';
  h += '<div class="insp-actions share"><button class="btn" data-do="link">' + (view.phone && navigator.share ? 'Share this view' : 'Copy a link to this view') + '</button><button class="btn" data-do="shot">Save a picture</button>' +
    '<button class="btn hand" data-do="me">Go to my area</button><button class="btn hand" data-do="home">Reset the view</button></div>';          /* a phone has no row of view buttons: the two it needs most are here */
  /* Only the rows are written afresh whenever a feed changes. The panel's scrolling list stays the same element, so the reader's
     place and the faded foot stay as they were; the live figures go in at once, so the list has its full height straight away. */
  const list = $('.now-list', summaryEl);
  flipList(list, () => { list.innerHTML = h; refreshLive(); });
  markSelectedRows();
}

/* ---------- Latest and News tabs ---------- */
function renderFeed() {
  const list = [];
  if (layers.quakes.on) for (const q of layers.quakes.items) if (q.mag >= 2.5) list.push(q);
  for (const key of EVENT_KEYS.concat('alerts', 'warnings')) if (layers[key].on) for (const it of layers[key].items) list.push(it);
  if (layers.fireballs.on) for (const f of layers.fireballs.items) if (Date.now() - f.time < 45 * 864e5) list.push(f);
  for (const a of extra.swxalert || []) if (Date.now() - a.time < 3 * 864e5) list.push(a);
  list.sort((a, b) => b.time - a.time);
  let h = '';
  const up = layers.launches.on ? layers.launches.items.slice(0, 4) : [];
  if (up.length) h += '<h3>Coming up</h3>' + up.map(l => row(l, esc(l.title), untilSpan(l.time), 'Launch')).join('');
  const past = (extra.pastlaunch || []).slice(0, 6);
  if (past.length) h += '<h3>Launched in the past days</h3>' + past.map(l => row(l, esc(l.title), agoSpan(l.time), /fail/i.test(l.status) ? 'Failed' : /success/i.test(l.status) ? 'Reached orbit' : l.status)).join('');
  h += '<h3>Just happened</h3>';
  h += list.length ? list.slice(0, 140).map(it => it.layer === 'quakes'
    ? row(it, '<b>M ' + it.mag.toFixed(1) + '</b>' + esc(it.place), agoSpan(it.time), cap(quakeWord(it.mag)) + ' earthquake')
    : row(it, esc(it.title), agoSpan(it.time), kindOf(it))).join('') : '<p class="empty">Nothing yet. Events appear here as the feeds load.</p>';
  const feed = $('#tab-latest');
  flipList(feed, () => { feed.innerHTML = '<p class="hint">Earthquakes of magnitude 2.5 and up, natural events, alerts and space weather, newest first.</p>' + h; });
  markSelectedRows();
}
const overOption = o => '<option value="' + o.id + '"' + ((prefs.overlay || '') === o.id ? ' selected' : '') + '>' + o.name + '</option>';
function renderNews() {
  const items = newsAll;
  let h = '<p class="hint">Stories from Wikipedia’s Current events portal. Each one is pinned to the first place it mentions.</p>', day = '';
  if (!items.length) h += '<p class="empty">' + (SOURCES.wiki.state === 'err' ? 'Wikipedia could not be reached.' : 'Loading today’s stories…') + '</p>';
  for (const n of items) {
    if (n.dateLabel !== day) { day = n.dateLabel; h += '<h3>' + esc(day) + '</h3>'; }
    h += '<button class="row news" data-sel="news:' + esc(n.id) + '">' + swatch('news') + '<span><span class="t wrap">' + esc(n.title) + '</span><span class="s">' + esc(n.cat || 'World') + (n.placeName ? ', ' + esc(n.placeName) : '') + '</span></span></button>';
  }
  const sn = extra.snews || [];
  if (sn.length) { h += '<h3>Space news</h3>'; for (const a of sn) h += '<button class="row news" data-sel="snews:' + esc(a.id) + '">' + swatch('launches') + '<span><span class="t wrap">' + esc(a.title) + '</span><span class="s">' + esc(a.site || 'Space news') + ', ' + agoSpan(a.time) + '</span></span></button>'; }
  $('#tab-news').innerHTML = h + newsMore();
  markSelectedRows();
}

/* ---------- Layers tab ---------- */
(function buildLayerRows() {
  let h = '';
  for (const g of GROUPS) {
    const folded = !!(prefs.fold && prefs.fold[g[0]]);
    h += '<section class="grp' + (folded ? ' folded' : '') + '" data-grp="' + g[0] + '"><h3><button class="grp-name" data-grp-fold="' + g[0] + '" aria-expanded="' + !folded + '" aria-controls="grp-' + g[0] + '">' + g[1] + '</button>' +
      '<button class="grp-all" data-grp-all="' + g[0] + '"></button></h3><div class="card" id="grp-' + g[0] + '">';
    for (const key of Object.keys(LAYERS)) {
      const L = LAYERS[key]; if (L.g !== g[0]) continue;
      /* the row is a label for its switch, named outright: left to itself a label works its first control, which on the earthquake row is the hour, day or week list */
      h += '<label class="layer' + (L.pick ? (prefs.overlay ? '' : ' off') : isOn(key) ? '' : ' off') + '" data-layer="' + key + '"' + (L.pick ? '' : ' for="layer-' + key + '"') + (key === 'other' ? ' hidden' : '') + (L.about ? ' title="' + esc(L.about) + '"' : '') + '>' + swatch(key) +
        '<span class="name">' + L.name + '</span>' +
        (key === 'quakes' ? '<select class="pick" id="quake-window" aria-label="Show earthquakes from the past" title="Show earthquakes from the past hour, day or week">' + [['hour', 'Hour'], ['day', 'Day'], ['week', 'Week']].map(w => '<option value="' + w[0] + '"' + (prefs.win === w[0] ? ' selected' : '') + '>' + w[1] + '</option>').join('') + '</select>' : '') +
        '<span class="count" id="count-' + key + '"></span>' +
        (L.pick ? '<select class="pick wide" id="overlay-pick" aria-label="Colour the globe by a measurement">' + overOption(OVERLAYS[0]) + OVERLAY_GROUPS.map(g => '<optgroup label="' + g + '">' + OVERLAYS.filter(o => o.g === g).map(overOption).join('') + '</optgroup>').join('') + '</select>'
          : '<input type="checkbox" role="switch" id="layer-' + key + '"' + (isOn(key) ? ' checked' : '') + '><span class="switch"></span>') + '</label>';
    }
    h += '</div></section>';
  }
  h += '<div class="insp-actions"><button class="btn" data-layers="reset">Put the layers back as they began</button></div>';
  $('#tab-layers').innerHTML = h;
})();
/* Each group of layers has one small button in its heading that hides the whole group, or shows it if none of it is on.
   It throws each switch the way a finger would, so every layer does whatever it does when switched (loading what it needs, saving the choice). */
const grpBoxes = sec => $$('label.layer:not([hidden]) input[type="checkbox"]', sec);
function throwLayer(cb, on) { if (cb.checked !== on) { cb.checked = on; cb.dispatchEvent(new Event('change', { bubbles: true })); } }
function grpMark() {
  for (const sec of $$('#tab-layers .grp')) { const b = $('.grp-all', sec), boxes = grpBoxes(sec), any = boxes.some(c => c.checked), name = $('.grp-name', sec).textContent;
    if (!boxes.length) { b.hidden = true; continue; }
    const word = any ? 'Hide all' : 'Show all'; if (b.textContent !== word) { b.textContent = word; b.setAttribute('aria-label', (any ? 'Hide every layer under ' : 'Show every layer under ') + name); } }
}
/* ---------- folding a group ----------
   A group's name is a button: it folds the group's rows into one row of their markers, and opens them out again. The rows are the same
   rows either way (style.css lays a folded group's rows side by side and shows only their markers), so a folded marker is still the
   label of its layer's switch: press it and the layer goes on or off, and dim still means off. An open group is drawn as it always was.
   Which groups are folded is remembered. Alt with the press does the same to every group at once. */
const FOLD_MS = 400, FOLD_EASE = 'cubic-bezier(.32, .72, 0, 1)';          /* quick off the mark, then a long soft landing */
const folds = { run: {}, live: {}, tap: null };          /* per group: the count of its foldings, and the animations of the one in flight; tap: the folded marker a finger last pressed */
/* What the pointer is told. A row says what its layer is. A folded marker has lost its words, so it says its name and what its row
   would show beside it: the count, or that the layer is off. That is read off the row when the pointer or the keyboard comes to the
   marker (32-cue.js then shows it), so nothing that sets a count has to know about folding. */
const foldWord = r => { const L = LAYERS[r.dataset.layer], c = $('.count', r), n = c && !$('.spin', c) ? c.textContent.trim() : '';
  r.setAttribute('title', r.classList.contains('off') ? L.name + ': off' : n ? L.name + ': ' + n : L.name); };
function foldWords(sec) {
  const folded = sec.classList.contains('folded');
  $('.grp-name', sec).setAttribute('title', folded ? 'Unfold these layers' : 'Fold these layers into one row');
  for (const r of $$('label.layer', sec)) if (folded) foldWord(r); else r.setAttribute('title', LAYERS[r.dataset.layer].about);
}
/* The row of markers as a picture: what a folded group shows, laid over the top of its card while the card folds or opens.
   Nothing in it can be pressed, named or found by the rest of the page; it is gone the moment the motion ends. */
function foldGhost(rows) {
  const g = document.createElement('div'); g.className = 'ghost'; g.setAttribute('aria-hidden', 'true');
  g.innerHTML = rows.map(r => '<i' + (r.classList.contains('off') ? ' class="off"' : '') + '>' + swatch(r.dataset.layer) + '</i>').join('');
  return g;
}
function foldGroup(sec, fold, quiet) {
  const id = sec.dataset.grp, card = $('.card', sec), btn = $('.grp-name', sec);
  if ((btn.getAttribute('aria-expanded') === 'false') === fold) return;          /* aria-expanded holds what was last asked for; the class, what is drawn */
  btn.setAttribute('aria-expanded', String(!fold));
  prefs.fold = prefs.fold || {}; if (fold) prefs.fold[id] = true; else delete prefs.fold[id];
  savePrefs();
  const run = (folds.run[id] = (folds.run[id] || 0) + 1), live = () => folds.run[id] === run;
  const shown = card.getClientRects().length > 0, h0 = shown ? card.getBoundingClientRect().height : 0;          /* the card's height this instant: a folding still in flight may have left it part way */
  const clear = () => { (folds.live[id] || []).forEach(a => a.cancel()); folds.live[id] = []; $$('.ghost', card).forEach(g => g.remove()); sec.classList.remove('folding'); };
  clear();          /* that folding is dropped; this one carries on from where the card stood */
  const set = () => { sec.classList.toggle('folded', fold); foldWords(sec); };
  const turn = sec.classList.contains('folded') !== fold;          /* false only when a folding is turned back before it had changed the rows */
  const rows = $$('label.layer:not([hidden])', sec);
  if (quiet || reduceMotion || !card.animate || !shown || !rows.length) { if (turn) set(); return; }
  /* In motion the card is a drawer and nothing more: it closes over its rows, or opens and uncovers them, in one easy movement, and the
     rows stay where they are. Only the top row changes: its words give way to the line of markers (a picture of it, laid over the row),
     or take their place back. The first marker stands in the same spot in a row and in the line, so it never moves or dims at all. */
  const keep = a => { folds.live[id].push(a); return a.finished; };
  const ghost = turn ? foldGhost(rows) : null, words = ghost ? [...rows[0].children].filter(c => !c.classList.contains('swatch') && c.tagName !== 'INPUT') : [];
  sec.classList.add('folding');
  if (!fold && turn) set();          /* opening: the rows are laid out at once, under the picture of the line, and the card uncovers them */
  if (ghost) card.appendChild(ghost);
  const h1 = fold && turn ? ghost.offsetHeight + card.offsetHeight - card.clientHeight : card.offsetHeight, time = { duration: FOLD_MS, easing: 'linear', fill: 'both' };
  const all = [keep(card.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: FOLD_MS, easing: FOLD_EASE, fill: 'both' }))];
  if (ghost) {
    /* the one hands over to the other early and briskly, so words and markers are hardly ever both half there */
    all.push(keep(ghost.animate(fold ? [{ opacity: 0 }, { opacity: 0, offset: .1 }, { opacity: 1, offset: .42 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: .24 }, { opacity: 0 }], time)));
    for (const w of words) all.push(keep(w.animate(fold ? [{ opacity: 1 }, { opacity: 0, offset: .22 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .46 }, { opacity: 1 }], time)));
  }
  Promise.all(all).then(() => { if (!live()) return; if (fold && turn) set(); clear(); if (!fold) foldReveal(sec); }, () => {});
}
/* a group that has just opened out: the list moves just far enough to show it whole, or as much of it as fits */
function foldReveal(sec) {
  const sc = $('#tab-layers'), a = sc.getBoundingClientRect(), b = sec.getBoundingClientRect(), over = b.bottom + 10 - a.bottom;
  if (over > 0) sc.scrollBy({ top: Math.min(over, b.top - a.top - 4), behavior: reduceMotion ? 'auto' : 'smooth' });
}
$$('#tab-layers .grp').forEach(foldWords);
$('#tab-layers').addEventListener('click', e => {
  const g = e.target.closest('[data-grp-all]'), r = e.target.closest('[data-layers="reset"]'), f = e.target.closest('[data-grp-fold]'), mark = e.target.closest('.grp.folded label.layer');
  if (f) { const sec = f.closest('.grp'), fold = f.getAttribute('aria-expanded') !== 'false'; (e.altKey ? $$('#tab-layers .grp') : [sec]).forEach(s => foldGroup(s, fold)); }
  /* the data views are chosen from a list, which a folded marker has no room for: pressed, it takes a view off the globe, or opens its group out for one to be chosen */
  if (mark && $('select.wide', mark)) { const pick = $('select.wide', mark); e.preventDefault();
    if (pick.value) { pick.value = ''; pick.dispatchEvent(new Event('change', { bubbles: true })); } else foldGroup(mark.closest('.grp'), false); }
  if (g) { const boxes = grpBoxes(g.closest('.grp')), on = !boxes.some(c => c.checked); boxes.forEach(c => throwLayer(c, on)); grpMark(); }
  if (r) {          /* every layer as a first visit finds it, and no view over the globe */
    finance.restoring = true;          /* a putting back, not a choosing: the camera stays where it is */
    try { for (const key of Object.keys(LAYERS)) { const cb = $('#layer-' + key); if (cb && !cb.closest('label').hidden) throwLayer(cb, !LAYERS[key].off); } } finally { finance.restoring = false; }
    const pick = $('#overlay-pick'); if (pick && pick.value) { pick.value = ''; pick.dispatchEvent(new Event('change', { bubbles: true })); }
    grpMark(); toast('The layers are back as they began');
  }
});
$('#tab-layers').addEventListener('change', e => {
  requestAnimationFrame(grpMark);
  /* a folded marker that has just been switched says so; under a finger, which has no pointer to rest on it, a notice names the layer */
  const r = e.target.closest('.grp.folded label.layer'), tap = folds.tap; if (!r) return;
  requestAnimationFrame(() => { foldWord(r); if (tap && tap.row === r && performance.now() - tap.t < 1200 && e.target.type === 'checkbox') toast(LAYERS[r.dataset.layer].name + (e.target.checked ? ': on' : ': off')); });
});
for (const ev of ['pointerover', 'focusin']) $('#tab-layers').addEventListener(ev, e => { const r = e.target.closest ? e.target.closest('.grp.folded label.layer') : null; if (r) foldWord(r); });
$('#tab-layers').addEventListener('pointerdown', e => { const r = e.target.closest ? e.target.closest('.grp.folded label.layer') : null; folds.tap = r && e.pointerType === 'touch' ? { row: r, t: performance.now() } : null; });
grpMark();

/* scrollbars differ by system (overlay on a Mac, a gutter on Windows); measure once so both sides of a list keep the same inset */
(function () { const d = document.createElement('div'); d.style.cssText = 'position:absolute;top:-99px;width:60px;height:60px;overflow-y:auto;scrollbar-gutter:stable;scrollbar-width:thin'; document.body.appendChild(d); document.documentElement.style.setProperty('--sbw', (d.offsetWidth - d.clientWidth) + 'px'); d.remove(); })();
/* The foot of a scrolling panel fades out while there is more below it (the look is in style.css, under .scroll).
   Kept true as the panel is scrolled, after any click, and once a second for whatever arrives on its own. */
const scrollFoot = sc => sc.classList.toggle('more', sc.scrollHeight - sc.scrollTop - sc.clientHeight > 12);
const scrollFeet = () => $$('.scroll').forEach(sc => { if (sc.clientHeight) scrollFoot(sc); });
document.addEventListener('scroll', e => { const t = e.target; if (t.classList && t.classList.contains('scroll')) scrollFoot(t); }, { capture: true, passive: true });
document.addEventListener('click', () => requestAnimationFrame(scrollFeet));

/* ---------- tabs ---------- */
function showTab(name) {
  if (name === 'now' && !view.phone) name = 'layers';
  prefs.tab = name; savePrefs();
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false'));
  $$('.tabpanel').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
  /* the bar of tabs draws one thumb and slides it under the tab that is open: tell it which of the tabs on show that is */
  const bar = $('.tabs'), shown = $$('.tabs button').filter(b => b.dataset.tab !== 'now' || view.phone);
  bar.style.setProperty('--n', shown.length); bar.style.setProperty('--i', Math.max(0, shown.findIndex(b => b.dataset.tab === name)));
}
$('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
$('#src-summary').addEventListener('click', () => showTab('sources'));
function onResize() {
  /* on a phone the summary lives in the sheet's first tab; on a desktop it sits in the right-hand panel */
  const host = view.phone ? $('#tab-now') : inspector;
  if (summaryEl.parentNode !== host) host.insertBefore(summaryEl, host.firstChild);
  showTab(view.phone && (prefs.tab === 'layers' || !prefs.tab) && !onResize.done ? 'now' : prefs.tab || 'layers');
  onResize.done = true;
  if (!view.phone && sheet.tall) setSheet(false);
  $('#search-input').placeholder = view.phone ? 'Search the globe' : 'Search a place, satellite or radio station';          /* the long one does not fit a phone */
}

/* ---------- the sheet on a phone: two heights ----------
   On a phone the panels are a sheet over the lower part of the screen: short, so the globe has most of the room. The bar on
   its top edge makes it tall for reading a long list and short again for the globe. A tap turns between the two; so does a
   pull up or down. Choosing something that has a place on the globe makes it short again, so that the place can be seen. */
const sheet = { el: $('#sheet-grab'), tall: false, y: null, pulled: false };
function setSheet(tall) {
  sheet.tall = !!tall && view.phone;
  if (sheet.tall) app.dataset.sheet = 'tall'; else delete app.dataset.sheet;
  sheet.el.setAttribute('aria-expanded', String(sheet.tall)); sheet.el.setAttribute('aria-label', sheet.tall ? 'Make this panel shorter' : 'Make this panel taller');
}
sheet.el.addEventListener('pointerdown', e => { sheet.y = e.clientY; sheet.pulled = false; try { sheet.el.setPointerCapture(e.pointerId); } catch (err) {} });
sheet.el.addEventListener('pointerup', e => { if (sheet.y == null) return; const dy = e.clientY - sheet.y; sheet.y = null; if (Math.abs(dy) >= 14) { sheet.pulled = true; setSheet(dy < 0); } });
sheet.el.addEventListener('pointercancel', () => { sheet.y = null; });
sheet.el.addEventListener('click', () => { if (sheet.pulled) sheet.pulled = false; else setSheet(!sheet.tall); });          /* a pull has already been answered; a tap, or the keyboard, turns it over */

/* ---------- live text: values that change every second are written into slots, so the DOM is never rebuilt under the pointer ---------- */
const liveFns = [];
function refreshLive() {
  const o = { 'sun-pos': fmtLL(sun.lat, sun.lon), 'moon-pos': fmtLL(moon.lat, moon.lon), 'moon-name': moon.name + ', ' + Math.round(moon.frac * 100) + '% lit' };
  for (const fn of liveFns) fn(o);
  /* one walk of the page for every kind of live text, once a second; a text is touched only when it has changed */
  for (const el of document.querySelectorAll(LIVE_SEL)) {
    const d = el.dataset; let v;
    if (d.live !== undefined) { v = o[d.live]; if (v === undefined) continue; }
    else if (d.t !== undefined) v = ago(+d.t);
    else if (d.until !== undefined) v = until(+d.until);
    else if (d.ts !== undefined) v = agoShort(+d.ts);
    else if (d.us !== undefined) v = untilShort(+d.us);
    else v = clockAt(+d.clock);
    if (el.textContent !== v) el.textContent = v;
  }
}
const LIVE_SEL = '[data-live], [data-t], [data-until], [data-ts], [data-us], [data-clock]';

/* ---------- labels that follow points on the globe ---------- */
/* The names on the globe. Each thing named keeps its own label for as long as it is named, so a name never jumps to another
   place: a name that comes into view (round the edge of the globe, or out from behind a neighbour) fades in, and one that goes
   fades out where it stood, still following its point. A label that has faded is kept for the next name that needs one. */
const labelHost = $('#labels'), labelOf = new Map(), labelSpare = [];
let labelLive = [];
const labelKey = c => (c.item.layer || c.cls) + ':' + (c.item.id != null ? c.item.id : c.item.title);
function refreshLabels() {
  const cands = [];
  if (layers.stations.on) for (const s of layers.stations.items) cands.push({ v: s.v, text: s.short, cls: 'lbl strong', item: s, lifted: true });
  if (layers.storms.on) for (const s of layers.storms.items) cands.push({ v: s.v, text: s.title.replace(/^(Tropical|Subtropical) (Storm|Cyclone|Depression) /, ''), cls: 'lbl storm', item: s });
  if (layers.launches.on && layers.launches.items.length && layers.launches.items[0].time - Date.now() < 2 * 864e5) { const l = layers.launches.items[0]; cands.push({ v: l.v, text: 'Launch ' + until(l.time), cls: 'lbl launch', item: l }); }
  if (!finance.on) for (const p of planets) if (p.elong >= 6) cands.push({ v: p.v, text: p.title, cls: 'lbl planet', item: p, lifted: true });      /* Finance mode is about the ground: the sky keeps its names to itself */
  const maxCities = view.phone ? 6 : Math.round(12 + view.zoomK * 46);
  if (layers.cities.on) layers.cities.items.slice(0, 120).forEach(c => cands.push({ v: c.v, text: c.title + (c.temp != null ? '  ' + Math.round(c.temp) + '°' : ''), cls: 'lbl city', item: c, city: true }));
  const boxes = [], out = [], cam = camera.position, cl = cam.length();
  let cities = 0;
  for (const c of cands) {
    if (c.city && cities >= maxCities) continue;
    if (occluded(c.v) || !project(c.v)) continue;
    if (!c.lifted && (c.v.x * cam.x + c.v.y * cam.y + c.v.z * cam.z) / cl < 0.38) continue;        /* skip the crowded limb */
    if (scr.x < 8 || scr.x > view.w - 60 || scr.y < 60 || scr.y > view.h - 44) continue;
    const w = c.text.length * 6.3 + 20, b = [scr.x + 4, scr.y - 11, scr.x + 12 + w, scr.y + 11];
    if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
    boxes.push(b); out.push(c); if (c.city) cities++;
  }
  const now = performance.now(), named = new Set();
  for (const c of out) {
    const k = labelKey(c); named.add(k);
    let el = labelOf.get(k);
    if (!el) { el = labelSpare.pop(); if (!el) { el = document.createElement('button'); el.tabIndex = -1; labelHost.appendChild(el); } labelOf.set(k, el); el._seen = false; el._op = 0; el.style.opacity = 0; el.style.pointerEvents = 'none'; el.hidden = false; }
    if (el.textContent !== c.text) el.textContent = c.text; if (el.className !== c.cls) el.className = c.cls;
    el._item = c.item; el._c = c; el._want = true; el._gone = 0;
  }
  for (const [k, el] of labelOf) {
    if (named.has(k)) continue;
    if (el._want) { el._want = false; el._gone = now; }
    else if (now - el._gone > 420 || reduceMotion) { el.hidden = true; el._item = null; labelOf.delete(k); labelSpare.push(el); }          /* faded (the stylesheet takes a quarter of a second) */
  }
  labelLive = [...labelOf.values()];
}
function placeLabels() {
  for (const el of labelLive) {
    if (el.hidden) continue;
    const c = el._c, shown = !occluded(c.v) && project(c.v);
    if (shown) el.style.transform = 'translate3d(' + scr.x.toFixed(1) + 'px,' + scr.y.toFixed(1) + 'px,0)';
    /* a label's first frame is drawn see-through, so that its fade in has somewhere to start from */
    const op = el._seen && shown && el._want ? 1 : 0; el._seen = true;
    if (el._op !== op) { el._op = op; el.style.opacity = op; el.style.pointerEvents = op ? '' : 'none'; }
  }
}
labelHost.addEventListener('click', e => { const el = e.target.closest('button'); if (el && el._item) select(el._item); });
