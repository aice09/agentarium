// What stands in each room, as plain data: { kind, x, y, w, h } in tiles. Furniture blocks the tiles it covers.
// The rules keep the row along the door wall free (d = 0), so every free tile stays reachable; tests check it.
import { regionAt } from "./building.js";

// d = tiles away from the door wall, c = tiles along it; at() turns them into floor coordinates
function frame(r, floor) {
  // a room's own door is listed on one of its tiles: "s" means it is in the room's bottom wall, "n" in its top wall
  const door = floor.doors.find(o => !o.outside && regionAt(floor, o.x, o.y) === r);
  const flip = door?.side === "s";
  const at = (c, d, w = 1, h = 1) => ({ x: r.x + c, y: flip ? r.y + r.h - d - h : r.y + d, w, h });
  return { at, depth: r.h, len: r.w };
}

export function furnish(floor) {
  const items = [];
  for (const r of floor.regions) {
    const { at, depth: D, len: N } = frame(r, floor), put = (kind, c, d, w = 1, h = 1) => {
      if (c < 0 || d < 1 || c + w > N || d + h > D) return;
      const it = { kind, room: r.id, ...at(c, d, w, h) };
      if (items.some(o => o.x < it.x + it.w && it.x < o.x + o.w && o.y < it.y + it.h && it.y < o.y + o.h)) return; // first come, first served
      items.push(it);

    };
    const far = D - 1;
    switch (r.kind) {
      case "workspace": case "lab": case "studio": case "noc": {
        const desk = { workspace: "desk", lab: "bench", studio: "table", noc: "console" }[r.kind];
        if (r.kind === "noc") for (let c = 1; c + 3 <= N - 1; c += 4) put("wallscreen", c, far, 3, 1);
        for (let d = r.kind === "noc" ? far - 2 : far - 1; d >= 2; d -= 3) for (let c = 1; c + 2 <= N - 1; c += 3) { put(desk, c, d, 2, 1); put("chair", c, d - 1); }
        put("plant", N - 1, far); put("shelf", 0, far);
        break;
      }
      case "servers": for (let c = 1; c < N - 1; c += 2) for (let d = 2; d + 3 <= D; d += 4) put("rack", c, d, 1, 3); put("cooling", N - 1, far); break;
      case "electrical": for (let c = 0; c < N; c += 2) put("ups", c, far); break;
      case "meeting": put("table", 2, 2, N - 4, Math.max(1, Math.min(3, D - 4))); for (let c = 2; c < N - 2; c += 2) { put("chair", c, 1); put("chair", c, 2 + Math.max(1, Math.min(3, D - 4))); } put("wallscreen", Math.floor(N / 2) - 1, far, 2, 1); break;
      case "kitchen": case "cafe":
        put("fridge", 0, far); put("counter", 1, far, Math.max(1, N - 4), 1); put("coffee", N - 3, far); put("vending", N - 2, far); put("water", N - 1, far);
        for (let c = 1; c + 2 <= N; c += 4) for (let d = 2; d < far - 1; d += 3) { put("table", c, d, 2, 1); put("chair", c + 2, d); }
        break;
      case "lounge": put("couch", 1, far - 2, Math.min(4, N - 2), 1); put("tv", 1, far, Math.min(4, N - 2), 1); put("plant", 0, far); put("plant", N - 1, far); if (D > 6) put("rug", 1, 2, Math.min(4, N - 2), 2); break;
      case "reception": put("counter", 1, far - 2, Math.max(1, N - 2), 1); put("chair", 2, far - 1); put("plant", 0, far); put("plant", N - 1, far); break;
      case "lobby": for (let c = 1; c < N - 1; c += 3) put("plant", c, far); put("couch", 1, 3, Math.min(3, N - 2), 1); put("sign", N - 2, far); break;
      case "library": for (let d = 2; d < D; d += 2) for (let c = 0; c + 2 <= N; c += 3) put("shelf", c, d, 2, 1); break;
      case "garden": for (let c = 0; c < N; c += 2) for (let d = 2; d < D; d += 3) put("plant", c, d); put("bench", 1, 1, 2, 1); break;
      case "workshop": put("bench", 0, far, Math.min(3, N), 1); put("toolwall", N - 2, far, 2, 1); put("crate", 0, 2); break;
      case "storage": case "loading": for (let c = 0; c < N; c += 2) for (let d = 2; d < D; d += 2) put("crate", c, d); break;
      // the stairs climb toward the back on the left of the core; the lift stands at the back on the right
      case "core": items.push({ kind: "stairs", room: r.id, x: r.x, y: r.y + 1, w: 3, h: Math.max(1, r.h - 2) }, { kind: "lift", room: r.id, x: r.x + 5, y: r.y, w: 3, h: 2 }); break;
      case "exit": items.push({ kind: "stairs", room: r.id, x: r.x + 1, y: r.y + 1, w: 2, h: Math.max(1, r.h - 3) }, { kind: "extinguisher", room: r.id, x: r.x + 3, y: r.y + r.h - 2, w: 1, h: 1 }); break;
    }
  }
  return items;
}
