import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createWorld, apply, tick } from "../web/world.js";
import { demoEvents, DEMO_MS } from "../web/demo.js";
import { mask } from "../hooks/record.mjs";

test("the demo script plays through the world model", () => {
  const w = createWorld(), t0 = 1765000000000;
  let tanks = 0, bots = 0;
  for (const loop of [0, 1]) for (const r of demoEvents(t0 + loop * DEMO_MS, loop)) {
    apply(w, r); tick(w, r.ts);
    tanks = Math.max(tanks, w.tanks.size);
    bots = Math.max(bots, [...w.tanks.values()].reduce((n, t) => n + t.bots.size, 0));
    if (r.text) assert.equal(mask(r.text), r.text);
    assert.ok(r.ts - t0 - loop * DEMO_MS < DEMO_MS);
  }
  assert.ok(tanks >= 2 && bots >= 5, `${tanks} tanks, ${bots} bots`);
  assert.ok(w.messages.length >= 4);
});

test("the page calls nothing outside and never uses innerHTML", () => {
  for (const f of readdirSync("web", { recursive: true }).filter(f => /\.(js|html|css|json)$/.test(f))) {
    const src = readFileSync(`web/${f}`, "utf8").replaceAll("https://github.com/aice09", "");
    assert.ok(!/https?:\/\//.test(src), `${f} has a URL`);
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(src), `${f} builds HTML from strings`);
  }
});
