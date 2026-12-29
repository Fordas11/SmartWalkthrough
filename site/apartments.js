import { PLANS, areaOf, homeArea } from './plans.js';
import { walk } from './ride.js';

const SVG = 'http://www.w3.org/2000/svg';
const el = (parent, name, attrs = {}, text) => {
  const node = parent.appendChild(document.createElementNS(SVG, name));
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};
const $ = (s) => document.querySelector(s);

/* ------------------------------------------------------------------ which home is where */
const LOW = 2, FAMILY = 7, TOP = 13, LAST = 15;
const WINGS = { river: 'River wing', park: 'Park wing', town: 'Town wing', back: 'Courtyard wing' };
const homesOn = (floor, wing) => (floor >= TOP ? ['top'] : floor >= FAMILY ? [wing] : ['studio', 'couple']);

/*
 * The three wings you can see in the photo (apartments-tower.jpg, 1920 x 1080).
 * Each is a run of vertical edges: [x, top of floor 15, bottom of floor 2].
 */
const at = (x, top, bottom) => [1180 + x * .54, top * .54, bottom * .54];
const FACES = {
  river: [at(0, 400, 1640), at(190, 352, 1720), at(340, 262, 1850), at(385, 250, 1870)],
  park: [at(385, 250, 1870), at(682, 258, 1850)],
  town: [at(697, 303, 1800), at(975, 308, 1785)],
};
/** A point on an edge at a height, k = 0 for the roof line and 1 for the bottom of floor 2. */
const onEdge = ([x, top, bottom], k, lean = 0) => [x - lean * k, top + (bottom - top) * k];
function band(wing, floor, part) {
  let edges = FACES[wing];
  if (part !== null) { // lower floors: two homes side by side on one face
    const a = edges[0], b = edges[edges.length - 1], mid = a.map((v, i) => v + (b[i] - v) * .42);
    const cut = edges.filter((e) => e[0] < mid[0]);
    edges = part === 0 ? [...cut, mid] : [mid, ...edges.filter((e) => e[0] > mid[0])];
  }
  const k0 = (LAST - floor) / (LAST - 1), k1 = (LAST - floor + 1) / (LAST - 1);
  const lean = (i) => (wing === 'town' && i === edges.length - 1 && part !== 0 ? 34 : 0);
  return [...edges.map((e, i) => onEdge(e, k0, lean(i))), ...edges.map((e, i) => onEdge(e, k1, lean(i))).reverse()];
}

let pinned = { floor: 9, wing: 'river', home: 'river' };
let shown = '';

/* ------------------------------------------------------------------ the tower */
const hits = $('#tower-hits');
for (let floor = LOW; floor <= LAST; floor++) {
  for (const wing of Object.keys(FACES)) {
    homesOn(floor, wing).forEach((home, i, all) => {
      const pick = { floor, wing, home };
      const spot = el(hits, 'polygon', { points: band(wing, floor, all.length > 1 ? i : null).join(' ') });
      spot.dataset.floor = floor; spot.dataset.wing = wing; spot.dataset.home = home;
      spot.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(pick); });
      spot.addEventListener('click', () => { pinned = pick; show(pick); });
    });
  }
}
hits.addEventListener('pointerleave', () => show(pinned));

/* ------------------------------------------------------------------ buttons for keyboard, touch and the hidden wing */
const floorInput = $('#floor');
const buttons = (box, entries, key) => entries.map(([value, label]) => {
  const b = box.appendChild(document.createElement('button'));
  b.type = 'button'; b.textContent = label; b.dataset[key] = value;
  return b;
});
for (const b of buttons($('#wings'), Object.entries(WINGS), 'wing')) {
  b.addEventListener('click', () => set({ wing: b.dataset.wing }));
}
floorInput.addEventListener('input', () => set({ floor: Number(floorInput.value) }));
const homeBox = $('#home-pick');
for (const b of buttons(homeBox, [['studio', 'Studio'], ['couple', 'One bedroom']], 'home')) {
  b.addEventListener('click', () => set({ home: b.dataset.home }));
}
function set(change) {
  const next = { ...pinned, ...change };
  const homes = homesOn(next.floor, next.wing);
  if (!homes.includes(next.home)) next.home = homes[0];
  pinned = next;
  show(next);
}

/* ------------------------------------------------------------------ the floor plan */
const INSIDE = .12;
function item(g, [type, x, y, w, h]) {
  const rect = (dx, dy, rw, rh, rx = .05, cls) => el(g, 'rect', { x: x + dx, y: y + dy, width: rw, height: rh, rx, ...(cls && { class: cls }) });
  const oval = (cx, cy, rx, ry) => el(g, 'ellipse', { cx: x + cx, cy: y + cy, rx, ry });
  rect(0, 0, w, h, type === 'sofa' ? .18 : .05);
  if (type === 'bed') { // pillows go against the nearest short wall
    if (w > h) { const n = h > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) rect(.12, .1 + i * h / n, .4, h / n - .2, .1); el(g, 'line', { x1: x + .7, y1: y, x2: x + .7, y2: y + h }); }
    else { rect(.12, .12, w - .24, .4, .1); el(g, 'line', { x1: x, y1: y + .7, x2: x + w, y2: y + .7 }); }
  }
  if (type === 'sofa') { const wide = w > h; rect(.14, .14, wide ? w - .28 : w - .42, wide ? h - .42 : h - .28, .1); }
  if (type === 'table') { const long = w > h; for (let i = 0; i < 2; i++) { const t = (i + .5) / 2; if (long) { oval(t * w, -.28, .22, .2); oval(t * w, h + .28, .22, .2); } else { oval(-.28, t * h, .2, .22); oval(w + .28, t * h, .2, .22); } } }
  if (type === 'wardrobe') el(g, 'line', { x1: x, y1: y, x2: x + w, y2: y + h });
  if (type === 'kitchen') { const tall = h > w; oval(tall ? w / 2 : w * .3, tall ? h * .3 : h / 2, .2, .2); for (const d of [-.13, .13]) oval(tall ? w / 2 + d : w * .7, tall ? h * .7 : h / 2 + d, .09, .09); }
  if (type === 'bath') rect(.08, .08, w - .16, h - .16, .25);
  if (type === 'wc') oval(w / 2, h / 2, w * .32, h * .32);
  if (type === 'basin') oval(w / 2, h / 2, w * .3, h * .3);
  if (type === 'washer') oval(w / 2, h / 2, .22, .22);
}
const OUTLINE = 'M0 0H12V10H3V5H0Z';
function drawPlan(plan) {
  const svg = $('#plan');
  svg.replaceChildren();
  const mine = (r) => !plan.own || r[4] === plan.own;
  for (const r of plan.rooms) el(svg, 'polygon', { points: r[2].join(' '), class: `room ${r[1]}${mine(r) ? '' : ' other'}` }).style.strokeWidth = INSIDE;
  el(svg, 'path', { d: OUTLINE, class: 'shell' });
  if (plan.own) el(svg, 'line', { x1: 5.2, y1: 0, x2: 5.2, y2: 10, class: 'party' });
  for (const [x1, y1, x2, y2] of plan.windows) {
    el(svg, 'line', { x1, y1, x2, y2, class: 'gap' });
    el(svg, 'line', { x1, y1, x2, y2, class: 'glass' });
  }
  for (const [x, y, wall, width, side] of plan.doors) {
    const h = wall === 'h', end = h ? [x + width, y] : [x, y + width];
    el(svg, 'line', { x1: x, y1: y, x2: end[0], y2: end[1], class: 'gap' });
    if (!side) { el(svg, 'line', { x1: x, y1: y, x2: end[0], y2: end[1], class: 'slide' }); continue; }
    const tip = h ? [x, y + side * width] : [x + side * width, y];
    const sweep = (h ? side > 0 : side < 0) ? 1 : 0;
    el(svg, 'path', { d: `M${x} ${y}L${tip}A${width} ${width} 0 0 ${1 - sweep} ${end}`, class: 'door' });
  }
  const furniture = el(svg, 'g', { class: 'items' });
  for (const it of plan.items) item(furniture, it);
  for (const r of plan.rooms) {
    const [name, kind, outline, [x, y]] = r;
    const g = el(svg, 'g', { class: `label${mine(r) ? '' : ' other'}` });
    const words = name.split(', ');
    words.forEach((w, i) => el(g, 'text', { x, y: y + i * .38 }, i < words.length - 1 ? `${w},` : w));
    if (kind !== 'core') el(g, 'text', { x, y: y + words.length * .38, class: 'size' }, `${areaOf(outline).toFixed(0)} m²`);
  }
  el(svg, 'text', { x: 1.5, y: 7.6, class: 'lift' }, 'Lift and');
  el(svg, 'text', { x: 1.5, y: 8, class: 'lift' }, 'stairs');
}

function shapeOf({ floor, wing, home }) {
  if (!FACES[wing]) return [];
  const homes = homesOn(floor, wing);
  return band(wing, floor, homes.length > 1 ? homes.indexOf(home) : null);
}

function show({ floor, wing, home }) {
  const plan = PLANS[home];
  const key = `${floor} ${wing} ${home}`;
  const points = shapeOf({ floor, wing, home }).join(' ');
  $('#lit-shape').setAttribute('points', points); // empty for the wing on the far side
  $('#glow').setAttribute('points', points);
  if (key === shown) return;
  shown = key;
  floorInput.value = floor;
  $('#floor-out').textContent = floor;
  for (const b of $('#wings').children) b.setAttribute('aria-pressed', b.dataset.wing === wing);
  homeBox.hidden = floor >= FAMILY;
  for (const b of homeBox.children) b.setAttribute('aria-pressed', b.dataset.home === home);
  $('#home-title').textContent = plan.title;
  const loggia = plan.rooms.find((r) => r[1] === 'out');
  $('#home-facts').textContent = `Floor ${floor}, ${WINGS[wing].toLowerCase()}. ${homeArea(plan).toFixed(0)} m²${loggia ? ` and a ${areaOf(loggia[2]).toFixed(0)} m² loggia` : ''}.${FACES[wing] ? '' : ' This wing is on the far side of the tower in this picture.'}`;
  $('#home-notes').replaceChildren(...plan.notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
  $('#plan').setAttribute('aria-label', `Floor plan: ${plan.rooms.filter((r) => !plan.own || r[4] === plan.own).map((r) => r[0]).join('; ')}`);
  drawPlan(plan);
}
$('#go').addEventListener('click', () => walk({ ...pinned, wing: WINGS[pinned.wing].toLowerCase(), lit: shapeOf(pinned) }));
show(pinned);
