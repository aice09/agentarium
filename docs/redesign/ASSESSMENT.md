# Repository assessment (redesign milestone 1)

Written 2026-12-06 against `main` at 0.5.0, before the redesign starts. It records how agentarium works
today, what the redesign must keep working, and the debt it inherits.

## How it works today

```
Claude Code hooks ──> hooks/record.mjs ──> ~/.claude/agentarium/events.jsonl ──> server/server.mjs ──SSE──> web/ page
 (15 events)          summarise + mask      (600, rotates at 5 MB)              127.0.0.1:4747           world.js → views
```

| Part | File | What it does | Keep? |
|---|---|---|---|
| Hook recorder | `hooks/record.mjs`, `hooks/hooks.json` | Turns each hook payload into one small record. Masks secrets, never records prompts, command text, tool output or file contents. Always exits 0. | Keep as is. It is the privacy boundary. |
| Log | `~/.claude/agentarium/events.jsonl` | Append-only, dir 700, file 600, rotated at 5 MB. | Keep. |
| Viewer server | `server/server.mjs`, `bin/agentarium` | Static files from `web/`, `/events` (SSE, 15 min replay + tail), `/health`. Local only (127.0.0.1, Host check), read-only, stops after 30 idle minutes. | Keep; any write endpoint needs ADR 0005. |
| World reducer | `web/world.js` | Pure `apply(world, record)` and `tick(world, now)`: tanks (sessions), bots (agents), states (working, waiting, stuck, idle, done), messages, cross-session visits. Tested in node. | Keep. It is the only source of truth for real agent state. |
| Looks | `web/look.js` | Deterministic appearance and temperament from role name + instance (FNV hash). | Keep the determinism; the character engine extends it. |
| Office view (default) | `web/office.js` | 0.5.0 top-down office on one canvas: team areas, server room, meeting room, whiteboard, mailman, tech, pets. `plan()` and `path()` are pure and tested. | Keep as default until the building view reaches parity. |
| Classic view | `web/bot.js`, `drawTank` in `web/main.js` | Robot side view, one floor per session. | Keep. |
| Demo | `web/demo.js` | Scripted invented events for GitHub Pages and `?demo`. | Keep; extend for the building. |
| Tests | `tests/*.mjs` | `node --test`, Node 18 and 22 in CI. | Keep green at every step. |

## What must stay compatible

- The record format written by the hooks, and old logs on disk.
- `apply`/`tick` semantics: real states come only from events (README promise: bright bubbles are real).
- Local-only, no-dependency install: the plugin runs from the marketplace clone with no `npm install` step.
- The privacy promise in README and the page footer: nothing leaves the machine. Changing this needs ADR 0004.
- The public demo runs on GitHub Pages: static files, no backend.
- `?view=office|classic`, `?demo`, the F and C keys.

## Technical debt the redesign inherits

1. **Drawing is code, not assets.** Every desk, plant and person is `fillRect` calls in `office.js` and `bot.js`. Fine for a prototype, wrong for the art quality asked for. Milestone 3 replaces it with sprites.
2. **Layout is code.** `office.js` hardcodes the lounge, server room and meeting room positions. Milestone 1 adds a data model (`web/world/building.js`) that the new view draws from.
3. **Renderer owns behaviour.** In `office.js`, `drawOffice` decides where people go *and* draws them. The redesign splits a simulation step (pure, tested) from rendering.
4. **Navigation is waypoints, not a map.** `path()` walks fixed aisles; it knows nothing about walls or furniture. The building model gives tiles, walls and doors to run A* on (milestone 2).
5. **Small known gaps** carried from earlier releases: replay re-reads up to 10 MB per connect; 500 ms rotation gap; `roundRect` needs a recent browser; `lookFor` runs every frame; push-triggered Pages deploys fail or are cancelled (the workflow's `cancel-in-progress` group may be the cause; not yet confirmed).
6. **Untested paths:** agent teams with real hooks; real session-to-session `SendMessage`.

## What the redesign asks for that clashes with how agentarium is built

These are not settled by this milestone; each has a proposed ADR for the owner to accept or change.

| Request | Clash | ADR |
|---|---|---|
| Use the `@google/genai` SDK | The plugin has no install step and no dependencies | 0003 (proposed) |
| Gemini conversations with context | "Nothing leaves this machine" | 0004 (proposed) |
| Enter an API key in a settings panel, save the building | The server is read-only today; a writable localhost server can be hit by any web page | 0005 (proposed) |
| Use the listed asset packs | The only 2:1 isometric office pack forbids redistribution; the repo is public | 0006 |
| Phaser, Tiled, MkDocs | Each adds a dependency or a build step | 0001, 0002, 0007 |
