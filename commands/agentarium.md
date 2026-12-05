---
description: Open the agentarium page, where every Claude Code agent on this machine is a pixel bot
allowed-tools: Bash(agentarium:*)
---

Start the agentarium viewer and tell the user where it is.

1. Run `agentarium` with the Bash tool **in the background** (it is a long-running local server; it prints its address on the first line and stops by itself when no page is open).
2. Read the first line of its output.
3. Reply with only the address, for example: `agentarium → http://127.0.0.1:4747`. If it reports that the port is in use, pass that message on instead.

Do nothing else.
