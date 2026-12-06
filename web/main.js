// Wires the event stream to the world model and draws the office: one team per session.
import { createWorld, apply, tick } from "./world.js";
import { lookFor } from "./look.js";
import { use, makeSprite, moveSprite, drawBot, drawParts, drawScene, drawDesk, drawLink, drawBubble, drawLabel, burst, studio, STATION } from "./bot.js";
import { drawOffice } from "./office.js";
import { generate, defaultFloors, floorLabel } from "./world/building.js";
import { furnish } from "./world/furnish.js";
import { createSectionView } from "./render/section.js";
import { createStaff, tickStaff } from "./world/staff.js";
import { position } from "./world/crowd.js";
import { openSetup } from "./ui/setup.js";
import { demoEvents, DEMO_MS } from "./demo.js";

const RATIO = 0.23; // floor height / width
const world = createWorld();
const views = new Map(); // session -> { el, title, count, canvas, ctx, sprites, callers, parts }
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const params = new URLSearchParams(location.search);
const demo = params.has("demo") || !["127.0.0.1", "localhost"].includes(location.hostname);
const MAILMAN = { color: "#4f7fe0", eyes: "pupil", mouth: "10010110", size: 1 };
const pose = ["coffee", "snack", "couch", "tv", "plant", "desk"].find(s => s === params.get("spot"));
const CLIMB = 60; // units a bot climbs to be off the floor
let frame = 0;

// the office is the default; "classic" is the earlier robot side view. the choice is remembered
const VIEWS = ["office", "classic", "building"];
const saved = { get: () => { try { return localStorage.getItem("agentarium.view2"); } catch { return null; } }, set: v => { try { localStorage.setItem("agentarium.view2", v); } catch {} } };
let view = VIEWS.find(v => v === params.get("view")) ?? VIEWS.find(v => v === saved.get()) ?? "office";
$("view").value = view;
document.body.dataset.view = view;
$("view").onchange = e => { view = e.target.value; document.body.dataset.view = view; saved.set(view); };
// the office is one canvas that fills the page; it can go full screen like a game
const stage = { canvas: $("stage"), ctx: $("stage").getContext("2d") };
const full = () => (document.fullscreenElement ? document.exitFullscreen() : $("game").requestFullscreen?.());
const chat = () => $("chat").setAttribute("aria-pressed", String(!document.body.classList.toggle("nochat")));
// the building view (redesign milestones 1-2): ?floors=1,3 means one basement and three floors above ground, unless the
// user has set up and saved their own building. Simulated staff walk it until real agents move in (milestone 6)
const [under, above] = (params.get("floors") ?? "1,3").split(",").map(n => Math.max(0, Math.min(12, Math.floor(Number(n)) || 0)));
// the write key from the address bar (ADR 0005): kept in memory only, and taken out of the address so it is not shared by accident
const token = location.hash.match(/[#&]t=([\w-]+)/)?.[1] ?? null;
if (token) history.replaceState(null, "", location.pathname + location.search);
const section = createSectionView($("iso"));
let building, furniture, staff, saved_ = null, lastStep = 0;
function loadBuilding(config) {
  building = generate(config ?? { name: "Agentarium HQ", floors: defaultFloors(under, Math.max(1, above)) });
  saved_ = config; // only once it built
  furniture = new Map(building.floors.map(f => [f.id, furnish(f)]));
  staff = createStaff(building, furniture, Math.min(40, building.floors.length * 4));
  const keep = $("floor").value || params.get("floor");
  $("floor").replaceChildren(el("option", "", "whole building"), ...[...building.floors].reverse().map(f => { const o = el("option", "", `${floorLabel(f)} · ${f.name}`); o.value = f.id; return o; }));
  $("floor").firstChild.value = "";
  $("floor").value = building.floors.find(f => f.id === keep)?.id ?? "";
  $("edit").textContent = config ? "edit building" : "set up building";
}
const peopleNow = () => staff.people.map((p, i) => { const pos = position(staff.crowd.walkers.get(p.id)); return pos && { ...pos, id: p.id, label: `staff ${i + 1}`, kind: p.kind, simulated: true, color: p.color }; }).filter(Boolean);
async function saveBuilding(config) {
  if (!demo) {
    if (!token) return "To save, open the address /agentarium printed (it carries the key that lets this page save).";
    const r = await fetch("api/building", { method: "PUT", headers: { "content-type": "application/json", "x-agentarium-token": token }, body: JSON.stringify(config) }).catch(() => null);
    if (!r) return "The viewer is not running. Run /agentarium again.";
    if (!r.ok) { const j = await r.json().catch(() => ({})); return (j.errors ?? [j.error ?? `error ${r.status}`]).join("; "); }
  }
  loadBuilding(config); // in the demo the change lives in this tab only
  return null;
}
loadBuilding(null);
$("edit").onclick = () => openSetup({ config: saved_, building, people: peopleNow(), save: saveBuilding });
// ?setup opens the wizard (or the editor, once a building is saved) right away
(demo || params.has("floors") ? Promise.resolve() : fetch("api/building").then(r => (r.ok ? r.json() : null)).then(c => c && loadBuilding(c)).catch(() => {}))
  .then(() => params.has("setup") && $("edit").click());
$("full").onclick = full; $("chat").onclick = chat;
addEventListener("keydown", e => { if (["SELECT", "INPUT", "TEXTAREA"].includes(e.target.tagName) || e.target.closest?.("dialog") || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === "f") full(); if (e.key === "c") chat(); });

function viewFor(tank) {
  let v = views.get(tank.session);
  if (v) return v;
  const box = el("section", "tank"), h = el("h2"), title = el("span"), count = el("span", "n"), canvas = el("canvas");
  canvas.setAttribute("role", "img");
  h.append(title, count); box.append(h, canvas); $("tanks").append(box);
  views.set(tank.session, v = { el: box, title, count, canvas, ctx: canvas.getContext("2d"), sprites: new Map(), callers: new Map(), parts: [] });
  return v;
}

// ride the ladder: step toward being off the floor (on) or back down (off). returns how far up or down the bot is.
function climb(sp, on, dir) {
  if (on) sp.climbDir = dir;
  sp.climb = Math.max(0, Math.min(CLIMB, (sp.climb ?? 0) + (on ? 0.9 : -0.9)));
  return sp.climb * (sp.climbDir ?? 1);
}

function drawTank(tank, floor, floors, now, wall) {
  const v = viewFor(tank), bots = [...tank.bots.values()], n = bots.length;
  // draw at the canvas's real size on screen so text stays sharp
  const dpr = window.devicePixelRatio || 1, CW = Math.max(300, Math.round(v.canvas.clientWidth * dpr)), CH = Math.round(CW * RATIO);
  if (v.canvas.width !== CW || v.canvas.height !== CH) { v.canvas.width = CW; v.canvas.height = CH; }
  // more bots: the studio gets wider in units, so everything is drawn smaller
  const W = Math.max(200, 128 + n * STATION), U = CW / W, H = CH / U, FLOOR = H - 28 * dpr / U;
  v.title.textContent = `${floor + 1}F · ${tank.project}`;
  v.count.textContent = `${n} agent${n === 1 ? "" : "s"}`;
  v.el.classList.toggle("ended", !!tank.endedAt);
  v.canvas.setAttribute("aria-label", `floor ${floor + 1}, ${tank.project}: ` + bots.map(b => `${b.name} ${b.state}`).join(", "));
  use(v.ctx, U, dpr);
  const S = studio(W), spread = Math.max(STATION, (S.counter - 4 - S.desks) / n);
  const busy = bots.some(b => b.action === "rack"), tvOn = wall - (v.tvAt ?? 0) < 500, liftOpen = wall - (v.liftAt ?? 0) < 700;
  drawScene(W, H, FLOOR, now, busy, !!tank.endedAt, tvOn, liftOpen);
  const looks = bots.map(bot => lookFor(bot.role, bot.key, bot.main)), homes = bots.map((_, i) => S.desks + i * spread);
  bots.forEach((bot, i) => {
    const on = bot.state === "working" || bot.state === "stuck";
    drawDesk(homes[i] + 12 * looks[i].size + 1, FLOOR, looks[i].tool, on, now);
  });
  const floorOf = session => floors.indexOf(session);
  // draws one bot in the current view and returns where its bubble hangs
  const paint = (sp, look, o) => drawBot(sp, look, now, { ...o, floor: FLOOR });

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
    let action = bot.action, line = "", prop = null, raise = 0, goto, lane = "high", hidden = false;
    if (bot.state === "idle") {
      // on a break: the bot wanders to its favourite corner of the studio. made up, like the dim lines.
      if (wall > (sp.idleUntil ?? 0)) {
        sp.spot = Math.random() < 0.5 ? look.idle[0] : look.idle[Math.floor(Math.random() * look.idle.length)];
        sp.idleUntil = wall + 12000 + Math.random() * 10000;
        sp.line = Math.random() < 0.3 ? look.lines[Math.floor(Math.random() * look.lines.length)] : "";
        sp.lineUntil = wall + 4000;
      }
      const napping = bot.action === "nap", spot = napping ? "couch" : pose ?? sp.spot, soft = spot === "couch" || spot === "tv";
      const at = spot === "desk" ? home : (spot === "tv" ? S.couch : S[spot]) + (soft ? (i % 2) * 8 : (i % 3) * 2);
      if (pose) sp.x = at; // ?spot=couch puts idle bots straight there, for screenshots
      if (Math.abs(sp.x - at) > 3) { action = "follow"; goto = at; }
      else if (soft) { action = napping ? "nap" : "sit"; raise = 3; lane = "low"; if (!napping) v.tvAt = wall; }
      else if (spot === "desk") action = "sit";
      else { action = "stay"; prop = { coffee: "cup", snack: "snack", plant: "can" }[spot]; if (spot === "plant") lane = "low"; }
      if (wall < sp.lineUntil) line = sp.line;
    } else sp.idleUntil = 0;

    // reaching another floor: on the phone, holding a letter, or on the way there by elevator or ladder
    const out = world.visits.findLast(x => x.from === bot.key && wall - x.ts < 11000);
    const ringing = world.visits.findLast(x => x.to === bot.key && x.style === "call" && wall - x.ts < 9000);
    sp.free = false;
    if (ringing || out?.style === "call") { prop = "phone"; action = "stay"; }
    else if (out?.style === "mail" && wall - out.ts < 4000) prop = "mail";
    else if (out?.style === "elevator" && out.toSession) {
      sp.free = true; action = "follow"; goto = S.lift;
      if (Math.abs(sp.x - S.lift) < 4) { hidden = true; v.liftAt = wall; } // inside the elevator
    }
    const up = out && floorOf(out.toSession) > floor ? 1 : -1;
    const onLadder = out?.style === "ladder" && !!out.toSession;
    if (onLadder || sp.climb > 0) {
      sp.free = true; action = "follow"; goto = S.ladder;
      raise = climb(sp, onLadder && Math.abs(sp.x - S.ladder) < 4, up);
    }
    if (action === "follow" && goto != null && Math.abs(sp.x - goto) > 3) lane = "mid";
    if (bot.action === "rack") lane = "high";

    const dest = bot.target && v.sprites.get(bot.target);
    moveSprite(sp, action, home, W, look.speed, now, goto ?? (dest ? dest.x + (sp.x < dest.x ? -15 : 15) : undefined));
    const fading = bot.state === "done" && !bot.main ? Math.max(0.15, 1 - (wall - bot.doneAt) / 20000) : 1;
    const gaze = [dest ? Math.sign(dest.x - sp.x) : Math.sign(Math.round(sp.vx * 3)), bot.effect === "laptop" ? 1 : 0];
    const [bx, by] = paint(sp, look, { action, effect: bot.effect, frame, parts: v.parts, alpha: hidden ? 0 : fading, wave: bot.state === "waiting", gaze, prop, raise }, lane);
    drawn.push({ bot, sp, look, bx, by, dest, line, away: hidden || Math.abs(raise) > 20 });
  });
  for (const key of v.sprites.keys()) if (!tank.bots.has(key)) v.sprites.delete(key);

  // callers from other floors: a visitor stepping out of the elevator or off the ladder, or the mailman
  for (const x of world.visits) {
    const age = wall - x.ts, here = x.toSession ? x.toSession === tank.session : x.fromSession === tank.session && x.style !== "call";
    if (x.style === "call" || !here || age > 13000 || (!x.toSession && x.style !== "mail")) continue;
    if (age < 2500 && x.toSession) continue; // still on the way
    const whom = v.sprites.get(x.toSession ? x.to : x.from), mail = x.style === "mail", ladder = x.style === "ladder";
    const look = mail ? MAILMAN : lookFor(x.fromRole, x.from, x.fromMain);
    const door = ladder ? S.ladder : S.lift, there = whom ? whom.x - 15 : 40, leaving = age > 9000;
    const cameFrom = floorOf(x.fromSession) > floor ? 1 : -1;
    let sp = v.callers.get(x.ts);
    if (!sp) {
      // seen late (page just opened): already standing there instead of walking in
      v.callers.set(x.ts, sp = makeSprite(age > 5500 ? there : door, look.color));
      sp.free = true;
      if (ladder && age <= 5500) { sp.climb = CLIMB; sp.climbDir = cameFrom; }
    }
    const atDoor = Math.abs(sp.x - door) < 4;
    const raise = ladder ? climb(sp, leaving && atDoor, cameFrom) : 0;
    const landed = !ladder || sp.climb === 0;
    moveSprite(sp, "follow", there, W, 1.3, now, leaving || !landed ? door : there);
    if (!ladder && atDoor) v.liftAt = wall;
    const arrived = Math.abs(sp.x - there) < 4 && !leaving, gone = leaving && atDoor && !ladder;
    const [bx, by] = paint(sp, look, { action: "follow", effect: "none", frame, parts: v.parts, alpha: gone ? 0 : 1, gaze: [leaving ? Math.sign(door - sp.x) : 1, 0], cap: mail, raise,
      prop: mail && (x.toSession ? !leaving : leaving) ? "mail" : null }, arrived ? "high" : "mid");
    drawn.push({ bot: { name: mail ? "mailman" : x.fromName, state: "", say: arrived && x.toSession ? x.text : "", sayAt: wall, key: "" }, sp, look, bx, by, away: gone || Math.abs(raise) > 20 });
  }
  for (const ts of v.callers.keys()) if (wall - ts > 13000) v.callers.delete(ts);
  drawParts(v.parts);

  for (const d of drawn) {
    const { bot, sp } = d;
    if (d.away) continue;
    drawLabel(bot.name, sp.x, FLOOR, bot.state === "waiting" ? "#ffd166" : bot.state === "stuck" ? "#ff7b72" : "#8b949e", spread - 1);
    if (d.dest && wall - bot.sayAt < 4000) drawLink(sp.x + 6, d.by + 2, d.dest.x + 6, FLOOR - 10, now);
  }
  // bubbles last so they sit on top; the newest one on top of all
  drawn.sort((a, b) => a.bot.sayAt - b.bot.sayAt);
  for (const d of drawn) {
    const { bot, look } = d;
    if (d.away) continue;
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
  requestAnimationFrame(render); // first, so one bad frame does not stop the page
  frame++;
  const wall = Date.now(), floors = [...world.tanks.keys()];
  if (view !== "building") lastStep = 0;
  if (view === "building") {
    tickStaff(staff, Math.min(100, now - (lastStep || now))); lastStep = now;
    section.draw(building, furniture, $("floor").value, peopleNow(), now);
  } else if (view === "classic") floors.forEach((session, i) => drawTank(world.tanks.get(session), i, floors, now, wall));
  else {
    drawOffice(stage, world, now, wall);
    const label = [...world.tanks.values()].map(t => `${t.project}: ` + [...t.bots.values()].map(b => `${b.name} ${b.state}`).join(", ")).join("; ") || "an empty office";
    if (label !== stage.label) stage.canvas.setAttribute("aria-label", stage.label = label);
  }
  for (const [session, v] of views) if (!world.tanks.has(session)) { v.el.remove(); views.delete(session); }
  const agents = [...world.tanks.values()].reduce((n, t) => n + t.bots.size, 0);
  $("count").textContent = `${floors.length} team${floors.length === 1 ? "" : "s"} · ${agents} agent${agents === 1 ? "" : "s"}`;
  $("empty").hidden = floors.length > 0;
  drawMessages();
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
