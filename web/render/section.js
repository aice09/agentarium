// Draws the whole building as a front cutaway, every floor at once (docs/STYLE_GUIDE.md): each floor is seen from the
// front and a little from above, rooms in a row along the back wall, a walkway with a railing in front, stairs and the
// lift in the middle. It only reads building data and furniture; it owns no rules. The building is baked once at native
// pixel size into an offscreen canvas; the camera scales it with smoothing off so pixels stay square.
// Prototype art: drawn in code until the sprite library (milestone 3).
import { regionAt, floorLabel } from "../world/building.js";

export const TX = 16, TD = 7, SK = 2, WALL = 64, SLAB = 14; // px per tile across, px up and right per tile of depth, heights
const ROOF = 34, STREET = 44, END = 14, MARGIN = 24;

const FINISH = {
  workspace: ["#c79a68", "#b98a5a"], studio: ["#c79a68", "#b98a5a"], corridor: ["#cfc8bb", "#c4bdb0"], lobby: ["#e4ddd0", "#d6cebf"], reception: ["#e4ddd0", "#d6cebf"],
  servers: ["#525a6e", "#4a5266"], noc: ["#3f475a", "#394052"], electrical: ["#525a6e", "#4a5266"], kitchen: ["#ece3d1", "#ddd2bd"], cafe: ["#c98f5f", "#bb8253"],
  lounge: ["#8a76b8", "#7f6bac"], library: ["#9a5a52", "#8f524a"], meeting: ["#6688b4", "#5e80ab"], garden: ["#79b860", "#6fac57"], lab: ["#dbe4ea", "#cfd9e0"],
  storage: ["#9a9ca2", "#8f9197"], loading: ["#9a9ca2", "#8f9197"], workshop: ["#9a9ca2", "#8f9197"], core: ["#d7cfc2", "#cbc3b5"], exit: ["#cfc8bb", "#c4bdb0"],
};
const PAINT = { servers: "#3a4256", noc: "#2f3648", electrical: "#3a4256", storage: "#8d8f94", loading: "#8d8f94", workshop: "#8d8f94", core: "#cfc6b8", exit: "#bfb7aa", garden: "#8fb6d8", library: "#7a4d45" };
// furniture: [height, top, front]; the right side is a shade of the front
const KIT = {
  desk: [11, "#d6a877", "#a87a4c"], bench: [12, "#eef2f6", "#b9c3cf"], table: [10, "#c79a68", "#8b6b4a"], console: [11, "#4a5466", "#343c4c"], chair: [7, "#4a5875", "#3b4456"],
  rack: [38, "#2f3646", "#20252f"], cooling: [26, "#eef2f6", "#c3ccd8"], ups: [22, "#3b4456", "#2a3142"], shelf: [26, "#9c7448", "#7a5636"],
  counter: [12, "#e0c39a", "#9c7448"], fridge: [30, "#f1f4f8", "#c9d1dc"], coffee: [16, "#3b4456", "#262c38"], vending: [30, "#d0533f", "#a8402f"], water: [18, "#e8eef5", "#c3ccd8"],
  couch: [8, "#d9a441", "#b8862f"], rug: [1, "#b85c50", "#a8524a"], plant: [8, "#de8f3d", "#c97a2b"], sign: [22, "#5ec8c0", "#3a8f88"],
  crate: [10, "#d6a877", "#b98a5a"], toolwall: [26, "#8b95a6", "#6b7587"], lift: [WALL, "#9aa5b5", "#b8c2cf"], extinguisher: [8, "#e04a3a", "#b33a2d"],
};
const shade = (h, k) => "#" + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0")).join("");

export function createSectionView(canvas) {
  const ctx = canvas.getContext("2d"), off = document.createElement("canvas"), g = off.getContext("2d");
  let baked = null, last = "", labels = [], floorsY = new Map(), floorBase = new Map();
  const view = { scale: 1, x: 0, y: 0 };
  let base = 0, H = 0; // the floor being drawn: screen y of its front edge, its depth in tiles
  const ox = MARGIN + END;
  const P = (x, d, z = 0) => [ox + x * TX + d * SK, base - d * TD - z];
  const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const dOf = y => H - 1 - y; // tile row (0 = back) → depth of its front edge

  // a box standing on the floor: right side, front, top
  function box(x0, y0, w, h, z, top, front) {
    const x1 = x0 + w, d0 = dOf(y0 + h - 1), d1 = d0 + h;
    if (z > 0) { poly([P(x1, d0), P(x1, d1), P(x1, d1, z), P(x1, d0, z)], shade(front, 0.8)); poly([P(x0, d0), P(x1, d0), P(x1, d0, z), P(x0, d0, z)], front); }
    poly([P(x0, d0, z), P(x1, d0, z), P(x1, d1, z), P(x0, d1, z)], top);
    return { f: P(x0, d0, z), fw: w * TX, d0, d1 };
  }

  function thing(it) {
    if (it.kind === "wallscreen" || it.kind === "tv") { // on the back wall, with a low cabinet under it
      const [bx, by] = P(it.x, H, 0);
      rect(bx + 2, by - 36, it.w * TX - 4, 20, "#1b2030"); rect(bx + 3, by - 35, it.w * TX - 6, 18, it.kind === "tv" ? "#2b5f8a" : "#16324a");
      for (let k = 0; k < it.w * 2; k++) rect(bx + 5 + k * 7, by - 31 + (k % 3) * 4, 5, 2, ["#3ddc97", "#ffd166", "#ff6b6b", "#8be9fd"][k % 4]);
      box(it.x, it.y, it.w, it.h, 5, "#4a5466", "#343c4c");
      return;
    }
    if (it.kind === "stairs") return stairs(it);
    const [z, top, front] = KIT[it.kind] ?? [10, "#9aa5b1", "#7c8799"];
    const b = box(it.x, it.y, it.w, it.h, z, top, front), [fx, fy] = b.f, w = b.fw;
    const mid = P(it.x + it.w / 2, b.d0 + (b.d1 - b.d0) * 0.6, z);
    switch (it.kind) {
      case "desk": case "console": case "bench": {
        const n = it.kind === "console" ? 2 : 1;
        for (let k = 0; k < n; k++) { const sx = mid[0] - 5 * n + k * 10; rect(sx, mid[1] - 9, 9, 8, "#1b2030"); rect(sx + 1, mid[1] - 8, 7, 5, it.kind === "console" ? "#3ddc97" : "#6fa8ff"); }
        rect(mid[0] - 1, mid[1] - 1, 2, 2, "#3b4456");
        break;
      }
      case "chair": rect(fx + 3, fy - 7, w - 6, 6, "#3b4456"); break;
      case "rack": for (let k = 0; k < 8; k++) { rect(fx + 2, fy + 3 + k * 4, w - 4, 3, "#3b4456"); rect(fx + 3 + (k % 3), fy + 4 + k * 4, 1, 1, k % 4 ? "#3ddc97" : "#ffd166"); rect(fx + 7, fy + 4 + k * 4, 1, 1, "#3ddc97"); } break;
      case "cooling": for (let k = 0; k < 6; k++) rect(fx + 2, fy + 4 + k * 3, w - 4, 1, "#9aa5b5"); break;
      case "ups": rect(fx + w / 2 - 2, fy + 5, 4, 7, "#ffd166"); break;
      case "shelf": for (let r = 0; r < 3; r++) for (let k = 0; k < w / 3 - 1; k++) rect(fx + 2 + k * 3, fy + 3 + r * 8, 2, 6, ["#ef6f6c", "#7aa2f7", "#3ddc97", "#ffd166", "#b388ff"][(r * 2 + k) % 5]); break;
      case "fridge": rect(fx + 1, fy + 10, w - 2, 1, "#aab4c4"); rect(fx + w - 4, fy + 4, 1, 4, "#7c8799"); break;
      case "coffee": rect(fx + 4, fy + 4, 6, 3, "#1b2030"); rect(fx + 11, fy + 2, 2, 2, "#ff6b6b"); rect(fx + 5, fy + 9, 4, 3, "#f4f6fb"); break;
      case "vending": rect(fx + 2, fy + 3, w - 7, 18, "#bfe6f5"); for (let k = 0; k < 8; k++) rect(fx + 3 + (k % 3) * 3, fy + 5 + Math.floor(k / 3) * 5, 2, 3, ["#ffd166", "#3ddc97", "#ff9eb5", "#7aa2f7"][k % 4]); break;
      case "water": rect(fx + 4, fy - 10, w - 8, 10, "#8be9fd"); rect(fx + 5, fy - 9, 3, 4, "#c8f4ff"); break;
      case "couch": rect(fx, fy - 6, w, 6, "#c99536"); break;
      case "plant": for (const [dx, dy, s, c] of [[0, -9, 9, "#2f9e6a"], [-4, -6, 7, "#34c88a"], [5, -7, 7, "#3ddc97"], [1, -13, 6, "#3ddc97"]]) rect(fx + w / 2 - s / 2 + dx, fy + dy, s, s - 1, c); break;
      case "sign": rect(fx + 3, fy + 4, w - 6, 10, "#1b2030"); rect(fx + 5, fy + 6, w - 10, 6, "#5ec8c0"); break;
      case "crate": rect(fx, fy + 4, w, 1, "#9c7448"); rect(fx + w / 2 - 1, fy, 2, z, "#e8d2a8"); break;
      case "toolwall": for (let k = 0; k < it.w * 3; k++) rect(fx + 3 + k * 5, fy + 5 + (k % 2) * 7, 2, 6, ["#ffd166", "#ef6f6c", "#dfe6ee"][k % 3]); break;
      case "lift": rect(fx + 4, fy + 6, w - 8, z - 6, "#c9d1dc"); rect(fx + w / 2, fy + 6, 1, z - 6, "#7c8799"); rect(fx + w / 2 - 5, fy + 1, 10, 4, "#1b2030"); rect(fx + w / 2 - 3, fy + 2, 6, 2, "#ffd166"); break;
      case "extinguisher": rect(fx + 5, fy - 3, 4, 3, "#1b2030"); break;
      case "table": rect(fx + 1, fy + z - 1, 2, 1, "#6f5237"); rect(fx + w - 3, fy + z - 1, 2, 1, "#6f5237"); break;
    }
  }

  // steps climbing toward the back, up to the floor above; a glass balustrade on the open side
  function stairs(it) {
    const n = it.h * 2, rise = (WALL + SLAB) / n, x0 = it.x, x1 = it.x + it.w, d0 = dOf(it.y + it.h - 1);
    for (let i = n - 1; i >= 0; i--) {
      const da = d0 + i / 2, db = da + 0.5, z = (i + 1) * rise;
      poly([P(x1, da), P(x1, db), P(x1, db, z), P(x1, da, z)], "#9e9587");
      poly([P(x0, da, z - rise), P(x1, da, z - rise), P(x1, da, z), P(x0, da, z)], "#b3aa9b");
      poly([P(x0, da, z), P(x1, da, z), P(x1, db, z), P(x0, db, z)], i % 2 ? "#e6dfd3" : "#ddd5c8");
    }
    g.globalAlpha = 0.25; poly([P(x1, d0, 0), P(x1, d0 + it.h, WALL + SLAB), P(x1, d0 + it.h, WALL + SLAB + 10), P(x1, d0, 10)], "#bfe6f5"); g.globalAlpha = 1;
  }

  // the front walls of the rooms: glass with a kick plate, wooden doors (steel with a red card reader where restricted)
  function roomFronts(f) {
    const y = f.height - 4, d = dOf(y);
    for (let x = 0; x < f.width; x++) {
      const r = regionAt(f, x, y);
      if (!r || r.kind === "corridor") continue;
      const door = f.doors.find(o => o.x === x && o.y === y && o.side === "s" && !o.outside), [gx, gy] = P(x, d, 0);
      if (door) {
        rect(gx, gy - 31, TX, 31, "#5b4a3a"); rect(gx + 1, gy - 30, TX - 2, 30, door.restricted ? "#9aa5b5" : "#a87a4c");
        rect(gx + TX - 4, gy - 16, 2, 2, "#ffd166"); if (door.restricted) rect(gx + TX + 1, gy - 20, 2, 4, "#ff6b6b");
        rect(gx, gy - WALL, TX, WALL - 31, "#e8e2d6");
        continue;
      }
      g.globalAlpha = 0.1; rect(gx, gy - WALL, TX, WALL, "#bfe6f5"); g.globalAlpha = 1;
      rect(gx, gy - 4, TX, 4, "#c9c1b3"); rect(gx, gy - WALL, TX, 2, "#c9c1b3"); if (x % 2 === 0) rect(gx, gy - WALL, 1, WALL, "#aab4c4");
    }
  }

  function floorBand(b, f, top) {
    const W = f.width, rooms = f.regions.filter(r => r.kind !== "corridor"), basement = f.level < 0;
    // back wall, room by room: paint, and windows onto the city (none below ground: pipes instead)
    for (const r of rooms) {
      const [bx, by] = P(r.x, H, 0), w = r.w * TX, c = PAINT[r.kind] ?? (r.restricted ? "#c8ccd4" : "#efe6d6");
      rect(bx, by - WALL, w, WALL, c); rect(bx, by - 3, w, 3, shade(c, 0.85));
      if (basement) { rect(bx, by - WALL + 6, w, 3, "#b3402f"); rect(bx, by - WALL + 11, w, 2, "#8a8f99"); continue; }
      for (let k = 1; k + 3 <= r.w - 1; k += 5) {
        if (!(b.top === f.id || ["lounge", "cafe", "garden", "lobby", "library", "studio", "meeting"].includes(r.kind) || k === 1)) continue;
        const wx = bx + k * TX, wy = by - WALL + 8, ww = 3 * TX - 4;
        rect(wx, wy, ww, 24, "#2a3349"); rect(wx + 1, wy + 1, ww - 2, 10, "#5a6fb0"); rect(wx + 1, wy + 11, ww - 2, 5, "#d98a6a"); rect(wx + 1, wy + 16, ww - 2, 7, "#f2a65a");
        for (let s = 0; s < 6; s++) { const h = 4 + ((s * 7 + k * 3 + r.x) % 9); rect(wx + 2 + s * (ww - 4) / 6, wy + 23 - h, (ww - 4) / 6 - 1, h, "#27304a"); }
        rect(wx + ww / 2, wy, 1, 24, "#2a3349");
      }
    }
    // floor tiles
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { const [a, c] = FINISH[regionAt(f, x, y)?.kind] ?? FINISH.corridor, d = dOf(y); poly([P(x, d), P(x + 1, d), P(x + 1, d + 1), P(x, d + 1)], (x + y) % 2 ? a : c); }
    poly([P(0, 0), P(0, H), P(0, H, WALL), P(0, 0, WALL)], "#d9cfbf"); // the inside of the left outer wall
    const byRow = new Map();
    for (const it of b.items.get(f.id)) byRow.set(it.y + it.h - 1, [...(byRow.get(it.y + it.h - 1) ?? []), it]);
    const front = H - 3; // first walkway row
    for (let y = 0; y < H; y++) {
      // partitions between rooms side by side, and the furniture whose front is on this row, left to right
      const row = [];
      for (let x = 1; x < W; x++) { const a = regionAt(f, x - 1, y), c = regionAt(f, x, y); if (a !== c && a?.kind !== "corridor" && c?.kind !== "corridor") row.push({ x, wall: true }); }
      for (const it of byRow.get(y) ?? []) row.push({ x: it.x, it });
      row.sort((a, c) => a.x - c.x).forEach(o => {
        if (o.it) return thing(o.it);
        const d = dOf(y);
        poly([P(o.x, d), P(o.x, d + 1), P(o.x, d + 1, WALL), P(o.x, d, WALL)], "#e8e2d6");
        if (y === front - 1) rect(P(o.x, d)[0] - 2, P(o.x, d, WALL)[1], 3, WALL, "#b9b0a2"); // the post at the front of a partition
      });
      if (y === front - 1) roomFronts(f);
    }
    // the walkway's front edge: a glass railing, except at street level where the entrance is
    if (b.ground !== f.id) for (let x = 0; x < W; x++) {
      const [rx, ry] = P(x, 0, 0);
      g.globalAlpha = 0.28; rect(rx, ry - 12, TX, 12, "#bfe6f5"); g.globalAlpha = 1;
      rect(rx, ry - 13, TX, 2, "#8b95a6"); if (x % 2 === 0) rect(rx, ry - 13, 1, 13, "#6b7587");
    } else { const e = f.doors.find(d => d.outside); if (e) { const [ex, ey] = P(e.x - 1, 0, 0); rect(ex, ey - 1, 3 * TX, 3, "#5b6577"); rect(ex + 4, ey + 1, 3 * TX - 8, 2, "#3b4456"); } }
    // ceiling lamps, warm
    for (const r of rooms) for (let k = 2; k < r.w - 1; k += 4) {
      const [lx, ly] = P(r.x + k, Math.max(4, H - 6), WALL);
      rect(lx, ly, 1, 5, "#6b7587"); rect(lx - 3, ly + 5, 7, 2, "#ffd27a");
      g.globalAlpha = 0.12; g.fillStyle = "#ffd27a"; g.beginPath(); g.ellipse(lx, ly + 14, 14, 9, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    }
    // the outside of the right outer wall, brick
    poly([P(W, 0, -SLAB), P(W, H, -SLAB), P(W, H, WALL), P(W, 0, WALL)], "#9a5a48");
    for (let z = -SLAB + 2; z < WALL; z += 4) for (let d = 0; d < H; d++) { const [bx, by] = P(W, d + ((z / 4) % 2) * 0.5, z); rect(bx, by, 1, 1, "#7d4638"); }
    // the slab under the floor
    poly([P(0, 0), P(W, 0), P(W, 0, -SLAB), P(0, 0, -SLAB)], "#8d8f94");
    rect(P(0, 0)[0], P(0, 0)[1], W * TX, 2, "#6f7176");
    // signs, drawn sharp later: one per room on its back wall, one per floor on the slab
    rooms.forEach((r, i) => { const [lx, ly] = P(r.x + r.w / 2, H, WALL - 2); labels.push({ kind: "room", x: lx, y: ly, w: r.w * TX - 4, text: r.name.toUpperCase(), tag: `${floorLabel(f)}-${String(i + 1).padStart(2, "0")}`, restricted: r.restricted }); });
    const [sx, sy] = P(0, 0, -SLAB / 2);
    labels.push({ kind: "floor", x: sx + 6, y: sy, text: `${f.name.toUpperCase()}${basement && rooms.some(r => r.restricted) ? " (RESTRICTED)" : ""}`, tag: floorLabel(f), level: f.level });
    floorsY.set(f.id, [top, base + SLAB]); floorBase.set(f.id, [base, H]);
  }

  function bake(b) {
    labels = []; floorsY = new Map(); floorBase = new Map();
    const order = [...b.floors].sort((a, c) => c.level - a.level);
    const W = Math.max(...b.floors.map(f => f.width)), depth = Math.max(...b.floors.map(f => f.height));
    off.width = ox + W * TX + depth * SK + END + MARGIN;
    off.height = ROOF + order.reduce((s, f) => s + f.height * TD + WALL + SLAB, 0) + STREET;
    // dusk sky and the city behind the building
    const sky = g.createLinearGradient(0, 0, 0, off.height); sky.addColorStop(0, "#2a3a6b"); sky.addColorStop(0.6, "#c7705a"); sky.addColorStop(1, "#f2a65a");
    g.fillStyle = sky; g.fillRect(0, 0, off.width, off.height);
    for (let x = 0; x < off.width; x += 18) { const h = 60 + ((x * 37) % 140); rect(x, off.height - STREET - h, 16, h, "#27304a"); for (let k = 0; k < h / 10; k++) if ((x + k) % 3 === 0) rect(x + 4 + (k % 2) * 6, off.height - STREET - h + 4 + k * 10, 2, 2, "#ffd166"); }
    // the building's left brick side, full height
    rect(MARGIN, ROOF - 6, END, off.height - STREET - ROOF + 6, "#9a5a48"); for (let y = ROOF; y < off.height - STREET; y += 4) rect(MARGIN + ((y / 4) % 2) * 3, y, END - 3, 1, "#7d4638");
    b.ground = order.filter(f => f.level > 0).at(-1)?.id; b.top = order[0].id;
    let top = ROOF;
    for (const f of order) { H = f.height; base = top + WALL + H * TD; floorBand(b, f, top); top = base + SLAB; }
    // the roof with a row of planters, and the street
    const t = order[0]; H = t.height; base = ROOF + WALL + H * TD;
    poly([P(0, H, WALL), P(t.width, H, WALL), P(t.width, H, WALL + 6), P(0, H, WALL + 6)], "#8d8f94"); // the parapet along the back of the roof
    for (let x = 2; x < t.width; x += 7) { const [px, py] = P(x, H, WALL + 6); rect(px, py - 8, 6, 8, "#3ddc97"); rect(px + 1, py - 2, 4, 2, "#c97a2b"); }
    const sy = off.height - STREET;
    rect(0, sy, off.width, 10, "#a7a39b"); rect(0, sy + 10, off.width, 2, "#6f7176"); rect(0, sy + 12, off.width, STREET - 12, "#3b4050");
    for (let x = 30; x < off.width; x += 90) { rect(x, sy - 6, 3, 8, "#2a3142"); rect(x - 1, sy - 8, 5, 2, "#ffd27a"); }
    for (let x = 0; x < off.width; x += 40) rect(x, sy + 26, 20, 2, "#e8e2d6");
  }

  // the whole building, or one floor, fitted to the canvas
  function fit(CW, CH, floorId) {
    // one floor fills the height (it may be wider than the screen: drag to look along it); the building fits whole
    const [t, bt] = floorsY.get(floorId) ?? [0, off.height], s = floorsY.has(floorId) ? Math.min(4, CH / (bt - t + 24)) : Math.min(CW / off.width, CH / off.height);
    view.scale = s >= 1 ? Math.floor(s * 2) / 2 : s; // whole or half steps keep the pixels even
    view.x = Math.round((CW - off.width * view.scale) / 2); view.y = Math.round(CH / 2 - ((t + bt) / 2) * view.scale);
  }

  // drag to pan, wheel to zoom at the pointer, double-click to fit again
  let drag = null;
  canvas.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY, view.x, view.y]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => { if (!drag) return; const k = window.devicePixelRatio || 1; view.x = drag[2] + (e.clientX - drag[0]) * k; view.y = drag[3] + (e.clientY - drag[1]) * k; });
  canvas.addEventListener("pointerup", () => { drag = null; });
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const k = window.devicePixelRatio || 1, mx = e.offsetX * k, my = e.offsetY * k, s = Math.max(0.25, Math.min(6, view.scale * (e.deltaY < 0 ? 1.25 : 0.8)));
    view.x = mx - (mx - view.x) * s / view.scale; view.y = my - (my - view.y) * s / view.scale; view.scale = s;
  }, { passive: false });
  canvas.addEventListener("dblclick", () => { last = ""; });

  return {
    // building data, furniture per floor (Map floor id -> items), and the floor to focus ("" for the whole building)
    // people: [{ floor, x, y, climb?, color, moving, simulated? }] in tiles (x, y may be between tiles while walking)
    draw(building, items, focus, people = [], now = 0) {
      const dpr = window.devicePixelRatio || 1, CW = Math.round(canvas.clientWidth * dpr), CH = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== CW || canvas.height !== CH) { canvas.width = CW; canvas.height = CH; last = ""; }
      if (building !== baked) { baked = building; bake({ ...building, items }); last = ""; } // a new building object = an edit
      const want = `${CW}x${CH}|${focus}`;
      if (want !== last) { fit(CW, CH, focus); last = want; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#0a0d12"; ctx.fillRect(0, 0, CW, CH);
      ctx.drawImage(off, view.x, view.y, off.width * view.scale, off.height * view.scale);
      // people, front rows last so they overlap the ones behind. shortcut: drawn over furniture, no occlusion until the sprite layer (M3/M4)
      const sc = view.scale;
      for (const p of [...people].sort((a, b) => a.y - b.y)) {
        const fb = floorBase.get(p.floor);
        if (!fb) continue;
        const [b0, Hf] = fb, d = Hf - 1 - p.y + 0.5, bob = p.moving ? Math.abs(Math.sin(now / 90 + p.x)) * 1.2 : 0;
        const x = view.x + (ox + (p.x + 0.5) * TX + d * SK) * sc, y = view.y + (b0 - d * TD - (p.climb ?? 0) * 18 - bob) * sc;
        ctx.globalAlpha = p.simulated ? 0.85 : 1;
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y, 4 * sc, 1.6 * sc, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2b2f3a"; ctx.fillRect(x - 2.5 * sc, y - 7 * sc, 2 * sc, 7 * sc); ctx.fillRect(x + 0.5 * sc, y - 7 * sc, 2 * sc, 7 * sc); // legs
        ctx.fillStyle = p.color; ctx.fillRect(x - 3.5 * sc, y - 16 * sc, 7 * sc, 10 * sc); // body
        ctx.fillStyle = "#f0c8a0"; ctx.fillRect(x - 2.5 * sc, y - 22 * sc, 5 * sc, 6 * sc); // head
        ctx.globalAlpha = 1;
      }
      const s = view.scale, fs = Math.max(8, Math.min(13, 4.2 * s)) * dpr;
      ctx.textBaseline = "middle";
      for (const l of labels) {
        const x = view.x + l.x * s, y = view.y + l.y * s;
        if (x < -300 || y < -40 || x > CW + 300 || y > CH + 40) continue;
        ctx.font = `700 ${fs}px system-ui, sans-serif`;
        let text = l.text, w = ctx.measureText(text).width, tw = ctx.measureText(l.tag).width;
        const pad = fs * 0.5, h = fs * 1.7;
        if (l.kind === "room") {
          // signs hang just under the ceiling and never get wider than their room: drop the number first, then shorten
          const room = l.w * s;
          if (w + tw + pad * 3 > room) tw = -pad;
          while (text.length > 3 && w + pad * 2 > room) { text = text.slice(0, -2) + "…"; w = ctx.measureText(text).width; }
          const total = w + Math.max(0, tw) + pad * (tw > 0 ? 3 : 2), x0 = x - total / 2, y0 = y;
          ctx.fillStyle = "rgba(18,22,34,.88)"; ctx.beginPath(); ctx.roundRect(x0, y0, total, h, fs * 0.35); ctx.fill();
          ctx.strokeStyle = l.restricted ? "#ff6b6b" : "#7c8cff"; ctx.lineWidth = Math.max(1, dpr); ctx.stroke();
          ctx.fillStyle = "#f4f6fb"; ctx.fillText(text, x0 + pad, y0 + h / 2);
          if (tw > 0) { ctx.fillStyle = l.restricted ? "#ff8f87" : "#9aa5ff"; ctx.fillText(l.tag, x0 + pad * 2 + w, y0 + h / 2); }
        } else {
          const badge = tw + pad * 2, y0 = y - h / 2;
          ctx.fillStyle = "rgba(18,22,34,.9)"; ctx.beginPath(); ctx.roundRect(x, y0, badge + w + pad * 2, h, fs * 0.35); ctx.fill();
          ctx.fillStyle = l.level < 0 ? "#d0533f" : "#6b5bd6"; ctx.beginPath(); ctx.roundRect(x, y0, badge, h, fs * 0.35); ctx.fill();
          ctx.fillStyle = "#ffffff"; ctx.fillText(l.tag, x + pad, y0 + h / 2); ctx.fillStyle = "#f4f6fb"; ctx.fillText(l.text, x + badge + pad, y0 + h / 2);
        }
      }
      // the building's name board
      const nx = view.x + (MARGIN + END + 8) * s, ny = view.y + 4 * s, name = building.name.toUpperCase();
      ctx.font = `800 ${fs * 1.5}px system-ui, sans-serif`;
      const nw = ctx.measureText(name).width;
      ctx.fillStyle = "rgba(18,22,34,.9)"; ctx.beginPath(); ctx.roundRect(nx, ny, nw + fs * 1.4, fs * 2.4, fs * 0.4); ctx.fill();
      ctx.strokeStyle = "#b388ff"; ctx.lineWidth = Math.max(1, dpr); ctx.stroke();
      ctx.fillStyle = "#f2c14e"; ctx.fillText(name, nx + fs * 0.7, ny + fs * 1.2);
      ctx.textBaseline = "alphabetic";
    },
  };
}
