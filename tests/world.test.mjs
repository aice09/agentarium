import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld, apply, tick } from "../web/world.js";

const S = 1000, M = 60 * S, T0 = 1765000000000;
const rec = (o, ts = T0) => ({ ts, session: "s", project: "p", ...o });
const main = w => w.tanks.get("s").bots.get("s:main");

test("fixture replays into one tank, two bots, ordered messages", () => {
  const w = createWorld();
  const lines = readFileSync("tests/fixtures/session.jsonl", "utf8").trim().split("\n").map(l => JSON.parse(l));
  for (const l of lines) apply(w, l);
  assert.equal(w.tanks.size, 1);
  const tank = w.tanks.get("s-demo");
  assert.equal(tank.project, "shop");
  assert.deepEqual([...tank.bots.keys()], ["s-demo:main", "s-demo:a1b2c3"]);
  assert.deepEqual(w.messages.map(m => [m.from, m.to]), [
    ["main", "rust-engineer"], ["rust-engineer", "main"], ["main", "rust-engineer"], ["rust-engineer", "main"]]);
  assert.match(w.messages[2].text, /empty carts/);
  assert.equal(tank.bots.get("s-demo:main").state, "idle");
});

test("open tool: working, then stuck, then dropped", () => {
  const w = createWorld();
  apply(w, rec({ event: "PreToolUse", tool: "Bash", id: "a" }));
  assert.deepEqual([main(w).action, main(w).effect], ["rack", "steam"]);
  tick(w, T0 + 30 * S); assert.equal(main(w).state, "working");
  tick(w, T0 + 5 * M + S); assert.equal(main(w).state, "stuck");
  tick(w, T0 + 15 * M + S); assert.equal(main(w).open.size, 0);
});

test("three failures in a row is stuck until a success", () => {
  const w = createWorld();
  for (let i = 0; i < 3; i++) apply(w, rec({ event: "PostToolUseFailure", tool: "Bash", id: "f" + i, ok: false }, T0 + i));
  assert.equal(main(w).state, "stuck");
  apply(w, rec({ event: "PostToolUse", tool: "Bash", id: "g" }, T0 + 10));
  assert.equal(main(w).state, "working");
});

test("waiting lasts until the next record", () => {
  const w = createWorld();
  apply(w, rec({ event: "PermissionRequest", tool: "Bash" }));
  tick(w, T0 + 3 * M);
  assert.equal(main(w).state, "waiting");
  assert.equal(main(w).effect, "question");
  apply(w, rec({ event: "PreToolUse", tool: "Read", id: "r" }, T0 + 3 * M + S));
  assert.equal(main(w).state, "working");
});

test("idle then nap", () => {
  const w = createWorld();
  apply(w, rec({ event: "PostToolUse", tool: "Read", id: "r" }));
  tick(w, T0 + 30 * S); assert.equal(main(w).state, "working");
  tick(w, T0 + 61 * S); assert.equal(main(w).state, "idle");
  tick(w, T0 + 4 * M); assert.deepEqual([main(w).action, main(w).effect], ["nap", "zzz"]);
});

test("done bots and ended tanks go away; a done bot can come back", () => {
  const w = createWorld();
  const sub = { agent: "a1", role: "qa-engineer" };
  apply(w, rec({ event: "SubagentStart", ...sub }));
  apply(w, rec({ event: "SubagentStop", text: "ok", ...sub }, T0 + S));
  const bot = () => w.tanks.get("s").bots.get("s:a1");
  assert.equal(bot().state, "done");
  apply(w, rec({ event: "SubagentStart", ...sub }, T0 + 2 * S));
  assert.equal(bot().state, "working");
  apply(w, rec({ event: "SubagentStop", ...sub }, T0 + 3 * S));
  tick(w, T0 + 24 * S); assert.equal(bot(), undefined);
  apply(w, rec({ event: "SessionEnd" }, T0 + 30 * S));
  tick(w, T0 + 60 * S); assert.equal(w.tanks.size, 1);
  tick(w, T0 + 91 * S); assert.equal(w.tanks.size, 0);
});


test("unknown events and tools do not throw", () => {
  const w = createWorld();
  apply(w, rec({ event: "FutureThing" }));
  apply(w, rec({ event: "PreToolUse", tool: "mcp__x__y", id: "u" }));
  assert.equal(main(w).action, "pace");
  for (const junk of [null, undefined, 3, "x", {}, { event: "Stop" }]) apply(w, junk);
  tick(w, T0 + S);
});

test("message to an agent resolves the name and sets a target", () => {
  const w = createWorld();
  apply(w, rec({ event: "SubagentStart", agent: "a9", role: "qa-engineer" }));
  apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "m", to: "a9", text: "hi" }, T0 + S));
  assert.equal(main(w).target, "s:a9");
  assert.deepEqual([w.messages[0].from, w.messages[0].to, w.messages[0].text], ["main", "qa-engineer", "hi"]);
  assert.equal(main(w).say, "hi");
});

test("teammate name wins as the bot name; messages cap at 50", () => {
  const w = createWorld();
  apply(w, rec({ event: "TeammateIdle", agent: "t1", role: "general-purpose", teammate: "sam" }));
  assert.equal(w.tanks.get("s").bots.get("s:t1").name, "sam");
  for (let i = 0; i < 60; i++) apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "m" + i, to: "sam", text: "n" + i }, T0 + i));
  assert.equal(w.messages.length, 50);
  assert.equal(w.messages.at(-1).text, "n59");
});

test("the same record twice counts once (stream reconnects replay)", () => {
  const w = createWorld();
  const m = rec({ event: "PreToolUse", tool: "SendMessage", id: "m1", to: "x", text: "hi" });
  apply(w, m); apply(w, { ...m });
  assert.equal(w.messages.length, 1);
});

test("a quiet session dims but keeps its agents, and wakes up again", () => {
  const w = createWorld();
  apply(w, rec({ event: "SubagentStart", agent: "a1", role: "qa-engineer" }));
  apply(w, rec({ event: "Stop" }, T0 + S));
  tick(w, T0 + 17 * M);
  const tank = w.tanks.get("s");
  assert.ok(tank.endedAt);
  assert.equal(tank.bots.size, 2);
  apply(w, rec({ event: "UserPromptSubmit" }, T0 + 20 * M));
  assert.equal(tank.endedAt, null);
  assert.equal(tank.bots.size, 2);
  tick(w, T0 + 20 * M + 61 * M); assert.equal(w.tanks.size, 0);
});

test("tool names that are also object properties are just unknown tools", () => {
  const w = createWorld();
  apply(w, rec({ event: "PreToolUse", tool: "constructor", id: "c" }));
  assert.equal(main(w).action, "pace");
});

test("a message to another session becomes a visit between tanks", () => {
  const w = createWorld();
  apply(w, { ts: T0, session: "s2", project: "api-server", event: "SessionStart" });
  apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "x1", to: "api-server", text: "is staging up?", style: "mail" }, T0 + S));
  assert.equal(w.visits.length, 1);
  const v = w.visits[0];
  assert.deepEqual([v.style, v.fromSession, v.toSession, v.to, v.fromName, v.text], ["mail", "s", "s2", "s2:main", "p/main", "is staging up?"]);
  assert.deepEqual([w.messages[0].from, w.messages[0].to], ["p/main", "api-server/main"]);
  // by session id, and with no style given one is still picked
  apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "x2", to: "s2", text: "ping" }, T0 + 2 * S));
  assert.ok(["elevator", "ladder", "mail", "call"].includes(w.visits[1].style));
  // someone we cannot see, but known not to be a local agent: still goes out
  apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "x3", to: "elsewhere", kind: "session", text: "hello?" }, T0 + 3 * S));
  assert.deepEqual([w.visits[2].toSession, w.visits[2].to], [null, null]);
  // an unknown local agent is not a visit
  apply(w, rec({ event: "PreToolUse", tool: "SendMessage", id: "x4", to: "gone", kind: "agent", text: "?" }, T0 + 4 * S));
  assert.equal(w.visits.length, 3);
});
