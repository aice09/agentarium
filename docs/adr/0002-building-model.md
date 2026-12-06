# 0002 Buildings are regions on a tile grid with thin walls, doors and vertical links

Status: accepted (2026-12-06)

## Context
The building must be real: walls block, doors connect, stairs and lifts join floors, restricted rooms
enforce access, and it must be configurable (any number of floors, sizes, rooms) and saved.

## Decision
`web/world/building.js` defines the model; details in [docs/world/BUILDING_MODEL.md](../world/BUILDING_MODEL.md).
- A floor is a `width x height` tile grid split into non-overlapping rectangular **regions** (rooms,
  corridors, the lift and stair core, emergency stairs).
- **Walls are thin**: they sit on the edge between two tiles of different regions. A **door** is an
  edge you may cross, optionally `restricted` (role-based access).
- **Links** join regions across floors: stairs and emergency stairs between neighbouring floors, one lift
  with a stop on every floor.
- Furniture is a separate list (`furnish(floor)`) whose items block tiles.
- Connectivity is computed from this data (`passable`, `reachable`, `validate`), never from how close
  things look on screen.
- The format is our own JSON, generated from a short config by `generate(config)` with floor templates.

## Why our own JSON and not Tiled maps
Tiled is excellent for hand-placing tiles, but the buildings here are generated from a user's config
(floor counts, templates, sizes) and edited in the page. A Tiled map would need a converter both ways
and could not express doors, access rules or lifts without custom properties. Tiled stays useful for
hand-authored room interiors: milestone 3 may add an importer for Tiled `.tmj` room templates.

## Consequences
- Rooms are rectangles. L-shaped rooms are two regions with an open edge (a door the full length).
- Generated layouts are a starting point; the building editor (milestone 2) moves and resizes regions,
  and `validate()` must pass before a change is saved.
