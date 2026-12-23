# Nonogram — Spec

718labs client-only game. Zero-build vanilla HTML/CSS/ES modules, no server
components, no account. Mobile-first, responsive, modern clean gamey UI in the
Five Dice / Five Letters / Solitaire style (slate + emerald + amber, Space
Grotesk / Inter / JetBrains Mono).

## Gameplay
- Picture-logic grids: 5×5, 10×10, 15×15, plus a Daily puzzle (same for
  everyone, date-seeded, size rotates by weekday: Sun/Sat 15, Mon/Thu 5,
  Tue/Wed/Fri 10) with streak tracking.
- Pictures: original curated pixel art (heart, rocket, castle, owl…) mixed
  with seeded mirror-symmetric generated pictures for replay value.
- Row/column run-length clues; clue dims when its line matches. Win when every
  line's filled runs match the clues; picture name revealed on completion.
- Fill / Mark (✕) paint modes, drag painting, drag-from-painted erases,
  right-click marks. Mistake-check toggle (default on, counted, placement
  rejected with flash). Hint reveals/corrects one cell, counted. Undo, clear,
  pause, timer, mistakes/hints HUD.
- Stats per size (solved, best time), daily streak/best/wins, save/resume in
  localStorage (stale daily saves discarded), share result, Web Audio sounds
  with mute, dark/light themes, rules dialog with teaching tips.

## Input
Unified Pointer Events for mouse/trackpad/touch/pen — one code path, pointer
capture for drag paint, `touch-action: none` on the board, hover styles gated
behind `@media (hover:hover) and (pointer:fine)`, never required. Keyboard:
F = fill mode, X = mark mode, Ctrl/Cmd+Z = undo.

## PWA
Installable from day one: `manifest.webmanifest` (standalone, start_url/scope
".", 192/512 + maskable 512 icons), `sw.js` precaches the app shell
(cache-first static, network-first navigation fallback, old-cache cleanup),
install button via `beforeinstallprompt`, iOS Share → Add to Home Screen
hint, permanent "Install on your phone" section in the rules dialog.
PNG/ICO/Apple-touch favicons.

## Asset versioning
CSS/JS URLs carry a shared `?v=YYYYMMDD-<tag>` version (currently
`20261223-nono001`); bump it on any CSS/JS change and update the `sw.js`
cache name to match.

## Tests
`npm test` — clue generation, curated picture validity, win check,
generated-picture symmetry/validity, daily determinism/rotation, PWA wiring,
pointer-input wiring. `npm run check` — syntax.
