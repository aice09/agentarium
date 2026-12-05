// Wires the event stream to the world model and draws every tank.
import { createWorld, apply, tick } from "./world.js";
import { lookFor } from "./look.js";
import { use, makeSprite, moveSprite, drawBot, drawParts, drawScene, drawDesk, drawLink, drawBubble, drawLabel, burst, studio, STATION } from "./bot.js";
import { demoEvents, DEMO_MS } from "./demo.js";

const RATIO = 0.27; // tank height / width
const world = createWorld();
const views = new Map(); // session -> { el, title, count, ctx, sprites, parts }
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const params = new URLSearchParams(location.search);
const demo = params.has("demo") || !["127.0.0.1", "localhost"].includes(location.hostname);
const MAILMAN = { color: "#4f7fe0", eyes: "pupil", mouth: "10010110", size: 1 };
const pose = ["coffee", "snack", "couch", "tv", "plant", "desk"].find(s => s === params.get("spot"));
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
  // more bots: the studio gets wider in units, so everything is drawn smaller
  // draw at the canvas's real size on screen so text stays sharp
  const dpr = window.devicePixelRatio || 1, CW = Math.max(300, Math.round(v.canvas.clientWidth * dpr)), CH = Math.round(CW * RATIO);
  if (v.canvas.width !== CW) { v.canvas.width = CW; v.canvas.height = CH; }
  const W = Math.max(190, 118 + n * STATION), U = CW / W, H = CH / U, FLOOR = H - 28 * dpr / U;
  v.title.textContent = tank.project;
  v.count.textContent = `${n} agent${n === 1 ? "" : "s"}`;
  v.el.classList.toggle("ended", !!tank.endedAt);
  v.canvas.setAttribute("aria-label", `${tank.project}: ` + bots.map(b => `${b.name} ${b.state}`).join(", "));
  use(v.ctx, U, dpr);
  const S = studio(W), spread = Math.max(STATION, (S.counter - 4 - S.desks) / n);
  drawScene(W, H, FLOOR, now, bots.some(b => b.action === "rack"), !!tank.endedAt, wall - (v.tvAt ?? 0) < 500);
  const looks = bots.map(bot => lookFor(bot.role, bot.key, bot.main)), homes = bots.map((_, i) => S.desks + i * spread);
  bots.forEach((bot, i) => drawDesk(homes[i] + 12 * looks[i].size + 1, FLOOR, looks[i].tool, bot.state === "working" || bot.state === "stuck", now));

  const drawn = [];
  bots.forEach((bot, i) => {
    const look = looks[i], home = homes[i];
    let sp = v.sprites.get(bot.key);
    if (!sp) {
      // a new agent pops out next to whoever is already there
      const from = v.sprites.get(`${tank.session}:main`);
      const fresh = from && wall - bot.born < 3000; // older bots (replay, reload) just stand where they belong
      v.sprites.set(bot.key, sp = makeSprite(fresh ? from.x + 8 : home, look.color));
      if (fresh) burst(v.parts, sp.x, FLOOR);
    }
    let action = bot.action, line = "", prop = null, raise = 0, goto;
    if (bot.state === "idle") {
      // on a break: the bot wanders to its favourite corner of the studio. made up, like the dim lines.
      if (wall > (sp.idleUntil ?? 0)) {
        sp.spot = Math.random() < 0.5 ? look.idle[0] : look.idle[Math.floor(Math.random() * look.idle.length)];
        sp.idleUntil = wall + 12000 + Math.random() * 10000;
        sp.line = Math.random() < 0.3 ? look.lines[Math.floor(Math.random() * look.lines.length)] : "";
        sp.lineUntil = wall + 4000;
      }
      const napping = bot.action === "nap", spot = napping ? "couch" : pose ?? sp.spot;
      const at = spot === "desk" ? home : (spot === "tv" ? S.couch : S[spot]) + (spot === "couch" || spot === "tv" ? (i % 2) * 8 : (i % 3) * 2);
      if (pose) sp.x = at; // ?spot=couch puts idle bots straight there, for screenshots
      if (Math.abs(sp.x - at) > 3) { action = "follow"; goto = at; }
      else if (spot === "couch" || spot === "tv") { action = napping ? "nap" : "sit"; raise = 3; if (!napping) v.tvAt = wall; }
      else if (spot === "desk") action = "sit";
      else { action = "stay"; prop = { coffee: "cup", snack: "snack", plant: "can" }[spot]; }
      if (wall < sp.lineUntil) line = sp.line;
    } else sp.idleUntil = 0;
    // reaching another session: on the phone, holding a letter, or gone over there in person
    const out = world.visits.findLast(x => x.from === bot.key && wall - x.ts < 11000), inc = world.visits.findLast(x => x.to === bot.key && x.style === "call" && wall - x.ts < 9000);
    sp.free = false;
    if (inc || out?.style === "call") { prop = "phone"; action = "stay"; }
    else if (out?.style === "mail" && wall - out.ts < 4000) prop = "mail";
    else if (out?.style === "visit" && out.toSession) { sp.free = true; action = "follow"; goto = -18; }
    const dest = bot.target && v.sprites.get(bot.target);
    moveSprite(sp, action, home, W, look.speed, now, goto ?? (dest ? dest.x + (sp.x < dest.x ? -15 : 15) : undefined));
    const fading = bot.state === "done" && !bot.main ? Math.max(0.15, 1 - (wall - bot.doneAt) / 20000) : 1;
    const gaze = [dest ? Math.sign(dest.x - sp.x) : Math.sign(Math.round(sp.vx * 3)), bot.effect === "laptop" ? 1 : 0];
    const [bx, by] = drawBot(sp, look, now, { action, effect: bot.effect, frame, floor: FLOOR, parts: v.parts, alpha: fading, wave: bot.state === "waiting", gaze, prop, raise });
    drawn.push({ bot, sp, look, bx, by, dest, line });
  });
  for (const key of v.sprites.keys()) if (!tank.bots.has(key)) v.sprites.delete(key);

  // callers at the door: a visitor from another session, or the mailman with a letter
  v.callers ??= new Map();
  for (const x of world.visits) {
    const age = wall - x.ts, here = x.toSession ? x.toSession === tank.session : x.fromSession === tank.session;
    if (x.style === "call" || !here || age > 12000 || (x.style === "visit" && !x.toSession)) continue;
    const whom = v.sprites.get(x.toSession ? x.to : x.from), mail = x.style === "mail";
    const look = mail ? MAILMAN : lookFor(x.fromRole, x.from, x.fromMain);
    const there = whom ? whom.x - 15 : 30, leaving = age > 8500;
    let sp = v.callers.get(x.ts);
    // seen late (page just opened): already standing there instead of walking in
    if (!sp) { v.callers.set(x.ts, sp = makeSprite(age > 2500 ? there : -16, look.color)); sp.free = true; }
    moveSprite(sp, "follow", there, W, 1.3, now, leaving ? -18 : there);
    const arrived = Math.abs(sp.x - there) < 4 && !leaving;
    const [bx, by] = drawBot(sp, look, now, { action: "follow", effect: "none", frame, floor: FLOOR, parts: v.parts, alpha: 1, gaze: [leaving ? -1 : 1, 0], cap: mail, prop: mail && (x.toSession ? !leaving : leaving) ? "mail" : null });
    drawn.push({ bot: { name: mail ? "mailman" : x.fromName, state: "", say: arrived && x.toSession ? x.text : "", sayAt: wall, key: "" }, sp, look, bx, by });
  }
  for (const [ts, ] of v.callers) if (wall - ts > 12000) v.callers.delete(ts);
  drawParts(v.parts);

  for (const d of drawn) {
    const { bot, sp, look } = d;
    drawLabel(bot.name, sp.x, FLOOR, bot.state === "waiting" ? "#ffd166" : bot.state === "stuck" ? "#ff7b72" : "#8b949e", spread - 1);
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
