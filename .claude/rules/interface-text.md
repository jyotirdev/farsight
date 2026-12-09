---
paths:
  - "src/index.html"
  - "src/app/00-core.js"
  - "src/app/30-ui.js"
  - "src/app/32-cue.js"
  - "src/app/85-finance.js"
---

# Interface text

- Plain words a newcomer understands. Explain what a thing is before giving its numbers.
- Sentence case. British spelling: colour, licence (noun), kilometre.
- No jargon or bare abbreviations: write the long form first, then the short one in brackets.
- Units in words people use: km, km/h, °C, MW. Numbers through `num()`.
- State where the data comes from and how old it is when that matters.
- Errors say what happened and what still works. They do not apologise.
- Key caps (`<kbd>`) are hidden at phone width. Put any words that only make sense with a keyboard, the key included, inside `<span class="desk">` so the sentence still reads without them.
- Words that only make sense on a phone go inside an element with the class `hand`; it is hidden everywhere else. Do not describe a control to a visitor who cannot see it.
- A control says what it does in its `title`, as a short phrase with no full stop, and with its key in brackets at the end if it has one: `Save a picture of the globe (P)`. `32-cue.js` shows that as the control's label, with the key set apart. Give an icon-only button an `aria-label` as well.
- A number in a panel is worked out from data the page holds, never typed in. In Finance mode that means `eco.figures` through `ecoValue`, `ecoSpread` and `ecoPlace`.
