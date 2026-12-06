// People walking through the building. Each walker follows a path from nav.js one tile at a time and holds the tile it
// stands on and the tile it is stepping into, so two people never share a tile. When the next tile is taken it waits a
// moment, then looks for a way around; if there is none (a doorway, say) one of the two steps aside. Stairs and the lift
// take time and nobody teleports. Pure and clock-free: step(crowd, ms) is driven by the page or by a test.
import { findPath, free } from "./nav.js";

const TILE_MS = 320, PATIENCE = 900, STAIRS_MS = 2200, LIFT_MS = 2600;
const k = (floor, x, y) => `${floor}|${x},${y}`;

export const createCrowd = nav => ({ nav, walkers: new Map(), held: new Map() });

// someone appears at a free tile (arriving through the entrance or the lift is the caller's choice of tile)
export function add(crowd, id, at, opts = {}) {
  if (crowd.walkers.has(id)) return crowd.walkers.get(id);
  const tile = openNear(crowd, at) ?? at;
  const w = { id, floor: tile.floor, x: tile.x, y: tile.y, role: opts.role ?? "", speed: opts.speed ?? 1, path: [], goal: null, t: 0, waited: 0, facing: "front", transit: null, arrived: true };
  crowd.walkers.set(id, w);
  crowd.held.set(k(w.floor, w.x, w.y), id);
  return w;
}

export function remove(crowd, id) {
  const w = crowd.walkers.get(id);
  if (!w) return;
  for (const [t, who] of crowd.held) if (who === id) crowd.held.delete(t);
  crowd.walkers.delete(id);
}

// send someone somewhere. false when there is no way (wrong role, blocked target): they stay put
export function send(crowd, id, to) {
  const w = crowd.walkers.get(id);
  if (!w) return false;
  const path = findPath(crowd.nav, w.transit ? w.transit.to : w, to, w.role);
  if (!path) return false;
  w.goal = to; w.path = path.slice(1); w.arrived = !w.path.length; w.waited = 0;
  return true;
}

// the nearest free and unheld tile to a spot, on the same floor (for arrivals and for stepping aside)
function openNear(crowd, at, except) {
  for (let r = 0; r < 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = at.x + dx, y = at.y + dy;
    if (free(crowd.nav, at.floor, x, y) && !crowd.held.has(k(at.floor, x, y)) && k(at.floor, x, y) !== except) return { floor: at.floor, x, y };
  }
  return null;
}

// walk to the nearest free tile out of the way (not the tile someone needs), then carry on to the old goal, if any
function aside(crowd, w, keep) {
  const avoid = new Set([keep]);
  let best = null;
  for (let r = 1; r < 8 && !best; r++) for (let dx = -r; dx <= r && !best; dx++) for (let dy = -r; dy <= r && !best; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const t = { floor: w.floor, x: w.x + dx, y: w.y + dy }, tk = k(t.floor, t.x, t.y);
    if (tk === keep || crowd.held.has(tk) || !free(crowd.nav, t.floor, t.x, t.y)) continue;
    const p = findPath(crowd.nav, w, t, w.role, avoid);
    if (p && p.length > 1 && !crowd.held.has(k(p[1].floor, p[1].x, p[1].y))) best = p;
  }
  if (!best) return false;
  const rest = w.goal && !w.arrived ? (findPath(crowd.nav, best.at(-1), w.goal, w.role) ?? []).slice(1) : [];
  w.path = [...best.slice(1), ...rest]; w.arrived = false; w.waited = 0;
  if (!rest.length) w.goal = best.at(-1);
  return true;
}

export function step(crowd, ms) {
  for (const w of crowd.walkers.values()) {
    if (w.transit) { // on the stairs or in the lift
      w.transit.t += ms;
      if (w.transit.t < w.transit.ms) continue;
      const to = w.transit.to, there = crowd.held.get(k(to.floor, to.x, to.y));
      if (there && there !== w.id) { const near = openNear(crowd, to); if (!near) continue; w.path = [...(findPath(crowd.nav, near, w.goal, w.role) ?? []).slice(1)]; Object.assign(to, near); }
      w.floor = to.floor; w.x = to.x; w.y = to.y; w.transit = null; w.facing = "front";
      crowd.held.set(k(w.floor, w.x, w.y), w.id);
      continue;
    }
    const n = w.path[0];
    if (!n) { w.arrived = true; continue; }
    if (n.via) { // board the stairs or the lift: free the landing, travel, come out on the other floor
      crowd.held.delete(k(w.floor, w.x, w.y));
      w.transit = { via: n.via, from: { floor: w.floor, x: w.x, y: w.y }, to: { ...n }, t: 0, ms: n.via === "lift" ? LIFT_MS : STAIRS_MS * Math.abs(crowd.nav.order.indexOf(n.floor) - crowd.nav.order.indexOf(w.floor)) };
      w.path.shift();
      continue;
    }
    const nk = k(n.floor, n.x, n.y), owner = crowd.held.get(nk);
    if (owner && owner !== w.id) {
      w.waited += ms;
      if (w.waited < PATIENCE) continue;
      w.waited = PATIENCE / 2; // try again in a moment if nothing below works
      const other = crowd.walkers.get(owner);
      // someone standing still on my destination: stop next to it instead
      if (other?.arrived && w.goal && nk === k(w.goal.floor, w.goal.x, w.goal.y) && !w.path[1]) { const near = openNear(crowd, w.goal); if (near) send(crowd, w.id, near); continue; }
      // a way around the person in the way
      const around = findPath(crowd.nav, w, w.goal, w.role, new Set([nk]));
      if (around && around.length > 1 && !crowd.held.has(k(around[1].floor, around[1].x, around[1].y))) { w.path = around.slice(1); continue; }
      // nobody can pass: someone idle in the way steps aside; between two walkers, the later name does
      if (other?.arrived) aside(crowd, other, k(w.floor, w.x, w.y));
      else if (other && w.id > other.id) aside(crowd, w, nk);
      continue;
    }
    crowd.held.set(nk, w.id);
    w.waited = 0;
    w.t += ms * w.speed / TILE_MS;
    w.facing = n.x > w.x ? "right" : n.x < w.x ? "left" : n.y > w.y ? "front" : "back";
    if (w.t < 1) continue;
    w.t = 0;
    crowd.held.delete(k(w.floor, w.x, w.y));
    w.x = n.x; w.y = n.y; w.path.shift();
  }
}

// where to draw someone: between two tiles while walking, on the stairs while climbing, null while in the lift
export function position(w) {
  if (w.transit) {
    const p = Math.min(1, w.transit.t / w.transit.ms);
    if (w.transit.via === "lift") return null;
    return { floor: p < 0.5 ? w.transit.from.floor : w.transit.to.floor, x: w.transit.from.x, y: w.transit.from.y - 0.5, climb: p < 0.5 ? p * 2 : p * 2 - 2, facing: "back", moving: true };
  }
  const n = w.path[0], moving = !!n && !n.via && w.t > 0;
  return { floor: w.floor, x: moving ? w.x + (n.x - w.x) * w.t : w.x, y: moving ? w.y + (n.y - w.y) * w.t : w.y, facing: w.facing, moving };
}
