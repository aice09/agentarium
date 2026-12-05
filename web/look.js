// A bot's face, colour and manner come from its role name, so the same role always looks the same.
export function hash(s) { // 32-bit FNV-1a
  let h = 0x811c9dc5;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const lum = c => rgbOf(c).reduce((s, v, i) => s + v * [0.299, 0.587, 0.114][i], 0);

function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return "#" + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}

// 3x3 eyes and 4x2 mouths from the profile bot. "pupil" is its full eye with a moving pupil.
const EYES = { pupil: "pupil", big: "111111111", ring: "111101111", happy: "010101000", star: "010111010", squint: "000111111", up: "111101000", sus: "000110000", sleepy: "000000111", dizzy: "101010101" };
const MOUTHS = { smile: "10010110", open: "01100110", flat: "11110000", tiny: "01100000", wide: "11111111", smirk: "00010110", zigzag: "10100101", tongue: "11110010" };

// order matters: the first temperament whose keyword is in the role name wins
const TEMPERAMENTS = [
  ["guard", /secur|review|audit|complian|pentest|penetration/, { speed: 0.6, eyes: ["sus", "squint"], idle: ["peek", "stay", "tiptoe"],
    lines: ["i saw that.", "trust nothing.", "who approved this?", "hm. suspicious."] }],
  ["tester", /\bqa\b|test|evaluat|debug/, { speed: 1, eyes: ["ring", "pupil"], idle: ["pace", "stay"],
    lines: ["works on my tank.", "but what if it's null?", "edge cases. everywhere.", "one more run."] }],
  ["operator", /devops|\bsre\b|kube|infra|cloud|platform|gitops|docker|network|storage|linux|observab/, { speed: 1.5, eyes: ["pupil", "big"], idle: ["zoom", "rack", "pace"],
    lines: ["is it dns?", "uptime is a lifestyle.", "more coffee.", "who touched prod?"] }],
  ["explorer", /explor|research|search|fetch|market|guide/, { speed: 0.9, eyes: ["star", "up", "pupil"], idle: ["wander", "float"],
    lines: ["ooh, what's over there?", "found a rabbit hole.", "just one more file.", "interesting..."] }],
  ["thinker", /architect|plan|analyst|advisor|manager|design/, { speed: 0.5, eyes: ["up", "squint"], idle: ["sit", "stay", "tiptoe"],
    lines: ["it depends.", "let me draw a box.", "what problem are we solving?", "hmm."] }],
  ["scribe", /writer|\bdocs?\b|document/, { speed: 0.6, eyes: ["happy", "sleepy"], idle: ["tiptoe", "sit"],
    lines: ["commas matter.", "who is the reader?", "shorter. always shorter.", "noted."] }],
  ["builder", /engineer|develop|\bpro\b|expert|specialist|general|claude/, { speed: 1, eyes: ["pupil", "happy", "big"], idle: ["hop", "wander", "stay"],
    lines: ["ship it.", "it compiles!", "just a small refactor...", "one more commit."] }],
  ["wildcard", /$^/, { speed: 1.1, eyes: ["dizzy", "star", "happy", "ring"], idle: ["dance", "wander", "bounce", "float", "peek"],
    lines: ["beep.", "what am i?", "vibes only.", "boop."] }],
];

export function temperamentFor(role) {
  const r = String(role ?? "").toLowerCase();
  const hit = TEMPERAMENTS.find(([, re]) => re.test(r));
  return hit ? hit[0] : TEMPERAMENTS[hash(r) % TEMPERAMENTS.length][0];
}

export function lookFor(role, instance, main) {
  role = String(role ?? ""); instance = String(instance ?? "");
  const temperament = temperamentFor(role);
  const t = TEMPERAMENTS.find(([n]) => n === temperament)[2];
  const base = { temperament, speed: t.speed, idle: t.idle, lines: t.lines };
  if (main) return { ...base, color: "#5ec8c0", eyes: "pupil", mouth: MOUTHS.smile, size: 1.3 };
  const h = hash(role), i = hash(role + "/" + instance), mouths = Object.values(MOUTHS);
  return {
    ...base,
    color: hsl(h % 360, 0.62, 0.6 + ((i % 13) - 6) / 100), // siblings differ a little in shade
    eyes: EYES[t.eyes[(h >>> 9) % t.eyes.length]],
    mouth: mouths[(h >>> 13) % mouths.length],
    size: 0.85 + (i % 31) / 100,
  };
}
