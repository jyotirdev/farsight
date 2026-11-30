---
paths:
  - "src/app/10-scene.js"
  - "src/app/35-sky.js"
  - "src/app/89-cinema.js"
  - "src/app/86-open.js"
  - "src/app/87-music.js"
  - "src/app/88-tour.js"
  - "src/style.css"
---

# Rendering and motion

- One draw call per layer. Do not create an object per marker.
- Allocate nothing inside the frame loop: reuse vectors and arrays.
- The opening sequence and the tour are tuned by eye. Change timings, easing or camera paths only when asked, and keep the finished state identical.
- The press that starts the tour must stay light. Anything slow belongs in `musicWarm` or another idle step, not in `startTour`; check with `node tests/smoke.js ok tourwarm`.
- Camera and view offsets move in fractions of a pixel. Never round them to whole pixels.
- The land dots have all landed only when `introU.build` is `BUILT` (see the note above it in `10-scene.js`). Anything that ends the opening, skips it or resets it must leave that value there; `node tests/smoke.js ok south` counts dots that are off the ground and must report none.
- While the page loads the planet is framed by the stage in `86-open.js`: until `stage.on` is false, the camera's zoom and view offset and `U.uScale` belong to `stageFrame`, and `introU.rim`, `introU.stage` and the grid (`introU.wire`) to `stepStage`; all of them must be back at rest when it ends. `node tests/smoke.js ok skip` checks that the ordinary view is handed back exactly; run it with `REDUCED=1` too.
- The loading screen moves by `transform` and `opacity` only, so it stays smooth while a feed is being parsed. Do not animate anything there that needs layout or paint.
- Everything animated must have a still fallback under `prefers-reduced-motion`.
- Colour is for data. Interface chrome stays neutral.
- The stars and the Sun's glare keep their depth test, so the globe and the Moon hide them. Do not switch it off: `node tests/smoke.js ok sky` puts the Sun behind the Earth and reads the middle of the globe.
- The sky is worked out from the date. A change to `subsolar`, `sunEcl`, `moonInfo`, `seasonNext`, `planetsAt`, `skyTick`, `seeSky` or `stationPasses` must still pass `node tests/smoke.js ok sky`, which compares them with PyEphem.
- Something in the sky that can be selected carries `sky: true`, so that selecting it does not fly the camera to the place it is over (which would put it behind the camera). Planet names stay out of Finance mode and its opening.
- Check at phone width and at a narrow desktop width.
- A scrolling panel is an element with the `scroll` class. The class brings the thin scrollbar, the gutter measured into `--sbw` so both sides keep the same inset, and the foot that fades while there is more below (`.scroll::after`, switched by `scrollFeet` in `30-ui.js`). Do not put another `::after` on such an element, and do not give it a child that can stick out to the right.
- In Finance mode the right-hand panel (`#fin2`) and an open card share one place: the card wins while `.inspector` has `has-detail`. On a phone the two Finance panels are one sheet, chosen by `data-fin-tab` on `#app`.
- A change of map in Finance mode runs `finWipe`, which borrows the opening's ring (`uWipe`, `uWipeDir`, `uWipeGlow`) and must leave `uWipe` at 2 and the glow at 0 when it ends. It never runs during the opening or under reduced motion.
- Finance mode's opening (`financeIntro`) is timed in two places that must agree: `FIN_LONG` and the moments in its loop, and the keyframes in `style.css` (`fin-veil`, `fin-bar`, `fin-bloom`, `fin-draw`, `fin-pour`, `fin-sheen`, `fin-out`). Its leaving (`financeOutro`) borrows the same ring and must also leave `uWipe` at 2 and the glow at 0. Anything that needs the ordinary globe at once calls `setFinance(false, true)` or `financeSettle()`. Look at both with `POLISH=film node tests/smoke.js ok polish`, which holds each at chosen moments.
- The name and the Live and Finance switch stay visible through the opening (`#app.fin-launch .brand` and `.mode-pill` are raised above `#fin-intro`). Do not cover them.
- On a phone the panels are one sheet whose height is `--sheet` on `#app` (40%, or 76% while `data-sheet="tall"`). Place anything that sits against the sheet from that variable, never from a number of your own. A card over the sheet must be opaque, under `.lowfx` too.
- A thumb that slides (the Live and Finance switch, the dock's tabs) is drawn by the box, as its `::before`, and moved with `transform`. The buttons inside stay see-through. Do not give the selected button a background of its own.
- A base rule that hides something for every width (`display: none`) must come before the phone block that shows it; put after, it wins and the thing never appears.
- After any change to layout or style, run `node tests/smoke.js ok audit` and `node tests/smoke.js ok polish` at desktop and phone size and look at the pictures they write.
