# agentarium

A terrarium for your Claude Code agents.

agentarium is a Claude Code plugin. It opens a page on your own machine that
shows a small startup office: every agent is a pixel person at a desk (your
main sessions, their subagents, and agent-team teammates), every session is a
floor of the building. The people act out what the agents are really doing,
and the messages agents send each other show up as speech bubbles.

![An office floor per session: people typing at their desks, a visitor from another floor talking to a colleague, an office cat](docs/screenshot.png)

**[See the live demo](https://aice09.github.io/agentarium/)** (made-up agents, same page).

## Install

In Claude Code:

```
/plugin install agentarium --marketplace aice09/agentarium
```

Then, in any session:

```
/agentarium
```

Open the address it prints (`http://127.0.0.1:4747`). Leave the tab open next
to your terminal and work as usual. Every Claude Code session on the machine
shows up as its own floor of one building.

You can also start the viewer yourself from a clone with `node bin/agentarium`.

Needs Node 18 or newer. Works on Linux, WSL2 and macOS. Native Windows is not
supported yet.

## What everyone is doing

| The agent... | Its person... |
|---|---|
| gets a new prompt | gets an exclamation mark over the head |
| reads, searches, edits or writes files | types at the desk, back to you, screen lit |
| runs a command that takes more than a moment | walks to the server closet |
| spawns a subagent | a new colleague walks in from the elevator and takes a desk |
| messages another agent | walks over to that desk, the message in a bubble |
| hits a failing tool | gets a red cross over the head |
| needs your permission or attention | turns around, waves, shows a question mark and "needs you" |
| has been on one tool for 5 minutes, or failed 3 times in a row | turns around with a red "!" and a "stuck?" bubble |
| messages another session | takes the elevator or the ladder to that floor, sends the mailman, or phones (see below) |
| finishes its turn | takes a break in the studio; naps on the couch after two minutes |
| (subagent) finishes | reports back, then leaves by the elevator |

### The office

Every session is one floor: a desk grid, a lounge with a couch and TV, a
kitchen with a fridge, coffee machine, snacks and a water cooler, a server
closet, plants, and an office cat or dog that wanders around and naps (it is
only there for company). People walk along the aisles at a steady pace.
What is on a desk depends on the role:

| Temperament (from the role name) | On the desk | Favourite break |
|---|---|---|
| builder (engineers, developers) and the main agent | laptop (main: a big monitor) | coffee |
| operator (devops, sre, kubernetes, cloud) | two monitors | coffee |
| tester (qa, test, debug) | desktop with a tower | coffee |
| guard (security, review, audit) | a red scanner screen | watering the plant |
| explorer (explore, research) | a globe | snacks |
| thinker (architect, planner, analyst) | a whiteboard | the couch |
| scribe (writers, docs) | notebook and lamp | watering the plant |
| wildcard (anything else) | laptop | the TV |

A desk screen is lit only while that agent is really working. When an agent
has finished its turn, its bot wanders off: to the coffee machine, the snack
shelf, the plant (with a watering can), or the couch, where the TV turns on
for whoever sits down. Where it goes on a break is made up; that it is on a
break is real. A bot that needs you stays at its desk and waves.

### Sessions talking to each other

All sessions share one building, one floor each (the first session is the
ground floor). When one session messages another, it is shown one of four
ways: the sender rides the elevator to the other floor, climbs the ladder
there, a mailman brings a letter up, or both pick up the phone. Visitors walk
up to the bot they came for, say the message, and go back the way they came.
The message text is real; which of the four you see is picked by the page.

This relies on Claude Code reporting the message when it is sent, and on the
receiver's name matching another session's project folder or id. If the
receiver cannot be found, the mailman still collects the letter.

A person's shirt colour, desk and manner come from the role name, so every
`rust-engineer` wears the same colour; skin tone, hair and glasses differ per
agent, so two of them are colleagues rather than clones. Roles map to eight temperaments (guard, tester, operator, explorer,
builder, thinker, scribe, wildcard) that set how a bot moves and what it
mutters when idle. The main agent of a session wears teal with a yellow lanyard.

Bright bubbles are real: actual messages and states. Dim bubbles are idle
chatter the bot made up.

## What is recorded, and where

The plugin's hooks write one short line per agent event to
`~/.claude/agentarium/events.jsonl`. The file is readable only by you and
never leaves your machine: the viewer listens on `127.0.0.1` only, makes no
outside requests, and has no telemetry.

Recorded:

- the event and tool name, the session and agent ids, the role, and the name
  of the project folder
- for file tools, the file's name (not its path or contents)
- for commands, the short description of the command
- for file searches, the first 60 characters of the pattern; for web
  searches, the first 80 characters of the query; for web fetches, the host
- the subject line of tasks agents create or complete
- messages between agents (spawn briefs, messages, final reports), cut to 300
  characters

Never recorded:

- your prompts
- the text of shell commands
- the output of any tool
- file contents

Anything that looks like a token or key is replaced with `•••` before it is
written. This is pattern matching, so treat it as a safety net, not a
guarantee: if an agent writes a password into a message to another agent,
that message is in the log. Long mixed-case names with digits can be masked
by mistake.

The log is capped at about 10 MB (it rotates at 5 MB and keeps one old file).
To wipe it: `rm -r ~/.claude/agentarium`.

## Details

- Views: the `view` menu at the top switches between **office** (the
  default) and **classic** (the earlier side view with robots). The choice
  is remembered; `?view=classic` sets it from the address.
- `AGENTARIUM_PORT` changes the port (default 4747).
- Add `?demo` to the address for made-up agents, and `?demo&spot=couch`
  (or `coffee`, `snack`, `plant`, `tv`) to see idle bots at one spot.
- The viewer stops by itself after 30 minutes with no page open. The hooks
  keep recording either way, and the page replays the last 15 minutes when
  you open it.
- The hooks run in the background and always succeed, so a broken viewer
  cannot slow down or block an agent.
- No dependencies and no build step. `node --test` runs the tests.
- The page is view-only. It cannot stop, answer or approve anything.

## Known limits

- Agent teams: teammates are drawn from what the lead does (spawning,
  messaging, task events). Whether each teammate's own tool activity shows up
  depends on Claude Code running plugin hooks inside teammates, which has not
  been tested yet. See [docs/hook-capture.md](docs/hook-capture.md).
- Built against Claude Code 2.1.323.

## Uninstall

```
/plugin uninstall agentarium
rm -r ~/.claude/agentarium
```

## Where the bot comes from

The bot is the terminal pet from [github.com/aice09](https://github.com/aice09).
The design notes are in [docs/superpowers/specs](docs/superpowers/specs).

MIT licensed.
