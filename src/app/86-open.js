/* ============================================================
   The loading screen, and the moment the planet goes live.

   While the feeds come in the planet is a horizon across the foot of the screen, putting itself together (the assembly sequence
   is in the scene and wiring files) and filling with whatever each feed brings as it arrives, inside a graduated arc that lights
   a dash for each feed, with a few orbits drawn in light round the planet and rays from behind. The name stands on that horizon,
   its feet behind the planet's edge. It is in outline, and takes its metal from the feet up as the feeds land; over it are the
   mark, the count, and a tick for each feed. (How it is laid out and drawn is in the stylesheet, under the loading screen.)
   When the planet goes live the name fades, the planet's edge flares, the mark moves to its place in the top bar, the planet
   rises to the middle of the screen and takes its ordinary size, a wave of light crosses the surface, and the stars surge once
   and are gone.
   ============================================================ */
const opening = { on: !reduceMotion, gone: reduceMotion, travel: 0, push: 0, pct: -1, shown: -1, shownF: 0, landed: 0, landedAt: -1e9, things: 0, thingsF: 0, thingsShown: -1, sec: -1,
  el: $('#boot'), mark: $('#bt-mark'), halo: $('#bt-halo'), stage: $('.bt-stage'), word: $('#bt-word'), front: $('#bt-front'), sheen: $('#bt-sheen'), big: $('#bo-pct'), ticks: $('#bo-ticks'), phase: $('#bo-phase'), time: $('#bo-time'),
  count: $('#bo-count'), thingsEl: $('#bo-things'), glintAt: -1e9 };

/* stars that ride with the camera: points when it is still, streaks when it is moving fast. The planet hides the ones
   behind it, and none comes close enough to cross in front of it. Each field is laid out by the function it is given. */
function streakField(N, seed0, place) {
  const P = new Float32Array(N * 3), PB = new Float32Array(N), PT = new Float32Array(N), L = new Float32Array(N * 6), LB = new Float32Array(N * 2), LT = new Float32Array(N * 2);
  let seed = seed0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const xy = place(rnd), x = xy[0], y = xy[1], z = rnd(), b = 0.22 + 0.78 * Math.pow(rnd(), 2.4);
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; PB[i] = b;
    L[i * 6] = L[i * 6 + 3] = x; L[i * 6 + 1] = L[i * 6 + 4] = y; L[i * 6 + 2] = L[i * 6 + 5] = z; LB[i * 2] = LB[i * 2 + 1] = b; LT[i * 2 + 1] = 1;
  }
  const u = { uTravel: { value: 0 }, uStreak: { value: 0 }, uFade: { value: 0 }, uLine: { value: 0 }, uPx: { value: 1.7 * renderer.getPixelRatio() } };
  const vs = ['attribute float aT; attribute float aB; uniform float uTravel; uniform float uStreak; uniform float uPx; varying float vA;',
    'void main(){',
    '  float z=fract(position.z+uTravel/72.0);',                                   /* 0 far ahead, 1 about to pass the camera */
    '  gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,-(72.0*(1.0-z)+2.0)-aT*uStreak,1.0);',
    '  vA=aB*smoothstep(0.0,0.14,z)*(1.0-smoothstep(0.94,1.0,z))*(1.0-aT);',
    '  gl_PointSize=uPx*(0.7+1.5*aB)*(0.55+0.9*z);',
    '}'].join('\n');
  const mat = fs => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const geo = (pos, b, t) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.BufferAttribute(b, 1)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1)); return g; };
  const points = new THREE.Points(geo(P, PB, PT), mat('uniform float uFade; varying float vA; void main(){ vec2 p=gl_PointCoord*2.0-1.0; float r=dot(p,p); if(r>1.0) discard; gl_FragColor=vec4(0.82,0.88,1.0,vA*uFade*(1.0-r)); }'));
  const lines = new THREE.LineSegments(geo(L, LB, LT), mat('uniform float uFade; uniform float uLine; varying float vA; void main(){ gl_FragColor=vec4(0.82,0.88,1.0,vA*uFade*uLine); }'));
  const g = new THREE.Group(); g.add(points, lines); g.renderOrder = -5; points.renderOrder = lines.renderOrder = -5; points.frustumCulled = lines.frustumCulled = false;
  g.visible = false; scene.add(g);
  return { g, u };
}
/* the opening's stars sit in a ring round the middle of the view */
const openStars = streakField(1500, 20261119, rnd => { const a = rnd() * Math.PI * 2, r = 1.7 + 30 * Math.sqrt(rnd()); return [Math.cos(a) * r, Math.sin(a) * r]; });
openStars.g.visible = !reduceMotion;
/* the tour's fill the whole view, so there is always sky rushing past whichever way the camera is looking */
const tourStars = streakField(1400, 77123, rnd => { for (;;) { const x = (rnd() * 2 - 1) * 27, y = (rnd() * 2 - 1) * 16; if (x * x + y * y > 2.9) return [x, y]; } });

/* ---------- the stage: where the planet is while the name is up ----------
   While the feeds come in, the planet is a horizon across the foot of the screen, under the name; when it goes live it rises to
   the middle and takes its ordinary size. The camera's place plays no part in this. The picture is enlarged (the camera's zoom)
   and moved down (its view offset), and both are eased back to nothing over the rise, so everything that reads where the camera
   is goes on exactly as before. Offsets are never rounded: a whole pixel shows as a step. The dots of land are enlarged with the
   picture, so the continents are as solid on the horizon as they are at full size.
   The horizon is lit for the occasion and lets go of it over the rise: a fine line of light along the planet's edge (introU.rim),
   which flares as it goes live; a low light across the ground that picks out the relief on the dark side (introU.stage); and
   the grid of meridians and parallels left faintly on. */
const STAGE_RISE = 2.6;          /* seconds for the planet to come up to the middle */
const stage = { on: true, k: 1, lit: 0, v: new THREE.Vector3(), w: 0, h: 0 };          /* k: 1 while loading, easing to 0 over the rise; w, h: the window the name was last placed for */
/* The horizon in a window w by h: the planet's radius (r), how far down its upper edge stands (apex), and from those the name:
   its width (ww) and its upper edge (wt), which puts its feet just under the top of the planet's edge. Wide enough that the
   horizon is a broad arc under the whole name; on a narrow screen the planet nearly fills the width. The stylesheet makes the
   same sums for the first paint, before any of this has run (the loading screen's block there): the two must agree. */
function stagePlace(w, h) {
  const phone = w <= 860, r = Math.min(h * 1.16, w * (phone ? 0.84 : 0.725)), apex = h * (phone ? 0.52 : 0.5);
  const ww = w - 2 * Math.round((w - (phone ? Math.min(w * 0.855, h * 1.25) : Math.min(w * 0.78, h * 1.25, 1410))) / 2);          /* whole pixels, and the same margin each side, so the upright edges of the letters are crisp */
  return { r, apex, ww, wt: Math.round(apex - ww * 0.085545) };
}
/* quick away and long to settle: no speed at either end, fastest a third of the way through */
const stageEase = x => 1 - Math.pow(1 - x, 3) * (1 + 3 * x);

/* The horizon's scale: a graduated arc just clear of the planet's edge, always facing the camera. A tick for each degree,
   creeping round; one dash for each feed, dim while it waits, flickering while it loads and bright once it is in; each one that
   lands sends a pulse of light down a spoke to the planet; and a finer line further out with a point of light running along it.
   It is measured from the planet's edge as the camera sees it (uLimb), and its lines are a pixel wide whatever the size (uR). */
const horizon = (function () {
  const u = { uTime: reduceMotion ? { value: 0 } : U.uTime, uLimb: { value: 1 }, uR: { value: 600 }, uSpan: { value: 0.8 }, uFade: { value: 0 }, uFlash: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: [
      'uniform float uTime; uniform float uLimb; uniform float uR; uniform float uSpan; uniform float uFade; uniform float uFlash;',
      'varying vec2 vP;',
      'float line(float x,float w){ return 1.0-smoothstep(0.5*w,1.5*w,abs(x)); }',          /* a line w wide with soft edges; x is the distance from its middle */
      'void main(){',
      '  float r=length(vP)/uLimb; if(r>1.9) discard;',                                     /* 1 at the planet's edge */
      '  float px=1.0/uR; float a=atan(vP.x,vP.y);',                                       /* px: one pixel, in planet radii; a: 0 at the top */
      /* light from behind the planet, in rays that shift slowly */
      '  float an=a*9.0; float ray=(0.5+0.5*sin(an+uTime*0.19))*(0.5+0.5*sin(an*2.63-uTime*0.11+1.3))*(0.55+0.45*sin(an*0.41+uTime*0.05));',
      '  float rays=ray*ray*exp(-(r-1.0)*4.2)*0.20*step(1.0,r);',
      /* two hairlines round the planet, and a runner on the outer one */
      '  float c=line(r-1.030,px)*0.13+line(r-1.088,px)*(0.07+0.9*pow(fract(a/6.2831853-uTime*0.035),24.0));',
      '  c*=(1.0+2.2*uFlash)*(1.0-smoothstep(uSpan*1.25,uSpan*1.6,abs(a)));',                /* they thin out toward the foot of the arc, and flare as the planet goes live */
      '  gl_FragColor=vec4(vec3(0.84,0.90,1.0),(c+rays)*uFade);',
      '}'
    ].join('\n')
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), m);
  mesh.renderOrder = 9; mesh.frustumCulled = false; scene.add(mesh);
  /* Round the planet, a few orbits drawn in light: each a faint ring with a bright head running along it and a long wake behind,
     at its own height, tilt and pace. They are real rings in space that pass behind the planet and come round again, and they
     fade out on the side facing the camera, so none is ever drawn across the planet's face. */
  const N = 360, pos = new Float32Array(N * 3), au = new Float32Array(N);
  for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2; pos[i * 3] = Math.cos(t); pos[i * 3 + 2] = Math.sin(t); au[i] = i / N; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aU', new THREE.BufferAttribute(au, 1));
  const orbits = new THREE.Group(); orbits.visible = false; scene.add(orbits);
  for (const o of [[1.09, 0.42, 0.18, 0.050, 0.0], [1.17, -0.95, 0.35, -0.036, 0.37], [1.27, 1.25, -0.55, 0.027, 0.71], [1.40, -0.30, 1.05, -0.021, 0.13], [1.56, 0.78, 0.70, 0.016, 0.55]]) {
    const l = new THREE.LineLoop(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: u.uTime, uFade: u.uFade, uPace: { value: o[3] }, uAt: { value: o[4] } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aU; varying float vU; varying float vN; void main(){ vU=aU; vN=dot(normalize((modelMatrix*vec4(position,1.)).xyz),normalize(cameraPosition)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uTime; uniform float uFade; uniform float uPace; uniform float uAt; varying float vU; varying float vN; void main(){ float h=fract((vU+uAt)*sign(uPace)-uTime*abs(uPace)); gl_FragColor=vec4(vec3(0.78,0.88,1.0),(0.05+0.25*pow(h,5.0)+0.9*pow(h,40.0))*uFade*(1.0-smoothstep(-0.12,0.10,vN))); }'
    }));
    l.scale.setScalar(o[0]); l.rotation.set(o[1], 0, o[2]); l.frustumCulled = false; l.renderOrder = 7; orbits.add(l);
  }
  return { mesh, u, orbits };
})();

/* how far along, once a frame, on the opening's own clock */
function stepStage(now) {
  const te = boot.entered ? (now - intro.exitAt) / 1000 : -1, k = (a, b, x) => clamp((x - a) / (b - a), 0, 1), H = horizon.u;
  stage.k = te < 0 ? 1 : reduceMotion ? 0 : 1 - stageEase(clamp(te / STAGE_RISE, 0, 1));
  stage.lit = reduceMotion ? 1 : k(150, 1550, now - intro.start);                           /* the lights come up over the first second and a half */
  introU.rim.value = stage.k * (te < 0 ? stage.lit : 1 + 1.7 * Math.exp(-te / 0.28));
  introU.stage.value = stage.k * stage.lit;
  introU.wire.value = Math.max(intro.done ? 0 : introU.wire.value, 0.5 * stage.k);        /* the assembly sequence takes the grid away; the stage keeps some of it on, and lets go of it over the rise */
  H.uFade.value = stage.k * stage.k * (reduceMotion ? 1 : k(900, 2300, now - intro.start));
  H.uFlash.value = te < 0 ? 0 : Math.pow(1 - k(0, 0.5, te), 2);
}
/* and the picture set to match, after the camera has made its move for the frame and before anything reads the projection */
function stageFrame() {
  if (!stage.on) return;
  const k = stage.k, w = view.w, h = view.h, t = Math.tan(camera.fov * D2R / 2), d = Math.max(1.02, camera.position.length());
  const r0 = (h / 2) * Math.tan(Math.asin(1 / d)) / t;                         /* the planet's radius on the screen as the camera stands */
  const base = view.phone ? Math.round(h * 0.15) : 0;                          /* how far up the ordinary view is moved (resize) */
  const scale = h * renderer.getPixelRatio() / (2 * t);                        /* the size of a dot at the ordinary view (resize) */
  const place = stagePlace(w, h), Rt = place.r, top = place.apex;              /* as a horizon: this large, its upper edge this far down */
  /* the name is placed by the same figures, in pixels of this window, so the edge that hides its feet is the planet's own */
  if (stage.w !== w || stage.h !== h) { stage.w = w; stage.h = h; const st = opening.el.style;
    st.setProperty('--bt-r', place.r.toFixed(2) + 'px'); st.setProperty('--bt-apex', place.apex.toFixed(2) + 'px'); st.setProperty('--bt-ww', place.ww + 'px'); st.setProperty('--bt-wt', place.wt + 'px'); }
  if (k <= 0) {                                                                /* risen: everything is handed back as resize leaves it */
    stage.on = false; camera.zoom = 1; U.uScale.value = scale; introU.rim.value = introU.stage.value = 0; horizon.mesh.visible = horizon.orbits.visible = false;
    if (view.phone) camera.setViewOffset(w, h, 0, base, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); return;
  }
  const Z = 1 + (Rt / r0 - 1) * k;
  camera.zoom = Z; U.uScale.value = scale * Z;
  camera.setViewOffset(w, h, 0, base - (top + Rt - (h / 2 - base)) * k, w, h);          /* setViewOffset rebuilds the projection, zoom included */
  introU.stageDir.value.copy(stage.v.set(-0.5, 0.62, 0.6).normalize().applyQuaternion(camera.quaternion));      /* from the upper left of the picture, and a little toward the eye */
  /* the scale faces the camera, is measured from the planet's edge as seen from here, and keeps its dashes on the screen */
  const H = horizon.u, R = r0 * Z;
  horizon.mesh.visible = horizon.orbits.visible = true;
  horizon.mesh.quaternion.copy(camera.quaternion);
  H.uLimb.value = d / Math.sqrt(d * d - 1); H.uR.value = R;
  H.uSpan.value = 0.8 * Math.min(Math.acos(clamp(1 - (h - top) / Rt, -1, 1)), Math.asin(Math.min(1, w / 2 / (Rt * 1.07))));
}

/* once a frame until the planet has risen, after the assembly sequence has had its say */
function stepOpening(now, dtm) {
  if (!boot.entered) {
    /* the figures count up toward the true values on the page's own clock, so they keep counting even if the sequence is held */
    const real = performance.now(), dr = Math.min(250, real - (opening.last || real)); opening.last = real;
    opening.shownF += (Math.max(0, opening.pct) - opening.shownF) * Math.min(1, dr / 240);
    const v = Math.round(opening.shownF); if (v !== opening.shown) { opening.shown = v; opening.big.textContent = v + '%'; }
    opening.thingsF += (opening.things - opening.thingsF) * Math.min(1, dr / 420);
    const n = Math.round(opening.thingsF); if (n !== opening.thingsShown) { opening.thingsShown = n; opening.thingsEl.textContent = n.toLocaleString(); }
    const sec = Math.floor((now - intro.start) / 1000);
    if (sec !== opening.sec) { opening.sec = sec; opening.time.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); openingPhase(); }
  }
  if (stage.on) stepStage(now);
  if (opening.gone) return;
  const tc = intro.clock / 1000, te = boot.entered ? (now - intro.exitAt) / 1000 : -1, S = openStars.u;
  const k = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
  /* stars: a slow drift while loading; one surge as the planet goes live, and they fade */
  let speed = 2.6;
  if (te >= 0) speed += 64 * Math.pow(1 - k(0, 1.0, te), 2);
  opening.travel += speed * Math.min(dtm, 100) / 1000;
  S.uTravel.value = opening.travel; S.uStreak.value = Math.min(4.6, speed * 0.055); S.uLine.value = clamp((speed - 2) / 9, 0, 1);
  S.uFade.value = 0.8 * k(1.2, 3.4, tc) * (te >= 0 ? 1.25 * (1 - k(0.3, 1.45, te)) : 1);
  openStars.g.position.copy(camera.position); openStars.g.quaternion.copy(camera.quaternion);
  /* going live: the air flares, the wave across the surface is stronger, and the camera pushes in a touch past its resting
     place and settles back, so the planet arrives with some weight */
  if (te >= 0) {
    introU.glow.value = (intro.done ? 1 : k(3.2, 4.8, tc)) * (1 + 1.1 * Math.exp(-te / 0.3));
    introU.pulseGain.value = 1 + 0.4 * (1 - k(0.2, 1.5, te));
    /* if anything else moves the zoom meanwhile (the visitor scrolling, the window resizing), the push stops and leaves the zoom to them */
    if (opening.zt != null && Math.abs(zoomTarget - opening.zt) > 1e-6) { opening.pushOff = true; opening.push = 0; }
    if (!opening.pushOff) { const push = -0.05 * view.fit * Math.pow(Math.sin(Math.PI * k(0, 1.5, te)), 2); zoomTarget += push - opening.push; opening.push = push; opening.zt = zoomTarget; }
  }
  if (!stage.on) { opening.gone = true; if (!opening.pushOff && Math.abs(zoomTarget - opening.zt) < 1e-6) zoomTarget -= opening.push; opening.push = 0; openStars.g.visible = false; introU.pulseGain.value = 1; if (intro.done) introU.glow.value = 1; }
}
/* which stage the loading has reached, in a few words */
function openingPhase() {
  const w = boot.done ? 'Everything is live' : boot.arming ? 'Opening the globe' : !intro.done && intro.clock < 3600 ? 'Forming the continents' : opening.pct >= 70 ? 'Nearly there' : 'Bringing in live feeds';
  if (opening.phase.textContent !== w) opening.phase.textContent = w;
}
/* The letters' own shape as a mask: what lies under it is seen only on the letters. */
function inkMask(el, sym) {
  const y = $(sym), url = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' + (y.viewBox.baseVal.width + 4) + ' 104">' + y.innerHTML + '</svg>') + '")';
  if (window.CSS && (CSS.supports('mask-image', 'none') || CSS.supports('-webkit-mask-image', 'none'))) { el.style.webkitMaskImage = url; el.style.maskImage = url; } else el.hidden = true;
}
inkMask($('#bt-ink'), '#wm'); inkMask($('#fin-ink'), '#fwm');          /* the glint on the loading screen's name, and the word that opens Finance mode */
/* How far along, in the name itself: the light has climbed this far up the letters (p, 0 to 1). The lit name is seen through a
   window with a soft upper edge. The window moves and the name inside it moves the other way by exactly as much, so the name
   holds still and the edge of the light travels; a narrow second window rides that edge, brightest in mid-climb. The edge is a
   little ahead of the count, so the name is whole a few feeds before the globe opens and stands complete for a moment. Two
   figures say where the windows are, in heights of the name, and the stylesheet does the rest with transform and opacity in
   one timing, so it glides on even while the page is busy with a feed. */
function openingLight(p) {
  const st = opening.word.style;
  st.setProperty('--bt-d', Math.max(0, 1.18 - 1.27 * p).toFixed(4));          /* how far the window is below its place */
  st.setProperty('--bt-f', (1.27 * p - 0.22).toFixed(4));                     /* how far the band's foot is above the name's */
  opening.front.style.opacity = (0.5 * Math.min(1, p * 6) * (1 - Math.pow(p, 6))).toFixed(3);
  opening.halo.style.opacity = (0.22 + 0.78 * p).toFixed(3);          /* the glow along the planet's edge comes up with it */
}
/* a glint crosses the name: a faint one when a feed lands, a bright one when the name is whole */
function openingGlint(bright) {
  if (reduceMotion || !opening.sheen.animate) return;
  if (opening.sheenA) opening.sheenA.cancel();
  opening.sheenA = opening.sheen.animate([{ transform: 'translateX(-206%) skewX(-20deg)', opacity: 0 }, { opacity: bright ? 0.95 : 0.34, offset: 0.5 }, { transform: 'translateX(582%) skewX(-20deg)', opacity: 0 }],
    { duration: bright ? 1050 : 1000, easing: 'cubic-bezier(.45, 0, .55, 1)' });
}
/* a feed has landed: a glint crosses the name (one at a time, and not one for every feed when they come in a rush) */
function openingLanded(now) {
  if (opening.pct < 100 && now - opening.glintAt > 1700) { opening.glintAt = now; openingGlint(false); }
}
/* one tick for each feed, in the order they are asked for: waiting, loading (one that is slow to answer goes on loading), in, or not reached */
function openingTicks() {
  const box = opening.ticks;
  if (box.childElementCount !== steps.length) box.innerHTML = steps.map(() => '<i></i>').join('');
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i].state, s = !st ? '' : st === 'ok' || st === 'err' ? st : 'load', el = box.children[i];
    if ((el.dataset.s || '') !== s) { if (s) el.dataset.s = s; else delete el.dataset.s; }
  }
}
/* ---------- Details: every feed by name, what it is doing and what it has brought ----------
   A button in the lower right corner. Pointing at it with a mouse brings the panel up over the corner, and it goes again a
   moment after the pointer has left both (the moment lets the pointer cross the gap between them). A press (a click, a tap,
   Enter or Space) keeps it up, whether the pointer brought it or not, until it is closed: a second press, Escape, or a press
   anywhere outside it. On a narrow screen it is a sheet from the foot of the screen that covers the button, and only a press
   brings it up: a sheet that came up under a resting pointer would come straight back each time it was closed. When the
   globe is ready to open and the panel is up, the globe waits for the visitor to finish reading, for as long as details.hold;
   the button in the middle still opens it at once. The list is painted only while it can be seen. */
const details = { open: false, stay: false, hold: 20000, heldAt: 0, timer: 0, btn: $('#bo-more'), panel: $('#bo-panel'), list: $('#bo-feeds'), sum: $('#bo-sum'), summed: '' };
function detailsSet(open, stay) {
  clearTimeout(details.timer);
  if (open && boot.entered) return;
  details.stay = open && !!stay;
  if (open === details.open) return;
  details.open = open; details.heldAt = 0;
  if (open) detailsPaint();          /* before it shows, so it never shows the list as it was */
  opening.el.classList.toggle('detailed', open);
  details.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  details.panel.inert = !open;
  if (!open && details.panel.contains(document.activeElement)) details.btn.focus();
}
function detailsSoon(open, ms) { clearTimeout(details.timer); details.timer = setTimeout(() => detailsSet(open, details.stay), ms); }
/* asked by the way in (enterSoon) until it may go: the globe waits while the panel is open, but not for ever */
function detailsHold() {
  if (!details.open) return false;
  const now = performance.now(); if (!details.heldAt) details.heldAt = now;
  if (now - details.heldAt < details.hold) return true;
  detailsSet(false); return false;
}
const DETAILS_WORD = { load: 'loading', slow: 'still loading', err: 'could not be reached', off: 'switched off' };
/* what a feed's line says: what it brought once it is in, where it is coming from while it loads */
function detailsSays(st) {
  const s = st.state, from = st.from === 'this file' ? '' : ' from ' + st.from;
  return !s ? 'waiting' : s === 'ok' ? bootText(st) : s === 'load' || s === 'slow' ? DETAILS_WORD[s] + from : DETAILS_WORD[s] || '';
}
function detailsPaint() {
  const list = details.list, n = { ok: 0, load: 0, wait: 0, err: 0 };
  if (list.childElementCount !== steps.length) {
    list.innerHTML = steps.map(st => '<li><i aria-hidden="true"></i><b>' + esc(st.label) + '</b><span></span></li>').join('');
    list.style.setProperty('--rows', Math.ceil(steps.length / 2));
  }
  steps.forEach((st, i) => {
    const li = list.children[i], s = !st.state ? 'wait' : st.state === 'slow' ? 'load' : st.state === 'off' ? 'ok' : st.state, say = detailsSays(st), out = li.lastElementChild;
    n[s]++;
    if (li.dataset.s !== s) {
      if (details.open && li.dataset.s && s === 'ok') { li.classList.remove('in'); void li.offsetWidth; li.classList.add('in'); }          /* a feed that lands while the list is in view */
      li.dataset.s = s; out.className = s === 'wait' ? 'vh' : '';          /* a feed that is still to come says so only to a screen reader */
    }
    if (out.textContent !== say) out.textContent = say;
  });
  const sum = '<span><i class="ok"></i>' + n.ok + ' in</span>' + (n.load ? '<span><i class="load"></i>' + n.load + ' loading</span>' : '') +
    (n.wait ? '<span><i></i>' + n.wait + ' to come</span>' : '') + (n.err ? '<span><i class="err"></i>' + n.err + ' not reached</span>' : '');
  if (sum !== details.summed) { details.summed = sum; details.sum.innerHTML = sum; }
}
{
  const mouse = e => e.pointerType === 'mouse' && !view.phone;          /* (a narrow screen has the sheet, which only a press brings up) */
  details.btn.addEventListener('pointerenter', e => { if (!mouse(e)) return; if (details.open) clearTimeout(details.timer); else detailsSoon(true, 70); });
  details.panel.addEventListener('pointerenter', e => { if (mouse(e) && details.open) clearTimeout(details.timer); });
  for (const el of [details.btn, details.panel]) el.addEventListener('pointerleave', e => {
    if (!mouse(e)) return;
    if (!details.open) clearTimeout(details.timer); else if (!details.stay) detailsSoon(false, 260);
  });
  /* A press keeps the panel up, and a second press closes it. (A press never closes a panel the pointer has only just brought up:
     moving to the button and pressing it is one gesture, and the panel comes up partway through it.) */
  details.btn.addEventListener('click', () => { if (details.open && details.stay) detailsSet(false); else detailsSet(true, true); });
  $('#bo-close').addEventListener('click', () => detailsSet(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && details.open) detailsSet(false); });
  document.addEventListener('pointerdown', e => { if (details.open && !details.btn.contains(e.target) && !details.panel.contains(e.target)) detailsSet(false); }, true);
}
/* The name leaves a moment before the planet does (the stylesheet says how): it stands behind the planet's edge only while the
   planet is a horizon. So the way in, when it is known in advance, goes by way of this: the name fades, and then() is called
   when the fade has finished, however long the page takes to get round to it. In a tab that is not showing nothing is drawn,
   so nothing fades: the planet goes at once, and the name with it, quickly, as it does when the visitor skips ahead. A fade
   that never reports is not waited for for ever either. With reduced motion there is no fade, and it all goes at once. */
const LEAVE_MS = 460;          /* the length of the fade (the stylesheet's .46s) */
function openingLeave(then) {
  if (boot.entered) return;
  if (reduceMotion || document.hidden) return void setTimeout(then, document.hidden ? 0 : LEAVE_MS);
  let done = false;
  const go = late => { if (done) return; done = true; opening.stage.removeEventListener('transitionend', end); if (late === true) opening.el.classList.remove('leaving'); then(); };
  const end = e => { if (e.target === opening.stage && e.propertyName === 'opacity') go(); };
  opening.stage.addEventListener('transitionend', end); setTimeout(() => go(true), LEAVE_MS + 5000);
  opening.el.classList.add('leaving');
}
/* the words and figures on the loading screen: how far along, what is loading, and what has arrived */
function paintOpening(fin, cur) {
  /* The name measures the wait: the count reads 100 when enough feeds are in for the globe to open (nine in ten, maybeEnter).
     The true count of feeds is in the corner, and each feed has its tick. */
  const pct = boot.done ? 100 : Math.min(100, Math.round(fin.length / Math.ceil(steps.length * 0.9) * 100));
  if (pct !== opening.pct) { opening.pct = pct; openingLight(pct / 100); if (pct === 100 && !boot.entered) { opening.el.classList.add('full'); openingGlint(true); } }
  if (fin.length > opening.landed) { opening.landedAt = performance.now(); if (!boot.entered) openingLanded(opening.landedAt); }
  opening.landed = fin.length;
  const count = fin.length + ' of ' + steps.length;
  if (opening.count.textContent !== count) opening.count.textContent = count;
  let things = 0; for (const k in layers) { const L = layers[k]; if (L && L.on && L.items) things += L.items.length; }
  opening.things = things;
  openingTicks();
  if (details.open) detailsPaint();
  openingPhase();
}
/* The moment the planet goes live: a wave of light across its surface from the centre of the view, and the mark leaves the
   loading screen for its place in the top bar. It is moved and scaled from where it stands to exactly where
   the top bar's own mark is, which fades in underneath it; the loading screen is taken away once it has landed. */
function openingEnter(now) {
  const from = opening.mark.getBoundingClientRect(), to = $('.brand .mark').getBoundingClientRect();
  if (!reduceMotion && from.width && to.width) {
    app.classList.add('marking'); setTimeout(() => app.classList.remove('marking'), 1040);
    opening.mark.style.transform = 'translate(' + ((to.left + to.right - from.left - from.right) / 2).toFixed(2) + 'px,' + ((to.top + to.bottom - from.top - from.bottom) / 2).toFixed(2) + 'px) scale(' + (to.width / from.width).toFixed(4) + ')';
  }
  if (!opening.on || opening.gone) return;
  introU.pulseDir.value.copy(camera.position).normalize(); intro.pulseAt = now;
}
