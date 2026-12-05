# What hooks really send (Claude Code 2.1.323)

Captured on 2026-12-06 from one headless session that spawned a subagent,
which ran one Bash command and was then sent one message. Field names only;
no values are kept.

| Question from the design | Answer |
|---|---|
| Do tool events inside a subagent carry `agent_id`? | **Yes.** PreToolUse and PostToolUse fired inside the subagent carry `agent_id` and `agent_type`. In the main agent both are absent. |
| Does PreToolUse for `SendMessage` expose `to` and `message`? | **Yes.** `tool_input` has `to`, `summary`, `message` (also `type`, `recipient`, `recipient_kind`, `content`). For a subagent, `to` is its `agent_id`. |
| Do teammates have their own `session_id`, and do plugin hooks fire there? | **Not tested**: agent teams could not be driven headless. The reducer handles both cases: a `teammate` name is used as the bot's name when present. |

Other things seen:

- `Agent` `tool_input`: `description`, `prompt`, `subagent_type`, `run_in_background`.
- Order for a spawn: PreToolUse(Agent) → SubagentStart → the subagent's tool
  events → SubagentStop → PostToolUse(Agent).
- A message to a finished subagent wakes it: a second SubagentStart and
  SubagentStop arrive for the same `agent_id`. A "done" bot must be able to
  come back.
- SubagentStart has no `permission_mode`; SubagentStop has
  `last_assistant_message` and `agent_transcript_path`.
- Common fields: `session_id`, `transcript_path`, `cwd`, `scratchpad_dir`,
  `prompt_id`, `hook_event_name`.
