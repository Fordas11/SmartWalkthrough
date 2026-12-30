import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createLandscape, SUN_DIR } from './landscape.js';
import { createBuilding, DECK, DIMS } from './building.js';
import { Walker } from './walk.js';
import { ARSession } from './ar.js';
import { MotionControl } from './motion.js';
import { LAYOUTS, byId } from './catalog.js';
import { DesignStore } from './design.js';
import { designFromUrl, loadCurrent, saveCurrent } from './storage.js';
import { Editor } from './editor.js';
import { findPath } from './path.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const center = new THREE.Vector3(0, 1.2, -DIMS.D / 2);

/* ------------------------------------------------------------------ renderer / scene */
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe3f1, 90, 420);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1000);

// everything that belongs to the building lives in `world`, so AR can move / scale it as one
const world = new THREE.Group();
scene.add(world);

const landscape = createLandscape();
landscape.group.position.copy(new THREE.Vector3(0, 0, -DIMS.D / 2));
world.add(landscape.group);

const building = createBuilding();
world.add(building.group);

// the design (finishes + furniture) is data; the 3D building follows it
const store = new DesignStore(designFromUrl() ?? loadCurrent());
building.applyDesign(store.design);

// sun + sky light
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
sun.position.copy(SUN_DIR).multiplyScalar(40).add(new THREE.Vector3(0, 0, -3));
sun.target.position.set(0, 0, -3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
world.add(sun, sun.target);
world.add(new THREE.HemisphereLight(0xcfe6ff, 0x8a9a6a, 0.5));

// image-based light + reflections from the same procedural sky
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(landscape.createEnvScene(), 0.02).texture;
scene.environmentIntensity = 0.55;

// AR-only: lets the building cast a soft shadow on the real floor
const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 }));
shadowCatcher.position.set(0, 0.002, -3);
shadowCatcher.receiveShadow = true;
shadowCatcher.visible = false;
world.add(shadowCatcher);

/* ------------------------------------------------------------------ controls */
const inDeck = (x, z) => x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1;
const walker = new Walker(camera, stage, {
  colliders: building.collidersFor(store.design),
  groundY: (x, z) => (inDeck(x, z) ? 0 : landscape.terrainHeight(x, z + DIMS.D / 2)),
  bounds: (x, z) => Math.hypot(x, z + DIMS.D / 2) < 38,
  joystick: $('#joystick'),
});
const motion = new MotionControl(walker, { onState: (text) => { $('#hint').textContent = text; } });
const orbit = new OrbitControls(camera, stage);
orbit.target.copy(center);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.minDistance = 4;
orbit.maxDistance = 45;
orbit.enabled = false;

/* ------------------------------------------------------------------ guided tour */
const WALK_SPEED = 1.5; // m/s
const tourStops = [
  { x: 0, z: 9, yaw: 0, pitch: 0.02, text: 'A simple one-room pavilion. Approach the entrance.' },
  { x: 0, z: 0.9, yaw: 0, pitch: 0, text: 'The door opens straight into the room.' },
  { x: 0, z: -1.0, yaw: 0, pitch: -0.05, text: () => byId(LAYOUTS, store.design.layout).caption },
  { x: 0.4, z: -4.9, yaw: 0.12, pitch: 0.04, text: 'The glass window: a 5 m panorama of the landscape beyond.' },
  { x: -1.6, z: -5.0, yaw: 0.9, pitch: 0.0, text: 'Look along the glass to the lake and the mountains.' },
];
const tour = { active: false, i: 0, hold: 0, route: [] };

/** Head for stop i. The route goes around whatever furniture is in the way. */
function goToStop(i, jump = false) {
  const s = tourStops[i];
  tour.i = i; tour.hold = 0; tour.route = [];
  if (!jump) tour.route = findPath({ x: walker.x, z: walker.z }, s, walker.colliders) ?? [];
  if (jump) walker.setPose(s.x, s.z, s.yaw, s.pitch);
  showCaption(typeof s.text === 'function' ? s.text() : s.text);
}
function startTour() {
  tour.active = true;
  goToStop(0, true);
}
function stopTour() {
  tour.active = false;
  showCaption('');
}
function updateTour(dt) {
  dt = Math.min(dt, 0.05);
  const s = tourStops[tour.i];
  let { x, z } = walker;
  let left = WALK_SPEED * dt;
  while (left > 0 && tour.route.length) {
    const p = tour.route[0], d = Math.hypot(p.x - x, p.z - z);
    if (d <= left) { x = p.x; z = p.z; left -= d; tour.route.shift(); }
    else { x += ((p.x - x) / d) * left; z += ((p.z - z) / d) * left; left = 0; }
  }
  walker.blendTo({ x, z, yaw: s.yaw, pitch: s.pitch }, 1 - Math.pow(0.15, dt));
  if (tour.route.length) return;
  tour.hold += dt;
  if (tour.hold > 3.2) {
    const next = (tour.i + 1) % tourStops.length;
    goToStop(next, next === 0); // loop back: jump to the start instead of walking out again
  }
}
function showCaption(text) {
  const el = $('#caption');
  el.textContent = text;
  el.classList.toggle('show', !!text);
}

/* ------------------------------------------------------------------ modes */
let mode = 'walk'; // walk | orbit | tour | ar
const hint = $('#hint');
const isTouch = matchMedia('(pointer: coarse)').matches;
const HINTS = {
  walk: isTouch ? 'Left thumb: move · Right thumb: look' : 'Click and drag (or click to lock the mouse) to look · WASD to move · Shift to run',
  orbit: 'Drag to orbit · scroll or pinch to zoom · toggle the roof for a cutaway',
  tour: 'Guided tour · move or click to take over',
};

function showHint() {
  hint.textContent = editor.isOpen
    ? 'Tap a wall, the floor or a piece of furniture · drag a selected piece to move it'
    : HINTS[mode] || '';
}

function setMode(next) {
  if (mode === 'ar') return;
  if (mode === 'tour') stopTour();
  if (next !== 'walk' && motion.active) {
    motion.stop();
    $('#motion').classList.remove('on');
  }
  mode = next;
  walker.enable(next === 'walk' || next === 'tour');
  orbit.enabled = next === 'orbit';
  if (next === 'orbit') {
    camera.position.set(9, 8.5, 6);
    camera.rotation.order = 'XYZ';
    orbit.target.copy(center);
    orbit.update();
  } else {
    camera.rotation.order = 'YXZ';
    walker.setPose(walker.x, walker.z, walker.yaw, walker.pitch);
  }
  if (next === 'tour') startTour();
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === next));
  if (editor.isOpen && next === 'tour') editor.close();
  if (editor.isOpen && next === 'orbit') setRoof(false); // otherwise the roof hides everything you edit
  showHint();
  document.body.classList.toggle('touch-walk', isTouch && (next === 'walk' || next === 'tour'));
}
walker.onUserInput = () => { if (mode === 'tour') setMode('walk'); };
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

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
    hint.textContent = e.message;
  }
});

function setRoof(on) {
  building.roofGroup.visible = on;
  $('#roof').classList.toggle('on', !on);
}
$('#roof').addEventListener('click', () => setRoof(!building.roofGroup.visible));

/* ------------------------------------------------------------------ design editor */
const editor = new Editor({
  store, building, camera, stage, scene,
  onToggle(open) {
    if (open && mode === 'tour') setMode('walk');
    if (open && mode === 'orbit') setRoof(false);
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

/* "AR look" simulation: portal-only landscape over a fake camera backdrop (works without a headset/phone) */
let sim = false;
function setSim(on) {
  sim = on;
  landscape.setPortal(on);
  shadowCatcher.visible = on;
  scene.fog.far = on ? 1e5 : 420;
  document.body.classList.toggle('sim', on);
  $('#sim').classList.toggle('on', on);
}
$('#sim').addEventListener('click', () => setSim(!sim));

/* ------------------------------------------------------------------ real AR (WebXR) */
const overlay = $('#ar-overlay');
const arStatus = $('#ar-status');
const ar = new ARSession({
  renderer, scene, camera, world, overlay,
  onStart() {
    editor.close();
    setRoof(true);
    mode = 'ar';
    walker.enable(false);
    orbit.enabled = false;
    landscape.setPortal(true);
    shadowCatcher.visible = true;
    scene.fog.far = 1e5;
    document.body.classList.add('ar');
    overlay.hidden = false;
  },
  onEnd() {
    overlay.hidden = true;
    document.body.classList.remove('ar');
    setSim(false);
    mode = 'walk';
    setMode('walk');
    walker.setPose(0, 5.5, 0, 0);
  },
  onState(s) {
    arStatus.textContent = s === 'placing'
      ? 'Aim the ring at the floor where the entrance should be, then tap.'
      : 'Placed. Walk through the door and look out of the window.';
    $('#ar-replace').hidden = s === 'placing';
  },
});
overlay.addEventListener('beforexrselect', (e) => e.preventDefault());
$('#ar-exit').addEventListener('click', () => ar.end());
$('#ar-replace').addEventListener('click', () => ar.replace());
overlay.querySelectorAll('[data-scale]').forEach((b) =>
  b.addEventListener('click', () => {
    ar.setScale(Number(b.dataset.scale));
    overlay.querySelectorAll('[data-scale]').forEach((x) => x.classList.toggle('on', x === b));
  })
);

const arBtn = $('#ar');
ARSession.supported().then((ok) => {
  if (ok) {
    arBtn.addEventListener('click', () => ar.start().catch((e) => { arBtn.textContent = 'AR failed: ' + e.message; }));
  } else {
    arBtn.disabled = true;
    arBtn.title = 'WebXR immersive-AR needs Chrome on an ARCore Android phone (HTTPS or localhost). Use “AR look” to preview the effect.';
    arBtn.querySelector('span').textContent = 'AR unavailable';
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

const clock = new THREE.Clock();
renderer.setAnimationLoop((_, frame) => {
  const dt = clock.getDelta();
  if (mode === 'walk') walker.update(dt);
  else if (mode === 'tour') updateTour(dt);
  else if (mode === 'orbit') orbit.update();
  else if (mode === 'ar') ar.update(frame);
  renderer.render(scene, camera);
});

setMode('walk');
walker.setPose(0, 6.5, 0, 0.0);

// handy for debugging from the console
window.__walk = { store, editor, tour, updateTour, building, walker, motion, setMode, setSim, camera, scene, world, renderer };
