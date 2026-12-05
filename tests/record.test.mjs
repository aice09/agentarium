import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { summarize, mask } from "../hooks/record.mjs";

const base = { session_id: "s1", cwd: "/home/u/shop", hook_event_name: "PreToolUse" };
const pre = (tool_name, tool_input, extra = {}) => summarize({ ...base, tool_name, tool_input, tool_use_id: "t1", ...extra });

test("bash keeps the description, never the command", () => {
  const r = pre("Bash", { description: "Run tests", command: "curl -H 'x: secret'" });
  assert.equal(r.text, "Run tests");
  assert.equal(r.project, "shop");
  assert.equal(r.id, "t1");
  const bare = pre("Bash", { command: "curl -H 'x: secret'" });
  assert.equal(bare.text, "running a command");
  assert.ok(!JSON.stringify([r, bare]).includes("curl"));
});

test("files keep only the base name", () => {
  for (const t of ["Read", "Edit", "Write"])
    assert.equal(pre(t, { file_path: "/a/b/secret-dir/auth.rs" }).text, "auth.rs");
});

test("patterns and messages are trimmed", () => {
  assert.equal(pre("Grep", { pattern: "p q ".repeat(50) }).text.length, 60);
  const m = pre("SendMessage", { to: "qa", message: "x y ".repeat(2500) });
  assert.equal(m.to, "qa");
  assert.equal(m.text.length, 300);
});

test("spawn records who is spawned", () => {
  const r = pre("Agent", { description: "fix race", prompt: "long secret brief", subagent_type: "rust-engineer" });
  assert.equal(r.text, "fix race");
  assert.equal(r.to, "rust-engineer");
  assert.equal(pre("Agent", { description: "d", subagent_type: "x", name: "bob" }).to, "bob");
  assert.ok(!JSON.stringify(r).includes("secret brief"));
});

test("prompts, unknown tools, failures", () => {
  const p = summarize({ ...base, hook_event_name: "UserPromptSubmit", prompt: "hello" });
  assert.equal(p.text, undefined);
  const u = pre("mcp__x__y", { anything: "<b>hi</b>" });
  assert.equal(u.tool, "mcp__x__y");
  assert.equal(u.text, undefined);
  assert.equal(summarize({ ...base, hook_event_name: "PostToolUseFailure", tool_name: "Bash" }).ok, false);
});

test("identity fields pass through", () => {
  const r = pre("Read", { file_path: "a" }, { agent_id: "a1", agent_type: "qa-engineer", teammate_name: "sam" });
  assert.deepEqual([r.agent, r.role, r.teammate], ["a1", "qa-engineer", "sam"]);
  const s = summarize({ ...base, hook_event_name: "SubagentStop", agent_id: "a1", last_assistant_message: "z y ".repeat(300) });
  assert.equal(s.text.length, 300);
});

test("mask hides token-like runs only", () => {
  for (const s of ["ghp_" + "a".repeat(36), "sk-" + "b1".repeat(15), "AKIA" + "C".repeat(16), "Bearer abc.def-ghi", "Zm9vYmFy0123+/".repeat(4)]) {
    const out = mask("token " + s + " end");
    assert.ok(out.includes("•••"), s);
    assert.ok(!out.includes(s), s);
  }
  assert.equal(mask("fix the login page"), "fix the login page");
});

test("garbage input gives null", () => {
  for (const x of [null, {}, { hook_event_name: "PreToolUse" }, "str", 7]) assert.equal(summarize(x), null);
});

const run = (dir, stdin) => spawnSync(process.execPath, ["hooks/record.mjs"], { input: stdin, env: { ...process.env, AGENTARIUM_DIR: dir } });

test("process always exits 0 and writes one private line", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "agt-")), "d");
  for (const input of ["", "not json", JSON.stringify({ ...base, tool_name: "Read", tool_input: { file_path: "/x/y.js" } })])
    assert.equal(run(dir, input).status, 0);
  const lines = readFileSync(join(dir, "events.jsonl"), "utf8").trim().split("\n");
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).text, "y.js");
  assert.equal(statSync(join(dir, "events.jsonl")).mode & 0o777, 0o600);
  assert.equal(statSync(dir).mode & 0o777, 0o700);
});

test("rotates past 5 MB", () => {
  const dir = mkdtempSync(join(tmpdir(), "agt-"));
  writeFileSync(join(dir, "events.jsonl"), "x".repeat(5 * 1024 * 1024 + 1));
  run(dir, JSON.stringify({ ...base, tool_name: "Read", tool_input: { file_path: "a" } }));
  assert.ok(existsSync(join(dir, "events.1.jsonl")));
  assert.equal(readFileSync(join(dir, "events.jsonl"), "utf8").trim().split("\n").length, 1);
});

test("mask knows common key shapes and leaves long names and hashes alone", () => {
  const keys = ["AIza" + "Sy0".repeat(11) + "ab", "glpat-" + "x1".repeat(10), "hf_" + "Ab1".repeat(11) + "c", "sk_live_" + "9a".repeat(12), "xoxb-12345-abcdef", "eyJhbGciOi.eyJzdWIiOi.SflKxwRJSM"];
  for (const k of keys) assert.ok(!mask(`key ${k} here`).includes(k), k);
  for (const fine of ["handleSubmitButtonClickEventListenerFormValidation", "see commit " + "abcdefabcdef".repeat(3) + "abcd"]) assert.equal(mask(fine), fine);
});

test("a message keeps what kind of receiver it has", () => {
  assert.equal(pre("SendMessage", { to: "api", message: "hi", recipient_kind: "session" }).kind, "session");
  assert.equal(pre("SendMessage", { to: "a1", message: "hi" }).kind, undefined);
});
