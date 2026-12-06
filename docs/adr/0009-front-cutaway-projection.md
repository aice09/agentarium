# 0009 The building is drawn as a front cutaway, every floor visible

Status: accepted (2026-12-06). Supersedes the 2:1 isometric projection first written into the style guide.

## Context
The owner's reference image (2026-12-06) shows the whole office building cut open from the front: floors
stacked, each seen from the front and a little from above, rooms side by side along the back wall with
glass fronts and doors, a walkway with a glass railing in front, a central stair and lift core, brick
sides, a street at the bottom, signs on every room and floor. The first prototype drew one floor at a
time in 2:1 isometric, which does not match.

## Decision
- Projection: oblique front view (`web/render/section.js`). A tile is 16 px across; each tile of depth
  moves 7 px up and 2 px right; heights go straight up. Walls 64 px, slab 14 px.
- Layout (in `generate`): on every floor one row of rooms along the back, a 3-tile walkway in front,
  the stair and lift core in the middle, emergency stairs at the right end, all lined up between floors.
- The default view shows the whole building; choosing a floor zooms to it; drag pans, the wheel zooms.

## Consequences
- Rooms are one row deep. A floor with many rooms is wide (the default building is 88 tiles), so the
  camera (pan, zoom, follow) matters more than in an isometric single-floor view.
- The building model is unchanged (ADR 0002); only the generator's layout and the renderer changed.
