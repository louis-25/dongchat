// 동작 그림 생성기: 실행 `node scripts/movement-art.mjs`(client/에서) → public/movements/<slug>-a.svg, -b.svg를 다시 쓴다.
// 동작 추가: 아래 M에 M["slug"] = { a, b } 자세를 더하고 실행한 뒤, src/lib/movement-art.ts의 MOVEMENT_ART에 slug를 넣는다.
// Stick-figure generator: one skeleton, poses by joint angles / IK targets.
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../public/movements/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const L = { thigh: 19, shin: 19, torso: 26, neck: 13, ua: 16, fa: 15, foot: 6, head: 9 };
const r = (n) => Math.round(n * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;
const dir = (d) => [Math.cos(rad(d)), Math.sin(rad(d))];
const add = (p, d, len) => [p[0] + d[0] * len, p[1] + d[1] * len];
const at = (p, deg, len) => add(p, dir(deg), len);
const angOf = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

// two-bone IK: root a, target c; bend +1/-1 picks side
function ik(a, c, l1, l2, bend) {
  const dx = c[0] - a[0], dy = c[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const base = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, cosA)));
  const b = [a[0] + l1 * Math.cos(base), a[1] + l1 * Math.sin(base)];
  return [b, at(b, angOf(b, c), l2)];
}

// limb spec: [deg1, deg2] angles, or {to:[x,y], bend:±1}
function limb(root, spec, l1, l2) {
  if (Array.isArray(spec)) { const m = at(root, spec[0], l1); return [m, at(m, spec[1], l2)]; }
  return ik(root, spec.to, l1, l2, spec.bend);
}

// A frame is a list of items: strings draw behind; {front, cut:[x,y,R]} draw on top
// and knock a gap (R) out of everything behind them. `under`: lines that pass in front of this item.
const GAP = 2.5;
function compose(items) {
  const back = items.filter((i) => typeof i === "string");
  const front = items.filter((i) => typeof i !== "string");
  if (!front.length) return back.join("");
  const holes = front.map((f) => (typeof f.cut === "string" ? f.cut : `<circle cx="${r(f.cut[0])}" cy="${r(f.cut[1])}" r="${r(f.cut[2])}" stroke="none"/>`)).join("");
  const mask = (id, els) => `<mask id="${id}"><rect width="120" height="120" fill="#fff"/><g fill="#000" stroke="#000" stroke-width="${6 + 2 * GAP}">${els}</g></mask>`;
  const fronts = front.map((f, i) => (f.under ? `${mask(`u${i}`, f.under.map((u) => u.replace("<path ", '<path fill="none" ')).join(""))}<g mask="url(#u${i})">${f.front}</g>` : f.front));
  return `${mask("k", holes)}<g mask="url(#k)">${back.join("")}</g>${fronts.join("")}`;
}

// pose: {hip, torso, legs:[spec,spec], feet:[deg,deg], arms:[spec,spec], neck?: deg offset, headFront?: bool}
function figure(p) {
  const hip = p.hip;
  const sh = at(hip, p.torso, L.torso);
  const head = at(sh, p.torso + (p.neck ?? 0), L.neck);
  const legs = p.legs.map((s, i) => {
    const [knee, ankle] = limb(hip, s, L.thigh, L.shin);
    return [knee, ankle, at(ankle, p.feet?.[i] ?? 0, L.foot)];
  });
  const arms = p.arms.map((s) => limb(sh, s, L.ua, L.fa));
  const pts = (a) => a.map((q) => `${r(q[0])} ${r(q[1])}`).join("L");
  const headEl = `<circle cx="${r(head[0])}" cy="${r(head[1])}" r="${L.head}"/>`;
  const svg = [
    ...legs.map((g) => `<path d="M${pts([hip, ...g])}"/>`),
    `<path d="M${pts([hip, sh])}"/>`,
    p.headFront ? { front: headEl, cut: [...head, L.head + 3 + GAP] } : headEl,
    ...arms.map((g) => { const d = `M${pts([sh, ...g])}`; return p.armsFront ? { front: `<path d="${d}"/>`, cut: `<path d="M${pts([at(sh, angOf(sh, g[0]), 8), ...g])}" fill="none"/>` } : `<path d="${d}"/>`; }),
  ];
  const J = { hip, sh, head, torso: p.torso, knee: legs.map((g) => g[0]), ankle: legs.map((g) => g[1]), hand: arms.map((g) => g[1]), elbow: arms.map((g) => g[0]) };
  return { svg, J };
}
// point relative to the shoulder in torso space: `fwd` toward the chest, `up` along the spine
const rel = (f, fwd, up) => add(at(f.J.sh, f.J.torso + 90, fwd), dir(f.J.torso), up);

// props (thinner strokes so the figure stays dominant)
const ground = `<path d="M8 114H112" stroke-width="4" opacity=".35"/>`;
const PLATE = 8;
const plate = (c) => ({ front: `<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${PLATE}" stroke-width="4"/><circle cx="${r(c[0])}" cy="${r(c[1])}" r="2" fill="currentColor" stroke="none"/>`, cut: [...c, PLATE + 2 + GAP] });
const ball = (c, rr = 9) => ({ front: `<circle cx="${r(c[0])}" cy="${r(c[1])}" r="${rr}" stroke-width="4"/>`, cut: [...c, rr + 2 + GAP] });
const thin = (w, d) => `<path d="${d}" stroke-width="${w}"/>`;
const bar = (y) => thin(4, `M14 ${y}H106`);
// kettlebell: bell hangs past the hand along the forearm
const kb = (f) => { const c = at(f.J.hand[0], angOf(f.J.elbow[0], f.J.hand[0]), 7); return { front: `<circle cx="${r(c[0])}" cy="${r(c[1])}" r="6" stroke-width="4"/><path d="M${r(f.J.hand[0][0])} ${r(f.J.hand[0][1])}L${r(c[0])} ${r(c[1])}" stroke-width="4"/>`, cut: [...c, 6 + 2 + GAP] }; };

const STAND_HIP = (x) => [x, 108 - L.thigh - L.shin];
const both = (s) => [s, s];
const plant = (x, y = 108, bend = -1) => ({ to: [x, y], bend });
const STAND = both([90, 90]);
const SIDE = both([80, 85]); // arms hanging a touch forward so they read off the torso
const UP = both([-108, -108]);
const OH = { neck: 45, arms: UP }; // overhead: head pushed through the arms, bar over the back of the head

const F = figure;
const G = (...parts) => [ground, ...parts];

const standing = (x, extra = {}) => F({ hip: STAND_HIP(x), torso: -90, legs: STAND, arms: SIDE, ...extra });
const squat = (x, torso, extra) => F({ hip: [x - 12, 93], torso, legs: both(plant(x)), arms: SIDE, ...extra });
// pose arms so the hands meet the bar at `spot` (torso-relative), then draw the plate there
// bar on the shoulders sits behind the body: the figure knocks a gap out of the plate
const over = (el) => (typeof el === "string" ? { front: el, cut: el.replace("<path ", '<path fill="none" ') } : el);
const holding = (make, spot, bend) => { const c = rel(make({}), ...spot); const p = plate(c); return [p.front, ...make({ arms: both({ to: c, bend }) }).svg.map(over)]; };
const RACK_AT = [12, -10], BACK_AT = [-13, -5];
// legsOver: in a deep squat the knees pass in front of the bar
const racked = (make, legsOver = false) => { const c = rel(make({}), ...RACK_AT); const f = make({ arms: both({ to: c, bend: -1 }) }); const legs = f.svg.slice(0, 2); return [...(legsOver ? f.svg.slice(2) : f.svg), { ...plate(c), under: legsOver ? legs : undefined }, ...(legsOver ? legs.map(over) : [])]; };

// deadlift start: hips back, near-vertical shins, plate just in front of the shins so legs and knees stay readable
const setup = () => { const f = F({ hip: [33, 82], torso: -30, legs: both(plant(46)), arms: both([75, 75]) }); return G(...f.svg, plate(f.J.hand[0])); };
const overhead = (f) => plate(f.J.hand[0]);

const M = {};

M["air-squat"] = {
  a: () => G(...standing(56).svg),
  b: () => G(...squat(56, -52, { arms: both([-4, -4]) }).svg),
};
M["back-squat"] = {
  a: () => G(...holding((e) => standing(58, { neck: 8, ...e }), BACK_AT, 1)),
  b: () => G(...holding((e) => squat(58, -55, { neck: 8, ...e }), BACK_AT, 1)),
};
M["front-squat"] = {
  a: () => G(...racked((e) => standing(54, e))),
  b: () => G(...racked((e) => squat(54, -68, e), true)),
};
M["deadlift"] = {
  a: setup,
  b: () => { const f = standing(46, { torso: -93, arms: both([90, 90]) }); return G(...f.svg, plate(f.J.hand[0])); },
};
M["clean"] = {
  a: M["deadlift"].a,
  b: () => G(...racked((e) => F({ hip: [45, 76], torso: -80, legs: both(plant(54)), arms: SIDE, ...e }))),
};
M["snatch"] = {
  a: M["deadlift"].a,
  b: () => { const f = squat(54, -68, { ...OH, neck: 45, arms: both([-112, -112]) }); return G(...f.svg, overhead(f)); },
};
M["thruster"] = {
  a: M["front-squat"].b,
  b: () => { const f = standing(54, OH); return G(...f.svg, overhead(f)); },
};
M["strict-press"] = { a: M["front-squat"].a, b: M["thruster"].b };
M["wall-ball"] = {
  a: () => { const f0 = squat(52, -66, { arms: SIDE }); const c = rel(f0, 13, -10); const f = squat(52, -66, { arms: both({ to: c, bend: 1 }) }); const legs = f.svg.slice(0, 2); return G(...f.svg.slice(2), { ...ball(c), under: legs }, ...legs.map(over)); },
  b: () => { const f = standing(52, { neck: -25, armsFront: true, feet: [30, 30], arms: both([-62, -62]) }); return G(...f.svg, ball(at(f.J.hand[0], -50, 10), 8)); },
};
M["kettlebell-swing"] = {
  a: () => { const f = F({ hip: [36, 76], torso: -38, legs: both(plant(50)), arms: both([100, 104]) }); return G(...f.svg, kb(f)); },
  b: () => { const f = standing(50, OH); return G(...f.svg, kb(f)); },
};
M["push-up"] = {
  a: () => G(...F({ hip: [58.1, 87.2], torso: -23, legs: both([157, 157]), feet: [100, 100], arms: both([90, 90]) }).svg),
  b: () => G(...F({ hip: [60.8, 97.9], torso: -6.3, legs: both([173.7, 173.7]), feet: [100, 100], arms: both({ to: [82, 108], bend: 1 }) }).svg),
};
M["plank"] = {
  a: () => G(...F({ hip: [60.3, 96.1], torso: -9, legs: both([171, 171]), feet: [100, 100], arms: both([90, 0]) }).svg),
};
M["plank"].b = M["plank"].a;
M["burpee"] = {
  a: () => G(...F({ hip: [48, 104], torso: -4, neck: -12, legs: both([178, 178]), feet: [100, 100], arms: both({ to: [78, 108], bend: 1 }) }).svg),
  b: () => G(...F({ hip: [56, 58], torso: -90, ...OH, legs: [[88, 92], [92, 88]], feet: [70, 70] }).svg),
};
M["pull-up"] = {
  a: () => [bar(22), ...F({ hip: [55.5, 78.6], torso: -80, neck: 45, headFront: true, legs: [[100, 165], [92, 160]], feet: [90, 90], arms: both([-90, -90]) }).svg],
  b: () => [bar(22), ...F({ hip: [56.9, 49], torso: -92, neck: 13, headFront: true, legs: both([100, 170]), feet: [90, 90], arms: both({ to: [60, 22], bend: 1 }) }).svg],
};
M["toes-to-bar"] = {
  a: () => [bar(12), ...F({ hip: [55.5, 68.6], torso: -80, neck: 45, headFront: true, legs: [[82, 84], [94, 96]], feet: [55, 55], arms: both([-90, -90]) }).svg],
  b: () => [bar(12), ...F({ hip: [60, 50], torso: -141, neck: 0, legs: [[-61, -61], [-55, -55]], feet: [-30, -25], arms: both({ to: [60, 12], bend: 1 }) }).svg],
};
const box = thin(4, "M66 94H104V112H66Z");
M["box-jump"] = {
  a: () => G(box, ...F({ hip: [22, 88], torso: -48, legs: both(plant(34)), arms: both([150, 150]) }).svg),
  b: () => G(box, ...F({ hip: [84, 51], torso: -90, legs: STAND, arms: SIDE }).svg),
};
M["double-under"] = {
  a: () => G(...F({ hip: [54, 69], torso: -90, legs: both({ to: [54, 106], bend: -1 }), feet: [25, 25], arms: both([80, 5]) }).svg, thin(3, "M71 76C88 102 74 118 48 117C36 116 30 110 32 100")),
  b: () => G(...F({ hip: [54, 61], torso: -90, legs: both({ to: [52, 97], bend: -1 }), feet: [35, 35], arms: both([80, 5]) }).svg, thin(3, "M71 68C92 40 76 8 54 6C38 5 30 14 28 24")),
};
const rower = [thin(4, "M12 106H96"), thin(4, "M78 106L82 96"), ball([100, 97], 8).front];
const seat = (x) => thin(4, `M${x - 7} 101H${x + 7}`);
const chain = (f) => thin(3, `M${r(f.J.hand[0][0])} ${r(f.J.hand[0][1])}L100 97`);
M["row"] = {
  a: () => { const f = F({ hip: [46, 95], torso: -62, legs: both(plant(76, 98)), feet: [-70, -70], arms: both([6, 6]) }); return G(...rower, seat(46), ...f.svg, chain(f)); },
  b: () => { const f = F({ hip: [38.5, 95], torso: -112, legs: both(plant(76, 98)), feet: [-70, -70], arms: both({ to: [46, 80], bend: -1 }) }); return G(...rower, seat(38.5), ...f.svg, chain(f)); },
};
M["sit-up"] = {
  a: () => G(...F({ hip: [66, 104], torso: -174, legs: both(plant(96)), arms: both([182, 180]) }).svg),
  b: () => G(...F({ hip: [66, 104], torso: -68, neck: 10, legs: both(plant(96)), arms: both([-8, 8]) }).svg),
};
M["lunge"] = {
  a: () => G(...standing(50).svg),
  b: () => G(...F({ hip: [50, 89], torso: -90, legs: [[0, 90], [98, 178]], feet: [0, 20], arms: SIDE }).svg),
};

const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">`;
for (const [slug, fr] of Object.entries(M)) {
  for (const k of ["a", "b"]) writeFileSync(`${OUT}${slug}-${k}.svg`, `${head}<g transform="translate(0 2)">${compose(fr[k]())}</g></svg>\n`);
}
console.log(Object.keys(M).join(","));
