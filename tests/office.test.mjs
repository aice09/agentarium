import test from "node:test";
import assert from "node:assert/strict";
import { plan, path } from "../web/office.js";

const tanks = [{ session: "a", project: "shop" }, { session: "b", project: "api" }, { session: "c", project: "shop" }];

test("teams on the same project sit next to each other", () => {
  const l = plan(tanks, 16 / 9), order = [...l.pods.keys()];
  assert.deepEqual(order, ["a", "c", "b"]);
  assert.equal(l.pods.get("c").nth, 2);
  assert.equal(l.pods.get("a").of, 2);
  assert.equal(new Set([...l.pods.values()].map(p => `${p.x},${p.y}`)).size, 3);
  assert.equal(plan([], 2).pods.size, 0);
});

test("people only walk straight along aisles and corridors", () => {
  for (const aspect of [0.6, 16 / 9, 3]) {
    const l = plan(tanks, aspect), seat = p => ({ x: p.x + 19, y: p.y + 44 });
    const places = [...[...l.pods.values()].map(seat), l.spot.couch, l.spot.coffee, l.spot.lift, l.spot.board, l.consoles[2], l.meet[1][0], l.meet[1][1]];
    for (const p of places) for (const q of places) {
      const pts = [p, ...path(p, q, l)];
      assert.deepEqual({ x: pts.at(-1).x, y: pts.at(-1).y }, { x: q.x, y: q.y });
      for (let i = 1; i < pts.length; i++) {
        assert.ok(Number.isFinite(pts[i].x) && Number.isFinite(pts[i].y));
        // the first and last step may be the short diagonal between a seat and its aisle
        if (i > 1 && i < pts.length - 1) assert.ok(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y, `${JSON.stringify(pts)}`);
      }
    }
  }
});

test("a whole demo loop plays in the office: people arrive where they are sent and nobody gets lost", async () => {
  const { drawOffice } = await import("../web/office.js");
  const { createWorld, apply, tick } = await import("../web/world.js");
  const { demoEvents, DEMO_MS } = await import("../web/demo.js");
  globalThis.window = { devicePixelRatio: 1 };
  const ctx = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  const v = { canvas: { clientWidth: 1280, clientHeight: 720, width: 0, height: 0 }, ctx }, w = createWorld(), t0 = 1765000000000;
  const events = demoEvents(t0, 0), been = new Set();
  let mailmen = 0;
  for (let t = t0; t < t0 + DEMO_MS; t += 16) {
    while (events.length && events[0].ts <= t) apply(w, events.shift());
    if ((t - t0) % 1008 === 0) tick(w, t);
    drawOffice(v, w, t - t0, t);
    for (const sp of [...v.people.values(), ...v.mail.values(), v.tech, ...v.pets]) assert.ok(Number.isFinite(sp.x) && Number.isFinite(sp.y) && sp.x > 0 && sp.y >= 36, JSON.stringify(sp));
    for (const sp of v.people.values()) if (sp.at) been.add(sp.at.split(":")[0]);
    mailmen = Math.max(mailmen, [...v.mail.values()].filter(m => m.gone).length);
  }
  for (const place of ["desk", "visit", "meetA", "meetB", "board", "peer", "lift"]) assert.ok(been.has(place), `nobody ever got to: ${place} (${[...been]})`);
  assert.equal(mailmen, 1, "the mailman delivered and left");
  assert.ok(v.notes >= 1, "a task was written on the whiteboard");
});
