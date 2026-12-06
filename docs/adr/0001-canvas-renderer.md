# 0001 Keep Canvas 2D behind a renderer interface; no Phaser

Status: accepted (2026-12-06)

## Context
The redesign asks whether to migrate to Phaser. Today the page is plain ES modules drawing on Canvas 2D,
served from the plugin folder with no build step and no dependencies. Phaser would bring a scene graph,
sprite batching (WebGL), cameras, tweens and a loader.

## Decision
Stay on Canvas 2D. Put drawing behind a small interface (`createSectionView(canvas).draw(building, furniture, focus)`
in `web/render/section.js`, to grow into a `Renderer` with `draw`, `pick(x, y)` and a camera) that only reads
data. Static floor layers are baked once into an offscreen canvas and scaled with smoothing off.

## Why
- Phaser is about 1 MB minified. It would have to be vendored into `web/` (no install step, ADR 0003),
  and every view would be rewritten against its scene model at once.
- The hard parts asked for (building model, navigation, character state, AI boundaries) are engine-free
  logic that must be tested in node anyway.
- The target of 50 visible characters on a pre-baked floor is a few hundred `drawImage` calls a frame,
  well inside Canvas 2D.

## Consequences
- We write our own camera (pan, zoom, follow), hit-testing and atlas drawing (milestones 4 and 7).
- Revisit if a measured frame budget is missed at 50 characters (milestone 7 measures it). Because
  rendering sits behind the interface, a Phaser or WebGL renderer can replace it without touching the
  world or character code.
