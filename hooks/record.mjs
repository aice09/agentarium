#!/usr/bin/env node
// Turns one Claude Code hook event into one short line in the local log.
// It must never slow or break an agent: every failure is swallowed, exit code is always 0.
import { appendFileSync, mkdirSync, renameSync, statSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

// known key prefixes, then any long run that mixes letters, digits and at least one of + / = _ - or upper+lower+digit
const SECRETS = /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{20,}|hf_[A-Za-z0-9]{30,}|sk-[\w-]{20,}|sk_(?:live|test)_\w{16,}|xox[abposr]-[\w-]{8,}|AIza[\w-]{30,}|AKIA[0-9A-Z]{16}|eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}|Bearer\s+[\w.~+/=-]+|(?=[A-Za-z0-9+/_=-]*\d)(?=[A-Za-z0-9+/_=-]*[A-Z])(?=[A-Za-z0-9+/_=-]*[a-z])[A-Za-z0-9+/_=-]{40,})/g;
export const mask = text => String(text).replace(SECRETS, "•••");

const clip = (v, n) => mask(String(v ?? "").replace(/\s+/g, " ").trim()).slice(0, n);
const host = u => { try { return new URL(u).host; } catch { return ""; } };

// what each tool is allowed to say about itself; anything not listed says nothing
const TEXT = {
  Bash: i => clip(i.description, 160) || "running a command",
  Read: i => clip(basename(String(i.file_path ?? "")), 80),
  Edit: i => clip(basename(String(i.file_path ?? "")), 80),
  Write: i => clip(basename(String(i.file_path ?? "")), 80),
  NotebookEdit: i => clip(basename(String(i.notebook_path ?? "")), 80),
  Grep: i => clip(i.pattern, 60),
  Glob: i => clip(i.pattern, 60),
  WebFetch: i => clip(host(i.url), 80),
  WebSearch: i => clip(i.query, 80),
  Agent: i => clip(i.description, 160),
  SendMessage: i => clip(i.message ?? i.content, 300),
};

export function summarize(d) {
  if (!d || typeof d !== "object" || !d.hook_event_name || !d.session_id) return null;
  const i = d.tool_input && typeof d.tool_input === "object" ? d.tool_input : {};
  const r = { ts: Date.now(), event: String(d.hook_event_name), session: String(d.session_id), project: clip(basename(String(d.cwd ?? "")), 40) || "?" };
  if (d.agent_id) r.agent = String(d.agent_id);
  if (d.agent_type) r.role = clip(d.agent_type, 60);
  if (d.teammate_name) r.teammate = clip(d.teammate_name, 40);
  if (d.tool_name) r.tool = clip(d.tool_name, 80);
  if (d.tool_use_id) r.id = String(d.tool_use_id);
  if (d.tool_name === "Agent") r.to = clip(i.name || i.subagent_type || "agent", 60);
  if (d.tool_name === "SendMessage") { r.to = clip(i.to ?? i.recipient, 60); if (i.recipient_kind) r.kind = clip(i.recipient_kind, 20); }
  let text = "";
  if (d.tool_name) text = Object.hasOwn(TEXT, d.tool_name) ? TEXT[d.tool_name](i) : "";
  else if (r.event === "SubagentStop") text = clip(d.last_assistant_message, 300);
  else if (r.event === "TaskCreated" || r.event === "TaskCompleted") text = clip(d.task_subject, 160);
  if (text) r.text = text;
  if (r.event === "PostToolUseFailure") r.ok = false;
  return r;
}

function main() {
  try {
    const r = summarize(JSON.parse(readFileSync(0, "utf8")));
    if (!r) return;
    const dir = process.env.AGENTARIUM_DIR || join(homedir(), ".claude", "agentarium");
    const file = join(dir, "events.jsonl");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    try { if (statSync(file).size > 5 * 1024 * 1024) renameSync(file, join(dir, "events.1.jsonl")); } catch {}
    appendFileSync(file, JSON.stringify(r) + "\n", { mode: 0o600 });
  } catch {}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) { main(); process.exit(0); }
