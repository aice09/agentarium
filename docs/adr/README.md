# Architecture decision records

One file per decision: context, decision, consequences. Status is **accepted** (in force), **proposed**
(waiting for the owner) or **superseded**.

| # | Decision | Status |
|---|---|---|
| [0001](0001-canvas-renderer.md) | Keep Canvas 2D behind a renderer interface; no Phaser | accepted |
| [0002](0002-building-model.md) | Buildings are regions on a tile grid with thin walls, doors and vertical links, in our own JSON | accepted |
| [0003](0003-no-runtime-dependencies.md) | Call Gemini over its REST API from the local server instead of `@google/genai` | accepted |
| [0004](0004-ai-is-opt-in.md) | AI is off by default; what may be sent is fixed in code | accepted |
| [0005](0005-writable-local-server.md) | Settings, the user's own key and building saves through a token-protected local API | accepted |
| [0006](0006-asset-licensing.md) | Only original or redistributable art; nothing is bought | accepted |
| [0007](0007-docs-stay-markdown.md) | Documentation stays plain Markdown; no MkDocs for now | accepted |
| [0008](0008-real-vs-simulated.md) | Real agents and simulated characters are separate kinds that never mix state | accepted |
| [0009](0009-front-cutaway-projection.md) | The building is drawn as a front cutaway with every floor visible, not 2:1 isometric | accepted |
