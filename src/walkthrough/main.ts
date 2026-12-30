/* The walkthrough page: one home, chosen by the address, in 3D and AR with the design editor. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import '../editor/editor.css';
import './style.css';
import { designFromUrl, loadCurrent, saveCurrent } from '../app/storage.ts';
import { DesignStore, spaceOf } from '../domain/design.ts';
import { STOREY, WINGS, homeFromQuery, homeQuery, type Wing } from '../domain/home.ts';
import { PLANS, homeArea } from '../domain/plans.ts';
import { inRect, openView } from '../domain/space.ts';
import { Editor } from '../editor/editor.ts';
import { ARSession } from '../engine/ar.ts';
import { createBuilding } from '../engine/building.ts';
import { SUN_DIR, createLandscape } from '../engine/landscape.ts';
import { MotionControl } from '../engine/motion.ts';
import { Tour, tourStops } from '../engine/tour.ts';
import { Walker } from '../engine/walker.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;

/* ------------------------------------------------------------------ which home */
const chosen = homeFromQuery(location.search);
const plan = PLANS[chosen.home];
const space = spaceOf(chosen.home);
const { bounds } = space;
const width = bounds.x1 - bounds.x0, depth = bounds.z1 - bounds.z0;
const center = new THREE.Vector3((bounds.x0 + bounds.x1) / 2, 0.5, (bounds.z0 + bounds.z1) / 2);
$('#home-name').textContent = `${plan.title} · floor ${chosen.floor}, ${WINGS[chosen.wing].toLowerCase()}, ${homeArea(plan).toFixed(0)} m²`;
$<HTMLAnchorElement>('#back').href = `../${homeQuery(chosen)}`;
document.title = `${plan.title} · Kaunorama analog (portfolio piece)`;

/* ------------------------------------------------------------------ renderer / scene */
const stage = $<HTMLCanvasElement>('#stage');
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe3f1, 120, 460);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1000);

// everything that belongs to the building lives in `world`, so AR can move / scale it as one
const world = new THREE.Group();
scene.add(world);

// the ground is as far down as the floor you chose, and the river lies where this wing looks
const RIVER_BEARING: Record<Wing, number> = { river: 0, park: Math.PI / 2, town: Math.PI, back: -Math.PI / 2 };
const landscape = createLandscape((chosen.floor - 1) * STOREY);
landscape.group.position.set(center.x, 0, center.z);
landscape.group.rotation.y = Math.atan2(-space.tip.z, space.tip.x) + RIVER_BEARING[chosen.wing];
world.add(landscape.group);
world.add(landscape.createTower(space.rooms.flatMap((r) => r.cells)));

const building = createBuilding(space);
world.add(building.group);

// the design (finishes + furniture) is data; the 3D building follows it
const store = new DesignStore(designFromUrl(chosen.home) ?? loadCurrent(chosen.home));
building.applyDesign(store.design);

// sun + sky light
const sun = new THREE.DirectionalLight(0xfff0d8, 3);
sun.position.copy(SUN_DIR).multiplyScalar(40).add(center);
sun.target.position.copy(center);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const reach = Math.max(width, depth);
Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 90 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
world.add(sun, sun.target);
world.add(new THREE.HemisphereLight(0xeaf3ff, 0xb9ab95, 1.1));

// image-based light + reflections from the same procedural sky
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(landscape.createEnvScene(), 0.02).texture;
scene.environmentIntensity = 0.55;

// AR-only: lets the building cast a soft shadow on the real floor
const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 }));
shadowCatcher.position.set(center.x, -0.24, center.z);
shadowCatcher.receiveShadow = true;
shadowCatcher.visible = false;
world.add(shadowCatcher);

/* ------------------------------------------------------------------ controls */
const floorRects = [...space.rooms.flatMap((r) => r.cells), space.landing];
const walker = new Walker(camera, stage, {
  colliders: building.collidersFor(store.design),
  bounds: (x, z) => floorRects.some((r) => inRect(r, x, z)),
  joystick: $('#joystick'),
});
const motion = new MotionControl(walker, { onState: (text) => { $('#hint').textContent = text; } });
const orbit = new OrbitControls(camera, stage);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.45;
orbit.minDistance = 4;
orbit.maxDistance = 60;
orbit.enabled = false;

/** Just inside the front door, looking the way that shows the most. */
function comeIn() {
  walker.setPose(space.entry.x, space.entry.z, openView(space, space.entry, walker.colliders));
}

function showCaption(text: string) {
  const el = $('#caption');
  el.textContent = text;
  el.classList.toggle('show', !!text);
}
const tour = new Tour(walker, tourStops(plan, space), showCaption);

/* ------------------------------------------------------------------ modes */
type Mode = 'walk' | 'orbit' | 'tour' | 'ar';
let mode: Mode = 'walk';
const hint = $('#hint');
const isTouch = matchMedia('(pointer: coarse)').matches;
const HINTS: Record<Mode, string> = {
  walk: isTouch ? 'Left thumb: move · Right thumb: look' : 'Click and drag (or click to lock the mouse) to look · WASD to move · Shift to run',
  orbit: 'Drag to orbit · scroll or pinch to zoom · toggle the ceiling for a cutaway',
  tour: 'Guided tour · move or click to take over',
  ar: '',
};

function showHint() {
  hint.textContent = editor.isOpen ? 'Tap a wall, a floor or a piece of furniture · drag a selected piece to move it' : HINTS[mode];
}

function setMode(next: Mode) {
  if (mode === 'ar') return;
  if (mode === 'tour') showCaption('');
  if (next !== 'walk' && motion.active) {
    motion.stop();
    $('#motion').classList.remove('on');
  }
  mode = next;
  walker.enable(next === 'walk' || next === 'tour');
  orbit.enabled = next === 'orbit';
  if (next === 'orbit') {
    const d = Math.max(width, depth);
    camera.position.set(center.x + d * 0.35, d * 1.25, center.z + d * 0.75);
    camera.rotation.order = 'XYZ';
    orbit.target.copy(center);
    orbit.update();
    setRoof(false); // otherwise the roof hides the whole home
  } else {
    camera.rotation.order = 'YXZ';
    walker.setPose(walker.x, walker.z, walker.yaw, walker.pitch);
    setRoof(true);
  }
  if (next === 'tour') tour.start();
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === next));
  if (editor.isOpen && next === 'tour') editor.close();
  showHint();
  document.body.classList.toggle('touch-walk', isTouch && next !== 'orbit');
}
walker.onUserInput = () => { if (mode === 'tour') setMode('walk'); };
document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode as Mode)));

/* Phone-in-hand: gyro looks, real steps move (for browsers without WebXR, e.g. iOS Safari) */
const motionBtn = $('#motion');
motionBtn.hidden = !(isTouch && typeof DeviceOrientationEvent !== 'undefined');
motionBtn.addEventListener('click', async () => {
  if (motion.active) {
    motion.stop();
    motionBtn.classList.remove('on');
    showHint();
    return;
  }
  setMode('walk');
  try {
    hint.textContent = 'Starting motion sensors…';
    await motion.start();
    motionBtn.classList.add('on');
  } catch (e) {
    hint.textContent = (e as Error).message;
  }
});

function setRoof(on: boolean) {
  building.roofGroup.visible = on;
  $('#roof').classList.toggle('on', !on);
}
$('#roof').addEventListener('click', () => setRoof(!building.roofGroup.visible));

/* ------------------------------------------------------------------ design editor */
const editor: Editor = new Editor({
  store, space, building, camera, stage, scene,
  onToggle(open) {
    if (open && mode === 'tour') setMode('walk');
    walker.lockOnClick = !open;
    if (open && document.pointerLockElement) document.exitPointerLock();
    $('#design').classList.toggle('on', open);
    $('#design').setAttribute('aria-expanded', String(open));
    showHint();
    resize();
  },
});
$('#design').addEventListener('click', () => (editor.isOpen ? editor.close() : editor.open()));
store.subscribe((design) => {
  building.applyDesign(design);
  walker.colliders = building.collidersFor(design);
  saveCurrent(design);
});

/* "AR look" simulation: portal-only landscape over a fake camera backdrop (works without a phone) */
let sim = false;
function setSim(on: boolean) {
  sim = on;
  landscape.setPortal(on);
  shadowCatcher.visible = on;
  (scene.fog as THREE.Fog).far = on ? 1e5 : 460;
  document.body.classList.toggle('sim', on);
  $('#sim').classList.toggle('on', on);
}
$('#sim').addEventListener('click', () => setSim(!sim));

/* ------------------------------------------------------------------ real AR (WebXR) */
const overlay = $('#ar-overlay');
const ar = new ARSession({
  renderer, scene, world, overlay, footprint: bounds,
  onStart() {
    editor.close();
    setRoof(true);
    mode = 'ar';
    walker.enable(false);
    orbit.enabled = false;
    landscape.setPortal(true);
    shadowCatcher.visible = true;
    (scene.fog as THREE.Fog).far = 1e5;
    document.body.classList.add('ar');
    overlay.hidden = false;
  },
  onEnd() {
    overlay.hidden = true;
    document.body.classList.remove('ar');
    setSim(false);
    mode = 'walk';
    setMode('walk');
    comeIn();
  },
  onState(s) {
    $('#ar-status').textContent = s === 'placing'
      ? 'Aim the ring at the floor where the front door should be, then tap.'
      : 'Placed. Walk in through the door and look out of the windows.';
    $('#ar-replace').hidden = s === 'placing';
  },
});
overlay.addEventListener('beforexrselect', (e) => e.preventDefault());
$('#ar-exit').addEventListener('click', () => ar.end());
$('#ar-replace').addEventListener('click', () => ar.replace());
overlay.querySelectorAll<HTMLElement>('[data-scale]').forEach((b) =>
  b.addEventListener('click', () => {
    ar.setScale(Number(b.dataset.scale));
    overlay.querySelectorAll('[data-scale]').forEach((x) => x.classList.toggle('on', x === b));
  })
);

const arBtn = $<HTMLButtonElement>('#ar');
ARSession.supported().then((ok) => {
  if (ok) {
    arBtn.addEventListener('click', () => ar.start().catch((e: Error) => { arBtn.textContent = 'AR failed: ' + e.message; }));
  } else {
    arBtn.disabled = true;
    arBtn.title = 'WebXR immersive-AR needs Chrome on an ARCore Android phone (HTTPS or localhost). Use “AR look” to preview the effect.';
    arBtn.querySelector('span')!.textContent = 'AR unavailable';
  }
});

/* ------------------------------------------------------------------ loop */
function resize() {
  if (renderer.xr.isPresenting) return;
  // on phones the design panel is a bottom sheet: draw the view in the space above it
  const sheet = editor.isOpen && innerWidth <= 720 ? editor.panel.offsetHeight - 16 : 0;
  const w = innerWidth, h = Math.max(120, innerHeight - sheet);
  stage.style.height = sheet ? `${h}px` : '';
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Timer();
renderer.setAnimationLoop((time, frame) => {
  clock.update(time);
  const dt = clock.getDelta();
  if (mode === 'walk') walker.update(dt);
  else if (mode === 'tour') tour.update(dt);
  else if (mode === 'orbit') orbit.update();
  else if (mode === 'ar') ar.update(frame);
  renderer.render(scene, camera);
});

setMode('walk');
comeIn();

// handy for debugging from the console
Object.assign(window, { __walk: { store, space, editor, tour, building, walker, setMode, setSim, camera, scene, renderer } });
