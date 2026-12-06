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
(milestone 2) moves and resizes rooms afterwards.

## Checks

`validate(building)` returns readable problems; an empty list means the building is sound:
- no two floors on the same level, region ids unique, regions inside their floor and not overlapping;
- every door sits on a real wall (between two regions, or on the outer wall for the entrance);
- there is a street entrance;
- with every key, every region is reachable from the entrance, across floors.

`reachable(building, fromRegion, role)` floods through doors (respecting access for that role), stairs
and the lift. `passable(floor, x, y, side, role)` answers one step; navigation (milestone 2) runs A* on it.

Tests: [`tests/building.test.mjs`](../../tests/building.test.mjs).

## Adding a room, a floor, a template

- A room on an existing floor: add it to that floor's `rooms` list in the config (name, department,
  kind, weight, restricted).
- A floor: add an entry to `floors` with a new `level`; stairs and the lift extend to it.
- A floor template: add an entry to `TEMPLATES` with its room list. A new room `kind` also needs a
  furniture rule in `furnish.js` and a floor finish in `web/render/section.js` (sprites, from milestone 3).
