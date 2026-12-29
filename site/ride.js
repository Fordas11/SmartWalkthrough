import { WALL_COLORS, FLOORS, FURNITURE, LAYOUTS } from '../src/catalog.js';
import { buildTimeline, centreOf, locate } from './timeline.js';

const NAMES = ['Riverbank', 'Tower', 'Entrance', 'Apartment', 'Finishes', 'View', 'Evening'];
/** Which part of each picture (0 left, 1 right) stays visible on narrow screens. */
const FOCUS = [0.45, 0.74, 0.42, 0.62, 0.5, 0.42, 0.4];
const BLEND = 0.07; // share of a clip spent blending from and into the sharper stills

const $ = (s) => document.querySelector(s);
const ride = $('#ride'), stage = $('#stage'), film = $('#film'), ruler = $('#ruler');
const g = film.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const media = (path) => new URL(`media/${path}`, import.meta.url).href;
const lerp = (a, b, t) => a + (b - a) * t;

const manifest = await (await fetch(media('manifest.json'))).json();
const timeline = buildTimeline(manifest.stills.length, manifest.frames.length);
ride.style.height = `calc(${timeline.length + 1} * 100vh)`;

/* ------------------------------------------------------------------ text from the catalogue */
$('#choices').textContent = `${WALL_COLORS.length} wall colours, ${FLOORS.length} floors, ${FURNITURE.length} pieces of furniture and decor, ${LAYOUTS.length} layouts. Send the result as a link.`;
for (const c of WALL_COLORS) {
  const i = document.createElement('i');
  i.style.background = c.hex;
  $('#swatches').append(i);
}

/* ------------------------------------------------------------------ pictures */
let dirty = true;
/** An image that knows whether it can be drawn. A missing file is simply never ready. */
function load(path) {
  const img = new Image();
  img.src = media(path);
  const entry = { img, ready: false };
  entry.done = img.decode().then(() => { entry.ready = true; dirty = true; }, () => {});
  return entry;
}
const stills = [];
const clips = manifest.frames.map(() => null);
const loadClip = (c) => {
  clips[c] ??= Array.from({ length: manifest.frames[c] }, (_, i) => load(`clip${c}/${String(i).padStart(3, '0')}.webp`));
  return Promise.all(clips[c].map((f) => f.done));
};
async function loadAll() {
  stills.push(load(manifest.stills[0]));
  await stills[0].done;
  for (const path of manifest.stills.slice(1)) stills.push(load(path));
  if (calm.matches || navigator.connection?.saveData) return; // stills only
  // one clip at a time, always the unloaded one nearest to where the visitor is
  while (clips.includes(null)) {
    const here = locate(timeline, now).i;
    const next = clips.map((c, i) => (c ? null : i)).filter((i) => i !== null)
      .sort((a, b) => Math.abs(a - here) - Math.abs(b - here) || b - a)[0];
    await loadClip(next);
  }
}

/** Nearest frame of clip c that has arrived. */
function frameNear(c, i) {
  const frames = clips[c];
  if (!frames) return null;
  for (let d = 0; d < frames.length; d++) {
    if (frames[i - d]?.ready) return frames[i - d];
    if (frames[i + d]?.ready) return frames[i + d];
  }
  return null;
}

/* ------------------------------------------------------------------ drawing */
function draw(entry, focus, alpha = 1) {
  if (!entry?.ready || alpha <= 0) return;
  const { img } = entry, W = film.width, H = film.height;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(img, Math.min(0, Math.max(W - w, W / 2 - focus * w)), (H - h) / 2, w, h);
}

function paint({ type, i, p }) {
  if (type === 'still') return draw(stills[i], FOCUS[i]);
  const focus = lerp(FOCUS[i], FOCUS[i + 1], p);
  const frame = type === 'clip' ? frameNear(i, Math.round(p * (manifest.frames[i] - 1))) : null;
  if (!frame) {
    draw(stills[i], focus);
    return draw(stills[i + 1], focus, type === 'fade' ? p : (p - 0.35) / 0.3);
  }
  draw(frame, focus);
  draw(stills[i], focus, 1 - p / BLEND);
  draw(stills[i + 1], focus, 1 - (1 - p) / BLEND);
}

/* ------------------------------------------------------------------ text and ruler */
const panels = [...document.querySelectorAll('.panel')];
const stops = NAMES.map((name, i) => {
  const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
  s.textContent = name;
  b.type = 'button';
  b.append(s);
  b.addEventListener('click', () => scrollTo({ top: start() + (centreOf(timeline, i) / timeline.length) * range(), behavior: calm.matches ? 'auto' : 'smooth' }));
  li.append(b);
  ruler.append(li);
  return b;
});
let shown = null, current = null;
function label({ type, i, p }) {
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
  if (stop !== current) {
    current = stop;
    stops.forEach((b, k) => (k === stop ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  }
  ruler.style.setProperty('--at', (i + (type === 'still' ? 0 : p)) / (NAMES.length - 1));
}

/* ------------------------------------------------------------------ scroll */
const start = () => ride.offsetTop - parseFloat(getComputedStyle(stage).top); // the stage sticks below the header
const range = () => ride.offsetHeight - stage.offsetHeight;
const target = () => {
  const y = (scrollY - start()) / range();
  return Math.min(1, Math.max(0, y)) * timeline.length;
};

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  film.width = Math.round(stage.clientWidth * d);
  film.height = Math.round(stage.clientHeight * d);
  dirty = true;
}
const sized = new ResizeObserver(resize);
sized.observe(stage);

let now = target(), last = 0;
function tick(time) {
  const dt = Math.min(0.1, (time - last) / 1000);
  last = time;
  const to = target();
  if (to !== now) {
    now = calm.matches || Math.abs(to - now) < 0.0005 ? to : lerp(now, to, 1 - Math.exp(-9 * dt));
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    const at = locate(timeline, now);
    paint(at);
    label(at);
  }
  requestAnimationFrame(tick);
}
resize();
requestAnimationFrame(tick);
loadAll();
