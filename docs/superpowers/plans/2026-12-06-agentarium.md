# agentarium Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Claude Code plugin whose hooks record agent activity to a local log, and a local page that shows every agent as a pixel bot acting out that activity.

**Architecture:** `hooks/record.mjs` appends one trimmed JSON line per hook event to `~/.claude/agentarium/events.jsonl`. `server/server.mjs` (started by `bin/agentarium`) serves `web/` and streams the log over SSE. The page folds events into a world model with a pure reducer (`web/world.js`) and draws it on a canvas. On GitHub Pages the same page runs from a scripted feed (`web/demo.js`).

**Tech Stack:** Node 18+ standard library only (ES modules, `node --test`), plain browser JS and canvas, GitHub Actions for tests and Pages.

**Spec:** `docs/superpowers/specs/2026-12-06-agentarium-design.md`

## Global Constraints

- No dependencies, no build step, no `package.json` scripts beyond `"type": "module"` and `"test": "node --test"`.
- Server binds `127.0.0.1` only; rejects any request whose `Host` is not `localhost[:port]` or `127.0.0.1[:port]` with 403.
- No outbound requests, no CDN assets, no telemetry, anywhere (page included).
- Recorder: always exit 0, never throw, one append, hook registered `"async": true`, `"timeout": 5`.
- Never recorded: prompt text, Bash command text, any tool output.
- Log dir `~/.claude/agentarium` mode 700, files mode 600, rotate at 5 MB to `events.1.jsonl`. Tests override the dir with env `AGENTARIUM_DIR`.
- Port 4747, override `AGENTARIUM_PORT`. Replay window 15 min. Server idle exit 30 min with no SSE client.
- Text from events is only ever drawn with canvas `fillText` or set with `textContent`; never `innerHTML`.
- Platforms: Linux, WSL2, macOS.
- Fixtures, screenshots and docs contain only invented text.
- Deviation from the spec, decided here: the demo feed lives in `web/demo.js` (not a separate `demo/` folder) so Pages deploys `web/` as is and `?demo` also works locally.

## Review Focus

1. A log line that is half-written or not JSON when the server reads it: skipped, stream continues (Task 5).
2. Unknown tool or event names (MCP tools, future events): bot shows generic "working", nothing crashes (Tasks 2, 3).
3. Message text with HTML, emoji or 10 000 characters: stored trimmed, shown as plain text (Tasks 2, 6).
4. Log rotated while the server is tailing: server carries on with the new file (Task 5).
5. Hook stdin empty, not JSON, or missing `cwd`/`session_id`: exit 0, nothing written (Task 2).

---

### Task 1: Capture what hooks really send

**Files:**
- Create: `docs/hook-capture.md`
- Create: `tests/fixtures/session.jsonl` (invented text, real shapes)

- [ ] **Step 1:** In the session scratchpad (not the repo) make a throwaway plugin: `plugin.json` plus `hooks/hooks.json` registering `cat >> "$CAPTURE_FILE"; echo >> "$CAPTURE_FILE"` for PreToolUse, PostToolUse, SubagentStart, SubagentStop, SessionStart, Stop, TaskCreated, TaskCompleted, TeammateIdle.
- [ ] **Step 2:** Run `claude -p --plugin-dir <scratch plugin> "Use the Agent tool to spawn one general-purpose subagent that runs 'echo hi' with Bash, then report."` in an empty scratch folder. If agent teams can be enabled non-interactively, do a second run that spawns one named teammate and sends it one message; if not, note that.
- [ ] **Step 3:** Write `docs/hook-capture.md`: for each of the spec's three questions, yes / no / not testable, with the field names seen (no values). List the keys of `tool_input` for `Agent` and `SendMessage`.
- [ ] **Step 4:** Write `tests/fixtures/session.jsonl`: 20–30 recorder-format lines (see Task 2 record shape) for one session with a main bot, one subagent, one message each way, one failure and one permission request, using invented text and the identity fields the capture showed.
- [ ] **Step 5:** Delete the scratch plugin and capture file. Commit.

Later tasks use the fallbacks in the spec's "Who is who" table for every "no".

### Task 2: Recorder and plugin manifest

**Files:**
- Create: `package.json`, `.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/record.mjs`
- Test: `tests/record.test.mjs`

**Interfaces:**
- Produces: `summarize(input: object): Record | null`, `mask(text: string): string`, both exported from `hooks/record.mjs`; running the file reads stdin and appends.
- Record: `{ ts: number(ms), event, session, project, agent?, role?, teammate?, tool?, id?, to?, text?, ok? }`. `id` = `tool_use_id`. `to` = receiver (`SendMessage.to`, or `Agent.name`). For `Agent`, `role` = `subagent_type` of the bot being spawned goes in `to` when no `name`; the caller's own role stays in `role`.

- [ ] **Step 1: Failing tests** in `tests/record.test.mjs`:
  - `summarize` of a Bash PreToolUse with `description: "Run tests"` and `command: "curl -H 'x: secret'"` → `text === "Run tests"`; with no description → `text === "running a command"`; the command string appears nowhere in `JSON.stringify(record)`.
  - Read/Edit/Write with `file_path: "/a/b/secret-dir/auth.rs"` → `text === "auth.rs"`.
  - Grep pattern of 200 chars → `text.length === 60`.
  - SendMessage `{to:"qa", message: "x".repeat(10000)}` → `to === "qa"`, `text.length === 300`.
  - UserPromptSubmit with `prompt: "hello"` → no `text`.
  - Unknown tool `mcp__x__y` → `tool === "mcp__x__y"`, no `text`.
  - PostToolUseFailure → `ok === false`.
  - `mask("token ghp_" + "a".repeat(36))` contains `•••` and not `ghp_a`; same for `sk-…`, `AKIA…` + 16 chars, `Bearer abc.def`, and a 40-char hex run; `mask("fix the login page")` is unchanged.
  - `summarize(null)`, `summarize({})`, `summarize({hook_event_name:"PreToolUse"})` (no session) → `null`.
  - Spawned as a process (`AGENTARIUM_DIR` = temp dir) with stdin `""`, `"not json"`, and one valid event: exit code 0 each time; file has exactly one line; file mode `0o600`, dir mode `0o700`.
  - With a 5 MB + 1 byte `events.jsonl` present, one more event → `events.1.jsonl` exists and `events.jsonl` has one line.
- [ ] **Step 2:** Run `node --test`; expect failures.
- [ ] **Step 3:** Implement `hooks/record.mjs` (whole body in try/catch, `process.exit(0)` always; `appendFileSync` with `{mode: 0o600}`).
- [ ] **Step 4:** `hooks/hooks.json`: top-level `"hooks"` key; for each of the spec's 15 events one entry `{ "hooks": [{ "type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}/hooks/record.mjs\"", "async": true, "timeout": 5 }] }` (tool events with `"matcher": "*"`). `plugin.json`: name `agentarium`, version `0.1.0`, description, author, repository, license MIT.
- [ ] **Step 5:** `node --test` passes. Commit.

### Task 3: World reducer

**Files:**
- Create: `web/world.js`
- Test: `tests/world.test.mjs`

**Interfaces:**
- Consumes: Record (Task 2).
- Produces:
  - `createWorld(): World` where `World = { tanks: Map<session, Tank>, messages: Message[] }`
  - `Tank = { session, project, bots: Map<key, Bot>, last: ms, endedAt: ms|null }`
  - `Bot = { key, session, name, role, main: boolean, state: 'working'|'waiting'|'stuck'|'idle'|'done', action, effect, say: string, sayAt: ms, open: Map<id, ms>, fails: number, last: ms, doneAt: ms|null, target: key|null }`
  - `Message = { ts, from: string, to: string, text: string, session }`, newest last, capped at 50
  - `apply(world, rec): void` and `tick(world, now: ms): void`
  - `key` = `` `${session}:${agent || 'main'}` ``. `action` / `effect` values are the names in the table below.

Event → bot change (`action`, `effect`):

| Record | Change |
|---|---|
| UserPromptSubmit | `hop`, `exclaim` |
| PreToolUse Read/Grep/Glob | `stay`, `laptop` |
| PreToolUse Edit/Write/NotebookEdit | `bounce`, `sparks` |
| PreToolUse Bash | `rack`, `steam` |
| PreToolUse WebFetch/WebSearch | `orbit`, `none` |
| PreToolUse Agent | `hop`, `stars`; message caller → `to` |
| PreToolUse SendMessage | `follow`, `none`, `target` = bot named `to` in the tank; message |
| PreToolUse anything else | `pace`, `none` |
| PostToolUse | close `id`; `fails = 0` |
| PostToolUseFailure | close `id`; `fails++`; `shake`, `sweat` |
| PermissionRequest, Notification | state `waiting`; `stay`, `question`; say "needs you" |
| TaskCreated / TaskCompleted | effect `idea` / `confetti`; say subject |
| PreCompact | effect `glitch` |
| Stop, TeammateIdle | state `idle`; `sit`, `none` |
| SubagentStart | create bot (role from record) |
| SubagentStop | state `done`; `dance`, `confetti`; message bot → main with text |
| SessionEnd | tank `endedAt = ts`, all bots `done` |

`tick` rules, exact values from the spec: working while `open` is non-empty or `now - last < 10 s`; stuck when an open tool is older than 5 min or `fails >= 3` (`shake`, `sweat`, say "stuck?"); open tools older than 15 min are dropped; idle after 60 s without work (`sit`), `nap` + `zzz` after 2 min idle; done bots removed 20 s after `doneAt`; tanks removed 60 s after `endedAt`; a tank silent for 15 min gets `endedAt = now`. `waiting` ends on the bot's next record.

- [ ] **Step 1: Failing tests:**
  - Replaying `tests/fixtures/session.jsonl` gives one tank, a `main` bot and one subagent bot, and `messages` with the fixture's messages in order.
  - Pre without Post → `working` after `tick(+30 s)`; `stuck` after `tick(+5 min 1 s)`; `idle` and empty `open` after `tick(+15 min 1 s)`.
  - Three PostToolUseFailure in a row → `stuck`; a following PostToolUse → not stuck.
  - PermissionRequest → `waiting`; next record from that bot → not `waiting`.
  - SubagentStop → `done`, gone after `tick(+21 s)`. SessionEnd → tank gone after `tick(+61 s)`.
  - Record with unknown `event: "FutureThing"` and one with unknown tool → no throw; unknown tool gives `pace`.
  - Record for an unseen session/agent creates tank and bot (events can arrive mid-session).
  - 60 messages applied → `messages.length === 50`.
- [ ] **Step 2:** Run; fail. **Step 3:** Implement. **Step 4:** Pass. **Step 5:** Commit.

### Task 4: Look and temperament

**Files:**
- Create: `web/look.js`
- Test: `tests/look.test.mjs`

**Interfaces:**
- Produces:
  - `temperamentFor(role: string): 'guard'|'tester'|'operator'|'explorer'|'builder'|'thinker'|'scribe'|'wildcard'` using the spec's keyword lists, checked in that order; no keyword → pick by hash.
  - `lookFor(role: string, instance: string, main: boolean): { color: '#rrggbb', eyes: string(9 of 0/1), mouth: string(8 of 0/1), size: number, temperament, speed: number, idle: string[] (action names), lines: string[] }`
  - `hash(s: string): number` (32-bit FNV-1a).

- [ ] **Step 1: Failing tests:** same `(role, instance)` twice → deep-equal; two instances of `rust-engineer` → same `eyes`/`mouth`, `size` both within 0.85–1.15; `main: true` → `color === '#d97757'`, `size === 1.3`; `temperamentFor('application-security-reviewer') === 'guard'`, `'qa-engineer'` → `tester`, `'kubernetes-engineer'` → `operator`, `'Explore'` → `explorer`, `'rust-engineer'` → `builder`, `'system-architect'` → `thinker`, `'technical-writer'` → `scribe`; every colour over 200 random role names has luminance ≥ 70 (readable on the dark page); `eyes` always has at least two `1`s.
- [ ] **Step 2–5:** fail, implement (hue from hash, fixed saturation and lightness; eyes and mouth picked from the named bitmap sets copied in Task 6's source, kept here as two small tables), pass, commit.

### Task 5: Server, launcher, command

**Files:**
- Create: `server/server.mjs`, `bin/agentarium` (executable, `#!/usr/bin/env node`), `commands/agentarium.md`
- Test: `tests/server.test.mjs`

**Interfaces:**
- Produces: `start({ port = 4747, dir, webDir, idleMs = 30*60*1000, replayMs = 15*60*1000 }): Promise<http.Server>`.
  - `GET /` and files under `webDir` (path-traversal safe, correct content types for html/js/css/png).
  - `GET /events`: SSE; first every record in `events.1.jsonl` + `events.jsonl` with `ts >= now - replayMs`, then new lines as they are appended (poll file size every 500 ms; if the file shrank or was replaced, start again from 0). Each line that parses as JSON is sent as `data: <line>\n\n`; others are skipped.
  - `GET /health` → `{"agentarium":true}`.
- `bin/agentarium`: if `GET http://127.0.0.1:<port>/health` answers with `agentarium: true`, print the URL and exit 0; else `start()` and print `agentarium → http://127.0.0.1:<port>`. If the port is taken by something else, say so and exit 1.
- `commands/agentarium.md`: tells Claude to run `agentarium` with Bash in the background and reply with the URL only.

- [ ] **Step 1: Failing tests** (random free port, temp dir):
  - Server address is `127.0.0.1`.
  - Request with header `Host: evil.example` → 403; `Host: localhost:<port>` → 200.
  - `GET /../../etc/passwd` (raw path) → 403 or 404, never file content.
  - Log holding one record 20 min old, one 1 min old, the text `{"half":` and `garbage` → `/events` delivers exactly the 1-min-old record; a line appended afterwards arrives within 2 s.
  - Rotation: rename `events.jsonl` to `events.1.jsonl`, write a new `events.jsonl` with one record → that record arrives.
  - `idleMs: 300` with no client → server closes by itself.
- [ ] **Step 2–5:** fail, implement, pass, commit.

### Task 6: The page and the demo

**Files:**
- Create: `web/index.html`, `web/bot.js`, `web/main.js`, `web/demo.js`
- Test: `tests/demo.test.mjs`

**Interfaces:**
- Consumes: `createWorld`, `apply`, `tick` (Task 3); `lookFor` (Task 4).
- Produces:
  - `web/bot.js`: `drawBot(ctx, x, y, unit, look, action, effect, t)` and the `EYES`, `MOUTHS`, `EFFECTS` drawing. Copy the body, eye, mouth, effect and particle drawing from `docs/index.html` and `docs/brain.js` of `aice09/aice09` (read with `gh api repos/aice09/aice09/contents/docs/...`), keeping the square body, 3x3 eyes and 4x2 mouth. Drop mouse following, chat, GitHub polling and Gemini.
  - `web/demo.js`: `demoEvents(): Record[]` – a scripted loop of about 90 s with relative `ts`: two sessions (`demo-shop`, `demo-api`), a main bot each, three subagents of different roles, messages both ways, one failure, one permission request, one SessionEnd. All text invented.
  - `web/main.js`: source = demo when `location.hostname` is not `127.0.0.1`/`localhost` or the URL has `?demo`; else `new EventSource('/events')`. Runs `tick` every second and a `requestAnimationFrame` render loop.
- Page: dark terminal chrome, header `agentarium` with `N sessions · M agents`, tanks in a wrapping grid (title = project), bots on a floor line with role (or teammate name) underneath, real speech in a bright bubble and idle flavour lines in a dim one, a "rack" at the right edge of each tank, a messages panel (`HH:MM from → to "text"`, newest at the bottom, built with `textContent`). More than 8 bots in a tank → the unit size shrinks so all fit. Empty state: "no agents yet. start a Claude Code session, or add ?demo". A banner with name, one-line description and install command shows only in demo mode.
- Movement per action follows the profile page's actions (`stay, pace, hop, bounce, rack, orbit, follow, shake, sit, nap, dance, float, wander, tiptoe, zoom, peek`); `follow` walks toward `bot.target`; idle bots pick from `look.idle` and occasionally show one of `look.lines`.

- [ ] **Step 1: Failing test** `tests/demo.test.mjs`: every `demoEvents()` item passes through `apply` without throwing; after the full loop plus `tick`, the world had at least 2 tanks and 5 bots at its peak and ≥ 4 messages; no event text matches the mask patterns from Task 2; `web/*.js` and `web/index.html` contain no `http://` or `https://` URL except the repo and install text in the banner, and no `innerHTML`.
- [ ] **Step 2:** Implement the four files.
- [ ] **Step 3:** `node --test` passes.
- [ ] **Step 4: See it.** Start `bin/agentarium` on a spare port with a temp `AGENTARIUM_DIR`, take headless-browser screenshots of `/?demo` at two points in the loop and of the live page while appending fixture lines. Check: bots visible and distinct, bubbles readable, messages panel filling, nothing overlapping. Fix what is off.
- [ ] **Step 5:** Save one screenshot as `docs/screenshot.png`. Commit.

### Task 7: Ship it

**Files:**
- Create: `README.md`, `LICENSE` (MIT), `.claude-plugin/marketplace.json`, `.github/workflows/ci.yml`, `.gitignore`

- [ ] **Step 1:** `marketplace.json`: name `agentarium`, owner, one plugin `{ "name": "agentarium", "source": "./", "description": … }`. Check with `claude plugin validate .` if the command exists.
- [ ] **Step 2:** `ci.yml`: on push and PR run `node --test` on Node 18 and 22; on push to `main`, after tests, upload `web/` as the Pages artifact and deploy (`actions/configure-pages`, `upload-pages-artifact`, `deploy-pages`; permissions `pages: write`, `id-token: write`).
- [ ] **Step 3:** `README.md` per the spec's addition 4: what it is, screenshot, demo link, install, `/agentarium`, what each bot action means (short table), what is and is not recorded, where the log lives and how to delete it, platforms, uninstall.
- [ ] **Step 4:** Pre-public check: `git grep` the whole history-less tree for home paths, IPs, emails, tokens and real project text; fixtures and screenshot are invented only.
- [ ] **Step 5:** Commit, push. `gh repo edit aice09/agentarium --visibility public --accept-visibility-change-consequences`; set Pages source to GitHub Actions; add topics and homepage URL.
- [ ] **Step 6:** Wait for CI green and Pages live; open `https://aice09.github.io/agentarium/` in a headless browser and confirm the demo renders.
- [ ] **Step 7:** `claude plugin install agentarium --marketplace aice09/agentarium`; in a fresh `claude -p` run that uses one tool, confirm a line lands in `~/.claude/agentarium/events.jsonl`, then run `agentarium` and confirm the page replays it.
