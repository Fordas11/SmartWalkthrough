import './style.css';
import { LAST, LOW, FAMILY, WINGS, homeFromQuery, homeQuery, homesOn, type Home, type Wing } from '../domain/home.ts';
import { PLANS, areaOf, homeArea, type HomeId, type Pt } from '../domain/plans.ts';
import { drawPlan, el } from './drawing.ts';
import { saveData, walk } from './ride.ts';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const media = (path: string) => `${import.meta.env.BASE_URL}media/${path}`;

/*
 * The faces of the tower in the pictures (1920 x 1080). Each is a run of vertical edges:
 * [x, top of floor 15, bottom of floor 2]. FACES are the three seen from the park side
 * (media/1-tower.jpg); each other view shows one wing across the whole front.
 */
type Edge = [x: number, top: number, bottom: number];
type Faces = Partial<Record<Wing, Edge[]>>;
const at = (x: number, top: number, bottom: number): Edge => [1180 + x * .54, top * .54, bottom * .54];
const FACES: Faces = {
  river: [at(0, 400, 1640), at(190, 352, 1720), at(340, 262, 1850), at(385, 250, 1870)],
  park: [at(385, 250, 1870), at(682, 258, 1850)],
  town: [at(697, 303, 1800), at(975, 308, 1785)],
};
/** A point on an edge at a height, k = 0 for the roof line and 1 for the bottom of floor 2. */
const onEdge = ([x, top, bottom]: Edge, k: number, lean = 0): Pt => [x - lean * k, top + (bottom - top) * k];
function band(face: Edge[], floor: number, part: number | null, isTown: boolean): Pt[] {
  let edges = face;
  if (part !== null) { // lower floors: two homes side by side on one face
    const a = edges[0]!, b = edges[edges.length - 1]!, x = a[0] + (b[0] - a[0]) * .42;
    // the dividing line lies on the facade, between the two edges either side of it
    const n = edges.findIndex((e) => e[0] >= x), [l, r] = [edges[n - 1]!, edges[n]!];
    const mid = l.map((v, i) => v + (r[i]! - v) * (x - l[0]) / (r[0] - l[0])) as Edge;
    const cut = edges.filter((e) => e[0] < mid[0]);
    edges = part === 0 ? [...cut, mid] : [mid, ...edges.filter((e) => e[0] > mid[0])];
  }
  const k0 = (LAST - floor) / (LAST - 1), k1 = (LAST - floor + 1) / (LAST - 1);
  const lean = (i: number) => (isTown && i === edges.length - 1 && part !== 0 ? 34 : 0);
  return [...edges.map((e, i) => onEdge(e, k0, lean(i))), ...edges.map((e, i) => onEdge(e, k1, lean(i))).reverse()];
}

/*
 * One picture of the tower for each wing, taken from that wing's side. The park view (the one
 * the page opens on) also shows the river and town faces. `focus` is where the tower stands
 * across the picture, `eye` where the viewer stands on the small plan.
 */
const VIEWS: Record<Wing, { picture: string; faces: Faces; focus: number; eye: number }> = {
  park: { picture: '1-tower.jpg', faces: FACES, focus: 1445, eye: 0 },
  river: { picture: '7-river.jpg', faces: { river: [[1150, 212, 665], [1186, 182, 682], [1325, 182, 690], [1491, 179, 680]] }, focus: 1320, eye: 90 },
  town: { picture: '7-town.jpg', faces: { town: [[1217, 250, 752], [1300, 238, 772], [1385, 238, 776], [1500, 243, 772], [1547, 253, 745]] }, focus: 1383, eye: -90 },
  back: { picture: '7-courtyard.jpg', faces: { back: [[1000, 222, 845], [1128, 202, 878], [1240, 197, 885], [1303, 212, 868], [1348, 236, 822]] }, focus: 1175, eye: 180 },
};
const HOME_VIEW: Wing = 'park';

// coming back from the walkthrough keeps the home you were in
let pinned: Home = homeFromQuery(location.search);
let shown = '';
let side: Wing = HOME_VIEW;
let views: Wing[] = [HOME_VIEW]; // the views that have a picture
const viewOf = (wing: Wing) => (views.includes(wing) ? wing : HOME_VIEW);
/** The corners of a home in a view, or nothing if that view does not show its wing. */
function shapeOf({ floor, wing, home }: Home, view: Wing = side) {
  const face = VIEWS[view].faces[wing];
  if (!face) return [];
  const homes = homesOn(floor, wing);
  return band(face, floor, homes.length > 1 ? homes.indexOf(home) : null, view === HOME_VIEW && wing === 'town');
}
let manifest: { frames: Record<string, number>; views?: Wing[] } = { frames: {} };

/* ------------------------------------------------------------------ the tower fills the page */
const svg = $<SVGSVGElement>('#tower-view'), view = $('.view'), turnCanvas = $<HTMLCanvasElement>('#turn');
/** The part of the 1920 x 1080 picture that covers the box, keeping the tower in it. */
function crop(focus: number): [number, number, number, number] {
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
    for (const wing of Object.keys(VIEWS[side].faces) as Wing[]) {
      homesOn(floor, wing).forEach((home) => {
        const pick = { floor, wing, home };
        const spot = el(hits, 'polygon', { points: shapeOf(pick).join(' ') });
        spot.dataset.floor = String(floor); spot.dataset.wing = wing; spot.dataset.home = home;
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
const turnClips: Partial<Record<Wing, Promise<HTMLImageElement[]>>> = {};
function loadTurn(wing: Wing) {
  turnClips[wing] ??= Promise.all(Array.from({ length: manifest.frames[`turn-${wing}`] ?? 0 }, async (_, i) => {
    const img = new Image();
    img.src = media(`turn-${wing}/${String(i).padStart(3, '0')}.webp`);
    await img.decode();
    return img;
  })).catch(() => []);
  return turnClips[wing]!;
}
/** Plays one flight on the canvas. `back` runs it from the other view to the park view. */
async function fly(wing: Wing, back: boolean, alive: () => boolean) {
  const frames = await loadTurn(wing);
  if (!frames.length || !alive()) return;
  const d = Math.min(devicePixelRatio || 1, 2), g = turnCanvas.getContext('2d')!;
  turnCanvas.width = view.clientWidth * d;
  turnCanvas.height = view.clientHeight * d;
  await new Promise<void>((done) => {
    let start: number | undefined;
    const step = (time: number) => {
      if (!alive()) return done();
      start ??= time;
      const t = Math.min(1, (time - start) / 1500), ease = t * t * (3 - 2 * t);
      const along = back ? 1 - ease : ease;
      const img = frames[Math.round(along * (frames.length - 1))]!;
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
async function turnTo(next: Wing) {
  if (next === side) return;
  const mine = ++turning, from = side;
  side = next;
  $<SVGElement>('#eye').setAttribute('transform', `rotate(${VIEWS[next].eye})`);
  hits.replaceChildren();
  $('#homes').classList.add('turning');
  const alive = () => mine === turning;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !saveData()) {
    if (from !== HOME_VIEW) await fly(from, true, alive);
    if (next !== HOME_VIEW) await fly(next, false, alive);
  }
  if (!alive()) return;
  for (const id of ['#shot', '#shot-lit']) $<SVGElement>(id).setAttribute('href', media(VIEWS[side].picture));
  await new Promise<void>((done) => { const img = new Image(); img.src = media(VIEWS[side].picture); img.decode().then(() => done(), () => done()); });
  if (mine !== turning) return;
  frameUp();
  buildHits();
  turnCanvas.hidden = true;
  $('#homes').classList.remove('turning');
  shown = '';
  show(pinned);
}

/* ------------------------------------------------------------------ buttons for keyboard and touch */
const floorInput = $<HTMLInputElement>('#floor');
const buttons = (box: Element, entries: [string, string][], key: string) => entries.map(([value, label]) => {
  const b = box.appendChild(document.createElement('button'));
  b.type = 'button'; b.textContent = label; b.dataset[key] = value;
  return b;
});
for (const b of buttons($('#wings'), Object.entries(WINGS).map(([k, v]): [string, string] => [k, v.replace(' wing', '')]), 'wing')) {
  const wing = b.dataset.wing as Wing;
  b.setAttribute('aria-label', WINGS[wing]);
  b.addEventListener('click', () => set({ wing }));
}
floorInput.addEventListener('input', () => set({ floor: Number(floorInput.value) }));
const homeBox = $('#home-pick');
for (const b of buttons(homeBox, [['studio', 'Studio'], ['couple', 'One bedroom']], 'home')) {
  b.addEventListener('click', () => set({ home: b.dataset.home as HomeId }));
}
function set(change: Partial<Home>) {
  const next = { ...pinned, ...change };
  const homes = homesOn(next.floor, next.wing);
  if (!homes.includes(next.home)) next.home = homes[0]!;
  pinned = next;
  show(next);
  // the list of views arrives with the manifest, so a very quick press waits for it
  if (change.wing) ready.then(() => turnTo(viewOf(pinned.wing)));
}

/* ------------------------------------------------------------------ the chosen home */
const cell = (row: Element, text: string, tag: 'td' | 'th' = 'td') => row.appendChild(Object.assign(document.createElement(tag), { textContent: text }));

function show({ floor, wing, home }: Home) {
  const plan = PLANS[home];
  const key = `${floor} ${wing} ${home}`;
  const points = shapeOf({ floor, wing, home }).join(' ');
  $<SVGElement>('#lit-shape').setAttribute('points', points);
  $<SVGElement>('#glow').setAttribute('points', points);
  if (key === shown) return;
  shown = key;
  floorInput.value = String(floor);
  $('#floor-out').textContent = String(floor).padStart(2, '0');
  for (const b of $('#wings').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.wing === wing));
  homeBox.hidden = floor >= FAMILY;
  for (const b of homeBox.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.home === home));
  const loggia = plan.rooms.find((r) => r[1] === 'out');
  const facts = `${WINGS[wing]}, ${homeArea(plan).toFixed(0)} m²${loggia ? ` and a ${areaOf(loggia[2]).toFixed(0)} m² loggia` : ''}`;
  $('#home-title').textContent = plan.title;
  $('#home-facts').textContent = facts;
  $('#plan-title').textContent = plan.title;
  $('#plan-where').textContent = `Floor ${floor}, ${facts.charAt(0).toLowerCase()}${facts.slice(1)}`;

  // the 3D links always open the home on show
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-open]')) a.href = `walkthrough/${homeQuery({ floor, wing, home })}`;

  const schedule = drawPlan($<SVGSVGElement>('#plan'), plan);
  $<SVGElement>('#plan').setAttribute('aria-label', `Floor plan: ${schedule.map((r) => r.name).join('; ')}`);
  $('#rooms').replaceChildren(...schedule.map((r) => {
    const tr = document.createElement('tr');
    cell(tr, String(r.n)); cell(tr, r.name); cell(tr, r.size); cell(tr, `${r.area.toFixed(1)} m²`);
    return tr;
  }));
  const total = (label: string, rows: typeof schedule) => {
    const tr = document.createElement('tr');
    (cell(tr, label, 'th') as HTMLTableCellElement).colSpan = 3;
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
const ready = fetch(media('manifest.json')).then((r) => r.json()).then((m: typeof manifest) => {
  manifest = m;
  views = [HOME_VIEW, ...(manifest.views ?? [])];
  return turnTo(viewOf(pinned.wing)); // a link may ask for another side of the tower
});

/* the header lies over the picture until the page is scrolled */
const atTop = () => document.body.classList.toggle('at-top', scrollY < 8);
addEventListener('scroll', atTop, { passive: true });
atTop();
