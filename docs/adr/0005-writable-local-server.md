# 0005 Settings, keys and building saves through a token-protected local API

Status: accepted (2026-12-06). The owner confirmed: local only, and the user enters their own API key.

## Context
The redesign needs the page to save the building, AI settings and an API key. Today the server is
read-only. Any website the user visits can send requests to `127.0.0.1:4747`; a write endpoint without
protection would let a web page change settings or plant a key.

## Decision
- `bin/agentarium` creates a random token at start and prints the page address with it
  (`http://127.0.0.1:4747/#t=...`). The page keeps it in memory (not `localStorage`).
- Every write is `POST` with JSON, must carry the token in a header, and must come with
  `Origin: http://127.0.0.1:<port>` (or `localhost`). Anything else gets 403. The existing Host check stays.
- The user types their own key into the settings panel. It is stored in `~/.claude/agentarium/secrets.json` (file 600, dir 700), or read from
  `GEMINI_API_KEY` if set. It is never sent back: the settings API returns only `"configured": true`
  and the last 4 characters. Never in `localStorage`, never in the log.
- The building and settings are stored in `~/.claude/agentarium/building.json` and `settings.json`.

## Cost if wrong
High if skipped: a malicious page could switch AI on and point it at a key it controls. The token and
Origin check are cheap; tests cover both.
