import { FLOORS, FURNITURE, WALL_COLORS } from '../domain/catalog.ts';
import { PLANS, areaOf, type HomeId, type PlanRoom, type Pt } from '../domain/plans.ts';
import { ROOMS } from '../domain/rooms.ts';
import { buildTimeline, centreOf, locate, type ClipKind, type Timeline } from './timeline.ts';

const BLEND = 0.07; // share of a clip spent blending from and into the sharper stills

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const ride = $('#ride'), stage = $('#stage'), film = $<HTMLCanvasElement>('#film'), ruler = $('#ruler'), poster = $<HTMLImageElement>('#poster');
const g = film.getContext('2d')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const media = (path: string) => `${import.meta.env.BASE_URL}media/${path}`;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Scene { name: string; panel: number; still: string; clip?: ClipKind; frames?: string; focus: number; lit?: boolean }
interface Loaded { img: HTMLImageElement; ready: boolean; done: Promise<void> }
interface View { scenes: Scene[]; lit: Pt[]; timeline: Timeline; stills: Loaded[]; clips: Loaded[][] }
let manifest: { frames: Record<string, number>; rooms: string[] };
const manifestReady = fetch(media('manifest.json')).then(async (r) => { manifest = await r.json(); });

/* ------------------------------------------------------------------ text from the catalogue */
$('#choices').textContent = `Open this apartment in 3D to try ${WALL_COLORS.length} wall colours, ${FLOORS.length} floors and ${FURNITURE.length} pieces of furniture and fittings, room by room.`;
for (const c of WALL_COLORS) {
  const i = document.createElement('i');
  i.style.background = c.hex;
  $('#swatches').append(i);
}

/* ------------------------------------------------------------------ pictures */
let dirty = true;
const cache = new Map<string, Loaded>();
/** An image that knows whether it can be drawn. A missing file is simply never ready. */
function load(path: string): Loaded {
  const known = cache.get(path);
  if (known) return known;
  const img = new Image();
  img.src = media(path);
  const entry: Loaded = { img, ready: false, done: Promise.resolve() };
  entry.done = img.decode().then(() => { entry.ready = true; dirty = true; }, () => {});
  cache.set(path, entry);
  return entry;
}

/* the walk being shown: scenes, timeline, stills, clips and the lit apartment */
let view: View | null = null;
let build = 0;

export const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

async function loadAll(mine: number) {
  const { scenes, stills, clips, timeline } = view!;
  await stills[0]!.done;
  if (calm.matches || saveData()) return; // stills only
  // one clip at a time, always the unloaded one nearest to where the visitor is
  const waiting = scenes.map((s, i) => (s.clip ? i : null)).filter((i) => i !== null);
  while (waiting.length && mine === build) {
    const here = locate(timeline, now).i;
    waiting.sort((a, b) => Math.abs(a - here) - Math.abs(b - here) || b - a);
    const i = waiting.shift()!;
    const { frames } = scenes[i]!;
    clips[i] = Array.from({ length: manifest.frames[frames!]! }, (_, k) => load(`${frames}/${String(k).padStart(3, '0')}.webp`));
    await Promise.all(clips[i]!.map((f) => f.done));
  }
}

/** Nearest frame of the clip in scene c that has arrived. */
function frameNear(c: number, p: number) {
  const frames = view!.clips[c];
  if (!frames) return null;
  const i = Math.round(p * (frames.length - 1));
  for (let d = 0; d < frames.length; d++) {
    if (frames[i - d]?.ready) return frames[i - d];
    if (frames[i + d]?.ready) return frames[i + d];
  }
  return null;
}

/* ------------------------------------------------------------------ drawing */
/** The tower picture washed towards white; only the chosen apartment is drawn from it. */
let white: HTMLCanvasElement | null = null;
function whiten(img: HTMLImageElement) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 132 + 0.75 * (0.21 * a[i]! + 0.72 * a[i + 1]! + 0.07 * a[i + 2]!);
  x.putImageData(d, 0, 0);
  return c;
}

function draw(i: number, entry: Loaded | null | undefined, alpha = 1) {
  if (!entry?.ready || alpha <= 0) return;
  const { scenes, stills, lit } = view!;
  const { img } = entry, W = film.width, H = film.height, focus = scenes[i]!.focus;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  const left = Math.min(0, Math.max(W - w, W / 2 - focus * w)), top = (H - h) / 2;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(img, left, top, w, h);
  if (entry !== stills[i] || !scenes[i]!.lit) return;
  white ??= whiten(img);
  const shape = new Path2D();
  lit.forEach(([x, y], k) => shape[k ? 'lineTo' : 'moveTo'](left + x * s, top + y * s));
  shape.closePath();
  g.save();
  g.shadowColor = 'rgb(255 255 255 / .8)'; g.shadowBlur = 18 * s; g.fillStyle = '#fff';
  g.fill(shape); // the glow around it
  g.shadowBlur = 0;
  g.clip(shape);
  g.drawImage(white, left, top, w, h);
  g.restore();
}

function paint({ type, i, p }: ReturnType<typeof locate>) {
  const { stills, scenes } = view!;
  if (type === 'still') return draw(i, stills[i]);
  if (type === 'clip') {
    const frame = frameNear(i, p);
    if (!frame) return draw(i, stills[i]);
    draw(i, frame);
    draw(i, stills[i], 1 - p / BLEND);
    if (scenes[i]!.clip === 'join') draw(i + 1, stills[i + 1], 1 - (1 - p) / BLEND);
    return;
  }
  // a fade starts on the last thing shown: the end of this scene's clip, or its still
  draw(i, (scenes[i]!.clip && frameNear(i, 1)) || stills[i]);
  draw(i + 1, stills[i + 1], p);
}

/* ------------------------------------------------------------------ text and ruler */
const panels = [...document.querySelectorAll<HTMLElement>('.panel')];
let stops: HTMLButtonElement[] = [], shown: number | null = null, current: number | null = null;
function label({ type, i, p }: ReturnType<typeof locate>) {
  // text stays a little after its still ends and comes in just before the next one starts
  const panel = type === 'still' || p < 0.12 ? i : p > 0.88 ? i + 1 : -1;
  if (panel !== shown) {
    shown = panel;
    for (const el of panels) {
      const on = Number(el.dataset.scene) === panel;
      el.classList.toggle('on', on);
      el.inert = !on;
    }
  }
  const stop = type === 'still' || p < 0.5 ? i : i + 1;
  if (stop !== current && stops[stop]) {
    current = stop;
    stops.forEach((b, k) => { if (k === stop) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  }
  ruler.style.setProperty('--at', String(Math.min(1, (i + (type === 'still' ? 0 : p)) / (view!.scenes.length - 1))));
}

/* ------------------------------------------------------------------ one walk for one apartment */
const say = (i: number, title: string, text: string) => {
  const panel = panels[i]!;
  panel.querySelector('h2')!.textContent = title;
  panel.querySelector('p')!.textContent = text;
};

export interface Walk { home: HomeId; floor: number; wing: string; lit: Pt[]; view: string; picture: string }

export async function walk({ home, floor, wing, lit, view: from, picture }: Walk) {
  await manifestReady;
  const mine = ++build;
  const plan = PLANS[home];
  const rooms = ROOMS[home].map((name): PlanRoom => plan.rooms.find((r) => r[0] === name && (!plan.own || r[4] === plan.own))!);
  // a room is part of the walk once its picture has been imported
  const room = (i: number, key: 'a' | 'b'): Scene[] => (manifest.rooms.includes(`${home}-${key}`)
    ? [{ name: rooms[i]![0].split(', ')[0]!, panel: 3 + i, still: `homes/${home}/${key}.jpg`, clip: 'own', frames: `homes/${home}/${key}`, focus: 0.5 }]
    : []);
  const xs = lit.map((p) => p[0]);
  const at = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 / 1920 : 0.72;
  // for a wing seen from another side, the walk flies round to it first
  const tower: Scene[] = from !== 'park'
    ? [{ name: 'Turn', panel: -2, still: '1-tower.jpg', clip: 'join', frames: `turn-${from}`, focus: 0.75 },
      { name: 'Tower', panel: 1, still: picture, focus: at, lit: true }]
    : [{ name: 'Tower', panel: 1, still: '1-tower.jpg', clip: 'join', frames: 'clip1', focus: at, lit: true }];
  const scenes: Scene[] = [
    { name: 'Riverbank', panel: 0, still: '0-riverbank.jpg', clip: 'join', frames: 'clip0', focus: 0.45 },
    ...tower,
    { name: 'Entrance', panel: 2, still: '2-entrance.jpg', focus: 0.42 },
    ...room(0, 'a'),
    ...room(1, 'b'),
    { name: 'Evening', panel: 5, still: '6-evening.jpg', focus: 0.4 },
  ];
  for (const s of scenes) if (s.clip && !manifest.frames[s.frames!]) delete s.clip; // no clip made yet

  say(0, plan.title, `Floor ${floor}, ${wing}. Scroll to walk in.`);
  say(1, 'This one is yours', `It is lit in white, on floor ${floor}.`);
  say(2, 'Come in', `Through the entrance and up to floor ${floor}.`);
  rooms.forEach((r, i) => say(3 + i, r[0], `${areaOf(r[2]).toFixed(0)} m². ${plan.notes[i]}`));

  panels.forEach((el, k) => {
    el.dataset.scene = String(scenes.findIndex((s) => s.panel === k));
    el.classList.remove('on');
    el.inert = true;
  });

  const timeline = buildTimeline(scenes.map((s) => s.clip));
  view = { scenes, lit, timeline, stills: scenes.map((s) => load(s.still)), clips: [] };
  stops = [];
  ruler.replaceChildren(...scenes.map((scene, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.append(Object.assign(document.createElement('span'), { textContent: scene.name }));
    b.addEventListener('click', () => scrollTo({ top: start() + (centreOf(timeline, i) / timeline.length) * range(), behavior: calm.matches ? 'auto' : 'smooth' }));
    li.append(b);
    stops.push(b);
    return li;
  }));
  shown = current = null;
  now = 0;
  dirty = true;
  ride.hidden = false;
  ride.style.height = `calc(${timeline.length + 1} * 100vh)`;
  poster.src = media(scenes[0]!.still);
  resize();
  scrollTo({ top: start(), behavior: 'auto' });
  loadAll(mine);
}

/* ------------------------------------------------------------------ scroll */
const start = () => ride.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(stage).top); // the stage sticks below the header
const range = () => ride.offsetHeight - stage.offsetHeight;
const target = () => {
  const y = (scrollY - start()) / range();
  return Math.min(1, Math.max(0, y)) * view!.timeline.length;
};

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  film.width = Math.round(stage.clientWidth * d);
  film.height = Math.round(stage.clientHeight * d);
  dirty = true;
}
new ResizeObserver(resize).observe(stage);

let now = 0, last = 0;
function tick(time: number) {
  const dt = Math.min(0.1, (time - last) / 1000);
  last = time;
  if (view) {
    const to = target();
    if (to !== now) {
      now = calm.matches || Math.abs(to - now) < 0.0005 ? to : lerp(now, to, 1 - Math.exp(-9 * dt));
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      const at = locate(view.timeline, now);
      paint(at);
      label(at);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
