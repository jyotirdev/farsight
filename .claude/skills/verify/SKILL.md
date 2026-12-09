---
name: verify
description: Build FarSight and run its checks. Use after any change to src/, assets/ or tools/, and before saying a piece of work is finished.
---

1. Build and syntax-check:
   ```bash
   node tools/build.js && node --check .build/app.check.js
   ```
2. Run the smoke tests that cover what changed, plus the two that always run. Each must end with `errors: none`.
   ```bash
   node tests/tones.js
   node tests/smoke.js ok quake
   node tests/smoke.js offline boot
   node tests/smoke.js ok quake phone
   ```
   Feature checks: `tour`, `open`, `nuclear`, `cable`, `camlive`, `infra`, `place`, `search`, `radio`, `news`, `launch`, `sat`, `orbit`, `zoom`, `overlay`, `views`, `fine`, `energy`, `toggle`, `sky`, `limits`, `cinema`, `linked`, `finance`, `world`, `audit`, `polish`, `smooth`, `labels`, `leak`, `hidden`, `keepplace`, `pulse`, `srcwrap`. See `tests/README.md`.
   Run the checks one at a time. Side by side on a small machine they are slower in all, and `views`, `limits`, `energy` and the tour checks fail for no fault of the page when their timings slip.
3. If the change touches layout, style or motion, run `node tests/smoke.js ok audit` and `node tests/smoke.js ok polish` at desktop and phone size and look at every picture they write to `tests/out/`. If it touches how anything appears, goes or moves, also run `node tests/smoke.js ok smooth` at desktop and phone size and with `REDUCED=1`. It must end with `errors: none`, and the pictures must look right: the check only measures insets, sideways scrolling and the fading foot.
4. Confirm `git status` shows the rebuilt `index.html` alongside the source change.
5. Report in three parts: what changed, what was checked and passed, and what could not be checked here. The tests use stand-in data, so real feeds, real video, sound, full-speed motion and a real finger on a real phone are always in the last part.
