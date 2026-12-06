import test from "node:test";
import assert from "node:assert/strict";
import { generate, defaultFloors } from "../web/world/building.js";
import { furnish } from "../web/world/furnish.js";
import { prepare, spotIn } from "../web/world/nav.js";
import { createCrowd, add, send, step, position } from "../web/world/crowd.js";

const bl = generate({ name: "T", floors: defaultFloors(1, 3) });
const nav = prepare(bl, new Map(bl.floors.map(f => [f.id, furnish(f)])));
const rooms = bl.floors.flatMap(f => f.regions.filter(r => r.dept && !r.restricted).map(r => r.id));

function run(crowd, ms, check) { for (let t = 0; t < ms; t += 50) { step(crowd, 50); check?.(); } }
function noSharing(crowd) {
  const at = new Map();
  for (const w of crowd.walkers.values()) {
    if (w.transit) continue;
    const key = `${w.floor}|${w.x},${w.y}`;
    assert.ok(!at.has(key), `${w.id} and ${at.get(key)} stand on the same tile ${key}`);
    at.set(key, w.id);
  }
}

test("twenty people crossing the building never share a tile, never teleport, and get where they were sent", () => {
  const crowd = createCrowd(nav);
  for (let i = 0; i < 20; i++) {
    add(crowd, `p${String(i).padStart(2, "0")}`, spotIn(nav, rooms[i % rooms.length], i * 7), { role: "developer", speed: 0.8 + (i % 5) / 10 });
    assert.ok(send(crowd, `p${String(i).padStart(2, "0")}`, spotIn(nav, rooms[(i * 7 + 3) % rooms.length], i * 13)));
  }
  const last = new Map();
  run(crowd, 180000, () => {
    noSharing(crowd);
    for (const w of crowd.walkers.values()) {
      const was = last.get(w.id);
      if (was && !w.transit && !was.transit && was.floor === w.floor) assert.ok(Math.abs(was.x - w.x) + Math.abs(was.y - w.y) <= 1, `${w.id} jumped`);
      last.set(w.id, { floor: w.floor, x: w.x, y: w.y, transit: !!w.transit });
    }
  });
  const stuck = [...crowd.walkers.values()].filter(w => !w.arrived).map(w => w.id);
  assert.deepEqual(stuck, [], "everyone arrived");
});

test("two people meeting head-on in a doorway sort it out", () => {
  const crowd = createCrowd(nav), f = nav.floors.get("l2").f;
  const r = f.regions.find(x => x.name === "Engineering Department"), door = f.doors.find(d => d.x >= r.x && d.x < r.x + r.w && d.y === r.y + r.h - 1);
  add(crowd, "in", { floor: "l2", x: door.x, y: door.y + 2 }); add(crowd, "out", { floor: "l2", x: door.x, y: door.y - 1 });
  send(crowd, "in", { floor: "l2", x: door.x, y: door.y - 2 }); send(crowd, "out", { floor: "l2", x: door.x, y: door.y + 2 });
  run(crowd, 20000, () => noSharing(crowd));
  assert.ok(crowd.walkers.get("in").arrived && crowd.walkers.get("out").arrived);
});

test("nobody can be sent where their role may not go", () => {
  const crowd = createCrowd(nav);
  add(crowd, "dev", spotIn(nav, "l1:main-lobby"), { role: "frontend-developer" });
  assert.equal(send(crowd, "dev", spotIn(nav, "b1:data-center")), false);
  add(crowd, "sre", spotIn(nav, "l1:main-lobby", 3), { role: "sre-engineer" });
  assert.equal(send(crowd, "sre", spotIn(nav, "b1:data-center")), true);
});

test("a ride in the lift takes time and the rider is out of sight meanwhile", () => {
  const crowd = createCrowd(nav), from = spotIn(nav, "b1:makerspace"), to = spotIn(nav, "l3:ai-laboratory", 2);
  add(crowd, "r", from, { role: "researcher" }); send(crowd, "r", to);
  let hidden = 0, climbing = 0;
  run(crowd, 60000, () => { const p = position(crowd.walkers.get("r")); if (!p) hidden++; else if (p.climb != null) climbing++; });
  assert.ok(crowd.walkers.get("r").arrived);
  assert.ok(hidden > 10 || climbing > 10, "the trip between floors was not instant");
});
