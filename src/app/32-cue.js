/* =====================================================================
   Cues: the small label that names the control under the pointer, with its key.
   Every control already says what it does in a title. A browser shows a title late and in its own dress, so this takes
   the title over while the pointer, or the keyboard's focus, rests on a control and hands it back on the way out.
   Nothing here adds a word: the text is the title that was written beside the control. Touch has no hover, and gets none.
   ===================================================================== */
const cue = { el: $('#cue'), at: null, text: '', timer: 0, seen: -1e9, shown: false,
  watch: new MutationObserver(() => { const el = cue.at; if (!el || !el.hasAttribute('title')) return;          /* the control was relabelled while under the pointer */
    cue.text = el.dataset.cue = el.getAttribute('title'); el.removeAttribute('title'); if (cue.shown) cueShow(); }) };
/* a key written at the end of a title, as in "Save a picture of the globe (P)", is set apart as a key */
const CUE_KEY = /\s*\(([A-Z]|[?\/+-]|Esc|Space|left arrow|right arrow)\)$/, CUE_ARROW = { 'left arrow': '←', 'right arrow': '→' };
function cueShow() {
  const el = cue.at; if (!el || !el.isConnected || !el.getClientRects().length) return cueDrop();
  const m = CUE_KEY.exec(cue.text), words = m ? cue.text.slice(0, m.index) : cue.text;
  cue.el.innerHTML = '<span>' + esc(words) + '</span>' + (m ? '<kbd>' + esc(CUE_ARROW[m[1]] || m[1]) + '</kbd>' : '');
  /* Below a control in the upper half of the window and above one in the lower half, centred on it, and kept inside the window.
     A row that runs the width of a panel is another matter: a cue above or below it would cover its neighbours in the list, so
     that one stands beside the panel, level with its row, out over the globe. */
  const r = el.getBoundingClientRect(), w = cue.el.offsetWidth, h = cue.el.offsetHeight, W = app.clientWidth, H = app.clientHeight;
  const pane = r.width > 180 && el.closest('.dock, .inspector, .fin2'), p = pane && pane.getBoundingClientRect(), beside = p && (p.left > W / 2 ? p.left - w - 8 >= 8 : p.right + 8 + w <= W - 8);
  const above = r.top + r.height / 2 > H / 2, side = beside ? (p.left > W / 2 ? 'left' : 'right') : above ? 'above' : 'below';
  const x = side === 'left' ? p.left - w - 8 : side === 'right' ? p.right + 8 : clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, W - w - 8));
  const y = beside ? r.top + r.height / 2 - h / 2 : above ? r.top - h - 8 : r.bottom + 8;
  cue.el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(clamp(y, 8, Math.max(8, H - h - 8))) + 'px)';
  cue.el.dataset.side = side; cue.el.removeAttribute('data-off'); cue.shown = true;
}
function cueHide() { clearTimeout(cue.timer); if (cue.shown) { cue.shown = false; cue.seen = performance.now(); cue.el.setAttribute('data-off', ''); } }
/* let go of the control: it gets its title back, unless it was given a new one meanwhile */
function cueDrop() {
  cueHide(); cue.watch.disconnect();
  const el = cue.at; cue.at = null;
  if (el && el.dataset.cue != null) { if (!el.hasAttribute('title')) el.setAttribute('title', el.dataset.cue); delete el.dataset.cue; }
}
function cueTake(el, soon) {
  const text = el.getAttribute('title'); if (!text) return;
  if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', text);          /* a control named only by its title keeps its name */
  el.dataset.cue = text; el.removeAttribute('title');
  cue.at = el; cue.text = text; cue.watch.observe(el, { attributes: true, attributeFilter: ['title'] });
  cue.timer = setTimeout(cueShow, soon || performance.now() - cue.seen < 600 ? 70 : 480);          /* the first cue waits a moment; going along a row of buttons, the next ones do not */
}
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest ? e.target.closest('[title], [data-cue]') : null;
  if (el === cue.at) return;
  cueDrop(); if (el) cueTake(el, false);
});
document.addEventListener('focusin', e => {
  const el = e.target.closest ? e.target.closest('[title]') : null;
  let keys = false; try { keys = e.target.matches(':focus-visible'); } catch (err) {}
  if (!el || !keys || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  cueDrop(); cueTake(el, true);
});
document.addEventListener('focusout', () => { if (cue.at && !cue.at.matches(':hover')) cueDrop(); });
document.addEventListener('pointerdown', cueHide, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' || cue.shown && !/^(Tab|Shift)$/.test(e.key)) cueHide(); }, true);
document.addEventListener('scroll', cueHide, true);
document.documentElement.addEventListener('pointerleave', cueDrop);
window.addEventListener('blur', cueDrop);
/* a control can be taken away from under the pointer (a panel redrawn, a mode left) with no word to say the pointer has gone */
setInterval(() => { const el = cue.at; if (el && (!el.isConnected || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden')) cueDrop(); }, 400);
