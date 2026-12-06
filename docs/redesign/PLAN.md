# Redesign plan: a living multi-floor office

The brief: turn agentarium into a multi-floor isometric pixel-art office where real Claude Code agents
work next to simulated employees you can talk to, in a building the user configures. This plan cuts it
into seven milestones, each a reviewed pull request (or a few) with tests green.

![The building preview: the whole building cut open from the front](m1-preview.png)

Read first: [ASSESSMENT.md](ASSESSMENT.md), [ADRs](../adr/README.md), [style guide](../STYLE_GUIDE.md),
[building model](../world/BUILDING_MODEL.md).

## Ground rules for every milestone

- The 0.5.0 office stays the default view until the building view reaches parity with it (real agents
  shown, messages, full screen). Then the default switches and "office" stays as an option.
- Real agent state comes only from hook events (ADR 0008). Nothing is faked when real data exists.
- No runtime dependency and no build step for users (ADR 0003, proposed). Dev-only tools (sprite
  import) may live in `tools/` and run with plain node.
- Logic that can be tested in node lives outside the renderer and has tests.
- Docs, README and the version change in the same pull request as the behaviour.

## Milestones

### M1 Foundation and art direction (this pull request)
- Repository assessment, ADRs 0001 to 0008, style guide, asset licence research, sprite guidelines.
- Building data model: regions, thin walls, doors, access rules, stairs, lift; generator from a config
  with floor templates and any number of floors; validator; furniture rules.
- Front-cutaway prototype view ("building (preview)") of the whole building drawn from that data, matching the
  layout of the owner's reference (ADR 0009); floor selector that zooms in, drag to pan, wheel to zoom, `?floors=b,a`.
- Exit: tests for connectivity, access and furniture pass; the preview renders every floor.

### M2 Building, navigation and persistence (done in 0.7.0)
- Tile navigation: A* over `passable()` with furniture blocking; region graph for floor changes (walk to
  the core, ride the lift or take the stairs, walk on). Characters never teleport.
- Local movement: one person per tile reservation and side-stepping, so people do not stack.
- Building editor in the page: add, remove, rename, reorder, resize floors; add, move, resize rooms;
  every change runs `validate()`; removing an occupied room or floor asks first and lists who is affected.
- Setup wizard (identity, size, floors and templates, lifts and stairs, departments, review, generate).
- Saving through the local API (ADR 0005); the Pages demo keeps a built-in building.
- Exit: tests for paths across floors, blocked doors, invalid targets, safe removal; save survives a restart.
- As built: the wizard is four steps (building, floors, rooms, review); stairs and the lift are fixed by the
  layout (one core per floor plus emergency stairs), and departments are set per room. Rooms are reordered
  and sized by share, not dragged on the drawing. People are drawn over furniture until the sprite layer (M3/M4).

### M3 Sprite and asset pipeline
- Palette file, `tools/sprites.mjs` (checks from SPRITE_GUIDELINES.md, atlas + JSON), atlas loader and
  draw calls in the renderer; floor layers stay baked.
- First original sprite set for architecture and the most used furniture; the prototype boxes go away
  room kind by room kind.
- Exit: import rejects bad files in tests; every room kind draws from sprites.

### M4 Character engine
- Layered appearance (body, head, hair, clothes, accessories) from a deterministic seed: role + agent id
  for agents, stored id for NPCs, so a character looks the same after reload.
- Animation state machine (idle, walk x4, sit, type, read, think, talk, listen, drink, eat, sleep,
  stretch, celebrate, confused, surprised, error, waiting, leaving) driven by world state.
- Click a character: profile panel (name, role, department, kind, session, current activity and room,
  personality, recent conversation). Character editor for NPCs.
- Variety target from the style guide; the art for it is the largest single piece of work (see risks).
- Exit: state-machine tests; same seed gives the same look; 50 characters draw within budget.

### M5 AI conversations (ADR 0003, 0004, 0005)
- `AIProvider` interface; `LocalProvider` (mode A, scripted replies per personality) and `GeminiProvider`.
- Settings panel: mode A/B/C, provider, model, max tokens, temperature, timeout, concurrency, limits,
  memory, ambient conversations; key entry (stored server-side, shown masked); "test connection".
- Context builder with the boundaries from ADR 0004; bounded memory with summaries; streaming replies.
- Character actions as function calls, validated by the world engine (rooms the character may enter,
  reachable, free seat). No shell, files, secrets or Claude Code access.
- Throttling, per-character and global limits, timeouts, retries with backoff, usage and cost counters,
  health check, fallback to local replies.
- Exit: tests with a fake Gemini server for success, streaming, timeout, 429, 500, missing key, invalid
  config, action validation; the key never reaches the page.

### M6 Living simulation
- Real agents: arrive (subagent start), work at their team's desks, wait, fail, celebrate, leave, mapped
  from `world.js` states. Sessions are assigned a department by project; cross-session messages walk.
- NPCs: receptionist, café staff, maintenance, security, assistant; pets optional.
- Ambient behaviour by local rules; a conversation coordinator that picks few, sensible chats; AI only
  for meaningful dialogue in mode C; a switch to turn ambient chat off.
- Day/night, monitors, LEDs, lift doors, doors opening, printer, whiteboard, sound hooks (silent by default).

### M7 Polish
- Camera: pan, zoom, fit floor, follow, focus room, overview; minimap; department and character directory.
- Performance: culling, atlas batching, cached layers, measured before and after with 50 and 200 characters.
- Full documentation set (how to add a room, floor, asset, character, animation, personality, provider),
  troubleshooting, updated demo, then make the building view the default.

## Acceptance criteria at risk

| Criterion | Risk | Why | Mitigation |
|---|---|---|---|
| 1. Visually consistent with the reference | High | The owner's reference is a detailed painting; matching it needs about 60 polished objects and layered characters, all original (ADR 0006) | Claude draws the sprites as reproducible pixel files; the owner reviews each batch against the reference |
| 7, 9. Character variety (20 hair, 12 outfits, 8 skins) | High | Same reason; layered sprites multiply well once the base frames exist | Draw the base body and one outfit first, then variations |
| 12, 17. Gemini with protected keys | Medium | Token and Origin checks on a writable local server must be right | Tests for every write path (ADR 0005) |
| 19. 50 visible characters responsive | Low | Measured in M7 | Renderer interface allows a WebGL swap |
| Agent teams shown correctly | Medium | Never tested with real hooks | Test once with a real team before M6 ends |

## Decisions from the owner (2026-12-06)

1. Gemini through its REST API, no SDK (ADR 0003).
2. AI is off by default (ADR 0004).
3. Local only; the user enters their own API key (ADR 0005).
4. Nothing is bought; Claude draws the art or uses open-source tools (ADR 0006).
5. The look follows the owner's cutaway reference image (ADR 0009).
