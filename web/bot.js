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
  const d = clamp(target, 1, W - 37) - sp.x;
  if (Math.abs(d) > 2) sp.vx += Math.sign(d) * 0.08;
  sp.vx = clamp(sp.vx * 0.9, -maxV, maxV);
  sp.x = clamp(sp.x + sp.vx, 1, W - 14); sp.dist += Math.abs(sp.vx);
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
  const bx = sp.x + jitter, by = FLOOR - (sit ? 10 : 12) - breath - sp.jump - sp.lift;
  const target = hex(look.color);
  sp.body = sp.body.map((v, i) => v + (target[i] - v) * 0.06);
  // scale around the feet so bigger bots grow upward
  ctx.save();
  ctx.translate((sp.x + 6) * U, FLOOR * U); ctx.scale(look.size, look.size); ctx.translate(-(sp.x + 6) * U, -FLOOR * U);
  ctx.globalAlpha = o.alpha;
  const step = moving ? Math.floor(sp.dist / 1.5) % 2 : 0;
  const B = rgb(sp.body), S = rgb(sp.body.map(v => v * 0.75)), ink = lum(sp.body) > 140 ? SCREEN : EYE;

  px(bx + 5, by - 2, 2, 2, S);
  px(bx + 4, by - 3, 4, 1, frame % 30 < 15 ? "#ff6b6b" : "#ffd166");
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
  if (fx === "laptop") { px(bx + 13, by + 7, 3, 2, "#7aa2f7"); px(bx + 13, by + 9, 4, 0.5, "#4b5b7a"); }
  if (fx === "stars" || fx === "sweat") for (let k = 0; k < 3; k++) { const t = now / 200 + k * 2.1; px(bx + 6 + Math.cos(t) * 8, by - 4 + Math.sin(t) * 2, 1, 1, "#ffd166"); }
  if (fx === "question" || fx === "exclaim") glyph(bx + 5, by - 10 - (frame >> 4) % 2, GLYPHS[fx], "#ffd166");

  const spawn = (every, p) => { if (frame % every === 0 && parts.length < 400) parts.push({ vx: 0, g: 0, ...p }); };
  if (fx === "zzz") spawn(60, { kind: "z", x: bx + 13, y: by - 3, vx: 0.04, vy: -0.06, life: 150, color: EYE });
  if (fx === "sweat") spawn(10, { kind: "px", x: bx + 12.5, y: by + 1, vx: 0.05, vy: 0.05, life: 30, color: "#7aa2f7" });
  if (fx === "sparks") spawn(5, { kind: "px", x: bx + Math.random() * 12, y: by, vx: (Math.random() - 0.5) * 0.4, vy: -0.3, life: 25, color: "#ffd166" });
  if (fx === "confetti") spawn(9, { kind: "px", x: bx - 8 + Math.random() * 28, y: by - 22, vy: 0.45, life: 60, color: pick(CONFETTI) });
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

// background, floor and the server rack every Bash command runs to
export function drawScene(W, H, FLOOR, now, busy, dim) {
  px(0, 0, W, H, dim ? "#0a0d12" : "#0d1117");
  for (let k = 0; k < 30; k++) px((k * 37) % W, (k * 13) % Math.max(1, FLOOR - 14), 0.5, 0.5, k % 3 ? "#1c2230" : "#2a3242");
  px(0, FLOOR, W, 1, "#30363d");
  const rx = W - 22;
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

export function drawLabel(text, x, FLOOR, color) {
  ctx.font = `${12 * K}px ui-monospace, Menlo, Consolas, monospace`;
  const t = text.length > 16 ? text.slice(0, 15) + "…" : text, w = ctx.measureText(t).width;
  ctx.fillStyle = color;
  ctx.fillText(t, (x + 6) * U - w / 2, (FLOOR + 1) * U + 15 * K);
}
