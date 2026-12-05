// The office view: each session is one floor of a startup office seen from above at an angle.
// Agents are small pixel people. They walk along the aisles at a steady pace and stop exactly
// where they are going, so nothing sways or jitters.
import { lookFor, hash } from "./look.js";

const RW = 320, RH = 168;                 // the room in logical pixels
const AISLES = [40, 76, 117, 158];        // walkways (y), one under each row of seats and one along the back wall
const ROWS = [42, 83, 124], COLS = [90, 128, 166, 204, 242]; // desk grid, top-left of each desk
const SPOT = {
  lift: { x: 298, y: 40 }, ladder: { x: 272, y: 40 }, rack: { x: 300, y: 124 },
  coffee: { x: 30, y: 128 }, snack: { x: 47, y: 128 }, water: { x: 66, y: 126 }, plant: { x: 60, y: 46 },
  couch: { x: 19, y: 75 }, tv: { x: 33, y: 75 },
};
const PET_STOPS = [{ x: 78, y: 60 }, { x: 150, y: 76 }, { x: 230, y: 117 }, { x: 60, y: 96 }, { x: 110, y: 158 }, { x: 276, y: 76 }, { x: 40, y: 92 }, { x: 200, y: 40 }, { x: 70, y: 150 }];
const MAILMAN = { color: "#3f6fd8", skin: "#e8b48a", hair: "#2a2320", style: 5, speed: 1.2 };
const PANTS = "#2d3447", OUTLINE = "#1b2030";

let ctx, U, K;
const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.max(1, Math.round(w * U)), Math.max(1, Math.round(h * U))); };
const seatOf = i => { const dx = COLS[i % 5], dy = ROWS[Math.floor(i / 5) % 3]; return { dx, dy, x: dx + 13, y: dy + 30 }; };
const zone = p => (p.x <= 80 ? "L" : p.x >= 284 ? "R" : "G");
const aisle = y => AISLES.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));

// walk along the aisles and the two corridors (x=78 by the lounge, x=290 by the elevator), never through desks
export function path(p, q) {
  const zp = zone(p), zq = zone(q), a = zp === "G" ? aisle(p.y) : p.y, b = zq === "G" ? aisle(q.y) : q.y, pts = [];
  if (zp === "G") pts.push({ x: p.x, y: a });
  if (zp === "L" && zq === "L") pts.push({ x: 74, y: p.y }, { x: 74, y: q.y });
  else if (!(zp === zq && a === b) && !(zp === "R" && zq === "R")) { const c = zp === "R" || zq === "R" ? 290 : 78; pts.push({ x: c, y: a }, { x: c, y: b }); }
  if (zq === "G") pts.push({ x: q.x, y: b });
  pts.push({ x: q.x, y: q.y });
  return pts;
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
  sp.going = key; sp.path = path(sp, to); sp.at = null;
}

// ---- drawing ----------------------------------------------------------------------------------

function room(now, title, state) {
  // back wall with windows on a city at dusk
  px(0, 0, RW, 36, "#3b4763"); px(0, 34, RW, 2, "#2a3349");
  for (let i = 0; i < 4; i++) {
    const wx = 86 + i * 42;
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
  // whiteboard with sticky notes
  px(252, 8, 14, 20, "#e8eef5"); px(252, 8, 14, 1, "#9aa5b1"); ["#ffd166", "#ff9eb5", "#8be9fd", "#3ddc97"].forEach((c, i) => px(254 + (i % 2) * 6, 11 + Math.floor(i / 2) * 8, 4, 4, c));
  // ladder to the other floors
  px(268, 0, 1, 37, "#b98a5a"); px(275, 0, 1, 37, "#b98a5a"); for (let y = 3; y < 36; y += 4) px(268, y, 8, 1, "#b98a5a");
  // elevator
  px(284, 4, 28, 32, "#7c8799"); px(287, 8, 22, 28, state.lift ? "#11161d" : "#aab4c4");
  if (state.lift) { px(287, 8, 4, 28, "#aab4c4"); px(305, 8, 4, 28, "#aab4c4"); } else px(297.5, 8, 1, 28, "#7c8799");
  px(294, 5, 8, 2, state.lift ? "#3ddc97" : "#ffd166");
  // floor
  px(0, 36, RW, RH - 36, "#d7b98e");
  for (let y = 36; y < RH; y += 12) px(0, y, RW, 0.5, "#c9aa7d");
  for (let x = 0; x < RW; x += 24) for (let y = 36; y < RH; y += 24) px(x + (y % 48 ? 12 : 0), y, 0.5, 12, "#c9aa7d");
  // lounge: rug, couch facing the tv, coffee table
  px(6, 44, 62, 50, "#9c4a44"); px(8, 46, 58, 46, "#b85c50"); px(10, 48, 54, 42, "#a8524a");
  px(18, 50, 24, 8, "#8b6b4a"); px(19, 51, 22, 6, "#a67c52"); px(27, 52, 5, 3, "#e8eef5");
  px(9, 62, 36, 12, "#5b6b8c"); px(9, 62, 3, 16, "#4a5875"); px(42, 62, 3, 16, "#4a5875"); px(12, 64, 15, 9, "#6f80a6"); px(28, 64, 14, 9, "#6f80a6");
  plant(66, 46); plant(6, 98); plant(280, 166); plant(8, 164);
  // kitchen: fridge, counter with coffee machine and snacks, water cooler
  px(4, 100, 14, 24, "#dfe6ee"); px(4, 110, 14, 1, "#aab4c4"); px(15, 104, 1, 4, "#7c8799"); px(15, 113, 1, 6, "#7c8799");
  px(20, 108, 36, 14, "#8b6b4a"); px(20, 106, 36, 4, "#c9a57a");
  px(24, 99, 9, 9, "#3b4456"); px(26, 101, 5, 3, "#1b2030"); px(27, 105, 3, 2, "#e8eef5"); px(31, 100, 1, 1, Math.floor(now / 700) % 2 ? "#ff6b6b" : "#7a2f2f");
  px(40, 100, 13, 8, "#4a5875"); ["#ffd166", "#ef6f6c", "#3ddc97", "#b388ff"].forEach((c, i) => px(41 + i * 3, 101 + (i % 2) * 3, 2, 3, c));
  px(62, 100, 8, 9, "#8be9fd"); px(63, 101, 6, 3, "#c8f4ff"); px(61, 109, 10, 13, "#dfe6ee"); px(64, 112, 1, 1, "#ef6f6c"); px(67, 112, 1, 1, "#7aa2f7");
  // server closet
  px(286, 128, 30, 38, "#2a3349");
  for (let r = 0; r < 2; r++) { px(288 + r * 14, 130, 12, 34, "#1b2030"); for (let k = 0; k < 7; k++) { const on = (Math.floor(now / 160) + k * 3 + r * 5) % 7 > 1; px(289 + r * 14, 132 + k * 4.5, 10, 3, "#3b4456"); px(290 + r * 14, 133 + k * 4.5, 1, 1, state.busy ? (on ? "#ffd166" : "#7a5b17") : on ? "#3ddc97" : "#1f6f4f"); px(292 + r * 14, 133 + k * 4.5, 1, 1, on ? "#3ddc97" : "#1f6f4f"); } }
  // printer by the corridor
  px(278, 46, 10, 8, "#dfe6ee"); px(279, 44, 8, 2, "#ffffff"); px(280, 50, 6, 1, "#7c8799");
  // floor plaque
  ctx.font = `600 ${11 * K}px system-ui, sans-serif`;
  const tw = ctx.measureText(title).width;
  ctx.fillStyle = "rgba(20,26,40,.82)"; ctx.beginPath(); ctx.roundRect(6 * K, 6 * K, tw + 14 * K, 19 * K, 6 * K); ctx.fill();
  ctx.fillStyle = "#f4f6fb"; ctx.fillText(title, 13 * K, 19.5 * K);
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
  if (st === 5) { px(x - 5, top, 10, 3, "#2c55b8"); px(x - 5, top + 2, back ? 10 : 11, 1, "#1f3f8f"); } // the mailman's cap
  // things in hand
  const hx = x + 5, hy = top + 12;
  if (o.prop === "cup") { px(hx, hy, 2, 2, "#f4f6fb"); px(hx, hy, 2, 1, "#6f4e37"); }
  if (o.prop === "snack") px(hx, hy, 2, 2, "#ffd166");
  if (o.prop === "water") { px(hx, hy - 1, 2, 3, "#8be9fd"); }
  if (o.prop === "can") { px(hx, hy - 1, 3, 3, "#7aa2f7"); px(hx + 3, hy - 1, 2, 1, "#7aa2f7"); if (Math.floor(o.now / 150) % 2) px(hx + 5, hy + 1, 1, 2, "#8be9fd"); }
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

// ---- one floor ----------------------------------------------------------------------------------

export function drawOffice(v, tank, floor, floors, world, now, wall) {
  const bots = [...tank.bots.values()];
  const dpr = window.devicePixelRatio || 1, CW = Math.max(320, Math.round(v.canvas.clientWidth * dpr)), CH = Math.round(CW * RH / RW);
  if (v.canvas.width !== CW || v.canvas.height !== CH) { v.canvas.width = CW; v.canvas.height = CH; }
  ctx = v.ctx; U = CW / RW; K = dpr;
  v.people ??= new Map(); v.guests ??= new Map(); v.seats ??= new Map();
  const floorOf = s => floors.indexOf(s);
  const seatFor = key => { if (!v.seats.has(key)) { const used = new Set(v.seats.values()); let i = 0; while (used.has(i) && i < 15) i++; v.seats.set(key, i % 15); } return seatOf(v.seats.get(key)); };
  for (const key of v.seats.keys()) if (!tank.bots.has(key)) v.seats.delete(key);
  const blink = sp => { if (now > (sp.nextBlink ?? 0)) { sp.blinkUntil = now + 130; sp.nextBlink = now + 2200 + Math.random() * 4000; } };

  room(now, `${floor + 1}F · ${tank.project}`, { tv: wall - (v.tvAt ?? 0) < 600, lift: wall - (v.liftAt ?? 0) < 900, busy: wall - (v.rackAt ?? 0) < 600 });

  const things = []; // everything that stands on the floor, drawn back to front
  const taken = new Map(bots.map(b => [v.seats.get(b.key) ?? -1, b]));
  for (let i = 0; i < 15; i++) {
    const s = seatOf(i), bot = taken.get(i), sp = bot && v.people.get(bot.key), here = sp?.at === "desk";
    things.push({ y: s.dy + 16, draw: () => { desk(s.dx, s.dy, bot ? lookFor(bot.role, bot.key, bot.main).tool : null, !!bot && here && (bot.state === "working" || bot.state === "stuck"), now); if (!here) chair(s.x, s.y - 4); } });
  }

  const says = [];
  bots.forEach((bot, i) => {
    const look = lookFor(bot.role, bot.key, bot.main), seat = seatFor(bot.key);
    let sp = v.people.get(bot.key);
    if (!sp) {
      // someone new walks in from the elevator; on a reload everyone is simply at their desk
      const fresh = wall - bot.born < 4000;
      v.people.set(bot.key, sp = { x: fresh ? SPOT.lift.x : seat.x, y: fresh ? SPOT.lift.y : seat.y, path: [], face: "back", at: fresh ? null : "desk", going: fresh ? null : "desk", want: fresh ? null : "desk", wantAt: 0 });
      if (fresh) v.liftAt = wall;
    }
    blink(sp);
    const out = world.visits.findLast(x => x.from === bot.key && wall - x.ts < 12000);
    const ringing = world.visits.findLast(x => x.to === bot.key && x.style === "call" && wall - x.ts < 9000);
    const peer = bot.target && wall - bot.sayAt < 6000 ? v.people.get(bot.target) : null;
    const openFor = bot.open.size ? wall - Math.min(...bot.open.values()) : 0;

    // where this person should be right now
    let key = "desk", to = seat, away = false;
    if (bot.state === "done" && !bot.main) { key = "lift"; to = SPOT.lift; }
    else if (out?.toSession && (out.style === "elevator" || out.style === "ladder")) { key = out.style === "ladder" ? "ladder" : "lift"; to = SPOT[key]; }
    else if (peer && peer !== sp) { key = `peer:${bot.target}`; to = { x: peer.x + 12, y: aisle(peer.y) }; }
    else if (bot.action === "rack" && openFor > 1500 && bot.state !== "waiting") { key = "rack"; to = SPOT.rack; }
    else if (bot.state === "idle" && !ringing && out?.style !== "call") {
      if (wall > (sp.breakUntil ?? 0)) {
        sp.spot = Math.random() < 0.5 ? look.idle[0] : look.idle[Math.floor(Math.random() * look.idle.length)];
        sp.breakUntil = wall + 20000 + Math.random() * 20000;
        sp.line = Math.random() < 0.35 ? look.lines[Math.floor(Math.random() * look.lines.length)] : ""; sp.lineUntil = wall + 5000;
      }
      key = bot.action === "nap" ? "couch" : sp.spot; if (key === "snack" && i % 2) key = "water";
      to = key === "desk" ? seat : { x: SPOT[key].x + (key === "couch" || key === "tv" ? 0 : (i % 3) * 3), y: SPOT[key].y };
    } else sp.breakUntil = 0;
    head(sp, key, to, wall, key.startsWith("peer") || key === "lift" || key === "ladder" ? 0 : 700);
    const moving = walk(sp, 0.45 + 0.2 * look.speed);
    if (!moving && sp.going && !sp.at) sp.at = sp.going;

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
    else if (at === "rack") { o.face = "back"; o.typing = true; v.rackAt = wall; }
    else if (at === "lift") { away = true; v.liftAt = wall; }
    else if (at === "ladder") { sp.climb = Math.min(40, (sp.climb ?? 0) + 0.8); away = sp.climb >= 40; }
    if (at !== "ladder" && sp.climb) sp.climb = 0;
    if (bot.state === "done" && !bot.main) o.alpha = Math.max(0.25, 1 - (wall - bot.doneAt) / 20000);
    if (ringing || out?.style === "call") { o.prop = "phone"; o.face = "front"; }
    else if (out?.style === "mail" && wall - out.ts < 4000) o.prop = "mail";
    if (bot.state === "waiting") { o.face = "front"; o.wave = true; o.mark = "waiting"; }
    else if (bot.state === "stuck") { o.face = "front"; o.mark = "stuck"; }
    else if (bot.action === "nap" && at === "couch") o.mark = "sleep";
    else if (bot.effect === "idea") o.mark = "idea";
    else if (bot.action === "shake") o.mark = "fail";
    else if (bot.state === "done" && !bot.main) o.mark = "done";
    else if (bot.effect === "exclaim") o.mark = "hi";
    const lift = sp.climb ?? 0;
    if (!away) things.push({ y: sp.y, draw: () => { if (lift) { sp.y -= lift; person(sp, look, { ...o, face: "back", alpha: 1 - lift / 45 }); sp.y += lift; } else person(sp, look, o); } });
    if (away) return;
    const real = bot.say && (bot.state === "waiting" || bot.state === "stuck" || wall - bot.sayAt < 7000);
    says.push({ sp, name: bot.name, color: bot.state === "waiting" ? "#ffd166" : bot.state === "stuck" ? "#ff8f87" : bot.main ? "#ffffff" : "#cfd6e4", text: real ? bot.say : wall < (sp.lineUntil ?? 0) && bot.state === "idle" ? sp.line : "", dim: !real, at: real ? bot.sayAt : 0, look });
  });
  for (const key of v.people.keys()) if (!tank.bots.has(key)) v.people.delete(key);

  // guests from other floors, and the mailman
  for (const x of world.visits) {
    const age = wall - x.ts, here = x.toSession ? x.toSession === tank.session : x.fromSession === tank.session;
    if (x.style === "call" || !here || age > 16000 || (!x.toSession && x.style !== "mail")) continue;
    if (age < 3000 && x.toSession) continue; // still on the way
    const mail = x.style === "mail", door = SPOT[x.style === "ladder" ? "ladder" : "lift"], whom = v.people.get(x.toSession ? x.to : x.from);
    const look = mail ? MAILMAN : lookFor(x.fromRole, x.from, x.fromMain), near = whom ? { x: whom.x + 12, y: aisle(whom.y) } : { x: 150, y: 76 }, leaving = age > 10500;
    let sp = v.guests.get(x.ts);
    if (!sp) { const late = age > 6500; v.guests.set(x.ts, sp = { x: late ? near.x : door.x, y: late ? near.y : door.y, path: [], face: "front", going: late ? "near" : null, at: late ? "near" : null, want: null, wantAt: 0 }); }
    blink(sp);
    head(sp, leaving ? "door" : "near", leaving ? door : near, wall, 0);
    const moving = walk(sp, 0.75);
    if (!moving && !sp.at) sp.at = sp.going;
    if (Math.hypot(sp.x - door.x, sp.y - door.y) < 6 && x.style !== "ladder") v.liftAt = wall;
    if (leaving && !moving) continue; // gone through the door
    const there = !moving && sp.at === "near";
    things.push({ y: sp.y, draw: () => person(sp, look, { now, pose: moving ? "walk" : "stand", face: moving ? sp.face : "left", bag: mail, lead: x.fromMain && !mail, prop: mail && (x.toSession ? !leaving : leaving) ? "mail" : null }) });
    says.push({ sp, name: mail ? "mailman" : x.fromName, color: "#8be9fd", text: there && x.toSession ? x.text : "", dim: false, at: wall, look });
  }
  for (const ts of v.guests.keys()) if (wall - ts > 16000) v.guests.delete(ts);

  // the office pet: wanders, sits, naps. it is only here to keep everyone company.
  const kind = PETS[hash(tank.session) % PETS.length];
  v.pet ??= { x: 60, y: 96, path: [], face: "right", restUntil: 0 };
  if (!v.pet.path.length && wall > v.pet.restUntil) {
    if (v.pet.moved) { v.pet.moved = false; v.pet.nap = Math.random() < 0.4; v.pet.restUntil = wall + 6000 + Math.random() * 14000; }
    else { v.pet.nap = false; v.pet.moved = true; v.pet.path = path(v.pet, PET_STOPS[Math.floor(Math.random() * PET_STOPS.length)]); }
  }
  walk(v.pet, kind.dog ? 0.5 : 0.35);
  things.push({ y: v.pet.y, draw: () => pet(v.pet, kind, now) });

  things.sort((a, b) => a.y - b.y).forEach(t => t.draw());
  for (const s of says) tag(s.name, s.sp.x, s.sp.y, s.color);
  says.sort((a, b) => a.at - b.at);
  for (const s of says) if (s.text) bubble(s.text, s.sp.x, s.sp.y, s.look.color, s.dim, CW);
}

const PETS = [{ color: "#e89a4a" }, { color: "#5b6577" }, { color: "#f4f6fb" }, { color: "#b9824f", dog: true }, { color: "#3a3f4b", dog: true }];
