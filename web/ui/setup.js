// The building setup wizard, which is also the editor: name the building, choose the floors (basements and above ground,
// each with a name, a template and a size), adjust each floor's rooms, then review. Review runs the same checks as the
// server (cleanConfig, generate, validate) and lists everyone a change would displace; saving those needs a tick first.
// DOM only through createElement and textContent.
import { TEMPLATES, SIZES, KINDS, cleanConfig, generate, validate, displaced, floorLabel } from "../world/building.js";

const STEPS = ["Building", "Floors", "Rooms", "Review"];
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
};
const label = (text, input) => h("label", { className: "f" }, h("span", {}, text), input);
const select = (options, value, onchange) => h("select", { onchange: e => onchange(e.target.value) }, options.map(([v, t]) => h("option", { value: v, textContent: t, selected: v === value })));
const id = level => (level < 0 ? `b${-level}` : `l${level}`);

// opts: { config (current, or null for a first setup), building (current generated), people [{id,label,floor,x,y}], save(config) → Promise<string|null error> }
export function openSetup(opts) {
  const draft = structuredClone(opts.config ?? { name: "Agentarium HQ", description: "", floors: [{ level: -1, template: "infrastructure" }, { level: 1, template: "collaboration" }, { level: 2, template: "engineering" }, { level: 3, template: "research" }] });
  for (const f of draft.floors) { f.name ??= TEMPLATES[f.template]?.name ?? `Floor ${f.level}`; f.size ??= "medium"; }
  let step = opts.config ? 1 : 0, roomsOf = draft.floors.find(f => f.level > 0)?.level ?? draft.floors[0].level, ack = false, ackFor = "";
  const body = h("div", { className: "body" }), nav = h("nav", { className: "steps" }), err = h("p", { className: "err", role: "alert" });
  const back = h("button", { type: "button", textContent: "back", onclick: () => go(step - 1) });
  const next = h("button", { type: "button", className: "primary", onclick: () => (step < 3 ? go(step + 1) : save()) });
  const dlg = h("dialog", { className: "setup", ariaLabel: opts.config ? "Edit the building" : "Set up the building" },
    h("h2", { textContent: opts.config ? "Edit the building" : "Set up your building" }), nav, body, err,
    h("footer", {}, h("button", { type: "button", textContent: "cancel", onclick: () => dlg.close() }), h("span", { className: "gap" }), back, next));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);

  const sorted = () => draft.floors.sort((a, b) => b.level - a.level);
  const counts = () => [draft.floors.filter(f => f.level < 0).length, draft.floors.filter(f => f.level > 0).length];
  // keep the floors already set up, add or drop at the top (above ground) or the bottom (basements)
  function setCounts(under, above) {
    draft.floors = draft.floors.filter(f => (f.level < 0 ? -f.level <= under : f.level <= above));
    for (let l = 1; l <= above; l++) if (!draft.floors.some(f => f.level === l)) draft.floors.push({ level: l, template: "office", name: TEMPLATES.office.name, size: "medium" });
    for (let l = 1; l <= under; l++) if (!draft.floors.some(f => f.level === -l)) draft.floors.push({ level: -l, template: "infrastructure", name: TEMPLATES.infrastructure.name, size: "medium" });
  }
  // swap with the neighbour on the same side of the ground: the floors keep their contents, they change level
  function move(f, dir) {
    const other = draft.floors.find(g => g.level === f.level + dir);
    if (other) { other.level = f.level; f.level += dir; }
  }
  const room = f => (f.rooms ??= structuredClone(TEMPLATES[f.template]?.rooms ?? TEMPLATES.office.rooms));
  function check() {
    const { config, errors } = cleanConfig(draft);
    if (errors) return { errors };
    const b = generate(config), problems = validate(b);
    return problems.length ? { errors: problems } : { config, b, moved: opts.building ? displaced(opts.building, b, opts.people ?? []) : [] };
  }

  const pages = [
    () => [
      label("Name", h("input", { value: draft.name, maxLength: 60, required: true, oninput: e => (draft.name = e.target.value) })),
      label("Description (optional)", h("input", { value: draft.description ?? "", maxLength: 200, oninput: e => (draft.description = e.target.value) })),
      h("p", { className: "hint", textContent: "The building is drawn cut open from the front: every floor visible, rooms along the back, a walkway in front, stairs and a lift in the middle." }),
    ],
    () => {
      const [under, above] = counts(), n = (v, max, set) => h("input", { type: "number", min: v === "above" ? 1 : 0, max, value: v === "above" ? above : under, onchange: e => { set(Math.max(v === "above" ? 1 : 0, Math.min(max, Math.trunc(+e.target.value) || 0))); render(); } });
      return [
        h("div", { className: "row" }, label("Basements", n("under", 5, u => setCounts(u, above))), label("Floors above ground", n("above", 12, a => setCounts(under, a)))),
        h("table", {}, h("thead", {}, h("tr", {}, ["", "Name", "Template", "Size", ""].map(t => h("th", { textContent: t })))),
          h("tbody", {}, sorted().map(f => h("tr", {},
            h("td", { className: "lv", textContent: floorLabel(f) }),
            h("td", {}, h("input", { value: f.name, maxLength: 60, ariaLabel: `${floorLabel(f)} name`, oninput: e => (f.name = e.target.value) })),
            h("td", {}, select(Object.entries(TEMPLATES).map(([k, t]) => [k, t.name]), f.template, v => { f.template = v; delete f.rooms; if (Object.values(TEMPLATES).some(t => t.name === f.name)) f.name = TEMPLATES[v].name; render(); })),
            h("td", {}, select(Object.keys(SIZES).map(k => [k, k]), f.size, v => (f.size = v))),
            h("td", { className: "act" },
              h("button", { type: "button", textContent: "↑", title: "move up", ariaLabel: `move ${floorLabel(f)} up`, disabled: !draft.floors.some(g => g.level === f.level + 1), onclick: () => { move(f, 1); render(); } }),
              h("button", { type: "button", textContent: "↓", title: "move down", ariaLabel: `move ${floorLabel(f)} down`, disabled: !draft.floors.some(g => g.level === f.level - 1), onclick: () => { move(f, -1); render(); } })))))),
        h("p", { className: "hint", textContent: "Adding or removing floors happens at the top and at the bottom. Removing a floor with people on it is shown on the review step." }),
      ];
    },
    () => {
      const f = draft.floors.find(g => g.level === roomsOf) ?? sorted()[0]; roomsOf = f.level;
      const rs = room(f);
      return [
        label("Floor", select(sorted().map(g => [String(g.level), `${floorLabel(g)} · ${g.name}`]), String(f.level), v => { roomsOf = +v; render(); })),
        h("table", {}, h("thead", {}, h("tr", {}, ["Room", "Department", "Kind", "Size", "Locked", ""].map(t => h("th", { textContent: t })))),
          h("tbody", {}, rs.map((r, i) => h("tr", {},
            h("td", {}, h("input", { value: r[0], maxLength: 60, ariaLabel: "room name", oninput: e => (r[0] = e.target.value) })),
            h("td", {}, h("input", { value: r[1], maxLength: 30, size: 10, ariaLabel: "department", oninput: e => (r[1] = e.target.value) })),
            h("td", {}, select(KINDS.map(k => [k, k]), r[2], v => (r[2] = v))),
            h("td", {}, h("input", { type: "number", min: 1, max: 5, value: r[3] ?? 1, ariaLabel: "size, 1 to 5", onchange: e => (r[3] = Math.max(1, Math.min(5, Math.trunc(+e.target.value) || 1))) })),
            h("td", {}, h("input", { type: "checkbox", checked: r[4] === true, ariaLabel: "only for roles with a key", onchange: e => (r[4] = e.target.checked) })),
            h("td", { className: "act" },
              h("button", { type: "button", textContent: "←", ariaLabel: "move left", disabled: i === 0, onclick: () => { rs.splice(i - 1, 0, ...rs.splice(i, 1)); render(); } }),
              h("button", { type: "button", textContent: "✕", ariaLabel: `remove ${r[0]}`, disabled: rs.length === 1, onclick: () => { rs.splice(i, 1); render(); } })))))),
        h("div", { className: "row" },
          h("button", { type: "button", textContent: "add a room", disabled: rs.length >= 30, onclick: () => { rs.push(["New room", "general", "workspace", 1, false]); render(); } }),
          h("button", { type: "button", textContent: "reset to template", onclick: () => { delete f.rooms; render(); } })),
        h("p", { className: "hint", textContent: "Rooms stand left to right in this order, half on each side of the stairs and lift. Size is a share of the row; the floor grows wider if they do not fit." }),
      ];
    },
    () => {
      const r = check();
      if (r.errors) return [h("p", { textContent: "This building cannot be built yet:" }), h("ul", { className: "errs" }, r.errors.map(e => h("li", { textContent: e })))];
      const out = [h("p", { textContent: `${r.config.name}: ${r.b.floors.length} floors, ${r.b.floors.reduce((s, f) => s + f.regions.filter(x => !["corridor", "core", "exit"].includes(x.kind)).length, 0)} rooms. Every room can be reached from the street.` }),
        h("ul", {}, [...r.b.floors].sort((a, b) => b.level - a.level).map(f => h("li", { textContent: `${floorLabel(f)} ${f.name}: ${f.regions.filter(x => !["corridor", "core", "exit"].includes(x.kind)).map(x => x.name).join(", ")} (${f.width}×${f.height})` })))];
      const sig = r.moved.map(p => `${p.id}:${p.why}`).join(); // a different list needs a new tick
      if (sig !== ackFor) { ack = false; ackFor = sig; }
      if (r.moved.length) out.push(h("div", { className: "warn" },
        h("p", { textContent: `This change displaces ${r.moved.length} ${r.moved.length === 1 ? "person" : "people"}. They will be moved to a room that is left:` }),
        h("ul", {}, r.moved.map(p => h("li", { textContent: `${p.label}${p.kind === "simulated" ? " (simulated)" : ""}: ${p.where}, ${p.why}` }))),
        label("I understand, apply anyway", h("input", { type: "checkbox", checked: ack, onchange: e => { ack = e.target.checked; render(); } }))));
      return out;
    },
  ];

  function go(s) { step = Math.max(0, Math.min(3, s)); err.textContent = ""; render(); }
  function render() {
    nav.replaceChildren(...STEPS.map((t, i) => h("button", { type: "button", textContent: `${i + 1} ${t}`, ariaCurrent: i === step ? "step" : null, onclick: () => go(i) })));
    body.replaceChildren(...pages[step]());
    back.disabled = step === 0;
    next.textContent = step < 3 ? "next" : opts.config ? "apply changes" : "build it";
    if (step === 3) { const r = check(); next.disabled = !!r.errors || (r.moved.length > 0 && !ack); } else next.disabled = false;
  }
  async function save() {
    const r = check();
    if (r.errors) return render();
    next.disabled = true;
    const e = await opts.save(r.config);
    if (e) { err.textContent = e; next.disabled = false; } else dlg.close();
  }
  render();
  dlg.showModal();
  return dlg;
}
