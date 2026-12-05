import test from "node:test";
import assert from "node:assert/strict";
import { lookFor, temperamentFor, hash, lum } from "../web/look.js";

test("looks are stable and siblings share a face", () => {
  assert.deepEqual(lookFor("rust-engineer", "a1", false), lookFor("rust-engineer", "a1", false));
  const a = lookFor("rust-engineer", "a1", false), b = lookFor("rust-engineer", "zz9", false);
  assert.deepEqual([a.eyes, a.mouth, a.temperament], [b.eyes, b.mouth, b.temperament]);
  for (const l of [a, b]) assert.ok(l.size >= 0.85 && l.size <= 1.15);
  assert.notDeepEqual(lookFor("rust-engineer", "a", false).color, lookFor("qa-engineer", "a", false).color);
});

test("the main bot is the profile bot", () => {
  const m = lookFor("main", "main", true);
  assert.deepEqual([m.color, m.size, m.eyes, m.mouth], ["#5ec8c0", 1.3, "pupil", "10010110"]);
});

test("temperament from role keywords", () => {
  const want = { "application-security-reviewer": "guard", "qa-engineer": "tester", "kubernetes-engineer": "operator", Explore: "explorer",
    "rust-engineer": "builder", "system-architect": "thinker", "technical-writer": "scribe", "code-reviewer": "guard", "sre-engineer": "operator" };
  for (const [role, t] of Object.entries(want)) assert.equal(temperamentFor(role), t, role);
  assert.equal(temperamentFor("zzz-unknown"), temperamentFor("zzz-unknown"));
});

test("every look is drawable and readable on the dark page", () => {
  for (let i = 0; i < 200; i++) {
    const l = lookFor("role-" + hash("r" + i), "i" + i, false);
    assert.match(l.color, /^#[0-9a-f]{6}$/);
    assert.ok(lum(l.color) >= 70, l.color);
    assert.ok(l.eyes === "pupil" || (/^[01]{9}$/.test(l.eyes) && l.eyes.split("1").length - 1 >= 2), l.eyes);
    assert.match(l.mouth, /^[01]{8}$/);
    assert.ok(l.idle.length && l.lines.length && l.speed > 0);
  }
  for (const odd of [undefined, null, "", 5, "<b>"]) assert.ok(lookFor(odd, odd, false).color);
});
