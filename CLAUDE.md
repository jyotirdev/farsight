@AGENTS.md

## Claude Code

- Path-scoped rules for feeds, interface text, rendering and generated files are in `.claude/rules/`.
- `/add-layer` walks through adding a data layer or source.
- `/verify` builds and runs the checks; use it before saying work is finished. After a change to how anything looks, it also means looking at the pictures from `node tests/smoke.js ok audit` and `node tests/smoke.js ok polish`, at desktop and phone size. After a change to how anything moves, it also means `node tests/smoke.js ok smooth` at both sizes and with `REDUCED=1`.
- `/release` prepares a version bump, changelog entry and tag. It never pushes.
