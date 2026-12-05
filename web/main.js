// Wires the event stream to the world model and draws every tank.
import { createWorld, apply, tick } from "./world.js";
import { lookFor } from "./look.js";
import { use, makeSprite, moveSprite, drawBot, drawParts, drawScene, drawLink, drawBubble, drawLabel, burst } from "./bot.js";
import { demoEvents, DEMO_MS } from "./demo.js";

const RATIO = 0.3; // tank height / width
const world = createWorld();
const views = new Map(); // session -> { el, title, count, ctx, sprites, parts }
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const params = new URLSearchParams(location.search);
const demo = params.has("demo") || !["127.0.0.1", "localhost"].includes(location.hostname);
let frame = 0;

function viewFor(tank) {
  let v = views.get(tank.session);
  if (v) return v;
  const box = el("section", "tank"), h = el("h2"), title = el("span"), count = el("span", "n"), canvas = el("canvas");
  canvas.setAttribute("role", "img");
  h.append(title, count); box.append(h, canvas); $("tanks").append(box);
  views.set(tank.session, v = { el: box, title, count, canvas, ctx: canvas.getContext("2d"), sprites: new Map(), parts: [] });
  return v;
}

function drawTank(tank, now, wall) {
  const v = viewFor(tank), bots = [...tank.bots.values()], n = bots.length;
  // more than 8 bots: the tank gets wider in units, so everything is drawn smaller
  // draw at the canvas's real size on screen so text stays sharp
  const dpr = window.devicePixelRatio || 1, CW = Math.max(300, Math.round(v.canvas.clientWidth * dpr)), CH = Math.round(CW * RATIO);
  if (v.canvas.width !== CW) { v.canvas.width = CW; v.canvas.height = CH; }
  const W = Math.max(160, 44 + n * 16), U = CW / W, H = CH / U, FLOOR = H - 28 * dpr / U;
  v.title.textContent = tank.project;
  v.count.textContent = `${n} agent${n === 1 ? "" : "s"}`;
  v.el.classList.toggle("ended", !!tank.endedAt);
  v.canvas.setAttribute("aria-label", `${tank.project}: ` + bots.map(b => `${b.name} ${b.state}`).join(", "));
  use(v.ctx, U, dpr);
  drawScene(W, H, FLOOR, now, bots.some(b => b.action === "rack"), !!tank.endedAt);

  const zone = W - 44, drawn = [];
  bots.forEach((bot, i) => {
    const look = lookFor(bot.role, bot.key, bot.main), home = 4 + (i + 0.5) * (zone / n) - 6;
    let sp = v.sprites.get(bot.key);
    if (!sp) {
      // a new agent pops out next to whoever is already there
      const from = v.sprites.get(`${tank.session}:main`);
      const fresh = from && wall - bot.born < 3000; // older bots (replay, reload) just stand where they belong
      v.sprites.set(bot.key, sp = makeSprite(fresh ? from.x + 8 : home, look.color));
      if (fresh) burst(v.parts, sp.x, FLOOR);
    }
    let action = bot.action, line = "";
    if (bot.state === "idle" && action === "sit") {
      // idle personality: made-up behaviour and lines, shown dimmer than anything real
      if (wall > (sp.idleUntil ?? 0)) {
        sp.idleAction = look.idle[Math.floor(Math.random() * look.idle.length)];
        sp.idleUntil = wall + 6000 + Math.random() * 6000;
        sp.line = Math.random() < 0.3 ? look.lines[Math.floor(Math.random() * look.lines.length)] : "";
        sp.lineUntil = wall + 4000;
      }
      action = sp.idleAction;
      if (wall < sp.lineUntil) line = sp.line;
    }
    const dest = bot.target && v.sprites.get(bot.target);
    moveSprite(sp, action, home, W, look.speed, now, dest ? dest.x + (sp.x < dest.x ? -15 : 15) : undefined);
    const fading = bot.state === "done" && !bot.main ? Math.max(0.15, 1 - (wall - bot.doneAt) / 20000) : 1;
    const gaze = [dest ? Math.sign(dest.x - sp.x) : Math.sign(Math.round(sp.vx * 3)), bot.effect === "laptop" ? 1 : 0];
    const [bx, by] = drawBot(sp, look, now, { action, effect: bot.effect, frame, floor: FLOOR, parts: v.parts, alpha: fading, wave: bot.state === "waiting", gaze });
    drawn.push({ bot, sp, look, bx, by, dest, line });
  });
  for (const key of v.sprites.keys()) if (!tank.bots.has(key)) v.sprites.delete(key);
  drawParts(v.parts);

  for (const d of drawn) {
    const { bot, sp, look } = d;
    drawLabel(bot.name, sp.x, FLOOR, bot.state === "waiting" ? "#ffd166" : bot.state === "stuck" ? "#ff7b72" : "#8b949e");
    if (d.dest && wall - bot.sayAt < 4000) drawLink(sp.x + 6, d.by + 2, d.dest.x + 6, FLOOR - 10, now);
  }
  // bubbles last so they sit on top; the newest one on top of all
  drawn.sort((a, b) => a.bot.sayAt - b.bot.sayAt);
  for (const d of drawn) {
    const { bot, look } = d;
    const real = bot.say && (bot.state === "waiting" || bot.state === "stuck" || wall - bot.sayAt < 7000);
    if (real) drawBubble(bot.say, d.bx, d.by, look.color, false, CW);
    else if (d.line) drawBubble(d.line, d.bx, d.by, look.color, true, CW);
  }
}

let shownMessages = "";
function drawMessages() {
  const m = world.messages, sig = `${m.length}:${m.at(-1)?.ts}`;
  if (sig === shownMessages) return;
  shownMessages = sig;
  const log = $("log"), stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
  log.replaceChildren(...(m.length ? m.map(x => {
    const li = el("li"), t = new Date(x.ts);
    li.append(el("time", "", t.toTimeString().slice(0, 5)), " ");
    if (world.tanks.size > 1) li.append(el("span", "where", `[${world.tanks.get(x.session)?.project ?? "…"}]`), " ");
    li.append(el("span", "who", `${x.from} → ${x.to}`), " ", `"${x.text}"`);
    return li;
  }) : [el("li", "none", "nobody has said anything yet.")]));
  if (stick) log.scrollTop = log.scrollHeight;
}

function render(now) {
  frame++;
  const wall = Date.now();
  for (const tank of world.tanks.values()) drawTank(tank, now, wall);
  for (const [session, v] of views) if (!world.tanks.has(session)) { v.el.remove(); views.delete(session); }
  const agents = [...world.tanks.values()].reduce((n, t) => n + t.bots.size, 0);
  $("count").textContent = `${world.tanks.size} session${world.tanks.size === 1 ? "" : "s"} · ${agents} agent${agents === 1 ? "" : "s"}`;
  $("empty").hidden = world.tanks.size > 0;
  drawMessages();
  requestAnimationFrame(render);
}

function runDemo() {
  $("banner").hidden = false;
  $("mode").textContent = "demo";
  $("foot").textContent = "Demo: these agents are scripted. Nothing is loaded from or sent anywhere.";
  // ?t=45 starts the loop as if 45 seconds of it had already happened
  let skip = Math.max(0, Math.min(DEMO_MS / 1000 - 1, Number(params.get("t")) || 0)) * 1000, loop = 0;
  const play = () => {
    const t0 = Date.now() - skip;
    for (const r of demoEvents(t0, loop)) {
      if (r.ts <= Date.now()) apply(world, r);
      else setTimeout(() => apply(world, { ...r, ts: Date.now() }), r.ts - Date.now());
    }
    setTimeout(play, DEMO_MS - skip);
    skip = 0; loop++;
  };
  play();
}

function runLive() {
  const source = new EventSource("events");
  source.onopen = () => { $("mode").textContent = "live"; };
  source.onerror = () => { $("mode").textContent = "viewer stopped. run /agentarium again"; };
  source.onmessage = e => { try { apply(world, JSON.parse(e.data)); } catch {} };
}

if (demo) runDemo(); else runLive();
setInterval(() => tick(world, Date.now()), 1000);
requestAnimationFrame(render);
