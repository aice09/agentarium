// Draws one floor of a building in 2:1 isometric pixel art. It only reads the building data and the furniture list;
// it owns no rules. The static floor is drawn once at native pixel size into an offscreen canvas and then scaled up
// with smoothing off, so pixels stay square. Prototype art: flat-shaded boxes until the sprite library (milestone 3).
import { regionAt } from "../world/building.js";

export const TILE_W = 32, TILE_H = 16, WALL = 44, LOW = 7; // pixels at 1x; see docs/STYLE_GUIDE.md

const FLOORS = {
  workspace: ["#b98a5a", "#ad7f51"], studio: ["#b98a5a", "#ad7f51"], corridor: ["#a7a39b", "#9f9b93"], lobby: ["#ddd6c6", "#cfc6b2"], reception: ["#ddd6c6", "#cfc6b2"],
  servers: ["#4b5366", "#434a5c"], noc: ["#4b5366", "#434a5c"], electrical: ["#4b5366", "#434a5c"], kitchen: ["#e8dfcd", "#d3c7b0"], cafe: ["#c98f5f", "#bb8253"],
  lounge: ["#7d6aa8", "#76639f"], library: ["#8a4f4f", "#824949"], meeting: ["#5b7aa3", "#56739a"], garden: ["#6fae58", "#67a351"], lab: ["#cdd8df", "#c2ced6"],
  storage: ["#8f9196", "#888a8f"], loading: ["#8f9196", "#888a8f"], workshop: ["#8f9196", "#888a8f"], core: ["#bdb5a8", "#b3ab9e"], exit: ["#bdb5a8", "#b3ab9e"],
};
// furniture: height in pixels and colours (top, front). the darker right face is derived.
const KIT = {
  desk: [12, "#c79a68", "#9c7046"], bench: [13, "#dfe6ee", "#aab4c4"], table: [11, "#b98a5a", "#8b6b4a"], console: [12, "#3b4456", "#2a3349"], chair: [8, "#4a5875", "#3b4456"],
  rack: [40, "#2a3142", "#1b2030"], cooling: [30, "#dfe6ee", "#aab4c4"], ups: [24, "#3b4456", "#2a3349"], wallscreen: [30, "#1b2030", "#11161d"], shelf: [26, "#8b6b4a", "#6f5237"],
  counter: [13, "#c9a57a", "#8b6b4a"], fridge: [30, "#e8eef5", "#c3ccd8"], coffee: [18, "#3b4456", "#2a3349"], vending: [30, "#d0533f", "#a8402f"], water: [20, "#8be9fd", "#dfe6ee"],
  couch: [10, "#5b6b8c", "#4a5875"], tv: [22, "#1b2030", "#11161d"], rug: [1, "#a8524a", "#9c4a44"], plant: [16, "#3ddc97", "#c97a2b"], sign: [20, "#5ec8c0", "#3a8f88"],
  crate: [14, "#c79a68", "#9c7046"], toolwall: [26, "#7c8799", "#5b6577"], lift: [WALL, "#7c8799", "#aab4c4"], stairs: [0, "#d6cfc3", "#a39b8e"], extinguisher: [10, "#e04a3a", "#b33a2d"],
};

const shade = (h, k) => "#" + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

export function createIsoView(canvas) {
  const ctx = canvas.getContext("2d"), off = document.createElement("canvas"), g = off.getContext("2d");
  let key = "", ox = 0, oy = 0, scale = 1, dx = 0, dy = 0, cur = null;
  const P = (x, y, z = 0) => [ox + (x - y) * TILE_W / 2, oy + (x + y) * TILE_H / 2 - z];
  const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const tile = (x, y, c) => poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], c);

  function box(x, y, w, h, z, top, front) {
    const A = [x, y], B = [x + w, y], C = [x + w, y + h], D = [x, y + h], up = p => P(p[0], p[1], z), dn = p => P(p[0], p[1]);
    if (z > 0) { poly([up(D), up(C), dn(C), dn(D)], front); poly([up(B), up(C), dn(C), dn(B)], shade(front, 0.82)); }
    poly([up(A), up(B), up(C), up(D)], top);
    return { A: up(A), B: up(B), C: up(C), D: up(D) };
  }
  // a wall along the north (x→x+1) or west (y→y+1) edge of tile x,y
  function wall(x, y, side, z, face, cap) {
    const [a, b] = side === "n" ? [[x, y], [x + 1, y]] : [[x, y], [x, y + 1]];
    poly([P(...a, z), P(...b, z), P(...b), P(...a)], face);
    poly([P(...a, z), P(...b, z), P(b[0] + (side === "w" ? 0.15 : 0), b[1] + (side === "n" ? 0.15 : 0), z), P(a[0] + (side === "w" ? 0.15 : 0), a[1] + (side === "n" ? 0.15 : 0), z)], cap);
  }

  function details(it, f) {
    const c = f.C, b = f.B, a = f.A, d = f.D;
    const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
    if (it.kind === "desk" || it.kind === "console" || it.kind === "bench") { const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; px(m[0] - 6, m[1] - 13, 12, 9, "#1b2030"); px(m[0] - 5, m[1] - 12, 10, 6, it.kind === "console" ? "#3ddc97" : "#5a8fd8"); px(m[0] - 1, m[1] - 4, 2, 3, "#3b4456"); }
    if (it.kind === "rack") for (let k = 0; k < 7; k++) { const y0 = d[1] + 4 + k * 5, x0 = d[0] + 3 + k * 0; px(x0 + 2, y0, 2, 1, k % 3 ? "#3ddc97" : "#ffd166"); px(x0 + 6, y0 + 1, 2, 1, "#3ddc97"); }
    if (it.kind === "plant") { const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; px(m[0] - 5, m[1] - 12, 10, 8, "#34c88a"); px(m[0] - 3, m[1] - 16, 6, 5, "#3ddc97"); }
    if (it.kind === "wallscreen" || it.kind === "tv") px(d[0] + 3, d[1] + 3, Math.max(6, c[0] - d[0] - 6), 12, "#16324a");
    if (it.kind === "vending") for (let k = 0; k < 4; k++) px(d[0] + 4 + k * 3, d[1] + 6, 2, 3, ["#ffd166", "#3ddc97", "#8be9fd", "#ff9eb5"][k]);
    if (it.kind === "lift") { px(d[0] + 8, d[1] + 6, (c[0] - d[0]) - 16, WALL - 10, "#aab4c4"); px((d[0] + c[0]) / 2, d[1] + 6, 1, WALL - 10, "#7c8799"); px((d[0] + c[0]) / 2 - 3, d[1] + 2, 6, 2, "#ffd166"); }
    if (it.kind === "stairs") for (let k = 1; k < it.h * 3; k++) { const p = P(it.x, it.y + k / 3), q = P(it.x + it.w, it.y + k / 3); g.fillStyle = "#8f877a"; g.fillRect(Math.round(Math.min(p[0], q[0])), Math.round(Math.min(p[1], q[1]) + Math.abs(p[1] - q[1]) / 2), Math.round(Math.abs(q[0] - p[0])), 1); }
  }

  function bake(building, floor, items) {
    const W = floor.width, H = floor.height;
    off.width = (W + H) * TILE_W / 2 + 4; off.height = (W + H) * TILE_H / 2 + WALL + 4;
    ox = H * TILE_W / 2 + 2; oy = WALL + 2;
    g.clearRect(0, 0, off.width, off.height);
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { const r = regionAt(floor, x, y); if (r) tile(x, y, (FLOORS[r.kind] ?? FLOORS.corridor)[(x + y) % 2]); }
    const doorAt = new Set(floor.doors.map(d => `${d.x},${d.y},${d.side}`).concat(floor.doors.map(d => `${d.x + { e: 1, w: -1 }[d.side] | 0},${d.y + ({ s: 1, n: -1 }[d.side] | 0)},${{ n: "s", s: "n", e: "w", w: "e" }[d.side]}`)));
    const byCorner = new Map();
    for (const it of items) { const k = `${it.x + it.w - 1},${it.y + it.h - 1}`; byCorner.set(k, [...(byCorner.get(k) ?? []), it]); }
    // back to front: by x+y, so nearer things cover farther ones
    for (let s = 0; s <= W + H; s++) for (let x = 0; x <= s; x++) {
      const y = s - x;
      if (x >= W || y >= H) continue;
      const here = regionAt(floor, x, y);
      for (const side of ["n", "w"]) {
        const [nx, ny] = side === "n" ? [x, y - 1] : [x - 1, y], there = nx < 0 || ny < 0 ? null : regionAt(floor, nx, ny);
        if (there === here) continue;
        if (doorAt.has(`${x},${y},${side}`)) { // a doorway: two posts, and a card reader on restricted doors
          const d = floor.doors.find(o => (o.x === x && o.y === y && o.side === side) || (o.x === nx && o.y === ny));
          const a = P(x, y), b = side === "n" ? P(x + 1, y) : P(x, y + 1);
          g.fillStyle = "#6f5237"; g.fillRect(Math.round(a[0]) - 1, Math.round(a[1]) - LOW - 6, 2, LOW + 6); g.fillRect(Math.round(b[0]) - 1, Math.round(b[1]) - LOW - 6, 2, LOW + 6);
          if (d?.restricted) { g.fillStyle = "#ff6b6b"; g.fillRect(Math.round(b[0]) + 1, Math.round(b[1]) - 9, 2, 3); }
          continue;
        }
        const outer = !there;
        if (outer) wall(x, y, side, WALL, side === "n" ? "#9a5a48" : "#8a4f40", "#6b3a2f");
        else wall(x, y, side, LOW, "#e8e2d6", "#ffffff");
        if (outer && side === "n" && x % 3 === 1 && here?.kind !== "core") { // a window onto the city
          const p = P(x, y, WALL - 8);
          g.fillStyle = "#232b3d"; g.fillRect(Math.round(p[0]) + 2, Math.round(p[1]) + 1, TILE_W / 2 - 4, 24);
          g.fillStyle = "#f2a65a"; g.fillRect(Math.round(p[0]) + 3, Math.round(p[1]) + 2, TILE_W / 2 - 6, 9);
          g.fillStyle = "#5a6fb0"; g.fillRect(Math.round(p[0]) + 3, Math.round(p[1]) + 11, TILE_W / 2 - 6, 8);
        }
      }
      for (const it of byCorner.get(`${x},${y}`) ?? []) { const [h, top, front] = KIT[it.kind] ?? [10, "#9aa5b1", "#7c8799"]; details(it, box(it.x, it.y, it.w, it.h, h, top, front)); }
    }
    // the near outer edges: a low curb, so the cutaway reads as a building
    for (let x = 0; x < W; x++) poly([P(x, H, 3), P(x + 1, H, 3), P(x + 1, H), P(x, H)], "#6b3a2f");
    for (let y = 0; y < H; y++) poly([P(W, y, 3), P(W, y + 1, 3), P(W, y + 1), P(W, y)], "#5a3128");
  }

  return {
    // building, the floor to show, its furniture; labels are drawn sharp at screen size
    draw(building, floor, items) {
      const dpr = window.devicePixelRatio || 1, CW = Math.round(canvas.clientWidth * dpr), CH = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== CW || canvas.height !== CH) { canvas.width = CW; canvas.height = CH; key = ""; }
      const k = `${building.id}|${floor.id}|${CW}x${CH}`;
      if (k === key) return;
      key = k; cur = floor;
      bake(building, floor, items);
      const fit = Math.min((CW - 20 * dpr) / off.width, (CH - 20 * dpr) / off.height);
      scale = fit >= 1 ? Math.floor(fit * 2) / 2 : fit; // whole or half steps keep the pixels even
      dx = Math.round((CW - off.width * scale) / 2); dy = Math.round((CH - off.height * scale) / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#0a0d12"; ctx.fillRect(0, 0, CW, CH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, dx, dy, off.width * scale, off.height * scale);
      ctx.font = `600 ${Math.max(9, Math.min(12, 4.5 * scale)) * dpr}px system-ui, sans-serif`; ctx.textAlign = "center";
      for (const r of floor.regions) {
        if (r.kind === "corridor") continue;
        const [x, y] = P(r.x + r.w / 2, r.y + r.h / 2), sx = dx + x * scale, sy = dy + y * scale, t = r.name, w = ctx.measureText(t).width + 8 * dpr;
        ctx.fillStyle = "rgba(20,26,40,.72)"; ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 9 * dpr, w, 14 * dpr, 4 * dpr); ctx.fill();
        ctx.fillStyle = r.restricted ? "#ffb4a8" : "#f4f6fb"; ctx.fillText(t, sx, sy + 1.5 * dpr);
      }
      ctx.textAlign = "start";
    },
    get floor() { return cur; },
  };
}
