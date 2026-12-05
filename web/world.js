// Pure model of what the agents are doing: recorded events in, tanks/bots/messages out.
// No DOM and no clock in here, so it runs the same in the page and in node tests.
const S = 1000, MIN = 60 * S;

const TOOL_LOOK = {
  Read: ["stay", "laptop"], Grep: ["stay", "laptop"], Glob: ["stay", "laptop"],
  Edit: ["bounce", "sparks"], Write: ["bounce", "sparks"], NotebookEdit: ["bounce", "sparks"],
  Bash: ["rack", "steam"],
  WebFetch: ["orbit", "none"], WebSearch: ["orbit", "none"],
  Agent: ["hop", "stars"], SendMessage: ["follow", "none"],
};

export const createWorld = () => ({ tanks: new Map(), messages: [], visits: [], seen: new Set() });

export const STYLES = ["elevator", "ladder", "mail", "call"]; // how one session reaches another floor of the building

function botFor(world, r) {
  let tank = world.tanks.get(r.session);
  if (!tank) world.tanks.set(r.session, tank = { session: r.session, project: r.project || "?", bots: new Map(), last: r.ts, endedAt: null });
  const key = `${r.session}:${r.agent || "main"}`;
  let bot = tank.bots.get(key);
  if (!bot) tank.bots.set(key, bot = {
    key, session: r.session, agent: r.agent || null, main: !r.agent, name: "", role: "",
    state: "working", action: "stay", effect: "none", say: "", sayAt: 0,
    open: new Map(), fails: 0, last: r.ts, born: r.ts, idleAt: null, doneAt: null, target: null,
  });
  if (r.role) bot.role = r.role;
  bot.role ||= bot.main ? "main" : "agent";
  bot.name = r.teammate || bot.name || bot.role;
  return { tank, bot };
}

const look = (bot, action, effect) => { bot.action = action; bot.effect = effect; };
const say = (bot, text, ts) => { bot.say = text; bot.sayAt = ts; };

function message(world, tank, from, to, text, ts) {
  world.messages.push({ ts, from, to, text: text || "", session: tank.session });
  if (world.messages.length > 50) world.messages.splice(0, world.messages.length - 50);
}

// the receiver of a message is named by agent id or by name; show the name
function resolve(tank, to) {
  for (const b of tank.bots.values()) if (b.agent === to || b.name === to) return b;
  return null;
}

// a receiver outside this session: another session's id, project folder or agent
function findAcross(world, tank, to) {
  if (!to) return null;
  for (const t of world.tanks.values()) {
    if (t === tank || t.endedAt) continue;
    if (t.session === to || t.project === to || (to.length >= 8 && t.session.startsWith(to))) return { tank: t, bot: t.bots.get(`${t.session}:main`) ?? [...t.bots.values()][0] };
    for (const b of t.bots.values()) if (b.agent === to || (!b.main && b.name === to)) return { tank: t, bot: b };
  }
  return null;
}

function settle(bot, now) {
  for (const [id, at] of bot.open) if (now - at > 15 * MIN) bot.open.delete(id);
  if (bot.state === "done" || bot.state === "waiting") return;
  const stuck = bot.fails >= 3 || [...bot.open.values()].some(at => now - at > 5 * MIN);
  if (stuck) {
    if (bot.state !== "stuck") { look(bot, "shake", "sweat"); say(bot, "stuck?", now); }
    bot.state = "stuck";
  } else if (bot.state === "stuck") {
    bot.state = "working"; bot.say = "";
  }
  if (bot.state === "working" && !bot.open.size && now - bot.last >= 60 * S) { bot.state = "idle"; bot.idleAt = now; look(bot, "sit", "none"); }
  if (bot.state === "idle" && now - (bot.idleAt ?? bot.last) >= 2 * MIN) look(bot, "nap", "zzz");
}

export function apply(world, r) {
  if (!r || typeof r !== "object" || !r.session || !r.event || !Number.isFinite(r.ts)) return;
  // a reconnecting stream replays what was already shown; the same record only counts once
  const sig = `${r.ts}|${r.session}|${r.agent ?? ""}|${r.event}|${r.id ?? ""}`;
  if (world.seen.has(sig)) return;
  world.seen.add(sig);
  if (world.seen.size > 5000) world.seen.delete(world.seen.values().next().value);
  const { tank, bot } = botFor(world, r);
  tank.last = bot.last = r.ts;
  if (r.project) tank.project = r.project;
  if (r.event !== "SessionEnd") { tank.endedAt = null; tank.closed = false; }
  const wake = () => { bot.state = bot.state === "stuck" ? "stuck" : "working"; bot.doneAt = null; bot.idleAt = null; bot.target = null; };

  switch (r.event) {
    case "UserPromptSubmit": wake(); look(bot, "hop", "exclaim"); break;
    case "PreToolUse": {
      wake();
      if (r.id) bot.open.set(r.id, r.ts);
      look(bot, ...(Object.hasOwn(TOOL_LOOK, r.tool) ? TOOL_LOOK[r.tool] : ["pace", "none"]));
      if (r.tool === "Agent") { message(world, tank, bot.name, r.to || "agent", r.text, r.ts); say(bot, r.text || "", r.ts); }
      if (r.tool === "SendMessage") {
        const dest = resolve(tank, r.to), far = dest ? null : findAcross(world, tank, r.to);
        bot.target = dest?.key ?? null;
        if (far || (!dest && r.kind && r.kind !== "agent")) {
          // one session reaching another (or someone we cannot see): takes the elevator or the ladder, sends the mailman, or phones
          const style = STYLES.includes(r.style) ? r.style : STYLES[Math.abs(Math.floor(r.ts / 1000)) % STYLES.length];
          world.visits.push({ ts: r.ts, style, text: r.text || "", from: bot.key, fromSession: tank.session, fromName: `${tank.project}/${bot.name}`, fromRole: bot.role, fromMain: bot.main,
            to: far?.bot?.key ?? null, toSession: far?.tank.session ?? null });
          if (world.visits.length > 20) world.visits.shift();
          message(world, tank, `${tank.project}/${bot.name}`, far ? `${far.tank.project}/${far.bot?.name ?? "main"}` : r.to, r.text, r.ts);
        } else message(world, tank, bot.name, dest?.name ?? r.to ?? "someone", r.text, r.ts);
        say(bot, r.text || "…", r.ts);
      }
      break;
    }
    case "PostToolUse": wake(); bot.open.delete(r.id); bot.fails = 0; break;
    case "PostToolUseFailure": wake(); bot.open.delete(r.id); bot.fails++; look(bot, "shake", "sweat"); break;
    case "PermissionRequest": case "Notification":
      bot.state = "waiting"; look(bot, "stay", "question"); say(bot, "needs you", r.ts); break;
    case "TaskCreated": wake(); bot.effect = "idea"; if (r.text) say(bot, r.text, r.ts); break;
    case "TaskCompleted": wake(); bot.effect = "confetti"; if (r.text) say(bot, r.text, r.ts); break;
    case "PreCompact": wake(); bot.effect = "glitch"; break;
    case "Stop": case "TeammateIdle":
      bot.state = "idle"; bot.idleAt = r.ts; bot.open.clear(); bot.fails = 0; bot.say = ""; look(bot, "sit", "none"); break;
    case "SubagentStart": wake(); look(bot, "hop", "stars"); break;
    case "SubagentStop": {
      bot.state = "done"; bot.doneAt = r.ts; bot.open.clear(); look(bot, "dance", "confetti");
      const boss = tank.bots.get(`${r.session}:main`);
      if (r.text) { message(world, tank, bot.name, boss?.name ?? "main", r.text, r.ts); say(bot, r.text, r.ts); }
      break;
    }
    case "SessionEnd":
      tank.endedAt = r.ts; tank.closed = true;
      for (const b of tank.bots.values()) { b.state = "done"; b.doneAt ??= r.ts; b.open.clear(); look(b, "sit", "none"); }
      break;
    default: break; // unknown or future events only count as a sign of life
  }
  if (bot.state === "waiting" && !["PermissionRequest", "Notification"].includes(r.event)) bot.state = "working";
  settle(bot, r.ts);
}

export function tick(world, now) {
  for (const [id, tank] of world.tanks) {
    // quiet for 15 minutes: shown dimmed but kept, since the session may only be waiting for its human.
    // gone 60 s after a real SessionEnd, or after an hour of silence (a session that died without saying so).
    if (!tank.endedAt && now - tank.last > 15 * MIN) tank.endedAt = now;
    if (tank.endedAt && (tank.closed ? now - tank.endedAt > 60 * S : now - tank.last > 60 * MIN)) { world.tanks.delete(id); continue; }
    for (const [key, bot] of tank.bots) {
      // the main bot stays as long as its tank does
      settle(bot, now);
      if (bot.state === "done" && !bot.main && now - bot.doneAt > 20 * S) tank.bots.delete(key);
    }
  }
}
