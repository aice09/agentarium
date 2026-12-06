import test from "node:test";
import assert from "node:assert/strict";
import { generate, validate, defaultFloors, reachable, passable, regionAt, mayEnter, floorLabel, TEMPLATES, cleanConfig, displaced } from "../web/world/building.js";
import { furnish } from "../web/world/furnish.js";

const build = (b, a, extra = {}) => generate({ name: "Test HQ", floors: defaultFloors(b, a), ...extra });

test("the user picks the number of floors: every shape is generated and sound", () => {
  for (const [b, a] of [[0, 1], [0, 2], [1, 3], [2, 4], [0, 10], [3, 1]]) {
    const bl = build(b, a);
    assert.equal(bl.floors.length, b + a);
    assert.deepEqual(bl.floors.map(floorLabel), [...Array.from({ length: b }, (_, i) => `B${b - i}`), ...Array.from({ length: a }, (_, i) => `L${i + 1}`)]);
    assert.deepEqual(validate(bl), [], `${b} basements, ${a} floors`);
  }
});

test("the default four-floor building has the rooms that were asked for", () => {
  const bl = build(1, 3), names = f => bl.floors.find(x => x.id === f).regions.map(r => r.name);
  for (const [f, t] of [["b1", "infrastructure"], ["l1", "collaboration"], ["l2", "engineering"], ["l3", "research"]]) for (const [n] of TEMPLATES[t].rooms) assert.ok(names(f).includes(n), `${n} on ${f}`);
});

test("floor size and room list come from the config, not the template", () => {
  const bl = generate({ floors: [{ id: "l1", name: "Tiny", level: 1, template: "office", width: 40, height: 10, rooms: [["Lobby", "business", "lobby"], ["Desks", "engineering", "workspace", 2], ["Kitchen", "amenities", "kitchen"]] }] });
  assert.equal(bl.floors[0].width, 40);
  assert.equal(bl.floors[0].height, 10);
  assert.deepEqual(bl.floors[0].regions.filter(r => r.dept).map(r => r.name), ["Lobby", "Desks", "Kitchen"]);
  assert.deepEqual(validate(bl), []);
});

test("walls block, doors let through, and stairs and the lift join the floors", () => {
  const bl = build(1, 3), l2 = bl.floors.find(f => f.id === "l2");
  const eng = l2.regions.find(r => r.name === "Engineering Department"), next = l2.regions.find(r => r.x === eng.x + eng.w && r.y === eng.y);
  // the shared wall between two rooms side by side has no door
  for (let y = eng.y; y < eng.y + eng.h; y++) assert.equal(passable(l2, eng.x + eng.w - 1, y, "e"), false);
  const door = l2.doors.find(d => regionAt(l2, d.x, d.y) === eng);
  assert.equal(passable(l2, door.x, door.y, door.side), true);
  assert.equal(regionAt(l2, door.x, door.y + 1).kind, "corridor");
  assert.ok(next);
  const from = reachable(bl, "l1:reception", "developer");
  for (const id of ["l3:ai-laboratory", "l2:qa-and-testing-laboratory", "b1:makerspace"]) assert.ok(from.has(id), id);
  assert.ok(bl.links.some(l => l.kind === "lift" && l.stops.length === 4));
  assert.equal(bl.links.filter(l => l.kind === "stairs").length, 3);
});

test("restricted rooms only open for the right roles", () => {
  const bl = build(1, 3), dc = bl.floors[0].regions.find(r => r.name === "Data Center");
  assert.ok(dc.restricted && mayEnter(dc, "sre-engineer") && !mayEnter(dc, "frontend-developer"));
  assert.equal(reachable(bl, "l1:reception", "frontend-developer").has(dc.id), false);
  assert.equal(reachable(bl, "l1:reception", "sre-engineer").has(dc.id), true);
  assert.equal(reachable(bl, "l1:reception", "security-reviewer").has("l2:security-operations-center"), true);
});

test("the validator catches broken buildings", () => {
  const bl = build(0, 2);
  bl.floors[1].doors = bl.floors[1].doors.filter(d => d.x !== 5); // cut the core off the corridor on L2
  bl.links = [];
  const errors = validate(bl);
  assert.ok(errors.some(e => e.includes("cannot be reached")), errors.join("\n"));
  const lost = build(0, 1);
  lost.floors[0].doors = lost.floors[0].doors.filter(d => !d.outside);
  assert.ok(validate(lost).includes("the building has no street entrance"));
  const overlap = build(0, 1);
  overlap.floors[0].regions.push({ ...overlap.floors[0].regions[3], id: "l1:copy" });
  assert.ok(validate(overlap).some(e => e.includes("overlap")));
});

test("furniture never blocks a door and every free tile of a room stays reachable", () => {
  for (const bl of [build(1, 3), build(2, 4), generate({ floors: [{ id: "l1", level: 1, template: "engineering", size: "small" }] })]) for (const f of bl.floors) {
    const blocked = new Set();
    for (const it of furnish(f)) for (let x = it.x; x < it.x + it.w; x++) for (let y = it.y; y < it.y + it.h; y++) {
      assert.equal(regionAt(f, x, y)?.id, it.room, `${it.kind} sticks out of ${it.room}`);
      assert.ok(!blocked.has(`${x},${y}`), `${it.kind} at ${x},${y} stands on something else`);
      blocked.add(`${x},${y}`);
    }
    for (const r of f.regions) {
      const free = [];
      for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) if (!blocked.has(`${x},${y}`)) free.push(`${x},${y}`);
      for (const d of f.doors) for (const [x, y] of [[d.x, d.y], [d.x + { n: 0, s: 0, e: 1, w: -1 }[d.side], d.y + { n: -1, s: 1, e: 0, w: 0 }[d.side]]]) if (regionAt(f, x, y) === r && !d.outside) assert.ok(!blocked.has(`${x},${y}`), `door tile ${x},${y} of ${r.id} is blocked`);
      const seen = new Set([free[0]]), q = [free[0]];
      while (q.length) { const [x, y] = q.pop().split(",").map(Number); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const k = `${a},${b}`; if (regionAt(f, a, b) === r && !blocked.has(k) && !seen.has(k)) { seen.add(k); q.push(k); } } }
      assert.equal(seen.size, free.length, `${r.id}: ${free.length - seen.size} free tiles are walled in by furniture`);
    }
  }
});

test("all default floors share one width, and a floor with many rooms widens the building", () => {
  const bl = build(1, 3), widths = new Set(bl.floors.map(f => f.width));
  assert.equal(widths.size, 1);
  for (const f of bl.floors) for (const r of f.regions) if (r.dept) assert.ok(r.w >= 3, `${r.id} is ${r.w} wide`);
  const core = bl.floors.map(f => f.regions.find(r => r.kind === "core").x);
  assert.equal(new Set(core).size, 1, "the stairs line up on every floor");
});

test("the same config always gives the same building", () => {
  assert.deepEqual(JSON.stringify(build(1, 3)), JSON.stringify(build(1, 3)));
});

test("a config from outside is cleaned: unknown keys dropped, sizes bounded, levels checked", () => {
  const { config } = cleanConfig({ name: "X".repeat(500), evil: 1, floors: [{ level: 1, template: "nope", rooms: [["<b>Lab</b>", "r&d", "rocket", 99, "yes"]] }, { level: -1, template: "infrastructure", width: "70" }] });
  assert.equal(config.name.length, 60);
  assert.equal(config.evil, undefined);
  assert.deepEqual(config.floors[0], { id: "l1", level: 1, name: "Floor 1", template: "office", rooms: [["<b>Lab</b>", "r&d", "workspace", 5, false]] });
  assert.equal(config.floors[1].width, 70);
  assert.deepEqual(validate(generate(config)), []);
  assert.ok(cleanConfig({ floors: [] }).errors);
  assert.ok(cleanConfig({ floors: [{ level: 0 }] }).errors[0].includes("level"));
  assert.ok(cleanConfig({ floors: Array.from({ length: 21 }, (_, i) => ({ level: i + 1 })) }).errors);
  assert.ok(cleanConfig(null).errors);
});

test("removing a floor or a room names the people it would displace; renaming the floor does not", () => {
  const before = generate({ name: "T", floors: defaultFloors(1, 2) });
  const l2 = before.floors.find(f => f.id === "l2"), room = l2.regions.find(r => r.kind !== "corridor" && r.kind !== "core" && r.kind !== "exit");
  const people = [{ id: "a", label: "Ana", floor: "l2", x: room.x, y: room.y }, { id: "b", label: "Bo", floor: "l1", x: 1, y: l2.height - 1 }];
  const noTop = generate({ name: "T", floors: defaultFloors(1, 1) });
  assert.deepEqual(displaced(before, noTop, people).map(p => [p.id, p.why]), [["a", "floor removed"]]);
  const cfg = defaultFloors(1, 2).map(f => (f.id === "l2" ? { ...f, name: "Renamed" } : f));
  assert.deepEqual(displaced(before, generate({ name: "T", floors: cfg }), people), []);
  const rooms = TEMPLATES[cfg.find(f => f.id === "l2").template].rooms.filter(r => r[0] !== room.name);
  const fewer = generate({ name: "T", floors: cfg.map(f => (f.id === "l2" ? { ...f, rooms } : f)) });
  assert.deepEqual(displaced(before, fewer, people).map(p => [p.id, p.why]), [["a", "room removed"]]);
});

test("cleanConfig refuses gaps between floors and buildings too big to walk", () => {
  assert.match(cleanConfig({ floors: [{ level: 1 }, { level: 3 }] }).errors.join(), /no floor on level 2/);
  assert.match(cleanConfig({ floors: [{ level: -2 }, { level: 1 }] }).errors.join(), /no floor on level -1/);
  const huge = { floors: Array.from({ length: 20 }, (_, i) => ({ level: i + 1, width: 200, height: 30 })) };
  assert.match(cleanConfig(huge).errors.join(), /too big/);
  assert.ok(cleanConfig({ floors: [...defaultFloors(5, 12)] }).config, "the largest building the wizard offers still fits");
});
