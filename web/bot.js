// Drawing and movement of the square pixel bot. Adapted from the pet on github.com/aice09
// (same author): same body, 3x3 eyes, 4x2 mouth, effects and particles. Here many bots share
// one canvas and move because of what their agent is doing, not because of the mouse.
const SCREEN = "#14232b", EYE = "#e8fffb";
const MIRRORED = new Set(["100010100", "100110111", "001011111", "000110000"]); // slanted eyes are flipped on the right
const GLYPHS = { heart: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]], z: [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]],
  note: [[1, 0], [2, 0], [1, 1], [1, 2], [0, 3], [1, 3]], bulb: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 4]], anger: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  question: [[0, 0], [1, 0], [2, 0], [2, 1], [1, 2], [1, 4]], exclaim: [[1, 0], [1, 1], [1, 2], [1, 4]] };
const CONFETTI = ["#ffd166", "#ff9eb5", "#7aa2f7", "#3ddc97"];

const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb = c => `rgb(${c.map(Math.round).join(",")})`;
const lum = c => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

let ctx, U, K;
// K is the device pixel ratio: text and bubbles are sized in CSS pixels times K
export function use(context, unit, ratio = 1) { ctx = context; U = unit; K = ratio; }

function px(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.max(1, Math.round(w * U)), Math.max(1, Math.round(h * U)));
}
function glyph(x, y, cells, c) { for (const [i, j] of cells) px(x + i, y + j, 1, 1, c); }
function bitmap(bits, w, x, y, c) { for (let i = 0; i < bits.length; i++) if (bits[i] === "1") px(x + (i % w), y + Math.floor(i / w), 1, 1, c); }

export function makeSprite(x, color) {
  return { x, vx: 0, jump: 0, vy: 0, dist: 0, lift: 0, body: hex(color), phase: Math.random() * 6.28, blinkUntil: 0, nextBlink: performance.now() + 1000 + Math.random() * 4000 };
}

// where the body goes for an action. `home` is the bot's own spot in the tank.
export function moveSprite(sp, action, home, W, speed, now, targetX) {
  let target = home, maxV = 0.6;
  const sway = (amp, period) => home + amp * Math.sin(now / period + sp.phase);
  const flip = period => Math.floor(now / period + sp.phase) % 2;
  if (action === "rack") { target = W - 37; maxV = 0.9; }
  else if (action === "follow") { target = targetX ?? home; maxV = 0.8; }
  else if (action === "pace") { target = home + (flip(1500) ? 12 : -12); maxV = 0.8; }
  else if (action === "zoom") { target = home + (flip(900) ? 16 : -16); maxV = 1.4; }
  else if (action === "wander") { target = sway(14, 2500); maxV = 0.35; }
  else if (action === "tiptoe") { target = sway(10, 4000); maxV = 0.15; }
  else if (action === "orbit") { target = sway(9, 500); maxV = 1; }
  else if (action === "float") { target = sway(6, 3000); maxV = 0.25; }
  else if (action === "peek") { target = sway(8, 1800); maxV = 0.5; }
  else if (action === "hop") { target = sway(5, 1200); maxV = 0.5; }
  maxV *= speed;
  const d = clamp(target, sp.free ? -2 : 11, sp.free ? W - 6 : W - 37) - sp.x;
  if (Math.abs(d) > 2) sp.vx += Math.sign(d) * 0.08;
  sp.vx = clamp(sp.vx * 0.9, -maxV, maxV);
  sp.x = clamp(sp.x + sp.vx, sp.free ? -2 : 11, sp.free ? W - 6 : W - 14); sp.dist += Math.abs(sp.vx);
  if (sp.jump === 0) { if (action === "dance") sp.vy = 1.1; else if (action === "bounce") sp.vy = 1.5; else if (action === "hop") sp.vy = 0.8; }
  sp.lift += ((action === "float" || action === "orbit" ? 5 + 2 * Math.sin(now / 400 + sp.phase) : 0) - sp.lift) * 0.08;
  sp.jump = Math.max(0, sp.jump + sp.vy); sp.vy = sp.jump > 0 ? sp.vy - 0.1 : 0;
  if (now > sp.nextBlink) { sp.blinkUntil = now + 130; sp.nextBlink = now + 2000 + Math.random() * 4000; }
}

function eye(sp, ex, ey, now, right, look, o) {
  if (o.action !== "nap" && now < sp.blinkUntil) return px(ex, ey + 1, 3, 1, EYE);
  if (o.action === "nap") return px(ex, ey + 2, 3, 1, EYE);
  let bits = look.eyes;
  if (bits !== "pupil") {
    if (right && MIRRORED.has(bits)) bits = bits.match(/.{3}/g).map(r => [...r].reverse().join("")).join("");
    return bitmap(bits, 3, ex, ey, EYE);
  }
  px(ex, ey, 3, 3, EYE);
  if (o.effect === "sweat") { const r = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]][o.frame % 8]; return px(ex + r[0], ey + r[1], 1, 1, SCREEN); }
  px(ex + 1 + o.gaze[0], ey + 1 + o.gaze[1], 1, 1, SCREEN);
}

// o: { action, effect, frame, floor, W, parts, alpha, wave, gaze: [dx, dy] }. Returns the body's top-left in units.
export function drawBot(sp, look, now, o) {
  const a = o.action, fx = o.effect, frame = o.frame, FLOOR = o.floor, parts = o.parts;
  const moving = Math.abs(sp.vx) > 0.05, sit = a === "sit" || a === "nap" || (a === "peek" && Math.floor(now / 1100 + sp.phase) % 2 === 0);
  const jitter = a === "shake" ? (frame % 2) - 0.5 : fx === "sweat" ? (frame % 2) * 0.5 : 0;
  const breath = a === "nap" ? (Math.sin(now / 700 + sp.phase) > 0 ? 0.5 : 0) : moving ? Math.floor(sp.dist / 2) % 2 * 0.5 : 0;
  const bx = sp.x + jitter, by = FLOOR - (sit ? 10 : 12) - breath - sp.jump - sp.lift - (o.raise ?? 0);
  const target = hex(look.color);
  sp.body = sp.body.map((v, i) => v + (target[i] - v) * 0.06);
  // scale around the feet so bigger bots grow upward
  ctx.save();
  ctx.translate((sp.x + 6) * U, FLOOR * U); ctx.scale(look.size, look.size); ctx.translate(-(sp.x + 6) * U, -FLOOR * U);
  ctx.globalAlpha = o.alpha;
  const step = moving ? Math.floor(sp.dist / 1.5) % 2 : 0;
  const B = rgb(sp.body), S = rgb(sp.body.map(v => v * 0.75)), ink = lum(sp.body) > 140 ? SCREEN : EYE;

  if (!o.cap) { px(bx + 5, by - 2, 2, 2, S); px(bx + 4, by - 3, 4, 1, frame % 30 < 15 ? "#ff6b6b" : "#ffd166"); }
  px(bx, by, 12, 10, B); px(bx + 11, by, 1, 10, S);
  px(bx + 1, by + 1, 10, 5, SCREEN);
  eye(sp, bx + 2, by + 2, now, false, look, o); eye(sp, bx + 7, by + 2, now, true, look, o);
  bitmap(look.mouth, 4, bx + 4, by + 7, ink);
  const wave = o.wave ? (frame >> 3) % 2 * 2 : 0, armY = a === "dance" ? by + 2 : by + 5;
  px(bx - 1, armY - wave - (o.wave ? 2 : 0), 1, 3, S); px(bx + 12, armY, 1, 3, S);
  if (!sit) { px(bx + 2, by + 10, 2, 2 - step, S); px(bx + 8, by + 10, 2, 1 + step, S); }
  if (fx === "glitch") for (let k = 0; k < 3; k++) px(bx - 2 + Math.random() * 4, by + Math.random() * 10, 6 + Math.random() * 8, 1, pick(["#ff00aa", "#00e5ff", B]));
  if (fx === "idea") glyph(bx + 5, by - 9, GLYPHS.bulb, "#ffd166");
  if (fx === "anger") glyph(bx + 11, by - 3, GLYPHS.anger, "#ff5555");
  if (o.prop === "mail") { px(bx + 13, by + 4, 5, 3.5, "#e8eef5"); px(bx + 13, by + 4, 1, 1, "#9aa5b1"); px(bx + 17, by + 4, 1, 1, "#9aa5b1"); px(bx + 14, by + 5, 1, 1, "#9aa5b1"); px(bx + 16, by + 5, 1, 1, "#9aa5b1"); px(bx + 15, by + 6, 1, 1, "#9aa5b1"); }
  if (o.prop === "phone") {
    px(bx + 13, by + 1, 2, 6, "#e8eef5"); px(bx + 13.5, by + 2, 1, 3, "#14232b");
    const ring = Math.floor(now / 180) % 3; for (let k = 0; k <= ring; k++) px(bx + 16 + k * 1.5, by + 1 - k, 0.7, 2 + k * 2, "#ffd166");
  }
  if (o.cap) { px(bx - 1, by - 1, 14, 1.2, "#1f3f8f"); px(bx + 1, by - 3.5, 10, 2.5, "#2c55b8"); px(bx + 5, by - 3, 2, 1.5, "#ffd166"); }
  if (o.prop === "cup") { px(bx + 13, by + 5, 2, 2, "#e8eef5"); px(bx + 15, by + 5.5, 0.5, 1, "#e8eef5"); px(bx + 13, by + 5, 2, 0.5, "#6f4e37"); }
  if (o.prop === "snack") { px(bx + 13, by + 5, 2, 2, "#ffd166"); px(bx + 13.5, by + 5.5, 0.5, 0.5, "#8b5a2b"); }
  if (o.prop === "can") { px(bx + 13, by + 4, 3, 3, "#7aa2f7"); px(bx + 16, by + 4, 1.5, 1, "#7aa2f7"); px(bx + 13.5, by + 3, 2, 1, "#5b7fc7"); }
  if (fx === "stars" || fx === "sweat") for (let k = 0; k < 3; k++) { const t = now / 200 + k * 2.1; px(bx + 6 + Math.cos(t) * 8, by - 4 + Math.sin(t) * 2, 1, 1, "#ffd166"); }
  if (fx === "question" || fx === "exclaim") glyph(bx + 5, by - 10 - (frame >> 4) % 2, GLYPHS[fx], "#ffd166");

  const spawn = (every, p) => { if (frame % every === 0 && parts.length < 400) parts.push({ vx: 0, g: 0, ...p }); };
  if (fx === "zzz") spawn(60, { kind: "z", x: bx + 13, y: by - 3, vx: 0.04, vy: -0.06, life: 150, color: EYE });
  if (fx === "sweat") spawn(10, { kind: "px", x: bx + 12.5, y: by + 1, vx: 0.05, vy: 0.05, life: 30, color: "#7aa2f7" });
  if (fx === "sparks") spawn(5, { kind: "px", x: bx + Math.random() * 12, y: by, vx: (Math.random() - 0.5) * 0.4, vy: -0.3, life: 25, color: "#ffd166" });
  if (fx === "confetti") spawn(9, { kind: "px", x: bx - 8 + Math.random() * 28, y: by - 22, vy: 0.45, life: 60, color: pick(CONFETTI) });
  if (o.prop === "can") spawn(6, { kind: "px", x: bx + 17.5, y: by + 5, vx: 0.03, vy: 0.25, life: 22, color: "#7aa2f7" });
  if (o.prop === "cup") spawn(40, { kind: "px", x: bx + 13.5, y: by + 3, vx: 0.01, vy: -0.08, life: 30, color: "#c9d6df" });
  if (fx === "steam") spawn(9, { kind: "px", x: bx + 2 + Math.random() * 8, y: by - 2, vx: 0.03, vy: -0.12, life: 50, color: "#c9d6df" });
  ctx.restore();
  return [bx, by - (look.size - 1) * 14];
}

export function burst(parts, x, y, color = "#ffd166") {
  for (let k = 0; k < 14; k++) parts.push({ kind: "px", x: x + Math.random() * 12, y: y - Math.random() * 14, vx: (Math.random() - 0.5) * 0.5, vy: -0.2 - Math.random() * 0.2, g: 0.01, life: 30, color });
}

export function drawParts(parts) {
  for (let k = parts.length - 1; k >= 0; k--) {
    const p = parts[k];
    p.x += p.vx; p.y += p.vy; p.vy += p.g;
    if (--p.life <= 0) { parts.splice(k, 1); continue; }
    if (p.kind === "px") px(p.x, p.y, 1, 1, p.color); else glyph(p.x, p.y, GLYPHS[p.kind], p.color);
  }
}

// where things stand in a studio that is W units wide. x is where a bot stands to use the thing.
export const STATION = 22; // one bot plus its desk
export function studio(W) {
  return { lift: 0, plant: 18, couch: 26, tv: 26, tvX: 48, desks: 64, counter: W - 60, coffee: W - 73, snack: W - 39, rack: W - 22, ladder: W - 9 };
}

function screen(x, y, w, h, on, now, lit = "#7aa2f7") {
  px(x, y, w, h, "#2b3240"); px(x + 1, y + 1, w - 2, h - 2, on ? "#101a2b" : "#11161d");
  if (on) for (let r = 0; r < h - 2; r++) px(x + 1, y + 1 + r, 1 + (Math.floor(now / 260) + r * 3 + x) % (w - 2), 0.5, lit); // lines of work scrolling by
}

// a desk next to the bot's spot, with the tool its role works on. `on` lights it while the agent is really working.
export function drawDesk(x, FLOOR, tool, on, now) {
  const top = FLOOR - 6;
  if (tool === "whiteboard") {
    px(x, top - 11, 10, 9, "#566074"); px(x + 0.5, top - 10.5, 9, 8, "#e8eef5");
    px(x + 2, top - 9, 3, 0.5, "#ef6f6c"); px(x + 2, top - 7, 5, 0.5, "#3b82f6"); px(x + 6, top - 9, 2, 2, "#3ddc97");
    if (on) px(x + 2, top - 5, 1 + Math.floor(now / 300) % 6, 0.5, "#14232b");
    px(x + 1, top - 2, 1, 2, "#566074"); px(x + 8, top - 2, 1, 2, "#566074");
  }
  px(x, top, 10, 1, "#8b6b4a"); px(x, top + 1, 1, 5, "#5a4632"); px(x + 9, top + 1, 1, 5, "#5a4632");
  if (tool === "laptop") { screen(x + 2, top - 4, 6, 4, on, now); px(x + 1, top - 0.5, 8, 0.5, "#6b7a99"); }
  else if (tool === "desktop") { screen(x + 1, top - 6, 6, 5, on, now, "#3ddc97"); px(x + 3, top - 1, 2, 1, "#3b4456"); px(x + 8, top - 5, 2, 5, "#3b4456"); px(x + 8.5, top - 4, 0.5, 0.5, on ? "#3ddc97" : "#1f6f4f"); }
  else if (tool === "dual") { screen(x, top - 6, 5, 5, on, now, "#ffd166"); screen(x + 5, top - 6, 5, 5, on, now + 700, "#3ddc97"); px(x + 2, top - 1, 1, 1, "#3b4456"); px(x + 7, top - 1, 1, 1, "#3b4456"); }
  else if (tool === "scanner") { screen(x + 2, top - 6, 6, 5, on, now, "#ff6b6b"); px(x + 4, top - 1, 2, 1, "#3b4456"); px(x + 0.5, top - 2, 1.5, 2, "#566074"); px(x + 0.5, top - 3, 1, 1, on && Math.floor(now / 400) % 2 ? "#ff6b6b" : "#7a2f2f"); }
  else if (tool === "bigscreen") { screen(x, top - 8, 10, 7, on, now, "#5ec8c0"); px(x + 4, top - 1, 2, 1, "#3b4456"); }
  else if (tool === "globe") {
    px(x + 4.5, top - 1, 1, 1, "#8b6b4a"); px(x + 3, top - 0.5, 4, 0.5, "#8b6b4a");
    px(x + 3, top - 6, 4, 5, "#3b82f6"); px(x + 2.5, top - 5, 5, 3, "#3b82f6");
    const spin = on ? Math.floor(now / 300) % 3 : 0; px(x + 3 + spin, top - 5, 1.5, 1.5, "#3ddc97"); px(x + 4 + (spin + 1) % 3, top - 3, 1, 1, "#3ddc97");
  }
  else if (tool === "notebook") {
    px(x + 1, top - 1, 5, 1, "#e8eef5"); px(x + 1.5, top - 0.7, 3, 0.3, "#566074"); px(x + 5, top - 2 - (on ? Math.floor(now / 200) % 2 * 0.5 : 0), 0.5, 2, "#ffd166");
    px(x + 8, top - 5, 0.5, 5, "#566074"); px(x + 6.5, top - 6, 2.5, 1.5, on ? "#ffd166" : "#7a5b17");
  }
}

// the room: a break corner on the left, a kitchen counter and the server rack on the right
export function drawScene(W, H, FLOOR, now, busy, dim, tvOn, liftOpen) {
  const S = studio(W);
  px(0, 0, W, H, dim ? "#0a0d12" : "#0d1117");
  px(0, FLOOR - 26, W, 0.5, "#161b22"); // a picture rail so the wall reads as a wall
  for (let k = 0; k < 4; k++) { const wx = 50 + k * Math.max(30, (W - 120) / 4); if (wx < W - 70) { px(wx, FLOOR - 24, 9, 7, "#161f2b"); px(wx + 4, FLOOR - 24, 0.5, 7, "#0d1117"); px(wx, FLOOR - 21, 9, 0.5, "#0d1117"); } } // windows at night
  px(0, FLOOR, W, 1, "#30363d");
  // the elevator: how visitors and the mailman get from floor to floor
  px(0, FLOOR - 21, 10, 21, "#566074"); px(1, FLOOR - 19, 8, 19, liftOpen ? "#0a0d12" : "#3b4456");
  if (liftOpen) { px(1, FLOOR - 19, 1.5, 19, "#3b4456"); px(7.5, FLOOR - 19, 1.5, 19, "#3b4456"); } else px(4.8, FLOOR - 19, 0.4, 19, "#2b3240");
  px(4, FLOOR - 20.5, 2, 1, liftOpen ? "#3ddc97" : "#ffd166");
  // the ladder next to the rack runs through every floor
  px(W - 5.5, 0, 0.6, H, "#8b6b4a"); px(W - 2, 0, 0.6, H, "#8b6b4a"); for (let y = 1; y < H; y += 3) px(W - 5.5, y, 4, 0.5, "#8b6b4a");
  const P = 9;
  // plant
  px(P + 3, FLOOR - 3, 4, 3, "#b5651d"); px(P + 2.5, FLOOR - 3.5, 5, 1, "#c97a2b");
  px(P + 4.5, FLOOR - 9, 1, 6, "#2f9e6a"); px(P + 2, FLOOR - 8, 2.5, 2, "#3ddc97"); px(P + 5.5, FLOOR - 7, 2.5, 2, "#3ddc97"); px(P + 3.5, FLOOR - 11, 2, 2.5, "#3ddc97"); px(P + 5.5, FLOOR - 10, 1.5, 1.5, "#2f9e6a");
  // couch
  const c = S.couch - 2;
  px(c, FLOOR - 10, 22, 7, "#5b4580"); px(c - 1, FLOOR - 7, 2, 7, "#6b529a"); px(c + 21, FLOOR - 7, 2, 7, "#6b529a"); px(c + 1, FLOOR - 3, 20, 3, "#7d62b3");
  // tv on a stand, lit when someone is on the couch
  const t = S.tvX;
  px(t + 4, FLOOR - 3, 2, 3, "#3b4456"); px(t + 2, FLOOR - 0.5, 6, 0.5, "#3b4456");
  px(t, FLOOR - 12, 10, 9, "#222a35");
  if (tvOn) { const cols = ["#ef6f6c", "#ffd166", "#3ddc97", "#7aa2f7", "#b388ff"], f = Math.floor(now / 450); px(t + 1, FLOOR - 11, 8, 7, "#16324a"); px(t + 1 + f % 5, FLOOR - 9, 3, 3, cols[f % 5]); px(t + 1, FLOOR - 5.5, 8, 1.5, cols[(f + 2) % 5]); }
  else px(t + 1, FLOOR - 11, 8, 7, "#11161d");
  // kitchen counter: coffee machine and snack shelf
  const k = S.counter;
  px(k, FLOOR - 7, 20, 1, "#8b6b4a"); px(k + 1, FLOOR - 6, 18, 6, "#4a3a2a"); px(k + 9.5, FLOOR - 6, 0.5, 6, "#3a2d20");
  px(k + 1, FLOOR - 13, 6, 6, "#566074"); px(k + 2, FLOOR - 12, 4, 2, "#2b3240"); px(k + 3, FLOOR - 9, 2, 2, "#e8eef5"); px(k + 6, FLOOR - 12, 0.5, 0.5, Math.floor(now / 600) % 2 ? "#ff6b6b" : "#7a2f2f");
  px(k + 10, FLOOR - 15, 9, 8, "#39424e"); px(k + 10, FLOOR - 11, 9, 0.5, "#566074");
  ["#ffd166", "#ef6f6c", "#3ddc97"].forEach((col, i) => { px(k + 11 + i * 2.7, FLOOR - 14, 2, 2.5, col); px(k + 11 + i * 2.7, FLOOR - 10, 2, 2.5, ["#b388ff", "#ffd166", "#7aa2f7"][i]); });
  const rx = S.rack;
  px(rx, FLOOR - 22, 16, 22, "#2b3240");
  for (let r = 0; r < 5; r++) {
    px(rx + 1, FLOOR - 21 + r * 4, 14, 3, "#3b4456");
    for (let k = 0; k < 3; k++) {
      const on = (Math.floor(now / 150) + r * 3 + k * 5) % 7 > 1;
      px(rx + 2 + k * 2, FLOOR - 20 + r * 4, 1, 1, busy ? (on ? "#ffd166" : "#7a5b17") : on ? "#3ddc97" : "#1f6f4f");
    }
  }
}

// dotted line from a sender to the bot it is talking to
export function drawLink(x1, y1, x2, y2, now) {
  const n = Math.max(2, Math.floor(Math.abs(x2 - x1) / 3));
  for (let k = 0; k <= n; k++) {
    const t = k / n, arc = Math.sin(t * Math.PI) * 6;
    if ((k + Math.floor(now / 120)) % 2) px(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - arc, 1, 1, "#ffd166");
  }
}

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

// speech bubble in real pixels above a bot; dim ones are idle flavour, not real messages
export function drawBubble(text, bx, by, color, dim, canvasW) {
  ctx.font = `${13 * K}px ui-monospace, Menlo, Consolas, monospace`;
  const lines = wrap(text, 28, 3);
  if (!lines.length) return;
  const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16 * K, th = (lines.length * 17 + 9) * K;
  const cx = clamp((bx + 6) * U - tw / 2, 4, canvasW - tw - 4), cy = Math.max(3, (by - 4) * U - th);
  ctx.globalAlpha = dim ? 0.55 : 1;
  ctx.fillStyle = "#1e2430"; ctx.strokeStyle = dim ? "#4b5563" : color; ctx.lineWidth = 1.5 * K;
  ctx.beginPath(); ctx.roundRect(cx, cy, tw, th, 6 * K); ctx.fill(); ctx.stroke();
  ctx.fillStyle = dim ? "#9aa5b1" : "#e6edf3";
  lines.forEach((l, i) => ctx.fillText(l, cx + 8 * K, cy + (17 + i * 17) * K));
  ctx.globalAlpha = 1;
}

export function drawLabel(text, x, FLOOR, color, room = 16) {
  ctx.font = `${12 * K}px ui-monospace, Menlo, Consolas, monospace`;
  const max = Math.max(4, Math.min(16, Math.floor(room * U / (7.3 * K)))), t = text.length > max ? text.slice(0, max - 1) + "…" : text, w = ctx.measureText(t).width;
  ctx.fillStyle = color;
  ctx.fillText(t, (x + 6) * U - w / 2, (FLOOR + 1) * U + 15 * K);
}

// ---- top view: the same studio seen from above ------------------------------------------------

const TOP_TOOL = { laptop: ["#7aa2f7", 6], desktop: ["#3ddc97", 6], dual: ["#ffd166", 10], scanner: ["#ff6b6b", 6], bigscreen: ["#5ec8c0", 10], globe: ["#3b82f6", 4], whiteboard: ["#e8eef5", 10], notebook: ["#e8eef5", 5] };

export function drawSceneTop(W, H, now, busy, dim, tvOn, liftOpen) {
  const S = studio(W);
  px(0, 0, W, H, dim ? "#0a0d12" : "#10151c");
  for (let y = 4; y < H - 1; y += 5) px(1, y, W - 2, 0.3, "#161b22"); // floorboards
  px(0, 0, W, 1, "#30363d"); px(0, H - 1, W, 1, "#30363d"); px(0, 0, 1, H, "#30363d"); px(W - 1, 0, 1, H, "#30363d");
  const mid = H / 2;
  px(0, mid - 7, 5, 14, "#566074"); px(1, mid - 6, 3, 12, liftOpen ? "#0a0d12" : "#3b4456"); px(1, mid - 0.2, 3, 0.4, "#2b3240"); // elevator
  px(W - 7, mid - 6, 6, 12, "#0a0d12"); px(W - 7, mid - 6, 0.6, 12, "#8b6b4a"); px(W - 1.6, mid - 6, 0.6, 12, "#8b6b4a"); for (let y = mid - 5; y < mid + 6; y += 3) px(W - 7, y, 6, 0.5, "#8b6b4a"); // ladder hatch
  px(S.plant - 6, H - 8, 5, 5, "#b5651d"); px(S.plant - 5.5, H - 7.5, 4, 4, "#3ddc97"); px(S.plant - 4.5, H - 6.5, 2, 2, "#2f9e6a");
  const c = S.couch - 2;
  px(c, H - 6, 22, 4, "#5b4580"); px(c + 1, H - 10, 20, 5, "#7d62b3"); px(c - 1, H - 10, 2, 8, "#6b529a"); px(c + 21, H - 10, 2, 8, "#6b529a");
  px(c + 6, H - 22, 10, 1.5, "#222a35"); px(c + 7, H - 20.5, 8, 0.6, tvOn ? ["#ef6f6c", "#ffd166", "#3ddc97", "#7aa2f7"][Math.floor(now / 450) % 4] : "#11161d"); // tv faces the couch
  const k = S.counter;
  px(k, 2, 20, 6, "#8b6b4a"); px(k + 1, 3, 6, 4, "#566074"); px(k + 3, 4, 2, 2, "#e8eef5");
  ["#ffd166", "#ef6f6c", "#3ddc97"].forEach((col, i) => px(k + 11 + i * 2.7, 3.5, 2, 3, col));
  px(S.rack, 2, 16, 7, "#2b3240");
  for (let i = 0; i < 5; i++) { const on = (Math.floor(now / 150) + i * 3) % 7 > 1; px(S.rack + 1.5 + i * 2.8, 4, 2, 3, "#3b4456"); px(S.rack + 2 + i * 2.8, 5, 1, 1, busy ? (on ? "#ffd166" : "#7a5b17") : on ? "#3ddc97" : "#1f6f4f"); }
}

export function drawDeskTop(x, tool, on, now) {
  const [col, w] = TOP_TOOL[tool] ?? TOP_TOOL.laptop;
  px(x, 2, 12, 6, "#8b6b4a"); px(x, 7.5, 12, 0.5, "#5a4632");
  if (tool === "globe") { px(x + 4, 3, 4, 4, col); px(x + 5 + (on ? Math.floor(now / 300) % 2 : 0), 4, 1.5, 1.5, "#3ddc97"); return; }
  if (tool === "whiteboard") px(x + 1, 0.5, 10, 1.2, col);
  else px(x + 6 - w / 2, 3, w, 1.5, on ? col : "#2b3240");
  if (tool === "notebook") px(x + 9.5, 3, 1.5, 1.5, on ? "#ffd166" : "#7a5b17");
  if (tool === "laptop" || tool === "notebook") px(x + 3.5, 5, 5, 2, tool === "laptop" ? "#6b7a99" : "#e8eef5");
  if (tool === "dual") px(x + 5.8, 3, 0.4, 1.5, "#8b6b4a");
}

// a bot from above: square head, face on the side nearest the viewer. o as in drawBot; y is sp.y.
export function drawBotTop(sp, look, now, o) {
  const fx = o.effect, frame = o.frame, s = 10 * look.size, parts = o.parts;
  const jitter = o.action === "shake" || fx === "sweat" ? (frame % 2) * 0.5 : 0, hop = ["bounce", "dance", "hop"].includes(o.action) ? Math.abs(Math.sin(now / 160 + sp.phase)) * 1.5 : 0;
  const bx = sp.x + 6 - s / 2 + jitter, by = sp.y - hop;
  const target = hex(look.color);
  sp.body = sp.body.map((v, i) => v + (target[i] - v) * 0.06);
  ctx.globalAlpha = o.alpha;
  const B = rgb(sp.body), S = rgb(sp.body.map(v => v * 0.75));
  px(bx + 1, by + s, s, 1, "#0a0d12"); // shadow
  px(bx - 1, by + 3, 1, 3, S); px(bx + s, by + 3 - (o.wave ? (frame >> 3) % 2 * 2 : 0), 1, 3, S);
  px(bx, by, s, s, B); px(bx + s - 1, by, 1, s, S); px(bx, by + s - 1, s, 1, S);
  if (o.cap) px(bx, by, s, 3, "#2c55b8"); else px(bx + s / 2 - 1, by + 1, 2, 2, frame % 30 < 15 ? "#ff6b6b" : "#ffd166");
  px(bx + 1, by + s * 0.45, s - 2, s * 0.4, SCREEN);
  const shut = o.action === "nap" || now < sp.blinkUntil, ey = by + s * 0.55;
  px(bx + 2, ey + (shut ? 1 : 0), 2, shut ? 0.6 : 2, EYE); px(bx + s - 4, ey + (shut ? 1 : 0), 2, shut ? 0.6 : 2, EYE);
  const hand = { cup: "#e8eef5", snack: "#ffd166", can: "#7aa2f7", mail: "#e8eef5", phone: "#e8eef5" }[o.prop];
  if (hand) px(bx + s + 1, by + 3, o.prop === "mail" ? 3 : 2, 2, hand);
  if (o.prop === "phone") { const ring = Math.floor(now / 180) % 3; for (let k = 0; k <= ring; k++) px(bx + s + 4 + k * 1.5, by + 2 - k, 0.7, 2 + k * 2, "#ffd166"); }
  if (fx === "glitch") for (let k = 0; k < 3; k++) px(bx - 2 + Math.random() * 4, by + Math.random() * s, 6 + Math.random() * 6, 1, pick(["#ff00aa", "#00e5ff", B]));
  if (fx === "idea") glyph(bx + s / 2 - 1, by - 6, GLYPHS.bulb, "#ffd166");
  if (fx === "question" || fx === "exclaim") glyph(bx + s / 2 - 1, by - 6 - (frame >> 4) % 2, GLYPHS[fx], "#ffd166");
  if (fx === "stars" || fx === "sweat") for (let k = 0; k < 3; k++) { const t = now / 200 + k * 2.1; px(bx + s / 2 + Math.cos(t) * 8, by + s / 2 + Math.sin(t) * 8, 1, 1, "#ffd166"); }
  const spawn = (every, p) => { if (frame % every === 0 && parts.length < 400) parts.push({ vx: 0, g: 0, ...p }); };
  if (fx === "zzz") spawn(60, { kind: "z", x: bx + s, y: by - 2, vx: 0.04, vy: -0.06, life: 120, color: EYE });
  if (fx === "sparks") spawn(5, { kind: "px", x: bx + Math.random() * s, y: by + Math.random() * s, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, life: 20, color: "#ffd166" });
  if (fx === "confetti") spawn(6, { kind: "px", x: bx - 6 + Math.random() * 22, y: by - 6 + Math.random() * 22, vy: 0.05, life: 40, color: pick(CONFETTI) });
  if (fx === "steam") spawn(9, { kind: "px", x: bx + 2 + Math.random() * 6, y: by - 1, vx: 0.03, vy: -0.1, life: 30, color: "#c9d6df" });
  ctx.globalAlpha = 1;
  return [sp.x, by + 2];
}
