// The office view: one open-plan startup office that fills the page. Every session is a team with its own
// group of desks; teams on the same project sit next to each other. Agents are small pixel people who walk
// along the aisles at a steady pace and stop exactly where they are going, so nothing sways or jitters.
import { lookFor, hash } from "./look.js";

const X0 = 88, Y0 = 40, POD_W = 166, POD_H = 100, SEATS = 8; // team areas start right of the lounge, under the back wall
const SPOT = {
  coffee: { x: 30, y: 128 }, snack: { x: 47, y: 128 }, water: { x: 66, y: 126 }, plant: { x: 60, y: 46 },
  couch: { x: 19, y: 75 }, tv: { x: 33, y: 75 },
};
const MAILMAN = { color: "#3f6fd8", skin: "#e8b48a", hair: "#2a2320", style: 5, cap: "#2c55b8" };
const TECH = { color: "#d97f30", skin: "#c98d62", hair: "#2a2320", style: 5, cap: "#f2c14e" };
const KIT = { laptop: "#aab4c4", desktop: "#3b4456", dual: "#3b4456", scanner: "#ff6b6b", globe: "#3b82f6", whiteboard: "#e8eef5", notebook: "#ffd166", bigscreen: "#5ec8c0" };
const PANTS = "#2d3447", OUTLINE = "#1b2030";

let ctx, U, K, L;
const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.max(1, Math.round(w * U)), Math.max(1, Math.round(h * U))); };
const near = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

// Where everything is for a given list of teams ({ session, project }) and screen shape. Pure, so it is tested without a page.
export function plan(tanks, aspect = 16 / 9) {
  const projects = [...new Set(tanks.map(t => t.project))], order = projects.flatMap(p => tanks.filter(t => t.project === p));
  let cols = 1, rows = 2, best = 0;
  for (let c = 1; c <= Math.max(1, order.length); c++) {
    const r = Math.max(2, Math.ceil(order.length / c)), u = Math.min(aspect / (X0 + c * POD_W + 104), 1 / (Y0 + r * POD_H + 8));
    if (u > best) { best = u; cols = c; rows = r; }
  }
  const RX = X0 + cols * POD_W, pods = new Map();
  order.forEach((t, i) => pods.set(t.session, { x: X0 + (i % cols) * POD_W, y: Y0 + Math.floor(i / cols) * POD_H, nth: order.slice(0, i).filter(o => o.project === t.project).length + 1, of: order.filter(o => o.project === t.project).length }));
  return {
    WW: RX + 104, WH: Y0 + rows * POD_H + 8, RX, pods,
    X: Array.from({ length: cols + 1 }, (_, c) => (c ? X0 - 7 + c * POD_W : 78)), // corridors between the team areas
    A: [40, ...Array.from({ length: rows }, (_, r) => [Y0 + r * POD_H + 48, Y0 + r * POD_H + 89]).flat()], // aisles under each row of seats
    spot: { ...SPOT, lift: { x: RX - 20, y: 40 }, board: { x: RX - 56, y: 40 } },
    consoles: [0, 1, 2].map(k => seatAt(RX + 12 + k * 29, 92)),             // the server room's own desks
    meet: [0, 1, 2].map(k => [{ x: RX + 38 + k * 16, y: 182 }, { x: RX + 38 + k * 16, y: 210 }]), // pairs across the meeting table
  };
}
function seatAt(dx, dy) { return { dx, dy, x: dx + 13, y: dy + 30 }; }
const seatOf = (pod, i) => seatAt(pod.x + 6 + (i % 4) * 38, pod.y + 14 + Math.floor(i / 4) * 41);

// walk along the aisles and corridors, never through desks. the lounge (left) and the rooms (right) are entered from their corridor
export function path(p, q, l = L) {
  const gate = s => (s.x <= 80 ? { x: l.X[0], y: s.y, v: 1 } : s.x > l.RX ? { x: l.X.at(-1), y: s.y, v: 1 } : { x: s.x, y: near(l.A, s.y), v: 0 });
  const a = gate(p), b = gate(q), pts = [a];
  if (a.v && b.v) { if (a.x !== b.x) { const y = near(l.A, b.y); pts.push({ x: a.x, y }, { x: b.x, y }); } }
  else if (a.v) pts.push({ x: a.x, y: b.y });
  else if (b.v) pts.push({ x: b.x, y: a.y });
  else if (a.y !== b.y) { const c = near(l.X, (a.x + b.x) / 2); pts.push({ x: c, y: a.y }, { x: c, y: b.y }); }
  pts.push(b, q);
  return pts.map(({ x, y }) => ({ x, y }));
}
function walk(sp, speed) {
  const to = sp.path[0];
  if (!to) return false;
  const dx = to.x - sp.x, dy = to.y - sp.y, d = Math.hypot(dx, dy);
  if (d <= speed) { sp.x = to.x; sp.y = to.y; sp.path.shift(); } else { sp.x += dx / d * speed; sp.y += dy / d * speed; sp.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "front" : "back"; }
  sp.step = (sp.step ?? 0) + speed;
  return true;
}

// send a sprite somewhere, but only once it has wanted to go there for a moment: quick changes of mind are ignored
function head(sp, key, to, wall, wait = 700) {
  if (sp.want !== key) { sp.want = key; sp.wantAt = wall; }
  if (sp.going === key || wall - sp.wantAt < wait) return;
  sp.going = key; sp.path = path(sp, to); sp.at = null; sp.since = 0;
}


// ---- drawing ----------------------------------------------------------------------------------

// M, T and B (sides, top, bottom): how far the wall and floor run past the room, so the office fills the whole screen
function room(now, state, M, T, B) {
  const { WW, WH, RX } = L;
  // back wall with windows on a city at dusk
  px(-M, -T, WW + 2 * M, 36 + T, "#3b4763"); px(-M, 34, WW + 2 * M, 2, "#2a3349");
  for (let wx = 86; wx + 36 < RX - 112; wx += 42) {
    const i = (wx - 86) / 42;
    px(wx, 5, 36, 25, "#232b3d"); px(wx + 1, 6, 34, 23, "#f2a65a"); px(wx + 1, 6, 34, 9, "#5a6fb0"); px(wx + 1, 14, 34, 5, "#d98a6a");
    for (let b = 0; b < 6; b++) { const h = 6 + (hash(`${i}${b}`) % 11); px(wx + 2 + b * 5.5, 29 - h, 4.5, h, "#27304a"); if ((b + i) % 2) px(wx + 3 + b * 5.5, 31 - h, 1, 1, "#ffd166"); }
    px(wx + 17.5, 6, 1, 23, "#232b3d");
  }
  px(64, 8, 9, 9, "#e8eef5"); px(68, 9, 1, 4, "#1b2030"); px(68, 12, 3, 1, "#1b2030"); // clock
  // tv on the wall over the lounge
  px(14, 9, 30, 18, "#1b2030");
  if (state.tv) { const f = Math.floor(now / 500), cols = ["#ef6f6c", "#ffd166", "#3ddc97", "#7aa2f7", "#b388ff"]; px(15, 10, 28, 16, "#16324a"); px(17 + f % 4 * 5, 13, 8, 7, cols[f % 5]); px(15, 23, 28, 3, cols[(f + 2) % 5]); }
  else px(15, 10, 28, 16, "#11161d");
  // bookshelf
  px(50, 12, 12, 22, "#8b6b4a"); for (let r = 0; r < 3; r++) for (let b = 0; b < 4; b++) px(51 + b * 2.6, 14 + r * 7, 2, 5, ["#ef6f6c", "#7aa2f7", "#3ddc97", "#ffd166", "#b388ff"][(r * 3 + b) % 5]);
  // status screen: how many agents are working (green), waiting for you (yellow) and idle (grey), right now
  px(RX - 108, 7, 26, 20, "#1b2030"); px(RX - 107, 8, 24, 18, "#0f2036");
  [["#3ddc97", state.n.working], ["#ffd166", state.n.waiting], ["#7c8799", state.n.idle]].forEach(([c, n], i) => { const h = Math.min(15, n * 2.5); px(RX - 104 + i * 7, 25 - h, 5, Math.max(0.5, h), c); });
  // whiteboard: one sticky note per task somebody wrote up
  px(RX - 76, 6, 38, 24, "#9aa5b1"); px(RX - 75, 7, 36, 22, "#f4f6fb"); px(RX - 72, 10, 12, 1, "#ef6f6c"); px(RX - 72, 13, 8, 1, "#3b82f6");
  for (let i = 0; i < Math.min(8, state.notes); i++) px(RX - 73 + (i % 4) * 8.5, 16 + Math.floor(i / 4) * 6, 5, 4, ["#ffd166", "#ff9eb5", "#8be9fd", "#3ddc97"][i % 4]);
  // elevator: the way in and out
  px(RX - 34, 4, 28, 32, "#7c8799"); px(RX - 31, 8, 22, 28, state.lift ? "#11161d" : "#aab4c4");
  if (state.lift) { px(RX - 31, 8, 4, 28, "#aab4c4"); px(RX - 13, 8, 4, 28, "#aab4c4"); } else px(RX - 20.5, 8, 1, 28, "#7c8799");
  px(RX - 24, 5, 8, 2, state.lift ? "#3ddc97" : "#ffd166");
  // floor
  px(-M, 36, WW + 2 * M, WH - 36 + B, "#d7b98e");
  for (let y = 36; y < WH + B; y += 12) px(-M, y, WW + 2 * M, 0.5, "#c9aa7d");
  for (let x = -Math.ceil(M / 24) * 24; x < WW + M; x += 24) for (let y = 36; y < WH + B; y += 24) px(x + (y % 48 ? 12 : 0), y, 0.5, 12, "#c9aa7d");
  // lounge: rug, couch facing the tv, coffee table
  px(6, 44, 62, 50, "#9c4a44"); px(8, 46, 58, 46, "#b85c50"); px(10, 48, 54, 42, "#a8524a");
  px(18, 50, 24, 8, "#8b6b4a"); px(19, 51, 22, 6, "#a67c52"); px(27, 52, 5, 3, "#e8eef5");
  px(9, 62, 36, 12, "#5b6b8c"); px(9, 62, 3, 16, "#4a5875"); px(42, 62, 3, 16, "#4a5875"); px(12, 64, 15, 9, "#6f80a6"); px(28, 64, 14, 9, "#6f80a6");
  plant(66, 46); plant(6, 98); plant(8, WH - 4); plant(60, WH - 4); plant(RX + 96, WH - 4);
  // kitchen: fridge, counter with coffee machine and snacks, water cooler
  px(4, 100, 14, 24, "#dfe6ee"); px(4, 110, 14, 1, "#aab4c4"); px(15, 104, 1, 4, "#7c8799"); px(15, 113, 1, 6, "#7c8799");
  px(20, 108, 36, 14, "#8b6b4a"); px(20, 106, 36, 4, "#c9a57a");
  px(24, 99, 9, 9, "#3b4456"); px(26, 101, 5, 3, "#1b2030"); px(27, 105, 3, 2, "#e8eef5"); px(31, 100, 1, 1, Math.floor(now / 700) % 2 ? "#ff6b6b" : "#7a2f2f");
  px(40, 100, 13, 8, "#4a5875"); ["#ffd166", "#ef6f6c", "#3ddc97", "#b388ff"].forEach((c, i) => px(41 + i * 3, 101 + (i % 2) * 3, 2, 3, c));
  px(62, 100, 8, 9, "#8be9fd"); px(63, 101, 6, 3, "#c8f4ff"); px(61, 109, 10, 13, "#dfe6ee"); px(64, 112, 1, 1, "#ef6f6c"); px(67, 112, 1, 1, "#7aa2f7");
  // server room: a row of racks along the wall, raised dark floor
  px(RX + 6, 36, 96, 98, "#39425a"); for (let x = RX + 6; x < RX + 102; x += 12) px(x, 36, 0.5, 98, "#2f3850"); px(RX + 6, 134, 96, 2, "#2a3349"); px(RX + 6, 36, 1.5, 44, "#2a3349");
  for (let r = 0; r < 5; r++) { const rx = RX + 12 + r * 17.5; px(rx, 40, 14, 38, "#1b2030"); for (let k = 0; k < 8; k++) { const on = (Math.floor(now / 160) + k * 3 + r * 5) % 7 > 1; px(rx + 1, 42 + k * 4.5, 12, 3, "#3b4456"); px(rx + 2, 43 + k * 4.5, 1, 1, state.busy ? (on ? "#ffd166" : "#7a5b17") : on ? "#3ddc97" : "#1f6f4f"); px(rx + 4, 43 + k * 4.5, 1, 1, on ? "#3ddc97" : "#1f6f4f"); } }
  // meeting room: rug and a printer in the corner; the table is drawn with the people
  px(RX + 10, 146, 90, WH - 152, "#4f6a8f"); px(RX + 12, 148, 86, WH - 156, "#5b7aa3");
  px(RX + 88, 150, 10, 8, "#dfe6ee"); px(RX + 89, 148, 8, 2, "#ffffff"); px(RX + 90, 154, 6, 1, "#7c8799");
  sign("servers", RX + 10, 137, "#cfd6e4"); sign("meeting room", RX + 14, 150, "#cfd6e4");
}

function sign(text, x, y, color) {
  ctx.font = `600 ${10 * K}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 10 * K;
  ctx.fillStyle = "rgba(20,26,40,.82)"; ctx.beginPath(); ctx.roundRect(x * U, y * U, w, 15 * K, 5 * K); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, x * U + 5 * K, y * U + 11 * K);
}

function plant(x, y) {
  px(x - 3, y - 4, 6, 4, "#c97a2b"); px(x - 3.5, y - 5, 7, 1.5, "#de8f3d");
  px(x - 0.5, y - 12, 1, 7, "#2f9e6a"); px(x - 4, y - 11, 4, 3, "#3ddc97"); px(x + 0.5, y - 10, 4, 3, "#3ddc97"); px(x - 2, y - 15, 4, 4, "#34c88a");
}

function screen(x, y, w, h, on, now, lit) {
  px(x, y, w, h, "#1b2030"); px(x + 1, y + 1, w - 2, h - 2, on ? "#0f2036" : "#2a3349");
  if (on) for (let r = 0; r < h - 2; r += 2) px(x + 1, y + 1 + r, 1 + (Math.floor(now / 300) + r * 3 + x) % (w - 2), 1, lit);
}

function desk(dx, dy, tool, on, now) {
  px(dx, dy + 3, 26, 11, "#b98a5a"); px(dx, dy + 3, 26, 1, "#d6a877"); px(dx, dy + 14, 26, 2, "#8b6b4a"); px(dx + 1, dy + 16, 2, 4, "#6f5237"); px(dx + 23, dy + 16, 2, 4, "#6f5237");
  if (!tool) { screen(dx + 7, dy - 3, 12, 9, false, now); px(dx + 12, dy + 6, 2, 1, "#3b4456"); px(dx + 8, dy + 9, 10, 2, "#dfe6ee"); return; }
  if (tool === "dual") { screen(dx + 1, dy - 3, 12, 9, on, now, "#ffd166"); screen(dx + 13, dy - 3, 12, 9, on, now + 600, "#3ddc97"); }
  else if (tool === "bigscreen") screen(dx + 4, dy - 5, 18, 11, on, now, "#5ec8c0");
  else if (tool === "laptop") { screen(dx + 8, dy + 0, 10, 7, on, now, "#7aa2f7"); px(dx + 7, dy + 7, 12, 3, "#aab4c4"); }
  else if (tool === "desktop") { screen(dx + 4, dy - 3, 12, 9, on, now, "#3ddc97"); px(dx + 19, dy - 1, 5, 9, "#3b4456"); px(dx + 20, dy + 1, 1, 1, on ? "#3ddc97" : "#1f6f4f"); }
  else if (tool === "scanner") { screen(dx + 7, dy - 3, 12, 9, on, now, "#ff6b6b"); px(dx + 2, dy + 2, 3, 4, "#3b4456"); px(dx + 3, dy + 1, 1, 1, on && Math.floor(now / 400) % 2 ? "#ff6b6b" : "#7a2f2f"); }
  else if (tool === "globe") { screen(dx + 9, dy - 3, 12, 9, on, now, "#8be9fd"); px(dx + 2, dy + 1, 5, 5, "#3b82f6"); px(dx + 3 + (on ? Math.floor(now / 400) % 2 : 0), dy + 2, 2, 2, "#3ddc97"); px(dx + 3, dy + 6, 3, 1, "#8b6b4a"); }
  else if (tool === "whiteboard") { screen(dx + 9, dy - 3, 12, 9, on, now, "#b388ff"); px(dx + 1, dy - 4, 7, 9, "#e8eef5"); px(dx + 2, dy - 2, 3, 1, "#ef6f6c"); px(dx + 2, dy + 1, 5, 1, "#3b82f6"); }
  else { screen(dx + 9, dy - 3, 12, 9, on, now, "#ffd166"); px(dx + 2, dy + 4, 6, 4, "#f4f6fb"); px(dx + 3, dy + 5, 4, 1, "#9aa5b1"); px(dx + 4, dy - 2, 1, 6, "#3b4456"); px(dx + 2, dy - 3, 4, 2, on ? "#ffd166" : "#7a5b17"); }
  if (!["laptop"].includes(tool)) px(dx + 8, dy + 9, 10, 2, "#dfe6ee");
  px(dx + 21, dy + 9, 3, 3, "#f4f6fb"); px(dx + 21, dy + 9, 3, 1, "#6f4e37"); // a mug, of course
}

const chair = (x, y) => { px(x - 5, y - 6, 10, 7, "#3b4456"); px(x - 4, y - 5, 8, 5, "#4a5875"); px(x - 1, y + 1, 2, 2, "#2a3349"); };

// a person, feet at (x, y). pose: stand | walk | sit. face: front | back | left | right.
function person(sp, look, o) {
  const { x, y } = sp, f = o.face ?? "front", back = f === "back", sit = o.pose === "sit";
  const bob = o.pose === "walk" ? Math.floor(sp.step / 3) % 2 : 0, top = y - 18 - (sit ? 0 : bob);
  ctx.globalAlpha = o.alpha ?? 1;
  if (!sit) px(x - 4, y, 8, 1, "rgba(40,30,20,.25)");
  // legs
  if (!sit) { const a = o.pose === "walk" ? Math.floor(sp.step / 3) % 2 : 0; px(x - 3, y - 4, 2, 4 - a, PANTS); px(x + 1, y - 4, 2, 3 + a, PANTS); }
  // body and arms
  px(x - 4, top + 9, 8, 6, look.color); px(x - 4, top + 14, 8, 1, shade(look.color));
  const type = o.typing ? Math.floor(o.now / 140) % 2 : 0, wave = o.wave ? Math.floor(o.now / 220) % 2 : 0;
  if (o.wave) { px(x + 4, top + 3 - wave, 1, 7, look.color); px(x + 4, top + 2 - wave, 1, 1, look.skin); } else { px(x + 4, top + 9, 1, 5 - (back ? type : 0), look.color); px(x + 4, top + 14 - (back ? type : 0), 1, 1, look.skin); }
  px(x - 5, top + 9, 1, 5 - (back ? 1 - type : 0), look.color); px(x - 5, top + 14 - (back ? 1 - type : 0), 1, 1, look.skin);
  if (o.lead && !back) { px(x - 1, top + 9, 2, 3, "#ffd166"); }
  if (o.bag) px(x - 5, top + 10, 3, 5, "#8b5a2b");
  if (o.kit) px(x - 6, top + 10, 2, 4, o.kit); // their own tool, carried along
  // head
  px(x - 4, top + 2, 8, 7, look.skin);
  const st = look.style;
  if (back) { px(x - 4, top, 8, st === 4 ? 3 : 8, look.hair); if (st === 1) px(x - 5, top + 2, 10, 8, look.hair); }
  else {
    px(x - 4, top, 8, 3, look.hair);
    if (st === 1) { px(x - 5, top + 1, 1, 8, look.hair); px(x + 4, top + 1, 1, 8, look.hair); }
    if (st === 2) px(x - 1, top - 2, 3, 2, look.hair);
    if (st === 3) { px(x - 4, top + 3, 1, 2, look.hair); px(x + 3, top + 3, 1, 2, look.hair); px(x - 3, top + 7, 6, 2, look.hair); }
    if (st === 4) px(x - 4, top + 1, 8, 2, look.skin);
    const shut = o.sleep || o.now < sp.blinkUntil, ex = f === "left" ? -1 : f === "right" ? 1 : 0;
    px(x - 2 + ex, top + 4 + (shut ? 1 : 0), 1, shut ? 1 : 2, OUTLINE); px(x + 1 + ex, top + 4 + (shut ? 1 : 0), 1, shut ? 1 : 2, OUTLINE);
    px(x - 1 + ex, top + 7, 2, 1, shade(look.skin));
    if (o.glasses) { px(x - 3, top + 4, 3, 1, OUTLINE); px(x, top + 4, 3, 1, OUTLINE); }
  }
  if (st === 5) { px(x - 5, top, 10, 3, look.cap); px(x - 5, top + 2, back ? 10 : 11, 1, shade(look.cap)); } // a cap: the mailman and the maintenance tech
  // things in hand
  const hx = x + 5, hy = top + 12;
  if (o.prop === "cup") { px(hx, hy, 2, 2, "#f4f6fb"); px(hx, hy, 2, 1, "#6f4e37"); }
  if (o.prop === "snack") px(hx, hy, 2, 2, "#ffd166");
  if (o.prop === "water") { px(hx, hy - 1, 2, 3, "#8be9fd"); }
  if (o.prop === "can") { px(hx, hy - 1, 3, 3, "#7aa2f7"); px(hx + 3, hy - 1, 2, 1, "#7aa2f7"); if (Math.floor(o.now / 150) % 2) px(hx + 5, hy + 1, 1, 2, "#8be9fd"); }
  if (o.prop === "wrench") { px(hx, hy - 2, 1, 4, "#9aa5b1"); px(hx - 1, hy - 3, 3, 1, "#9aa5b1"); }
  if (o.prop === "mail") { px(hx, hy - 1, 4, 3, "#f4f6fb"); px(hx + 1, hy, 2, 1, "#9aa5b1"); }
  if (o.prop === "phone") { px(x + 4, top + 3, 1, 4, "#1b2030"); const r = Math.floor(o.now / 200) % 3; for (let k = 0; k <= r; k++) px(x + 6 + k * 2, top + 3 - k, 1, 2 + k * 2, "#ffd166"); }
  if (sit && back) chair(x, y + 1); // the chair back hides the lower body, shoulders show above it
  ctx.globalAlpha = 1;
  // a mark over the head
  const mark = { waiting: ["?", "#ffd166"], stuck: ["!", "#ff6b6b"], idea: ["✦", "#ffd166"], sleep: ["z", "#f4f6fb"], fail: ["✕", "#ff6b6b"], done: ["✓", "#3ddc97"], hi: ["!", "#ffd166"] }[o.mark];
  if (mark) { ctx.font = `700 ${12 * K}px system-ui, sans-serif`; ctx.fillStyle = OUTLINE; const mx = x * U - 3 * K, my = (top - 2 - (Math.floor(o.now / 400) % 2)) * U; ctx.fillText(mark[0], mx + K, my + K); ctx.fillStyle = mark[1]; ctx.fillText(mark[0], mx, my); }
}

function pet(sp, kind, now) {
  const { x, y } = sp, c = kind.color, d = shade(c), flip = sp.face === "left" ? -1 : 1, moving = sp.path.length > 0;
  px(x - 4, y, 9, 1, "rgba(40,30,20,.22)");
  if (sp.nap) { px(x - 4, y - 3, 9, 3, c); px(x - 5, y - 4, 4, 3, c); px(x - 4, y - 5, 1, 1, d); px(x - 2, y - 5, 1, 1, d); px(x + 4, y - 2, 2, 1, d); return; }
  const leg = moving ? Math.floor(sp.step / 2) % 2 : 0, hx = x + flip * 4;
  px(x - 4, y - 5, 8, 3, c); px(x - 4, y - 2, 1, 2 - leg, d); px(x - 2, y - 2, 1, 1 + leg, d); px(x + 1, y - 2, 1, 2 - leg, d); px(x + 3, y - 2, 1, 1 + leg, d);
  px(hx - 2, y - 8, 4, 4, c); px(hx - 2, y - 9, 1, 1, kind.dog ? d : c); px(hx + 1, y - 9, 1, 1, kind.dog ? d : c); px(hx + (flip > 0 ? 0 : -1), y - 7, 1, 1, OUTLINE);
  const tail = Math.floor(now / 300) % 2; px(x - flip * 5, y - 6 - (kind.dog ? tail : 0), 1, 2 + (kind.dog ? 0 : tail), d);
}

const shade = h => "#" + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.78).toString(16).padStart(2, "0")).join("");

function wrap(text, max, lines) {
  const out = []; let cur = "";
  for (const word of String(text).split(/\s+/)) {
    const w = word.length > max ? word.slice(0, max - 1) + "…" : word;
    if ((cur + " " + w).trim().length > max) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, max - 1) + "…"; }
  return out;
}

function bubble(text, x, y, color, dim, CW) {
  ctx.font = `${12 * K}px system-ui, sans-serif`;
  const lines = wrap(text, 30, 3);
  if (!lines.length) return;
  const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16 * K, th = (lines.length * 15 + 9) * K;
  const cx = Math.max(4, Math.min(CW - tw - 4, x * U - tw / 2)), cy = Math.max(3, (y - 22) * U - th);
  ctx.globalAlpha = dim ? 0.7 : 1;
  ctx.fillStyle = dim ? "#eef1f6" : "#ffffff"; ctx.strokeStyle = dim ? "#aab4c4" : color; ctx.lineWidth = 2 * K;
  ctx.beginPath(); ctx.roundRect(cx, cy, tw, th, 7 * K); ctx.fill(); ctx.stroke();
  ctx.fillStyle = dim ? "#5b6577" : "#1b2030";
  lines.forEach((l, i) => ctx.fillText(l, cx + 8 * K, cy + (16 + i * 15) * K));
  ctx.globalAlpha = 1;
}

function tag(text, x, y, color) {
  ctx.font = `600 ${9.5 * K}px system-ui, sans-serif`;
  const t = text.length > 18 ? text.slice(0, 17) + "…" : text, w = ctx.measureText(t).width + 8 * K, tx = x * U - w / 2, ty = (y + 1.5) * U;
  ctx.fillStyle = "rgba(20,26,40,.78)"; ctx.beginPath(); ctx.roundRect(tx, ty, w, 13 * K, 4 * K); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(t, tx + 4 * K, ty + 10 * K);
}

// ---- the office ---------------------------------------------------------------------------------

const table = () => { const x = L.RX + 28; px(x, 188, 56, 12, "#a67c52"); px(x, 188, 56, 1, "#c9a57a"); px(x, 200, 56, 2, "#8b6b4a"); px(x + 2, 202, 2, 3, "#6f5237"); px(x + 52, 202, 2, 3, "#6f5237"); px(x + 24, 191, 8, 5, "#e8eef5"); };

// someone who wanders from stop to stop and rests a while at each: the pets and the maintenance tech
function roam(sp, stops, speed, wall, rest) {
  if (!sp.path.length && wall > sp.restUntil) {
    if (sp.moved) { sp.moved = false; sp.nap = Math.random() < 0.4; sp.restUntil = wall + rest + Math.random() * rest * 2; }
    else { sp.nap = false; sp.moved = true; sp.path = path(sp, stops[Math.floor(Math.random() * stops.length)]); }
  }
  return walk(sp, speed);
}

export function drawOffice(v, world, now, wall) {
  const tanks = [...world.tanks.values()], dpr = window.devicePixelRatio || 1;
  const CW = Math.max(320, Math.round(v.canvas.clientWidth * dpr)), CH = Math.max(200, Math.round(v.canvas.clientHeight * dpr));
  if (v.canvas.width !== CW || v.canvas.height !== CH) { v.canvas.width = CW; v.canvas.height = CH; }
  ctx = v.ctx; K = dpr; L = plan(tanks, CW / CH); U = Math.min(CW / L.WW, CH / L.WH);
  const ox = Math.round((CW - L.WW * U) / 2), oy = Math.round((CH - L.WH * U) * 0.3); // spare height goes mostly to the floor, not the wall
  ctx.setTransform(1, 0, 0, 1, ox, oy);
  v.people ??= new Map(); v.seats ??= new Map(); v.mail ??= new Map(); v.notes ??= 0;
  const bots = tanks.flatMap(t => [...t.bots.values()]), all = new Map(bots.map(b => [b.key, b]));
  const looks = new Map(bots.map(b => [b.key, lookFor(b.role, b.key, b.main)]));
  const blink = sp => { if (now > (sp.nextBlink ?? 0)) { sp.blinkUntil = now + 130; sp.nextBlink = now + 2200 + Math.random() * 4000; } };

  // seats: operators (devops, sre, infra...) work at the consoles in the server room, everyone else in their team's area
  for (const key of v.seats.keys()) if (!all.has(key)) v.seats.delete(key);
  for (const b of bots) {
    if (v.seats.has(b.key)) continue;
    const used = new Set(v.seats.values());
    let s = looks.get(b.key).temperament === "operator" ? [0, 1, 2].map(k => `console:${k}`).find(c => !used.has(c)) : null;
    // shortcut: a team has 8 desks and a ninth agent shares one; give big teams a second area if that turns out to be common
    if (!s) { let i = 0; while (i < SEATS - 1 && used.has(`${b.session}#${i}`)) i++; s = `${b.session}#${i}`; }
    v.seats.set(b.key, s);
  }
  const home = key => {
    const s = v.seats.get(key);
    if (!s) return null;
    if (s.startsWith("console:")) return L.consoles[+s.slice(8)];
    const cut = s.lastIndexOf("#"), pod = L.pods.get(s.slice(0, cut));
    return pod ? seatOf(pod, +s.slice(cut + 1)) : null;
  };
  const beside = h => ({ x: h.x + 11, y: h.y + 4 });
  const project = s => world.tanks.get(s)?.project;
  // how one session reaches another: the same project just walks over; other teams meet in the meeting room, send the mailman or phone
  const mode = x => (!x.toSession ? (x.style === "mail" || x.style === "call" ? x.style : "out") : project(x.fromSession) === project(x.toSession) ? "walk" : x.style === "mail" || x.style === "call" ? x.style : "meet");

  const n = { working: 0, waiting: 0, idle: 0 };
  for (const b of bots) n[b.state === "stuck" ? "working" : b.state] += 1; // "done" lands in a key nobody reads
  room(now, { tv: wall - (v.tvAt ?? 0) < 600, lift: wall - (v.liftAt ?? 0) < 900, busy: bots.some(b => b.action === "rack" && b.open.size), n, notes: v.notes }, ox / U + 1, oy / U + 1, (CH - oy) / U - L.WH + 1);
  for (const t of tanks) {
    const pod = L.pods.get(t.session), hue = hash(t.project) % 360, quiet = !!t.endedAt;
    px(pod.x, pod.y + 9, 154, 88, quiet ? "#bfae93" : `hsl(${hue} 34% 56%)`); px(pod.x + 2, pod.y + 11, 150, 84, quiet ? "#cbb99c" : `hsl(${hue} 38% 68%)`);
    sign(`${t.project}${pod.of > 1 ? ` #${pod.nth}` : ""} · ${quiet ? "quiet" : t.bots.size}`, pod.x + 3, pod.y + 1, quiet ? "#9aa5b1" : "#f4f6fb");
  }

  const things = [{ y: 204, draw: table }], says = []; // everything that stands on the floor, drawn back to front
  const sitter = new Map([...v.seats].map(([key, s]) => [s, key]));
  const deskAt = (s, id) => {
    const key = sitter.get(id), bot = all.get(key), here = !!bot && v.people.get(key)?.at === "desk";
    things.push({ y: s.dy + 16, draw: () => { desk(s.dx, s.dy, bot ? looks.get(key).tool : null, here && (bot.state === "working" || bot.state === "stuck"), now); if (!here) chair(s.x, s.y - 4); } });
  };
  for (const t of tanks) for (let i = 0; i < SEATS; i++) deskAt(seatOf(L.pods.get(t.session), i), `${t.session}#${i}`);
  L.consoles.forEach((s, k) => deskAt(s, `console:${k}`));

  bots.forEach((bot, i) => {
    const look = looks.get(bot.key), seat = home(bot.key);
    if (!seat) return;
    let sp = v.people.get(bot.key);
    if (!sp) {
      // someone new walks in from the elevator; on a reload everyone is simply at their desk
      const fresh = wall - bot.born < 4000, at = fresh ? L.spot.lift : seat;
      v.people.set(bot.key, sp = { x: at.x, y: at.y, path: [], face: "back", at: fresh ? null : "desk", going: fresh ? null : "desk", want: fresh ? null : "desk", wantAt: 0, fx: bot.effect });
      if (fresh) v.liftAt = wall;
    }
    blink(sp);
    const out = world.visits.findLast(x => x.from === bot.key && wall - x.ts < 13000), inn = world.visits.findLast(x => x.to === bot.key && wall - x.ts < 13000);
    const om = out && mode(out), im = inn && mode(inn);
    const calling = (om === "call" && wall - out.ts < 9000) || (im === "call" && wall - inn.ts < 9000);
    const peer = bot.target && bot.target !== bot.key && wall - bot.sayAt < 6000 ? home(bot.target) : null;
    // a new or finished task gets written on the whiteboard
    if (sp.fx !== bot.effect) { sp.fx = bot.effect; if (bot.effect === "idea" || bot.effect === "confetti") sp.boardUntil = wall + 7000; }

    // where this person should be right now
    let key = "desk", to = seat, away = false, wait = 0;
    if (bot.state === "done" && !bot.main) { key = "lift"; to = L.spot.lift; }
    else if (om === "walk" && home(out.to)) { key = "visit"; to = beside(home(out.to)); }
    else if (om === "meet") { key = "meetA"; to = L.meet[Math.floor(out.ts / 1000) % 3][0]; }
    else if (im === "meet" && wall - inn.ts > 1200) { key = "meetB"; to = L.meet[Math.floor(inn.ts / 1000) % 3][1]; }
    else if (om === "out" && wall - out.ts < 8000) { key = "lift"; to = L.spot.lift; }
    else if (peer) { key = `peer:${bot.target}`; to = beside(peer); }
    else if (wall < (sp.boardUntil ?? 0) && bot.state !== "waiting") { key = "board"; to = L.spot.board; }
    else if (bot.state === "idle" && !calling) {
      if (wall > (sp.breakUntil ?? 0)) {
        sp.spot = Math.random() < 0.5 ? look.idle[0] : look.idle[Math.floor(Math.random() * look.idle.length)];
        if ((look.temperament === "thinker" || look.temperament === "scribe") && Math.random() < 0.3) sp.spot = "board"; // made up, like the other breaks
        sp.breakUntil = wall + 20000 + Math.random() * 20000;
        sp.line = Math.random() < 0.35 ? look.lines[Math.floor(Math.random() * look.lines.length)] : ""; sp.lineUntil = wall + 5000;
      }
      key = bot.action === "nap" ? "couch" : sp.spot; if (key === "snack" && i % 2) key = "water";
      to = key === "desk" ? seat : key === "couch" || key === "tv" ? { x: 16 + (i % 3) * 10, y: L.spot[key].y } : { x: L.spot[key].x + (i % 3) * 3, y: L.spot[key].y };
      wait = 700;
    } else { sp.breakUntil = 0; wait = 700; }
    if (key === "desk" && sp.at === "desk" && (sp.x !== seat.x || sp.y !== seat.y)) sp.going = null; // the desk moved (teams came or went): walk to it
    head(sp, key, to, wall, wait);
    const moving = walk(sp, 0.45 + 0.2 * look.speed);
    if (!moving && sp.going && !sp.at) { sp.at = sp.going; if (sp.at === "board" && wall < (sp.boardUntil ?? 0)) v.notes++; }

    // how they look there
    const o = { now, pose: moving ? "walk" : "stand", face: moving ? sp.face : "front", lead: bot.main, alpha: 1 };
    const at = moving ? null : sp.at;
    if (at === "desk") {
      o.pose = "sit"; const busy = bot.state === "working" || bot.state === "stuck";
      o.face = busy ? "back" : "front"; o.typing = busy;
    }
    else if (at === "couch" || at === "tv") { o.pose = "sit"; o.face = "back"; o.sleep = bot.action === "nap"; if (!o.sleep) v.tvAt = wall; }
    else if (at === "coffee") o.prop = "cup"; else if (at === "snack") o.prop = "snack"; else if (at === "water") o.prop = "water";
    else if (at === "plant") { o.prop = "can"; o.face = "right"; }
    else if (at === "board") { o.face = "back"; o.typing = true; }
    else if (at === "meetB") o.face = "back";
    else if (at === "visit" || at?.startsWith("peer")) o.face = "left";
    else if (at === "lift") { away = true; v.liftAt = wall; }
    if (bot.state === "done" && !bot.main) o.alpha = Math.max(0.25, 1 - (wall - bot.doneAt) / 20000);
    if (calling) { o.prop = "phone"; o.face = "front"; }
    else if (om === "mail" && wall - out.ts < 4000) o.prop = "mail";
    if (moving && !o.prop) o.kit = KIT[look.tool];
    if (bot.state === "waiting") { o.face = "front"; o.wave = true; o.mark = "waiting"; }
    else if (bot.state === "stuck") { o.face = "front"; o.mark = "stuck"; }
    else if (bot.action === "nap" && at === "couch") o.mark = "sleep";
    else if (bot.effect === "idea") o.mark = "idea";
    else if (bot.action === "shake") o.mark = "fail";
    else if (bot.state === "done" && !bot.main) o.mark = "done";
    else if (bot.effect === "exclaim") o.mark = "hi";
    if (away) return;
    things.push({ y: sp.y, draw: () => person(sp, look, o) });
    const real = bot.say && (bot.state === "waiting" || bot.state === "stuck" || wall - bot.sayAt < 7000);
    says.push({ sp, name: bot.name, color: bot.state === "waiting" ? "#ffd166" : bot.state === "stuck" ? "#ff8f87" : bot.main ? "#ffffff" : "#cfd6e4", text: real ? bot.say : wall < (sp.lineUntil ?? 0) && bot.state === "idle" ? sp.line : "", dim: !real, at: real ? bot.sayAt : 0, look });
  });
  for (const key of v.people.keys()) if (!all.has(key)) v.people.delete(key);

  // the mailman: in by the elevator, picks the letter up at the sender's desk, hands it over, and leaves
  for (const x of world.visits) {
    if (mode(x) !== "mail") continue;
    const a = home(x.from), b = x.to && home(x.to);
    let sp = v.mail.get(x.ts);
    if (!sp) { if (wall - x.ts > 8000 || !a) continue; v.mail.set(x.ts, sp = { ...L.spot.lift, path: [], face: "front", stage: 0 }); v.liftAt = wall; }
    if (sp.gone || !a) continue;
    const stops = [beside(a), b && beside(b)].filter(Boolean), last = sp.stage >= stops.length, key = last ? "out" : `s${sp.stage}`;
    blink(sp);
    head(sp, key, last ? L.spot.lift : stops[sp.stage], wall, 0);
    const moving = walk(sp, 0.75);
    if (!moving && !sp.at) { sp.at = sp.going; sp.since = wall; }
    if (!moving && sp.at === key) { if (last) { sp.gone = true; v.liftAt = wall; continue; } if (wall - sp.since > 1800) sp.stage++; }
    const carrying = sp.stage >= 1 && (!b || sp.stage < 2), handing = !moving && !!b && sp.stage === 1;
    things.push({ y: sp.y, draw: () => person(sp, MAILMAN, { now, pose: moving ? "walk" : "stand", face: moving ? sp.face : "left", bag: true, prop: carrying ? "mail" : null }) });
    says.push({ sp, name: "mailman", color: "#8be9fd", text: handing ? x.text : "", dim: false, at: wall, look: MAILMAN });
  }
  for (const ts of v.mail.keys()) if (!world.visits.some(x => x.ts === ts)) v.mail.delete(ts);

  // staff and pets are only here to keep the office alive: they are not agents
  v.tech ??= { x: L.RX + 54, y: 84, path: [], face: "front", restUntil: 0 };
  const fixing = !roam(v.tech, [...[0, 1, 2, 3, 4].map(r => ({ x: L.RX + 19 + r * 17.5, y: 84 })), { x: 70, y: 46 }, { x: 34, y: 128 }, { x: L.RX + 84, y: 164 }], 0.5, wall, 3500);
  blink(v.tech);
  things.push({ y: v.tech.y, draw: () => person(v.tech, TECH, { now, pose: fixing ? "stand" : "walk", face: fixing ? "back" : v.tech.face, prop: fixing ? (v.tech.x < 80 ? "can" : "wrench") : null }) });
  says.push({ sp: v.tech, name: "maintenance", color: "#f2c14e", text: "", dim: true, at: 0, look: TECH });
  v.pets ??= [{ x: 60, y: 96, kind: PETS[0] }, { x: 150, y: 89, kind: PETS[3] }].map(p => ({ ...p, path: [], face: "right", restUntil: 0 }));
  for (const p of v.pets) {
    roam(p, [{ x: 40, y: 92 }, ...L.A.map(y => ({ x: 92 + Math.random() * (L.RX - 104), y }))], p.kind.dog ? 0.5 : 0.35, wall, 7000);
    things.push({ y: p.y, draw: () => pet(p, p.kind, now) });
  }

  things.sort((a, b) => a.y - b.y).forEach(t => t.draw());
  for (const s of says) tag(s.name, s.sp.x, s.sp.y, s.color);
  says.sort((a, b) => a.at - b.at);
  for (const s of says) if (s.text) bubble(s.text, s.sp.x, s.sp.y, s.look.color, s.dim, L.WW * U);
}

const PETS = [{ color: "#e89a4a" }, { color: "#5b6577" }, { color: "#f4f6fb" }, { color: "#b9824f", dog: true }, { color: "#3a3f4b", dog: true }];
