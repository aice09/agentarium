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

// floor size presets: the width grows past these when a floor has more rooms than fit; height is the depth from front to back
export const SIZES = { small: [48, 10], medium: [64, 12], large: [80, 14] };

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
// The building is seen from the front as a cutaway (docs/STYLE_GUIDE.md): on every floor one row of rooms stands along
// the back wall and a 3-tile walkway with a railing runs along the front. The stairs and lift core sits in the middle and
// the emergency stairs at the right end, in the same place on every floor so they line up. Every room opens onto the walkway.
export function generate(config) {
  const specsOf = f => (f.rooms ?? TEMPLATES[f.template]?.rooms ?? TEMPLATES.office.rooms).map(([name, dept, kind, weight = 1, restricted = false]) => ({ name, dept, kind, weight, restricted }));
  const need = f => 12 + specsOf(f).reduce((s, r) => s + Math.max(4, Math.round(r.weight * 4)), 0); // core 8 + exit 4 + rooms
  // floors without their own width share one, so the building is a straight block like a real one
  const shared = Math.max(0, ...config.floors.filter(f => !f.width).map(f => Math.max(SIZES[f.size ?? "medium"][0], need(f))));
  const floors = [...config.floors].sort((a, b) => a.level - b.level).map(f => {
    const W = Math.max(24, Math.min(200, Math.round(f.width ? Math.max(f.width, need(f)) : shared)));
    const H = Math.max(8, Math.min(30, Math.round(f.height ?? SIZES[f.size ?? "medium"][1]))), RH = H - 3, cx = Math.floor(W / 2) - 4;
    const regions = [
      { id: `${f.id}:corridor`, name: "Walkway", kind: "corridor", x: 0, y: RH, w: W, h: 3 },
      { id: `${f.id}:core`, name: "Stairs and lift", kind: "core", x: cx, y: 0, w: 8, h: RH },
      { id: `${f.id}:exit`, name: "Emergency stairs", kind: "exit", x: W - 4, y: 0, w: 4, h: RH },
    ];
    const doors = [{ floor: f.id, x: cx + 1, y: RH - 1, side: "s" }, { floor: f.id, x: cx + 6, y: RH - 1, side: "s" }, { floor: f.id, x: W - 2, y: RH - 1, side: "s" }];
    const specs = specsOf(f), half = Math.ceil(specs.length / 2);
    [[specs.slice(0, half), 0, cx], [specs.slice(half), cx + 8, W - 4]].forEach(([row, from, to]) => {
      const total = row.reduce((s, r) => s + r.weight, 0) || 1, span = to - from;
      let x = from;
      row.forEach((r, i) => {
        const rw = i === row.length - 1 ? to - x : Math.max(3, Math.round(span * r.weight / total));
        const id = `${f.id}:${slug(r.name)}`;
        regions.push({ id, name: r.name, dept: r.dept, kind: r.kind, restricted: r.restricted, x, y: 0, w: rw, h: RH, capacity: capacity(r.kind, rw, RH) });
        doors.push({ floor: f.id, x: x + Math.floor(rw / 2), y: RH - 1, side: "s", restricted: r.restricted }); // in the front wall, onto the walkway
        x += rw;
      });
    });
    // the street entrance: through the front of the walkway on the lowest floor above ground
    if (f.level > 0 && !config.floors.some(o => o.level > 0 && o.level < f.level)) doors.push({ floor: f.id, x: 2, y: H - 1, side: "s", outside: true });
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
  return { id: config.id ?? slug(config.name ?? "building"), name: config.name ?? "Agentarium HQ", projection: "front-cutaway", floors, links };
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

// A building config from outside (the page, a saved file) made safe: known keys only, bounded sizes and strings.
// Returns { config } or { errors }. generate() + validate() then check that the building itself is sound.
export function cleanConfig(raw) {
  const errors = [], text = (v, max = 60) => String(v ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
  if (!raw || typeof raw !== "object") return { errors: ["the building must be an object"] };
  const floors = Array.isArray(raw.floors) ? raw.floors : [];
  if (!floors.length || floors.length > 20) errors.push("a building has 1 to 20 floors");
  const config = { name: text(raw.name) || "Agentarium HQ", description: text(raw.description, 200), floors: [] };
  const ids = new Set();
  floors.slice(0, 20).forEach((f, i) => {
    const level = Math.trunc(Number(f?.level));
    if (!Number.isFinite(level) || level === 0 || Math.abs(level) > 20) { errors.push(`floor ${i + 1}: level must be -20..-1 or 1..20`); return; }
    const id = level < 0 ? `b${-level}` : `l${level}`;
    if (ids.has(id)) { errors.push(`two floors on level ${level}`); return; }
    ids.add(id);
    const out = { id, level, name: text(f.name) || TEMPLATES[f.template]?.name || `Floor ${level}`, template: Object.hasOwn(TEMPLATES, f.template) ? f.template : "office" };
    if (Object.hasOwn(SIZES, f.size)) out.size = f.size;
    for (const k of ["width", "height"]) if (f[k] != null) { const n = Math.trunc(Number(f[k])); if (Number.isFinite(n)) out[k] = n; }
    if (Array.isArray(f.rooms)) {
      if (f.rooms.length > 30) errors.push(`${id}: at most 30 rooms on a floor`);
      out.rooms = f.rooms.slice(0, 30).map(r => (Array.isArray(r) ? r : [])).map(r => [text(r[0]) || "Room", text(r[1], 30) || "general", KINDS.includes(r[2]) ? r[2] : "workspace", Math.max(1, Math.min(5, Math.trunc(Number(r[3])) || 1)), r[4] === true]);
      if (!out.rooms.length) errors.push(`${id}: a floor needs at least one room`);
    }
    config.floors.push(out);
  });
  // floors stack without gaps, above ground from 1 and below from -1
  for (const f of config.floors) { const below = f.level - Math.sign(f.level); if (below && !ids.has(below < 0 ? `b${-below}` : `l${below}`)) errors.push(`no floor on level ${below}, under ${f.id}`); }
  // bound the work every search and every frame does: the walkable area of the whole building
  if (!errors.length) { const area = generate(config).floors.reduce((s, f) => s + f.width * f.height, 0); if (area > MAX_AREA) errors.push(`the building is too big: ${area} tiles, at most ${MAX_AREA}; use fewer or smaller floors`); }
  return errors.length ? { errors } : { config };
}

// Who loses their place if the building changes from `before` to `after`: people standing in a room whose floor is gone,
// or whose room (matched by floor and name) is not on the new floor. The editor lists them and asks before saving.
export function displaced(before, after, people) {
  return people.flatMap(p => {
    const f = before.floors.find(x => x.id === p.floor), r = f && regionAt(f, Math.round(p.x), Math.round(p.y));
    if (!r) return [];
    const g = after.floors.find(x => x.id === p.floor);
    if (!g) return [{ ...p, where: `${floorLabel(f)} ${f.name}`, why: "floor removed" }];
    if (r.kind === "corridor" || r.kind === "core" || r.kind === "exit" || g.regions.some(x => x.name === r.name)) return [];
    return [{ ...p, where: `${floorLabel(f)} ${r.name}`, why: "room removed" }];
  });
}

export const MAX_AREA = 30000; // about 17 medium floors full of rooms (the most the wizard offers)

export const KINDS = ["workspace", "meeting", "servers", "noc", "lab", "studio", "kitchen", "cafe", "lounge", "reception", "lobby", "library", "garden", "workshop", "storage", "loading", "electrical"];

export const floorLabel = f => (f.level < 0 ? `B${-f.level}` : `L${f.level}`);
