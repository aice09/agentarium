# Building model

Code: [`web/world/building.js`](../../web/world/building.js) (model, generator, checks) and
[`web/world/furnish.js`](../../web/world/furnish.js) (furniture). Decision: [ADR 0002](../adr/0002-building-model.md).

## Shape of the data

```js
{
  id: "agentarium-hq", name: "Agentarium HQ", projection: "isometric",
  floors: [{
    id: "l2", name: "Engineering and Operations", level: 2, template: "engineering", width: 56, height: 24,
    regions: [ // non-overlapping rectangles in tiles
      { id: "l2:core", name: "Lift and stairs", kind: "core", x: 0, y: 0, w: 6, h: 24 },
      { id: "l2:corridor", name: "Corridor", kind: "corridor", x: 6, y: 11, w: 46, h: 2 },
      { id: "l2:security-operations-center", name: "Security Operations Center", dept: "security", kind: "noc",
        restricted: true, x: 43, y: 0, w: 9, h: 11, capacity: 4 }, ...
    ],
    doors: [ // an edge between tile (x, y) and its neighbour on `side` that people may cross
      { floor: "l2", x: 47, y: 10, side: "s", restricted: true }, ...
      { floor: "l1", x: 7, y: 23, side: "s", outside: true }   // the street entrance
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
`?floors=2,6` to try one. Sizes: `small` 40 x 20, `medium` 56 x 24, `large` 72 x 28, or any width and
height (24 to 160 by 14 to 60 tiles).

## How a floor is laid out (generator v0)

```
x=0      6                                              W-4  W
 ┌──────┬──────────┬────────┬───────────┬─────────────┬────┐
 │ lift │  room    │ room   │  room     │   room      │ em │  rooms above the corridor,
 │      │    ▼     │   ▼    │    ▼      │     ▼       │ er │  each with a door in its bottom wall
 │      ├──────────┴────────┴───────────┴─────────────┤ ge │
 │ core ▶            corridor (2 tiles)               ◀ nc │
 │      ├──────────┬────────┬───────────┬─────────────┤ y  │
 │stairs│    ▲     │   ▲    │    ▲      │     ▲       │    │  rooms below, doors in their top wall
 └──────┴─▲────────┴────────┴───────────┴─────────────┴────┘
          street entrance (lowest above-ground floor)
```

Every floor has the core and the emergency stairs in the same place, so stairs and the lift line up.
Rooms share the row by their `weight`. This is a starting layout; the editor (milestone 2) moves and
resizes rooms afterwards.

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
  furniture rule in `furnish.js` and a floor finish in `web/render/iso.js` (sprites, from milestone 3).
