# agentarium: design

Date: 2026-12-06. Status: approved by the owner on 2026-12-06, with the additions in "Owner's additions".

## Intent

Watching Claude Code agents work is boring: a wall of scrolling text, and with
subagents, agent teams and several sessions open at once it is also hard to
tell who is doing what. agentarium is a Claude Code plugin that opens a local
web page where every agent is a small square pixel bot (the same bot as on the
owner's GitHub profile). The bots move and act according to what the real
agents are doing right now, each has a look and personality that come from its
role, and the messages agents send each other are shown on the page.

It is for the owner first (who runs many sessions and agent teams), and for
anyone who installs the plugin.

Success: with the page open next to the terminal, the owner can tell at a
glance which agents exist, which are working, which are stuck or waiting for
them, and who said what to whom. And it is fun to look at.

## Goals

1. One page shows all Claude Code sessions on this machine at once, each with
   its subagents and teammates.
2. A bot's action reflects real activity within about a second (reading,
   editing, running a command, searching the web, spawning, messaging,
   failing, waiting for the human, done).
3. A bot's look and personality are derived from its role and are stable: the
   same role looks the same after a reload and tomorrow.
4. Messages between agents (spawn briefs, SendMessage, hand-back reports) are
   visible: a speech bubble on the sender and a running log at the side.
5. Zero setup beyond installing the plugin and opening the page. No
   dependencies to install, no build step, no account.

## Non-goals

- Controlling agents from the page (no stop, no reply, no approve buttons).
- Viewing from another machine, sharing a link, or any hosted version.
- History browsing. The page shows now, plus a short recent log.
- AI-written lines or looks. Everything is rule-based and offline.
- A terminal or status-line version.

## Anti-goals (these make it a failure even if it works)

- It slows down, blocks or breaks an agent. A broken or missing viewer must
  cost the agent nothing.
- It leaks what agents are working on: anything leaving the machine, or the
  page reachable from the network.
- It shows activity that did not happen. A bot may idle with made-up flavour
  lines, but "editing", "failed" and message text must be real.

## Constraints

- Everything stays on the machine. The server listens on 127.0.0.1 only and
  rejects requests whose Host header is not localhost/127.0.0.1. No outbound
  requests, no telemetry, no CDN assets.
- Hook input contains prompts, commands and file contents. The recorder keeps
  only short summaries (see Event record), masks token-like strings, and
  writes the log with mode 600 outside any repository.
- Hooks always exit 0, do one short append, and run as `"async": true`. They
  run next to other plugins' hooks on the same events and must not
  interfere with them.
- Node 18+ only, standard library only. Claude Code machines have Node; no
  Python, no npm install.
- Light on resources: the log is capped, the server exits when nobody is
  watching, and nothing is written under /tmp.
- Claude Code 2.1.323 is the version it was designed against.
- Platforms: Linux, WSL2 and macOS. Native Windows is not supported in this
  version (no `.cmd` shim, file modes differ); the README says so.

## Approaches

1. **Local page (chosen).** Hooks append events to a local file; a tiny local
   server tails the file and streams it to a page in the browser. Room for
   many bots, movement and message bubbles; private by construction. Costs: a
   local process and a browser tab.
2. **In the terminal** (status line or a TUI pane). No browser, but a status
   line is one row: no room for several bots, movement or conversations, and
   each session would only see itself.
3. **Hosted page** (events pushed to a GitHub Pages or similar site).
   Viewable from anywhere, but agent activity would leave the machine and it
   needs a relay service. Rejected on privacy; the owner also wants no
   external services.

The owner picked 1: "let do first localpage".

## How it works

```
Claude Code session(s) ──hooks──▶ record.mjs ──append──▶ ~/.claude/agentarium/events.jsonl
                                                                   │ tail
browser page ◀── SSE /events ── server.mjs (127.0.0.1:4747) ◀──────┘
```

### Parts

| Part | File | Job |
|---|---|---|
| Manifest | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | Makes the repo installable as a plugin and as its own one-plugin marketplace. |
| Hooks | `hooks/hooks.json` | Registers `record.mjs` (command, async, timeout 5) for the events below. |
| Recorder | `hooks/record.mjs` | Reads hook JSON on stdin, writes one trimmed line to the log. Never throws, always exits 0. |
| Server | `bin/agentarium` (Node script) | Serves the page, `GET /events` (SSE). On connect it replays the last 15 minutes of the log, then tails it. |
| Page | `web/index.html`, `web/world.js`, `web/bot.js` | Canvas page. `world.js` is a pure reducer (events → sessions, bots, messages); `bot.js` is the drawing and look code. |
| Command | `commands/agentarium.md` | `/agentarium`: Claude starts the server in the background if it is not running and prints the URL. |

### Hook events recorded

SessionStart, SessionEnd, UserPromptSubmit, PreToolUse, PostToolUse,
PostToolUseFailure, PermissionRequest, Notification, SubagentStart,
SubagentStop, Stop, TaskCreated, TaskCompleted, TeammateIdle, PreCompact.

### Event record

One JSON object per line:

- `ts`, `event`, `session` (session_id), `project` (basename of cwd)
- `agent` (agent_id), `role` (agent_type), `teammate` (teammate_name), when
  the hook input has them
- `tool` (tool_name) and `text`: a summary of at most 160 characters:
  - Bash: its `description` only. Command text is never recorded; with no
    description the text is just "running a command"
  - Read, Edit, Write, NotebookEdit: the file's base name only
  - Grep, Glob: the first 60 characters of the pattern
  - WebFetch, WebSearch: the host or the query
  - Agent: `description`, plus `subagent_type` and `name` as `role` / `to`
  - SendMessage: `to`, and the first 300 characters of the message
  - SubagentStop: the first 300 characters of `last_assistant_message`
  - TaskCreated / TaskCompleted: `task_subject`
  - UserPromptSubmit: no text (the bot just reacts to "new orders")
  - anything else: the tool name only
- `ok: false` on PostToolUseFailure

Before writing, `text` has runs that look like secrets (40+ characters of
base64/hex, `ghp_…`, `sk-…`, `AKIA…`, `Bearer …`) replaced with `•••`.
No tool output is ever recorded.

Log: `~/.claude/agentarium/events.jsonl`, directory mode 700, file mode 600.
When it passes 5 MB the recorder renames it to `events.1.jsonl` (one old file
kept) and starts a new one.

### Who is who

A bot is keyed by `session` + (`agent` or `"main"`). A teammate with its own
session is linked to its team by `teammate` name. A session is a "tank"; the
tank's title is the project folder name.

The docs do not say three things, so **the first task of the plan is a
capture test**: a throwaway hook that logs raw hook input from one real
subagent run and one agent-team run on 2.1.323. The design's fallbacks:

| Question | If yes | If no |
|---|---|---|
| Do tool events inside a subagent carry `agent_id`? | Each subagent bot shows its own tool activity. | Tool activity goes to the session's main bot; subagent bots only show spawned, working (generic), done. |
| Do teammates have their own `session_id` and do plugin hooks fire there? | Each teammate is a full bot in the lead's tank, matched by name. | Teammates are drawn from the lead's side only: spawn, messages to them, idle, tasks. |
| Does PreToolUse for `SendMessage` expose `to` and `message`? | Messages are shown as designed. | Show "sent a message to someone" without text; only spawn briefs and hand-back reports carry text. |

### What the page looks like

```
┌ agentarium ───────────────────────────────── 3 sessions · 7 agents ┐
│ ┌ shop ───────────────────────────┐ ┌ api-server ────────────────┐ │
│ │      "reviewing auth.rs"        │ │                            │ │
│ │  ▟█▙      ▟█▙ ⚡    ▟█▙ zzz     │ │   ▟█▙ ?   "needs you"      │ │
│ │  main    rust-eng   qa-eng      │ │   main                     │ │
│ │ ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔ │ │ ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔ │ │
│ └─────────────────────────────────┘ └────────────────────────────┘ │
│ ┌ messages ──────────────────────────────────────────────────────┐ │
│ │ 14:02 main → rust-eng   "Fix the token refresh race in…"       │ │
│ │ 14:05 rust-eng → main   "Done. Changed 2 files, tests pass."   │ │
│ └────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

Dark terminal styling like the profile's pet page. Tanks wrap to fit the
window. Each bot has its role (or teammate name) under it.

### Activity → action

| What happened | What the bot does |
|---|---|
| UserPromptSubmit | perks up, exclaim mark |
| Read, Grep, Glob | eyes scan side to side, laptop effect |
| Edit, Write | typing bounce, sparks |
| Bash | runs to the "rack" at the tank edge, steam while it runs |
| WebFetch, WebSearch | floats up, orbit |
| Agent (spawn) | a new bot pops in next to the parent with stars; brief in a bubble |
| SendMessage | sender walks toward the receiver, bubble with the text, a line joins the two for a moment |
| PostToolUseFailure | shake, sweat or anger |
| PermissionRequest, Notification | stops, question mark, waves at the viewer ("needs you") |
| TaskCreated / TaskCompleted | idea bulb / small confetti, subject in a bubble |
| PreCompact | glitch effect |
| Stop, TeammateIdle | sits; after 2 minutes naps with zzz |
| SubagentStop | confetti, report in a bubble, then walks off and fades after 20 s |
| SessionEnd | tank dims and is removed after 60 s |

Bot states, as the reducer defines them:

- **working**: a PreToolUse with no matching PostToolUse / PostToolUseFailure
  yet (matched by `tool_use_id`), or any event from the bot in the last 10
  seconds. The bot keeps its current action.
- **waiting for you**: from PermissionRequest or Notification until the bot's
  next event.
- **stuck**: a tool has been open for more than 5 minutes, or the bot's last
  three tool results were failures. Shown with sweat and a "stuck?" bubble.
  An open tool older than 15 minutes is dropped (interrupted or crashed) and
  the bot goes idle.
- **idle**: after Stop / TeammateIdle, or nothing for 60 seconds while not
  working. Does personality behaviour (below).
- **done**: SubagentStop or SessionEnd.

A tank with no events for 15 minutes is treated as ended.

### Look and personality

- **Look** = a deterministic hash of the role name (`agent_type`, or `main`):
  body colour, eye pattern, mouth pattern. A second hash of the instance
  (`agent_id` or teammate name) adds a small variation (size 0.85–1.15 and a
  slight shade shift) so two `rust-engineer` bots are siblings, not clones.
  The main bot of a session is 1.3× and always the same orange as the
  profile bot.
- **Personality** = one of eight temperaments picked by keywords in the role
  name, falling back to the hash: guard (security, review, audit: narrow
  eyes, slow, peeks), tester (qa, test: focused, paces), operator (devops,
  sre, kubernetes, infra, cloud: caffeinated, zooms), explorer (explore,
  research: wanders, floats), builder (engineer, developer: steady, hops),
  thinker (architect, plan, analyst: sits, idea bulbs), scribe (writer,
  docs: calm, tiptoes), wildcard (everything else: any behaviour).
  A temperament sets movement speed, the idle behaviours it picks from, and
  a few canned idle lines. Idle lines are flavour, drawn in a dimmer bubble
  than real messages so the two are never confused.

The eye and mouth bitmaps, effects, actions, colour helpers and bot drawing
are copied from `docs/brain.js` and `docs/index.html` of the owner's
aice09/aice09 repo (same author, so no licence question) and trimmed. Mouse
following, chat, GitHub polling and Gemini are not carried over.

### Starting and stopping

- `/agentarium` in any session: Claude runs `agentarium` (on PATH through the
  plugin's `bin/`) in the background and prints `http://127.0.0.1:4747`.
- `agentarium` can also be run by hand in a terminal.
- If the port is already serving agentarium, a second start just prints the
  URL and exits. Port can be changed with `AGENTARIUM_PORT`.
- The server exits by itself after 30 minutes with no page connected.
- The recorder works whether or not the server is running; opening the page
  later replays the last 15 minutes.

### Install

`/plugin install agentarium --marketplace aice09/agentarium`, or
`claude --plugin-dir ~/agentarium` while developing.

## Testing

- `node --test`, no test dependencies.
- Recorder: summary per tool, truncation, secret masking, never throws on
  garbage input, exit code 0.
- `world.js` reducer: a recorded event sequence (from the capture test)
  produces the expected bots, states and messages; end and timeout rules.
- Look: same role → same look; different instances differ only within the
  allowed variation.
- Server: binds to 127.0.0.1, rejects a foreign Host header, replays then
  tails.
- By hand, once: a real session with one subagent and one agent team, page
  open, screenshot.

## Owner's additions (2026-12-06)

1. **Public repo.** `aice09/agentarium` is made public. Before the switch,
   check that no fixture, screenshot or doc holds text from a real session
   beyond tool names and invented sample text.
2. **Marketplace.** The repo is its own one-plugin marketplace
   (`.claude-plugin/marketplace.json`). When the build is done the plugin is
   installed on the owner's machine from it:
   `/plugin install agentarium --marketplace aice09/agentarium`.
3. **GitHub Pages.** `https://aice09.github.io/agentarium/` is a live demo:
   the same page code, fed by a scripted loop of invented events instead of
   the local server, with a short "what it is / how to install" header. It
   is deployed by a GitHub Actions workflow from `web/` plus `demo/`. The
   demo never contacts anything.
4. **README.** What it is, a screenshot, install, `/agentarium`, what is and
   is not recorded, supported platforms, link to the demo. MIT licence.
5. **Bot design.** The bots are the square pixel bot from aice09/aice09
   (already the plan, see Look and personality): same body, 3x3 eyes, 4x2
   mouth, effects and actions.

## Calls made by the designer (not asked of the owner)

- Name: agentarium.
- "Put to marketplace" is read as: the repo's own marketplace plus a local
  install, not a submission to someone else's marketplace.
- The GitHub Pages site is a scripted demo (real agent data cannot leave the
  machine, so a hosted page cannot show it).
- Node, standard library only; SSE rather than WebSocket.
- Command hook writing a file, rather than HTTP hooks straight to the
  server: the file survives the server being off and can be replayed.
- A `/agentarium` command starts the server, rather than auto-starting on
  every session (plugin monitors are experimental and would start a server
  nobody asked for).
- Prompt text is not recorded; message text between agents is, trimmed to
  300 characters and masked.
- Fixed port 4747, 5 MB log cap, 15-minute replay, 30-minute idle exit.
- Eight temperaments and the keyword lists above.
- The state rules and their timings (10 s, 60 s, 5 min, 15 min, three
  failures).
- Bash command text is never recorded, only its description.
- Linux, WSL2 and macOS only.

## Left to the builder

- Exact pixel art for the rack, effects and tank chrome.
- The canned idle lines per temperament.
- How tanks are laid out and scaled when there are many bots.
- File split inside `web/` beyond the reducer being pure and testable.

## Additions after 0.1.0 (owner, 2026-12-06)

- **Studio.** Each tank is a small studio: a desk per bot with a tool that
  depends on its temperament (laptop, dual monitors, desktop, scanner, globe,
  whiteboard, notebook; big monitor for the main agent), plus a couch and TV,
  a plant, and a counter with a coffee machine and snacks. Idle bots take a
  break at one of these; a waiting ("needs you") bot stays at its desk.
- **Sessions reaching each other.** A SendMessage whose receiver is another
  session (matched by project folder, session id, or an agent in another
  tank) is shown as a visit in person, a mailman, or a phone call. The style
  is the page's choice; the text is real. Untested against a real
  session-to-session message: only the sender's hook event is assumed.
- **One building, two views.** Sessions are floors of one building (first
  session at the bottom). Visits between sessions go by elevator (left wall)
  or ladder (right wall), besides the mailman and the phone. A `view` menu
  switches between the side view (default) and a top-down floor plan; the
  choice is kept in the browser.
- **Office view (0.4.0).** The default view is a startup office seen from
  above at an angle: people instead of robots, a desk grid, lounge, kitchen,
  server closet, plants and a wandering pet. Movement follows the aisles at
  constant speed and a change of destination must hold for 0.7 s before
  anyone gets up. The robot side view remains as "classic"; the flat top
  view is gone.
- **One shared office (0.5.0).** The office view is a single canvas that
  fills the window and can go full screen. Sessions are teams with a group
  of eight desks each, grouped by project; the layout (`plan` in
  `web/office.js`) picks the number of columns that fits the screen best.
  Same-project sessions reach each other by walking over; different projects
  meet in the meeting room, use the mailman or phone. Operators sit in the
  server room. A whiteboard collects a note per task event and a wall screen
  shows live counts. The maintenance tech and the pets are decoration, not
  agents. The classic view still shows one floor per session.
