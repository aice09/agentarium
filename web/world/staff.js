// Simulated staff (ADR 0008: kind "simulated", never shown as real agents): people who walk the building between rooms
// so navigation can be seen before real agents move in (milestone 6). Pure: rand and the clock come from the caller.
import { prepare, spotIn } from "./nav.js";
import { createCrowd, add, send, step } from "./crowd.js";

const ROLES = ["", "", "", "designer", "analyst", "maintenance"]; // maintenance holds every key
const COLORS = ["#e07a5f", "#3d85c6", "#81b29a", "#f2cc8f", "#b388ff", "#5ec8c0", "#d0533f", "#9aa5b5"];

export function createStaff(building, furniture, count, rand = Math.random) {
  const nav = prepare(building, furniture), crowd = createCrowd(nav), people = [];
  const rooms = building.floors.flatMap(f => f.regions.filter(r => r.kind !== "corridor" && r.kind !== "core" && r.kind !== "exit").map(r => r.id));
  for (let i = 0; i < count && rooms.length; i++) {
    const at = spotIn(nav, rooms[Math.floor(rand() * rooms.length)], Math.floor(rand() * 999));
    if (!at) continue;
    const id = `staff-${i + 1}`;
    add(crowd, id, at, { role: ROLES[i % ROLES.length], speed: 0.7 + rand() * 0.5 });
    people.push({ id, kind: "simulated", color: COLORS[i % COLORS.length], rest: rand() * 4000 });
  }
  return { nav, crowd, people, rooms, rand };
}

// move everyone along; whoever has arrived rests a few seconds, then picks a room (mostly on their own floor)
export function tickStaff(staff, ms) {
  const { crowd, nav, people, rooms, rand } = staff;
  step(crowd, ms);
  for (const p of people) {
    const w = crowd.walkers.get(p.id);
    if (!w || w.path.length || w.transit) continue;
    if ((p.rest -= ms) > 0) continue;
    p.rest = 3000 + rand() * 6000;
    const here = rooms.filter(r => r.startsWith(w.floor + ":")), pick = here.length && rand() < 0.7 ? here : rooms;
    const to = spotIn(nav, pick[Math.floor(rand() * pick.length)], Math.floor(rand() * 999));
    if (to) send(crowd, p.id, to); // false (a locked room for this role): they just rest again
  }
}
