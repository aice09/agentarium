# 0003 Call Gemini over REST from the local server instead of `@google/genai`

Status: **proposed**, needs the owner's decision (the request names the SDK explicitly)

## Context
The redesign asks for the official `@google/genai` SDK. agentarium is installed as a Claude Code plugin:
Claude Code clones the repository and runs `bin/agentarium` and `hooks/record.mjs` directly. There is no
`npm install` step, so a dependency in `package.json` would not be present at runtime. The project has
used only the Node standard library so far.

## Options
1. **REST over `fetch` (proposed).** Node 18+ has `fetch`. A `GeminiProvider` in `server/ai/` calls the
   documented `generateContent` / `streamGenerateContent` endpoints, with function declarations for
   character actions. About 150 lines, no dependency, testable against a fake server.
2. **Vendor the SDK.** Commit a bundled copy of `@google/genai` into the repo. Follows the request, but
   adds a large third-party file to review and update by hand.
3. **Install on first use.** `bin/agentarium` runs `npm install` into the plugin folder when AI is turned
   on. Needs network and npm at that moment, and runs package install scripts on the user's machine.

## Proposal
Option 1, behind the `AIProvider` interface (`generateResponse`, `streamResponse`, `healthCheck`,
`getModelInfo`), so the SDK can replace it later without touching characters.

## Cost if wrong
Small: the provider is one file behind an interface.
