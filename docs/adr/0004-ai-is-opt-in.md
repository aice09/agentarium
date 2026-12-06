# 0004 AI is off by default; what may be sent is fixed in code

Status: **proposed**, needs the owner's decision (changes a public privacy promise)

## Context
README and the page footer promise that everything stays on the machine. Gemini conversations send text
to Google. The hook log contains project folder names, short tool descriptions, file base names and up
to 300 characters of agent messages.

## Proposal
- **Mode A, simulation only, is the default** and needs no key. Modes B and C are switched on in settings.
- What a character may send is decided by a context builder in code, not by the model or the prompt:
  - Independent characters (receptionist, café, maintenance and so on) get their own profile, the room
    they are in, the time of day and the conversation with the user. No session data.
  - Asking about a real agent adds that agent's public card only: role, state (working, waiting, idle),
    current tool name, and the project folder name. Not messages, file names or descriptions, unless the
    owner turns on "share agent messages with AI" (off by default).
- The page shows a visible marker on every AI-written line, and the footer text changes from "stays on
  this machine" to name the provider while a mode other than A is on.
- The GitHub Pages demo has no server, so it is always mode A.

## Cost if wrong
Medium: a too-wide context leaks project details to a third party. Keeping the rules in one tested
function (`buildContext`) makes them reviewable.
