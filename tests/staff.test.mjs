import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, defaultFloors } from "../web/world/building.js";
import { furnish } from "../web/world/furnish.js";
import { createStaff, tickStaff } from "../web/world/staff.js";
import { position } from "../web/world/crowd.js";

// a seeded random so the run is the same every time
const seeded = s => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

test("simulated staff wander the building: everyone is marked simulated, nobody shares a tile, some change floors", () => {
  const b = generate({ name: "T", floors: defaultFloors(1, 3) }), items = new Map(b.floors.map(f => [f.id, furnish(f)]));
  const staff = createStaff(b, items, 16, seeded(7));
  assert.equal(staff.people.length, 16);
  assert.ok(staff.people.every(p => p.kind === "simulated"));
  const start = new Map([...staff.crowd.walkers].map(([id, w]) => [id, w.floor])), seen = new Set();
  for (let t = 0; t < 120000; t += 50) {
    tickStaff(staff, 50);
    const tiles = new Set();
    for (const w of staff.crowd.walkers.values()) {
      if (w.transit) continue;
      const key = `${w.floor}|${w.x},${w.y}`;
      assert.ok(!tiles.has(key), `two people on ${key} at ${t} ms`); tiles.add(key);
      if (w.floor !== start.get(w.id)) seen.add(w.id);
      const p = position(w); assert.ok(p && Number.isFinite(p.x) && Number.isFinite(p.y));
    }
  }
  assert.ok(seen.size >= 3, `only ${seen.size} changed floors`);
});
