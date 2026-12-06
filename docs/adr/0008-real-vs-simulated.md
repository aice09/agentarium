# 0008 Real agents and simulated characters are separate kinds

Status: accepted (2026-12-06)

- **Agents** come only from recorded hook events through `web/world.js`. Their state (working, waiting,
  stuck, idle, done) is never set by the simulation, by an AI provider or by the user.
- **Characters** (receptionist, café, maintenance, security, assistant, pets, user-made NPCs) are defined
  by configuration and driven by the simulation. They may talk through an AI provider.
- Both share the appearance, animation and navigation systems, but carry a `kind: "agent" | "npc"` field;
  the profile panel, name tags and the conversation log mark the difference (for example a "simulated"
  badge), and AI text is always labelled as such.
- An AI provider may *ask* for a character action (walk to a room, join a meeting). The world engine
  validates it against the building and access rules. It can never change an agent's state or reach
  Claude Code.
