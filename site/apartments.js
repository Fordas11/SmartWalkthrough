import { PLANS, areaOf, homeArea } from './plans.js';
import { drawPlan, el } from './drawing.js';
import { walk } from './ride.js';

const $ = (s) => document.querySelector(s);
const media = (path) => new URL(`media/${path}`, import.meta.url).href;

/* ------------------------------------------------------------------ which home is where */
const LOW = 2, FAMILY = 7, TOP = 13, LAST = 15;
const WINGS = { river: 'River wing', park: 'Park wing', town: 'Town wing', back: 'Courtyard wing' };
const homesOn = (floor, wing) => (floor >= TOP ? ['top'] : floor >= FAMILY ? [wing] : ['studio', 'couple']);

/*
 * The faces of the tower in the pictures (1920 x 1080). Each is a run of vertical edges:
 * [x, top of floor 15, bottom of floor 2]. FACES are the three seen from the park side
 * (media/1-tower.jpg); each other view shows one wing across the whole front.
 */
const at = (x, top, bottom) => [1180 + x * .54, top * .54, bottom * .54];
const FACES = {
  river: [at(0, 400, 1640), at(190, 352, 1720), at(340, 262, 1850), at(385, 250, 1870)],
  park: [at(385, 250, 1870), at(682, 258, 1850)],
  town: [at(697, 303, 1800), at(975, 308, 1785)],
};
/** A point on an edge at a height, k = 0 for the roof line and 1 for the bottom of floor 2. */
const onEdge = ([x, top, bottom], k, lean = 0) => [x - lean * k, top + (bottom - top) * k];
function band(face, floor, part) {
  let edges = face;
  if (part !== null) { // lower floors: two homes side by side on one face
    const a = edges[0], b = edges[edges.length - 1], x = a[0] + (b[0] - a[0]) * .42;
    // the dividing line lies on the facade, between the two edges either side of it
    const n = edges.findIndex((e) => e[0] >= x), [l, r] = [edges[n - 1], edges[n]];
    const mid = l.map((v, i) => v + (r[i] - v) * (x - l[0]) / (r[0] - l[0]));
    const cut = edges.filter((e) => e[0] < mid[0]);
    edges = part === 0 ? [...cut, mid] : [mid, ...edges.filter((e) => e[0] > mid[0])];
  }
  const k0 = (LAST - floor) / (LAST - 1), k1 = (LAST - floor + 1) / (LAST - 1);
  const lean = (i) => (face === FACES.town && i === edges.length - 1 && part !== 0 ? 34 : 0);
  return [...edges.map((e, i) => onEdge(e, k0, lean(i))), ...edges.map((e, i) => onEdge(e, k1, lean(i))).reverse()];
}

/*
 * One picture of the tower for each wing, taken from that wing's side. The park view (the one
 * the page opens on) also shows the river and town faces. `focus` is where the tower stands
 * across the picture, `eye` where the viewer stands on the small plan.
 */
const VIEWS = {
  park: { picture: '1-tower.jpg', faces: FACES, focus: 1445, eye: 0 },
  river: { picture: '7-river.jpg', faces: { river: [[1150, 212, 665], [1186, 182, 682], [1325, 182, 690], [1491, 179, 680]] }, focus: 1320, eye: 90 },
  town: { picture: '7-town.jpg', faces: { town: [[1217, 250, 752], [1300, 238, 772], [1385, 238, 776], [1500, 243, 772], [1547, 253, 745]] }, focus: 1383, eye: -90 },
  back: { picture: '7-courtyard.jpg', faces: { back: [[1000, 222, 845], [1128, 202, 878], [1240, 197, 885], [1303, 212, 868], [1348, 236, 822]] }, focus: 1175, eye: 180 },
};
const HOME_VIEW = 'park';

let pinned = { floor: 9, wing: 'park', home: 'park' };
let shown = '';
let side = HOME_VIEW;
let views = [HOME_VIEW]; // the views that have a picture
const viewOf = (wing) => (views.includes(wing) ? wing : HOME_VIEW);
/** The corners of a home in a view, or nothing if that view does not show its wing. */
function shapeOf({ floor, wing, home }, view = side) {
  const faces = VIEWS[view].faces;
  if (!faces[wing]) return [];
  const homes = homesOn(floor, wing);
  return band(faces[wing], floor, homes.length > 1 ? homes.indexOf(home) : null);
}
let manifest = { frames: {} };

/* ------------------------------------------------------------------ the tower fills the page */
const svg = $('#tower-view'), view = $('.view'), turnCanvas = $('#turn');
/** The part of the 1920 x 1080 picture that covers the box, keeping the tower in it. */
function crop(focus) {
  const { clientWidth: W, clientHeight: H } = view;
  const s = Math.max(W / 1920, H / 1080), w = W / s, h = H / s;
  const where = W / H > 1.2 ? 0.72 : 0.5; // wide screens leave the left for the text
  return [Math.min(1920 - w, Math.max(0, focus - w * where)), (1080 - h) * 0.3, w, h];
}
const frameUp = () => svg.setAttribute('viewBox', crop(VIEWS[side].focus).join(' '));
new ResizeObserver(frameUp).observe(view);

const hits = $('#tower-hits');
function buildHits() {
  hits.replaceChildren();
  for (let floor = LOW; floor <= LAST; floor++) {
    for (const wing of Object.keys(VIEWS[side].faces)) {
      homesOn(floor, wing).forEach((home, i, all) => {
        const pick = { floor, wing, home };
        const spot = el(hits, 'polygon', { points: shapeOf(pick).join(' ') });
        spot.dataset.floor = floor; spot.dataset.wing = wing; spot.dataset.home = home;
        spot.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(pick); });
        // a click walks into the home; a finger lights it first and walks in on the second tap
        let finger = false, chosen = false;
        spot.addEventListener('pointerdown', (e) => {
          finger = e.pointerType !== 'mouse';
          chosen = pinned.floor === floor && pinned.wing === wing && pinned.home === home;
        });
        spot.addEventListener('click', () => { pinned = pick; show(pick); if (!finger || chosen) enter(); });
      });
    }
  }
}
hits.addEventListener('pointerleave', () => show(pinned));

/* ------------------------------------------------------------------ turning the building */
/* Each clip flies from the park view round to one other view; played backwards it flies home. */
const turnClips = {};
function loadTurn(wing) {
  turnClips[wing] ??= Promise.all(Array.from({ length: manifest.frames[`turn-${wing}`] ?? 0 }, async (_, i) => {
    const img = new Image();
    img.src = media(`turn-${wing}/${String(i).padStart(3, '0')}.webp`);
    await img.decode();
    return img;
  })).catch(() => []);
  return turnClips[wing];
}
/** Plays one flight on the canvas. `back` runs it from the other view to the park view. */
async function fly(wing, back, alive) {
  const frames = await loadTurn(wing);
  if (!frames.length || !alive()) return;
  const d = Math.min(devicePixelRatio || 1, 2), g = turnCanvas.getContext('2d');
  turnCanvas.width = view.clientWidth * d;
  turnCanvas.height = view.clientHeight * d;
  await new Promise((done) => {
    let start;
    const step = (time) => {
      if (!alive()) return done();
      start ??= time;
      const t = Math.min(1, (time - start) / 1500), ease = t * t * (3 - 2 * t);
      const along = back ? 1 - ease : ease;
      const img = frames[Math.round(along * (frames.length - 1))];
      const k = img.naturalWidth / 1920;
      const [x, y, w, h] = crop(VIEWS[HOME_VIEW].focus + (VIEWS[wing].focus - VIEWS[HOME_VIEW].focus) * along);
      g.drawImage(img, x * k, y * k, w * k, h * k, 0, 0, turnCanvas.width, turnCanvas.height);
      turnCanvas.hidden = false;
      if (t < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}
let turning = 0;
async function turnTo(next) {
  if (next === side) return;
  const mine = ++turning, from = side;
  side = next;
  $('#eye').setAttribute('transform', `rotate(${VIEWS[next].eye})`);
  hits.replaceChildren();
  $('#homes').classList.add('turning');
  const alive = () => mine === turning;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData) {
    if (from !== HOME_VIEW) await fly(from, true, alive);
    if (next !== HOME_VIEW) await fly(next, false, alive);
  }
  if (!alive()) return;
  for (const id of ['#shot', '#shot-lit']) $(id).setAttribute('href', media(VIEWS[side].picture));
  await new Promise((done) => { const img = new Image(); img.src = media(VIEWS[side].picture); img.decode().then(done, done); });
  if (mine !== turning) return;
  frameUp();
  buildHits();
  turnCanvas.hidden = true;
  $('#homes').classList.remove('turning');
  shown = '';
  show(pinned);
}

/* ------------------------------------------------------------------ buttons for keyboard and touch */
const floorInput = $('#floor');
const buttons = (box, entries, key) => entries.map(([value, label]) => {
  const b = box.appendChild(document.createElement('button'));
  b.type = 'button'; b.textContent = label; b.dataset[key] = value;
  return b;
});
for (const b of buttons($('#wings'), Object.entries(WINGS).map(([k, v]) => [k, v.replace(' wing', '')]), 'wing')) {
  b.setAttribute('aria-label', WINGS[b.dataset.wing]);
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
  // the list of views arrives with the manifest, so a very quick press waits for it
  if (change.wing) ready.then(() => turnTo(viewOf(pinned.wing)));
}

/* ------------------------------------------------------------------ the chosen home */
const cell = (row, text, tag = 'td') => row.appendChild(Object.assign(document.createElement(tag), { textContent: text }));

function show({ floor, wing, home }) {
  const plan = PLANS[home];
  const key = `${floor} ${wing} ${home}`;
  const points = shapeOf({ floor, wing, home }).join(' ');
  $('#lit-shape').setAttribute('points', points);
  $('#glow').setAttribute('points', points);
  if (key === shown) return;
  shown = key;
  floorInput.value = floor;
  $('#floor-out').textContent = String(floor).padStart(2, '0');
  for (const b of $('#wings').children) b.setAttribute('aria-pressed', b.dataset.wing === wing);
  homeBox.hidden = floor >= FAMILY;
  for (const b of homeBox.children) b.setAttribute('aria-pressed', b.dataset.home === home);
  const loggia = plan.rooms.find((r) => r[1] === 'out');
  const facts = `${WINGS[wing]}, ${homeArea(plan).toFixed(0)} m²${loggia ? ` and a ${areaOf(loggia[2]).toFixed(0)} m² loggia` : ''}`;
  $('#home-title').textContent = plan.title;
  $('#home-facts').textContent = facts;
  $('#plan-title').textContent = plan.title;
  $('#plan-where').textContent = `Floor ${floor}, ${facts.charAt(0).toLowerCase()}${facts.slice(1)}`;

  const schedule = drawPlan($('#plan'), plan);
  $('#plan').setAttribute('aria-label', `Floor plan: ${schedule.map((r) => r.name).join('; ')}`);
  $('#rooms').replaceChildren(...schedule.map((r) => {
    const tr = document.createElement('tr');
    cell(tr, r.n); cell(tr, r.name); cell(tr, r.size); cell(tr, `${r.area.toFixed(1)} m²`);
    return tr;
  }));
  const total = (label, rows) => {
    const tr = document.createElement('tr');
    cell(tr, label, 'th').colSpan = 3;
    cell(tr, `${rows.reduce((s, r) => s + r.area, 0).toFixed(1)} m²`);
    return tr;
  };
  const outdoor = schedule.filter((r) => r.out);
  $('#totals').replaceChildren(total('Indoors', schedule.filter((r) => !r.out)), ...(outdoor.length ? [total('Outdoors', outdoor)] : []));
  $('#home-notes').replaceChildren(...plan.notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
}

const enter = () => {
  const from = viewOf(pinned.wing);
  return walk({ ...pinned, wing: WINGS[pinned.wing].toLowerCase(), view: from, lit: shapeOf(pinned, from), picture: VIEWS[from].picture });
};
$('#go').addEventListener('click', enter);

buildHits();
frameUp();
show(pinned);
const ready = fetch(media('manifest.json')).then((r) => r.json()).then((m) => {
  manifest = m;
  views = [HOME_VIEW, ...(m.views ?? [])];
});

/* the header lies over the picture until the page is scrolled */
const atTop = () => document.body.classList.toggle('at-top', scrollY < 8);
addEventListener('scroll', atTop, { passive: true });
atTop();
