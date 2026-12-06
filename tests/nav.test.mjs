import test from "node:test";
import assert from "node:assert/strict";
import { generate, defaultFloors, passable, regionAt } from "../web/world/building.js";
import { furnish } from "../web/world/furnish.js";
import { prepare, findPath, free, spotIn } from "../web/world/nav.js";

const make = (b = 1, a = 3) => { const bl = generate({ name: "T", floors: defaultFloors(b, a) }); return prepare(bl, new Map(bl.floors.map(f => [f.id, furnish(f)]))); };
const nav = make();
const room = (id, seed = 0) => spotIn(nav, id, seed);

// every step of a path is legal: one tile on the same floor through an open edge, or a stairs or lift transfer
function legal(nav, path, role) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    assert.ok(free(nav, b.floor, b.x, b.y), `step ${i} onto a blocked tile ${JSON.stringify(b)}`);
    if (b.via) { assert.notEqual(a.floor, b.floor); continue; }
    assert.equal(a.floor, b.floor);
    const side = { "0,-1": "n", "0,1": "s", "1,0": "e", "-1,0": "w" }[`${b.x - a.x},${b.y - a.y}`];
    assert.ok(side, `step ${i} is not one tile`);
    assert.ok(passable(nav.floors.get(a.floor).f, a.x, a.y, side, role), `step ${i} goes through a wall`);
  }
}

test("a developer walks from the lobby to a desk area on the same floor through doors only", () => {
  const p = findPath(nav, room("l1:main-lobby"), room("l1:product-management"), "frontend-developer");
  assert.ok(p && p.length > 2);
  legal(nav, p, "frontend-developer");
  assert.ok(p.some(s => regionAt(nav.floors.get("l1").f, s.x, s.y).kind === "corridor"), "it uses the walkway");
});

test("going up two floors uses the stairs or the lift, and arrives where it was sent", () => {
  const from = room("l1:main-lobby"), to = room("l3:ai-laboratory", 5), p = findPath(nav, from, to, "researcher");
  assert.ok(p);
  legal(nav, p, "researcher");
  assert.deepEqual(p.at(-1), { floor: to.floor, x: to.x, y: to.y });
  assert.ok(p.some(s => s.via === "lift" || s.via === "stairs"));
  const floorsSeen = new Set(p.map(s => s.floor));
  assert.ok(floorsSeen.has("l1") && floorsSeen.has("l3"));
});

test("the lift wins for long trips and the stairs for one floor", () => {
  const big = make(2, 6), down = findPath(big, spotIn(big, "l6:" + big.floors.get("l6").f.regions.find(r => r.dept).id.split(":")[1]), spotIn(big, "b2:data-center"), "sre-engineer");
  assert.ok(down.some(s => s.via === "lift"));
  const up = findPath(nav, room("l1:main-lobby"), room("l2:engineering-department"), "developer");
  assert.ok(up.some(s => s.via === "stairs") && !up.some(s => s.via === "lift"));
});

test("restricted rooms: no way in without access, a way in with it", () => {
  assert.equal(findPath(nav, room("l1:main-lobby"), room("b1:data-center"), "frontend-developer"), null);
  const p = findPath(nav, room("l1:main-lobby"), room("b1:data-center"), "sre-engineer");
  assert.ok(p); legal(nav, p, "sre-engineer");
});

test("invalid destinations give no path instead of a wrong one", () => {
  const F = nav.floors.get("l2"), desk = [...F.blocked][0].split(",").map(Number);
  assert.equal(findPath(nav, room("l2:engineering-department"), { floor: "l2", x: desk[0], y: desk[1] }), null, "onto a desk");
  assert.equal(findPath(nav, room("l2:engineering-department"), { floor: "l2", x: -1, y: 0 }), null, "off the floor");
  assert.equal(findPath(nav, room("l2:engineering-department"), { floor: "l9", x: 1, y: 1 }), null, "a floor that does not exist");
  const here = room("l2:engineering-department");
  assert.deepEqual(findPath(nav, here, here), [{ floor: "l2", x: here.x, y: here.y }]);
});

test("every room of the default building can be reached from the lobby by someone with every key", () => {
  for (const [id, F] of nav.floors) for (const r of F.f.regions) {
    const spot = spotIn(nav, r.id);
    assert.ok(spot, `${r.id} has no free tile`);
    assert.ok(findPath(nav, room("l1:main-lobby"), spot, "maintenance security"), `${r.id} on ${id} unreachable`);
  }
});

test("a search gives up after a bounded amount of work", () => {
  const b = generate({ name: "T", floors: defaultFloors(1, 3) }), nav = prepare(b, new Map(b.floors.map(f => [f.id, furnish(f)])));
  const a = spotIn(nav, "b1:data-center"), z = spotIn(nav, "l3:rooftop-garden");
  assert.ok(findPath(nav, a, z, "maintenance"));
  assert.equal(findPath(nav, a, z, "maintenance", null, 50), null);
});
