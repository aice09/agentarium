# Building model

Code: [`web/world/building.js`](../../web/world/building.js) (model, generator, checks) and
[`web/world/furnish.js`](../../web/world/furnish.js) (furniture). Decision: [ADR 0002](../adr/0002-building-model.md).

## Shape of the data

```js
{
  id: "agentarium-hq", name: "Agentarium HQ", projection: "isometric",
  floors: [{
    id: "l2", name: "Engineering and Operations", level: 2, template: "engineering", width: 88, height: 12,
    regions: [ // non-overlapping rectangles in tiles; y = 0 is the back wall
      { id: "l2:corridor", name: "Walkway", kind: "corridor", x: 0, y: 9, w: 88, h: 3 },
      { id: "l2:core", name: "Stairs and lift", kind: "core", x: 40, y: 0, w: 8, h: 9 },
      { id: "l2:security-operations-center", name: "Security Operations Center", dept: "security", kind: "noc",
        restricted: true, x: 32, y: 0, w: 8, h: 9, capacity: 4 }, ...
    ],
    doors: [ // an edge between tile (x, y) and its neighbour on `side` that people may cross
      { floor: "l2", x: 36, y: 8, side: "s", restricted: true }, ...
      { floor: "l1", x: 2, y: 11, side: "s", outside: true }   // the street entrance
    ],
  }],
  links: [ // vertical connections
    { kind: "stairs", from: "l1:core", to: "l2:core" },
    { kind: "emergency", from: "l1:exit", to: "l2:exit" },
    { kind: "lift", stops: ["b1:core", "l1:core", "l2:core", "l3:core"] }
  ]
}
```

- **Walls are implied.** Any edge between tiles of two different regions is a wall unless a door is on it.
  The outline of the floor is the outer wall.
- **kind** chooses the floor finish and the furniture rules: `workspace`, `meeting`, `servers`, `noc`,
  `lab`, `studio`, `kitchen`, `cafe`, `lounge`, `reception`, `lobby`, `library`, `garden`, `workshop`,
  `storage`, `loading`, `electrical`, plus `core`, `corridor`, `exit`.
- **restricted** rooms are open only to roles that match the department's pattern in `ACCESS`
  (for example the data center: devops, sre, infra, network, storage, maintenance, security).

## The config a user writes (or the setup wizard fills in)

```js
generate({
  name: "Agent Town HQ",
  floors: [
    { id: "b1", name: "Infrastructure", level: -1, template: "infrastructure", size: "medium" },
    { id: "l1", name: "Main Office", level: 1, template: "collaboration", width: 64, height: 26 },
    { id: "l2", name: "Engineering", level: 2, template: "engineering",
      rooms: [["Platform Team", "engineering", "workspace", 2], ["War Room", "operations", "meeting", 1, false]] },
  ],
})
```

`defaultFloors(basements, aboveGround)` gives a sensible starting list for any count; the page accepts
`?floors=2,6` to try one. Sizes (width x depth): `small` 48 x 10, `medium` 64 x 12, `large` 80 x 14, or
any width and depth (24 to 200 by 8 to 30 tiles). A floor is widened when its rooms need more room, and
floors without their own width share one, so the building is a straight block.

## How a floor is laid out (generator v0, ADR 0009)

Seen from the front; y = 0 is the back wall.

```
x=0                         cx            cx+8                        W-4   W
 ┌────────┬─────────┬──────┬──────────────┬─────────┬────────┬───────┬─────┐ y=0
 │ room   │ room    │ room │ stairs  lift │ room    │ room   │ room  │ em. │
 │        │         │      │  ╱╱╱    ▯▯▯  │         │        │       │stair│
 │        │         │      │  ╱╱╱         │         │        │       │     │
 └───▯────┴────▯────┴──▯───┴──▯───────▯───┴────▯────┴───▯────┴───▯───┴──▯──┘ y=H-4
   walkway, 3 tiles deep, with a glass railing along the front               y=H-3..H-1
 ▯ street entrance (lowest floor above ground)
```

Every floor has the core in the middle and the emergency stairs at the right end, so stairs and the
lift line up. Rooms share each half by their `weight`. This is a starting layout; the editor
changes it afterwards (see below).

## Checks

`validate(building)` returns readable problems; an empty list means the building is sound:
- no two floors on the same level, region ids unique, regions inside their floor and not overlapping;
- every door sits on a real wall (between two regions, or on the outer wall for the entrance);
- there is a street entrance;
- with every key, every region is reachable from the entrance, across floors.

`reachable(building, fromRegion, role)` floods through doors (respecting access for that role), stairs
and the lift. `passable(floor, x, y, side, role)` answers one step; navigation runs A* on it (below).

Tests: [`tests/building.test.mjs`](../../tests/building.test.mjs).

## Adding a room, a floor, a template

- A room on an existing floor: add it to that floor's `rooms` list in the config (name, department,
  kind, weight, restricted).
- A floor: add an entry to `floors` with a new `level`; stairs and the lift extend to it.
- A floor template: add an entry to `TEMPLATES` with its room list. A new room `kind` also needs a
  furniture rule in `furnish.js` and a floor finish in `web/render/section.js` (sprites, from milestone 3).

## Walking: navigation and crowds

- `web/world/nav.js`: `prepare(building, furniture)` marks the tiles furniture covers (rugs and stairs stay
  walkable) and where each floor boards the stairs (the tile in front of their foot) and the lift (the tile in
  front of its door). `findPath(nav, from, to, role)` is A* over all floors at once: a step costs 1, the
  stairs 10 per floor, the lift 8 to wait plus 2 per floor. It returns `[{ floor, x, y, via? }]` or `null`
  (locked door for this role, furniture or a wall in the way, not a floor tile). `spotIn(nav, roomId, seed)`
  picks a free tile in a room.
- `web/world/crowd.js`: each walker holds the tile it stands on and the one it steps into, so nobody shares a
  tile. A blocked walker waits 0.9 s, then plans around the blocker; in a one-tile doorway one of the two
  steps aside. Stairs take 2.2 s a floor and the lift 2.6 s; nobody teleports. `step(crowd, ms)` is driven by
  the page or a test; `position(walker)` says where to draw them (`null` while inside the lift).
- `web/world/staff.js`: simulated staff (ADR 0008, marked `simulated`) wander between rooms so the movement
  can be seen before real agents move in (milestone 6).

Tests: [`tests/nav.test.mjs`](../../tests/nav.test.mjs), [`tests/crowd.test.mjs`](../../tests/crowd.test.mjs),
[`tests/staff.test.mjs`](../../tests/staff.test.mjs).

## Setting up and editing the building

`set up building` (or `edit building` once one is saved) in the building view, or `?setup` in the address,
opens one dialog in four steps:

1. **Building**: name and description.
2. **Floors**: how many basements (0 to 5) and floors above ground (1 to 12), then per floor a name, a
   template and a size (small, medium, large). Floors are added and removed at the top and the bottom;
   the arrows swap a floor with its neighbour, contents included.
3. **Rooms**: per floor, each room's name, department, kind, size (1 to 5, its share of the row) and
   whether it is locked to roles with a key; add, remove, reorder, or reset to the template.
4. **Review**: the same checks the server runs (`cleanConfig`, `generate`, `validate`) with readable
   reasons. `displaced(before, after, people)` lists everyone standing in a floor or room the change
   removes; applying it needs a tick on "I understand".

Saving goes through the local API (ADR 0005): `PUT /api/building` with the page's per-launch key and its
own Origin. The server cleans and checks the building again and writes `~/.claude/agentarium/building.json`
(mode 600) whole or not at all; `GET` reads it back, `DELETE` returns to the default. On the GitHub Pages demo
a change stays in that browser tab.

Not in this version: dragging rooms on the drawing, free room widths in tiles, more than one lift.
