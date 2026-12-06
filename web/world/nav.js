// Finding a way through the building: A* over floor tiles, where a step is allowed only if the building says so
// (same room, or through a door the walker may open) and the tile is not covered by furniture. Floors are joined at
// the core: the stair landing and the lift door of each floor are linked to the other floors, so one search covers
// the whole building. Pure: the page, the simulation and the tests share it.
import { passable, regionAt } from "./building.js";

const STEP = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const WALKABLE = new Set(["rug", "stairs"]); // furniture you can walk on
const STAIRS_COST = 10, LIFT_WAIT = 8, LIFT_PER_FLOOR = 2;

// what the walker needs to know about one floor: blocked tiles, and where the stairs and the lift are boarded
export function prepare(building, furniture) {
  const floors = new Map();
  for (const f of building.floors) {
    const blocked = new Set(), items = furniture.get(f.id) ?? [];
    for (const it of items) if (!WALKABLE.has(it.kind)) for (let x = it.x; x < it.x + it.w; x++) for (let y = it.y; y < it.y + it.h; y++) blocked.add(`${x},${y}`);
    const core = f.regions.find(r => r.kind === "core");
    const stairs = items.find(it => it.kind === "stairs" && it.room === core?.id), lift = items.find(it => it.kind === "lift" && it.room === core?.id);
    // stand at the foot of the stairs (the tile in front of them) and in front of the lift doors
    const landing = stairs && { x: stairs.x + 1, y: stairs.y + stairs.h }, liftDoor = lift && { x: lift.x + 1, y: lift.y + lift.h };
    floors.set(f.id, { f, blocked, landing, liftDoor });
  }
  const order = [...building.floors].sort((a, b) => a.level - b.level).map(f => f.id);
  return { building, floors, order };
}

export const free = (nav, floor, x, y) => { const F = nav.floors.get(floor); return !!F && !!regionAt(F.f, x, y) && !F.blocked.has(`${x},${y}`); };

// neighbours of a node with their cost: four steps on the floor, plus stairs and lift where this tile boards them
function* next(nav, node, role, avoid) {
  const F = nav.floors.get(node.floor);
  for (const side of "nsew") {
    const x = node.x + STEP[side][0], y = node.y + STEP[side][1];
    if (!F.blocked.has(`${x},${y}`) && !avoid?.has(`${node.floor}|${x},${y}`) && passable(F.f, node.x, node.y, side, role)) yield [{ floor: node.floor, x, y }, 1];
  }
  const i = nav.order.indexOf(node.floor);
  if (F.landing && node.x === F.landing.x && node.y === F.landing.y) for (const j of [i - 1, i + 1]) {
    const G = nav.floors.get(nav.order[j]);
    if (G?.landing) yield [{ floor: G.f.id, ...G.landing, via: "stairs" }, STAIRS_COST];
  }
  if (F.liftDoor && node.x === F.liftDoor.x && node.y === F.liftDoor.y) for (let j = 0; j < nav.order.length; j++) {
    const G = nav.floors.get(nav.order[j]);
    if (j !== i && G.liftDoor) yield [{ floor: G.f.id, ...G.liftDoor, via: "lift" }, LIFT_WAIT + LIFT_PER_FLOOR * Math.abs(j - i)];
  }
}

// A path from one tile to another as a list of { floor, x, y, via? } (via marks a ride or a climb to that tile),
// or null when there is none for this role: a wall, a locked door, furniture in the way, or a place that is not a floor.
// limit: nodes to expand before giving up, so one search can never stall a frame
export function findPath(nav, from, to, role = "", avoid = null, limit = 40000) { // avoid: Set of "floor|x,y" to treat as blocked this time
  if (!free(nav, from.floor, from.x, from.y) || !free(nav, to.floor, to.x, to.y)) return null;
  const key = n => `${n.floor}|${n.x},${n.y}`, goal = key(to);
  const h = n => (n.floor === to.floor ? Math.abs(n.x - to.x) + Math.abs(n.y - to.y) : 0);
  const open = heap(), came = new Map(), best = new Map([[key(from), 0]]);
  open.push({ node: { floor: from.floor, x: from.x, y: from.y }, g: 0, f: h(from) });
  while (open.size() && limit-- > 0) {
    const { node, g } = open.pop(), id = key(node);
    if (id === goal) {
      const out = [node];
      for (let c = id; came.has(c);) { const p = came.get(c); out.unshift(p.node); c = p.id; }
      return out;
    }
    if (g > best.get(id)) continue;
    for (const [n, cost] of next(nav, node, role, avoid)) {
      const nid = key(n), ng = g + cost;
      if (ng >= (best.get(nid) ?? Infinity)) continue;
      best.set(nid, ng); came.set(nid, { id, node }); open.push({ node: n, g: ng, f: ng + h(n) });
    }
  }
  return null;
}

// a binary heap on f, the A* queue
function heap() {
  const a = [];
  const up = i => { while (i) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } };
  const down = i => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) return; [a[m], a[i]] = [a[i], a[m]]; i = m; } };
  return { size: () => a.length, push: x => { a.push(x); up(a.length - 1); }, pop: () => { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; down(0); } return top; } };
}

// a free tile in a room to walk to: its seats first (the tile in front of a desk), then any free tile, nearest the door last
export function spotIn(nav, roomId, seed = 0) {
  const floorId = roomId.split(":")[0], F = nav.floors.get(floorId), r = F?.f.regions.find(x => x.id === roomId);
  if (!r) return null;
  const tiles = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!F.blocked.has(`${x},${y}`)) tiles.push({ floor: floorId, x, y });
  return tiles.length ? tiles[Math.abs(seed) % tiles.length] : null;
}
