// The building model: floors made of rectangular regions (rooms, corridors, the stair and lift core) on a tile grid.
// Walls are thin: they sit on the edge between two tiles of different regions, and a door is an edge you may pass.
// Everything here is plain data and pure functions, so the page, the server and node tests share it.

// Floor templates: which rooms a floor of that purpose starts with. weight sets the share of the row a room gets.
// kind picks the furniture and the floor finish; restricted rooms are only open to the roles listed in ACCESS.
export const TEMPLATES = {
  infrastructure: { name: "Infrastructure and Facilities", rooms: [
    ["Data Center", "infra", "servers", 3, true], ["Network Operations", "infra", "noc", 2, true], ["Ceph and Distributed Storage", "infra", "servers", 2, true],
    ["GPU Infrastructure", "infra", "servers", 2, true], ["AI Compute Laboratory", "infra", "lab", 2, true],
    ["Makerspace", "facilities", "workshop", 2], ["Equipment Storage", "facilities", "storage", 1], ["Maintenance Room", "facilities", "workshop", 1],
    ["UPS and Electrical Room", "facilities", "electrical", 1, true], ["Loading and Service Area", "facilities", "loading", 2]] },
  collaboration: { name: "Business and Collaboration", rooms: [
    ["Reception", "business", "reception", 2], ["Main Lobby", "business", "lobby", 3], ["Meeting Room A", "business", "meeting", 1], ["Meeting Room B", "business", "meeting", 1],
    ["Conference Room", "business", "meeting", 2], ["Planning / OKR Room", "product", "meeting", 1], ["Product Management", "product", "workspace", 2],
    ["Café", "amenities", "cafe", 2], ["Kitchen and Pantry", "amenities", "kitchen", 1], ["Wellness Room", "amenities", "lounge", 1],
    ["Game Room", "amenities", "lounge", 1], ["Employee Lounge", "amenities", "lounge", 2]] },
  engineering: { name: "Engineering and Operations", rooms: [
    ["Engineering Department", "engineering", "workspace", 3], ["Main Developer Workspace", "engineering", "workspace", 3], ["SRE and Infrastructure Operations", "operations", "workspace", 2],
    ["Security Operations Center", "security", "noc", 2, true], ["QA and Testing Laboratory", "qa", "lab", 2], ["Integration Laboratory", "engineering", "lab", 2],
    ["DevOps Workspace", "operations", "workspace", 2], ["Technical Support", "support", "workspace", 1]] },
  research: { name: "Research and Innovation", rooms: [
    ["AI Laboratory", "research", "lab", 3], ["Research and Development", "research", "workspace", 2], ["Data Science Department", "data", "workspace", 2],
    ["ML Platform Department", "ml-platform", "workspace", 2], ["Innovation Studio", "research", "studio", 2], ["Research Library", "research", "library", 1],
    ["Rooftop Garden", "amenities", "garden", 2]] },
  office: { name: "Main Office", rooms: [
    ["Reception", "business", "reception", 1], ["Open Office", "engineering", "workspace", 3], ["Meeting Room", "business", "meeting", 1],
    ["Kitchen", "amenities", "kitchen", 1], ["Server Room", "infra", "servers", 1, true], ["Lounge", "amenities", "lounge", 1]] },
};

// who may open a restricted door: role keywords per department. everyone else walks around.
export const ACCESS = { infra: /devops|\bsre\b|kube|infra|cloud|platform|network|storage|linux|maintenance|security/, security: /secur|audit|pentest|complian/, facilities: /maintenance|devops|\bsre\b|infra/ };
export const mayEnter = (room, role) => !room.restricted || !!ACCESS[room.dept]?.test(String(role).toLowerCase());

export const SIZES = { small: [40, 20], medium: [56, 24], large: [72, 28] };

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// The default plan for a number of basement and above-ground floors; the wizard starts from this and the user edits it.
export function defaultFloors(basements = 1, above = 3) {
  const up = ["collaboration", "engineering", "research", "office"], down = ["infrastructure", "infrastructure"];
  return [
    ...Array.from({ length: basements }, (_, i) => ({ level: -(basements - i), template: down[Math.min(down.length - 1, basements - 1 - i)] })),
    ...Array.from({ length: above }, (_, i) => ({ level: i + 1, template: above === 1 ? "office" : up[Math.min(up.length - 1, i)] })),
  ].map(f => ({ ...f, id: f.level < 0 ? `b${-f.level}` : `l${f.level}`, name: TEMPLATES[f.template].name, size: "medium" }));
}

// Build the floors from a config: { id, name, floors: [{ id, name, level, template, size | width+height, rooms? }] }.
// Every floor gets the same core (lift + stairs) at the left end and an emergency stair at the right end, so floors line up
// vertically; a 2-tile corridor runs along the middle and every room opens onto it.
export function generate(config) {
  const floors = [...config.floors].sort((a, b) => a.level - b.level).map(f => {
    const [w, h] = f.width && f.height ? [f.width, f.height] : SIZES[f.size ?? "medium"];
    const W = Math.max(24, Math.min(160, Math.round(w))), H = Math.max(14, Math.min(60, Math.round(h))), cy = Math.floor(H / 2) - 1;
    const regions = [
      { id: `${f.id}:core`, name: "Lift and stairs", kind: "core", x: 0, y: 0, w: 6, h: H },
      { id: `${f.id}:corridor`, name: "Corridor", kind: "corridor", x: 6, y: cy, w: W - 10, h: 2 },
      { id: `${f.id}:exit`, name: "Emergency stairs", kind: "exit", x: W - 4, y: 0, w: 4, h: H },
    ];
    const doors = [{ floor: f.id, x: 5, y: cy, side: "e" }, { floor: f.id, x: 5, y: cy + 1, side: "e" }, { floor: f.id, x: W - 5, y: cy, side: "e" }, { floor: f.id, x: W - 5, y: cy + 1, side: "e" }];
    const specs = (f.rooms ?? TEMPLATES[f.template]?.rooms ?? TEMPLATES.office.rooms).map(([name, dept, kind, weight = 1, restricted = false]) => ({ name, dept, kind, weight, restricted }));
    const half = Math.ceil(specs.length / 2);
    [[specs.slice(0, half), 0, cy, -1], [specs.slice(half), cy + 2, H - cy - 2, 1]].forEach(([row, y, rh, dir]) => {
      const total = row.reduce((s, r) => s + r.weight, 0), span = W - 10;
      let x = 6;
      row.forEach((r, i) => {
        const rw = i === row.length - 1 ? 6 + span - x : Math.max(3, Math.round(span * r.weight / total));
        const id = `${f.id}:${slug(r.name)}`;
        regions.push({ id, name: r.name, dept: r.dept, kind: r.kind, restricted: r.restricted, x, y, w: rw, h: rh, capacity: capacity(r.kind, rw, rh) });
        // the door: on the corridor side, in the middle of the room's width
        doors.push({ floor: f.id, x: x + Math.floor(rw / 2), y: dir < 0 ? y + rh - 1 : y, side: dir < 0 ? "s" : "n", restricted: r.restricted });
        x += rw;
      });
    });
    if (f.level === 1 || (f.level > 0 && !config.floors.some(o => o.level > 0 && o.level < f.level))) {
      // the street entrance: through the outer wall of the first room on the lower side (the lobby on a collaboration floor)
      const lobby = regions.find(r => r.y === cy + 2 && r.x === 6);
      if (lobby) doors.push({ floor: f.id, x: lobby.x + 1, y: H - 1, side: "s", outside: true });
    }
    return { id: f.id, name: f.name, level: f.level, template: f.template, width: W, height: H, regions, doors };
  });
  // vertical connectors: the lift stops everywhere, the stairs and the emergency stairs join each pair of floors in turn
  const links = [];
  floors.forEach((f, i) => {
    if (!i) return;
    const g = floors[i - 1];
    links.push({ kind: "stairs", from: `${g.id}:core`, to: `${f.id}:core` }, { kind: "emergency", from: `${g.id}:exit`, to: `${f.id}:exit` });
  });
  if (floors.length > 1) links.push({ kind: "lift", stops: floors.map(f => `${f.id}:core`) });
  return { id: config.id ?? slug(config.name ?? "building"), name: config.name ?? "Agentarium HQ", projection: "isometric", floors, links };
}

const capacity = (kind, w, h) => ({ workspace: Math.floor(w / 3) * Math.floor((h - 2) / 3), meeting: 2 * (w - 2), servers: 2, noc: Math.floor(w / 2) }[kind] ?? Math.max(2, Math.floor(w * h / 12)));

// which region a tile belongs to (later regions are not allowed to overlap earlier ones, see validate)
export function regionAt(floor, x, y) {
  for (const r of floor.regions) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r;
  return null;
}

const STEP = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const edge = (x, y, side) => { const [dx, dy] = STEP[side]; return [x, y, x + dx, y + dy].join(","); };

const EDGES = new WeakMap(); // floor -> door edges, built once (shortcut: rebuild the floor object after editing its doors)

// Can someone step from (x,y) one tile in direction side? Same region: yes. Across a wall: only through a door.
export function passable(floor, x, y, side, role = "") {
  const [dx, dy] = STEP[side], a = regionAt(floor, x, y), b = regionAt(floor, x + dx, y + dy);
  if (!a || !b) return false;
  if (a === b) return true;
  if (!EDGES.has(floor)) EDGES.set(floor, new Map(floor.doors.filter(d => !d.outside).flatMap(d => [[edge(d.x, d.y, d.side), d], [edge(d.x + STEP[d.side][0], d.y + STEP[d.side][1], { n: "s", s: "n", e: "w", w: "e" }[d.side]), d]])));
  const door = EDGES.get(floor).get(edge(x, y, side));
  return !!door && (!(a.restricted || b.restricted) || mayEnter(a.restricted ? a : b, role));
}

// Every region a walker with this role can reach from a start region, across floors (stairs, lift).
export function reachable(building, startId, role = "") {
  const byId = new Map(building.floors.flatMap(f => f.regions.map(r => [r.id, { f, r }])));
  const seen = new Set([startId]), queue = [startId];
  while (queue.length) {
    const id = queue.shift(), { f, r } = byId.get(id);
    // flood the tiles of this region and see which neighbouring regions a door lets us into
    for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) for (const side of "nsew") {
      if (!passable(f, x, y, side, role)) continue;
      const n = regionAt(f, x + STEP[side][0], y + STEP[side][1]);
      if (!seen.has(n.id)) { seen.add(n.id); queue.push(n.id); }
    }
    for (const l of building.links) {
      const ends = l.stops ?? [l.from, l.to];
      if (ends.includes(id)) for (const e of ends) if (!seen.has(e)) { seen.add(e); queue.push(e); }
    }
  }
  return seen;
}

// Problems with a building, as readable strings. An empty list means it is sound.
export function validate(building) {
  const errors = [], ids = new Set();
  if (!building.floors?.length) return ["the building has no floors"];
  const levels = building.floors.map(f => f.level);
  if (new Set(levels).size !== levels.length) errors.push("two floors share a level");
  for (const f of building.floors) {
    for (const r of f.regions) {
      if (ids.has(r.id)) errors.push(`${r.id}: id used twice`);
      ids.add(r.id);
      if (r.w < 1 || r.h < 1 || r.x < 0 || r.y < 0 || r.x + r.w > f.width || r.y + r.h > f.height) errors.push(`${r.id}: outside its floor`);
    }
    for (let x = 0; x < f.width; x++) for (let y = 0; y < f.height; y++) {
      const hits = f.regions.filter(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      if (hits.length > 1) { errors.push(`${f.id}: ${hits.map(h => h.id).join(" and ")} overlap at ${x},${y}`); x = f.width; break; }
    }
    for (const d of f.doors) {
      const a = regionAt(f, d.x, d.y), b = regionAt(f, d.x + STEP[d.side][0], d.y + STEP[d.side][1]);
      if (d.outside ? !a || b : !a || !b || a === b) errors.push(`${f.id}: the door at ${d.x},${d.y} (${d.side}) is not in a wall between two rooms`);
    }
  }
  const entrance = building.floors.flatMap(f => f.doors.filter(d => d.outside).map(d => regionAt(f, d.x, d.y)))[0];
  if (!entrance) errors.push("the building has no street entrance");
  else {
    // with every key (a maintenance tech can open every restricted door) all rooms must be reachable from the street
    const all = reachable(building, entrance.id, "maintenance security");
    for (const id of ids) if (!all.has(id)) errors.push(`${id}: cannot be reached from the entrance`);
  }
  return errors;
}

export const floorLabel = f => (f.level < 0 ? `B${-f.level}` : `L${f.level}`);
